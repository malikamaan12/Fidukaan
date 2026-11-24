"""Exercise the same arrangement in the builder, on the team desk and on the approval link."""
import re

from playwright.sync_api import expect


def read_layout(page):
    return page.evaluate("""async () => {
        await giftBoxWrites;
        return (await getShopBag('box')).giftBox.layout;
    }""")


def drag(page, start, end, touch):
    if touch:
        client = page.context.new_cdp_session(page)
        try:
            for kind, point in [('touchStart', start), ('touchMove', end), ('touchEnd', None)]:
                points = [{'x': point[0], 'y': point[1], 'id': 0}] if point else []
                client.send('Input.dispatchTouchEvent', {'type': kind, 'touchPoints': points})
        finally:
            client.detach()
    else:
        page.mouse.move(*start)
        page.mouse.down()
        page.mouse.move(*end, steps=9)
        page.mouse.up()


def check_scene(panel, packaging, card, count):
    surface = panel.locator('[data-packing-surface]')
    expect(surface).to_have_attribute('data-packaging', packaging)
    expect(surface).to_have_attribute('data-piece-count', str(count))
    expect(surface).to_have_attribute('data-renderer', re.compile('^(webgl|canvas)$'))
    if surface.get_attribute('data-renderer') == 'webgl':
        expect(surface).to_have_attribute('data-ready-models', '5', timeout=45000)
        expect(surface).to_have_attribute('data-failed-models', '0')
    reader = panel.locator('[data-packing-read]')
    reader.locator('summary').click()
    expect(reader.locator('p')).to_be_visible()
    assert reader.locator('p').text_content() == card
    reader.locator('summary').click()
    return surface


def arrange_box(page, locale, language, packaging, card, artifacts):
    panel = page.locator('[data-packing-panel]')
    surface = check_scene(panel, packaging, card, 7)
    touch = locale == 'ar'
    panel.locator('[data-camera=reset]').click()
    expect(surface).to_have_attribute('data-yaw', '18')
    surface.scroll_into_view_if_needed()
    rect = surface.bounding_box()
    mid = (rect['x'] + rect['width'] / 2, rect['y'] + rect['height'] / 2)
    drag(page, mid, (mid[0] + 66, mid[1] + 14), touch)
    expect(surface).not_to_have_attribute('data-yaw', '18')
    panel.locator('[data-camera=top]').click()
    expect(surface).to_have_attribute('data-elevation', '90')
    page.locator('[data-box-arrange]').click()
    expect(surface).to_have_attribute('data-mode', 'arrange')
    pieces = panel.locator('[data-packing-piece]')
    slot = panel.locator('[data-packing-slot]')
    expect(pieces.locator('option')).to_have_count(7)
    pieces.select_option('card')
    card_slot = int(slot.input_value())
    pieces.select_option('0.1')
    coaster_slot = int(slot.input_value())
    assert card_slot != coaster_slot

    # Move one of two copies, then swap the gift card back by dragging it on the actual tray.
    slot.select_option(str(card_slot))
    pieces.select_option('card')
    expect(slot).to_have_value(str(coaster_slot))
    surface.scroll_into_view_if_needed()
    rect = surface.bounding_box()
    scale = min(rect['width'] / 8.56, rect['height'] / 6.56) / 1.085

    def center(cell):
        return (rect['x'] + rect['width'] / 2 + (-4 + (cell % 4 + .5) * 2) * scale,
                rect['y'] + rect['height'] / 2 + (-3 + (cell // 4 + .5) * 3) * scale)

    drag(page, center(coaster_slot), center(card_slot), touch)
    expect(slot).to_have_value(str(card_slot))
    used = {p['slot'] for p in read_layout(page)['positions']}
    empty, = set(range(8)) - used
    slot.select_option(str(empty))
    panel.locator('[data-packing-turn]').click()
    pieces.select_option('0.1')
    surface.press('r')
    layout = read_layout(page)
    saved = {p['key']: p for p in layout['positions']}
    assert saved['card'] == {'key': 'card', 'slot': empty, 'turn': 90}
    assert saved['0.1'] == {'key': '0.1', 'slot': coaster_slot, 'turn': 90}
    assert saved['0.0']['turn'] == 0
    packing_list = panel.locator('[data-packing-list] li').all_text_contents()

    if artifacts:
        surface.screenshot(path=artifacts / f'gift-box-arranged-{locale}.jpg')
    language(page, 'en' if touch else 'ar')
    expect(panel.locator('[data-packing-list] li')).to_have_count(7)
    language(page, locale)
    page.reload()
    check_scene(panel, packaging, card, 7)
    assert read_layout(page) == layout
    assert panel.locator('[data-packing-list] li').all_text_contents() == packing_list
    if artifacts:
        surface.screenshot(path=artifacts / f'gift-box-perspective-{locale}.jpg')
    return layout, packing_list


def review_box(page, details_selector, packaging, card, packing_list, role, locale, artifacts, size):
    details = page.locator(details_selector)
    details.locator(':scope > summary').click()
    panel = details.locator('[data-packing-panel]')
    surface = check_scene(panel, packaging, card, len(packing_list))
    expect(surface).to_have_attribute('data-box-size', size)
    expect(surface).to_have_attribute('data-fit-outside','0')
    expect(panel.locator('[data-packing-fit]')).to_have_attribute('data-fit-state','fits')
    expect(panel.locator('[data-packing-mode=arrange]')).to_have_count(0)
    panel.locator('[data-packing-list] summary').click()
    assert panel.locator('[data-packing-list] li').all_text_contents() == packing_list
    panel.locator('[data-camera=right]').click()
    expect(surface).to_have_attribute('data-yaw', '42')
    if artifacts:
        surface.screenshot(path=artifacts / f'gift-box-{role}-{locale}.jpg')
    details.locator(':scope > summary').click()
