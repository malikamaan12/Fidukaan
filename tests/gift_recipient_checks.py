"""Approve one quote containing individually wrapped gift boxes and addressed gift cards."""
import re
from uuid import uuid4

from playwright.sync_api import expect

from gift_split_checks import choose_box, saved_split
from service_quote_checks import verify_quote
from storefront_checks import money


XL_RATES = {'kraft': 40, 'cobalt': 72, 'wood': 118}
PRODUCTS_AND_SETUP = 454
RECIPIENTS = ('Mariam Al Nuaimi', 'يوسف العلي')
CARDS = ('For your new studio, Mariam.\nمبروك الافتتاح <3', 'إلى يوسف، بكل الحب.\nFrom Amal & Noor')


def open_editor(panel):
    editor = panel.locator('[data-parcel-personalise]')
    if not editor.evaluate('details => details.open'):
        editor.locator(':scope > summary').click()
    expect(panel.locator('[data-parcel-packaging]')).to_be_visible()


def set_text(field, value):
    field.fill(value)
    field.press('Tab')


def expect_total(page, amount):
    rendered = page.evaluate('n => shopMoney(n)', amount)
    expect(page.locator('[data-box-total]')).to_have_text(rendered)


def check_proofs(panel, materials, editable):
    for index, material in enumerate(materials):
        surface = choose_box(panel, index)
        expect(surface).to_have_attribute('data-renderer', re.compile('^(webgl|canvas)$'))
        expect(surface).to_have_attribute('data-packaging', material)
        expect(surface).to_have_attribute('data-box-size', 'xl')
        expect(surface).to_have_attribute('data-fit-packed', str(3 - index))
        expect(surface).to_have_attribute('data-fit-outside', '0')
        expect(surface).to_have_attribute('data-has-recipient', 'true')
        expect(surface).to_have_attribute('data-card-has-recipient', 'true')
        assert money(panel.locator('[data-parcel-price]').inner_text()) == XL_RATES[material]
        if editable:
            open_editor(panel)
            expect(panel.locator('[data-parcel-recipient]')).to_have_value(RECIPIENTS[index])
            expect(panel.locator('[data-parcel-message]')).to_have_value(CARDS[index])
        else:
            expect(panel.locator('[data-parcel-to]')).to_contain_text(RECIPIENTS[index])
            expect(panel.locator('[data-parcel-recipient]')).to_be_hidden()
        reader = panel.locator('[data-packing-read]')
        reader.locator('summary').click()
        expect(reader.locator('[data-packing-message]')).to_be_visible()
        assert reader.locator('[data-packing-message]').text_content() == CARDS[index]
        expect(reader).to_contain_text(RECIPIENTS[index])
        expect(reader).not_to_contain_text(RECIPIENTS[1 - index])
        reader.locator('summary').click()
        panel.locator('[data-camera=reset]').click()
        panel.locator('[data-camera=right]').click()
        expect(surface).to_have_attribute('data-yaw', '42')


def check_manifest(split, materials):
    assert split['version'] == 2
    assert [g['repeat'] for g in split['groups']] == [1, 1]
    product_keys = [{'0.0', '1.0'}, {'0.1'}]
    for index, group in enumerate(split['groups']):
        assert group['size'] == 'xl' and group['packaging'] == materials[index]
        assert group['recipient'] == RECIPIENTS[index] and group['message'] == CARDS[index]
        assert {part['key']: part['count'] for part in group['parts']} == {
            key: 1 for key in product_keys[index] | {'card'}
        }


