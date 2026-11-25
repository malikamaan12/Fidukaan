"""Exercise catalogue administration, public designs and historical quotes on the disposable Worker."""
import csv
import io
import json
from urllib.parse import urljoin, urlsplit
from uuid import uuid4

from PIL import Image
from playwright.sync_api import expect

from service_quote_checks import verify_quote
from storefront_checks import money
from uv_shop_checks import art


ADMIN = '/api/admin/catalogue'
PUBLIC = '/api/catalogue'
COLUMNS = ('sku', 'template', 'name_en', 'name_ar', 'description_en', 'description_ar',
           'unit_qar', 'setup_qar', 'active', 'revision')


def products(request, base, endpoint=ADMIN):
    response = request.get(base + endpoint)
    assert response.ok, (response.status, response.text())
    return {p['sku']: p for p in response.json()['products']}


def product_fields(product):
    return {key: product[key] for key in ('sku', 'template', 'name', 'description', 'unit', 'setup', 'active')}


def save(request, base, product, revision):
    return request.post(base + ADMIN, data={
        'action': 'save', 'product': product_fields(product), 'expectedRevision': revision
    })


def csv_file(*rows):
    out = io.StringIO(newline='')
    writer = csv.writer(out)
    writer.writerow(COLUMNS)
    for p in rows:
        writer.writerow([p['sku'], p['template'], *p['name'], *p['description'], p['unit'],
                         p['setup'], str(p['active']).lower(), p.get('revision', '')])
    return {'name': 'dukaan-sample.csv', 'mimeType': 'text/csv', 'buffer': out.getvalue().encode('utf-8-sig')}


def admin_post(response):
    return urlsplit(response.url).path == ADMIN and response.request.method == 'POST'


def fill_form(page, product, *, new=False, photo=None):
    form = page.locator('[data-catalogue-form]')
    if new:
        page.locator('[data-catalogue-new]').click()
        form.locator('[name=sku]').fill(product['sku'])
        form.locator('[name=collection]').select_option('uv')
        form.locator('[name=template]').select_option(product['template'])
    else:
        page.locator('[data-catalogue-search]').fill(product['sku'])
        page.locator('[data-catalogue-row="' + product['sku'] + '"]').click()
    for field in ('name', 'description'):
        for key, value in zip(('en', 'ar'), product[field]):
            form.locator(f'[name={field}_{key}]').fill(value)
    for field in ('unit', 'setup'):
        form.locator(f'[name={field}]').fill(str(product[field]))
    form.locator('[name=active]').set_checked(product['active'])
    if photo:
        form.locator('[name=image]').set_input_files(photo)
    with page.expect_response(admin_post) as sent:
        form.locator('[data-catalogue-save]').click()
    assert sent.value.ok, (sent.value.status, sent.value.text())
    page.locator('[data-catalogue-search]').fill(product['sku'])
    expect(page.locator('[data-catalogue-row="' + product['sku'] + '"]')).to_be_visible()


def check_import(page, request, base, current, draft):
    updated = dict(current, description=['Woven, "Sadu" pattern on maple.', 'نقشة «السدو»، على خشب القيقب.'])
    page.locator('[data-catalogue-import]').click()
    with page.expect_response(admin_post) as preview:
        page.locator('[data-catalogue-csv]').set_input_files(csv_file(updated, draft))
    assert preview.value.ok, preview.value.text()
    before = products(request, base)
    assert draft['sku'] not in before and before[current['sku']] == current
    with page.expect_response(admin_post) as applied:
        page.locator('[data-catalogue-import-confirm]').click()
    assert applied.value.ok, applied.value.text()
    counts = applied.value.json()
    assert (counts['created'], counts['updated'], counts['count']) == (1, 1, 2), counts
    after = products(request, base)
    item = after[current['sku']]
    assert item['description'] == updated['description'] and item['image'] == current['image']
    assert item['revision'] > current['revision'] and after[draft['sku']]['active'] is False
    assert draft['sku'] not in products(request, base, PUBLIC)

    # One stale row must roll back the other valid row in the same import.
    stale_batch = csv_file(dict(after[draft['sku']], active=True), dict(current, unit=99))
    failed = request.post(base + ADMIN, multipart={'csv': stale_batch, 'payload': json.dumps({'action': 'import', 'preview': False})})
    assert failed.status == 409, (failed.status, failed.text())
    assert products(request, base) == after
    return item


