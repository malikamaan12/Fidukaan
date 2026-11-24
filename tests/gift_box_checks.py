"""Assemble, personalise and approve a mixed gift box in the isolated Worker and test inbox."""
from uuid import uuid4

from playwright.sync_api import expect

from gift_size_checks import check_size_options, accept_mixed_size
from gift_packing_checks import arrange_box, review_box
from production_quote_checks import option
from service_quote_checks import verify_quote
from storefront_checks import money
from uv_shop_checks import art


def check_gift_boxes(browser, base, messages, language, headers, artifacts):
    for locale in ('en', 'ar'):
        check_box(browser, base, messages, language, headers, artifacts, locale)


def check_box(browser, base, messages, language, headers, artifacts, locale):
    ar = locale == 'ar'
    other = 'en' if ar else 'ar'
    url = base + '/site/#/shop/build-a-box'
    viewport = {'width': 390 if ar else 1360, 'height': 860}
    context = browser.new_context(viewport=viewport, reduced_motion='reduce', has_touch=ar)
    owner = browser.new_context(extra_http_headers=headers, reduced_motion='reduce')
    customer = browser.new_context(viewport=viewport, reduced_motion='reduce')
    name = 'نور' if ar else 'Noor'
    card = 'إلى نور & ليلى\nبكل الحب <3' if ar else 'For Noor & Layla\nWith love <3'
    packaging, packing_price = ('wood', 45) if ar else ('cobalt', 28)
    email = 'box-' + locale + '-' + uuid4().hex[:7] + '@example.invalid'
    errors = []
    try:
        p = context.new_page()
        p.on('pageerror', lambda err: errors.append(str(err)))
        p.set_default_timeout(15000)
        p.goto(base + '/site/#/shop/gift-keyring', wait_until='domcontentloaded')
        language(p, locale)
        p.locator('.shop-buy [type=submit]').click()
        expect(p.locator('.shop-status a')).to_be_visible()
        p.goto(base + '/site/#/')
        p.locator('.maker-secondary').click()
        expect(p).to_have_url(url)
        expect(p.locator('[data-box-sku]')).to_have_count(19)
        expect(p.locator('[data-box-quote] button')).to_be_disabled()
        for key in ['cobalt', 'wood', 'kraft', packaging]:
            p.locator('[data-pack-option='+key+']').click()
            expect(p.locator('[data-pack-photo]')).to_have_attribute('src', 'shop-media/box-'+key+'.webp')
        p.locator('#box-message').fill(card)
        language(p, other)
        expect(p.locator('#box-message')).to_have_value(card)
        language(p, locale)
        p.reload(wait_until='domcontentloaded')
        expect(p.locator('#box-message')).to_have_value(card)
        expect(p.locator('[name=packaging][value='+packaging+']')).to_be_checked()

        def row(sku):
            return p.locator('[data-box-line]').filter(has=p.locator('a[href*="/design/'+sku+'/"]'))

        check_size_options(p,locale,packaging,row,artifacts)
        groups = [('uv','maple-coaster',9),('gifts','gift-keyring',3),
                  ('print','desk-organiser',3),('decor','desk-object',3)]
        for index,(group,sku,count) in enumerate(groups):
            p.locator('[data-box-filter='+group+']').click()
            expect(p.locator('[data-box-sku]')).to_have_count(count)
            p.locator('[data-box-add='+sku+']').click()
            expect(p.locator('[data-box-line]')).to_have_count(index+1)
        p.locator('[data-box-add=event-display]').click()
        expect(row('event-display')).to_be_visible()
        row('event-display').locator('[data-box-remove]').click()
        expect(row('event-display')).to_have_count(0)

        second = context.new_page()
        second.goto(url, wait_until='domcontentloaded')
        expect(second.locator('[data-box-line]')).to_have_count(4)
        row('maple-coaster').locator('[data-box-step="1"]').click()
        expect(row('maple-coaster').locator('[data-box-qty]')).to_have_text('٢' if ar else '2')
        second.locator('#box-message').fill('outdated')
        expect(second.locator('[data-box-status] button')).to_be_visible()
        second.locator('[data-box-status] button').click()
        expect(second.locator('#box-message')).to_have_value(card)
        second.close()

        row('maple-coaster').locator('a').click()
        expect(p.locator('#uv-quote')).to_be_hidden()
        p.locator('[data-uv-key=text]').fill(name)
        p.locator('[data-uv-key=finish]').select_option('gloss')
        p.locator('#uv-add').click()
        expect(p).to_have_url(url)
        row('gift-keyring').locator('a').click()
        logo = art('box-art.png', '#344fd0')
        p.locator('#art').set_input_files(logo)
        expect(p.locator('#art-status')).to_have_text(logo['name'])
        p.locator('#message').fill(name)
        option(p,'finish','gloss')
        p.locator('#gift-next').click()
        expect(p).to_have_url(url)
        row('desk-organiser').locator('a').click()
        action = p.locator('#model-next')
        expect(action).to_be_enabled(timeout=30000)
        print_price = round(money(p.locator('#pm-total').inner_text())-85,2)
        assert print_price>0
        action.click()
        expect(p).to_have_url(url,timeout=20000)
        row('desk-object').locator('a').click()
        decor = p.locator('[data-decor-form]')
        decor.locator('[name=finish]').select_option('polished')
        decor.locator('[name=display]').select_option('plinth')
        decor.locator('[name=inscription]').fill(name)
        decor.locator('[type=submit]').click()
        expect(p).to_have_url(url)
        p.locator('[data-box-filter=jewellery]').click()
        p.locator('[data-box-sku=name-necklace] .box-add').click()
        p.locator('#necklace-name').fill(name)
        option(p,'metal','rose');option(p,'chainLength','50')
        option(p,'pendantSize','40');option(p,'finish','satin')
        p.locator('#necklace-material').select_option('sterling')
        p.locator('#necklace-editor [type=submit]').click()
        expect(p).to_have_url(url)
        expect(p.locator('[data-box-line]')).to_have_count(5)
        expect(p.locator('#box-message')).to_have_value(card)
        size, packing_price = accept_mixed_size(p,locale,artifacts)
        layout, packing_list = arrange_box(p,locale,language,packaging,card,artifacts)
        rates=[(2,24),(1,33),(1,print_price),(1,102),(1,134),(1,365),(1,packing_price)]
        total=round(sum(q*r for q,r in rates),2)
        assert money(p.locator('[data-box-total]').inner_text())==total, (p.locator('[data-box-totals]').inner_text(),rates)
        for width in [320,viewport['width']]:
            p.set_viewport_size({'width':width,'height':860})
            assert p.evaluate('document.documentElement.scrollWidth<=innerWidth+1')
        if artifacts:
            p.locator('#box-review').screenshot(path=artifacts/('gift-box-review-'+locale+'.jpg'))
        form=p.locator('[data-box-quote]')
        form.locator('[name=name]').fill(name)
        form.locator('[name=email]').fill(email)
        p.route('**/api/enquiries',lambda route:route.fulfill(status=503,body='test retry'),times=1)
        form.locator('button').click()
        expect(p.locator('[data-box-status]')).to_contain_text('محفوظ' if ar else 'saved')
        expect(p.locator('#box-message')).to_have_value(card)
        p.evaluate("""()=>{const send=window.fetch;window.fetch=(url,o)=>{
          if(url==='/api/enquiries'&&o?.body instanceof FormData&&!window.testBoxPayload)window.testBoxPayload=o.body;
          return send(url,o);
        };}""")
        with p.expect_response(lambda r:r.url==base+'/api/enquiries' and r.request.method=='POST') as sent:
            form.locator('button').click()
        assert sent.value.status==201, sent.value.text()
        enquiry=sent.value.json()['id']
        expect(p.locator('[data-box-reference]')).to_have_text(enquiry)
        retry=p.evaluate("""async()=>{const r=await fetch('/api/enquiries',{method:'POST',body:window.testBoxPayload});return [r.status,await r.json()];}""")
        assert retry==[200,{'id':enquiry}]
        invalid=p.evaluate("""async()=>{
          const data=new FormData();for(const [k,v] of window.testBoxPayload) data.append(k,v);
          const design=JSON.parse(data.get('design')),poses=design.quoteScope.giftBox.layout.positions;
          poses[0].slot=poses[1].slot;data.set('design',JSON.stringify(design));data.set('requestKey',crypto.randomUUID());
          return (await fetch('/api/enquiries',{method:'POST',body:data})).status;
        }""")
        assert invalid==400,invalid
        too_small=p.evaluate("""async()=>{
          const data=new FormData();for(const [key,value] of window.testBoxPayload) data.append(key,value);
          const design=JSON.parse(data.get('design'));design.quoteScope.giftBox.size='small';
          design.quoteScope.giftBox.price=0;design.quoteScope.giftBox.fits=true;data.set('design',JSON.stringify(design));
          data.set('requestKey',crypto.randomUUID());const r=await fetch('/api/enquiries',{method:'POST',body:data});return [r.status,(await r.json()).reason];
        }""")
        assert too_small==[400,'fit'],too_small
        p.reload(wait_until='domcontentloaded')
        expect(p.locator('[data-box-reference]')).to_have_text(enquiry)
        p.locator('[data-box-new]').click()
        expect(p.locator('#box-message')).to_have_value('')
        expect(p.locator('[name=packaging][value=kraft]')).to_be_checked()
        expect(p.locator('[data-box-line]')).to_have_count(0)
        p.goto(base+'/site/#/shop/bag')
        expect(p.locator('.bag-line')).to_have_count(1)
        assert 'gift-keyring' in p.locator('.bag-title').get_attribute('href')

        record=owner.request.get(base+'/api/admin?id='+enquiry).json()
        brief=record['serviceQuote']['brief']
        assert brief['scope']['giftBox']=={'packaging':packaging,'message':card,'layout':layout,'size':size}
        lines=brief['scope']['lines']
        assert [l['sku'] for l in lines]==[sku for _,sku,_ in groups]+['name-necklace']
        assert lines[0]['uvPlan']['text']==name and lines[1]['spec']['message']==name
        assert lines[2]['spec']['printPlan']['shape']['kind']=='organiser'
        assert lines[3]['spec']['decor']['text']==name and lines[4]['spec']['inscription']==name
        assert owner.request.get(base+'/api/admin?file='+enquiry+'&line=1').body()==logo['buffer']

        def summary(panel,_,lang):
            names={'cobalt':('Cobalt magnetic box','صندوق أزرق مغناطيسي'),'wood':('Wooden keepsake box','صندوق تذكاري خشبي')}
            expect(panel.locator('h3')).to_have_text('تفاصيل صندوق الهدايا' if lang=='ar' else 'Gift box details')
            expect(panel.get_by_text(names[packaging][lang=='ar'],exact=True)).to_be_visible()
            expect(panel.locator('.gift-card-message')).to_have_css('white-space','pre-wrap')
            assert panel.locator('.gift-card-message').text_content()==card

        def review_design(page, details, role):
            review_box(page,details,packaging,card,packing_list,role,locale,artifacts,size)

        team,review,_,_=verify_quote(owner,customer,base,messages,language,headers,artifacts,enquiry,email,locale,brief,rates,total,check_summary=summary,check_design=review_design)
        summary(team.locator('.tide-scope').first,brief,locale)
        if artifacts: review.screenshot(path=artifacts/('gift-box-approved-'+locale+'.jpg'))
        assert not errors,errors
        print(f'{locale} | one approved QAR {total:,.2f} box; five customised collections, one {size} {packaging} package, original artwork, saved 3D layout, drag, card, team/customer previews and retry passed.',flush=True)
    finally:
        for ctx in (context,owner,customer):ctx.close()
