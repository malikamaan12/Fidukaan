"""Check the bilingual 3D printing homepage on a running preview with the seeded catalogue."""
import argparse
from pathlib import Path
from urllib.parse import urljoin

from playwright.sync_api import expect, sync_playwright


def open_home(page, base, locale):
    page.goto(urljoin(base, '/' + locale), wait_until='domcontentloaded')
    expect(page.locator('.studio-home')).to_have_attribute('lang', locale)
    expect(page.locator('button.ph-pin')).to_have_count(3)
    page.evaluate("Promise.all([document.fonts.ready,document.querySelector('.ph-hero .ph-art').decode()])")


def layout(page, folder, name):
    assert page.evaluate("document.documentElement.scrollWidth <= innerWidth + 1")
    for pin in page.locator('.ph-pin').all():
        expect(pin).to_be_visible()
        assert pin.evaluate("""pin => {
            const box=pin.getBoundingClientRect();
            return box.left>=-1 && box.right<=innerWidth+1 && box.width>=40 && box.height>=40;
        }""")
    expect(page.locator('.ph-card')).to_have_count(4)
    expect(page.locator('.ph-lamp .ph-primary')).to_have_attribute('href', '#/shop/falcon-wall-projection-lamp')
    page.screenshot(path=folder / (name + '.jpg'), type='jpeg', quality=87, full_page=True)


def quick_view(page, touch=False):
    for sku in ('spiral-vase','orbit-lattice-led-shell','joyful-planter'):
        pin=page.locator('[data-market-quick="'+sku+'"]')
        if touch:
            pin.tap()
        else:
            pin.focus()
            page.keyboard.press('Enter')
        dialog=page.locator('dialog.market-preview')
        expect(dialog).to_be_visible()
        expect(dialog.locator('.market-text-link')).to_have_attribute('href','#/shop/'+sku)
        expect(dialog.locator('[data-print-mode="object"]')).to_have_attribute('data-print-sku',sku)
        page.keyboard.press('Escape')
        expect(dialog).to_be_hidden()
        expect(pin).to_be_focused()


def delayed_catalogue(context,base):
    page=context.new_page()
    held=[]
    page.route('**/api/catalogue*',lambda route:held.append(route))
    try:
        page.goto(urljoin(base,'/en'),wait_until='domcontentloaded')
        preview=page.locator('[data-print-preview]')
        expect(preview.locator('.ph-pin').first).to_have_attribute('href','/p/spiral-vase?lang=en')
        expect(preview.locator('.ph-hero .ph-primary')).to_have_attribute('href','/en/shop/collection/print')
        assert held
        held.pop().continue_()
        expect(page.locator('.studio-home button.ph-pin')).to_have_count(3)
    finally:
        page.close()


def destinations(context,base):
    page=context.new_page()
    open_home(page,base,'en')
    page.locator('.ph-hero .ph-primary').click()
    expect(page.locator('.market-results-title')).to_be_visible()
    open_home(page,base,'ar')
    page.locator('.ph-hero .ph-link').click()
    expect(page.locator('#model-file')).to_have_attribute('accept','.stl,.obj,.glb')
    expect(page.locator('html')).to_have_attribute('lang','ar')
    open_home(page,base,'en')
    page.locator('.ph-lamp .ph-primary').click()
    gallery=page.locator('[data-shop-gallery]')
    gallery.locator('[data-shop-gallery-thumb="1"]').click()
    expect(gallery.locator('.shop-detail-image')).to_have_attribute('src','shop-media/in-use/falcon-wall-projection-lamp.webp')
    gallery.locator('[data-print-mode="object"]').click()
    viewer=page.locator('dialog.print-theatre')
    expect(viewer.locator('canvas')).to_be_visible()
    viewer.locator('.print-lamp-mode').click()
    expect(viewer.locator('.print-lamp-mode')).to_have_text('Projection')
    page.keyboard.press('Escape')
    gallery.locator('[data-print-mode="film"]').click()
    expect(viewer.locator('video')).to_have_js_property('readyState',4)
    page.keyboard.press('Escape')
    expect(viewer).to_have_count(0)
    page.locator('[data-customise]').click()
    expect(page.locator('#studio-question')).to_be_visible()
    page.close()


def run(base,folder):
    folder.mkdir(parents=True,exist_ok=True)
    failures=[]
    with sync_playwright() as pw:
        browser=pw.chromium.launch(channel='chrome',headless=True,args=['--enable-unsafe-swiftshader','--use-angle=swiftshader'])
        for kind,width,height in [('desktop',1440,900),('tablet',768,1024),('phone',390,844),('narrow',320,693)]:
            for lang in ('en','ar'):
                name=kind+'-'+lang
                context=browser.new_context(viewport={'width':width,'height':height},device_scale_factor=1,
                    is_mobile=kind!='desktop',has_touch=kind!='desktop')
                issues=[]
                page=context.new_page()
                page.on('pageerror',lambda err: issues.append(str(err)))
                page.on('requestfailed',lambda req: issues.append(req.url+' '+str(req.failure)) if req.failure!='net::ERR_ABORTED' else None)
                page.on('response',lambda res: issues.append(str(res.status)+' '+res.url) if res.status>=400 else None)
                page.set_default_timeout(9000)
                try:
                    open_home(page,base,lang)
                    layout(page,folder,name)
                    quick_view(page, kind!='desktop')
                    assert not issues,issues
                except Exception as error:
                    failures.append((name,str(error),issues))
                    page.screenshot(path=folder/('issue-'+name+'.jpg'),type='jpeg',quality=85,timeout=8000)
                finally:context.close()
        for lang in ('en','ar'):
            context=browser.new_context(viewport={'width':390,'height':844},has_touch=True,is_mobile=True,reduced_motion='reduce')
            try:
                page=context.new_page()
                open_home(page,base,lang)
                quick_view(page, True)
                expect(page.locator('.ph-hero video')).to_have_count(0)
            except Exception as error:failures.append(('reduced-motion-'+lang,str(error),[]))
            finally:context.close()
        context=browser.new_context(viewport={'width':900,'height':800},reduced_motion='reduce')
        try:
            delayed_catalogue(context,base)
            destinations(context,base)
        except Exception as error:failures.append(('catalogue or entry links',str(error),[]))
        finally:context.close()
        browser.close()
    if failures:
        for name,error,issues in failures:print(name,error,issues,flush=True)
        raise SystemExit(1)
    print('Checked the homepage, bilingual quick views, gallery, 3D preview and video.',flush=True)


if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--url',required=True,help='URL served by the storefront preview, including /en and /ar.')
    parser.add_argument('--output',type=Path,default=Path('outputs/home-visual'))
    args=parser.parse_args()
    run(args.url,args.output)
