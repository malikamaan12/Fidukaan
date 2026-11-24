"""Digital service checks run by tide-quote-flow.py --digital-services on a loopback Worker."""
from datetime import date, timedelta
import json
import re
from uuid import uuid4

from playwright.sync_api import expect


# Each language has a different project and quantities. Expected unit rates are independent of the app.
CASES = {
    'seo': [
        ('sidra-bakehouse', dict(seoFocus='local', pageCount=6, contentLanguages='both', websiteUrl='https://sample.example/'), [(1,650),(6,90),(6,35)], 1400),
        ('frame-workshops', dict(seoFocus='technical', pageCount=8, contentLanguages='ar'), [(1,950),(8,90)], 1670)],
    'social': [
        ('after-hours-coffee', dict(platforms=['instagram','linkedin'], postsPerMonth=8, campaignMonths=2, contentLanguages='both'), [(4,300),(16,110),(16,25)], 3360),
        ('lantern-market', dict(platforms=['instagram','tiktok','facebook'], postsPerMonth=6, campaignMonths=1, contentLanguages='ar'), [(3,300),(6,110)], 1560)],
    'software': [
        ('print-room', dict(appType='portal', workflowCount=3, integrationCount=2), [(1,3000),(3,650),(2,800)], 6550),
        ('kit-library', dict(appType='dashboard', workflowCount=2, integrationCount=0), [(1,2300),(2,650)], 3600)],
    'ai': [
        ('bilingual-desk', dict(useCase='assistant', sourceCount=2, toolCount=1, workingLanguages='both'), [(1,1800),(2,180),(1,550),(1,450)], 3160),
        ('catalogue-studio', dict(useCase='documents', sourceCount=3, toolCount=0, workingLanguages='ar'), [(1,2400),(3,180)], 2940)],
    'video': [
        ('first-light', dict(productionStyle='ai', durationSeconds=30, formats=['landscape','portrait'], captionLanguages='both'), [(1,1100),(30,20),(1,180),(30,5),(30,5)], 2180),
        ('amber-hour', dict(productionStyle='live', durationSeconds=45, formats=['portrait'], captionLanguages='ar'), [(1,2200),(45,20),(45,5)], 3325)]
}
ARABIC_DIGITS = str.maketrans('0123456789','٠١٢٣٤٥٦٧٨٩')


def fill_scope(form,fields,arabic=False):
    for key,value in fields.items():
        control=form.locator(f'[name="{key}"]')
        if isinstance(value,list):
            for code in value: form.locator(f'[name="{key}"][value="{code}"]').check()
        elif isinstance(value,int):
            control.fill(str(value).translate(ARABIC_DIGITS) if arabic else str(value))
        elif control.evaluate('e=>e.tagName')=='SELECT':
            control.select_option(value)
        else:
            control.fill(value)


