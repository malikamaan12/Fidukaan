"""Check the scheduled endpoint, real quote links and the isolated reminder inbox."""
from concurrent.futures import ThreadPoolExecutor
from contextlib import closing
from datetime import datetime, timedelta
from html import escape
import json
import re
import sqlite3
from threading import Event
import time
from urllib.request import Request, urlopen
from uuid import uuid4

from playwright.sync_api import expect
from enquiry_fixtures import fixture_enquiry
from fresh_quote_checks import DOHA, SERVICE_NAMES, age_sample, customer_api, fixture_database
from production_quote_checks import OBJ
from quote_revision_checks import samples, check_total, history_card

HOUR=3_600_000
EXCLUSIONS=('approved','declined','expired','changes_requested','superseded','draft','unsent','outside_window')
LINK=re.compile(r'https?://[^\s]+/site/quote\.html#[0-9a-f]{64}')


def fixture(client,owner,base,messages,sample,locale,scenario,deadline,database,variation=0):
    label,service,design,rates,total=sample
    email=f'reminder-{label}-{locale}-{scenario}-{uuid4().hex[:7]}@example.invalid'
    # The quote may have a different language from the enquiry.
    intake='ar' if locale=='en' else 'en'
    fields=dict(name='عميل تجريبي' if locale=='ar' else 'Sample customer',email=email,service=service,
                language=intake,details='',design=json.dumps(design))
    if service=='3d-printing': fields['file']=dict(name='model.obj',mimeType='application/octet-stream',buffer=OBJ)
    eid=fixture_enquiry(client.request,base,fields,database)
    detail=owner.request.get(base+'/api/admin?id='+eid).json()
    template=detail['serviceQuote'] or detail['catalogueQuote']
    items=[dict(description=line['labels'][locale],quantity=line['quantity'],price=line['price']) for line in template['items']]
    assert [(x['quantity'],x['price']) for x in items]==rates
    def draft(valid,parent=None):
        result=owner.request.post(base+'/api/admin',data=dict(action='quote',id=eid,revisionOf=parent,
            language=locale,items=items,validUntil=valid,deliveryMinor=250 if label=='jewellery' else 0))
        assert result.status==201,result.text()
        return result.json()['id']
    def send(qid):
        result=owner.request.post(base+'/api/quote-send',data=dict(enquiryId=eid,quoteId=qid))
        assert result.status==200,result.text()
        return LINK.search(messages['quote/'+qid]['text']).group()
    def action(link,decision):
        result=customer_api(client,base,link,decision,note='Sample scope change')
        assert result.status==200,result.text()
    qid=draft(deadline)
    record=dict(label=label,locale=locale,scenario=scenario,enquiry=eid,id=qid,email=email,link=None,
                total=total+(2.50 if label=='jewellery' else 0))
    if scenario=='draft': return record
    if scenario=='unsent':
        assert owner.request.post(base+'/api/admin',data=dict(action='quote-status',id=eid,quoteId=qid,status='issued')).ok
        return record
    link=send(qid)
    if scenario=='open' and variation:
        action(link,'decline' if variation==1 else 'request-changes')
        qid=draft(deadline,qid)
        link=send(qid)
    record.update(id=qid,link=link)
    if scenario in ('approved','declined','changes_requested'):
        action(link,{'approved':'approve','declined':'decline','changes_requested':'request-changes'}[scenario])
    elif scenario=='accepted_alternative':
        action(send(draft('')),'approve')
        # Even correcting the enquiry's label cannot reopen the other offer for reminders.
        assert owner.request.post(base+'/api/admin',data=dict(action='update',id=eid,status='quoted')).ok
    elif scenario=='enquiry_closed_by_team':
        assert owner.request.post(base+'/api/admin',data=dict(action='update',id=eid,status='declined')).ok
    elif scenario=='superseded':
        send(draft('',qid))
        assert customer_api(client,base,link).json()['quote']['status']=='superseded'
    return record


def shift_delivery(database,record,*,state=None,remaining=None):
    # These mutations are limited to an issued synthetic delivery in the disposable test database.
    with closing(sqlite3.connect(database,timeout=10)) as db, db:
        condition="""WHERE quote_id=? AND EXISTS (SELECT 1 FROM enquiries WHERE id=? AND email=? AND email LIKE '%@example.invalid')"""
        if state:
            result=db.execute('UPDATE quote_deliveries SET status=? '+condition,(state,record['id'],record['enquiry'],record['email']))
        else:
            result=db.execute('UPDATE quote_deliveries SET expires_at=? '+condition,(int(time.time()*1000)+remaining,record['id'],record['enquiry'],record['email']))
        assert result.rowcount==1