def check_order(browser, base, messages, language, headers, artifacts, locale):
    ar = locale == 'ar'
    base_pack = 'cobalt' if ar else 'kraft'
    materials = ('wood', 'kraft') if ar else ('cobalt', 'wood')
    total = 612 if ar else 644
    viewport = {'width': 390 if ar else 1360, 'height': 880}
    shopper = browser.new_context(viewport=viewport, has_touch=ar, reduced_motion='reduce')
    team = browser.new_context(extra_http_headers=headers, reduced_motion='reduce')
    customer = browser.new_context(viewport=viewport, reduced_motion='reduce')
    for context in (shopper, team, customer):
        context.set_default_timeout(15000)
    email = f'recipients-{locale}-{uuid4().hex[:8]}@example.invalid'
    try:
        page = shopper.new_page()
        page.goto(base + '/site/#/shop/build-a-box')
        language(page, locale)
        page.locator(f'[data-pack-option={base_pack}]').click()
        page.locator('[data-size-option=xl]').click()
        inherited = 'A gift for you · هدية لك'
        first_recipient = 'Noor · نور'
        set_text(page.locator('#box-recipient'), first_recipient)
        page.locator('#box-message').fill(inherited)
        page.locator('[data-box-add=event-display]').click()
        page.locator('[data-box-line] [data-box-step="1"]').click()
        expect(page.locator('[data-box-line] [data-box-qty]')).to_have_text('٢' if ar else '2')
        page.locator('[data-box-add=travel-tumbler]').click()
        panel = page.locator('[data-packing-panel]')
        panel.locator('[data-fit-split]').click()
        expect_total(page, PRODUCTS_AND_SETUP + 2 * XL_RATES[base_pack])

        for index, material in enumerate(materials):
            surface = choose_box(panel, index)
            open_editor(panel)
            expect(panel.locator('[data-parcel-packaging]')).to_have_value(base_pack)
            expect(panel.locator('[data-parcel-recipient]')).to_have_value(first_recipient if index == 0 else '')
            expect(panel.locator('[data-parcel-message]')).to_have_value(inherited if index == 0 else '')
            panel.locator('[data-parcel-packaging]').select_option(material)
            expect(surface).to_have_attribute('data-packaging', material)
            expect_total(page, total if index else PRODUCTS_AND_SETUP + XL_RATES[material] + XL_RATES[base_pack])
            set_text(panel.locator('[data-parcel-recipient]'), RECIPIENTS[index])
            set_text(panel.locator('[data-parcel-message]'), CARDS[index])
            expect(surface).to_have_attribute('data-fit-packed', str(3 - index))

        # Removing one physical card keeps the recipient, the other card and both box fees.
        set_text(panel.locator('[data-parcel-message]'), '')
        expect(surface).to_have_attribute('data-fit-packed', '1')
        expect(surface).to_have_attribute('data-has-recipient', 'true')
        expect(surface).to_have_attribute('data-card-has-recipient', 'false')
        expect(panel.locator('[data-packing-read]')).to_be_hidden()
        expect(panel.locator('[data-parcel-recipient]')).to_have_value(RECIPIENTS[1])
        expect_total(page, total)
        choose_box(panel, 0)
        expect(panel.locator('[data-parcel-message]')).to_have_value(CARDS[0])
        choose_box(panel, 1)
        open_editor(panel)
        set_text(panel.locator('[data-parcel-message]'), CARDS[1])
        expect(surface).to_have_attribute('data-fit-packed', '2')
        check_manifest(saved_split(page), materials)

        language(page, 'en' if ar else 'ar')
        check_proofs(panel, materials, True)
        language(page, locale)
        page.reload()
        check_proofs(panel, materials, True)
        expect_total(page, total)
        assert page.evaluate('document.documentElement.scrollWidth <= innerWidth + 1')
        list_review = page.locator('[data-box-recipients]')
        list_review.locator(':scope > summary').click()
        rows = list_review.locator('li')
        expect(rows).to_have_count(2)
        for index, name in enumerate(RECIPIENTS):
            expect(rows.nth(index).locator('button')).to_contain_text(name)
            assert rows.nth(index).locator('p').text_content() == CARDS[index]
        rows.first.locator('button').click()
        expect(panel.locator('[data-packing-surface]')).to_have_attribute('data-box-index', '0')
        if artifacts:
            panel.screenshot(path=artifacts / f'gift-recipients-{locale}.jpg')
        form = page.locator('[data-box-quote]')
        form.locator('[name=name]').fill('أمل' if ar else 'Amal')
        form.locator('[name=email]').fill(email)
        with page.expect_response(lambda r: r.url == base + '/api/enquiries' and r.request.method == 'POST') as sent:
            form.locator('[type=submit]').click()
        assert sent.value.status == 201, sent.value.text()
        enquiry = sent.value.json()['id']
        expect(page.locator('[data-box-reference]')).to_have_text(enquiry)
        brief = team.request.get(base + '/api/admin?id=' + enquiry).json()['serviceQuote']['brief']
        box = brief['scope']['giftBox']
        assert box['message'] == ''
        check_manifest(box['split'], materials)

        def proof(review, selector, role):
            details = review.locator(selector)
            details.locator(':scope > summary').click()
            preview = details.locator('[data-packing-panel]')
            check_proofs(preview, materials, False)
            if artifacts and role == 'customer':
                preview.screenshot(path=artifacts / f'gift-recipients-quote-{locale}.jpg')
            details.locator(':scope > summary').click()

        rates = [(2, 75), (1, 54), (1, 250)] + [(1, XL_RATES[material]) for material in materials]
        verify_quote(team, customer, base, messages, language, headers, artifacts, enquiry, email, locale,
                     brief, rates, total, check_design=proof)
        assert messages.deliveries[(email, 'quote')] == 1
        quotes = team.request.get(base + '/api/admin?id=' + enquiry).json()['quotes']
        assert len(quotes) == 1 and quotes[0]['status'] == 'accepted'
        print(f'{locale} | two recipients, two cards and one approved QAR {total} quote.', flush=True)
    finally:
        for context in (shopper, team, customer):
            context.close()


