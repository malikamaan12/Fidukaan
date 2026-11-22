"""Decline, expire and replace real local quote deliveries. Only sample mail reaches the loopback inbox."""
from contextlib import closing
from datetime import date, datetime, timedelta, timezone
from html import escape
import json
import re
import sqlite3
import time
from uuid import uuid4

from playwright.sync_api import expect
from production_quote_checks import OBJ
from quote_revision_checks import samples, save_draft, history_card, send_quote, respond, check_total

DAY=86_400_000
DOHA=timezone(timedelta(hours=3))
SERVICE_NAMES={'seo':'SEO','social':'Social media','software':'Custom software','ai':'AI solutions','video':'Video production',
               'website':'Website building','courtyard-house':'Courtyard House','tide-objects':'Tide Objects',
               '3d-printing':'3D printing','uv-printing':'UV printing','decor':'Decorative items','gift':'Custom gifts','jewellery':'Name jewellery'}


def fixture_database(state):
    matches=[]
    for path in (state/'v3'/'d1').rglob('*.sqlite'):
        with closing(sqlite3.connect(path)) as db:
            if db.execute("SELECT 1 FROM sqlite_master WHERE type='table' AND name='quote_deliveries'").fetchone(): matches.append(path)
    assert len(matches)==1,'Expected one isolated quote database'
    return matches[0]


