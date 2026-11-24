"""Verify the layered UV workspace, portable artwork, paper proofs and issued quote files."""
import io
import json
import math
import subprocess
from pathlib import Path
from tempfile import TemporaryDirectory
from uuid import uuid4
from zipfile import ZipFile

import pymupdf as fitz
from PIL import Image, ImageChops, ImageOps
from playwright.sync_api import expect

from keytag_paper_checks import verify_scale,decode
from service_quote_checks import verify_quote
from uv_shop_checks import art


def fetched(page,locator):
    with page.expect_download(timeout=30000) as event:locator.click()
    return event.value.path().read_bytes()


def archive(contents):
    with ZipFile(io.BytesIO(contents)) as z:
        assert not z.testzip()
        return {name:z.read(name) for name in z.namelist()}


def check_pdf(raw,area,locale,directory):
    pdf=directory/('uv-actual-size-'+locale+'.pdf');pdf.write_bytes(raw)
    with fitz.open(pdf) as doc:
        assert len(doc)==1
        page=doc[0];verify_scale(page)
        image=page.get_image_info()[0]
        rect=fitz.Rect(image['bbox'])
        for got,want in zip((rect.width,rect.height),area):assert abs(got/(72/25.4)-want)<.025
        assert int(round(page.rect.width/(72/25.4)))==(297 if area[0]>180 else 210)
        assert 'Dukaan' in doc.metadata['title'] if locale=='en' else 'دكان' in doc.metadata['title']
        if locale=='ar':
            # Embedded Latin runs retain their own reading direction within an Arabic line.
            spans=[s for b in page.get_text('dict')['blocks'] for line in b.get('lines',[]) for s in line['spans']]
            assert {'A4','PNG'}.issubset({s['text'] for s in spans if s['font']=='Helvetica'})
            assert '١٣٢ × ٩٢' in page.get_text() and '٥٠ مم' in page.get_text()
    prefix=directory/('uv-proof-'+locale)
    subprocess.run(['pdftoppm','-singlefile','-png','-r','120',str(pdf),str(prefix)],check=True,capture_output=True)
    return prefix.with_suffix('.png')


def direct_form(page,base,email):
    page.locator('#uv-quote').click()
    form=page.locator('#enquiry')
    expect(form).to_be_visible()
    expect(page.locator('[data-design-preview=uv]')).to_have_attribute('data-renderer','uv')
    form.locator('[name=name]').fill('عميل دكان' if page.locator('html').get_attribute('lang')=='ar' else 'Dukaan print customer')
    form.locator('[name=email]').fill(email)
    page.evaluate("""()=>{const orig=window.fetch;window.fetch=(url,o)=>{if(url==='/api/enquiries'&&o?.body instanceof FormData)window.uvForm=o.body;return orig(url,o);};}""")
    with page.expect_response(lambda r:r.url==base+'/api/enquiries' and r.request.method=='POST') as sent:form.locator('[type=submit]').click()
    assert sent.value.status==201,sent.value.text()
    replay=page.evaluate("""async()=>{const r=await fetch('/api/enquiries',{method:'POST',body:window.uvForm});return [r.status,await r.json()];}""")
    assert replay==[200,sent.value.json()],replay
    return sent.value.json()['id']


def proof_files(page,selector,files,project,locale):
    page.locator(selector).click()
    proof=page.locator('[data-design-preview=uv]:visible').first
    expect(proof).to_have_attribute('data-renderer','uv')
    picker=proof.locator('[data-original-select]')
    assert picker.locator('option').count()==len(files)
    for key,original in files.items():
        picker.select_option(key)
        assert fetched(page,proof.locator('[data-proof-original]'))==original['buffer']
    proof.locator('[data-proof-scan]').click()
    expect(proof.locator('[role=status]')).to_contain_text('نجح' if locale=='ar' else 'passed')
    delivered=archive(fetched(page,proof.locator('[data-proof-export=pack]')))
    assert json.loads(delivered['job.json'])['design']==project
    assert delivered['proof-'+locale+'.pdf'].startswith(b'%PDF')
    page.locator(selector).click()