def report(artifacts,positives,counts,examples):
    if not artifacts: return
    rows=''.join(f'<tr><th>{escape(SERVICE_NAMES[r["label"]])}</th><td>{r["locale"].upper()}</td><td>{r["total"]:,.2f}</td><td>1</td></tr>' for r in positives)
    listing=''.join(f'<tr><th>{escape(name.replace("_"," ").title())}</th><td>{n}</td><td>0</td></tr>' for name,n in counts.items())
    mail=''.join(f'<article lang="{lang}" dir="{"rtl" if lang=="ar" else "ltr"}"><h3>{escape(subject)}</h3><p>{escape(body)}</p></article>' for lang,subject,body in examples)
    (artifacts/'reminder-inbox.html').write_text(f"""<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Dukaan · Reminder inbox verification</title>
    <style>*{{box-sizing:border-box}}body{{font:1rem/1.5 system-ui,sans-serif;color:#15263e;background:#f7f9fd;max-width:65rem;margin:2rem auto;padding:1rem}}h1{{line-height:1.1}}h2{{margin-top:2rem}}table{{width:100%;border-collapse:collapse;background:white}}td,th{{padding:.55rem .8rem;text-align:start;border-bottom:1px solid #dbe1ec}}article{{padding:1rem 1.5rem;border-inline-start:4px solid #1368ee;background:white;margin:1rem 0}}article p{{white-space:pre-line;overflow-wrap:anywhere}}</style>
    <h1>Quote expiry reminders</h1><p>{len(positives)} eligible sample quotes each received one reminder. The {sum(counts.values())} ineligible samples received zero. Tested with an isolated inbox and QAR prices.</p>
    <h2>Messages from the test inbox</h2>{mail}<h2>Eligible quotes</h2><table><thead><tr><th>Service or portfolio</th><th>Language</th><th>Total QAR</th><th>Reminders</th></tr></thead><tbody>{rows}</tbody></table>
    <h2>Excluded quotes</h2><table><thead><tr><th>State at dispatch</th><th>Samples</th><th>Reminders</th></tr></thead><tbody>{listing}</tbody></table></html>""",encoding='utf-8')


