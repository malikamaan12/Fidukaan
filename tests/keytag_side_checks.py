"""Verify both sides of a key tag through the public builder, STL and quote review."""
from pathlib import Path
from uuid import uuid4

from playwright.sync_api import expect

from print_logo_checks import artwork, download, relief_bounds, set_range
from service_quote_checks import verify_quote


def design(page):
    return page.evaluate("JSON.parse(localStorage.getItem('dukaan-print-maker-v1')).shape")


def check_relief(raw,shape):
    back=shape['back']
    rear_rise=max(back['relief'] if back['text'] and back['lettering']=='raised' else 0,
                  back['logo']['depth'] if back['logo']['style']=='raised' else 0)
    for rear,face in ((False,shape),(True,back)):
        a=face['logo'];w,h=shape['width'],shape['depth']
        margin=shape['hole']+7
        available_w,available_h=w-margin-8,h-8
        factor=min(available_w/a['pw'],available_h/a['ph'])*a['size']/100
        width,height=a['pw']*factor,a['ph']*factor
        x=-w/2+margin+4+width/2+(available_w-width)*a['x']/100
        y=h/2-4-height/2-(available_h-height)*a['y']/100
        sign=-1 if rear else 1
        z=rear_rise+(0 if rear else shape['wall'])+sign*(1 if a['style']=='raised' else -1)*a['depth']
        found=relief_bounds(raw,z)
        for actual,wanted in zip(found,(width,height,x,sign*y)):
            assert abs(actual-wanted)<.002,(actual,wanted,rear,a)


def summary(table,brief,locale):
    ar=locale=='ar'
    shape=brief['scope']['printPlan']['shape']
    for side,face in [('front',shape),('back',shape['back'])]:
        name=('الوجه الأمامي' if side=='front' else 'الوجه الخلفي') if ar else side.title()
        def row(en,arabic):
            return table.get_by_text(name+' · '+(arabic if ar else en),exact=True).locator('xpath=following-sibling::dd[1]')
        expect(row('Lettering','النص')).to_contain_text(face['text'])
        expect(row('Logo artwork','ملف الشعار')).to_have_text(face['logo']['name'])
        style=face['logo']['style']
        expect(row('Logo relief','بروز الشعار أو حفره')).to_contain_text(('بارز' if style=='raised' else 'غائر') if ar else style.title())
        expect(row('Logo centre on the face','مركز الشعار على الوجه')).to_contain_text('من اليسار' if ar else 'from left')


def check_collisions_and_uploads(browser,base,language):
    with browser.new_context(reduced_motion='reduce') as context:
        context.add_init_script("""const decode=HTMLImageElement.prototype.decode;
          window.held=[];
          HTMLImageElement.prototype.decode=async function(){
            if(window.hold&&this.src.startsWith('blob:'))await new Promise(release=>window.held.push(release));
            return decode.call(this);
          };""")
        p=context.new_page();p.goto(base+'/site/#/service/3d-printing/model')
        p.locator('[data-shape=keytag]').click()
        p.locator('#pm-exact-wall').fill('3');p.locator('#pm-exact-wall').press('Tab')
        for side in ['front','back']:
            p.locator('[data-pm-side='+side+']').click()
            p.locator('#pm-lettering').fill('O')
            p.locator('#pm-side-finish').select_option('engraved')
            p.locator('#pm-exact-relief').fill('2');p.locator('#pm-exact-relief').press('Tab')
        expect(p.locator('#model-next')).to_be_disabled()
        expect(p.locator('.pm-face-error')).to_contain_text('engravings meet')
        language(p,'ar');expect(p.locator('.pm-face-error')).to_contain_text('يلتقي الحفر')
        p.locator('#pm-exact-wall').fill('٤٫٥');p.locator('#pm-exact-wall').press('Tab')
        expect(p.locator('[data-print-maker]')).to_have_attribute('data-mesh-status','fits')
        expect(p.locator('#model-next')).to_be_enabled()
        p.evaluate('window.hold=true')
        for i,(side,ext) in enumerate([('front','png'),('back','jpg')],1):
            p.locator('[data-pm-side='+side+']').click()
            p.locator('#pm-logo-file').set_input_files(artwork(ext))
            p.wait_for_function('n=>window.held.length===n',arg=i)
        language(p,'en')
        p.evaluate('window.held[1]()')
        expect(p.locator('.pm-logo-file')).to_have_text('studio-mark.jpg')
        expect(p.locator('#model-next')).to_be_disabled()
        p.evaluate('window.held[0]()')
        expect(p.locator('#model-next')).to_be_enabled()
        assert design(p)['back']['logo']['name']=='studio-mark.jpg'
        p.locator('[data-pm-side=front]').click()
        expect(p.locator('.pm-logo-file')).to_have_text('studio-mark.png')
        p.locator('#pm-logo-remove').click()
        p.locator('[data-pm-side=back]').click()
        expect(p.locator('.pm-logo-file')).to_have_text('studio-mark.jpg')
        p.locator('#pm-undo').click()
        expect(p.locator('[data-pm-side=front]')).to_have_attribute('aria-pressed','true')
        expect(p.locator('.pm-logo-file')).to_have_text('studio-mark.png')


