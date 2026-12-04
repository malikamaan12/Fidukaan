"""Bilingual production enquiries, real worker storage, test mail and customer approval."""
from pathlib import Path
from uuid import uuid4
import json
import re
import struct
import zlib

from playwright.sync_api import expect
from service_quote_checks import ARABIC_DIGITS, fill_scope, verify_quote


def logo_png():
    def chunk(tag,data):
        return struct.pack('>I',len(data))+tag+data+struct.pack('>I',zlib.crc32(tag+data))
    return (b'\x89PNG\r\n\x1a\n'+chunk(b'IHDR',struct.pack('>IIBBBBB',1,1,8,2,0,0,0))+
            chunk(b'IDAT',zlib.compress(b'\x00\x22\x55\x88'))+chunk(b'IEND',b''))


OBJ=(Path(__file__).with_name('fixtures')/'tetrahedron.obj').read_bytes()
PNG=logo_png()
PDF=b'%PDF-1.4\n% UV artwork test\n%%EOF\n'
CASES={
    '3d-printing':[
        (dict(item='prototype',quantity=4,material='petg',finish='sanded',designNote='Counter display prototype',dimensions='80 × 60 × 40',previewColour='graphite'),[(1,85),(4,30),(4,8)],237),
        (dict(item='display',quantity=2,material='resin',finish='painted',designNote='مجسّم للعرض',dimensions='60 × 40 × 25',previewColour='ivory'),[(1,120),(2,48),(2,18)],252)],
    'uv-printing':[
        (dict(item='panel',quantity=10,material='acrylic',finish='gloss',designNote='Museum wayfinding panels',dimensions='120 × 80 mm',placementNote='Front centre'),[(1,60),(10,16),(10,10)],320),
        (dict(item='branded',quantity=6,material='metal',finish='matte',designNote='شعار على هدايا المؤتمر',placementNote='وسط الواجهة'),[(1,80),(6,28),(6,6)],284)],
    'decor':[
        (dict(item='wall',quantity=3,material='wood',finish='painted',designNote='Painted wall tiles for the entry',dimensions='200 × 200'),[(1,140),(3,65),(3,18)],389),
        (dict(item='event',quantity=2,material='metal',finish='polished',designNote='قطعتا عرض لطاولة الاستقبال'),[(1,170),(2,90),(2,25)],400)],
    'gift':[
        (dict(item='gift-box',quantity=8,material='board',finish='foil',message='With thanks',colour='sage',textSize='large',placement='top'),[(1,50),(8,18),(8,14)],306),
        (dict(item='keychain',quantity=5,material='metal',finish='engraved',message='ذكريات',colour='rose',textSize='small',placement='bottom'),[(1,35),(5,25),(5,12)],220)],
    'jewellery':[
        (dict(item='name-necklace',quantity=2,material='steel',finish='polished',metalColour='gold',inscription='Lina',chainLength='45',pendantSize='32'),[(1,95),(2,45),(2,10),(2,4),(2,6)],225),
        (dict(item='name-necklace',quantity=1,material='sterling',finish='satin',metalColour='rose',inscription='نور',chainLength='50',pendantSize='40',neckCircumference=36.5),[(1,95),(1,100),(1,14),(1,8),(1,12)],229)]}


def option(page,name,value):
    control=page.locator(f'input[name="{name}"][value="{value}"]')
    control.locator('..').click()
    expect(control).to_be_checked()


