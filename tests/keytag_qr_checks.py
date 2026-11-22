"""Scan the actual model, change its placement, and approve both bilingual QR tag quotes."""
import json
import subprocess
from io import BytesIO
from pathlib import Path
from PIL import Image
from uuid import uuid4

from playwright.sync_api import expect

from print_logo_checks import artwork, download
from service_quote_checks import verify_quote


def range_value(page,key,value):
    page.locator('#pm-qr-'+key).evaluate("""(el,v)=>{
      el.value=v;el.dispatchEvent(new Event('input',{bubbles:true}));el.dispatchEvent(new Event('change',{bubbles:true}));
    }""",str(value))


def scan_screenshot(locator,destination):
    image=Image.open(BytesIO(locator.screenshot())).convert('RGBA')
    script="const bytes=require('node:fs').readFileSync(0);const decode=require('jsqr');const result=decode(new Uint8ClampedArray(bytes),Number(process.argv[1]),Number(process.argv[2]));process.stdout.write(result?.data||'');"
    read=subprocess.run(['node','-e',script,str(image.width),str(image.height)],input=image.tobytes(),
                        cwd=Path(__file__).resolve().parents[1],capture_output=True,check=True)
    assert read.stdout.decode()==destination,(image.size,destination,read.stdout.decode())


def qr_summary(table,brief,locale):
    ar=locale=='ar'
    s=brief['scope']['printPlan']['shape']
    for side,face in [('front',s),('back',s['back'])]:
        prefix=(('الوجه الأمامي' if side=='front' else 'الوجه الخلفي') if ar else side.title())+' · '
        def field(name):
            return table.get_by_text(prefix+name,exact=True).locator('xpath=following-sibling::dd[1]')
        expect(field('رابط رمز QR' if ar else 'QR destination')).to_have_text(face['qr']['url'])
        expect(field('تشطيب رمز QR' if ar else 'QR finish')).to_contain_text('أسود على أبيض' if ar else 'Black on white')
        expect(field('مقاس الرمز مع الهامش' if ar else 'QR size including margin')).to_contain_text('مم' if ar else 'mm')
        expect(field('مركز الرمز على الوجه' if ar else 'QR centre on the face')).to_contain_text('من اليسار' if ar else 'from left')
        expect(field('فحص الرمز في المعاينة' if ar else 'Preview scan')).to_have_text('تمت قراءة الرابط المطابق' if ar else 'Decoded link matches')


