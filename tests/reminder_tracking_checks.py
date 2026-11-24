"""Exercise the owner dashboard, gateway receipt lookup and concurrent retry claims on loopback."""
from concurrent.futures import ThreadPoolExecutor
from contextlib import closing
from datetime import datetime, timedelta
from html import escape
import json
import sqlite3
from threading import Event
from urllib.error import HTTPError
from urllib.request import Request, urlopen

from playwright.sync_api import expect
from fresh_quote_checks import DOHA, SERVICE_NAMES, fixture_database, customer_api
from quote_reminder_checks import fixture, shift_delivery, LINK
from quote_revision_checks import samples, check_total


def check_tracking(browser,base,messages,language,owner_headers,run_key,artifacts,state):
    team=browser.new_context(extra_http_headers=owner_headers,viewport={'width':1280,'height':850},reduced_motion='reduce')
    phone=browser.new_context(extra_http_headers=owner_headers,viewport={'width':390,'height':844},reduced_motion='reduce')
    customer=browser.new_context(reduced_motion='reduce')
    owner=team.request
    dbfile=fixture_database(state)
    job=base+'/api/quote-reminders'
    admin=base+'/api/admin'
    headers={'X-Dukaan-Reminder-Key':run_key}
    today=datetime.now(DOHA).date()
    deadline=(today+timedelta(days=1)).isoformat()
    cases=[]
    modes={}
    key=lambda r:'quote-reminder/'+r['id']
    def add(sample,locale,scenario,mode=None,valid=deadline):
        r=fixture(customer,team,base,messages,sample,locale,scenario,valid,dbfile)
        r['service']=sample[1]
        if mode: modes[key(r)]=mode
        return r
    def sweep():
        r=owner.post(job,headers=headers)
        assert r.ok, r.text()
        return r.json()
    def listing(bucket=None,service='',page=0):
        params=dict(view='reminders',service=service,page=page)
        if bucket: params['state']=bucket
        response=owner.get(admin,params=params)
        assert response.ok,response.text()
        return response.json()
    def action(record,kind,attempt=1):
        response=owner.post(admin,data=dict(action=kind,id=record['enquiry'],quoteId=record['id'],attempt=attempt))
        return response.status,response.json()['outcome']
    def detail(record):
        return next(q for q in owner.get(admin,params={'id':record['enquiry']}).json()['quotes'] if q['id']==record['id'])
    def click_bucket(page,bucket,service):
        tracker=page.locator('#reminder-tracker')
        select=tracker.locator('[data-reminder-service]')
        if select.input_value()!=service:
            with page.expect_response(lambda r:'/api/admin?' in r.url and 'view=reminders' in r.url): select.select_option(service)
        button=tracker.locator(f'[data-reminder-bucket="{bucket}"]')
        if button.get_attribute('aria-expanded')!='true':
            with page.expect_response(lambda r:'/api/admin?' in r.url and 'state='+bucket in r.url): button.click()
        expect(button).to_have_attribute('aria-expanded','true')
        return tracker
    def browser_action(page,record,bucket,kind,locale):
        tracker=click_bucket(page,bucket,record['service'])
        row=tracker.locator(f'[data-reminder-row="{record["id"]}"]')
        try: expect(row).to_be_visible()
        except AssertionError:
            api_rows=listing(bucket,record['service'])['rows']
            print('Missing tracker row',record['label'],locale,bucket,'API state',[(x['quoteId']==record['id'],x['detail']) for x in api_rows],
                  'selected',tracker.locator('[aria-expanded=true]').all_text_contents(),'service',tracker.locator('select').input_value(),
                  'feedback',tracker.locator('[role=status]').inner_text(),'visible rows',tracker.locator('[data-reminder-row]').count(),flush=True)
            raise
        label=(('إعادة محاولة إرسال التذكير' if locale=='ar' else 'Retry reminder') if kind=='retry-reminder' else
               ('التحقق من الإرسال' if locale=='ar' else 'Check delivery'))
        formatted=page.evaluate("""([lang,amount])=>new Intl.NumberFormat(lang==='ar'?'ar-QA-u-nu-arab':'en-GB',
            {style:'currency',currency:'QAR',currencyDisplay:lang==='ar'?'symbol':'code'}).format(amount)""",[locale,record['total']])
        expect(row.locator('.reminder-amount')).to_have_text(formatted)
        with page.expect_response(lambda r:r.url==admin and r.request.method=='POST') as sent:
            row.get_by_role('button',name=label,exact=True).click()
        assert sent.value.ok,sent.value.text()
        expect(row).to_have_count(0)
        return sent.value.json()['outcome']
    def physical(r): return messages.deliveries[(r['email'],'reminder')]
    def raw_retry(record,attempt):
        data=json.dumps(dict(action='retry-reminder',id=record['enquiry'],quoteId=record['id'],attempt=attempt)).encode()
        request=Request(admin,data=data,headers={**owner_headers,'Content-Type':'application/json'})
        try:
            with urlopen(request,timeout=15) as res: return res.status,json.load(res)['outcome']
        except HTTPError as e: return e.code,json.load(e)['outcome']
    try:
        assert customer.request.get(admin,params={'view':'reminders'}).status==403
        assert owner.get(admin,params={'view':'reminders','state':'invalid'}).status==400
        assert listing()['counts']=={'pending':0,'sent':0,'failed':0}
        for locale in ('en','ar'):
            for sample in samples(locale):
                for scenario,mode in [('retry','reject'),('receipt','accept_receipt_lost')]:
                    cases.append(add(sample,locale,scenario,mode))
        first=next(samples('en'))
        upcoming=add(first,'en','upcoming',valid='')
        assert listing()['counts']==dict(pending=53,sent=0,failed=0)
        pages=[listing('pending',page=i) for i in range(6)]
        pending=[row for block in pages for row in block['rows']]
        assert len({r['quoteId'] for r in pending})==len(pending)==53
        assert next(r for r in pending if r['quoteId']==upcoming['id'])['detail']=='scheduled'
        assert all(r['detail']=='due' for r in pending if r['quoteId']!=upcoming['id'])
        messages.outcome=lambda k,n:modes.get(k,'ok') if n==1 else 'ok'
        while sweep()['more']: pass
        assert listing()['counts']==dict(pending=27,sent=0,failed=26)
        for code in {r['service'] for r in cases}:
            expected=sum(r['service']==code and r['scenario']=='retry' for r in cases)
            assert listing('failed',code)['counts']['failed']==expected
        pages_ui={'en':team.new_page(),'ar':phone.new_page()}
        captures={}
        for locale,page in pages_ui.items():
            page.goto(base+'/site/#/admin',wait_until='domcontentloaded')
            language(page,locale)
            tracker=click_bucket(page,'failed','gifts')
            expect(tracker.locator('[data-reminder-row]')).to_have_count(4)
            expect(tracker.locator('[data-reminder-bucket="failed"]')).to_contain_text('فشل الإرسال' if locale=='ar' else 'Failed')
            assert page.evaluate('document.documentElement.scrollWidth<=innerWidth+1')
            if artifacts: captures[locale]=tracker.screenshot(animations='disabled')
        # Two owners and the scheduled runner compete for the same open quote.
        race=cases[0]
        arrived,release=Event(),Event()
        def gate(k):
            if k==key(race):
                arrived.set()
                return release.wait(9)
            return True
        messages.on_reminder=gate
        with ThreadPoolExecutor(max_workers=2) as pool:
            attempt=pool.submit(raw_retry,race,1)
            try:
                assert arrived.wait(8)
                assert raw_retry(race,1)[0]==409
                assert sweep()['sent']==0
            finally: release.set()
            assert attempt.result()==(200,'sent')
        messages.on_reminder=None
        print('Verified competing owner retries and the hourly runner with one gateway delivery.',flush=True)
        review=customer.new_page()
        for r in cases:
            k=key(r)
            if r['scenario']=='retry':
                if r is not race: assert browser_action(pages_ui[r['locale']],r,'failed','retry-reminder',r['locale'])=='sent'
                assert messages.attempts[k]==2 and detail(r)['reminder_attempts']==2
            else:
                assert action(r,'retry-reminder')==(409,'check_first')
                assert browser_action(pages_ui[r['locale']],r,'pending','check-reminder',r['locale'])=='confirmed_sent'
                assert messages.attempts[k]==1 and messages.lookups[k]==1 and detail(r)['reminder_attempts']==1
            assert physical(r)==1 and messages.first_payload[k]==messages[k]
            assert action(r,'retry-reminder')==(200,'already_sent')
            assert action(r,'check-reminder')==(200,'already_sent')
            quote=customer_api(customer,base,LINK.search(messages[k]['text']).group()).json()['quote']
            assert quote['reference']==r['id'] and quote['language']==r['locale']
            if r['label']=='jewellery':
                review.goto(LINK.search(messages[k]['text']).group())
                check_total(review,r['locale'],r['total'])
            assert physical(r)==1
        print('Verified all 52 retry and receipt cases across 13 entry points.',flush=True)
        assert listing()['counts']==dict(pending=1,sent=52,failed=0)
        assert physical(upcoming)==0
        english=pages_ui['en']
        tracker=click_bucket(english,'sent','')
        expect(tracker.locator('[data-reminder-row]')).to_have_count(10)
        first_page=tracker.locator('[data-reminder-row]').first.get_attribute('data-reminder-row')
        tracker.get_by_role('button',name='Next',exact=True).click()
        expect(tracker.locator('[data-reminder-page="-1"]')).to_be_enabled()
        assert first_page not in tracker.locator('[data-reminder-row]').evaluate_all('(nodes)=>nodes.map(x=>x.dataset.reminderRow)')
        tracker.locator('[data-reminder-enquiry]').first.click()
        expect(english.locator('#quote-history')).to_be_visible()
        english.locator('#back-admin').click()
        expect(english.locator('[data-reminder-bucket="sent"]')).to_have_attribute('aria-expanded','true')
        # Exercise a missing non-delivery receipt, a second failure, closed quotes and pre-tracking history.
        missing=add(first,'ar','missing','reject_receipt_lost')
        repeat=add(first,'en','repeat','reject')
        closed={v:add(first,'en',v,'reject') for v in ('approve','decline','request-changes','expire','supersede')}
        other_gateway=add(first,'en','other_gateway','reject')
        legacy_yes=add(first,'en','legacy_yes','accept_receipt_lost')
        legacy_no=add(first,'ar','legacy_no','reject_receipt_lost')
        def outcomes(k,n):
            if k==key(repeat) and n==2: return 'reject'
            return modes.get(k,'ok') if n==1 else 'ok'
        messages.outcome=outcomes
        while sweep()['more']: pass
        messages.receipt=lambda k:{'idempotency_key':'wrong-key','status':'not_accepted'} if k==key(missing) else None
        assert action(missing,'check-reminder')==(200,'unconfirmed') and physical(missing)==0
        assert action(missing,'retry-reminder')==(409,'check_first')
        messages.receipt=None
        assert action(missing,'check-reminder')==(200,'confirmed_failed')
        assert action(missing,'retry-reminder')==(200,'sent') and physical(missing)==1
        assert action(repeat,'retry-reminder')==(200,'failed') and physical(repeat)==0
        assert action(repeat,'retry-reminder',1)==(409,'changed') and messages.attempts[key(repeat)]==2
        assert action(repeat,'retry-reminder',2)==(200,'sent') and physical(repeat)==1
        for decision,r in closed.items():
            if decision=='expire': shift_delivery(dbfile,r,remaining=-1000)
            elif decision=='supersede':
                prev=detail(r)
                draft=owner.post(admin,data=dict(action='quote',id=r['enquiry'],revisionOf=r['id'],language='en',items=json.loads(prev['items']),validUntil=''))
                assert draft.status==201
                assert owner.post(base+'/api/quote-send',data=dict(enquiryId=r['enquiry'],quoteId=draft.json()['id'])).ok
            else: assert customer_api(customer,base,r['link'],decision,note='Sample revision').ok
            assert action(r,'retry-reminder')==(409,'changed_or_closed') and physical(r)==0 and messages.attempts[key(r)]==1
        with closing(sqlite3.connect(dbfile)) as conn,conn:
            conn.execute("UPDATE quote_reminders SET gateway_scope='another-fixture-gateway' WHERE quote_id=?",(other_gateway['id'],))
            for r in (legacy_yes,legacy_no):
                conn.execute("UPDATE quote_reminders SET gateway_scope=NULL,mail_template=NULL,status='sending',attempted_at=0 WHERE quote_id=?",(r['id'],))
            assert conn.execute("SELECT COUNT(*) FROM quote_reminders WHERE status='sent' AND mail_template IS NOT NULL").fetchone()[0]==0
        assert action(other_gateway,'retry-reminder')==(409,'original_setup') and messages.attempts[key(other_gateway)]==1
        assert physical(other_gateway)==0
        assert action(legacy_yes,'check-reminder')==(200,'confirmed_sent') and physical(legacy_yes)==1
        assert action(legacy_no,'check-reminder')==(200,'unconfirmed') and physical(legacy_no)==0
        assert action(legacy_no,'retry-reminder')==(409,'check_first')
        assert sweep()['sent']==0
        # The local Wrangler proxy can return Retry-After: 0 on a restart. These requests are
        # negative controls and cannot change an enquiry; require the actual app denial.
        def expect_denied(make_request,status):
            for _ in range(4):
                response=make_request()
                if response.status!=503 or 'worker restarted mid-request' not in response.text(): break
                assert owner.get(admin,params={'view':'reminders'}).ok
            assert response.status==status,(response.status,response.text()[:160])
        payload=dict(action='retry-reminder',id=race['enquiry'],quoteId=race['id'],attempt=1)
        expect_denied(lambda:customer.request.post(admin,data=payload),403)
        expect_denied(lambda:owner.post(admin,data={**payload,'id':upcoming['enquiry']}),404)
        expect_denied(lambda:owner.post(admin,headers={'Origin':'https://example.invalid'},data=payload),403)
        assert physical(race)==1
        if artifacts:
            for locale,data in captures.items(): (artifacts/f'tracking-{locale}.png').write_bytes(data)
            write_results(artifacts,cases,messages)
        print('PASS: all 52 bilingual dashboard recoveries produced one reminder per recipient. Concurrent retries, stale attempts, legacy receipts and five closed-quote controls passed.',flush=True)
    finally:
        messages.outcome=None;messages.receipt=None;messages.on_reminder=None
        team.close();phone.close();customer.close()