def design_enquiry(public,base,language,locale,world,s):
    arabic=locale=='ar'
    if world=='3d-printing':
        public.goto(base+'/site/#/service/3d-printing/model')
        language(public,locale)
        public.locator('[data-pm-source=upload]').click()
        public.locator('#model-file').set_input_files({'name':'stand.obj','mimeType':'text/plain','buffer':OBJ})
        expect(public.locator('[data-print-maker]')).to_have_attribute('data-ready','true')
        public.locator('[data-pm-tab=settings]').click()
        for key in ('item','material','finish','colour'):
            public.locator('#model-'+key).select_option(s['previewColour' if key=='colour' else key])
        public.locator('#model-description').fill(s['designNote'])
        public.locator('#model-quantity').fill(str(s['quantity']))
        public.locator('#model-scale').fill('200')
        public.locator('#model-next').click()
        form=public.locator('#enquiry')
        expect(form.locator('.tide-scope')).to_contain_text('2 × 2 × 2')
        expect(public.locator('[data-design-preview=print] .proof-controls')).to_be_visible()
        return 'stand.obj',OBJ,'print'
    if world in ('uv-printing','decor'):
        public.goto(base+'/site/#/service/'+world)
        language(public,locale)
        public.locator('#detail-notes').fill(s['designNote'])
        public.locator('[data-choice]').first.click()
        for key in ['item','quantity','material','finish']:
            control=public.locator(f'[data-production-key="{key}"]')
            if key=='quantity': control.fill(str(s[key]).translate(ARABIC_DIGITS) if arabic else str(s[key]))
            else: control.select_option(s[key])
        public.locator('#detail-form [type=submit]').click()
        form=public.locator('#enquiry')
        for key in ['item','material','finish','designNote']:
            expect(form.locator(f'[name="{key}"]')).to_have_value(s[key])
        for key in ['dimensions','placementNote']:
            if key in s: form.locator(f'[name="{key}"]').fill(s[key])
        if world=='uv-printing':
            form.locator('#attachment').set_input_files({'name':'artwork.pdf','mimeType':'application/pdf','buffer':PDF})
            return 'artwork.pdf',PDF,'service'
        return None,None,'service'
    if world=='gift':
        public.goto(base+'/site/#/builder/'+s['item'])
        language(public,locale)
        public.locator('#gift-material').select_option(s['material'])
        option(public,'finish',s['finish'])
        option(public,'colour',s['colour'])
        public.locator('#message').fill(s['message'])
        public.locator('#text-size').select_option(s['textSize'])
        public.locator('#placement').select_option(s['placement'])
        public.locator('#qty').fill(str(s['quantity']))
        public.locator('#art').set_input_files({'name':'mark.png','mimeType':'image/png','buffer':PNG})
        expect(public.locator('#art-status')).to_have_text('mark.png')
        public.locator('#gift-next').click()
        return 'mark.png',PNG,'gift'
    public.goto(base+'/site/#/jewellery')
    language(public,locale)
    public.locator('#necklace-name').fill(s['inscription'])
    public.locator('#necklace-material').select_option(s['material'])
    for key in ['finish','chainLength','pendantSize']: option(public,key,s[key])
    option(public,'metal',s['metalColour'])
    if 'neckCircumference' in s: public.locator('#neck-circumference').fill('٣٦٫٥')
    public.locator('#necklace-qty').fill(str(s['quantity']))
    public.locator('#necklace-editor [type=submit]').click()
    return None,None,'jewellery'


def production_flow(browser,base,messages,language,headers,artifacts,world,locale,case):
    spec,rates,total=case
    service='gifts' if world in ('gift','jewellery') else world
    arabic=locale=='ar'
    options={'viewport':{'width':390 if arabic else 1360,'height':870},'locale':'ar-QA' if arabic else 'en-GB','reduced_motion':'reduce'}
    customer=browser.new_context(**options)
    creator=browser.new_context(**options)
    owner=browser.new_context(**options,extra_http_headers=headers)
    owner.route(re.compile(r'^https?://(?!127\.0\.0\.1:)'),lambda route:route.abort())
    for context in (creator,owner,customer): context.set_default_timeout(10000)
    try:
        public=creator.new_page()
        filename,proof,kind=design_enquiry(public,base,language,locale,world,spec)
        form=public.locator('#enquiry')
        email=f'{world}-{locale}-{uuid4().hex[:7]}@example.invalid'
        form.locator('[name=name]').fill('عميل تجريبي' if arabic else 'Design sample')
        form.locator('[name=email]').fill(email)
        language(public,'en' if arabic else 'ar')
        language(public,locale)
        expect(form.locator('[name=email]')).to_have_value(email)
        if world in ('gift','jewellery'):
            expect(form.locator('.tide-scope')).to_contain_text(spec.get('message') or spec['inscription'])
            proof_view=public.locator('[data-design-preview]')
            expect(proof_view.locator('canvas')).to_be_visible()
            if world=='jewellery': expect(proof_view).to_have_attribute('data-model-name',spec['inscription'])
            public.locator('#draft-summary a').click()
            if world=='gift':
                expect(public.locator('#gift-material')).to_have_value(spec['material'])
                public.locator('#gift-next').click()
            else:
                expect(public.locator('#necklace-material')).to_have_value(spec['material'])
                public.locator('#necklace-editor [type=submit]').click()
            expect(form.locator('[name=email]')).to_have_value(email)
        assert form.evaluate('e=>e.checkValidity()')
        assert public.evaluate('document.documentElement.scrollWidth<=innerWidth+1')
        if artifacts and world=='jewellery': public.screenshot(path=artifacts/f'necklace-{locale}-enquiry.jpg')
        with public.expect_response(lambda r:r.url==base+'/api/enquiries' and r.request.method=='POST') as created:
            form.locator('[type=submit]').click()
        assert created.value.status==201,created.value.text()
        enquiry=created.value.json()['id']
        expected={**spec}
        if world=='jewellery':
            expected.update(latinFont='allura',arabicFont='ruqaa',chainStyle='cable')
        if filename: expected['designFile']=filename
        record=owner.request.get(base+'/api/admin?id='+enquiry).json()
        if world=='3d-printing':
            real=record['serviceQuote']['brief']['scope']
            expected.update(dimensions='2 × 2 × 2',printPlan=real['printPlan'])
            assert real['printPlan']['scale']==200 and real['printPlan']['mesh']['triangles']==4
            machine=3.06 if arabic else 1.53
            rates=[rates[0],rates[1],(spec['quantity'],machine),rates[2]]
            total=round(sum(q*rate for q,rate in rates),2)
        assert record['serviceQuote']['brief']=={'service':service,'scope':expected},(world,record['serviceQuote']['brief'],expected)
        assert json.loads(record['enquiry']['design'])['kind']==kind
        if proof:
            response=owner.request.get(base+'/api/admin?file='+enquiry)
            assert response.ok and response.body()==proof
        assert not any(m['to']==email for m in messages.values())
        verify_quote(owner,customer,base,messages,language,headers,artifacts,enquiry,email,locale,
                     {'service':service,'scope':expected},rates,total,filename,proof)
    finally:
        for context in (creator,owner,customer): context.close()


