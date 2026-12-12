"""Verify published galleries, featured collections and a revision-aware CSV round trip locally."""
import csv
import io
import json
from urllib.parse import urljoin, urlsplit
from uuid import uuid4

from playwright.sync_api import expect

from catalogue_admin_checks import (
    ADMIN, PUBLIC, admin_post, check_previous, csv_file, fill_form, product_fields, products, save, shop_quote,
)
from uv_shop_checks import art


EXPORT_COLUMNS = ('sku', 'template', 'name_en', 'name_ar', 'description_en', 'description_ar',
                  'unit_qar', 'setup_qar', 'active', 'featured', 'sale_price_qar', 'clearance', 'category_id', 'subcategory_id', 'revision')


def select_product(page, sku):
    page.locator('[data-catalogue-search]').fill(sku)
    page.locator('[data-catalogue-row="' + sku + '"]').click()
    return page.locator('[data-catalogue-form]')


def save_editor(form, page):
    with page.expect_response(admin_post) as result:
        form.locator('[data-catalogue-save]').click()
    assert result.value.ok, (result.value.status, result.value.text())
    return result.value.json()['product']


def check_shopper_gallery(browser, base, language, locale, product, hidden_sku):
    arabic = locale == 'ar'
    with browser.new_context(viewport={'width':390 if arabic else 1320, 'height':844},
                             has_touch=arabic, locale='ar-QA' if arabic else 'en-GB',
                             reduced_motion='reduce') as customer:
        page = customer.new_page()
        page.goto(base + '/site/#/shop')
        language(page, locale)
        cards = page.locator('.shop-card[data-shop-sku]')
        featured_card = page.locator('.shop-card[data-shop-sku="' + product['sku'] + '"]')
        expect(featured_card).to_have_attribute('data-shop-featured', 'true')
        expect(page.locator('#shop-sort')).to_have_value('featured')
        flags = cards.evaluate_all("cards => cards.map(card => card.dataset.shopFeatured === 'true')")
        assert True in flags and False in flags and flags == sorted(flags, reverse=True)
        only = page.locator('#shop-featured-only')
        filters = page.locator('.shop-filter-toggle')
        if filters.is_visible() and filters.get_attribute('aria-expanded')=='false':filters.click()
        only.check()
        expect(featured_card).to_be_visible()
        assert cards.evaluate_all("cards => cards.every(card => card.dataset.shopFeatured === 'true')")
        assert hidden_sku not in cards.evaluate_all("cards => cards.map(card => card.dataset.shopSku)")
        search = page.locator('#shop-search')
        cap = page.locator('#shop-max-price')
        search.fill(product['name'][int(arabic)])
        cap.fill('٠' if arabic else '0')
        expect(cards).to_have_count(0)
        cap.fill(str(round(product['unit']+product['setup']-.01,2)))
        expect(featured_card).to_have_count(0)
        cap.fill(str(round(product['unit']+product['setup'],2)))
        expect(featured_card).to_be_visible()
        expect(only).to_be_checked()
        cap.fill('٠' if arabic else '0')
        page.locator('[data-shop-results-reset]').click()
        expect(only).not_to_be_checked()
        expect(search).to_have_value('')
        expect(cap).to_have_value('')
        expect(page.locator('.shop-card[data-shop-sku]:not([data-shop-featured="true"])').first).to_be_visible()
        featured_card.locator('a').click()
        expect(page.locator('.shop-detail h1')).to_have_text(product['name'][int(arabic)])
        thumbs = page.locator('[data-shop-gallery-thumb]')
        expect(thumbs).to_have_count(3)
        selected = page.locator('.shop-detail-image')
        expect(selected).to_have_attribute('src', product['gallery'][0])
        thumbs.nth(1).click()
        expect(thumbs.nth(1)).to_have_attribute('aria-pressed', 'true')
        expect(selected).to_have_attribute('src', product['gallery'][1])
        opener = page.locator('[data-shop-gallery-open]')
        opener.click()
        dialog = page.locator('dialog[data-shop-gallery-dialog]')
        large = dialog.locator('[data-shop-gallery-full]')
        expect(dialog).to_be_visible()
        expect(large).to_have_attribute('src', product['gallery'][1])
        dialog.locator('[data-shop-gallery-next]').click()
        expect(large).to_have_attribute('src', product['gallery'][2])
        page.keyboard.press('ArrowLeft' if arabic else 'ArrowRight')
        expect(large).to_have_attribute('src', product['gallery'][0])
        dialog.locator('[data-shop-gallery-prev]').click()
        expect(large).to_have_attribute('src', product['gallery'][2])
        large.evaluate('img => img.decode()')
        if arabic:
            dialog.locator('[data-shop-gallery-close]').tap()
        else:
            page.keyboard.press('Escape')
        expect(dialog).to_be_hidden()
        expect(opener).to_be_focused()
        expect(selected).to_have_attribute('src', product['gallery'][2])
        assert page.evaluate('document.documentElement.scrollWidth <= innerWidth + 1')


