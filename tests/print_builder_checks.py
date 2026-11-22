"""Exercise the print maker, exported STL and approval with disposable Worker data."""
from pathlib import Path
from uuid import uuid4
import re
import struct

from playwright.sync_api import expect
from service_quote_checks import verify_quote


def slider(page, selector, steps=1):
    field=page.locator(selector)
    for _ in range(steps):
        field.press('ArrowUp')


def quote_design(browser,base,messages,language,headers,artifacts,kind,locale):
    ar=locale=='ar'
    options=dict(viewport={'width':390 if ar else 1360,'height':900},locale='ar-QA' if ar else 'en-GB',reduced_motion='reduce')
    creator=browser.new_context(**options)
    owner=browser.new_context(**options,extra_http_headers=headers)
    customer=browser.new_context(**options)
    try:
        p=creator.new_page()
        p.goto(base+'/site/#/service/3d-printing/model');language(p,locale)
        maker=p.locator('[data-print-maker]')
        p.locator('[data-shape="'+kind+'"]').click()
        name='نُور' if ar else 'Lina'
        if kind!='organiser':
            p.locator('#pm-lettering').fill(name)
            p.locator('#pm-letter-style').select_option('engraved' if ar else 'raised')
            p.locator('#pm-lettering').press('Tab')
        start=float(p.locator('#pm-d-width').input_value())
        width=start+2.5
        exact=p.locator('#pm-exact-width')
        exact.fill('9999')
        expect(p.locator('#model-next')).to_be_disabled()
        entry=f'{width:.1f}'.translate(str.maketrans('0123456789.','٠١٢٣٤٥٦٧٨٩٫')) if ar else str(width)
        exact.fill(entry);exact.press('Tab')
        p.locator('#pm-undo').click()
        assert float(p.locator('#pm-d-width').input_value())==start
        p.locator('#pm-redo').click()
        p.reload()
        expect(p.locator('#pm-d-width')).to_have_value(str(width))
        if kind!='organiser': expect(p.locator('#pm-lettering')).to_have_value(name)
        expect(maker).to_have_attribute('data-mesh-status','fits')
        if artifacts and kind=='organiser' and not ar:
            p.screenshot(path=artifacts/'print-maker-en.jpg')
        if artifacts and kind=='keytag' and ar:
            p.screenshot(path=artifacts/'print-maker-ar.jpg',full_page=True)
        p.locator('[data-pm-mode=wire]').click()
        expect(p.locator('#model-canvas')).to_have_attribute('data-view','wire')
        p.locator('[data-pm-mode=section]').click()
        expect(p.locator('.print-section-canvas')).to_have_attribute('data-segments',re.compile('^[1-9][0-9]*$'))
        slider(p,'#pm-cut',2)
        p.locator('[data-pm-mode=solid]').click()
        p.locator('[data-pm-tab=settings]').click()
        p.locator('#model-material').select_option('resin' if ar else 'petg')
        p.locator('#model-finish').select_option('painted' if ar else 'sanded')
        p.locator('#model-colour').select_option('sage' if ar else 'blue')
        p.locator('#model-support').select_option('yes')
        p.locator('#model-scale').fill('٨٠' if ar else '80')
        p.locator('#model-quantity').fill('٢' if ar else '2')
        expect(p.locator('#model-next')).to_be_enabled()
        p.locator('[data-pm-tab=checks]').click()
        expect(maker).to_have_attribute('data-mesh-status','fits')
        assert p.evaluate('document.documentElement.scrollWidth<=innerWidth+1')
        with p.expect_download() as exported:
            p.locator('#pm-download').click()
        assert exported.value.suggested_filename=='dukaan-'+kind+'-print-mm.stl'
        raw=Path(exported.value.path()).read_bytes();count=struct.unpack_from('<I',raw,80)[0]
        assert len(raw)==84+50*count
        xs=[struct.unpack_from('<f',raw,84+i*50+12+v*12)[0] for i in range(count) for v in range(3)]
        assert abs(max(xs)-min(xs)-width*.8)<.002
        price=p.locator('#pm-total').inner_text()
        p.locator('#model-next').click()
        form=p.locator('#enquiry')
        expect(form.locator('.tide-scope')).to_contain_text('dukaan-'+kind+'.stl')
        expect(p.locator('[data-design-preview=print] .proof-controls')).to_be_visible(timeout=20000)
        if kind!='organiser':expect(form.locator('.tide-scope')).to_contain_text(name)
        email=f'print-{kind}-{locale}-{uuid4().hex[:7]}@example.invalid'
        form.locator('[name=name]').fill('عميل تجريبي' if ar else 'Sample Maker')
        form.locator('[name=email]').fill(email)
        if kind=='nameplate':
            form.locator('[name=service]').select_option('decor')
            form.locator('#attachment').set_input_files({'name':'other.pdf','mimeType':'application/pdf','buffer':b'%PDF-1.4 another enquiry'})
            form.locator('[name=service]').select_option('3d-printing')
            expect(form.locator('.tide-scope')).to_contain_text('dukaan-nameplate.stl')
            expect(form.locator('#attachment')).to_be_disabled()
        p.locator('#draft-summary a').click()
        p.locator('#model-next').click()
        expect(form.locator('[name=email]')).to_have_value(email)
        language(p,'en' if ar else 'ar');language(p,locale)
        with p.expect_response(lambda r:r.url==base+'/api/enquiries' and r.request.method=='POST') as res:
            form.locator('[type=submit]').click()
        assert res.value.status==201,res.value.text()
        eid=res.value.json()['id']
        record=owner.request.get(base+'/api/admin?id='+eid).json()
        brief=record['serviceQuote']['brief'];scope=brief['scope'];plan=scope['printPlan']
        assert plan['shape']['kind']==kind and plan['shape']['width']==width and plan['scale']==80 and scope['quantity']==2
        assert plan['mesh']['triangles']==count and plan['support']=='yes'
        if kind!='organiser':assert plan['shape']['text']==name
        rates=[(i['quantity'],i['price']) for i in record['serviceQuote']['items']]
        total=round(sum(q*r for q,r in rates),2)
        translated=price.translate(str.maketrans('٠١٢٣٤٥٦٧٨٩٫٬','0123456789.,'))
        assert f'{total:,.2f}' in translated
        filename=scope['designFile'];source=owner.request.get(base+'/api/admin?file='+eid).body()
        assert len(source)==len(raw)
        verify_quote(owner,customer,base,messages,language,headers,artifacts,eid,email,locale,brief,rates,total,filename,source)
        print(f'{kind} {locale} | STL, quote and preview match | QAR {total:.2f}',flush=True)
    finally:
        for c in (creator,owner,customer):c.close()