def direct_checks(browser,base,language,headers):
    context=browser.new_context(reduced_motion='reduce')
    try:
        page=context.new_page()
        page.goto(base+'/site/#/contact/3d-printing')
        form=page.locator('#enquiry')
        fill_scope(form,{'item':'custom','material':'other','materialNote':'Marble PLA blend',
                         'finish':'other','finishNote':'Paint the top edge','quantity':3})
        form.locator('[name=name]').fill('Direct print')
        form.locator('[name=email]').fill('direct@example.invalid')
        assert not form.evaluate('e=>e.checkValidity()')
        form.locator('#attachment').set_input_files({'name':'stand.obj','mimeType':'text/plain','buffer':OBJ})
        assert form.evaluate('e=>e.checkValidity()')
        language(page,'ar')
        expect(form.locator('[name=materialNote]')).to_have_value('Marble PLA blend')
        form.locator('#attachment').set_input_files({'name':'revised.obj','mimeType':'text/plain','buffer':OBJ})
        with page.expect_response(lambda r:r.url==base+'/api/enquiries' and r.request.method=='POST') as created:
            form.locator('[type=submit]').click()
        assert created.value.status==201
        record=context.request.get(base+'/api/admin?id='+created.value.json()['id'],headers=headers).json()
        scope=record['serviceQuote']['brief']['scope']
        assert scope['materialNote']=='Marble PLA blend' and scope['finishNote']=='Paint the top edge'
        assert scope['designFile']==record['enquiry']['file_name']=='revised.obj' and 'designNote' not in scope

        page.goto(base+'/site/#/builder/keychain')
        page.locator('#message').fill('Initial design')
        page.locator('#art').set_input_files({'name':'first.png','mimeType':'image/png','buffer':PNG})
        expect(page.locator('#art-status')).to_have_text('first.png')
        page.locator('#gift-next').click()
        form.locator('[name=name]').fill('Returning customer')
        form.locator('[name=email]').fill('return@example.invalid')
        form.locator('[name=details]').fill('Please keep the original packaging.')
        form.locator('#attachment').set_input_files({'name':'override.pdf','mimeType':'application/pdf','buffer':PDF})
        expect(form.locator('.tide-scope')).to_contain_text('override.pdf')
        page.locator('#draft-summary a').click()
        page.locator('#message').fill('Approved lettering')
        page.locator('#qty').fill('7')
        page.locator('#art').set_input_files({'name':'final.png','mimeType':'image/png','buffer':PNG})
        expect(page.locator('#art-status')).to_have_text('final.png')
        page.locator('#gift-next').click()
        expect(form.locator('[name=email]')).to_have_value('return@example.invalid')
        expect(form.locator('[name=details]')).to_have_value('Please keep the original packaging.')
        expect(form.locator('.tide-scope')).to_contain_text('Approved lettering')
        expect(form.locator('.tide-scope')).to_contain_text('final.png')
        expect(form.locator('.tide-scope')).not_to_contain_text('override.pdf')
        form.locator('[name=service]').select_option('decor')
        fill_scope(form,dict(item='desk',material='wood',finish='natural',quantity=1,designNote='A wooden display stand'))
        with page.expect_response(lambda r:r.url==base+'/api/enquiries' and r.request.method=='POST') as created:
            form.locator('[type=submit]').click()
        assert created.value.status==201
        redirected=context.request.get(base+'/api/admin?id='+created.value.json()['id'],headers=headers).json()
        assert redirected['enquiry']['file_name'] is None and 'designFile' not in redirected['serviceQuote']['brief']['scope']
        assert redirected['serviceQuote']['brief']['service']=='decor' and 'Approved lettering' not in redirected['enquiry']['design']

        page.goto(base+'/site/#/jewellery')
        page.locator('#necklace-name').fill('  ')
        assert not page.locator('#necklace-editor').evaluate('e=>e.checkValidity()')
        page=context.new_page()
        page.goto(base+'/site/#/contact/gifts')
        form=page.locator('#enquiry')
        form.locator('[name=item]').select_option('name-necklace')
        expect(form.locator('[name=inscription]')).to_be_visible()
        form.locator('[name=item]').select_option('gift-box')
        expect(form.locator('[name=chainLength]')).to_have_count(0)
        assert form.locator('[name=material] option[value=sterling]').count()==0
        print('Direct briefs, other materials and finishes, design revisions and replacement attachments verified.',flush=True)
    finally:
        context.close()


def check_production_services(browser,base,messages,language,headers,artifacts):
    direct_checks(browser,base,language,headers)
    for world,cases in CASES.items():
        for locale,case in zip(('en','ar'),cases):
            production_flow(browser,base,messages,language,headers,artifacts,world,locale,case)