def import_rows(request, base, rows, preview=False):
    out = io.StringIO(newline='')
    writer = csv.DictWriter(out, fieldnames=EXPORT_COLUMNS)
    writer.writeheader()
    writer.writerows(rows)
    return request.post(base + ADMIN, multipart={
        'csv': {'name':'shop-edits.csv', 'mimeType':'text/csv', 'buffer':out.getvalue().encode('utf-8-sig')},
        'payload': json.dumps({'action':'import', 'preview':preview})
    })


def export_and_reimport(page, request, base, featured, hidden):
    # A file from the previous catalogue format leaves the featured flag and every photo intact.
    legacy = request.post(base + ADMIN, multipart={
        'payload':json.dumps({'action':'import', 'preview':False}), 'csv':csv_file(featured)
    })
    assert legacy.ok, legacy.text()
    reread = products(request, base)[featured['sku']]
    assert reread['featured'] and reread['gallery'] == featured['gallery']
    assert reread['quoteRevision'] == featured['quoteRevision']
    featured = reread
    # The administrative export follows the current filter and includes its bilingual text verbatim.
    page.locator('[data-catalogue-search]').fill(featured['sku'])
    with page.expect_download() as event:
        page.locator('[data-catalogue-export]').click()
    download = event.value
    assert download.suggested_filename.endswith('.csv')
    with download.path().open(encoding='utf-8-sig', newline='') as file:
        reader = csv.DictReader(file)
        assert tuple(reader.fieldnames) == EXPORT_COLUMNS
        row, = list(reader)
    assert row['sku'] == "'" + featured['sku'] and int(row['revision']) == featured['revision']
    assert [row['name_en'], row['name_ar']] == featured['name']
    assert row['description_en'] == "'" + featured['description'][0] and row['description_ar'] == featured['description'][1]
    assert row['featured'].lower() in ('true', '1')

    row.update(name_ar='قاعدة الفناء الجديدة', unit_qar='31.25', featured='false')
    preview = import_rows(request, base, [row], preview=True)
    assert preview.ok and preview.json()['updated'] == 1, preview.text()
    assert products(request, base)[featured['sku']] == featured
    applied = import_rows(request, base, [row])
    assert applied.ok and applied.json()['updated'] == 1, applied.text()
    after = products(request, base)
    item = after[featured['sku']]
    assert item['gallery'] == featured['gallery'] and item['image'] == featured['image']
    assert item['featured'] is False and item['unit'] == 31.25 and item['name'][1] == row['name_ar']
    assert item['description'] == featured['description']
    assert item['revision'] > featured['revision'] and item['quoteRevision'] > featured['quoteRevision']

    unseen = {**row, 'sku':hidden['sku'], 'revision':str(hidden['revision']), 'active':'true'}
    stale = import_rows(request, base, [unseen, row])
    assert stale.status == 409, stale.text()
    assert products(request, base) == after
    return item