def flow(browser,base,messages,language,headers,artifacts,service,locale,case):
    arabic=locale=='ar'
    slug,fields,rates,total=case
    fields={**fields,'targetDate':(date.today()+timedelta(days=60)).isoformat()}
    email=f'{service}-{locale}-{uuid4().hex[:7]}@example.invalid'
    options={'viewport':{'width':390 if arabic else 1360,'height':870},
             'locale':'ar-QA' if arabic else 'en-GB','reduced_motion':'reduce'}
    creator=browser.new_context(**options)
    owner=browser.new_context(**options,extra_http_headers=headers)
    customer=browser.new_context(**options)
    owner.route(re.compile(r'^https?://(?!127\.0\.0\.1:)'),lambda route:route.abort())
    for context in (creator,owner,customer): context.set_default_timeout(10000)
    try:
        public=creator.new_page()
        public.goto(base+'/site/#/portfolio/'+service+'/'+slug)
        language(public,locale)
        public.locator('.pf-case-opening .pf-button').click()
        form=public.locator('#enquiry')
        expect(form.locator('.service-fields')).to_be_visible()
        fill_scope(form,fields,arabic)
        form.locator('[name=name]').fill('عميل تجريبي' if arabic else 'Example studio')
        form.locator('[name=email]').fill(email)
        form.locator('#attachment').set_input_files({'name':'scope.pdf','mimeType':'application/pdf','buffer':b'%PDF-1.4 test brief'})
        other='en' if arabic else 'ar'
        language(public,other)
        public.locator('#draft-summary a').click()
        public.locator('.pf-case-opening .pf-button').click()
        language(public,locale)
        expect(form.locator('[name=email]')).to_have_value(email)
        assert form.locator('#attachment').evaluate('e=>e.files[0].name')=='scope.pdf'
        assert form.evaluate('e=>e.checkValidity()')
        assert public.evaluate('document.documentElement.scrollWidth<=innerWidth+1')
        if artifacts and service=='video': public.screenshot(path=artifacts/f'video-{locale}-enquiry.jpg')
        with public.expect_response(lambda r:r.url==base+'/api/enquiries' and r.request.method=='POST') as result:
            form.locator('[type=submit]').click()
        assert result.value.status==201, result.value.text()
        enquiry=result.value.json()['id']
        assert not any(m['to']==email for m in messages.values())

        verify_quote(owner,customer,base,messages,language,headers,artifacts,enquiry,email,locale,
                     {'service':service,'project':slug,'scope':fields},rates,total,'scope.pdf')
    finally:
        for context in (creator,owner,customer): context.close()