def shop_quote(browser, owner, base, messages, language, headers, artifacts, locale, product):
    ar = locale == 'ar'
    title = product['name'][int(ar)]
    inscription = 'هدية من الدوحة' if ar else 'Made in Doha'
    with browser.new_context(locale='ar-QA' if ar else 'en-GB',
                             viewport={'width': 390 if ar else 1280, 'height': 860},
                             reduced_motion='reduce') as customer:
        page = customer.new_page()
        page.goto(base + '/site/#/shop')
        language(page, locale)
        card = page.locator('.shop-card a[href="#/shop/' + product['sku'] + '"]')
        page.locator('#shop-search').fill(title)
        expect(card.locator('h3')).to_have_text(title)
        card.click()
        expect(page.locator('.shop-detail h1')).to_have_text(title)
        expect(page.locator('.shop-detail')).to_contain_text(product['description'][int(ar)])
        image = page.locator('.shop-detail-image')
        expect(image).to_have_attribute('src', product['image'])
        image.evaluate('img => img.decode()')
        page.locator('[data-customise]').click()
        page.locator('[data-uv-key=text]').fill(inscription)
        page.locator('[data-uv-key=finish]').select_option('matte')
        page.locator('#uv-qty').fill('٢' if ar else '2')
        total = round(product['setup'] + 2 * product['unit'], 2)
        assert money(page.locator('#uv-price').inner_text()) == total
        page.locator('#uv-add').click()
        expect(page.locator('.bag-title')).to_have_text(title)
        assert money(page.locator('[data-bag-total]').inner_text()) == total
        email = 'dukaan-catalogue-' + locale + '-' + uuid4().hex[:8] + '@example.invalid'
        checkout = page.locator('.bag-checkout')
        checkout.locator('[name=name]').fill('تجربة دكان' if ar else 'Dukaan sample')
        checkout.locator('[name=email]').fill(email)
        # The exact submitted fields allow a transport retry, plus a new request with an old revision.
        page.evaluate("""() => {
            const send = window.fetch;
            window.fetch = (url, opts) => {
                if (url === '/api/enquiries' && opts?.body instanceof FormData)
                    window.catalogueTestPayload = Object.fromEntries(opts.body);
                return send(url, opts);
            };
        }""")
        with page.expect_response(lambda r: r.url == base + '/api/enquiries' and r.request.method == 'POST') as sent:
            checkout.locator('[type=submit]').click()
        assert sent.value.status == 201, sent.value.text()
        enquiry = sent.value.json()['id']
        payload = page.evaluate('window.catalogueTestPayload')
        record = owner.request.get(base + '/api/admin?id=' + enquiry).json()
        brief = record['serviceQuote']['brief']
        line, = brief['scope']['lines']
        assert line['sku'] == line['uvPlan']['sku'] == product['template']
        assert line['quantity'] == 2 and line['uvPlan']['text'] == inscription
        for key in ('sku', 'name', 'unit', 'setup', 'revision'):
            assert line['product'][key] == product[key], (key, line['product'])
        rates = [(1, product['setup']), (2, product['unit'])]
        team, review, _, link = verify_quote(owner, customer, base, messages, language, headers, artifacts,
                                            enquiry, email, locale, brief, rates, total)
        expect(review.locator('tbody')).to_contain_text(title)
        team.close()
        return enquiry, payload, link, brief, total


def check_previous(public, owner, base, purchase, product):
    enquiry, payload, link, brief, total = purchase
    replay = public.post(base + '/api/enquiries', multipart=payload)
    assert replay.status == 200 and replay.json() == {'id': enquiry}, (replay.status, replay.text())
    stale = public.post(base + '/api/enquiries', multipart={**payload, 'requestKey': str(uuid4())})
    assert stale.status == 409 and stale.json().get('reason') == 'catalogue_changed', (stale.status, stale.text())
    saved = owner.get(base + '/api/admin?id=' + enquiry).json()
    assert saved['serviceQuote']['brief'] == brief
    reviewed = public.post(base + '/api/quote-access', data={'action': 'view', 'token': urlsplit(link).fragment}).json()['quote']
    assert reviewed['serviceBrief'] == brief and reviewed['status'] == 'accepted'
    rows = reviewed['items']
    assert round(sum(r['quantity'] * r['price'] for r in rows), 2) == total
    assert brief['scope']['lines'][0]['product']['name'] == product['name']


