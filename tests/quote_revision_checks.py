"""Exercise real customer links, owner revisions and a loopback mail fixture for every service."""
from datetime import date, timedelta
from html import escape
import json
import re
from uuid import uuid4

from playwright.sync_api import expect
from production_quote_checks import CASES as PRODUCT_CASES, OBJ
from service_quote_checks import CASES as DIGITAL_CASES, ARABIC_DIGITS
from website_quote_checks import CASES as WEBSITE_CASES


def samples(locale):
    ar=locale=='ar'
    launch=(date.today()+timedelta(days=75)).isoformat()
    for service,choices in DIGITAL_CASES.items():
        project,scope,rates,total=choices[int(ar)]
        yield service,service,dict(kind='portfolio',serviceCode=service,referenceCode=project,quoteScope=scope),rates,total
    for entry,language,pages,languages,booking,rates,total in WEBSITE_CASES:
        if language!=locale: continue
        spec=dict(pageCount=pages,siteLanguages=languages,bookingNeeds=booking,launchDate=launch)
        design=dict(kind='service',serviceCode='websites',quoteScope=spec)
        if entry=='courtyard-house': design.update(kind='portfolio',referenceCode=entry)
        yield entry if entry=='courtyard-house' else 'website','websites',design,rates,total
    count=8 if ar else 12
    tide=dict(kind='portfolio',serviceCode='websites',referenceCode='tide-objects',productCount=count,
              catalogueLanguages='ar' if ar else 'both',targetLaunchDate=launch)
    yield 'tide-objects','websites',tide,[(1,1500),(count,25)]+([] if ar else [(count,15)]),1700 if ar else 1980
    for key,choices in PRODUCT_CASES.items():
        scope,rates,total=choices[int(ar)]
        service='gifts' if key in ('gift','jewellery') else key
        kind={'3d-printing':'print','gift':'gift','jewellery':'jewellery'}.get(key,'service')
        yield key,service,dict(kind=kind,serviceCode=service,quoteScope=scope),rates,total


def save_draft(team):
    cards=team.locator('#quote-history [data-print]')
    previous=set(cards.evaluate_all('(buttons)=>buttons.map(b=>b.dataset.print)'))
    with team.expect_response(lambda r:r.url.endswith('/api/admin') and r.request.method=='POST') as result:
        team.locator('#quote-form button.pill').click()
    assert result.value.status==201, result.value.text()
    expect(cards).to_have_count(len(previous)+1)
    added=set(cards.evaluate_all('(buttons)=>buttons.map(b=>b.dataset.print)'))-previous
    assert len(added)==1
    return added.pop()


def history_card(team,quote_id):
    return team.locator('.quote-history-card').filter(has=team.locator(f'[data-revise="{quote_id}"]'))


def send_quote(team,base,messages,quote_id,email,locale,revised=False,*,fresh=False):
    ar=locale=='ar'
    text=('مراجعة التعديل وإرساله' if ar else 'Review & send revision') if revised else ('مراجعة وإرسال' if ar else 'Review & send')
    if fresh: text='مراجعة العرض الجديد وإرساله' if ar else 'Review & send fresh quote'
    card=history_card(team,quote_id)
    card.get_by_role('button',name=text,exact=True).click()
    with team.expect_response(lambda r:r.url==base+'/api/quote-send' and r.request.method=='POST') as result:
        card.locator('.delivery-confirm .pill').click()
    assert result.value.status==200,result.value.text()
    expect(card.locator('.delivery-status')).to_contain_text('قبلت خدمة البريد' if ar else 'Accepted by the email gateway')
    mail=messages['quote/'+quote_id]
    subject=('عرض السعر المعدّل' if ar else 'Your revised quote') if revised else ('عرض السعر' if ar else 'Your quote')
    if fresh: subject='عرض السعر الجديد' if ar else 'Your new quote'
    assert mail['to']==email and mail['subject'].startswith(subject)
    return re.search(re.escape(base)+r'/site/quote\.html#[a-f0-9]{64}',mail['text']).group()


def respond(page,base):
    with page.expect_response(lambda r:r.url==base+'/api/quote-access' and r.request.method=='POST') as result:
        page.locator('#confirm-action').click()
    assert result.value.status==200,result.value.text()
    return result.value.json()['quote']


