"""Check both customer entry points against the local quote delivery fixture."""
from datetime import date, timedelta
from uuid import uuid4
import json
import re

from playwright.sync_api import expect
from service_quote_checks import ARABIC_DIGITS, fill_scope, verify_quote


CASES = [
    ('editor','en',4,'en','none',[(1,1200),(4,300)],2400),
    ('contact','ar',5,'both','request',[(1,1200),(5,300),(5,100),(1,450)],3650),
    ('courtyard-house','en',8,'both','calendar',[(1,1200),(8,300),(8,100),(1,1200)],5600),
    ('courtyard-house','ar',6,'ar','calendar',[(1,1200),(6,300),(1,1200)],4200),
]


def open_enquiry(page,base,language,locale,entry,scope):
    form=page.locator('#enquiry')
    ar=locale=='ar'
    if entry=='courtyard-house':
        page.goto(base+'/site/#/portfolio/websites/courtyard-house')
        language(page,locale)
        page.locator('[data-stay-step="1"]').click()
        page.locator('[data-room=palm]').click()
        page.locator('[data-stay-step="2"]').click()
        stay=page.locator('[data-stay-form]')
        stay.locator('[name=arrival]').fill((date.today()+timedelta(days=7)).isoformat())
        stay.locator('[name=departure]').fill((date.today()+timedelta(days=10)).isoformat())
        stay.locator('[name=guests]').select_option('3')
        stay.locator('[type=submit]').click()
        expect(page.locator('[data-stay-edit]')).to_be_visible()
        page.locator('.pf-case-opening .pf-button').click()
        expect(form.locator('[name=launchDate]')).to_be_empty()
        expect(form.locator('[name=bookingNeeds]')).to_have_value('')
    elif entry=='editor':
        page.goto(base+'/site/#/service/websites')
        language(page,locale)
        page.locator('[data-choice]').first.click()
        editor=page.locator('#detail-form')
        editor.locator('#detail-notes').fill('A studio website with a project archive')
        fill_scope(editor,{**scope,'pageCount':3})
        editor.locator('[type=submit]').click()
        expect(form.locator('[name=pageCount]')).to_have_value('3')
        expect(form.locator('[name=launchDate]')).to_have_value(scope['launchDate'])
        form.locator('[name=bookingNeeds]').select_option('request')
        page.locator('#draft-summary a').click()
        expect(editor.locator('[name=bookingNeeds]')).to_have_value('request')
        fill_scope(editor,scope)
        editor.locator('[type=submit]').click()
        expect(form.locator('[name=pageCount]')).to_have_value(str(scope['pageCount']))
        expect(form.locator('[name=bookingNeeds]')).to_have_value(scope['bookingNeeds'])
        return
    else:
        page.goto(base+'/site/#/contact')
        language(page,locale)
        form.locator('[name=service]').select_option('websites')
    fill_scope(form,scope,ar)
    # A website and an SEO brief both have page counts, with different meanings.
    selector=form.locator('[name=service]')
    selector.select_option('seo')
    expect(form.locator('[name=pageCount]')).to_be_empty()
    form.locator('[name=pageCount]').fill('99')
    selector.select_option('websites')
    expect(form.locator('[name=pageCount]')).to_have_value(str(scope['pageCount']).translate(ARABIC_DIGITS) if ar else str(scope['pageCount']))


