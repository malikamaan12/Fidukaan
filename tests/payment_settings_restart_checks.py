"""Exercise the real --demo startup path against a private, disposable local store."""
from contextlib import contextmanager
from pathlib import Path
import os
import re
import subprocess
import tempfile
from playwright.sync_api import expect, sync_playwright

PROJECT = Path(__file__).resolve().parents[1]
API = '/api/admin/payment-settings'
IBAN = 'QA80TEST000000000000000000001'
METHODS = ('tap', 'fawran', 'iban', 'qr')


@contextmanager
def server(directory):
    proc = subprocess.Popen(
        ['node', 'tests/account_desks_preview.mjs', '--demo', '--restart-test'],
        cwd=PROJECT, env=dict(os.environ, DUKAAN_RESTART_DIR=directory),
        stdin=subprocess.PIPE, stdout=subprocess.PIPE, text=True, encoding='utf-8',
        creationflags=getattr(subprocess, 'CREATE_NO_WINDOW', 0))
    try:
        for line in proc.stdout:
            match = re.fullmatch(r'QA ready (http://127\.0\.0\.1:\d+)/ (\d+)', line.strip())
            if match and int(match[2]) == proc.pid:
                yield match[1]
                break
        else:
            raise RuntimeError('Demo failed to start')
    finally:
        proc.stdin.close()
        try:
            assert proc.wait(timeout=15) == 0
        except subprocess.TimeoutExpired:
            proc.kill()
            proc.wait()
            raise
        finally:
            proc.stdout.close()


def page(browser, base, lang, route):
    mobile = lang == 'ar'
    p = browser.new_page(viewport=dict(width=320, height=568) if mobile else dict(width=1366, height=880),
                         is_mobile=mobile, has_touch=mobile, service_workers='block', reduced_motion='reduce')
    p.set_default_timeout(6000)
    p.on('dialog', lambda dialog: dialog.accept())
    p.route('**/*', lambda route: route.continue_() if route.request.url.startswith(
        (base+'/', 'data:', 'blob:')) else route.abort())
    p.goto(base+'/'+lang+'#/'+route, wait_until='domcontentloaded')
    expect(p.locator('[data-payment-form]' if route.startswith('admin') else '.vs article').first).to_be_visible()
    assert p.evaluate('document.documentElement.dir') == ('rtl' if lang == 'ar' else 'ltr')
    return p


def save(p, base, active):
    for key in METHODS:
        p.locator('[name=enable_'+key+']').set_checked(key in active)
    with p.expect_response(lambda r: r.url == base+API and r.request.method == 'POST') as response:
        p.locator('[data-payment-form] button[type=submit]').click()
    assert response.value.ok, response.value.status
    saved = response.value.json()
    assert saved['enabled'] == {k: k in active for k in METHODS}
    p.context.close()
    return saved


def verify(browser, base, saved, image):
    for lang in ('en', 'ar'):
        p = page(browser, base, lang, 'admin/market/settings')
        assert p.request.get(base+API).json() == saved
        for key in ('beneficiary', 'fawran', 'iban'):
            expect(p.locator('[name='+key+']')).to_have_value(saved[key])
        for key, enabled in saved['enabled'].items():
            assert p.locator('[name=enable_'+key+']').is_checked() == enabled
        if image:
            preview = p.locator('[data-preview] img')
            preview.evaluate('e=>e.decode()')
            assert p.request.get(base+saved['qr']).body() == image
        else:
            expect(p.locator('[data-preview] img')).to_have_count(0)
        p.context.close()

        p = page(browser, base, lang, 'shop/dukaan/orders')
        methods = {k for k, enabled in saved['enabled'].items() if enabled}
        expect(p.locator('[data-write=checkout]')).to_have_count(len(methods))
        if not methods:
            expect(p.locator('.vs')).to_contain_text('الدفع غير متاح' if lang == 'ar' else 'Payment is unavailable')
        for key in methods:
            field = p.locator('[data-write=checkout] [name=method][value='+key+']')
            expect(field).to_have_count(1)
            if key == 'tap':
                continue
            detail = p.locator('details').filter(has=field).last
            detail.locator('summary').click()
            expect(detail).to_contain_text(saved['beneficiary'])
            if key == 'qr':
                img = detail.locator('img.dukaan-qr')
                expect(img).to_have_attribute('src', saved['qr'])
                img.evaluate('e=>e.decode()')
            else:
                expect(detail).to_contain_text(saved[key])
        p.context.close()
    print('Restart verified in English and Arabic, revision', saved['revision'], flush=True)


def run(browser, directory):
    with server(directory) as base:
        p = page(browser, base, 'en', 'admin/market/settings')
        assert p.request.get(base+API).json()['revision'] == 0
        preview = p.locator('[data-preview] img')
        preview.evaluate('e=>e.decode()')
        png = preview.screenshot()
        p.locator('[name=beneficiary]').fill('DUKAAN test only')
        p.locator('[name=iban]').fill(IBAN)
        p.locator('[name=fawran]').fill('0000 0001')
        p.locator('[name=qr]').set_input_files(dict(name='sample.png', mimeType='image/png', buffer=png))
        first = save(p, base, {'fawran', 'iban', 'qr'})
        assert first['revision'] == 1 and first['qr'].startswith('/api/payment-qr?id=')
        assert first['iban'] == IBAN and first['fawran'] == '+97400000001'
    with server(directory) as base:
        verify(browser, base, first, png)
        p = page(browser, base, 'ar', 'admin/market/settings')
        p.locator('[name=beneficiary]').fill('دكان للاختبار فقط')
        p.locator('[name=fawran]').fill('٠٠٠٠ ٠٠٠٢')
        second = save(p, base, {'tap', 'fawran'})
        assert second['revision'] == 2 and second['qr'] == first['qr']
        assert second['beneficiary'] == 'دكان للاختبار فقط' and second['fawran'] == '+97400000002'
    with server(directory) as base:
        verify(browser, base, second, png)
        p = page(browser, base, 'ar', 'admin/market/settings')
        restored = save(p, base, {'qr', 'iban'})
        assert restored['revision'] == 3 and restored['qr'] == first['qr']
    with server(directory) as base:
        verify(browser, base, restored, png)
        p = page(browser, base, 'ar', 'admin/market/settings')
        p.locator('[data-clear-qr]').click()
        removed = save(p, base, set())
        assert removed['revision'] == 4 and not removed['qr']
    with server(directory) as base:
        verify(browser, base, removed, None)
        context = browser.new_context()
        assert context.request.get(base+first['qr']).status == 404
        context.close()


if __name__ == '__main__':
    with tempfile.TemporaryDirectory(prefix='dukaan-restart-') as directory, sync_playwright() as pw:
        browser = pw.chromium.launch()
        try:
            run(browser, directory)
        finally:
            browser.close()