def check_imports(browser,base,language):
    with browser.new_context(reduced_motion='reduce') as context:
        p=context.new_page();p.goto(base+'/site/#/service/3d-printing')
        p.locator('#view-model-link').click()
        p.locator('[data-pm-source=upload]').click()
        maker=p.locator('[data-print-maker]')
        files=Path(__file__).with_name('fixtures')
        for ext in ['stl','obj','glb']:
            p.locator('#model-file').set_input_files(files/('tetrahedron.'+ext))
            expect(maker).to_have_attribute('data-ready','true')
            expect(p.locator('#pm-model-name')).to_have_text('tetrahedron.'+ext)
            p.locator('[data-pm-tab=settings]').click()
            if ext=='glb':
                assert p.locator('#model-units').count()==0
                expect(maker).to_have_attribute('data-mesh-status','oversize')
                p.locator('#model-scale').fill('5')
            else:
                p.locator('#model-units').select_option('in')
                expect(p.locator('#pm-dims')).to_contain_text('25.4')
            expect(maker).to_have_attribute('data-mesh-status','fits')
            p.locator('[data-pm-tab=design]').click()
        p.locator('#model-file').set_input_files({'name':'open.obj','mimeType':'text/plain','buffer':b'v 0 0 0\nv 10 0 0\nv 0 15 0\nf 1 2 3\n'})
        expect(maker).to_have_attribute('data-mesh-status','review')
        expect(p.locator('#model-next')).to_be_enabled()
        expect(p.locator('#pm-total')).to_have_text('Team review')
        p.locator('#model-file').set_input_files({'name':'broken.stl','mimeType':'application/octet-stream','buffer':b'not a mesh'})
        expect(maker).to_have_attribute('data-ready','false')
        expect(p.locator('#model-message')).to_contain_text('no readable triangle mesh')
        expect(p.locator('#model-next')).to_be_disabled()
        p.locator('#pm-idea').click()
        expect(p.locator('#enquiry [name=designNote]')).to_be_visible()


def check_print_builder(browser,base,messages,language,headers,artifacts):
    check_imports(browser,base,language)
    with browser.new_context(viewport={'width':375,'height':760},reduced_motion='reduce') as fallback:
        fallback.add_init_script("""const get=HTMLCanvasElement.prototype.getContext;HTMLCanvasElement.prototype.getContext=function(type,...args){return type.startsWith('webgl')?null:get.call(this,type,...args)}""")
        page=fallback.new_page();page.goto(base+'/site/#/service/3d-printing/model')
        expect(page.locator('#model-canvas')).to_have_attribute('data-renderer','canvas')
        stage=page.locator('#model-canvas canvas').first
        expect(page.locator('[data-print-maker]')).to_have_attribute('data-ready','true')
        before=stage.screenshot();page.locator('[data-pm-camera=top]').click()
        assert stage.screenshot()!=before
        page.locator('[data-pm-mode=section]').click()
        expect(page.locator('.print-section-canvas')).to_have_attribute('data-segments',re.compile('^[1-9][0-9]*$'))
    for kind in ['organiser','keytag','nameplate']:
        for locale in ['en','ar']:
            quote_design(browser,base,messages,language,headers,artifacts,kind,locale)

