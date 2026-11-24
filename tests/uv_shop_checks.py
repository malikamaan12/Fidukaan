"""Bilingual UV artwork, mixed-bag intake and customer approval in the disposable quote fixture."""
import io
import json
from uuid import uuid4

from PIL import Image, ImageDraw
from playwright.sync_api import expect

from service_quote_checks import verify_quote


def art(name,colour):
    im=Image.new('RGBA',(200,120))
    draw=ImageDraw.Draw(im)
    draw.ellipse((8,20,76,92),fill=colour)
    draw.rectangle((100,70,175,83),fill='#1335c9')
    output=io.BytesIO()
    im.save(output,format='PNG')
    return {'name':name,'mimeType':'image/png','buffer':output.getvalue()}


def inspect_proof(page,summary,files):
    page.locator(summary).click()
    preview=page.locator('[data-design-preview=uv]:visible').first
    expect(preview).to_have_attribute('data-renderer','uv')
    select=preview.locator('[data-proof-line]')
    for i,file in files.items():
        mixed=page.locator('[data-shop-proof-line]:visible')
        if mixed.count():mixed.select_option(str(i))
        if select.count(): select.select_option(str(i))
        expect(preview.locator('[data-proof-original]')).to_be_visible()
        with page.expect_download() as original: preview.locator('[data-proof-original]').click()
        assert original.value.suggested_filename==file['name']
        assert original.value.path().read_bytes()==file['buffer']
        preview.locator('[data-proof-mode]').select_option('white')
        expect(preview.locator('[data-proof-layer]')).to_be_visible()
    page.locator(summary).click()


def verify_enquiry(owner,customer,base,messages,language,headers,artifacts,enquiry,email,locale,rates,files,is_bag):
    record=owner.request.get(base+'/api/admin?id='+enquiry).json()
    brief=record['serviceQuote']['brief']
    if is_bag:
        assert [l['sku'] for l in brief['scope']['lines']]==['travel-tumbler','glass-panel','gift-box']
        assert brief['scope']['lines'][2]['note']=='Sample ribbon'
    total=sum(q*p for q,p in rates)
    original=None if is_bag else files[0]
    team,review,_,link=verify_quote(owner,customer,base,messages,language,headers,artifacts,enquiry,email,locale,
        brief,rates,total,original['name'] if original else None,original['buffer'] if original else None)
    inspect_proof(team,'[data-admin-model] summary',files)
    inspect_proof(review,'.customer-design summary',files)
    if is_bag:
        for i,file in files.items():
            assert owner.request.get(base+'/api/admin?file='+enquiry+'&line='+str(i)).body()==file['buffer']
        assert owner.request.get(base+'/api/admin?file='+enquiry+'&line=2').status==404
        assert customer.request.get(base+'/api/admin?file='+enquiry+'&line=0').status in (401,403)
        token=link.split('#')[1]
        assert customer.request.post(base+'/api/quote-access',data={'token':token,'action':'design-file','line':2}).status==404
    tracker=customer.new_page()
    tracker.goto(base+'/site/'+review.locator('#print-tracking-link').get_attribute('href'))
    expect(tracker.locator('[data-print-stage]')).to_have_attribute('data-print-stage','queued')
    team.reload()
    team.locator('[data-enquiry="'+enquiry+'"]').click()
    editor=team.locator('#pj-detail .pj-edit')
    for stage in ('printing','finishing','ready','complete'):
        editor.locator('select').select_option(stage)
        editor.locator('[type=date]').fill('2027-03-05')
        editor.locator('button').click()
        expect(team.locator('#pj-detail [data-print-stage]')).to_have_attribute('data-print-stage',stage)
        tracker.locator('#tracking-refresh').click()
        expect(tracker.locator('[data-print-stage]')).to_have_attribute('data-print-stage',stage)
    expect(tracker.locator('html')).to_have_attribute('lang',locale)
    if artifacts:review.screenshot(path=artifacts/(('shop' if is_bag else 'uv')+'-approved-'+locale+'.jpg'))