def check_total(page,locale,total):
    value=f'{total:,.2f}'
    if locale=='ar': value=value.translate(str.maketrans('0123456789,.','٠١٢٣٤٥٦٧٨٩٬٫'))
    expect(page.locator('.totals .total bdi')).to_contain_text(value)


def cycle(owner,customer,team,review,base,messages,language,locale,sample,artifacts):
    label,service,design,rates,total=sample
    ar=locale=='ar'
    email=f'{label}-{locale}-{uuid4().hex[:7]}@example.invalid'
    fields=dict(name='عميل تجريبي' if ar else 'Sample customer',email=email,service=service,language=locale,details='',design=json.dumps(design))
    if service=='3d-printing': fields['file']={'name':'model.obj','mimeType':'application/octet-stream','buffer':OBJ}
    saved=customer.request.post(base+'/api/enquiries',multipart=fields)
    assert saved.status==201,saved.text()
    enquiry=saved.json()['id']
    team.goto(base+'/site/#/admin',wait_until='domcontentloaded')
    if team.locator('#back-admin').count(): team.locator('#back-admin').click()
    # Refresh the list after creating this case in the customer session.
    team.reload(wait_until='domcontentloaded')
    language(team,locale)
    team.locator(f'[data-enquiry="{enquiry}"]').click()
    form=team.locator('#quote-form')
    expect(form.locator('#quote-total')).to_have_text(f'{total:.2f} QAR')
    first_terms='تسري هذه الأسعار على النطاق الموضّح.' if ar else 'Prices cover the scope shown.'
    valid=(date.today()+timedelta(days=14)).isoformat()
    form.locator('[name=validUntil]').fill(valid)
    form.locator('[name=terms]').fill(first_terms)
    quote_id=save_draft(team)
    old_link=send_quote(team,base,messages,quote_id,email,locale)
    review.goto(old_link,wait_until='domcontentloaded')
    expect(review.locator('html')).to_have_attribute('lang',locale)
    check_total(review,locale,total)
    token=old_link.split('#')[1]
    def access(link_token,action,**kwargs):
        return customer.request.post(base+'/api/quote-access',data=dict(token=link_token,action=action,**kwargs))
    original=access(token,'view').json()['quote']
    assert original['reference']==quote_id and original['revisionOf'] is None and original['currency']=='QAR'
    assert [(x['quantity'],x['price']) for x in original['items']]==rates
    assert original['validUntil']==valid and original['terms']==first_terms
    review.locator('#request-changes').click()
    text=review.locator('#change-note')
    note=('أرجو تخفيض سعر الوحدة في البند الأول بمقدار ١٢٫٥٠ ر.ق.\nوأرغب في مراجعة واحدة قبل بدء العمل.' if ar else
          'Please reduce the first unit price by QAR 12.50.\nPlease include one review before work starts.')
    if label=='courtyard-house':
        review.locator('#confirm-action').click()
        expect(text).to_have_attribute('aria-invalid','true')
        for bad in ('  ','x'*2001,[]):
            assert access(token,'request-changes',note=bad).status==400
        expect(review.locator('#response-error')).not_to_be_empty()
    text.fill(note)
    language(review,'en' if ar else 'ar')
    expect(text).to_have_value(note)
    language(review,locale)
    requested=respond(review,base)
    assert requested['status']=='changes_requested' and requested['changeRequest']==note
    expect(review.locator('.quote-change-note p')).to_have_text(note)
    expect(review.locator('#approve')).to_have_count(0)
    review.reload(wait_until='domcontentloaded')
    expect(review.locator('.notice')).to_have_text('أُرسل طلب التعديل إلى الفريق.' if ar else 'Your change request has been sent to the team.')
    assert access(token,'approve').status==409 and access(token,'request-changes',note='Second note').status==409
    team.reload(wait_until='domcontentloaded')
    team.locator('#admin-status').select_option('changes_requested')
    team.locator(f'[data-enquiry="{enquiry}"]').click()
    old_card=history_card(team,quote_id)
    expect(old_card.locator('.revision-note p')).to_have_text(note)
    expect(old_card.locator('.status-badge')).to_have_text('طلب العميل تعديلاً' if ar else 'Changes requested')
    old_card.locator('[data-revise]').click()
    expect(form.locator('#revision-request p')).to_have_text(note)
    expect(form.locator('[name=validUntil]')).to_have_value(valid)
    expect(form.locator('[name=terms]')).to_have_value(first_terms)
    expect(form.locator('[name=language]')).to_have_value(locale)
    revised_terms='يشمل العرض مراجعة واحدة قبل بدء العمل.' if ar else 'One review before work starts is included.'
    new_price=rates[0][1]-12.50
    form.locator('.quote-row .price').first.fill(f'{new_price:.2f}')
    form.locator('[name=terms]').fill(revised_terms)
    revised_total=total-rates[0][0]*12.50
    expect(form.locator('#quote-total')).to_have_text(f'{revised_total:.2f} QAR')
    revision=save_draft(team)
    assert revision!=quote_id
    new_link=send_quote(team,base,messages,revision,email,locale,True)
    assert old_link!=new_link
    record_url=base+'/api/admin?id='+enquiry
    assert owner.request.get(record_url).json()['enquiry']['status']=='quoted'
    # Follow the second email in the same tab as the first. Only the fragment changes.
    destination=review.url.split('#')[0]+'#'+new_link.split('#')[1] if label=='courtyard-house' else new_link
    review.goto(destination,wait_until='domcontentloaded')
    expect(review.locator('h1')).to_have_text('عرض السعر المعدّل' if ar else 'Your revised quote')
    expect(review.locator('.quote-change-note p')).to_have_text(note)
    expect(review.locator('.terms')).to_have_text(revised_terms)
    check_total(review,locale,revised_total)
    other='en' if ar else 'ar'
    language(review,other)
    check_total(review,other,revised_total)
    language(review,locale)
    assert review.evaluate('document.documentElement.scrollWidth<=innerWidth+1')
    new_token=new_link.split('#')[1]
    before=access(new_token,'view').json()['quote']
    assert before['serviceBrief']==original['serviceBrief'] and before['catalogue']==original['catalogue']
    assert before['revisionOf']==quote_id and before['previousChangeRequest']==note and before['changeRequest'] is None
    assert before['items'][1:]==original['items'][1:] and before['items'][0]=={**original['items'][0],'price':new_price}
    if service=='3d-printing': assert access(new_token,'design-file').body()==OBJ
    review.locator('#approve').click()
    approved=respond(review,base)
    assert approved['status']=='accepted' and approved['reference']==revision
    expect(review.locator('.notice')).to_have_text('تم تسجيل موافقتك. شكراً لك.' if ar else 'Your approval has been recorded. Thank you.')
    review.reload(wait_until='domcontentloaded')
    expect(review.locator('#approve')).to_have_count(0)
    check_total(review,locale,revised_total)
    if artifacts and label=='courtyard-house':
        review.screenshot(path=artifacts/f'courtyard-revised-{locale}.jpg',full_page=True)
    assert access(new_token,'approve').status==409 and access(token,'decline').status==409
    kept=access(token,'view').json()['quote']
    assert kept['items']==original['items'] and kept['terms']==first_terms and kept['status']=='changes_requested' and kept['changeRequest']==note
    record=owner.request.get(record_url).json()
    versions={q['id']:q for q in record['quotes']}
    assert set(versions)=={quote_id,revision} and record['enquiry']['status']=='accepted'
    assert versions[quote_id]['status']==versions[quote_id]['delivery_status']=='changes_requested'
    assert versions[revision]['status']==versions[revision]['delivery_status']=='accepted' and versions[revision]['revision_of']==quote_id
    assert all(q['responded_at'] and q['sent_at'] for q in versions.values())
    assert len([m for m in messages.values() if m['to']==email])==2
    print(f'{label} {locale} | QAR {total:,.2f} -> {revised_total:,.2f} | requested, resent, approved',flush=True)
    return label,locale,total,revised_total