def run_case(browser,base,messages,language,headers,artifacts,locale):
    ar=locale=='ar'
    opts={'viewport':{'width':390 if ar else 1440,'height':900},'reduced_motion':'reduce','locale':'ar-QA' if ar else 'en-GB'}
    with browser.new_context(**opts) as editor,browser.new_context(**opts,extra_http_headers=headers) as owner,browser.new_context(**opts) as customer:
        if ar:
            editor.add_init_script("""const get=HTMLCanvasElement.prototype.getContext;
              HTMLCanvasElement.prototype.getContext=function(kind,...args){return kind.startsWith('webgl')?null:get.call(this,kind,...args);};""")
        outbound=[];editor.on('request',lambda r:outbound.append(r.url) if 'dukaan.example' in r.url else None)
        p=editor.new_page();p.goto(base+'/site/#/service/3d-printing');language(p,locale);p.locator('#view-model-link').click()
        p.locator('[data-shape=keytag]').click()
        if ar:expect(p.locator('html')).to_have_attribute('dir','rtl')
        def field(selector,value):
            el=p.locator(selector);el.fill(value);el.press('Tab')
        field('#pm-exact-depth','٣٥' if ar else '35');field('#pm-exact-width','٧٦' if ar else '76')
        field('#pm-lettering','نور' if ar else 'Studio')
        p.locator('#pm-logo-file').set_input_files(artwork('svg'))
        expect(p.locator('.pm-logo-file')).to_contain_text('studio-mark.svg')
        link=p.locator('#pm-qr-link');apply=p.locator('#pm-qr-apply');scan=p.locator('#pm-qr-scan')
        result=p.locator('#pm-qr-result');next_step=p.locator('#model-next')
        link.fill('not a link');apply.click();expect(link).to_have_attribute('aria-invalid','true');expect(next_step).to_be_disabled()
        url='https://dukaan.example/فن' if ar else 'https://dukaan.example/menu?lang=en#studio'
        expected=p.evaluate('u=>new URL(u).href',url)
        link.fill(url);link.press('Enter');expect(next_step).to_be_disabled()
        range_value(p,'size',17);scan.click()
        expect(result).to_have_attribute('data-status','failed');expect(next_step).to_be_disabled()
        p.locator('#pm-qr-map').click(position={'x':30,'y':38})
        assert p.locator('#pm-qr-x').input_value()!='100'
        range_value(p,'x',100)
        range_value(p,'size',93);range_value(p,'y',74);p.locator('#pm-qr-map').press('Shift+ArrowLeft')
        assert p.locator('#pm-qr-x').input_value()=='90'
        scan.click();expect(result).to_have_attribute('data-status','passed')
        expect(p.locator('#pm-qr-decoded')).to_have_text(expected);expect(next_step).to_be_enabled()
        scan_screenshot(p.locator('#pm-qr-proof'),expected)
        p.locator('[data-pm-camera=top]').click()
        if not ar:scan_screenshot(p.locator('#model-canvas'),expected)
        if artifacts and not ar:
            p.locator('.pm-qr-panel').scroll_into_view_if_needed();p.locator('.pm-qr-panel').screenshot(path=artifacts/'qr-editor-en.png')
            p.locator('[data-pm-camera=top]').click();p.locator('#model-canvas').screenshot(path=artifacts/'qr-tag-front-en.png')
        p.locator('#pm-flip').click();expect(link).to_have_value('')
        field('#pm-lettering','Doha' if ar else 'الدوحة');p.locator('#pm-side-finish').select_option('engraved')
        second='https://dukaan.example/'+('book-ar' if ar else 'book-en')
        link.fill(second);apply.click();range_value(p,'x',5);range_value(p,'y',28)
        expect(next_step).to_be_disabled();scan.click();expect(result).to_have_attribute('data-status','passed')
        expect(p.locator('#pm-qr-decoded')).to_have_text(second);expect(next_step).to_be_enabled()
        scan_screenshot(p.locator('#pm-qr-proof'),second)
        p.locator('[data-pm-camera=top]').click()
        if not ar:scan_screenshot(p.locator('#model-canvas'),second)
        p.locator('#pm-flip').click();range_value(p,'x',83);expect(result).to_have_attribute('data-status','pending');expect(next_step).to_be_disabled()
        p.locator('#pm-flip').click();expect(result).to_have_attribute('data-status','passed');expect(next_step).to_be_disabled()
        p.locator('#pm-flip').click();scan.click();expect(next_step).to_be_enabled()
        link.fill('https://dukaan.example/new');expect(next_step).to_be_disabled()
        p.locator('#pm-flip').click();expect(next_step).to_be_disabled()
        p.locator('#pm-flip').click();p.locator('#pm-qr-discard').click();expect(next_step).to_be_enabled()
        p.reload();expect(result).to_have_attribute('data-status','passed');expect(next_step).to_be_enabled()
        p.locator('[data-pm-tab=settings]').click();field('#model-scale','٩٠' if ar else '90')
        expect(next_step).to_be_disabled();p.locator('[data-pm-tab=design]').click();scan.click()
        expect(result).to_have_attribute('data-status','passed');expect(next_step).to_be_disabled()
        p.locator('#pm-flip').click();scan.click();expect(next_step).to_be_enabled()
        if ar and artifacts:
            p.locator('.pm-qr-panel').scroll_into_view_if_needed();p.locator('.pm-qr-panel').screenshot(path=artifacts/'qr-editor-ar.png')
        # Restore the initial scale to compare the original and print-ready files through approval.
        p.locator('[data-pm-tab=settings]').click();field('#model-scale','100')
        p.locator('[data-pm-tab=design]').click();scan.click();expect(result).to_have_attribute('data-status','passed')
        p.locator('#pm-flip').click();scan.click();expect(next_step).to_be_enabled()
        expect(p.locator('[data-print-maker]')).to_have_attribute('data-mesh-status','fits')
        p.locator('#model-quantity').fill('٣' if ar else '2');raw=download(p)
        assert p.evaluate('document.documentElement.scrollWidth<=innerWidth+1') and not outbound
        next_step.click();form=p.locator('#enquiry')
        for dest in [expected,second]:expect(form.locator('.tide-scope')).to_contain_text(dest)
        email=f'qr-keytag-{locale}-{uuid4().hex[:8]}@example.invalid'
        form.locator('[name=name]').fill('عميل عيّنة' if ar else 'Sample QR Maker');form.locator('[name=email]').fill(email)
        with p.expect_response(lambda r:r.url==base+'/api/enquiries' and r.request.method=='POST') as response:
            form.locator('[type=submit]').click()
        assert response.value.status==201,response.value.text()
        eid=response.value.json()['id'];record=owner.request.get(base+'/api/admin?id='+eid).json();brief=record['serviceQuote']['brief']
        scope=brief['scope'];plan=scope['printPlan'];assert set(plan['qrScans'])=={'front','back'}
        assert scope['quantity']==(3 if ar else 2) and plan['shape']['qr']['x']==83 and plan['shape']['back']['qr']['x']==5
        stored=owner.request.get(base+'/api/admin?file='+eid).body();assert stored==raw
        # A current design receipt alone cannot submit an unrelated printable file.
        blank=bytearray(raw);blank[84:]=bytes(len(raw)-84)
        rejection=editor.request.post(base+'/api/enquiries',multipart={
          'service':'3d-printing','language':locale,'name':'Mismatch check','email':email,
          'design':json.dumps({'kind':'print','serviceCode':'3d-printing','quoteScope':scope}),
          'file':{'name':'dukaan-keytag.stl','mimeType':'application/octet-stream','buffer':bytes(blank)}})
        assert rejection.status==400 and rejection.json().get('reason')=='qrScan',rejection.text()
        rates=[(i['quantity'],i['price']) for i in record['serviceQuote']['items']]
        total=round(sum(q*price for q,price in rates),2)
        verify_quote(owner,customer,base,messages,language,headers,artifacts,eid,email,locale,brief,rates,total,scope['designFile'],raw,qr_summary)
        print(f'QR key tag {locale} | two independently scanned STL faces | undersize and stale checks | mismatched attachment rejected | approved QAR {total:.2f}',flush=True)


def check_keytag_qr(browser,base,messages,language,headers,artifacts):
    for locale in ('en','ar'):run_case(browser,base,messages,language,headers,artifacts,locale)

