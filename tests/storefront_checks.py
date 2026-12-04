"""Browse and personalise every SKU, edit a mixed bag, and approve one bilingual sample quote."""
import json
import re
from uuid import uuid4
from playwright.sync_api import expect
from service_quote_checks import verify_quote
from production_quote_checks import option
from uv_shop_checks import art

GROUPS=[
    ('uv',['acrylic-plaque','maple-coaster','metal-card','travel-tumbler','glass-panel','desk-sign','phone-case','ceramic-tile','transfer-decal']),
    ('decor',['desk-object','wall-piece','event-display']),
    ('jewellery',['name-necklace']),
    ('print',['desk-organiser','printed-nameplate','two-sided-tag']),
    ('gifts',['gift-box','gift-keyring','gift-award'])]
RATES={'acrylic-plaque':(60,26),'maple-coaster':(60,20),'metal-card':(60,18),'travel-tumbler':(80,54),'glass-panel':(60,36),'desk-sign':(95,38),'phone-case':(60,28),'ceramic-tile':(60,27),'transfer-decal':(65,12)}
AR_TRANS=str.maketrans('0123456789.','٠١٢٣٤٥٦٧٨٩٫')
def money(text):
    text=text.translate(str.maketrans('٠١٢٣٤٥٦٧٨٩٫٬','0123456789.,'))
    return round(float(re.search(r'\d[\d,]*(?:\.\d+)?',text)[0].replace(',','')),2)