def check_quote_reminders(browser,base,messages,language,headers,run_key,artifacts,state):
    database=fixture_database(state)
    team=browser.new_context(extra_http_headers=headers,reduced_motion='reduce')
    client=browser.new_context(reduced_motion='reduce')
    job_url=base+'/api/quote-reminders'
    runner_headers={'X-Dukaan-Reminder-Key':run_key}
    def sweep():
        with urlopen(Request(job_url,method='POST',headers=runner_headers),timeout=100) as resp:
            assert resp.status==200
            return json.load(resp)
    def no_reminders(): return {k for k in messages if k.startswith('quote-reminder/')}
    open_quotes=[]
    excluded=[]
    try:
        assert client.request.post(job_url).status==403
        assert team.request.post(job_url).status==403
        assert client.request.get(job_url,headers={'X-Dukaan-Reminder-Key':'0'*64}).status==403
        assert sweep()['sent']==0 and not no_reminders()
        tomorrow=(datetime.now(DOHA).date()+timedelta(days=1)).isoformat()
        for locale in ('en','ar'):
            for i,sample in enumerate(samples(locale)):
                date='' if i%2==0 else tomorrow
                positive=fixture(client,team,base,messages,sample,locale,'open',date,database,i%3)
                if not date:
                    age_sample(database,positive['enquiry'],positive['id'],HOUR if not open_quotes else 36*HOUR)
                open_quotes.append(positive)
                for scenario in EXCLUSIONS:
                    deadline='' if scenario=='outside_window' else tomorrow
                    record=fixture(client,team,base,messages,sample,locale,scenario,deadline,database)
                    if scenario=='expired': age_sample(database,record['enquiry'],record['id'])
                    excluded.append(record)
            print(f'{locale}: assembled 13 open quotes and 104 exclusion cases through customer and team APIs.',flush=True)
        sample=next(samples('en'))
        for name in ('sending','uncertain'):
            record=fixture(client,team,base,messages,sample,'en',name,tomorrow,database)
            shift_delivery(database,record,state=name)
            excluded.append(record)
        for name in ('accepted_alternative','enquiry_closed_by_team','just_outside_window'):
            r=fixture(client,team,base,messages,sample,'ar',name,'' if name=='just_outside_window' else tomorrow,database)
            if name=='just_outside_window': age_sample(database,r['enquiry'],r['id'],48*HOUR+5*60000)
            excluded.append(r)
        race=[]
        for i,name in enumerate(('approved_during_check','expired_during_check')):
            r=fixture(client,team,base,messages,sample,'en',name,'',database)
            age_sample(database,r['enquiry'],r['id'],(2+i)*HOUR)
            race.append(r)
        excluded.extend(race)
        entered,released=Event(),Event()
        def gate(key):
            if key=='quote-reminder/'+open_quotes[0]['id']:
                entered.set()
                return released.wait(9)
            return True
        messages.on_reminder=gate
        with ThreadPoolExecutor(max_workers=3) as pool:
            first=pool.submit(sweep)
            try:
                assert entered.wait(9),'The scheduled check did not reach the first due quote'
                assert customer_api(client,base,race[0]['link'],'approve').ok
                shift_delivery(database,race[1],remaining=-1000)
            finally: released.set()
            first_result=first.result()
            assert first_result['skipped']>=2 and first_result['uncertain']==0,first_result
            messages.on_reminder=None
            runs=[first_result]
            while runs[-1]['more']:
                futures=[pool.submit(sweep) for _ in range(3)]
                runs.extend(f.result() for f in futures)
            assert sum(r['sent'] for r in runs)==26,runs
        assert sweep()['sent']==0
        keys={'quote-reminder/'+r['id'] for r in open_quotes}
        assert no_reminders()==keys
        assert all(messages.attempts[k]==1 for k in keys)
        assert all(messages.attempts['quote-reminder/'+r['id']]==0 for r in excluded)
        assert {m['to'] for k,m in messages.items() if k in keys}=={r['email'] for r in open_quotes}
        page=client.new_page()
        admin=team.new_page()
        examples=[]
        for r in open_quotes:
            locale=r['locale']
            mail=messages['quote-reminder/'+r['id']]
            link=LINK.search(mail['text']).group()
            assert mail['to']==r['email'] and r['id'] in mail['text'] and link!=r['link']
            assert ('تذكير بقرب انتهاء' if locale=='ar' else 'expires soon') in mail['subject']
            original=customer_api(client,base,r['link']).json()['quote']
            reminder=customer_api(client,base,link).json()['quote']
            assert original['reference']==reminder['reference']==r['id']
            assert original['expiresAt']==reminder['expiresAt'] and reminder['status']=='sent'
            page.goto(link,wait_until='domcontentloaded')
            expect(page.locator('html')).to_have_attribute('lang',locale)
            check_total(page,locale,r['total'])
            formatted=page.evaluate("""([lang,expiry,total])=>{
              const ar=lang==='ar', locale=ar?'ar-QA-u-nu-arab':'en-GB';
              return [new Intl.DateTimeFormat(locale,{calendar:'gregory',timeZone:'Asia/Qatar',dateStyle:'full',timeStyle:'short'}).format(expiry),
                new Intl.NumberFormat(locale,{style:'currency',currency:'QAR',currencyDisplay:ar?'symbol':'code'}).format(total)]}""",[locale,reminder['expiresAt'],r['total']])
            normalize=lambda x: re.sub(r'[\s\u200e\u200f\u061c]+',' ',x).strip()
            for value in formatted: assert normalize(value) in normalize(mail['text']),(value,mail['text'].splitlines()[2:4])
            if r['label']=='jewellery':
                examples.append((locale,mail['subject'],mail['text'].replace(link,'[رابط العرض]' if locale=='ar' else '[Quote link]').replace(r['id'],r['id'][:8])))
                admin.goto(base+'/site/#/admin')
                language(admin,locale)
                if admin.locator('#back-admin').count(): admin.locator('#back-admin').click()
                admin.locator('[data-enquiry="'+r['enquiry']+'"]').click()
                expect(history_card(admin,r['id']).locator('.expiry-reminder')).to_contain_text('تذكير انتهاء الصلاحية' if locale=='ar' else 'Expiry reminder')
            page.locator('#approve').click()
            page.locator('#confirm-action').click()
            expect(page.locator('.notice')).to_have_text('تم تسجيل موافقتك. شكراً لك.' if locale=='ar' else 'Your approval has been recorded. Thank you.')
            assert customer_api(client,base,r['link'],'approve').status==409
            assert customer_api(client,base,r['link']).json()['quote']['status']=='accepted'
            if r['label']=='jewellery':
                shift_delivery(database,r,remaining=-1000)
                assert all(customer_api(client,base,url).status==410 for url in (r['link'],link))
        assert sweep()['sent']==0 and no_reminders()==keys
        counts={name:sum(r['scenario']==name for r in excluded) for name in dict.fromkeys(r['scenario'] for r in excluded)}
        report(artifacts,open_quotes,counts,examples)
        # Simulate an acknowledgement failure. Re-running an ambiguous dispatch must not re-send it.
        indeterminate=fixture(client,team,base,messages,sample,'en','unconfirmed_receipt',tomorrow,database)
        key='quote-reminder/'+indeterminate['id']
        messages.on_reminder=lambda k:k!=key
        result=sweep()
        assert result['uncertain']==1 and result['sent']==0 and key not in messages
        messages.on_reminder=None
        assert sweep()['sent']==0 and messages.attempts[key]==1
        history=team.request.get(base+'/api/admin?id='+indeterminate['enquiry']).json()['quotes']
        assert history[0]['reminder_status']=='uncertain'
        recorded=client.request.get(job_url,headers=runner_headers).json()['lastRun']
        assert recorded['status']=='checked' and recorded['checked_at']>=result['checkedAt']
        print(f'PASS: 26 bilingual QAR reminders and approvals, {len(excluded)} excluded quotes, no duplicate attempts, and a separate unconfirmed delivery.',flush=True)
    finally:
        messages.on_reminder=None
        client.close()
        team.close()
