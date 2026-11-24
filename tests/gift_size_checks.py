"""Use the storefront controls to check box size, physical fit and the proposed QAR total."""
from playwright.sync_api import expect
from storefront_checks import money


def check_size_options(page, locale, packaging, row, artifacts):
    ar = locale == 'ar'
    surface = page.locator('[data-packing-surface]')
    panel = page.locator('[data-packing-fit]')
    quote = page.locator('[data-box-quote] [type=submit]')
    expect(page.locator('[name=boxSize]')).to_have_count(4)
    expect(page.locator('[name=boxSize][value=small]')).to_be_checked()
    expect(panel).to_have_attribute('data-fit-state', 'empty')
    page.locator('[data-box-add=travel-tumbler]').click()
    expect(surface).to_have_attribute('data-fit-outside', '1')
    expect(panel).to_have_attribute('data-fit-state', 'over')
    expect(quote).to_be_disabled()
    delta = 18 if ar else 10
    base = 45 if ar else 28
    original = 134 + base
    assert money(page.locator('[data-box-total]').inner_text()) == original
    def currency(amount):
        return page.evaluate('n=>shopMoney(n)', amount)
    expect(page.locator('[data-fit-upgrade]')).to_contain_text(currency(delta))
    expect(page.locator('[data-fit-advice]')).to_contain_text(currency(original + delta))
    page.locator('[data-fit-outside-list] summary').click()
    expect(page.locator('[data-fit-outside-list] ul')).to_contain_text('يتجاوز ارتفاع الغطاء' if ar else 'above the lid')
    if artifacts:
        page.locator('[data-packing-panel]').screenshot(path=artifacts / f'box-too-small-{locale}.jpg')
    page.locator('[data-fit-upgrade]').click()
    expect(page.locator('[name=boxSize][value=medium]')).to_be_checked()
    expect(surface).to_have_attribute('data-fit-outside','0')
    expect(quote).to_be_enabled()
    assert money(page.locator('[data-box-total]').inner_text()) == original + delta
    page.locator('[data-pack-option=kraft]').click()
    assert money(page.locator('[data-box-total]').inner_text()) == 153
    page.locator('[data-pack-option='+packaging+']').click()
    page.evaluate('async()=>{await giftBoxWrites}')
    page.reload()
    expect(page.locator('[name=boxSize][value=medium]')).to_be_checked()
    row('travel-tumbler').locator('[data-box-remove]').click()
    expect(quote).to_be_disabled()
    page.locator('[data-box-filter=decor]').click()
    page.locator('[data-box-add=event-display]').click()
    expect(page.locator('[data-fit-upgrade]')).to_contain_text('كبير جداً' if ar else 'Extra large')
    page.locator('[data-box-upgrade]').click()
    expect(surface).to_have_attribute('data-box-size','xl')
    expect(surface).to_have_attribute('data-fit-outside','0')
    row('event-display').locator('a').click()
    page.locator('[data-decor-mm="0"]').fill('٩٠٠' if ar else '900')
    page.locator('[data-decor-form] [type=submit]').click()
    expect(panel).to_have_attribute('data-fit-state','over')
    expect(surface).to_have_attribute('data-fit-outside','1')
    expect(page.locator('[data-fit-advice]')).to_contain_text('لم نجد مقاساً' if ar else 'We couldn’t fit everything')
    expect(page.locator('[data-fit-upgrade]')).to_be_hidden()
    expect(page.locator('[data-fit-split]')).to_be_hidden()
    expect(quote).to_be_disabled()
    row('event-display').locator('[data-box-remove]').click()
    page.locator('[data-size-option=small]').click()
    expect(panel).to_have_attribute('data-fit-state','empty')
    page.locator('[data-box-filter=""]').click()


def accept_mixed_size(page, locale, artifacts):
    ar = locale == 'ar'
    panel = page.locator('[data-packing-fit]')
    expect(panel).to_have_attribute('data-fit-state','over')
    before = money(page.locator('[data-box-total]').inner_text())
    offered = page.locator('[data-fit-upgrade]').inner_text()
    expected = next(key for key,en,arabic in [('medium','Medium','متوسط'),('large','Large','كبير'),('xl','Extra large','كبير جداً')][::-1] if (arabic if ar else en) in offered)
    rates = {'medium':(38,63),'large':(52,86),'xl':(72,118)}
    price = rates[expected][int(ar)]
    proposed = before + price - (45 if ar else 28)
    expect(page.locator('[data-box-fit-advice]')).to_contain_text(page.evaluate('n=>shopMoney(n)',proposed))
    page.locator('[data-box-upgrade]').click()
    expect(page.locator('[name=boxSize][value='+expected+']')).to_be_checked()
    expect(page.locator('[data-packing-surface]')).to_have_attribute('data-fit-packed','7')
    expect(page.locator('[data-box-quote] button')).to_be_enabled()
    assert money(page.locator('[data-box-total]').inner_text()) == round(proposed,2)
    if artifacts:
        page.locator('[data-packing-panel]').screenshot(path=artifacts / f'box-sized-fit-{locale}.jpg')
    return expected, price