def mixed(browser,base,messages,language,headers,artifacts,locale):
    ar=locale=='ar'
    def val(n):return str(n).translate(AR_TRANS) if ar else str(n)
    options={'viewport':{'width':390 if ar else 1360,'height':860},'locale':'ar-QA' if ar else 'en-GB','reduced_motion':'reduce'}
    creator=browser.new_context(**options);owner=browser.new_context(**options,extra_http_headers=headers);customer=browser.new_context(**options)
    errors=[];files={};products=[];rates=[];running=0
    try:
        p=creator.new_page();p.set_default_timeout(14000);p.on('pageerror',lambda err:errors.append(str(err)))
        p.goto(base+'/site/#/shop', wait_until='domcontentloaded', timeout=30000)
        language(p,locale);expect(p.locator('.shop-card')).to_have_count(19)
        expect(p.locator('.shop-cover .edition-piece')).to_have_count(2)
        p.wait_for_function("[...document.querySelectorAll('.edition-piece img')].every(img=>img.naturalWidth>0)")
        assert p.evaluate('document.documentElement.scrollWidth<=innerWidth+1')
        if artifacts:p.screenshot(path=artifacts/('storefront-'+locale+'.jpg'))
        p.locator('[data-shop-browse]').click()
        p.locator('#shop-search').fill('خَشَب' if ar else 'wood');assert 0<p.locator('.shop-card').count()<19
        p.locator('#shop-search').fill('')
        filters=p.get_by_role('button',name='التصفية والترتيب' if ar else 'Filters and sort')
        if filters.is_visible() and filters.get_attribute('aria-expanded')=='false':filters.click()
        p.locator('#shop-sort').select_option('high')
        order=p.locator('.shop-card a').evaluate_all("a=>a.map(x=>ServiceQuotes.shopItems[x.hash.split('/').pop()].unit)")
        assert order==sorted(order,reverse=True)
        for group,skus in GROUPS:
            for sku in skus:
                p.goto(base+'/site/#/shop', wait_until='domcontentloaded', timeout=30000)
                p.locator('.shop-filter a[href="#/shop/collection/'+group+'"]').click()
                expect(p.locator('.shop-card')).to_have_count(len(skus))
                p.locator('.shop-card a[href="#/shop/'+sku+'"]').click();p.locator('[data-customise]').click()
                qty=2
                if group=='uv':
                    expect(p.locator('#uv-add')).to_be_enabled()
                    p.locator('[data-uv-key=text]').fill(('دكان' if ar else 'Dukaan')+' '+val(len(products)+1))
                    p.locator('[data-uv-key=finish]').select_option('gloss');p.locator('#uv-qty').fill(val(qty))
                    if sku=='acrylic-plaque':
                        files[sku]=art('طباعة.png' if ar else 'print.png','#a73a72')
                        p.locator('#uv-file').set_input_files(files[sku]);expect(p.locator('#uv-file-name')).to_have_text(files[sku]['name'])
                    setup,unit=RATES[sku];unit+=4
                    assert money(p.locator('#uv-price').inner_text())==setup+unit*qty
                    p.locator('#uv-add').click()
                elif group=='decor':
                    form=p.locator('[data-decor-form]');form.locator('[name=quantity]').fill(val(qty))
                    form.locator('[name=finish]').select_option('polished');form.locator('[name=colour]').select_option('cobalt')
                    display={'desk-object':'plinth','wall-piece':'standoff','event-display':'foot'}[sku]
                    form.locator('[name=display]').select_option(display)
                    form.locator('[name=inscription]').fill('المجلس' if ar else 'Majlis')
                    form.locator('[data-decor-mm="0"]').fill(val(4));assert not form.evaluate('f=>f.checkValidity()')
                    width={'desk-object':160,'wall-piece':360,'event-display':420}[sku]
                    form.locator('[data-decor-mm="0"]').fill(val(width))
                    setup,unit={'desk-object':(90,102),'wall-piece':(140,127),'event-display':(170,112)}[sku]
                    assert money(form.locator('[data-shop-price]').inner_text())==setup+unit*qty
                    if artifacts and sku=='desk-object':p.locator('.decor-work').screenshot(path=artifacts/('decor-'+locale+'.jpg'))
                    form.locator('[type=submit]').click()
                elif group=='jewellery':
                    form=p.locator('#necklace-editor');p.locator('#necklace-name').fill('نور' if ar else 'Noor')
                    p.locator('#necklace-qty').fill(val(qty))
                    option(p,'metal','rose');option(p,'chainLength','50')
                    option(p,'pendantSize','40')
                    option(p,'finish','satin');p.locator('#neck-circumference').fill(val(36.5))
                    p.locator('#necklace-material').select_option('sterling');setup,unit=95,134
                    assert money(form.locator('[data-shop-price]').inner_text())==363
                    form.locator('[type=submit]').click()
                elif group=='print':
                    action=p.locator('#model-next');expect(action).to_be_enabled(timeout=30000)
                    width={'desk-organiser':68,'printed-nameplate':104,'two-sided-tag':72}[sku]
                    p.locator('#pm-exact-width').fill(val(width));p.locator('#pm-exact-width').press('Tab')
                    if sku!='desk-organiser':p.locator('#pm-lettering').fill('نور' if ar else 'Noor');p.locator('#pm-lettering').press('Tab')
                    if sku=='two-sided-tag':
                        p.locator('[data-pm-side=back]').click();p.locator('#pm-lettering').fill('قطر' if ar else 'Qatar');p.locator('#pm-lettering').press('Tab')
                    p.locator('[data-pm-tab=settings]').click();p.locator('#model-material').select_option('petg')
                    p.locator('#model-finish').select_option('sanded');p.locator('#model-quantity').fill(val(qty))
                    expect(action).to_be_enabled(timeout=30000)
                    setup=85;unit=round((money(p.locator('#pm-total').inner_text())-setup)/qty,2);assert unit>38
                    action.click()
                else:
                    form=p.locator('#gift-editor');p.locator('#message').fill('هدية خاصة' if ar else 'Made for you')
                    p.locator('#qty').fill(val(qty))
                    finish={'gift-box':'foil','gift-keyring':'gloss','gift-award':'engraved'}[sku]
                    option(p,'finish',finish)
                    option(p,'colour','sage')
                    if sku=='gift-box':
                        files[sku]=art('هدية.png' if ar else 'gift.png','#364ace')
                        p.locator('#art').set_input_files(files[sku]);expect(p.locator('#art-status')).to_have_text(files[sku]['name'])
                        language(p,'en' if ar else 'ar');language(p,locale)
                        expect(p.locator('#art-status')).to_have_text(files[sku]['name'])
                        expect(p.locator('#message')).to_have_value('هدية خاصة' if ar else 'Made for you')
                    setup,unit={'gift-box':(50,32),'gift-keyring':(35,33),'gift-award':(60,32)}[sku]
                    assert money(form.locator('[data-shop-price]').inner_text())==setup+unit*qty
                    p.locator('#gift-next').click()
                expect(p).to_have_url(base+'/site/#/shop/bag',timeout=15000)
                products.append(sku);rates.extend([(1,setup),(qty,unit)]);running=round(running+setup+qty*unit,2)
                expect(p.locator('.bag-line')).to_have_count(len(products))
                assert money(p.locator('[data-bag-total]').inner_text())==running,sku
            print(locale+' | '+group+' customised and added',flush=True)
        p.reload();expect(p.locator('.bag-line')).to_have_count(19)
        # A saved line reopens from IndexedDB with its own artwork and original configuration.
        def row(sku):return p.locator('.bag-line').filter(has=p.locator('a.bag-title[href="#/shop/'+sku+'"]'))
        # A new inscription on the same product is a distinct line. A stale tab must not undo it.
        other=creator.new_page();other.goto(base+'/site/#/shop/bag');expect(other.locator('.bag-line')).to_have_count(19)
        p.goto(base+'/site/#/shop/gift-keyring', wait_until='domcontentloaded', timeout=30000)
        p.locator('[data-customise]').click()
        p.locator('#gift-reset').click();expect(p.locator('#gift-material')).to_have_value('metal')
        p.locator('#message').fill('نسخة ثانية' if ar else 'Second edition');p.locator('#gift-next').click()
        expect(row('gift-keyring')).to_have_count(2);expect(p.locator('.bag-line')).to_have_count(20)
        other.locator('[data-note]').first.fill('تعديل متزامن' if ar else 'Concurrent edit')
        reload=other.locator('.shop-status button');expect(reload).to_be_visible();reload.click()
        expect(other.locator('.bag-line')).to_have_count(20);expect(other.locator('[data-note]').first).to_have_value('')
        other.close()
        row('gift-keyring').last.locator('[data-remove]').click();expect(p.locator('.bag-line')).to_have_count(19)
        assert money(p.locator('[data-bag-total]').inner_text())==running
        row('gift-box').locator('.shop-inline').click();expect(p.locator('#art-status')).to_have_text(files['gift-box']['name'])
        p.locator('#message').fill('مخصص لك' if ar else 'Especially yours');p.locator('#gift-next').click();expect(row('gift-box')).to_contain_text('مخصص لك' if ar else 'Especially yours')
        row('two-sided-tag').locator('.shop-inline').click();expect(p.locator('#model-next')).to_be_enabled(timeout=30000)
        p.locator('[data-pm-side=back]').click();expect(p.locator('#pm-lettering')).to_have_value('قطر' if ar else 'Qatar');p.locator('#model-next').click()
        row('event-display').locator('.shop-inline').click();expect(p.locator('[name=display]')).to_have_value('foot');p.locator('[data-decor-form] [type=submit]').click()
        row('name-necklace').locator('.shop-inline').click();expect(p.locator('#necklace-name')).to_have_value('نور' if ar else 'Noor');expect(p.locator('[name=chainLength]:checked')).to_have_value('50');p.locator('#necklace-editor [type=submit]').click()
        row('acrylic-plaque').locator('[data-note]').fill('تغليف منفصل' if ar else 'Pack separately')
        if artifacts:
            p.locator('.bag-checkout').scroll_into_view_if_needed();p.screenshot(path=artifacts/('whole-bag-'+locale+'.jpg'))
        contact=p.locator('.bag-checkout');email='full-store-'+locale+'-'+uuid4().hex[:7]+'@example.invalid'
        contact.locator('[name=name]').fill('عميل المتجر' if ar else 'Store sample');contact.locator('[name=email]').fill(email)
        p.evaluate("""()=>{const orig=window.fetch;window.fetch=(url,o)=>{if(url==='/api/enquiries'&&o?.body instanceof FormData)window.sampleBagPayload=o.body;return orig(url,o);};}""")
        with p.expect_response(lambda r:r.url==base+'/api/enquiries' and r.request.method=='POST') as sent:contact.locator('[type=submit]').click()
        assert sent.value.status==201,sent.value.text()
        enquiry=sent.value.json()['id'];expect(p.locator('.shop-empty')).to_contain_text(enquiry)
        retry=p.evaluate("""async()=>{const r=await fetch('/api/enquiries',{method:'POST',body:window.sampleBagPayload});return [r.status,await r.json()];}""")
        assert retry==[200,{'id':enquiry}]
        record=owner.request.get(base+'/api/admin?id='+enquiry).json();brief=record['serviceQuote']['brief'];lines=brief['scope']['lines']
        assert [l['sku'] for l in lines]==products and len(lines)==19 and all('uvPlan' in l or 'spec' in l for l in lines)
        assert lines[products.index('two-sided-tag')]['spec']['printPlan']['shape']['back']['text']==('قطر' if ar else 'Qatar')
        assert lines[products.index('name-necklace')]['spec']['neckCircumference']==36.5
        assert lines[0]['note']==('تغليف منفصل' if ar else 'Pack separately')
        team,review,_,link=verify_quote(owner,customer,base,messages,language,headers,artifacts,enquiry,email,locale,brief,rates,running)
        for page,selector in [(team,'[data-admin-model] summary'),(review,'.customer-design summary')]:
            page.locator(selector).click();picker=page.locator('[data-shop-proof-line]')
            assert picker.locator('option').count()==19
            for sku in ['acrylic-plaque','gift-box','two-sided-tag','name-necklace','event-display']:
                ix=products.index(sku);picker.select_option(str(ix));stage=page.locator('[data-shop-proof-body]')
                if sku=='acrylic-plaque':expect(stage.locator('[data-design-preview=uv]')).to_have_attribute('data-renderer','uv')
                elif sku=='event-display':expect(stage.locator('[data-shop-decor]')).to_be_visible()
                else:
                    expect(stage.locator('canvas').first).to_be_visible(timeout=20000)
                    if sku=='name-necklace':expect(stage.locator('[data-design-preview=necklace]')).to_have_attribute('data-model-name','نور' if ar else 'Noor')
                    if sku in ['two-sided-tag','gift-box']:
                        with page.expect_download() as event:stage.locator('[data-shop-source]').click()
                        data=event.value.path().read_bytes()
                        if sku=='gift-box':assert data==files[sku]['buffer']
                        else:assert len(data)>1000 and event.value.suggested_filename=='dukaan-keytag.stl'
            page.locator(selector).click()
        late=products.index('gift-box');assert late>=16
        assert owner.request.get(base+'/api/admin?file='+enquiry+'&line='+str(late)).body()==files['gift-box']['buffer']
        assert customer.request.get(base+'/api/admin?file='+enquiry+'&line='+str(late)).status in (401,403)
        assert customer.request.post(base+'/api/quote-access',data={'token':link.split('#')[1],'action':'design-file','line':products.index('event-display')}).status==404
        assert not errors,errors
        print(f'{locale} | all 19 customised designs on ONE approved QAR {running:,.2f} quotation; 38 priced rows, protected originals and duplicate-safe checkout passed.',flush=True)
    finally:
        for ctx in (creator,owner,customer):ctx.close()

def check_storefront(browser,base,messages,language,headers,artifacts):
    for locale in ('en','ar'):mixed(browser,base,messages,language,headers,artifacts,locale)
