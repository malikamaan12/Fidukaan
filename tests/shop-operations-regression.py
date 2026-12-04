"""Run against the current dist with a fresh loopback Worker, local D1/R2, sample identities and a test inbox."""
import argparse
from concurrent.futures import ThreadPoolExecutor
from contextlib import closing
import json
import os
from pathlib import Path
import re
import runpy
import shutil
import sqlite3
import tempfile
import time
from urllib.parse import urlsplit
from urllib.error import HTTPError
from urllib.request import Request, urlopen
from uuid import uuid4

from playwright.sync_api import expect, sync_playwright
from fresh_quote_checks import fixture_database
from partner_account_checks import MEMBER, STAFF, identity, open_staff, own, simultaneous_entries
from payout_request_checks import post, request_data, seed_earning, staff_action
from uv_shop_checks import art

repo=Path(__file__).resolve().parents[1]
fixture=runpy.run_path(str(repo/'tests/tide-quote-flow.py'))

def key():
    return str(uuid4())

def queue(owner,base,dbpath):
    oldest=key()
    with closing(sqlite3.connect(dbpath,timeout=10)) as db,db:
        assert db.execute('SELECT COUNT(*) FROM enquiries').fetchone()[0]==0
        born=int(time.time()*1000)-90000
        seed=[(oldest,'Archive original','oldest@example.invalid','decor','ar','declined',born)]
        seed.extend((key(),'Archive fixture '+str(i),'queue@example.invalid','gifts','en','new',born+100+i//4) for i in range(500))
        db.executemany("""INSERT INTO enquiries(id,name,email,service,language,status,created_at,details)
                       VALUES (?,?,?,?,?,?,?,'Local queue sample')""",seed)
    url=base+'/api/admin'
    api=owner.request
    page=lambda **args:api.get(url,params={'view':'enquiries','limit':'50',**args}).json()
    first=page();assert (first['matched'],first['total'],len(first['enquiries']))==(501,501,50)
    with closing(sqlite3.connect(dbpath,timeout=10)) as db,db:
        db.execute("""INSERT INTO enquiries(id,name,email,service,language,status,created_at,details)
                     VALUES (?,'New arrival','new@example.invalid','studio-question','ar','new',?,'New question')""",(key(),int(time.time()*1000)))
    ids=[e['id'] for e in first['enquiries']]
    current=first
    while current['nextCursor']:
        current=page(cursor=current['nextCursor'])
        assert (current['total'],current['matched'])==(501,501)
        ids.extend(e['id'] for e in current['enquiries'])
    assert len(ids)==len(set(ids))==501 and ids[-1]==oldest
    for query in (oldest,'oldest@example.invalid','ديكور'):
        result=page(q=query,service='decor',status='declined')
        assert result['matched']==1 and result['total']==502 and result['enquiries'][0]['id']==oldest
    assert page(q='سؤال للاستوديو')['matched']==1
    desk=owner.new_page()
    for loc in ('en','ar'):
        desk.goto(base+'/site/?lang='+loc+'#/admin')
        expect(desk.locator('#admin-search')).to_be_visible()
        fixture['language'](desk,loc)
        search=desk.locator('#admin-search')
        search.fill('');desk.locator('#admin-service').select_option('');desk.locator('#admin-status').select_option('')
        expect(desk.locator('[data-enquiry-next]')).to_be_enabled()
        desk.locator('[data-enquiry-next]').click()
        expect(desk.locator('[data-enquiry-prev]')).to_be_enabled()
        desk.locator('[data-enquiry-prev]').click()
        search.fill(oldest);desk.locator('#admin-service').select_option('decor');desk.locator('#admin-status').select_option('declined')
        expect(desk.locator('[data-enquiry]')).to_have_count(1)
        expect(desk.locator('[data-enquiry]')).to_have_attribute('data-enquiry',oldest)
        desk.locator('[data-enquiry]').click()
        expect(desk.get_by_role('heading',name='Archive original')).to_be_visible()
    desk.close()
    return {'initial_archive':501,'cursor_pages':11,'arrivals_excluded_during_pagination':1,'archive_hits_per_language':1}

def sheets_in_bucket(state,keys):
    for path in (state/'v3'/'r2').rglob('*.sqlite'):
        with closing(sqlite3.connect(path,timeout=10)) as db:
            if db.execute("SELECT 1 FROM sqlite_master WHERE type='table' AND name='_mf_objects'").fetchone():
                return set(db.execute('SELECT key FROM _mf_objects WHERE key IN ('+','.join('?' for _ in keys)+')',keys).fetchall())
    raise AssertionError('Private test bucket metadata not found')

def submit_direct(public,base):
    name='مجسم-الدوحة desk.obj'
    blob=(repo/'tests/fixtures/tetrahedron.obj').read_bytes()
    scope=dict(item='custom',quantity=3,material='other',materialNote='Blue PLA',finish='other',finishNote='Matte')
    fields=dict(name='File sample',email='files@example.invalid',service='3d-printing',language='ar',details='Small print',requestKey=key(),
                design=json.dumps(dict(kind='service',serviceCode='3d-printing',quoteScope=scope)),file={'name':name,'mimeType':'text/plain','buffer':blob})
    response=public.request.post(base+'/api/enquiries',multipart=fields)
    assert response.status==201,(response.status,response.text())
    return response.json()['id'],name,blob

def bag(public,base):
    editor=public.new_page()
    files=[]
    for sku,name,colour in [('travel-tumbler','Sample-mark.png','#8b1154'),('glass-panel','شعار-هدية.png','#1a8e56')]:
        file=art(name,colour);files.append(file)
        editor.goto(base+'/site/#/service/uv-printing/studio/'+sku)
        editor.locator('[data-uv-key=art]').select_option('upload')
        editor.locator('#uv-file').set_input_files(file)
        expect(editor.locator('#uv-file-name')).to_have_text(name)
        editor.locator('#uv-add').click()
        expect(editor.locator('.bag-line')).to_have_count(len(files))
    contact=editor.locator('.bag-checkout')
    contact.locator('[name=name]').fill('Sample bag')
    contact.locator('[name=email]').fill('sample-bag@example.invalid')
    with editor.expect_response(lambda r:r.url==base+'/api/enquiries' and r.request.method=='POST') as sent:
        contact.locator('[type=submit]').click()
    assert sent.value.status==201,(sent.value.status,sent.value.text())
    reference=sent.value.json()['id']
    editor.close()
    return reference,files

def snapshot(state,target):
    shutil.copytree(state,target,ignore=shutil.ignore_patterns('*.sqlite','*.sqlite-wal','*.sqlite-shm','*.sqlite-journal'))
    for source in state.rglob('*.sqlite'):
        with closing(sqlite3.connect(source,timeout=10)) as live,closing(sqlite3.connect(target/source.relative_to(state))) as backup:
            live.backup(backup)

def artwork(owner,public,base,state,dbpath,recovery):
    api=owner.request
    direct,name,data=submit_direct(public,base)
    mixed,files=bag(public,base)
    review=lambda id:api.get(base+'/api/admin/artwork',params={'id':id}).json()
    erase=lambda id,**opts:{'id':id,'confirmation':id,'eraseOriginals':True,**opts}
    dashboard=lambda id:api.get(base+'/api/admin',params={'id':id}).json()
    original=dashboard(direct)['enquiry']['file_key']
    prefix=dashboard(mixed)['enquiry']['file_key']
    keys=[original,prefix+'/0',prefix+'/1']
    assert len(sheets_in_bucket(state,keys))==3
    assert public.request.get(base+'/api/admin/artwork',params={'id':direct}).status in (401,403)
    assert public.request.post(base+'/api/admin/artwork',data=erase(direct)).status in (401,403)
    assert post(api,base,'/api/admin/artwork',erase(direct),ok=(409,)).json()['error']=='artwork_in_use'
    page=owner.new_page()
    for loc in ('en','ar'):
        for ref,names,bodies in [(direct,[name],[data]),(mixed,[file['name'] for file in files],[file['buffer'] for file in files])]:
            page.goto(base+'/site/?lang='+loc+'#/admin/enquiry/'+ref)
            fixture['language'](page,loc)
            for filename,blob in zip(names,bodies):
                link=page.get_by_role('link',name=re.compile(re.escape(filename)))
                with page.expect_download() as downloaded:link.click()
                assert downloaded.value.suggested_filename==filename
                assert downloaded.value.path().read_bytes()==blob
    post(api,base,'/api/admin',{'action':'update','id':direct,'status':'declined','notes':'Sample closed'})
    assert review(direct)['state']=='closed'
    assert post(api,base,'/api/admin/artwork',erase(direct,confirmation=mixed),ok=(400,)).json()['error']=='confirmation_required'
    assert len(sheets_in_bucket(state,keys))==3
    page.goto(base+'/site/?lang=ar#/admin/enquiry/'+direct)
    fixture['language'](page,'ar')
    retention=page.locator('[data-artwork-retention]')
    retention.locator('summary').click()
    retention.locator('[name=confirmation]').fill(direct)
    retention.locator('[name=erase]').check()
    retention.locator('button[type=submit]').click()
    expect(retention).to_contain_text('مُسحت الملفات الأصلية')
    assert review(direct)['state']=='erased'
    assert len(sheets_in_bucket(state,keys))==2
    assert post(api,base,'/api/admin/artwork',erase(direct)).json()['state']=='erased'
    assert api.get(base+'/api/admin',params={'file':direct}).status==404
    # An imported historical reference with an unknown storage layout must stay attached for review.
    legacy=key()
    with closing(sqlite3.connect(dbpath,timeout=10)) as db,db:
        db.execute("""INSERT INTO enquiries(id,name,email,service,language,status,created_at,details,file_key)
            VALUES (?,'Legacy sample','legacy@example.invalid','decor','en','declined',?,'Sample review','legacy/artwork.obj')""",(legacy,int(time.time()*1000)))
    assert review(legacy)['state']=='storage_review'
    assert post(api,base,'/api/admin/artwork',erase(legacy),ok=(409,)).json()['error']=='storage_review'
    assert dashboard(legacy)['enquiry']['file_key']=='legacy/artwork.obj'
    job=key();now=int(time.time()*1000)
    with closing(sqlite3.connect(dbpath,timeout=10)) as db,db:
        db.execute("UPDATE enquiries SET status='accepted' WHERE id=?",(mixed,))
        db.execute("""INSERT INTO quotes(id,enquiry_id,items,status,created_at,print_stage) VALUES(?,?,'[]','accepted',?,'ready')""",(job,mixed,now))
        db.execute("""INSERT INTO quote_deliveries(id,quote_id,token_hash,status,created_at,expires_at,responded_at)
                      VALUES(?,?,?,'accepted',?,?,?)""",(key(),job,key(),now,now+86400000,now))
    assert review(mixed)['state']=='active'
    post(api,base,'/api/admin/artwork',erase(mixed),ok=(409,))
    post(api,base,'/api/admin',dict(action='print-job',id=mixed,quoteId=job,stage='complete',readyDate='',revision=0))
    assert review(mixed)['state']=='completed'
    snapshot(state,recovery)
    page.goto(base+'/site/?lang=en#/admin/enquiry/'+mixed);fixture['language'](page,'en')
    retention.locator('summary').click()
    retention.locator('[name=confirmation]').fill(mixed);retention.locator('[name=erase]').check()
    retention.locator('button[type=submit]').click()
    expect(retention).to_contain_text('Original files erased on')
    assert not sheets_in_bucket(state,keys)
    assert dashboard(mixed)['enquiry']['file_key'] is None and len(dashboard(mixed)['quotes'])==1
    post(api,base,'/api/admin',dict(action='quote',id=direct,items=[dict(description='Sample',quantity=1,price=10)],language='en'),ok=(409,))
    with closing(sqlite3.connect(dbpath)) as db:
        rows=db.execute('SELECT storage_key,actor_id,requested_at,erased_at FROM enquiry_artwork_erasures').fetchall()
        assert len(rows)==2 and all(k is None and actor==fixture['HEADERS']['oai-authenticated-user-id'] and end>=start for k,actor,start,end in rows)
    page.close()
    return {'working_downloads_per_language':3,'direct_originals_removed':1,'bag_originals_removed':2,'jobs_preserved':1,'authorized_actors_recorded':2},mixed,keys

def finance(browser,owner,member,public,base,inbox,auth):
    acct=seed_earning(browser,owner,member,public,base,inbox,fixture['language'],'vendor','ar',auth)
    account=acct['id']
    details=lambda:owner.request.get(base+STAFF,params={'id':account}).json()
    source=next(e for e in details()['entries']['items'] if e['kind']=='earning')
    aid=source['id'];desk=owner.new_page()
    def adjust(expected,target,reason):
        return dict(action='adjustEarning',id=account,entryId=aid,expectedMinor=expected,targetMinor=target,reason=reason,requestKey=key())
    def balance(earned,paid,held,available,recoverable):
        for view in (details(),own(member.request,base)):
            assert tuple(view['summary'][k] for k in ('earnedMinor','paidMinor','reservedMinor','availableMinor','recoverableMinor'))==(earned,paid,held,available,recoverable)
            assert view['referrals']['items'][0]['earnedMinor']==earned
    open_staff(desk,base,fixture['language'],'en',acct)
    editor=desk.locator('[data-pa-adjust="'+aid+'"]')
    editor.locator('..').locator('summary').click()
    editor.locator('[name=target]').fill('10')
    editor.locator('[name=reason]').fill('Partial sample return')
    with desk.expect_response(lambda r:r.url==base+STAFF and r.request.method=='POST') as saved:
        editor.locator('button[type=submit]').click()
    assert saved.value.status==201,(saved.value.status,saved.value.text())
    balance(1000,0,0,1000,0)
    rid=post(member.request,base,MEMBER,request_data(725)).json()['id']
    blocked=adjust(1000,600,'Below an active hold')
    assert post(owner.request,base,STAFF,blocked,ok=(409,)).json()['error']=='payout_hold'
    post(owner.request,base,STAFF,staff_action('approvePayout',account,rid))
    assert post(owner.request,base,STAFF,blocked,ok=(409,)).json()['error']=='payout_hold'
    balance(1000,0,725,275,0)
    post(owner.request,base,STAFF,staff_action('payPayout',account,rid,reference='SAMPLE-OPS-725'))
    reverse=adjust(1000,0,'إرجاع كامل بعد دفع العمولة')
    copies=simultaneous_entries(desk,[reverse,reverse])
    assert sorted(x['status'] for x in copies)==[200,201] and len({x['data']['id'] for x in copies})==1
    balance(0,725,0,0,725)
    assert post(member.request,base,MEMBER,request_data(1),ok=(409,)).json()['error']=='insufficient_balance'
    staff_entry=next(x for x in details()['entries']['items'] if x['id']==copies[0]['data']['id'])
    own_entry=next(x for x in own(member.request,base)['entries']['items'] if x['id']==staff_entry['id'])
    assert (staff_entry['amountMinor'],staff_entry['afterMinor'],staff_entry['reason'],staff_entry['actor'])==(-1000,0,reverse['reason'],fixture['HEADERS']['oai-authenticated-user-id'])
    assert staff_entry['createdAt'] and 'actor' not in own_entry and own_entry['reason']==reverse['reason']
    for loc in ('en','ar'):
        open_staff(desk,base,fixture['language'],loc,acct)
        expect(desk.locator('[data-pa-recoverable]')).to_be_visible()
        expect(desk.locator('.pa-entry').filter(has_text=reverse['reason'])).to_have_count(1)
        p=member.new_page();p.goto(base+'/site/?lang='+loc+'#/partners')
        fixture['language'](p,loc)
        expect(p.locator('[data-partner-metric=recoverable]')).to_be_visible()
        p.locator('[data-partner-tab=entries]').click()
        entry=p.locator('[data-partner-entry="'+staff_entry['id']+'"]');entry.locator('summary').click()
        expect(entry).to_contain_text(reverse['reason']);p.close()
    competing=simultaneous_entries(desk,[adjust(0,800,'Restore approved partial credit'),adjust(0,900,'Second review')])
    assert sorted(x['status'] for x in competing)==[201,409]
    assert next(x['data']['error'] for x in competing if x['status']==409)=='correction_conflict'
    current=details()['referrals']['items'][0]['earnedMinor'];assert current in (800,900)
    balance(current,725,0,current-725,0)
    assert post(owner.request,base,STAFF,adjust(current,2001,'Above original'),ok=(400,)).json()['error']=='exceeds_original'
    assert post(owner.request,base,STAFF,reverse).status==200
    assert sum(e['kind']=='adjustment' for e in details()['entries']['items'])==3
    def race(path,headers,payload):
        assert urlsplit(base).hostname=='127.0.0.1'
        request=Request(base+path,data=json.dumps(payload).encode(),headers={**headers,'Content-Type':'application/json'},method='POST')
        try:
            with urlopen(request,timeout=15) as response:return response.status,json.load(response)
        except HTTPError as error:return error.code,json.load(error)
    with ThreadPoolExecutor(max_workers=2) as workers:
        correction=workers.submit(race,STAFF,fixture['HEADERS'],adjust(current,725,'Refund unreserved earnings'))
        payout=workers.submit(race,MEMBER,auth,request_data(current-725))
        corrected,requested=correction.result(),payout.result()
    assert sorted([corrected[0],requested[0]])==[201,409]
    if requested[0]==201:
        assert corrected[1]['error']=='payout_hold'
        post(owner.request,base,STAFF,staff_action('declinePayout',account,requested[1]['id'],expectedStatus='requested',reason='Sample reservation released'))
    else:
        assert requested[1]['error']=='insufficient_balance'
        current=725
    balance(current,725,0,current-725,0)
    desk.close()
    return {'confirmed_qar':20,'partial_refund_revised_qar':10,'paid_qar':7.25,'overpayment_after_reversal_qar':7.25,
            'duplicate_reversal_entries':0,'competing_reinstatements_applied':1,'incompatible_payout_and_refund_winners':1},account,current

def verify_restore(browser,recovery,mixed,keys,account,earned):
    with fixture['local_worker'](0,include_state=True,mail_enabled=False,restore_state=recovery) as (base,state):
        assert urlsplit(base).hostname=='127.0.0.1'
        with browser.new_context(extra_http_headers=fixture['HEADERS']) as owner:
            assert len(sheets_in_bucket(state,keys))==2
            review=owner.request.get(base+'/api/admin/artwork',params={'id':mixed}).json()
            assert review['state']=='completed'
            for line in (0,1):
                assert owner.request.get(base+'/api/admin',params={'file':mixed,'line':str(line)}).status==200
            # Rehearse a restart between the D1 privacy cutoff and R2 deletion in this restored test fixture.
            with closing(sqlite3.connect(fixture_database(state),timeout=10)) as db,db:
                db.execute("""INSERT INTO enquiry_artwork_erasures(enquiry_id,storage_key,bundle,actor_id,requested_at)
                   SELECT id,file_key,1,?,? FROM enquiries WHERE id=?""",(fixture['HEADERS']['oai-authenticated-user-id'],int(time.time()*1000),mixed))
                db.execute('UPDATE enquiries SET file_key=NULL,file_name=NULL WHERE id=?',(mixed,))
            assert owner.request.get(base+'/api/admin/artwork',params={'id':mixed}).json()['state']=='processing'
            assert owner.request.get(base+'/api/admin',params={'file':mixed,'line':'0'}).status==404
            post(owner.request,base,'/api/admin/artwork',dict(id=mixed,confirmation=mixed,eraseOriginals=True))
            assert not sheets_in_bucket(state,keys)
            assert owner.request.get(base+'/api/admin/artwork',params={'id':mixed}).json()['state']=='erased'
            summary=owner.request.get(base+STAFF,params={'id':account}).json()['summary']
            assert (summary['earnedMinor'],summary['paidMinor'])==(earned,725)
    return {'recovered_files_verified_before_reconciliation':2,'resumed_pending_erasure':True,'files_after_reapplying_erasure':0,'paid_ledger_qar':7.25}

if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--output',type=Path)
    dest=parser.parse_args().output
    if dest and os.name=='nt':
        scratch=(dest.parent/'tmp').resolve()
        scratch.mkdir(exist_ok=True,parents=True)
        tempfile.tempdir=os.fspath(scratch)
        os.environ.update(TEMP=os.fspath(scratch),TMP=os.fspath(scratch))
    results={}
    def record(name,data):
        results[name]=data
        if dest:
            dest.parent.mkdir(exist_ok=True,parents=True)
            dest.write_text(json.dumps(results,indent=2)+'\n',encoding='utf8')
        print(name,json.dumps(data),flush=True)
    with tempfile.TemporaryDirectory(prefix='dukaan-ops-restore-') as recovery_dir,fixture['mailbox'](0) as (port,inbox),fixture['local_worker'](port,include_state=True) as (base,state),sync_playwright() as pw:
        assert urlsplit(base).hostname=='127.0.0.1' and state.parent.name.startswith('dukaan-tide-')
        recovery=Path(recovery_dir)/'snapshot'
        browser=pw.chromium.launch(channel='chrome',headless=True)
        try:
            with browser.new_context(extra_http_headers=fixture['HEADERS'],reduced_motion='reduce',accept_downloads=True) as owner,browser.new_context(reduced_motion='reduce') as public:
                dbpath=fixture_database(state)
                record('archive',queue(owner,base,dbpath))
                auth=identity('ops-sample-'+uuid4().hex[:8])
                with browser.new_context(extra_http_headers=auth,reduced_motion='reduce') as member:
                    finance_result,account,earned=finance(browser,owner,member,public,base,inbox,auth)
                    record('commission',finance_result)
                art_result,mixed,keys=artwork(owner,public,base,state,dbpath,recovery)
                record('originals',art_result)
            record('isolated_restore',verify_restore(browser,recovery,mixed,keys,account,earned))
        finally:
            browser.close()