def age_sample(database,enquiry,quote_id,remaining_ms=None):
    # Move only the timestamps of this synthetic, already-delivered offer and its enquiry.
    # Ordinary API requests and the browser continue using the real system clock.
    with closing(sqlite3.connect(database,timeout=10)) as db, db:
        row=db.execute("""SELECT d.created_at,d.expires_at,q.valid_until FROM quote_deliveries d
            JOIN quotes q ON q.id=d.quote_id JOIN enquiries e ON e.id=q.enquiry_id
            WHERE q.id=? AND e.id=? AND e.email LIKE '%@example.invalid' AND d.status='sent'""",(quote_id,enquiry)).fetchone()
        assert row
        sent,expiry,valid=row
        if valid:
            day_after=date.fromisoformat(valid)+timedelta(days=1)
            day_end=int(datetime.combine(day_after,datetime.min.time(),DOHA).timestamp()*1000)
            assert expiry==min(sent+30*DAY,day_end)
        else: assert expiry==sent+30*DAY
        if remaining_ms is not None:
            assert not valid
            shift=expiry-int(time.time()*1000)-remaining_ms
        else:
            shift=(7 if valid else 31)*DAY
        historical_date=(date.fromisoformat(valid)-timedelta(days=shift//DAY)).isoformat() if valid else ''
        db.execute('UPDATE enquiries SET created_at=created_at-? WHERE id=?',(shift,enquiry))
        db.execute('UPDATE quotes SET created_at=created_at-?,valid_until=? WHERE id=?',(shift,historical_date,quote_id))
        db.execute('UPDATE quote_deliveries SET created_at=created_at-?,sent_at=sent_at-?,expires_at=expires_at-? WHERE quote_id=?',
                   (shift,shift,shift,quote_id))
        return historical_date


def customer_api(customer,base,link,action='view',**extra):
    return customer.request.post(base+'/api/quote-access',data=dict(token=link.split('#')[1],action=action,**extra))


def open_team(team,base,enquiry,language,locale,status=None):
    if team.url=='about:blank': team.goto(base+'/site/#/admin',wait_until='domcontentloaded')
    else: team.reload(wait_until='domcontentloaded')
    language(team,locale)
    if status: team.locator('#admin-status').select_option(status)
    team.locator(f'[data-enquiry="{enquiry}"]').click()


def verify_closed_api(customer,base,link,closed,locale):
    for action in ('approve','decline','request-changes'):
        response=customer_api(customer,base,link,action,note='Sample request')
        assert response.status==(409 if closed=='declined' else 410),(action,response.status)
    if closed=='expired':
        for action in ('view','design-file'):
            response=customer_api(customer,base,link,action)
            assert response.status==410 and response.json()=={'code':'expired','language':locale}


def close_quote(review,customer,base,database,enquiry,quote_id,old_link,label,closed,locale,language,artifacts):
    ar=locale=='ar'
    if closed=='declined':
        review.locator('#decline').click()
        if label=='courtyard-house':
            review.locator('#cancel-action').click()
            expect(review.locator('#approve')).to_be_enabled()
            review.locator('#decline').click()
        result=respond(review,base)
        assert result['status']=='declined' and result['respondedAt']
        review.reload(wait_until='domcontentloaded')
        expect(review.locator('.notice')).to_have_text('رفضت عرض السعر. سُجّل قرارك لدى الفريق.' if ar else 'You declined this quote. Your decision has been recorded.')
    else:
        timer=label=='courtyard-house'
        if label=='website': review.locator('#approve').click()
        age_sample(database,enquiry,quote_id,4500 if timer else None)
        if label=='website':
            # This confirmation was opened while the quote was still valid.
            with review.expect_response(lambda r:r.url==base+'/api/quote-access' and r.request.method=='POST') as refused:
                review.locator('#confirm-action').click()
            assert refused.value.status==410
        else:
            review.reload(wait_until='domcontentloaded')
            if timer: expect(review.locator('#approve')).to_be_visible()
        expect(review.locator('h1')).to_have_text('انتهت صلاحية عرض السعر' if ar else 'This quote has expired',timeout=12000)
        # An expired email link carries its own language, including on a first visit.
        review.goto('about:blank')
        review.goto(old_link,wait_until='domcontentloaded')
        expect(review.locator('html')).to_have_attribute('lang',locale)
        expect(review.locator('html')).to_have_attribute('dir','rtl' if ar else 'ltr')
        expect(review.locator('h1')).to_have_text('انتهت صلاحية عرض السعر' if ar else 'This quote has expired')
        language(review,'en' if ar else 'ar')
        expect(review.locator('h1')).to_have_text('This quote has expired' if ar else 'انتهت صلاحية عرض السعر')
        language(review,locale)
        expect(review.locator('.totals, .tide-scope, #download-design')).to_have_count(0)
    expect(review.locator('#approve, #decline, #request-changes, #confirm-action')).to_have_count(0)
    verify_closed_api(customer,base,old_link,closed,locale)
    if artifacts and label=='jewellery':
        review.screenshot(path=artifacts/f'{closed}-{locale}.jpg',full_page=True)


def cycle(owner,customer,team,review,base,messages,language,database,locale,closed,sample,index,artifacts):
    label,service,design,rates,total=sample
    ar=locale=='ar'
    today=datetime.now(DOHA).date()
    email=f'fresh-{label}-{closed}-{locale}-{uuid4().hex[:6]}@example.invalid'
    fields=dict(name='عميل تجريبي' if ar else 'Sample customer',email=email,service=service,language=locale,details='',design=json.dumps(design))
    if service=='3d-printing': fields['file']={'name':'model.obj','mimeType':'application/octet-stream','buffer':OBJ}
    saved=customer.request.post(base+'/api/enquiries',multipart=fields)
    assert saved.status==201,saved.text()
    enquiry=saved.json()['id']
    open_team(team,base,enquiry,language,locale)
    form=team.locator('#quote-form')
    expect(form.locator('#quote-total')).to_have_text(f'{total:.2f} QAR')
    original_valid=(today+timedelta(days=2)).isoformat()
    if closed=='expired' and (index%2==0 or label=='courtyard-house'): original_valid=''
    terms='تشمل الأسعار النطاق الموضّح.' if ar else 'Prices cover the scope shown.'
    form.locator('[name=validUntil]').fill(original_valid)
    form.locator('[name=terms]').fill(terms)
    first=save_draft(team)
    original_link=send_quote(team,base,messages,first,email,locale)
    review.goto(original_link,wait_until='domcontentloaded')
    check_total(review,locale,total)
    initial=customer_api(customer,base,original_link).json()['quote']
    assert initial['reference']==first and initial['validUntil']==original_valid and not initial['fresh']
    assert [(item['quantity'],item['price']) for item in initial['items']]==rates
    close_quote(review,customer,base,database,enquiry,first,original_link,label,closed,locale,language,artifacts)

    url=base+'/api/admin?id='+enquiry
    record=owner.request.get(url).json()
    previous=record['quotes'][0]
    assert previous['status']==previous['delivery_status']==record['enquiry']['status']==closed
    assert bool(previous['responded_at'])==(closed=='declined')
    resend=owner.request.post(base+'/api/quote-send',data={'enquiryId':enquiry,'quoteId':first})
    assert resend.status==409
    open_team(team,base,enquiry,language,locale,closed)
    card=history_card(team,first)
    badge={'declined':('Declined','مرفوض'),'expired':('Expired','منتهي الصلاحية')}[closed][ar]
    expect(card.locator('.status-badge')).to_have_text(badge)
    if closed=='expired' and label=='website':
        update=team.locator('#update-enquiry')
        update.locator('[name=notes]').fill('Customer requested a new offer.')
        update.locator('button').click()
        expect(update.locator('#update-status')).to_have_text('تم الحفظ.' if ar else 'Saved.')
        assert owner.request.get(url).json()['enquiry']['status']=='expired'
    card.get_by_role('button',name='إنشاء عرض سعر جديد' if ar else 'Create fresh quote',exact=True).click()
    expect(form.locator('[name=validUntil]')).to_have_value('')
    expect(form.locator('[name=validUntil]')).to_have_attribute('min',today.isoformat())
    expect(form.locator('[name=language]')).to_have_value(locale)
    expect(form.locator('[name=terms]')).to_have_value(terms)
    expect(form.locator('#fresh-validity')).to_be_visible()
    valid=(today+timedelta(days=14)).isoformat() if closed=='declined' else ''
    change=-15 if closed=='declined' else 10.5
    new_price=rates[0][1]+change
    new_total=total+rates[0][0]*change
    form.locator('.quote-row .price').first.fill(f'{new_price:.2f}')
    form.locator('[name=validUntil]').fill(valid)
    new_terms='تشمل الأسعار الجديدة مراجعة واحدة للتفاصيل.' if ar else 'The new prices include one review of the brief.'
    form.locator('[name=terms]').fill(new_terms)
    expect(form.locator('#quote-total')).to_have_text(f'{new_total:.2f} QAR')
    fresh=save_draft(team)
    assert fresh!=first and owner.request.get(url).json()['enquiry']['status']==closed
    new_link=send_quote(team,base,messages,fresh,email,locale,fresh=True)
    assert new_link!=original_link and owner.request.get(url).json()['enquiry']['status']=='quoted'
    review.goto(new_link,wait_until='domcontentloaded')
    expect(review.locator('h1')).to_have_text('عرض السعر الجديد' if ar else 'Your new quote')
    expect(review.locator('html')).to_have_attribute('dir','rtl' if ar else 'ltr')
    expect(review.locator('.terms')).to_have_text(new_terms)
    check_total(review,locale,new_total)
    q=customer_api(customer,base,new_link).json()['quote']
    assert q['reference']==fresh and q['revisionOf']==first and q['fresh'] and q['status']=='sent' and q['currency']=='QAR'
    assert q['serviceBrief']==initial['serviceBrief'] and q['catalogue']==initial['catalogue']
    assert q['items'][1:]==initial['items'][1:] and q['items'][0]=={**initial['items'][0],'price':new_price}
    assert q['terms']==new_terms and q['validUntil']==valid and q['expiresAt']>q['serverNow']
    if valid:
        assert q['expiresAt']==int(datetime.combine(date.fromisoformat(valid)+timedelta(days=1),datetime.min.time(),DOHA).timestamp()*1000)
    else: assert 30*DAY-60000 < q['expiresAt']-q['serverNow'] <= 30*DAY
    if service=='3d-printing': assert customer_api(customer,base,new_link,'design-file').body()==OBJ
    language(review,'en' if ar else 'ar')
    check_total(review,'en' if ar else 'ar',new_total)
    language(review,locale)
    assert review.evaluate('document.documentElement.scrollWidth<=innerWidth+1')
    review.locator('#approve').click()
    approved=respond(review,base)
    assert approved['status']=='accepted' and approved['reference']==fresh
    review.reload(wait_until='domcontentloaded')
    expect(review.locator('.notice')).to_have_text('تم تسجيل موافقتك. شكراً لك.' if ar else 'Your approval has been recorded. Thank you.')
    check_total(review,locale,new_total)
    if artifacts and label=='jewellery':
        review.screenshot(path=artifacts/f'fresh-{closed}-{locale}-approved.jpg',full_page=True)
    verify_closed_api(customer,base,original_link,closed,locale)
    assert customer_api(customer,base,new_link,'approve').status==409
    record=owner.request.get(url).json()
    versions={item['id']:item for item in record['quotes']}
    assert set(versions)=={first,fresh} and record['enquiry']['status']=='accepted'
    kept=versions[first]
    assert kept['status']==kept['delivery_status']==closed and kept['responded_at']==previous['responded_at']
    assert (kept['items'],kept['terms'],kept['valid_until'],kept['expires_at'])==(previous['items'],previous['terms'],previous['valid_until'],previous['expires_at'])
    assert versions[fresh]['status']==versions[fresh]['delivery_status']=='accepted' and versions[fresh]['responded_at']
    assert len([m for m in messages.values() if m['to']==email])==2
    print(f'{label} {locale} {closed}: QAR {total:,.2f} -> {new_total:,.2f}, fresh offer approved',flush=True)
    return label,locale,closed,total,new_total


def write_report(artifacts,results):
    rows=''.join(f'<tr><th scope="row">{escape(SERVICE_NAMES[label])}</th><td>{"Arabic" if lang=="ar" else "English"}</td><td>{state.title()}</td><td>{initial:,.2f}</td><td>{final:,.2f}</td><td>Approved</td></tr>'
                 for label,lang,state,initial,final in sorted(results,key=lambda r:(SERVICE_NAMES[r[0]],r[1]!='en',r[2])))
    (artifacts/'fresh-quote-results.html').write_text(f'''<!doctype html><html lang="en"><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1"><title>Dukaan · Fresh quote approvals</title>
<style>body{{font:1rem/1.5 system-ui,sans-serif;color:#182236;max-width:64rem;margin:3rem auto;padding:0 1rem}}h1{{line-height:1.1}}table{{border-collapse:collapse;width:100%}}th,td{{padding:.65rem;text-align:left;border-bottom:1px solid #dce1e6}}thead{{background:#ecf2fa}}div{{overflow:auto}}</style>
<h1>Fresh quote approvals</h1><p>{len(results)} sample approvals across 10 services. Each customer received a separate offer after the first quote was declined or expired. Prices are in Qatari riyals (QAR).</p>
<p>Mail went to a local test inbox. Expiry was exercised by ageing individual test deliveries in an isolated database. Cases covered the 30-day link limit, the selected validity date in Doha and a quote expiring while open.</p>
<div><table><thead><tr><th>Service or example</th><th>Language</th><th>Original status</th><th>Original QAR</th><th>Fresh QAR</th><th>Customer decision</th></tr></thead><tbody>{rows}</tbody></table></div></html>''',encoding='utf-8')


def check_fresh_quotes(browser,base,messages,language,headers,artifacts,state):
    database=fixture_database(state)
    results=[]
    for locale in ('en','ar'):
        options={'viewport':{'width':390 if locale=='ar' else 1360,'height':870},'locale':'en-GB','reduced_motion':'reduce'}
        owner=browser.new_context(**options,extra_http_headers=headers)
        customer=browser.new_context(**options)
        try:
            for ctx in (owner,customer):
                ctx.set_default_timeout(15000)
                ctx.route(re.compile(r'^https?://(?!127\.0\.0\.1:)'),lambda route:route.abort())
            team=owner.new_page()
            review=customer.new_page()
            for index,sample in enumerate(samples(locale)):
                for closed in ('declined','expired'):
                    results.append(cycle(owner,customer,team,review,base,messages,language,database,locale,closed,sample,index,artifacts))
        finally:
            owner.close()
            customer.close()
    assert len(results)==len({r[:3] for r in results})==52
    if artifacts: write_report(artifacts,results)