def submit(browser,base,messages,language,headers,artifacts,locale):
    ar=locale=='ar'
    options=dict(viewport={'width':390 if ar else 1440,'height':900},locale='ar-QA' if ar else 'en-GB',
                 reduced_motion='reduce' if ar else 'no-preference')
    with browser.new_context(**options) as editor,browser.new_context(**options,extra_http_headers=headers) as owner,browser.new_context(**options) as customer:
        if ar:
            editor.add_init_script("""const get=HTMLCanvasElement.prototype.getContext;
              HTMLCanvasElement.prototype.getContext=function(type,...args){return type.startsWith('webgl')?null:get.call(this,type,...args);};""")
        p=editor.new_page();p.goto(base+'/site/#/service/3d-printing');language(p,locale)
        p.locator('#view-model-link').click();p.locator('[data-shape=keytag]').click()
        stage=p.locator('#model-canvas');maker=p.locator('[data-print-maker]')
        tag=p.locator('#pm-side-finish')
        front='دكان' if ar else 'Studio';back='Doha' if ar else 'نور'
        def text(value):
            field=p.locator('#pm-lettering');field.fill(value);field.press('Tab')
        text(front)
        front_style='engraved' if ar else 'raised'
        back_style='raised' if ar else 'engraved'
        tag.select_option(front_style)
        p.locator('#pm-logo-file').set_input_files(artwork('svg'))
        expect(p.locator('.pm-logo-file')).to_have_text('studio-mark.svg')
        expect(p.locator('#pm-logo-style')).to_have_value(front_style)
        p.locator('#pm-logo-style').select_option(back_style)
        expect(tag).to_have_value('mixed');tag.select_option(front_style)
        expect(p.locator('#pm-letter-style')).to_have_value(front_style)
        set_range(p,'depth',1.4);set_range(p,'y',44)
        p.locator('[data-pm-side=back]').click()
        expect(p.locator('#pm-lettering')).to_have_value('');expect(p.locator('.pm-logo-file')).to_have_count(0)
        text(back);tag.select_option(back_style)
        p.locator('#pm-logo-file').set_input_files(Path(__file__).with_name('fixtures')/'north-star.svg')
        expect(p.locator('.pm-logo-file')).to_have_text('north-star.svg')
        expect(p.locator('#pm-logo-style')).to_have_value(back_style)
        set_range(p,'depth',1.7)
        p.locator('#pm-logo-centre').click()
        canvas=p.locator('#pm-logo-map')
        canvas.press('Shift+ArrowRight');canvas.press('Shift+ArrowRight');canvas.press('Shift+ArrowDown')
        assert p.locator('#pm-logo-x').input_value()=='70'
        p.reload();expect(p.locator('[data-pm-side=back]')).to_have_attribute('aria-pressed','true')
        expect(p.locator('#pm-lettering')).to_have_value(back)
        expect(p.locator('.pm-logo-file')).to_have_text('north-star.svg')
        expect(p.locator('#model-next')).to_be_enabled()
        expect(maker).to_have_attribute('data-mesh-status','fits')
        if ar:expect(stage).to_have_attribute('data-renderer','canvas')
        amount=p.locator('#pm-total').inner_text();raw=download(p)
        chosen=design(p);check_relief(raw,chosen)
        model_canvas=stage.locator('canvas').first
        rear=model_canvas.screenshot()
        p.evaluate("""const stage=document.querySelector('#model-canvas');window.didAnimate=false;
            new MutationObserver(()=>{if(stage.dataset.turning==='true')window.didAnimate=true;}).observe(stage,{attributes:true,attributeFilter:['data-turning']});""")
        p.locator('#pm-flip').click()
        expect(stage).to_have_attribute('data-face','front')
        expect(stage).to_have_attribute('data-turning','false')
        expect(p.locator('#pm-lettering')).to_have_value(front)
        assert p.evaluate('window.didAnimate')==(not ar)
        assert model_canvas.screenshot()!=rear and p.locator('#pm-total').inner_text()==amount
        assert download(p)==raw
        if artifacts and not ar:
            p.locator('.pm-tag-art > h2').evaluate("(e)=>e.scrollIntoView({block:'start'})")
            p.screenshot(path=artifacts/'keytag-front-en.jpg')
        # Printing on its side changes the STL orientation. Inspecting either face still uses the same file.
        p.locator('[data-pm-tab=settings]').click()
        p.locator('#model-axis').select_option('x')
        p.locator('#pm-flip').click();expect(stage).to_have_attribute('data-face','back')
        rotated=download(p);assert rotated!=raw
        p.locator('#pm-flip').click();assert download(p)==rotated
        p.locator('#model-axis').select_option('z')
        p.locator('[data-pm-tab=design]').click();p.locator('[data-pm-side=back]').click()
        expect(stage).to_have_attribute('data-turning','false')
        if artifacts and not ar:
            language(p,'ar')
            expect(stage).to_have_attribute('data-face','back')
            expect(maker).to_have_attribute('data-mesh-status','fits')
            p.locator('.pm-tag-art > h2').evaluate("(e)=>e.scrollIntoView({block:'start'})")
            p.screenshot(path=artifacts/'keytag-engraved-back-ar.jpg')
            language(p,locale)
        if artifacts and ar:
            p.set_viewport_size({'width':1370,'height':920})
            p.locator('.pm-tag-art > h2').evaluate("(e)=>e.scrollIntoView({block:'start'})")
            p.screenshot(path=artifacts/'keytag-back-ar.jpg')
            p.set_viewport_size({'width':390,'height':900})
        expect(p.locator('#pm-lettering')).to_have_value(back)
        p.locator('#model-quantity').fill('٢' if ar else '2')
        assert p.evaluate('document.documentElement.scrollWidth<=innerWidth+1')
        p.locator('#model-next').click();form=p.locator('#enquiry')
        for name in ('studio-mark.svg','north-star.svg',front,back):expect(form.locator('.tide-scope')).to_contain_text(name)
        preview=p.locator('[data-design-preview=print]')
        preview.locator('[data-print-flip]').click();expect(preview.locator('.gift-surface')).to_have_attribute('data-face','back')
        email=f'two-sided-{locale}-{uuid4().hex[:8]}@example.invalid'
        form.locator('[name=name]').fill('عميل تجريبي' if ar else 'Sample Maker');form.locator('[name=email]').fill(email)
        with p.expect_response(lambda r:r.url==base+'/api/enquiries' and r.request.method=='POST') as sent:
            form.locator('[type=submit]').click()
        assert sent.value.status==201,sent.value.text();eid=sent.value.json()['id']
        record=owner.request.get(base+'/api/admin?id='+eid).json();brief=record['serviceQuote']['brief'];scope=brief['scope']
        del chosen['logo']['mask'],chosen['back']['logo']['mask']
        assert scope['printPlan']['shape']==chosen and scope['quantity']==2
        data=owner.request.get(base+'/api/admin?file='+eid).body();assert data==raw
        rates=[(line['quantity'],line['price']) for line in record['serviceQuote']['items']]
        total=round(sum(q*price for q,price in rates),2)
        verify_quote(owner,customer,base,messages,language,headers,artifacts,eid,email,locale,brief,rates,total,scope['designFile'],data,summary)
        print(f'Two-sided key tag {locale} | {front_style} front and {back_style} back | exact STL and approved quote | QAR {total:.2f}',flush=True)


def check_keytag_sides(browser,base,messages,language,headers,artifacts):
    check_collisions_and_uploads(browser,base,language)
    for locale in ['en','ar']:submit(browser,base,messages,language,headers,artifacts,locale)