def check_website_summary(section,brief,locale):
    ar=locale=='ar'
    scope=brief['scope']
    labels=['عدد الصفحات','لغات الموقع','كيف تودّ أن يحجز الزوّار؟','التاريخ المستهدف لإطلاق الموقع'] if ar else [
        'Number of pages','Website languages','How should visitors book?','Target website launch date']
    languages={'en':('English','الإنجليزية'),'ar':('Arabic','العربية'),'both':('English and Arabic','العربية والإنجليزية')}
    booking={'none':('No booking needed','لا أحتاج إلى حجز'),'request':('Booking request form','نموذج طلب حجز'),
             'calendar':('Live booking calendar','تقويم للحجز المباشر')}
    pages=str(scope['pageCount'])
    expected=[pages.translate(ARABIC_DIGITS) if ar else pages,languages[scope['siteLanguages']][ar],booking[scope['bookingNeeds']][ar]]
    if 'project' in brief:
        labels.insert(0,'المشروع المرجعي' if ar else 'Portfolio reference')
        expected.insert(0,'بيت الفناء' if ar else 'Courtyard House')
    assert section.locator('dt').all_text_contents()==labels
    values=section.locator('dd').all_text_contents()
    assert values[:-1]==expected
    year=scope['launchDate'][:4]
    assert (year.translate(ARABIC_DIGITS) if ar else year) in values[-1]


def check_website_services(browser,base,messages,language,headers,artifacts):
    launch=(date.today()+timedelta(days=75)).isoformat()
    for entry,locale,pages,languages,booking,rates,total in CASES:
        ar=locale=='ar'
        scope=dict(pageCount=pages,siteLanguages=languages,bookingNeeds=booking,launchDate=launch)
        brief={'service':'websites','scope':scope}
        if entry=='courtyard-house': brief['project']=entry
        options={'viewport':{'width':390 if ar else 1360,'height':870},
                 'locale':'ar-QA' if ar else 'en-GB','reduced_motion':'reduce'}
        creator=browser.new_context(**options)
        owner=browser.new_context(**options,extra_http_headers=headers)
        customer=browser.new_context(**options)
        owner.route(re.compile(r'^https?://(?!127\.0\.0\.1:)'),lambda route:route.abort())
        for ctx in (creator,owner,customer): ctx.set_default_timeout(10000)
        try:
            page=creator.new_page()
            open_enquiry(page,base,language,locale,entry,scope)
            form=page.locator('#enquiry')
            expect(form.locator('.service-fields')).to_be_visible()
            email=f'website-{entry}-{locale}-{uuid4().hex[:7]}@example.invalid'
            form.locator('[name=name]').fill('عميل تجريبي' if ar else 'Example studio')
            form.locator('[name=email]').fill(email)
            filename='website-brief.pdf' if entry=='courtyard-house' else None
            if filename:
                form.locator('#attachment').set_input_files({'name':filename,'mimeType':'application/pdf','buffer':b'%PDF-1.4 website fixture'})
            language(page,'en' if ar else 'ar')
            if entry=='courtyard-house':
                page.locator('#draft-summary a').click()
                page.locator('.pf-case-opening .pf-button').click()
            language(page,locale)
            expect(form.locator('[name=email]')).to_have_value(email)
            expect(form.locator('[name=launchDate]')).to_have_value(launch)
            expect(form.locator('[name=siteLanguages]')).to_have_value(languages)
            expect(form.locator('[name=bookingNeeds]')).to_have_value(booking)
            if filename: assert form.locator('#attachment').evaluate('e=>e.files[0].name')==filename
            assert form.evaluate('e=>e.checkValidity()') and page.evaluate('document.documentElement.scrollWidth<=innerWidth+1')
            with page.expect_response(lambda r:r.url==base+'/api/enquiries' and r.request.method=='POST') as result:
                form.locator('[type=submit]').click()
            assert result.value.status==201, result.value.text()
            enquiry=result.value.json()['id']
            record=owner.request.get(base+'/api/admin?id='+enquiry,headers=headers).json()
            assert record['catalogueQuote'] is None and record['serviceQuote']['brief']==brief
            design=json.loads(record['enquiry']['design'])
            if entry=='editor': assert design['scopeCode']==[0] and design['goals']=='A studio website with a project archive'
            if entry=='courtyard-house': assert set(design)=={'kind','serviceCode','referenceCode','reference','quoteScope'}
            assert not any(m['to']==email for m in messages.values())
            verify_quote(owner,customer,base,messages,language,headers,artifacts,enquiry,email,locale,brief,rates,total,filename,
                         check_summary=check_website_summary)
        finally:
            for ctx in (creator,owner,customer): ctx.close()
