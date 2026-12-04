"""Rehearse the private storefront and lost responses on an isolated migrated Worker."""
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from urllib.parse import urlencode
from urllib.request import Request, urlopen
from uuid import uuid4
import json
import re
import runpy
import xml.etree.ElementTree as ET

from playwright.sync_api import expect, sync_playwright
from production_quote_checks import CASES, design_enquiry

HERE = Path(__file__).resolve().parent
flow = runpy.run_path(str(HERE / 'tide-quote-flow.py'))


def market_pages(page, base, locale):
    root=page.request.get(base+'/',headers={'Accept-Language':locale})
    assert root.ok and f'<html lang="{locale}"' in root.text() and 'id="main-content"' in root.text()
    index = page.request.get(f'{base}/{locale}/shop')
    assert index.ok, (index.status, index.text()[:100])
    html = index.text()
    direction = 'rtl' if locale == 'ar' else 'ltr'
    assert f'<html lang="{locale}" dir="{direction}">' in html
    assert f'/p/acrylic-plaque?lang={locale}' in html and f'/{locale}/shop/collection/uv' in html
    assert 'hreflang="ar"' in html and 'hreflang="en"' in html and '<h1>' in html
    for group in ['uv', 'print', 'decor', 'jewellery', 'gifts']:
        collection = page.request.get(f'{base}/{locale}/shop/collection/{group}')
        assert collection.ok and 'class="shop-card"' in collection.text()
    shared = page.request.get(f'{base}/p/acrylic-plaque?lang={locale}').text()
    assert 'content="86.00"' in shared and 'hreflang="ar"' in shared
    sitemap = ET.fromstring(page.request.get(base + '/sitemap.xml').body())
    urls = [row[0].text for row in sitemap]
    assert len(urls) == len(set(urls)) and len(urls) >= 52
    assert all('quote' not in url and '/admin' not in url for url in urls)
    page.goto(f'{base}/{locale}/shop')
    expect(page.locator('.shop-grid .shop-card').first).to_be_visible()
    assert page.locator('html').get_attribute('dir') == direction
    top = round(page.locator('.shop-grid .shop-card').first.bounding_box()['y'])
    assert top < 844, f'First card starts at {top}px'
    assert page.evaluate("!performance.getEntriesByType('resource').some(x=>/admin-experience|inventory-dashboard|admin-catalogue|payout-notices|partners\\.js|quote-delivery/.test(x.name))")
    page.locator('.shop-filter-toggle').click()
    expect(page.locator('#shop-sort')).to_be_visible()
    page.locator('.shop-filter-toggle').click()
    page.locator('#language').focus()
    page.keyboard.press('Enter')
    expect(page.locator('#language')).to_be_focused()
    page.locator('#language').click()
    page.locator('.shop-grid .shop-card a').first.focus()
    page.keyboard.press('Enter')
    expect(page.locator('#app h1').first).to_be_focused()
    page.locator('.skip-main').focus()
    page.keyboard.press('Enter')
    expect(page.locator('#app h1').first).to_be_focused()
    print(f'{locale} · initial HTML, alternate URLs, sitemap, lazy staff assets, filters and keyboard · first product at {top}px', flush=True)


def lost_receipt(page, base, locale, index):
    design_enquiry(page, base, flow['language'], locale, 'decor', CASES['decor'][index][0])
    form = page.locator('#enquiry')
    email = f'receipt-{uuid4().hex[:8]}@example.invalid'
    form.locator('[name=name]').fill('Local buyer')
    form.locator('[name=email]').fill(email)
    original = []
    def lose(route):
        saved = route.fetch()
        assert saved.status == 201, saved.text()
        original.append(saved.json()['id'])
        route.abort('connectionreset')
    page.route('**/api/enquiries', lose, times=1)
    form.locator('[type=submit]').click()
    expect(form.locator('#form-message')).to_contain_text('تعذّر' if locale == 'ar' else 'Retry')
    assert 'Failed to fetch' not in form.inner_text()
    with page.expect_response(lambda r: r.url == base+'/api/enquiries') as delivered:
        form.locator('[type=submit]').click()
    assert delivered.value.status == 200 and delivered.value.json()['id'] == original[0]
    expect(form.locator('#form-message')).to_contain_text(original[0])
    rows = page.request.get(base+'/api/admin?search='+email, headers=flow['HEADERS']).json()['enquiries']
    assert len([r for r in rows if r['email']==email]) == 1