def pointer_placement(page):
    canvas=page.locator('#uv-canvas')
    canvas.scroll_into_view_if_needed()
    expect(canvas).to_have_attribute('data-view','layout')
    def point(corner):
        return canvas.evaluate("""(canvas,corner)=>{
          const {width,height,left,top}=canvas.getBoundingClientRect();
          const area=ServiceQuotes.uvArea('acrylic-plaque');
          const layer={type:'qr'};
          for(const key of ['x','y','size','angle'])layer[key]=Number(document.querySelector('[data-layer-key='+key+']').value);
          const b=ServiceQuotes.uvLayerBox(area,layer),r=uvFlatRect(canvas.width,canvas.height,area);
          return [left+(r.x+(b.cx+(corner?b.width/2:0))*r.k)*width/canvas.width,
                  top+(r.y+(b.cy+(corner?b.height/2:0))*r.k)*height/canvas.height];
        }""",corner)
    for corner,key,dx,dy in [(False,'x',-12,-6),(True,'size',7,7)]:
        before=float(page.locator('[data-layer-key='+key+']').input_value())
        x,y=point(corner)
        page.mouse.move(x,y);page.mouse.down();page.mouse.move(x+dx,y+dy,steps=4);page.mouse.up()
        after=float(page.locator('[data-layer-key='+key+']').input_value())
        assert after!=before,(key,before,after)
        page.evaluate('()=>new Promise(requestAnimationFrame)')
    page.locator('[data-layer-key=size]').fill('45')


def catalogue_windows(browser,base,language,locale):
    ar=locale=='ar'
    ctx=browser.new_context(viewport={'width':390 if ar else 1300,'height':850},reduced_motion='reduce')
    digits=str.maketrans('0123456789.','٠١٢٣٤٥٦٧٨٩٫')
    def number(v):return str(v).translate(digits) if ar else str(v)
    try:
        p=ctx.new_page()
        p.goto(base+'/site/#/service/uv-printing/studio/acrylic-plaque');language(p,locale)
        expect(p.locator('#uv-add')).to_be_enabled()
        items=p.evaluate("()=>Object.keys(ServiceQuotes.shopItems).filter(ServiceQuotes.isUV)")
        assert len(items)==9
        for sku in items:
            p.goto(base+'/site/#/service/uv-printing/studio/'+sku)
            expect(p.locator('#uv-add')).to_be_enabled()
            expect(p.locator('#uv-title')).to_have_text(p.evaluate("([sku,i])=>ServiceQuotes.shopItems[sku].name[i]",[sku,1 if ar else 0]))
            assert p.evaluate("document.documentElement.scrollWidth<=innerWidth+1"),sku
            p.locator('.uv-window summary').click()
            w,h=[float(p.locator(f'[data-window={k}]').input_value()) for k in ('w','h')]
            price=p.locator('#uv-price').text_content()
            p.locator('[data-window=w]').fill(number(w+1));p.locator('#uv-apply-window').click()
            expect(p.locator('#uv-window-note')).to_contain_text('اختر' if ar else 'Choose')
            cw,ch=(math.floor(w*.7)+.5,math.floor(h*.72))
            for k,v in [('w',cw),('h',ch)]:p.locator(f'[data-window={k}]').fill(number(v))
            p.locator('#uv-apply-window').click()
            expect(p.locator('#uv-window-note')).to_contain_text('طُبّق' if ar else 'applied')
            expect(p.locator('#uv-price')).to_have_text(price)
            p.locator('[data-uv-key=white]').select_option('off')
            package=archive(fetched(p,p.locator('#uv-production')))
            job=json.loads(package['job.json'])
            assert job['area']=={'width':cw,'height':ch} and job['design']['window']=={'w':cw,'h':ch}
            assert job['separations']==['layers/colour.png'] and not job['mirrored'] and job['locale']==locale
            assert all(n>0 for n in job['originMm'].values())
            if sku=='phone-case':assert job['originMm']['y']>45
            with Image.open(io.BytesIO(package['layers/colour.png'])) as bitmap:
                assert bitmap.size==(round(cw*300/25.4),round(ch*300/25.4))
            with fitz.open(stream=package['proof-'+locale+'.pdf'],filetype='pdf') as doc:
                verify_scale(doc[0])
                rect=fitz.Rect(doc[0].get_image_info()[0]['bbox'])
                assert abs(rect.width*25.4/72-cw)<.02 and abs(rect.height*25.4/72-ch)<.02
            p.locator('#uv-reset-window').click()
            for k,v in [('w',w),('h',h)]:assert float(p.locator(f'[data-window={k}]').input_value())==v
            if sku=='travel-tumbler':
                with fitz.open(stream=fetched(p,p.locator('#uv-paper')),filetype='pdf') as doc:
                    assert abs(doc[0].rect.width*25.4/72-297)<.02
                    rect=fitz.Rect(doc[0].get_image_info()[0]['bbox'])
                    assert abs(rect.width*25.4/72-w)<.02 and abs(rect.height*25.4/72-h)<.02
        print(locale+' | all nine product windows, correct substrate offsets, 300 ppi pixels, true-size proofs and colour-only production exports passed.',flush=True)
    finally:ctx.close()


