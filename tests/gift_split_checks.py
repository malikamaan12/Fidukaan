"""Split one mixed order and approve its combined QAR quote through the isolated test inbox."""
import re
from uuid import uuid4

from playwright.sync_api import expect

from service_quote_checks import verify_quote
from storefront_checks import money


def check_split_boxes(browser, base, messages, language, headers, artifacts):
    for locale in ('en', 'ar'):
        check_split_order(browser, base, messages, language, headers, artifacts, locale)
        check_bulk_move(browser, base, language, locale)


def check_bulk_move(browser, base, language, locale):
    ar = locale == 'ar'
    context = browser.new_context(viewport={'width':320 if ar else 1100,'height':850}, reduced_motion='reduce')
    try:
        page = context.new_page()
        page.goto(base + '/site/#/shop/build-a-box')
        language(page, locale)
        expect(page.locator('[data-box-workspace]')).to_have_attribute('aria-busy', 'false')
        page.evaluate("""async()=>{await saveShopLine({sku:'travel-tumbler',quantity:35,note:''},null,null,'box')}""")
        page.reload()
        page.locator('[data-fit-split]').click()
        parcels = page.locator('[data-gift-parcels]')
        expect(parcels).to_have_attribute('data-parcel-total', '3')
        page.locator('[data-parcel-transfer] summary').click()
        page.locator('[data-parcel-key]').select_option('0.3')
        page.locator('[data-parcel-quantity]').fill('٢' if ar else '2')
        page.locator('[data-parcel-target]').select_option('new')
        page.locator('[data-parcel-move]').click()
        expect(parcels).to_have_attribute('data-parcel-index', '3')
        expect(page.locator('[data-packing-surface]')).to_have_attribute('data-fit-packed', '2')
        before = saved_split(page)
        page.locator('#box-message').fill('مع محبتي' if ar else 'With love')
        after = saved_split(page)
        expect(parcels).to_have_attribute('data-parcel-total', '4')
        for group in after['groups']:
            group['parts'] = [part for part in group['parts'] if part['key'] != 'card']
        assert after == before
        page.locator('#box-message').fill('')
        assert saved_split(page) == before
        assert page.evaluate('document.documentElement.scrollWidth <= innerWidth + 1')
    finally:
        context.close()


def saved_split(page):
    return page.evaluate("""async () => {
        await giftBoxWrites;
        return (await getShopBag('box')).giftBox.split;
    }""")


def manifest(boxes):
    return {'version': 1, 'groups': [
        {'size': 'xl', 'repeat': 1, 'parts': [{'key': key, 'count': 1} for key in keys]}
        for keys in boxes
    ]}


def choose_box(panel, index):
    surface = panel.locator('[data-packing-surface]')
    expect(surface).to_have_attribute('data-box-index', re.compile('^[01]$'))
    if int(surface.get_attribute('data-box-index')) != index:
        panel.locator('[data-parcel-next]' if index else '[data-parcel-prev]').click()
    expect(surface).to_have_attribute('data-box-index', str(index))
    return surface


def inspect_boxes(panel, boxes, card, locale, packaging):
    ar = locale == 'ar'
    display = 'قطعة عرض للفعاليات' if ar else 'Event display'
    tumbler = 'كوب سفر' if ar else 'Travel tumbler'
    for index, keys in enumerate(boxes):
        surface = choose_box(panel, index)
        heading = ['الصندوق ١ من ٢', 'الصندوق ٢ من ٢'][index] if ar else f'Box {index + 1} of 2'
        expect(panel.locator('[data-parcel-position]')).to_have_text(heading)
        expect(surface).to_have_attribute('data-renderer', re.compile('^(webgl|canvas)$'))
        expect(surface).to_have_attribute('data-box-size', 'xl')
        expect(surface).to_have_attribute('data-packaging', packaging)
        expect(surface).to_have_attribute('data-fit-packed', str(len(keys)))
        expect(surface).to_have_attribute('data-fit-outside', '0')
        contents = panel.locator('[data-parcel-contents]')
        expect(contents).to_contain_text(display)
        if '1.0' in keys:
            expect(contents).to_contain_text(tumbler)
        else:
            expect(contents).not_to_contain_text(tumbler)
        reader = panel.locator('[data-packing-read]')
        card_location = panel.locator('[data-parcel-card]')
        if 'card' in keys:
            expect(card_location).to_have_text('بطاقة الهدية مرفقة' if ar else 'Gift card enclosed')
            expect(reader).to_be_visible()
            reader.locator('summary').click()
            expect(reader.locator('p')).to_be_visible()
            assert reader.locator('p').text_content() == card
            reader.locator('summary').click()
        else:
            expect(card_location).to_have_text('بطاقة الهدية في الصندوق ١' if ar else 'Gift card in box 1')
            expect(reader).to_be_hidden()
        panel.locator('[data-camera=reset]').click()
        panel.locator('[data-camera=right]').click()
        expect(surface).to_have_attribute('data-yaw', '42')