def flow(browser,base,messages,language,headers,artifacts,locale):
    ar=locale=='ar'
    opts={'viewport':{'width':390 if ar else 1360,'height':860},'locale':'ar-QA' if ar else 'en-GB','reduced_motion':'reduce'}
    creator=browser.new_context(**opts)
    owner=browser.new_context(**opts,extra_http_headers=headers)
    customer=browser.new_context(**opts)
    errors=[]
    try:
        p=creator.new_page()
        p.on('pageerror',lambda error:errors.append(str(error)))
        p.goto(base+'/site/#/service/uv-printing')
        language(p,locale)
        expect(p.locator('.uv-feature a').first).to_be_visible()
        p.locator('.shop-nav-link').click()
        expect(p.locator('.shop-card')).to_have_count(19)
        p.locator('#shop-search').fill('خشب' if ar else 'wood')
        assert 0<p.locator('.shop-card').count()<19
        p.locator('#shop-search').fill('')
        p.locator('.shop-filter a[href="#/shop/collection/uv"]').click()
        expect(p.locator('.shop-card')).to_have_count(9)
        p.locator('.shop-card a[href="#/shop/travel-tumbler"]').click()
        p.locator('[data-customise]').click()
        p.wait_for_selector('#uv-editor[aria-busy=false]')
        assert p.evaluate('document.documentElement.scrollWidth<=innerWidth+1')
        a=art('tumbler-logo.png','#eba52e')
        b=art('شعار-اللوحة.png' if ar else 'panel-logo.png','#fa674a')
        p.locator('[data-uv-key=art]').select_option('upload')
        expect(p.locator('#uv-add')).to_be_disabled()
        p.locator('#uv-file').set_input_files(a)
        expect(p.locator('#uv-file-name')).to_have_text(a['name'])
        p.locator('[data-uv-key=text]').fill('نور الدوحة' if ar else 'Doha studio')
        p.locator('[data-uv-key=finish]').select_option('raised')
        p.locator('[data-uv-key=relief]').select_option('bold')
        p.locator('[data-uv-key=target]').select_option('text')
        p.locator('#uv-qty').fill('٣' if ar else '3')
        p.locator('[data-uv-placement] summary').click()
        p.locator('[data-uv-key=scale]').fill('70')
        p.locator('[data-uv-key=x]').fill('73')
        p.locator('[data-uv-key=angle]').fill('24')
        p.locator('#uv-turn').fill('80')
        p.locator('#uv-light').fill('-90')
        p.wait_for_function("document.querySelector('#uv-canvas').dataset.view==='object'")
        views=[]
        for mode in ['object','macro','flat','white','finish']:
            p.locator('[data-uv-view='+mode+']').click()
            expect(p.locator('#uv-canvas')).to_have_attribute('data-view',mode)
            views.append(p.locator('#uv-canvas').evaluate('c=>c.toDataURL()'))
        assert len(set(views))==5
        with p.expect_download() as layer: p.locator('#uv-layer-save').click()
        with Image.open(layer.value.path()) as mask:
            assert mask.size==(2480,1240) and abs(mask.info['dpi'][0]-300)<.02
            assert mask.getchannel('A').getextrema()==(0,255)
        with p.expect_download() as proof:p.locator('#uv-download').click()
        assert proof.value.suggested_filename=='dukaan-travel-tumbler-'+locale+'-proof.png'
        with Image.open(proof.value.path()) as image:assert image.size==(1360,1450)
        language(p,'en' if ar else 'ar')
        expect(p.locator('[data-uv-key=text]')).to_have_value('نور الدوحة' if ar else 'Doha studio')
        language(p,locale)
        p.locator('#uv-quote').click()
        form=p.locator('#enquiry')
        expect(p.locator('[data-design-preview=uv]')).to_have_attribute('data-renderer','uv')
        email='uv-'+locale+'-'+uuid4().hex[:8]+'@example.invalid'
        form.locator('[name=name]').fill('عميل الطباعة' if ar else 'UV sample')
        form.locator('[name=email]').fill(email)
        with p.expect_response(lambda r:r.url.endswith('/api/enquiries') and r.request.method=='POST') as sent:
            form.locator('[type=submit]').click()
        assert sent.value.status==201,sent.value.text()
        verify_enquiry(owner,customer,base,messages,language,headers,artifacts,sent.value.json()['id'],email,locale,[(1,80),(3,67)],{0:a},False)
        p.goto(base+'/site/#/service/uv-printing/studio/travel-tumbler')
        p.locator('#uv-add').click()
        expect(p.locator('.bag-line')).to_have_count(1)
        p.goto(base+'/site/#/service/uv-printing/studio/glass-panel')
        p.locator('#uv-file').set_input_files(b)
        p.locator('[data-uv-key=side]').select_option('reverse')
        p.locator('[data-uv-key=finish]').select_option('gloss')
        p.locator('#uv-qty').fill('٢' if ar else '2')
        p.locator('#uv-add').click()
        expect(p.locator('.bag-line')).to_have_count(2)
        p.locator('.bag-line').first.locator('a.shop-inline').click()
        expect(p.locator('#uv-file-name')).to_have_text(a['name'])
        p.locator('[data-uv-key=textRow]').select_option('upper')
        p.locator('#uv-add').click()
        p.goto(base+'/site/#/shop/gift-box')
        p.locator('.shop-buy button').click()
        p.locator('.shop-status a').click()
        expect(p.locator('.bag-line')).to_have_count(3)
        p.reload()
        line=p.locator('.bag-line').last
        line.locator('[data-qty]').fill('٠' if ar else '0')
        assert not line.locator('[data-qty]').evaluate('e=>e.checkValidity()')
        line.locator('[data-qty]').fill('٤' if ar else '4')
        line.locator('[data-note]').fill('Sample ribbon')
        email='bag-'+locale+'-'+uuid4().hex[:8]+'@example.invalid'
        contact=p.locator('.bag-checkout')
        contact.locator('[name=name]').fill('متسوّق تجريبي' if ar else 'Sample shopper')
        contact.locator('[name=email]').fill(email)
        language(p,'en' if ar else 'ar')
        expect(contact.locator('[name=email]')).to_have_value(email)
        language(p,locale)
        expect(line.locator('[data-note]')).to_have_value('Sample ribbon')
        assert p.evaluate('document.documentElement.scrollWidth<=innerWidth+1')
        p.route('**/api/enquiries',lambda route:route.fulfill(status=503,body='temporary'))
        contact.locator('[type=submit]').click()
        expect(contact.locator('[role=status]')).not_to_be_empty()
        expect(p.locator('.bag-line')).to_have_count(3)
        p.unroute('**/api/enquiries')
        p.evaluate('() => { const original=window.fetch;window.fetch=(url,options)=>{if(url==="/api/enquiries"&&options?.body instanceof FormData)window.testSubmittedBag=options.body;return original(url,options);}; }')
        if artifacts:p.screenshot(path=artifacts/('bag-'+locale+'.jpg'),full_page=True)
        with p.expect_response(lambda r:r.url.endswith('/api/enquiries') and r.request.method=='POST') as sent:
            contact.locator('[type=submit]').click()
        assert sent.value.status==201,sent.value.text()
        repeated=p.evaluate('''async()=>{const r=await fetch('/api/enquiries',{method:'POST',body:window.testSubmittedBag});return [r.status,await r.json()];}''')
        assert repeated==[200,sent.value.json()],repeated
        expect(p.locator('.shop-empty')).to_contain_text(sent.value.json()['id'])
        verify_enquiry(owner,customer,base,messages,language,headers,artifacts,sent.value.json()['id'],email,locale,[(1,80),(3,67),(1,60),(2,43),(1,50),(4,23)],{0:a,1:b},True)
        assert not errors,errors
    finally:
        for ctx in [creator,owner,customer]:ctx.close()


def check_uv_shop(browser,base,messages,language,headers,artifacts):
    for locale in ('en','ar'): flow(browser,base,messages,language,headers,artifacts,locale)