def questions(page, base, locale):
    page.goto(f'{base}/site/?lang={locale}#/help')
    form = page.locator('#studio-question')
    expect(form).to_be_visible()
    form.locator('[name=name]').fill('Local buyer')
    form.locator('[name=email]').fill('studio-question@example.invalid')
    form.locator('textarea').fill('متى يمكن استلام الهدية؟' if locale=='ar' else 'When can I collect the gift?')
    page.locator('#language').click()
    expect(form.locator('[name=name]')).to_have_value('Local buyer')
    page.locator('#language').click()
    form.locator('button').click()
    expect(form.locator('[role=status]')).to_have_text(re.compile(r'[a-f0-9]{8}-'))
    page.goto(f'{base}/site/?lang={locale}#/privacy')
    expect(page.locator('main h1')).to_contain_text('بياناتك' if locale=='ar' else 'artwork')
    payload=dict(name='Rehearsal',email='race@example.invalid',service='studio-question',
                 requestKey=str(uuid4()),language=locale,details='Sample pickup question')
    def send(_):
        with urlopen(Request(base+'/api/enquiries',data=urlencode(payload).encode())) as r:
            return (r.status,json.load(r)['id'])
    with ThreadPoolExecutor(2) as pool: pair=list(pool.map(send,range(2)))
    assert sorted(row[0] for row in pair)==[200,201] and pair[0][1]==pair[1][1]
    mismatch=page.request.post(base+'/api/enquiries',form={**payload,'details':'Another design'})
    assert mismatch.status==409 and mismatch.json()['reason']=='request_changed'
    parent=page.request.get(base+'/api/admin',headers=flow['HEADERS']).json()
    assert any(row['service']=='studio-question' for row in parent['enquiries'])
    page.goto(f'{base}/site/?lang={locale}#/admin')
    expect(page.locator('#admin-root')).to_be_visible()
    assert page.evaluate("performance.getEntriesByType('resource').some(x=>x.name.includes('admin-experience.js'))")
    print(locale+' · lost response, concurrent retries, changed request, pre-sales form, artwork notice and staff loading passed',flush=True)


def activity(page,base,locale):
    page.goto(f'{base}/site/?lang={locale}#/shop/acrylic-plaque')
    with page.expect_response(lambda r:r.url.endswith('/api/shop-activity') and r.request.post_data and 'bag' in r.request.post_data):
        page.locator('.shop-buy [type=submit]').click()
    page.goto(f'{base}/site/?lang={locale}#/jewellery')
    expect(page.locator('h1').first).to_be_visible()
    page.goto(f'{base}/site/?lang={locale}#/admin/activity')
    expect(page.locator('[data-activity-result] table')).to_have_count(2)
    report=page.request.get(base+'/api/shop-activity').json()
    for metric in ['bag','design','enquiries']:
        assert any(r['language']==locale and r['metric']==metric and r['total']>0 for r in report['rows']), (metric,report)


if __name__=='__main__':
    with flow['local_worker'](0,mail_enabled=False) as base,sync_playwright() as p:
        browser=p.chromium.launch(channel='chrome',headless=True)
        for index,locale in enumerate(('en','ar')):
            ctx=browser.new_context(viewport=dict(width=390,height=844),reduced_motion='reduce',
                                    extra_http_headers=flow['HEADERS'])
            page=ctx.new_page()
            page.set_default_timeout(15000)
            errors=[]
            page.on('pageerror',lambda e:errors.append(str(e)))
            market_pages(page,base,locale)
            lost_receipt(page,base,locale,index)
            questions(page,base,locale)
            activity(page,base,locale)
            assert not errors,errors
            ctx.close()
        browser.close()