def move_piece(panel, source, destination, key, locale):
    choose_box(panel, source)
    transfer = panel.locator('[data-parcel-transfer]')
    if transfer.evaluate("e => e.tagName === 'DETAILS' && !e.open"):
        transfer.locator(':scope > summary').click()
    panel.locator('[data-parcel-key]').select_option(key)
    panel.locator('[data-parcel-target]').select_option('existing')
    expect(panel.locator('[data-parcel-quantity]')).to_have_value(re.compile(r'^[1١]$'))
    box_number = str(destination + 1)
    if locale == 'ar':
        box_number = box_number.translate(str.maketrans('0123456789', '٠١٢٣٤٥٦٧٨٩'))
    panel.locator('[data-parcel-destination]').fill(box_number)
    panel.locator('[data-parcel-move]').click()


def check_split_order(browser, base, messages, language, headers, artifacts, locale):
    ar = locale == 'ar'
    other = 'en' if ar else 'ar'
    packaging, rate, total = ('wood', 118, 690) if ar else ('cobalt', 72, 598)
    url = base + '/site/#/shop/build-a-box'
    viewport = {'width': 390 if ar else 1360, 'height': 880}
    shopper = browser.new_context(viewport=viewport, has_touch=ar, reduced_motion='reduce')
    team = browser.new_context(extra_http_headers=headers, reduced_motion='reduce')
    customer = browser.new_context(viewport=viewport, reduced_motion='reduce')
    for context in (shopper, team, customer):
        context.set_default_timeout(15000)
    email = f'split-{locale}-{uuid4().hex[:8]}@example.invalid'
    card = 'For Noor & Layla\nإلى نور وليلى'
    initial = [('0.0', '1.0', 'card'), ('0.1',)]
    moved = [('0.0', 'card'), ('0.1', '1.0')]
    try:
        page = shopper.new_page()
        errors = []
        page.on('pageerror', lambda err: errors.append(str(err)))
        page.goto(url)
        language(page, locale)
        page.locator(f'[data-pack-option={packaging}]').click()
        page.locator('[data-size-option=xl]').click()
        page.locator('#box-message').fill(card)
        page.locator('[data-box-add=event-display]').click()
        display = page.locator('[data-box-line]').filter(has=page.locator('a[href*="/design/event-display/"]'))
        display.locator('[data-box-step="1"]').click()
        expect(display.locator('[data-box-qty]')).to_have_text('٢' if ar else '2')
        page.locator('[data-box-add=travel-tumbler]').click()
        expect(page.locator('[data-box-line]')).to_have_count(2)
        panel = page.locator('[data-packing-panel]')
        quote = page.locator('[data-box-quote] [type=submit]')
        expect(quote).to_be_disabled()
        expect(panel.locator('[data-fit-split]')).to_be_visible()
        expect(panel.locator('[data-packing-surface]')).to_have_attribute('data-fit-outside', re.compile(r'^[1-9]\d*$'))
        expect(panel.locator('[data-fit-advice]')).to_contain_text(page.evaluate('n=>shopMoney(n)', total))
        assert money(page.locator('[data-box-total]').inner_text()) == total - rate
        panel.locator('[data-fit-split]').click()
        expect(quote).to_be_enabled()
        assert money(page.locator('[data-box-total]').inner_text()) == total
        assert saved_split(page) == manifest(initial)
        page.locator('[data-pack-option=kraft]').click()
        assert money(page.locator('[data-box-total]').inner_text()) == 534
        page.locator(f'[data-pack-option={packaging}]').click()
        assert money(page.locator('[data-box-total]').inner_text()) == total
        inspect_boxes(panel, initial, card, locale, packaging)

        move_piece(panel, 0, 1, '1.0', locale)
        assert saved_split(page) == manifest(moved)
        move_piece(panel, 1, 0, '0.1', locale)
        expect(panel.locator('[data-parcel-status]')).to_contain_text('لا تتّسع' if ar else 'do not fit together')
        assert saved_split(page) == manifest(moved)
        expect(quote).to_be_enabled()
        assert money(page.locator('[data-box-total]').inner_text()) == total

        language(page, other)
        inspect_boxes(panel, moved, card, other, packaging)
        language(page, locale)
        page.reload()
        inspect_boxes(panel, moved, card, locale, packaging)
        assert saved_split(page) == manifest(moved)
        assert page.evaluate('document.documentElement.scrollWidth <= innerWidth + 1')
        if artifacts:
            panel.screenshot(path=artifacts / f'split-boxes-{locale}.jpg')

        # Exercise a new parcel as well as an existing destination. It is priced at its own size.
        choose_box(panel, 1)
        transfer = panel.locator('[data-parcel-transfer]')
        if not transfer.evaluate('e => e.open'):
            transfer.locator(':scope > summary').click()
        panel.locator('[data-parcel-key]').select_option('1.0')
        panel.locator('[data-parcel-target]').select_option('new')
        panel.locator('[data-parcel-move]').click()
        expect(panel.locator('[data-gift-parcels]')).to_have_attribute('data-parcel-total', '3')
        expect(panel.locator('[data-packing-surface]')).to_have_attribute('data-box-size', 'medium')
        assert money(page.locator('[data-box-total]').inner_text()) == total + (63 if ar else 38)
        panel.locator('[data-parcel-key]').select_option('1.0')
        panel.locator('[data-parcel-target]').select_option('existing')
        panel.locator('[data-parcel-destination]').fill('٢' if ar else '2')
        panel.locator('[data-parcel-move]').click()
        expect(panel.locator('[data-gift-parcels]')).to_have_attribute('data-parcel-total', '2')
        assert saved_split(page) == manifest(moved)
        assert money(page.locator('[data-box-total]').inner_text()) == total

        # Save a placement for one specific parcel and confirm the other proof is untouched.
        choose_box(panel, 1)
        panel.locator('[data-packing-mode=arrange]').click()
        panel.locator('[data-packing-piece]').select_option('1.0')
        panel.locator('[data-packing-turn]').click()
        custom_packing = saved_split(page)
        assert 'positions' not in custom_packing['groups'][0]
        poses = custom_packing['groups'][1]['positions']
        assert next(p['turn'] for p in poses if p['key'] == '1.0') == 90
        panel.locator('[data-packing-mode=rotate]').click()
        form = page.locator('[data-box-quote]')
        form.locator('[name=name]').fill('نور' if ar else 'Noor')
        form.locator('[name=email]').fill(email)
        page.evaluate("""() => {
            const send = window.fetch;
            window.fetch = (url, options) => {
                if (url === '/api/enquiries' && options.body instanceof FormData) window.splitTestBody = options.body;
                return send(url, options);
            };
        }""")
        with page.expect_response(lambda r: r.url == base + '/api/enquiries' and r.request.method == 'POST') as sent:
            quote.click()
        assert sent.value.status == 201, sent.value.text()
        enquiry = sent.value.json()['id']
        expect(page.locator('[data-box-reference]')).to_have_text(enquiry)
        checks = page.evaluate("""async () => {
            const saved = window.splitTestBody, send = data => fetch('/api/enquiries', {method:'POST', body:data});
            const retry = await send(saved), statuses = [];
            for (const mode of ['missing-card', 'bad-fit']) {
                const data = new FormData();
                for (const [key,value] of saved) data.append(key,value);
                const spec = JSON.parse(data.get('design'));
                const split = spec.quoteScope.giftBox.split;
                if (mode === 'missing-card') split.groups[0].parts = split.groups[0].parts.filter(p => p.key !== 'card');
                else split.groups[1].size = 'small';
                data.set('design', JSON.stringify(spec)); data.set('requestKey',crypto.randomUUID());
                const response = await send(data);
                statuses.push([response.status,(await response.json()).field]);
            }
            return [retry.status,(await retry.json()).id,statuses];
        }""")
        assert checks == [200, enquiry, [[400, 'giftBox'], [400, 'giftBox']]], checks
        brief = team.request.get(base + '/api/admin?id=' + enquiry).json()['serviceQuote']['brief']
        box = brief['scope']['giftBox']
        assert box['split'] == custom_packing and box['message'] == card and box['packaging'] == packaging
        assert [(l['sku'], l['quantity']) for l in brief['scope']['lines']] == [('event-display', 2), ('travel-tumbler', 1)]

        def proof(review, details_selector, role):
            details = review.locator(details_selector)
            details.locator(':scope > summary').click()
            preview = details.locator('[data-packing-panel]')
            inspect_boxes(preview, moved, card, locale, packaging)
            expect(preview.locator('[data-parcel-move]')).to_be_hidden()
            expect(preview.locator('[data-packing-list] ol')).to_contain_text('٩٠°' if ar else '90°')
            if artifacts and role == 'customer':
                preview.screenshot(path=artifacts / f'split-customer-{locale}.jpg')
            details.locator(':scope > summary').click()

        rates = [(2, 75), (1, 54), (1, 250), (2, rate)]
        verify_quote(team, customer, base, messages, language, headers, artifacts, enquiry, email, locale,
                     brief, rates, total, check_design=proof)
        record = team.request.get(base + '/api/admin?id=' + enquiry).json()
        assert len(record['quotes']) == 1 and record['quotes'][0]['status'] == 'accepted'
        assert messages.deliveries[(email, 'quote')] == 1
        assert not errors, errors
        print(f'{locale} | two XL {packaging} boxes, one gift card, saved transfer and one approved QAR {total} quote.', flush=True)
    finally:
        for context in (shopper, team, customer):
            context.close()