def verify_quote(owner,customer,base,messages,language,headers,artifacts,enquiry,email,locale,brief,rates,total,filename=None,proof=None,check_summary=None,check_design=None):
    service=brief['service']
    example=brief['scope'].get('item') or service
    if service=='websites': example=brief.get('project','website')
    row_count=len(brief['scope'])+int('project' in brief)
    if 'printPlan' in brief['scope']:
        plan=brief['scope']['printPlan']
        row_count+=4+int(brief['scope']['material']!='resin')  # one plan expands into five or six visible rows
        if 'plateGap' in plan: row_count+=1+int(bool(rates))
        shape=plan.get('shape')
        if shape:
            row_count+=1+(2 if shape['kind']=='organiser' else int(bool(shape['text']))+int(shape['kind']=='keytag'))
            if shape.get('logo'): row_count+=4
            if shape.get('qr'): row_count+=5
            if 'back' in shape:
                back=shape['back']
                row_count+=int(not shape.get('text') and not shape.get('logo') and not shape.get('qr'))
                row_count+=int(bool(back['text']))+4*int(bool(back.get('logo')))+int(not back['text'] and not back.get('logo') and not back.get('qr'))
                if back.get('qr'): row_count+=5
    plan=brief['scope'].get('printPlan',{})
    compare_print_file=proof is not None and plan.get('shape',{}).get('back') and plan['units']=='mm' and plan['axis']=='z' and plan['scale']==100
    arabic=locale=='ar'
    other='en' if arabic else 'ar'
    team=owner.new_page()
    team.goto(base+'/site/#/admin')
    language(team,locale)
    if service=='storefront' or brief['scope'].get('uvPlan'):
        row_count=team.evaluate('([brief,locale])=>ServiceQuotes.summaryRows(brief,locale).length',[brief,locale])
    team.locator('[data-enquiry="'+enquiry+'"]').click()
    if brief['scope'].get('printPlan'):
        team.locator('[data-admin-model] summary').click()
        expect(team.locator('[data-admin-model] [data-view-controls]')).to_be_visible(timeout=15000)
        if brief['scope']['printPlan'].get('shape',{}).get('back'):
            team.locator('[data-admin-model] [data-print-flip]').click()
            expect(team.locator('[data-admin-model] .gift-surface')).to_have_attribute('data-face','back')
            if check_summary:check_summary(team.locator('.tide-scope').first,brief,locale)
        with team.expect_download() as team_stl:
            team.locator('[data-admin-model] [data-print-stl]').click()
        assert team_stl.value.suggested_filename==filename.rsplit('.',1)[0]+'-print-mm.stl'
        if compare_print_file:assert team_stl.value.path().read_bytes()==proof
        team.locator('[data-admin-model] summary').click()
    if check_design: check_design(team, '[data-admin-model]', 'team')
    draft=team.locator('#quote-form')
    rows=draft.locator('.quote-row')
    expect(rows).to_have_count(len(rates))
    expect(team.locator('.tide-scope dd')).to_have_count(row_count)
    expect(draft.locator('[name=language]')).to_have_value(locale)
    assert rows.evaluate_all("(rows)=>rows.map(r=>[+r.querySelector('.qty').value,+r.querySelector('.price').value])")==[list(v) for v in rates]
    expect(draft.locator('#quote-total')).to_have_text(f'{total:.2f} QAR')
    first_description=rows.first.locator('.desc').input_value()
    draft.locator('[name=language]').select_option(other)
    translated_description=rows.first.locator('.desc').input_value()
    assert first_description!=translated_description
    draft.locator('[name=language]').select_option(locale)
    draft.locator('button.pill').click()
    saved=team.locator('#quote-history [data-print]')
    expect(saved).to_have_count(1)
    quote_id=saved.get_attribute('data-print')
    card=team.locator('.quote-history-card').filter(has=team.locator('[data-print="'+quote_id+'"]'))
    card.locator('[data-print]').click()
    expect(team.locator('.quote-print-preview .tide-scope dd')).to_have_count(row_count)
    team.locator('[data-close]').click()
    card.get_by_role('button',name='مراجعة وإرسال' if arabic else 'Review & send').click()
    card.locator('.delivery-confirm .pill').click()
    expect(card.locator('.delivery-status')).to_contain_text('قبلت خدمة البريد' if arabic else 'Accepted by the email gateway')
    email_content=messages['quote/'+quote_id]
    assert email_content['to']==email and ('عرض السعر' if arabic else 'Your quote') in email_content['subject']
    link=re.search(re.escape(base)+r'/site/quote\.html#[a-f0-9]{64}',email_content['text']).group()

    review=customer.new_page()
    review.goto(link)
    expect(review.locator('#approve')).to_be_visible()
    expect(review.locator('html')).to_have_attribute('lang',locale)
    assert review.locator('html').get_attribute('dir')==('rtl' if arabic else 'ltr')
    scope=review.locator('.tide-scope')
    expect(scope.locator('dd')).to_have_count(row_count)
    if check_summary: check_summary(scope,brief,locale)
    expect(review.locator('tbody tr')).to_have_count(len(rates))
    expect(review.locator('tbody tr').first.locator('td').first).to_have_text(first_description)
    shown_amount=review.locator('.totals .total bdi').inner_text()
    amount=f'{total:,.2f}'
    if arabic: amount=amount.translate(str.maketrans('0123456789,.','٠١٢٣٤٥٦٧٨٩٬٫'))
    assert amount in shown_amount
    assert review.evaluate('document.documentElement.scrollWidth<=innerWidth+1')
    if service=='gifts' and brief['scope']['item']!='bespoke':
        review.locator('.customer-design summary').click()
        preview=review.locator('[data-design-preview]')
        expect(preview.locator('canvas')).to_be_visible()
        if brief['scope']['item']=='name-necklace':
            expect(preview).to_have_attribute('data-model-name',brief['scope']['inscription'])
        preview.locator('[data-turn=right]').click()
        expect(preview).to_have_attribute('data-yaw',re.compile(r'^[1-9][0-9]*$'))
        review.locator('.customer-design summary').click()
    if brief['scope'].get('printPlan'):
        review.locator('.customer-design summary').click()
        preview=review.locator('[data-design-preview=print]')
        expect(preview.locator('.proof-controls')).to_be_visible(timeout=15000)
        if brief['scope']['printPlan'].get('shape',{}).get('back'):
            preview.locator('[data-print-flip]').click()
            expect(preview.locator('.gift-surface')).to_have_attribute('data-face','back')
            preview.locator('[data-print-flip]').click()
            expect(preview.locator('.gift-surface')).to_have_attribute('data-face','front')
            if compare_print_file:
                with review.expect_download() as customer_stl:preview.locator('[data-print-stl]').click()
                assert customer_stl.value.path().read_bytes()==proof
        preview.locator('[data-turn=right]').click()
        review.locator('.customer-design summary').click()
    if proof:
        expect(review.locator('#download-design')).to_be_visible()
        with review.expect_download() as download:
            review.locator('#download-design').click()
        assert download.value.suggested_filename==filename
        assert download.value.path().read_bytes()==proof
    else:
        expect(review.locator('#download-design')).to_have_count(0)
    if check_design: check_design(review, '.customer-design', 'customer')
    review.locator('#approve').click()
    language(review,other)
    if check_summary: check_summary(scope,brief,other)
    expect(review.locator('tbody tr').first.locator('td').first).to_have_text(translated_description)
    expect(review.locator('#confirm-action')).to_be_visible()
    language(review,locale)
    with review.expect_response(lambda r:r.url==base+'/api/quote-access' and r.request.method=='POST') as accepted:
        review.locator('#confirm-action').click()
    quote=accepted.value.json()['quote']
    assert quote['status']=='accepted' and quote['currency']=='QAR'
    assert quote['serviceBrief']==brief, (quote['serviceBrief'],brief)
    assert not {'email','file_key','design','notes'}.intersection(quote)
    assert round(sum(row['quantity']*row['price'] for row in quote['items']),2)==total
    notice='تم تسجيل موافقتك. شكراً لك.' if arabic else 'Your approval has been recorded. Thank you.'
    expect(review.locator('.notice')).to_have_text(notice)
    review.reload()
    expect(review.locator('.notice')).to_have_text(notice)
    if artifacts and (service in ('websites','video') or brief['scope'].get('item')=='name-necklace'):
        review.screenshot(path=artifacts/f'{example}-{locale}-approved.jpg',full_page=True)
    assert customer.request.post(base+'/api/quote-access',data={'token':link.split('#')[1],'action':'approve'}).status==409
    record=owner.request.get(base+'/api/admin?id='+enquiry,headers=headers).json()
    design=json.loads(record['enquiry']['design'])
    assert design.get('referenceCode')==brief.get('project') and design['quoteScope']==brief['scope']
    assert record['enquiry']['file_name']==filename
    assert record['serviceQuote']['brief']==quote['serviceBrief']
    assert record['enquiry']['status']==record['quotes'][0]['status']==record['quotes'][0]['delivery_status']=='accepted'
    assert record['quotes'][0]['responded_at']
    if service in ('software','3d-printing') and not arabic:
        new_price=675.5 if service=='software' else 37.5
        new_description='Workflow with a review stage' if service=='software' else 'PETG material for the revised model'
        card.locator('[data-revise]').click()
        rows.nth(1).locator('.desc').fill(new_description)
        rows.nth(1).locator('.price').fill(f'{new_price:.2f}')
        draft.locator('button.pill').click()
        expect(team.locator('#quote-history [data-print]')).to_have_count(2)
        history=owner.request.get(base+'/api/admin?id='+enquiry,headers=headers).json()['quotes']
        revision=next(q for q in history if q['revision_of']==quote_id)
        line=json.loads(revision['items'])[1]
        assert revision['status']=='draft' and line['price']==new_price and line['description']==new_description
        previous=customer.request.post(base+'/api/quote-access',data={'token':link.split('#')[1],'action':'view'}).json()['quote']
        assert previous['status']=='accepted' and previous['items'][1]['price']==rates[1][1]
    print(f'{example} {locale} | QAR {total:,.2f} | customer and owner approval verified',flush=True)
    return team,review,quote_id,link


