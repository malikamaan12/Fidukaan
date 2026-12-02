"""A design from each studio reaches one quote and can be reopened on this device."""
from pathlib import Path
from uuid import uuid4
from playwright.sync_api import expect
from print_logo_checks import artwork
from production_quote_checks import option
from service_quote_checks import verify_quote
from storefront_checks import money

FIXTURES = Path(__file__).with_name('fixtures')


def check_storefront_handoff(browser, base, messages, language, headers, artifacts=None):
    for locale in ('en', 'ar'):
        ar = locale == 'ar'
        context = browser.new_context(viewport={'width': 390 if ar else 1280, 'height': 840}, reduced_motion='reduce')
        owner = browser.new_context(extra_http_headers=headers)
        customer = browser.new_context()
        try:
            page = context.new_page()
            page.set_default_timeout(20000)
            errors = []
            page.on('pageerror', lambda e: errors.append(str(e)))
            home = f'{base}/site/?lang={locale}#/'
            page.goto(home + 'builder/keychain')
            expect(page.locator('html')).to_have_attribute('dir', 'rtl' if ar else 'ltr')
            gift = artwork('png')
            message = 'من نور' if ar else 'From Noor'
            page.locator('#message').fill(message)
            page.locator('#qty').fill('٢' if ar else '2')
            page.locator('#art').set_input_files(gift)
            expect(page.locator('#art-status')).to_have_text(gift['name'])
            option(page, 'finish', 'gloss')
            expect(page.locator('#gift-editor [data-shop-price]')).not_to_have_text('—')
            gift_total = money(page.locator('#gift-editor [data-shop-price]').inner_text())
            page.locator('[data-studio-bag]').click()
            expect(page.locator('.bag-line')).to_have_count(1)
            assert money(page.locator('[data-bag-total]').inner_text()) == gift_total

            page.goto(home + 'jewellery/photo')
            name = 'نورة' if ar else 'Noura'
            page.locator('#necklace-name').fill(name)
            page.locator('#neck-circumference').fill('٣٦٫٥' if ar else '36.5')
            option(page, 'chainLength', '50')
            option(page, 'pendantSize', '40')
            expect(page.locator('[data-studio-bag]')).to_be_enabled()
            necklace_total = money(page.locator('#necklace-editor [data-shop-price]').inner_text())
            page.locator('[data-studio-bag]').click()
            expect(page.locator('.bag-line')).to_have_count(2)
            assert money(page.locator('[data-bag-total]').inner_text()) == round(gift_total + necklace_total, 2)

            page.goto(home + 'shop/two-sided-tag/customise')
            for side, filename in [('front','studio-mark.svg'), ('back','north-star.svg')]:
                page.locator('[data-pm-side='+side+']').click()
                page.locator('#pm-logo-file').set_input_files(FIXTURES/filename)
                expect(page.locator('#pm-logo-style')).to_be_visible()
                if side == 'back':
                    page.locator('#pm-logo-style').select_option('engraved')
                expect(page.locator('#model-next')).to_be_enabled(timeout=35000)
            page.locator('#model-next').click()
            expect(page.locator('.bag-line')).to_have_count(3)
            tag = page.locator('.bag-line').filter(has=page.locator('[href="#/shop/two-sided-tag"].bag-title'))
            page.reload()
            tag.locator('.shop-inline').click()
            for side, style in [('front','raised'), ('back','engraved')]:
                page.locator('[data-pm-side='+side+']').click()
                expect(page.locator('#pm-logo-style')).to_have_value(style)
                expect(page.locator('#model-next')).to_be_enabled(timeout=35000)
            page.locator('#pm-logo-x').press('ArrowRight')
            page.locator('#model-next').click()
            expect(page.locator('.bag-line')).to_have_count(3)

            # A pre-upgrade row still owns its original STL but has no editable outline.
            if ar:
                page.evaluate("""async()=>shopRecord('bag',bag=>{
                    const tag=bag.lines.find(l=>l.sku==='two-sided-tag');
                    delete tag.printLogoMasks;tag.stamp=crypto.randomUUID();return bag;
                })""")
                tag.locator('.shop-inline').click()
                legacy = page.locator('.print-restore')
                expect(legacy.locator('[download]')).to_have_attribute('download','dukaan-keytag.stl')
                legacy.locator('[data-restore-side=front] [type=file]').set_input_files(FIXTURES/'studio-mark.svg')
                legacy.locator('[data-restore-side=back] [type=checkbox]').check()
                legacy.locator('[type=submit]').click()
                expect(page.locator('#model-next')).to_be_enabled(timeout=35000)
                page.locator('[data-pm-side=back]').click()
                expect(page.locator('#pm-logo-style')).to_have_count(0)
                page.locator('#model-next').click()
                expect(page.locator('.bag-line')).to_have_count(3)

            displayed_total = money(page.locator('[data-bag-total]').inner_text())
            email = f'{uuid4().hex[:12]}@example.invalid'
            checkout = page.locator('.bag-checkout')
            checkout.locator('[name=name]').fill(name)
            checkout.locator('[name=email]').fill(email)
            page.route('**/api/enquiries', lambda r: r.fulfill(status=503, body='{}'), times=1)
            checkout.locator('[type=submit]').click()
            expect(checkout.locator('.shop-status')).not_to_be_empty()
            expect(page.locator('.bag-line')).to_have_count(3)
            expect(page.locator('[data-bag-receipt]')).to_have_count(0)

            if ar:
                other = context.new_page()
                other.goto(home + 'shop/bag')
                expect(other.locator('.bag-line')).to_have_count(3)
                def change_during_checkout(route):
                    accepted = route.fetch()
                    other.locator('[data-qty]').first.fill('٣')
                    other.wait_for_function("async()=>(await getShopBag()).lines[0].quantity===3")
                    route.fulfill(response=accepted)
                page.route('**/api/enquiries', change_during_checkout, times=1)
            with page.expect_response(lambda r: r.url==base+'/api/enquiries') as sent:
                checkout.locator('[type=submit]').click()
            assert sent.value.status == 201, sent.value.text()
            reference = sent.value.json()['id']
            expect(page.locator('[data-bag-reference]')).to_have_text(reference)
            page.reload()
            expect(page.locator('[data-bag-reference]')).to_have_text(reference)
            expect(page.locator('.bag-line')).to_have_count(1 if ar else 0)
            if ar:
                expect(page.locator('[data-qty]')).to_have_value('3')
            receipt = page.evaluate("async()=>(await getShopBag()).receipt")
            assert receipt['pieces']==4 and receipt['totalMinor']==round(displayed_total*100)
            assert page.evaluate('document.documentElement.scrollWidth<=innerWidth+1')
            if artifacts:
                page.locator('[data-bag-receipt]').screenshot(path=artifacts/f'handoff-receipt-{locale}.png')
            language(page, 'en' if ar else 'ar')
            expect(page.locator('[data-bag-reference]')).to_have_text(reference)
            data = owner.request.get(base+'/api/admin?id='+reference).json()
            brief = data['serviceQuote']['brief']
            lines = brief['scope']['lines']
            assert [l['sku'] for l in lines] == ['gift-keyring','name-necklace','two-sided-tag']
            assert lines[0]['spec']['message']==message and lines[0]['quantity']==2
            assert owner.request.get(base+'/api/admin?file='+reference+'&line=0').body()==gift['buffer']
            necklace=lines[1]['spec']
            assert (necklace['inscription'],necklace['chainLength'],necklace['pendantSize'],necklace['neckCircumference'])==(name,'50','40',36.5)
            shape=lines[2]['spec']['printPlan']['shape']
            assert shape['logo']['name']=='studio-mark.svg' and 'mask' not in shape['logo']
            assert (shape.get('back',{}).get('logo',{}).get('style'))==(None if ar else 'engraved')
            assert len(owner.request.get(base+'/api/admin?file='+reference+'&line=2').body())>1000
            rows=page.evaluate("lines=>ServiceQuotes.shopQuoteItems(lines).map(x=>[x.quantity,x.price])",lines)
            assert sum(q*round(price*100) for q,price in rows)==receipt['totalMinor']
            verify_quote(owner,customer,base,messages,language,headers,artifacts,reference,email,locale,brief,rows,displayed_total)
            assert not errors,errors
            print(f'{locale} | studios, saved print artwork, persistent receipt and one approved QAR {displayed_total:.2f} quote',flush=True)
        finally:
            context.close()
            customer.close()
            owner.close()