def check_catalogue_merchandising(browser, base, messages, language, headers, artifacts=None):
    assert urlsplit(base).hostname in ('localhost', '127.0.0.1', '::1')
    key = uuid4().hex[:8]
    sample = {'sku':'00' + str(int(key, 16)), 'template':'maple-coaster', 'active':True,
              'name':['Courtyard coaster', 'قاعدة الفناء'],
              'description':['@Dukaan, a maple coaster with a "courtyard" motif.', 'قاعدة من القيقب، بطباعة «الفناء».'],
              'unit':29.25, 'setup':44.5}
    private = dict(sample, sku='private-' + key, active=False)
    images = [art('cover.png', '#af2948'), art('edge.png', '#1e68ca'), art('detail.png', '#ba8632')]
    private_photo = art('private.png', '#64458e')
    with browser.new_context(extra_http_headers=headers, reduced_motion='reduce') as owner, browser.new_context() as public:
        admin = owner.new_page()
        admin.goto(base + '/site/#/admin/catalogue')
        language(admin, 'en')
        fill_form(admin, sample, new=True, photo=images[0])
        original = products(public.request, base, PUBLIC)[sample['sku']]
        assert original['gallery'] == [original['image']] and original['featured'] is False
        original_purchase = shop_quote(browser, owner, base, messages, language, headers, artifacts, 'en', original)

        private_result = owner.request.post(base + ADMIN, multipart={
            'photo': private_photo,
            'payload': json.dumps({'action':'save', 'expectedRevision':None, 'product':dict(private, featured=True)})
        })
        assert private_result.ok, private_result.text()
        hidden = private_result.json()['product']
        assert hidden['sku'] not in products(public.request, base, PUBLIC)
        private_url = urljoin(base, hidden['image'])
        assert public.request.get(private_url).status == 404
        assert owner.request.get(private_url).body() == private_photo['buffer']
        denied = public.request.post(base + ADMIN, data={'action':'export', 'skus':[hidden['sku']]})
        assert denied.status in (401, 403)

        form = select_product(admin, sample['sku'])
        form.locator('[name=featured]').check()
        form.locator('[name=galleryPhotos]').set_input_files(images[1:])
        expect(form.locator('[data-catalogue-gallery-item]')).to_have_count(3)
        featured = save_editor(form, admin)
        assert products(public.request, base, PUBLIC)[sample['sku']] == featured
        assert featured['featured'] and featured['image'] == original['image'] == featured['gallery'][0]
        assert len(set(featured['gallery'])) == 3
        assert featured['revision'] > original['revision'] and featured['quoteRevision'] == original['quoteRevision']
        for url, photo in zip(featured['gallery'], images):
            assert public.request.get(urljoin(base, url)).body() == photo['buffer']

        # A bag built before the extra photos and featured status can still request its first quote.
        _, payload, _, original_brief, _ = original_purchase
        still_valid = public.request.post(base + '/api/enquiries', multipart={**payload, 'requestKey':str(uuid4())})
        assert still_valid.status == 201, still_valid.text()
        again = owner.request.get(base + '/api/admin?id=' + still_valid.json()['id']).json()
        assert again['serviceQuote']['brief'] == original_brief
        for locale in ('en', 'ar'):
            check_shopper_gallery(browser, base, language, locale, featured, hidden['sku'])

        form = select_product(admin, sample['sku'])
        form.locator('[data-catalogue-gallery-earlier="2"]').click()
        form.locator('[data-catalogue-gallery-cover="1"]').click()
        form.locator('[data-catalogue-gallery-remove="2"]').click()
        changed = save_editor(form, admin)
        cover, _, detail = featured['gallery']
        assert changed['gallery'] == [detail, cover] and changed['image'] == detail
        assert changed['quoteRevision'] > featured['quoteRevision']
        wrong_image = owner.request.post(base + ADMIN, data={
            'action':'save', 'expectedRevision':changed['revision'], 'product':product_fields(changed),
            'gallery':[detail, hidden['image']]
        })
        assert wrong_image.status in (400, 403, 422), wrong_image.text()
        assert products(public.request, base, PUBLIC)[sample['sku']] == changed
        assert public.request.get(private_url).status == 404
        updated = export_and_reimport(admin, owner.request, base, changed, hidden)
        check_previous(public.request, owner.request, base, original_purchase, original)
        result = save(owner.request, base, dict(updated, active=False), updated['revision'])
        assert result.ok, result.text()
        assert {sample['sku'], hidden['sku']}.isdisjoint(products(public.request, base, PUBLIC))
        print('Merchandising | English and Arabic galleries, featured sort, private photos, CSV round trip '
              'and original QAR 103.00 customer approval verified.', flush=True)