def entry_points(browser,base,headers,language):
    context=browser.new_context(reduced_motion='reduce')
    try:
        page=context.new_page()
        page.goto(base+'/site/#/contact')
        form=page.locator('#enquiry')
        service=form.locator('[name=service]')
        for key,cases in CASES.items():
            service.select_option(key)
            form_keys=set(form.locator('[data-scope-key]').evaluate_all('(els)=>els.map(e=>e.dataset.scopeKey)'))
            assert set(cases[0][1]).issubset(form_keys)
        service.select_option('seo')
        form.locator('[name=pageCount]').fill('٣')
        service.select_option('social')
        expect(form.locator('[name=pageCount]')).to_have_count(0)
        service.select_option('seo')
        expect(form.locator('[name=pageCount]')).to_have_value('٣')
        language(page,'ar')
        expect(form.locator('[name=pageCount]')).to_have_value('٣')
        page.goto(base+'/site/#/service/software')
        page.locator('[data-choice]').first.click()
        page.locator('#detail-notes').fill('مراجعة طلبات الطباعة')
        page.locator('#detail-form [type=submit]').click()
        fill_scope(form,CASES['software'][1][1],True)
        form.locator('[name=name]').fill('اختبار للمحرر')
        form.locator('[name=email]').fill('editor@example.invalid')
        with page.expect_response(lambda r:r.url==base+'/api/enquiries' and r.request.method=='POST') as sent:
            form.locator('[type=submit]').click()
        assert sent.value.status==201
        record=context.request.get(base+'/api/admin?id='+sent.value.json()['id'],headers=headers).json()
        design=json.loads(record['enquiry']['design'])
        assert design['kind']=='service' and design['scopeCode']==[0] and design['goals']=='مراجعة طلبات الطباعة'
        assert record['serviceQuote']['brief'].get('project') is None

        page.goto(base+'/site/#/contact/seo/sidra-bakehouse')
        service.select_option('ai')
        expect(form.locator('[name=seoFocus]')).to_have_count(0)
        assert page.locator('#draft-summary').count()==0
        fill_scope(form,CASES['ai'][0][1])
        form.locator('[name=name]').fill('Service switch')
        form.locator('[name=email]').fill('switch@example.invalid')
        with page.expect_response(lambda r:r.url==base+'/api/enquiries' and r.request.method=='POST') as sent:
            form.locator('[type=submit]').click()
        assert sent.value.status==201
        record=context.request.get(base+'/api/admin?id='+sent.value.json()['id'],headers=headers).json()
        assert record['serviceQuote']['brief']=={'service':'ai','scope':CASES['ai'][0][1]}
        for key,cases in CASES.items():
            slug,fields,_,_=cases[0]
            ref={'kind':'portfolio','serviceCode':key,'referenceCode':slug,'quoteScope':fields}
            form_data={'name':'Validation fixture','email':'scope@example.invalid','service':key,'language':'en','details':''}
            first_required=next(iter(fields))
            for change in [{'referenceCode':'tide-objects'},{'serviceCode':'websites'},
                           {'quoteScope':{k:v for k,v in fields.items() if k!=first_required}}]:
                rejected=context.request.post(base+'/api/enquiries',multipart={**form_data,'design':json.dumps({**ref,**change})})
                assert rejected.status==400, key
                if 'quoteScope' in change: assert rejected.json()['field']==first_required
        print('Service editor, general enquiries, service switching and API validation verified.',flush=True)
    finally:
        context.close()


def check_digital_services(browser,base,messages,language,headers,artifacts):
    entry_points(browser,base,headers,language)
    for key,cases in CASES.items():
        for locale,case in zip(('en','ar'),cases):
            flow(browser,base,messages,language,headers,artifacts,key,locale,case)