def write_results(artifacts,cases,messages):
    rows=''
    for r in cases:
        key='quote-reminder/'+r['id']
        pathway='Retry after rejection' if r['scenario']=='retry' else 'Confirm previous send'
        rows+=f'<tr><th>{escape(SERVICE_NAMES[r["label"]])}</th><td>{r["locale"].upper()}</td><td>{r["total"]:,.2f}</td><td>{pathway}</td><td>{messages.attempts[key]}</td><td>{messages.deliveries[(r["email"],"reminder")]}</td></tr>'
    (artifacts/'tracking-results.html').write_text(f"""<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Dukaan · Reminder tracking tests</title>
    <style>body{{font:1rem/1.5 system-ui;color:#162039;max-width:65rem;margin:2.5rem auto;padding:1rem}}h1{{line-height:1.15}}.table{{overflow:auto}}table{{border-collapse:collapse;width:100%}}td,th{{padding:.65rem;text-align:start;border-bottom:1px solid #d4dfeb}}thead{{background:#ecf3fa}}img{{display:block;max-width:100%;max-height:34rem}}figure{{margin:1rem 0}}</style>
    <h1>Reminder tracking and retries</h1><p>All 52 sample QAR quotes received one reminder each across 10 services in English and Arabic. For 26 quotes the gateway rejected the first attempt. For the other 26 it accepted the email and its confirmation was lost. Checking the receipt recorded the original send.</p>
    <p>Overlapping team clicks and the scheduler produced no duplicate. Five closed-quote controls received zero reminders after a failed attempt. Tests used a disposable inbox.</p>
    <details><summary>English dashboard</summary><figure><img src="tracking-en.png" alt="The Failed reminders view filtered to custom gifts and jewellery in English"></figure></details>
    <details><summary lang="ar" dir="rtl">لوحة المتابعة بالعربية</summary><figure><img src="tracking-ar.png" alt="The Arabic Failed reminders view on a mobile screen"></figure></details>
    <div class="table"><table><thead><tr><th>Service or portfolio</th><th>Language</th><th>QAR total</th><th>Recovery</th><th>Send attempts</th><th>Inbox messages</th></tr></thead><tbody>{rows}</tbody></table></div></html>""",encoding='utf-8')
