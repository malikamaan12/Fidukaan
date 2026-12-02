"""Capture the Dukaan home page and exercise its motion controls on a running preview."""
import argparse
from pathlib import Path
from playwright.sync_api import expect, sync_playwright


def open_home(page, base, locale):
    page.goto(base.rstrip('/') + '/?lang=' + locale + '#/', wait_until='domcontentloaded')
    expect(page.locator('.studio-home')).to_have_attribute('lang', locale)
    expect(page.locator('[data-maker-steps]')).to_be_visible()
    page.evaluate("Promise.all([document.fonts.ready,document.querySelector('.maker-photo-layer img').decode()])")
    page.wait_for_function("!document.getAnimations().some(a=>a.effect?.target?.matches?.('[data-maker-line],.maker-feature'))")


def layout(page, folder, name):
    expect(page.locator('html')).to_have_attribute('dir', 'rtl' if name.endswith('ar') else 'ltr')
    facts = page.evaluate("""() => {
      const screen=document.documentElement.clientWidth;
      const image=document.querySelector('[data-maker-image]').getBoundingClientRect();
      const pins=[...document.querySelectorAll('[data-maker-pin]')];
      const outside=pins.filter(p=>{
        const b=p.getBoundingClientRect();
        return b.left+b.width/2<image.left || b.right-b.width/2>image.right ||
          b.top+b.height/2<image.top || b.bottom-b.height/2>image.bottom;
      });
      return {screen,overflow:document.documentElement.scrollWidth-screen, outside:outside.length,
        headline:document.querySelector('h1').innerText,
        badLinks:[...document.querySelectorAll('.maker-collections a,.maker-actions a')].filter(a=>!a.hash.startsWith('#/shop')).length,
        hiddenEntry:document.querySelector('h1').getBoundingClientRect().bottom<=0};
    }""")
    assert facts['overflow'] <= 1 and not facts['outside'] and not facts['hiddenEntry'] and not facts['badLinks'], facts
    assert page.locator('.maker-collection-links a').count() == 5
    brand = page.locator('.maker-opening .studio-wordmark')
    expect(brand).to_have_accessible_name('صفحة دكان الرئيسية' if name.endswith('ar') else 'Dukaan home')
    expect(brand.locator('img')).to_be_visible()
    brand.locator('img').evaluate('image => image.decode()')
    page.screenshot(path=folder / (name+'.jpg'), type='jpeg', quality=86, caret='hide')
    blocked=page.locator('[data-maker-image]').evaluate("""el=>{
      const p=el.querySelector('[data-hero-motion]').getBoundingClientRect();
      return [...el.querySelectorAll('[data-maker-pin]')].filter(pin=>{
        const b=pin.getBoundingClientRect();
        return Math.min(b.right,p.right)>Math.max(b.left,p.left) && Math.min(b.bottom,p.bottom)>Math.max(b.top,p.top);
      }).length;
    }""")
    assert blocked==0, 'Motion control covers a photo hotspot'
    print(name, 'layout and photograph', flush=True)


def pointer_and_keyboard(page):
    pins=page.locator('[data-maker-pin]')
    chosen=page.locator('[data-maker-selected]')
    feature=page.locator('[data-maker-feature]')
    photo=page.locator('[data-maker-image]')
    rtl=page.locator('html').get_attribute('dir')=='rtl'
    pins.nth(1).hover()
    expect(chosen).to_have_attribute('href', pins.nth(1).get_attribute('href'))
    rect=photo.bounding_box()
    page.mouse.move(rect['x']+rect['width']*.88,rect['y']+rect['height']*.38,steps=5)
    page.wait_for_function("Math.abs(parseFloat(document.querySelector('[data-maker-feature]').style.getPropertyValue('--maker-yaw')))>1")
    next_piece=page.locator('[data-maker-step="1"]')
    next_piece.focus()
    next_piece.press('Enter')
    expect(chosen).to_have_attribute('href',pins.nth(2).get_attribute('href'))
    next_piece.press('ArrowLeft' if rtl else 'ArrowRight')
    expect(chosen).to_have_attribute('href',pins.nth(3).get_attribute('href'))
    pins.nth(0).focus()
    pins.nth(0).press('ArrowLeft' if rtl else 'ArrowRight')
    expect(pins.nth(1)).to_be_focused()
    page.mouse.move(4,180)
    page.mouse.wheel(0,340)
    page.wait_for_function("scrollY>100 && parseFloat(document.querySelector('[data-maker-feature]').style.getPropertyValue('--maker-depth')) < -2")
    assert feature.is_visible()


