"""Bilingual shopper regressions against a local release build and a private test database."""
import argparse
import hashlib
import json
import runpy
from pathlib import Path
from uuid import uuid4

from playwright.sync_api import expect, sync_playwright
from print_logo_checks import artwork
from service_quote_checks import verify_quote
from storefront_checks import money


def check_shopper_release(browser, base, headers, language, locale, artifacts=None, messages=None):
    ar = locale == 'ar'
    other = 'en' if ar else 'ar'
    context = browser.new_context(viewport={'width': 390 if ar else 1280, 'height': 860}, reduced_motion='reduce')
    owner = browser.new_context(extra_http_headers=headers)
    customer = browser.new_context(reduced_motion='reduce')
    p = context.new_page()
    p.set_default_timeout(14000)
    result = {'language': locale}

    def visit(route):
        p.goto(base + '/site/?lang=' + locale + '#/' + route, wait_until='domcontentloaded')

    def restored(field, value):
        expect(field).to_have_value(value)
        expect(p.locator('[data-shop-draft-status]')).to_have_attribute('data-state', 'saved')

    def reload():
        p.reload(wait_until='domcontentloaded')

    def send(form, expected):
        form.locator('[name=name]').fill('نور' if ar else 'Noor')
        email='shopper-' + uuid4().hex[:9] + '@example.invalid'
        form.locator('[name=email]').fill(email)
        with p.expect_response(lambda r: r.request.method == 'POST' and r.url.endswith('/api/enquiries')) as response:
            form.locator('[type=submit]').click()
        assert response.value.status == 201, response.value.text()
        key = response.value.json()['id']
        quote = owner.request.get(base+'/api/admin?id='+key).json()['serviceQuote']
        assert quote['brief']['scope']['setupPricing'] == 'per-design'
        assert sum(row['quantity']*round(row['price']*100) for row in quote['items']) == round(expected*100)
        if messages is not None:
            rates=[(item['quantity'],item['price']) for item in quote['items']]
            verify_quote(owner,customer,base,messages,language,headers,None,key,email,locale,quote['brief'],rates,expected)
        return key, quote

    try:
        visit('shop')
        card = p.locator('[data-shop-sku=acrylic-plaque]')
        assert money(card.locator('[data-shop-one-piece]').inner_text()) == 86
        card.locator('a').click()
        assert money(p.locator('.shop-detail [data-shop-one-piece]').inner_text()) == 86
        notes = ['مكتب الفعاليات', 'مكتب الاستقبال'] if ar else ['Event desk', 'Welcome desk']
        for index, note in enumerate(notes):
            if index:
                p.locator('.bag-title').first.click()
            form = p.locator('.shop-buy')
            form.locator('[name=note]').fill(note)
            form.locator('[type=submit]').click()
            form.locator('[role=status] a').click()
            expect(p.locator('.bag-line')).to_have_count(index+1)
            if index == 0:
                p.locator('[data-qty]').fill('٢' if ar else '2')
                assert money(p.locator('[data-bag-total]').inner_text()) == 112
                p.locator('[data-qty]').fill('١' if ar else '1')
                expect(p.locator('[data-line-total]')).to_have_text(p.locator('[data-bag-total]').inner_text())
        assert money(p.locator('[data-bag-total]').inner_text()) == 112
        assert [money(x) for x in p.locator('[data-line-total]').all_text_contents()] == [86, 26]
        expect(p.locator('.bag-line').nth(1)).to_contain_text('محسوب في البند' if ar else 'setup included in item')
        if artifacts:
            p.locator('form.bag-layout').screenshot(path=artifacts/f'plaque-shared-setup-{locale}.png', animations='disabled')
        form = p.locator('.bag-checkout')
        form.locator('[name=name]').fill('Retry')
        form.locator('[name=email]').fill('retry@example.invalid')
        p.route('**/api/enquiries', lambda route: route.fulfill(status=503, body='Fixture unavailable'), times=1)
        form.locator('[type=submit]').click()
        expect(form.locator('.shop-status')).to_contain_text('تعذّر إرسال الطلب' if ar else 'could not submit')
        reload()
        expect(p.locator('.bag-line')).to_have_count(2)
        key, quote = send(p.locator('.bag-checkout'),112)
        expect(p.locator('[data-bag-reference]')).to_have_text(key)
        assert [r['price'] for r in quote['items']] == [60,26,0,26]
        assert [line['note'] for line in quote['brief']['scope']['lines']] == notes
        result['plaques'] = {'one':86, 'two_by_quantity':112, 'two_delivery_notes':112, 'quote':112}

        message = 'تخرّج سنا' if ar else 'Sana Graduation'
        logo = artwork('png')
        for sku, field, value in [('gift-keyring', '#message', message),('name-necklace', '#necklace-name', 'سنا' if ar else 'Sana'),
                                   ('two-sided-tag', '#pm-lettering', 'أمام' if ar else 'Front'),('desk-object', '[name=inscription]', 'دكان' if ar else 'Dukaan')]:
            visit('shop/'+sku)
            p.locator('[data-customise]').click()
            control = p.locator(field)
            control.fill(value)
            if sku == 'gift-keyring':
                p.locator('#art').set_input_files(logo)
                expect(p.locator('#art-status')).to_have_text(logo['name'])
                p.locator('#gift-editor [name=quantity]').fill('2')
            elif sku == 'two-sided-tag':
                p.locator('[data-pm-side=back]').click()
                control.fill('الخلف' if ar else 'Reverse')
                p.locator('#pm-logo-file').set_input_files(Path(__file__).parent/'fixtures'/'north-star.svg')
                p.locator('#pm-logo-style').select_option('engraved')
            expect(p.locator('[data-shop-draft-status]')).to_have_attribute('data-state','saved')
            reload()
            if sku == 'two-sided-tag':
                restored(control,'الخلف' if ar else 'Reverse')
                expect(p.locator('#pm-logo-style')).to_have_value('engraved')
                p.locator('[data-pm-side=front]').click()
            language(p,other)
            restored(control,value)
            if sku == 'gift-keyring':
                expect(p.locator('#art-status')).to_have_text(logo['name'])
                expect(p.locator('#gift-editor [name=quantity]')).to_have_value('2')
        visit('shop/build-a-box/design/gift-keyring')
        expect(p.locator('#message')).to_have_value('')
        box_only = 'للصندوق' if ar else 'Box copy draft'
        p.locator('#message').fill(box_only)
        restored(p.locator('#message'),box_only)
        visit('shop/gift-keyring/customise')
        restored(p.locator('#message'),message)
        expect(p.locator('#art-status')).to_have_text(logo['name'])
        p.locator('#gift-editor [type=submit]').click()
        expect(p.locator('.bag-line')).to_have_count(1)
        expect(p.locator('[data-qty]')).to_have_value('2')
        p.locator('[data-note]').fill(notes[0])
        p.locator('[data-send-to-box=copy]').click()
        expect(p.locator('[data-box-line]')).to_have_count(1)
        expect(p.locator('[data-box-line]')).to_contain_text(message)
        expect(p.locator('[data-box-line]')).to_contain_text(notes[0])
        visit('shop/bag')
        expect(p.locator('.bag-line')).to_have_count(1)
        p.locator('[data-send-to-box=move]').click()
        expect(p.locator('[data-box-line]')).to_have_count(2)
        expect(p.locator('[data-box-line]').nth(1)).to_contain_text(message)
        p.locator('[data-box-line] a').first.click()
        expect(p.locator('#art-status')).to_have_text(logo['name'])
        expect(p.locator('#message')).to_have_value(message)
        visit('shop/bag')
        expect(p.locator('.bag-line')).to_have_count(0)
        visit('shop/build-a-box')
        expect(p.locator('[data-box-line]')).to_have_count(2)
        if p.locator('[data-box-upgrade]').is_visible():
            p.locator('[data-box-upgrade]').click()
        expect(p.locator('[data-box-quote] [type=submit]')).to_be_enabled()
        amount = money(p.locator('[data-box-total]').inner_text())
        key, quote = send(p.locator('[data-box-quote]'),amount)
        expect(p.locator('[data-box-reference]')).to_have_text(key)
        lines=quote['brief']['scope']['lines']
        assert [l['quantity'] for l in lines] == [2,2]
        assert [l['note'] for l in lines] == [notes[0],notes[0]]
        assert all(l['spec']['message']==message and l['artworkDigest']==hashlib.sha256(logo['buffer']).hexdigest() for l in lines)
        assert [r['price'] for r in quote['items'][:3]] == [30,30,35]
        for index in range(2):
            assert owner.request.get(base+'/api/admin?file='+key+'&line='+str(index)).body() == logo['buffer']
        result['gift_box']={'pieces':4,'setup':35,'with_packaging':amount,'matching_originals':2}
        if messages is not None:
            result['approved_quotes_qar']=[112,amount]
        result['drafts']=['keyring and original PNG','necklace','both tag faces and editable logo','decor','independent box draft']
        if artifacts:
            (artifacts/f'shopper-{locale}.json').write_text(json.dumps(result,indent=2,ensure_ascii=False),encoding='utf-8')
        return result
    finally:
        context.close()
        owner.close()
        customer.close()


if __name__ == '__main__':
    parser=argparse.ArgumentParser()
    parser.add_argument('--artifacts',type=Path)
    args=parser.parse_args()
    if args.artifacts:
        args.artifacts.mkdir(parents=True,exist_ok=True)
    flow=runpy.run_path(str(Path(__file__).with_name('tide-quote-flow.py')))
    with flow['mailbox'](0) as (port,messages),flow['local_worker'](port) as base,sync_playwright() as pw:
        browser=pw.chromium.launch(channel='chrome',headless=True)
        try:
            for locale in ('en','ar'):
                print(check_shopper_release(browser,base,flow['HEADERS'],flow['language'],locale,args.artifacts,messages),flush=True)
        finally:
            browser.close()