def check_repeated_box(browser, base, language):
    context = browser.new_context(viewport={'width': 390, 'height': 850}, reduced_motion='reduce')
    try:
        page = context.new_page()
        page.goto(base + '/site/#/shop/build-a-box')
        language(page, 'ar')
        expect(page.locator('[data-box-workspace]')).to_have_attribute('aria-busy', 'false')
        page.evaluate("async () => saveShopLine({sku:'travel-tumbler',quantity:60,note:''}, null, null, 'box')")
        page.reload()
        panel = page.locator('[data-packing-panel]')
        panel.locator('[data-fit-split]').click()
        expect(panel.locator('[data-gift-parcels]')).to_have_attribute('data-parcel-total', '4')
        expect_total(page, 3468)  # 60 tumblers, one setup, three kraft XLs and one kraft Large.
        assert any(g['repeat'] == 2 for g in saved_split(page)['groups'])
        panel.locator('[data-parcel-next]').click()
        open_editor(panel)
        set_text(panel.locator('[data-parcel-recipient]'), 'ليلى')
        panel.locator('[data-parcel-packaging]').select_option('cobalt')
        expect_total(page, 3500)
        panel.locator('[data-parcel-next]').click()
        expect(panel.locator('[data-parcel-recipient]')).to_have_value('')
        expect(panel.locator('[data-parcel-packaging]')).to_have_value('kraft')
        panel.locator('[data-parcel-prev]').click()
        expect(panel.locator('[data-parcel-recipient]')).to_have_value('ليلى')
        split = saved_split(page)
        boxes = [g for g in split['groups'] for _ in range(g['repeat'])]
        assert [g['recipient'] for g in boxes] == ['', 'ليلى', '', '']
        assert [g['packaging'] for g in boxes] == ['kraft', 'cobalt', 'kraft', 'kraft']
        assert all(g['message'] == '' and all(p['key'] != 'card' for p in g['parts']) for g in boxes)
    finally:
        context.close()


def check_two_small_gifts(browser, base, language, locale):
    ar = locale == 'ar'
    context = browser.new_context(viewport={'width': 320 if ar else 1280, 'height': 850}, reduced_motion='reduce')
    try:
        page = context.new_page()
        page.goto(base + '/site/#/shop/build-a-box')
        language(page, locale)
        page.locator('[data-pack-option=kraft]').click()
        page.locator('[data-size-option=small]').click()
        set_text(page.locator('#box-recipient'), RECIPIENTS[0])
        set_text(page.locator('#box-message'), CARDS[0])
        page.locator('[data-box-add=gift-keyring]').click()
        page.locator('[data-box-line] [data-box-step="1"]').click()
        expect_total(page, 107)  # Two QAR 30 key rings, QAR 35 design setup and QAR 12 kraft wrap.
        expect(page.locator('[data-fit-split]')).to_be_hidden()
        page.locator('[data-box-another]').click()
        panel = page.locator('[data-packing-panel]')
        expect(panel.locator('[data-gift-parcels]')).to_have_attribute('data-parcel-total', '2')
        expect_total(page, 119)
        choose_box(panel, 1)
        open_editor(panel)
        expect(panel.locator('[data-parcel-recipient]')).to_have_value('')
        expect(panel.locator('[data-parcel-message]')).to_have_value('')
        panel.locator('[data-parcel-packaging]').select_option('cobalt')
        set_text(panel.locator('[data-parcel-recipient]'), RECIPIENTS[1])
        set_text(panel.locator('[data-parcel-message]'), CARDS[1])
        expect_total(page, 135)
        for index, material in enumerate(('kraft', 'cobalt')):
            surface = choose_box(panel, index)
            expect(surface).to_have_attribute('data-box-size', 'small')
            expect(surface).to_have_attribute('data-packaging', material)
            expect(surface).to_have_attribute('data-fit-packed', '2')
            expect(surface).to_have_attribute('data-fit-outside', '0')
            expect(panel.locator('[data-parcel-to]')).to_have_text(RECIPIENTS[index])
            expect(panel.locator('[data-parcel-message]')).to_have_value(CARDS[index])
            assert money(panel.locator('[data-parcel-price]').inner_text()) == (28 if index else 12)
        original = saved_split(page)
        page.locator('[data-box-single]').click()
        cancel = page.locator('[data-box-cancel-single]')
        expect(cancel).to_be_visible()
        cancel.click()
        expect(cancel).to_be_hidden()
        expect(panel.locator('[data-gift-parcels]')).to_have_attribute('data-parcel-total', '2')
        assert saved_split(page) == original
        expect_total(page, 135)
        expect(page.locator('[data-box-quote] [type=submit]')).to_be_enabled()
        assert page.evaluate('document.documentElement.scrollWidth <= innerWidth + 1')
        print(f'{locale} | two small key-ring gifts, independent cards and QAR 135 after keeping both boxes.', flush=True)
    finally:
        context.close()


def check_recipient_boxes(browser, base, messages, language, headers, artifacts):
    for locale in ('en', 'ar'):
        check_order(browser, base, messages, language, headers, artifacts, locale)
        check_two_small_gifts(browser, base, language, locale)
    check_repeated_box(browser, base, language)