def flow(browser,base,messages,language,headers,artifacts,locale):
    ar=locale=='ar';other='en' if ar else 'ar'
    opts={'viewport':{'width':390 if ar else 1400,'height':850},'locale':'ar-QA' if ar else 'en-GB','reduced_motion':'reduce'}
    creator=browser.new_context(**opts);owner=browser.new_context(**opts,extra_http_headers=headers)
    fresh=browser.new_context(**opts);customer=browser.new_context(**opts);errors=[]
    with TemporaryDirectory() as temp:
        directory=artifacts or Path(temp)
        try:
            p=creator.new_page();p.on('pageerror',lambda error:errors.append(str(error)))
            p.goto(base+'/site/#/service/uv-printing/studio/acrylic-plaque');language(p,locale)
            expect(p.locator('#uv-add')).to_be_enabled()
            a=art('شعار.png' if ar else 'brand.png','#d44a55');b=art('pattern.png','#25713f')
            transparent=io.BytesIO();Image.new('RGBA',(32,32)).save(transparent,'PNG')
            p.locator('#uv-file').set_input_files({'name':'clear.png','mimeType':'image/png','buffer':transparent.getvalue()})
            expect(p.locator('#uv-checks')).to_contain_text('لا يظهر حبر' if ar else 'no visible ink')
            p.locator('#uv-file').set_input_files(a)
            expect(p.locator('#uv-file-name')).to_have_text(a['name'])
            p.locator('[data-uv-key=finish]').select_option('raised')
            p.locator('[data-uv-key=relief]').select_option('medium')
            p.locator('[data-uv-key=side]').select_option('reverse')
            p.locator('[data-uv-key=text]').fill('دكان' if ar else 'DUKAAN')
            p.locator('#uv-layers [data-select-layer]').select_option('letter')
            p.locator('[data-layer-key=baseAngle]').fill('5')
            p.locator('[data-layer-action=layout]').click()
            p.locator('[data-uv-mm=x]').fill('٣٤' if ar else '34');p.locator('[data-uv-mm=y]').fill('٧٤' if ar else '74')
            p.locator('#uv-set-mm').click()
            p.locator('[data-uv-key=white]').select_option('art')
            p.locator('#uv-qty').fill('٤' if ar else '4')
            p.locator('[data-layer-action=image]').click()
            p.locator('#uv-extra-file').set_input_files(b)
            expect(p.locator('#uv-layers [data-select-layer]')).to_have_value('1')
            p.locator('[data-layer-action=text]').click()
            p.locator('[data-layer-key=text]').fill('الدوحة' if ar else 'From Doha')
            p.locator('[data-layer-key=font]').select_option('script')
            p.locator('[data-layer-key=ink]').select_option('custom')
            p.locator('[data-layer-key=inkHex]').fill('#d34a78')
            p.locator('[data-layer-key=angle]').fill('-9')
            p.locator('[data-layer-action=lower]').click()
            p.locator('[data-layer-action=remove]').click()
            p.locator('#uv-undo').click()
            expect(p.locator('#uv-layers [data-select-layer] option[value="2"]')).to_have_count(1)
            p.locator('#uv-redo').click()
            expect(p.locator('#uv-layers [data-select-layer] option[value="2"]')).to_have_count(0)
            p.locator('#uv-undo').click()
            p.locator('[data-layer-action=qr]').click()
            url='https://example.com/dukaan/'+locale
            p.locator('[data-layer-key=url]').fill(url)
            p.locator('[data-layer-key=size]').fill('45')
            p.locator('[data-layer-action=layout]').click()
            pointer_placement(p)
            p.locator('[data-uv-mm=x]').fill('٩٤' if ar else '94')
            p.locator('[data-uv-mm=y]').fill('٦٣' if ar else '63')
            p.locator('#uv-set-mm').click()
            canvas=p.locator('#uv-canvas')
            canvas.press('ArrowLeft')
            assert abs(float(p.locator('[data-uv-mm=x]').input_value())-93)<.07
            p.locator('#uv-scan').click()
            expect(p.locator('#uv-scan-result')).to_contain_text('نجح' if ar else 'passed',timeout=15000)
            # The final composited output must fail if a higher opaque layer hides the code.
            opaque=io.BytesIO();Image.new('RGB',(300,200),'#eae0d8').save(opaque,'PNG')
            p.locator('[data-layer-action=image]').click()
            p.locator('#uv-extra-file').set_input_files({'name':'cover.png','mimeType':'image/png','buffer':opaque.getvalue()})
            expect(p.locator('#uv-layers [data-select-layer]')).to_have_value('4')
            p.locator('[data-layer-key=size]').fill('100')
            p.locator('[data-layer-key=x]').fill('50');p.locator('[data-layer-key=y]').fill('50')
            p.locator('#uv-scan').click()
            expect(p.locator('#uv-scan-result')).to_contain_text('تعذّرت' if ar else 'Could not',timeout=15000)
            p.locator('[data-layer-action=remove]').click()
            p.locator('#uv-layers [data-select-layer]').select_option('3')
            p.locator('#uv-scan').click()
            expect(p.locator('#uv-scan-result')).to_contain_text('نجح' if ar else 'passed',timeout=15000)
            if artifacts:
                canvas.scroll_into_view_if_needed()
                p.screenshot(path=directory/('uv-layers-'+locale+'.jpg'))
            project_bytes=fetched(p,p.locator('#uv-project'));project=archive(project_bytes)
            doc=json.loads(project['project.json']);plan=doc['design'];assert doc['quantity']==4
            assert [l['id'] for l in plan['layers']]==[2,1,3] and plan['layers'][0]['inkHex']=='#D34A78' and plan['letterPose']['angle']==5
            assert project['originals/base/'+a['name']]==a['buffer'] and project['originals/1/'+b['name']]==b['buffer']
            p.locator('#uv-open-project').set_input_files({'name':'damaged.zip','mimeType':'application/zip','buffer':b'invalid project'})
            expect(p.locator('#uv-status')).to_contain_text('تعذّر' if ar else 'could not')
            assert json.loads(archive(fetched(p,p.locator('#uv-project')))['project.json'])==doc
            paper=fetched(p,p.locator('#uv-paper'));render=check_pdf(paper,(132,92),locale,directory)
            with Image.open(render) as printed: assert decode(printed)==url
            pack=archive(fetched(p,p.locator('#uv-production')))
            job=json.loads(pack['job.json'])
            assert job['quantity']==4 and job['ppi']==300 and job['mirrored'] and job['design']==plan
            assert set(job['separations'])=={'layers/colour.png','layers/white-underbase.png','layers/varnish.png'}
            with Image.open(io.BytesIO(pack['layers/colour.png'])) as colour:
                assert colour.size==(1559,1087) and abs(colour.info['dpi'][0]-300)<.03
                visible=Image.new('RGB',colour.size,'white')
                visible.paste(ImageOps.mirror(colour),mask=ImageOps.mirror(colour).getchannel('A'));assert decode(visible)==url
            with Image.open(io.BytesIO(pack['layers/white-underbase.png'])) as under,Image.open(io.BytesIO(pack['layers/varnish.png'])) as gloss:
                assert under.getchannel('A').getbbox() and gloss.getchannel('A').getbbox()
                assert ImageChops.difference(under.getchannel('A'),gloss.getchannel('A')).getbbox()
            language(p,other);language(p,locale);p.reload()
            expect(p.locator('#uv-file-name')).to_have_text(a['name'])
            assert json.loads(archive(fetched(p,p.locator('#uv-project')))['project.json'])==doc
            q=fresh.new_page();q.goto(base+'/site/#/service/uv-printing/studio/travel-tumbler');language(q,locale)
            expect(q.locator('#uv-add')).to_be_enabled()
            q.locator('#uv-open-project').set_input_files({'name':'design.dukaan-uv.zip','mimeType':'application/zip','buffer':project_bytes})
            expect(q).to_have_url(base+'/site/#/service/uv-printing/studio/acrylic-plaque')
            expect(q.locator('#uv-file-name')).to_have_text(a['name'])
            recovered=archive(fetched(q,q.locator('#uv-project')))
            assert recovered==project
            email='layer-'+locale+'-'+uuid4().hex[:7]+'@example.invalid'
            enquiry=direct_form(p,base,email)
            record=owner.request.get(base+'/api/admin?id='+enquiry).json()
            brief=record['serviceQuote']['brief'];assert brief['scope']['uvPlan']==plan
            original=owner.request.get(base+'/api/admin?file='+enquiry).body()
            assert archive(original)=={k:v for k,v in project.items() if k.startswith('originals/')}
            team,review,_,_=verify_quote(owner,customer,base,messages,language,headers,artifacts,enquiry,email,locale,brief,[(1,60),(4,39)],216,'dukaan-artwork.zip',original)
            proof_files(team,'[data-admin-model] summary',{'base':a,'1':b},plan,locale)
            proof_files(review,'.customer-design summary',{'base':a,'1':b},plan,locale)
            q.locator('#uv-add').click();expect(q.locator('.bag-line')).to_have_count(1)
            q.locator('.bag-line a.shop-inline').click()
            expect(q.locator('#uv-file-name')).to_have_text(a['name'])
            q.locator('#uv-qty').fill('٢' if ar else '2');q.locator('#uv-add').click()
            contact=q.locator('.bag-checkout');email='bag-layer-'+locale+'-'+uuid4().hex[:6]+'@example.invalid'
            contact.locator('[name=name]').fill('Shop sample');contact.locator('[name=email]').fill(email)
            with q.expect_response(lambda r:r.url==base+'/api/enquiries' and r.request.method=='POST') as sent:contact.locator('[type=submit]').click()
            assert sent.value.status==201,sent.value.text()
            enquiry=sent.value.json()['id']
            record=owner.request.get(base+'/api/admin?id='+enquiry).json();brief=record['serviceQuote']['brief']
            assert brief['scope']['lines'][0]['uvPlan']==plan
            team,review,_,_=verify_quote(owner,customer,base,messages,language,headers,artifacts,enquiry,email,locale,brief,[(1,60),(2,39)],138)
            proof_files(review,'.customer-design summary',{'base':a,'1':b},plan,locale)
            assert not errors,errors
            print(locale+' | layered placement, digital and paper QR scans, exact-size PDF, original bytes, mirrored production pack, editable project transfer, direct and bag approvals passed.',flush=True)
        finally:
            for ctx in [creator,fresh,owner,customer]:ctx.close()


def check_uv_workspace(browser,base,messages,language,headers,artifacts):
    for locale in ('en','ar'):
        flow(browser,base,messages,language,headers,artifacts,locale)
        catalogue_windows(browser,base,language,locale)