def write_results(artifacts,results):
    names={'seo':'SEO','social':'Social media','software':'Custom software','ai':'AI solutions','video':'Video production',
           'website':'Website building','courtyard-house':'Courtyard House','tide-objects':'Tide Objects',
           '3d-printing':'3D printing','uv-printing':'UV printing','decor':'Decorative items','gift':'Custom gifts','jewellery':'Name jewellery'}
    rows=''.join(f'<tr><th scope="row">{escape(names[label])}</th><td>{("English","Arabic")[locale=="ar"]}</td><td>{old:,.2f}</td><td>{new:,.2f}</td><td>Approved</td></tr>'
                 for label,locale,old,new in sorted(results,key=lambda r:(names[r[0]],r[1]!='en')))
    (artifacts/'revision-results.html').write_text(f'''<!doctype html><html lang="en"><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1"><title>Dukaan · Quote revision results</title>
<style>body{{font:1rem/1.5 system-ui,sans-serif;color:#182236;max-width:64rem;margin:3rem auto;padding:0 1rem}}h1{{line-height:1.1}}table{{border-collapse:collapse;width:100%}}th,td{{padding:.65rem;text-align:left;border-bottom:1px solid #dce1e6}}thead{{background:#ecf2fa}}.results{{overflow:auto}}</style>
<h1>Quote revision results</h1><p>{len(results)} sample customer approvals recorded in a local test database. All amounts are in Qatari riyals (QAR). Each case used a test inbox for the original and revised quotes.</p>
<div class="results"><table><thead><tr><th>Service or example</th><th>Approval language</th><th>Original QAR</th><th>Revised QAR</th><th>Customer decision</th></tr></thead><tbody>{rows}</tbody></table></div></html>''',encoding='utf-8')