def check_admin_catalogue(browser, base, messages, language, headers, artifacts=None):
    assert urlsplit(base).hostname in ('127.0.0.1', 'localhost', '::1'), 'Use the isolated local Worker.'
    key = uuid4().hex[:8]
    sample = {'sku': 'sadu-' + key, 'template': 'maple-coaster', 'name': ['Sadu coaster', 'قاعدة السدو'],
              'description': ['A personalised maple coaster.', 'قاعدة كوب من القيقب بطباعة شخصية.'],
              'unit': 24.75, 'setup': 46.2, 'active': True}
    draft = dict(sample, sku='draft-' + key, template='gift-keyring', active=False)
    foreign_headers = {'oai-authenticated-user-id': 'local-catalogue-shopper',
                       'oai-authenticated-user-email': 'shopper@example.invalid'}
    with browser.new_context(extra_http_headers=headers, reduced_motion='reduce') as owner, \
            browser.new_context() as anonymous, browser.new_context(extra_http_headers=foreign_headers) as outsider:
        for customer in (anonymous, outsider):
            denied = customer.request.get(base + ADMIN)
            assert denied.status in (401, 403), (denied.status, denied.text())
            denied = save(customer.request, base, sample, None)
            assert denied.status in (401, 403), (denied.status, denied.text())
        assert sample['sku'] not in products(anonymous.request, base, PUBLIC)

        admin = owner.new_page()
        admin.goto(base + '/site/#/admin/catalogue')
        language(admin, 'en')
        expect(admin.locator('#admin-catalogue')).to_be_visible()
        expect(admin.locator('[data-catalogue-new]')).to_have_text('Add product')
        photo = art('sadu-coaster.png', '#ba315f')
        fill_form(admin, sample, new=True, photo=photo)
        uploaded = products(anonymous.request, base, PUBLIC)[sample['sku']]
        assert product_fields(uploaded) == sample and uploaded['group'] == 'uv'
        public_photo = anonymous.request.get(urljoin(base + '/site/', uploaded['image']))
        assert public_photo.ok and public_photo.headers['content-type'].startswith('image/')
        with Image.open(io.BytesIO(public_photo.body())) as im:
            assert im.width > im.height and im.convert('RGB').getpixel((im.width // 5, im.height // 2))[0] > 120
        assert save(owner.request, base, dict(sample, sku=sample['sku'].upper()), None).status == 409
        invalid_photo = owner.request.post(base + ADMIN, multipart={
            'payload': json.dumps({'action': 'save', 'product': sample, 'expectedRevision': uploaded['revision']}),
            'photo': {'name': 'broken.png', 'mimeType': 'image/png', 'buffer': b'not a product image'}
        })
        assert invalid_photo.status in (400, 415, 422) and products(owner.request, base)[sample['sku']] == uploaded

        first = check_import(admin, owner.request, base, uploaded, draft)
        english = shop_quote(browser, owner, base, messages, language, headers, artifacts, 'en', first)
        # Server-owned price and product copy cannot be overwritten with values in the bag.
        _, payload, _, _, _ = english
        design = json.loads(payload['design'])
        ref = design['quoteScope']['lines'][0]['product']
        ref.update(unit=1, setup=0, name=['Forged price', 'سعر مزور'], image='/site/shop-media/phone-case.webp')
        altered = anonymous.request.post(base + '/api/enquiries', multipart={
            **payload, 'requestKey': str(uuid4()), 'design': json.dumps(design, ensure_ascii=False)
        })
        assert altered.status == 201, altered.text()
        copied = owner.request.get(base + '/api/admin?id=' + altered.json()['id']).json()['serviceQuote']['brief']
        assert copied == english[3]

        admin.reload()
        admin.set_viewport_size({'width': 390, 'height': 844})
        language(admin, 'ar')
        expect(admin.locator('[data-catalogue-new]')).to_have_text('أضف منتجاً')
        second = dict(first, name=['Indigo Sadu coaster', 'قاعدة السدو النيلي'], unit=37.25, setup=51.5)
        fill_form(admin, second, photo=art('indigo-sadu.png', '#154fbb'))
        assert admin.evaluate('document.documentElement.scrollWidth <= innerWidth + 1')
        revised = products(anonymous.request, base, PUBLIC)[sample['sku']]
        assert product_fields(revised) == product_fields(second)
        assert revised['revision'] > first['revision'] and revised['image'] != uploaded['image']
        assert save(owner.request, base, first, first['revision']).status == 409
        check_previous(anonymous.request, owner.request, base, english, first)
        arabic = shop_quote(browser, owner, base, messages, language, headers, artifacts, 'ar', revised)
        fill_form(admin, dict(revised, active=False))
        assert sample['sku'] not in products(anonymous.request, base, PUBLIC)
        assert products(owner.request, base)[sample['sku']]['active'] is False
        check_previous(anonymous.request, owner.request, base, arabic, revised)
        check_previous(anonymous.request, owner.request, base, english, first)
        print('Catalogue | authorised product/photo edits, atomic CSV import, shop designs, '
              'bilingual QAR approvals and historical prices verified.', flush=True)