def pause_and_switch(page, base):
    page.goto(base.rstrip('/')+'/?lang=en#/',wait_until='domcontentloaded')
    pause=page.locator('[data-hero-motion]')
    expect(pause).to_be_visible()
    pause.click()
    expect(pause).to_have_attribute('aria-pressed','true')
    assert page.locator('.maker-print').evaluate("el=>getComputedStyle(el).transform")=='none'
    page.reload(wait_until='domcontentloaded')
    expect(pause).to_have_attribute('aria-pressed','true')
    pause.click()
    expect(pause).to_have_attribute('aria-pressed','false')
    assert page.evaluate('scrollY') < 45
    page.locator('[data-maker-step="1"]').click()
    selected=page.locator('[data-maker-selected]').get_attribute('href')
    page.locator('#language').click()
    expect(page.locator('html')).to_have_attribute('dir','rtl')
    expect(page.locator('[data-maker-selected]')).to_have_attribute('href',selected)


def swipe(page, start, end):
    session=page.context.new_cdp_session(page)
    try:
        session.send('Input.dispatchTouchEvent',{'type':'touchStart','touchPoints':[{'x':start[0],'y':start[1]}]})
        for i in range(1,7):
            session.send('Input.dispatchTouchEvent',{'type':'touchMove','touchPoints':[{
                'x':start[0]+(end[0]-start[0])*i/6,'y':start[1]+(end[1]-start[1])*i/6}]})
        session.send('Input.dispatchTouchEvent',{'type':'touchEnd','touchPoints':[]})
    finally: session.detach()


def touch(page, rtl):
    box=page.locator('[data-maker-image]').bounding_box()
    x,y=box['x']+box['width']*.45,box['y']+box['height']*.35
    pins=page.locator('[data-maker-pin]')
    before=page.locator('[data-maker-selected]').get_attribute('href')
    i=next(i for i in range(pins.count()) if pins.nth(i).get_attribute('href')==before)
    swipe(page,(x,y),(x+(75 if rtl else -75),y))
    expect(page.locator('[data-maker-selected]')).to_have_attribute('href',pins.nth((i+1)%pins.count()).get_attribute('href'))
    swipe(page,(x,y),(x,y-125))
    page.wait_for_function('scrollY>35')


def delayed_catalogue(context,base):
    page=context.new_page()
    held=[]
    page.route('**/api/catalogue',lambda route:held.append(route))
    try:
        open_home(page,base,'en')
        before=page.locator('[data-maker-pin]').first
        expect(before).to_have_attribute('href','#/shop/collection/uv')
        before.focus()
        page.evaluate('window.firstHero=document.querySelector(".maker-feature")')
        assert held, 'Catalogue request did not start'
        held[0].continue_()
        page.wait_for_function("document.querySelector('[data-maker-pin]').hash!=='#/shop/collection/uv'")
        expect(before).to_be_focused()
        assert page.evaluate('window.firstHero===document.querySelector(".maker-feature")')
        page.unroute('**/api/catalogue')
        page.route('**/api/catalogue',lambda route:route.fulfill(status=503,body='Unavailable'))
        page.reload(wait_until='domcontentloaded')
        expect(page.locator('.maker-actions .maker-primary')).to_be_visible()
        expect(before).to_have_attribute('href','#/shop/collection/uv')
        print('Delayed and unavailable catalogue kept the hero usable; active listings upgraded in place.',flush=True)
    finally: page.close()


def destinations(context,base):
    page=context.new_page()
    try:
        open_home(page,base,'ar')
        page.locator('.maker-primary').click()
        expect(page.locator('.shop-grid')).to_be_visible()
        open_home(page,base,'ar')
        page.locator('.maker-secondary').click()
        expect(page.locator('[data-box-workspace]')).to_be_visible()
        open_home(page,base,'en')
        page.wait_for_function("document.querySelector('[data-maker-pin]').hash!=='#/shop/collection/uv'")
        page.locator('[data-maker-pin]').first.click()
        expect(page.locator('#uv-add')).to_be_visible()
        print('Shop, gift box builder and UV designer entry links opened.',flush=True)
    finally:page.close()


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
                    if kind=='desktop':
                        pointer_and_keyboard(page)
                        if lang=='en':pause_and_switch(page,base)
                    elif kind=='phone':touch(page,lang=='ar')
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
                expect(page.locator('[data-hero-motion]')).to_be_hidden()
                assert page.locator('.maker-print').evaluate("el=>getComputedStyle(el).transform")=='none'
                page.locator('[data-maker-step="1"]').click()
                expect(page.locator('[data-maker-selected]')).to_have_attribute('href',page.locator('[data-maker-pin]').nth(1).get_attribute('href'))
                cta=page.locator('.signature-gallery')
                cta.scroll_into_view_if_needed()
                assert not cta.evaluate("el=>Boolean(el.closest('[inert]'))")
                expect(cta).to_be_in_viewport()
                print('reduced-motion-'+lang,'photo controls and material link',flush=True)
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
    print('Passed desktop pointer, keyboard and scroll, touch swipe and vertical scroll, pause, locale switch and reduced motion.',flush=True)


if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--url',required=True,help='URL served by the storefront preview, including /site/.')
    parser.add_argument('--output',type=Path,default=Path('outputs/home-visual'))
    args=parser.parse_args()
    run(args.url,args.output)