def check_version_order(browser,base,messages,headers):
    """A second request, two competing drafts and an unsolicited replacement share the same history."""
    ctx=browser.new_context()
    try:
        api=ctx.request
        scope=dict(pageCount=2,siteLanguages='en',bookingNeeds='none',launchDate=(date.today()+timedelta(days=30)).isoformat())
        design=dict(kind='service',serviceCode='websites',quoteScope=scope)
        email='version-order-'+uuid4().hex[:7]+'@example.invalid'
        form=dict(name='Version order sample',email=email,service='websites',language='en',details='',design=json.dumps(design))
        enq=api.post(base+'/api/enquiries',multipart=form).json()['id']
        def draft(price,parent=None):
            payload=dict(action='quote',id=enq,items=[dict(description='Design review',quantity=1,price=price)],revisionOf=parent)
            saved=api.post(base+'/api/admin',headers=headers,data=payload)
            assert saved.status==201
            return saved.json()['id']
        def send(q):
            return api.post(base+'/api/quote-send',headers=headers,data=dict(enquiryId=enq,quoteId=q))
        def reply(q,action='view',**kwargs):
            token=re.search(r'/site/quote\.html#([a-f0-9]{64})',messages['quote/'+q]['text']).group(1)
            return api.post(base+'/api/quote-access',data=dict(token=token,action=action,**kwargs))
        first=draft(575)
        assert send(first).status==200
        second=draft(550,first)
        assert send(second).status==200
        assert reply(first).json()['quote']['status']=='superseded' and reply(first,'approve').status==409
        note='Please include a design review.'
        assert reply(second,'request-changes',note=note).status==200
        third=draft(525,second)
        sibling=draft(535,second)
        assert send(third).status==200 and send(sibling).status==409 and send(third).status==409
        assert 'quote/'+sibling not in messages
        second_note='يرجى تعديل بند المراجعة مرة أخرى.'
        assert reply(third,'request-changes',note=second_note).status==200
        final=draft(512.50,third)
        assert send(final).status==200
        q=reply(final,'approve').json()['quote']
        assert q['status']=='accepted' and q['previousChangeRequest']==second_note and q['revisionOf']==third
        assert reply(third).json()['quote']['changeRequest']==second_note and reply(second).json()['quote']['changeRequest']==note
        assert send(draft(500,final)).status==409
        assert len([m for m in messages.values() if m['to']==email])==4
        print('Verified repeated requests, superseded links, competing drafts and duplicate send protection.',flush=True)
    finally:
        ctx.close()


def check_quote_revisions(browser,base,messages,language,headers,artifacts):
    results=[]
    for locale in ('en','ar'):
        options={'viewport':{'width':390 if locale=='ar' else 1360,'height':870},
                 'locale':'ar-QA' if locale=='ar' else 'en-GB','reduced_motion':'reduce'}
        owner=browser.new_context(**options,extra_http_headers=headers)
        customer=browser.new_context(**options)
        try:
            for ctx in (owner,customer):
                ctx.set_default_timeout(15000)
                ctx.route(re.compile(r'^https?://(?!127\.0\.0\.1:)'),lambda route:route.abort())
            team=owner.new_page()
            review=customer.new_page()
            for sample in samples(locale):
                results.append(cycle(owner,customer,team,review,base,messages,language,locale,sample,artifacts))
        finally:
            owner.close()
            customer.close()
    assert len(results)==len({(r[0],r[1]) for r in results})==26
    check_version_order(browser,base,messages,headers)
    if artifacts: write_results(artifacts,results)
