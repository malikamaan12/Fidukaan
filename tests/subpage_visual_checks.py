"""One bilingual presentation and navigation check using a disposable, mail-disabled Worker."""
from pathlib import Path
import argparse
import runpy
import time
from playwright.sync_api import expect, sync_playwright


COLLECTIONS = ['uv', 'print', 'gifts', 'jewellery', 'decor']
SERVICES = ['gifts', 'decor', '3d-printing', 'uv-printing']
EDITORS = {
    'builder/keychain': '#gift-editor',
    'jewellery': '#necklace-editor',
    'service/3d-printing/model': '#model-canvas',
    'service/uv-printing/studio/acrylic-plaque': '#uv-add',
    'shop/wall-piece/customise': '[data-decor-form]',
    'shop/build-a-box': '[data-box-workspace]:not([inert])',
}


def frame(page, locale, ready):
    expect(page.locator(ready).first).to_be_visible()
    expect(page.locator('html')).to_have_attribute('dir', 'rtl' if locale == 'ar' else 'ltr')
    page.evaluate('document.fonts.ready')
    assert page.evaluate('document.documentElement.scrollWidth <= innerWidth+1'), 'Page exceeds viewport'
    nav = page.locator('.studio-nav').first
    if nav.count():
        brand = nav.locator('.studio-wordmark')
        expect(brand).to_have_accessible_name('صفحة دكان الرئيسية' if locale == 'ar' else 'Dukaan home')
        expect(brand.locator('img')).to_be_visible()
        brand.locator('img').evaluate('image => image.decode()')
        assert nav.evaluate("""n=>{
          const a=n.querySelector('.studio-wordmark').getBoundingClientRect();
          const b=n.querySelector('.studio-nav-actions').getBoundingClientRect();
          return Math.min(a.right,b.right)-Math.max(a.left,b.left)<=1;
        }"""), 'Navigation overlaps the wordmark'


def retrieve(page, base, locale, route, ready, folder=None):
    page.goto(base+'/site/?lang='+locale+'#/'+route, wait_until='domcontentloaded')
    frame(page, locale, ready)
    if folder:
        page.evaluate("""Promise.all([...document.querySelectorAll('img')].filter(i=>
          i.getBoundingClientRect().top<innerHeight && i.getBoundingClientRect().height>0).map(i=>i.decode().catch(()=>{})))""")
        page.screenshot(path=folder/(route.replace('/','-')+'.jpg'), type='jpeg', quality=79, caret='hide')


def local_documents(page, base, locale, folder):
    now=int(time.time()*1000)
    quote={'reference':'SAMPLE-001','name':'نور' if locale=='ar' else 'Noor','createdAt':now,
           'expiresAt':now+86400000,'language':locale,'status':'issued','deliveryMinor':0,
           'items':[{'description':'لوحة اسم' if locale=='ar' else 'Desk nameplate','quantity':2,'price':42}]}
    reference='00000000-0000-4000-8000-000000000001'
    page.route('**/api/quote-access',lambda r:r.fulfill(json={'quote':quote}))
    page.route('**/api/print-tracking',lambda r:r.fulfill(json={'language':locale,'reference':reference,
        'job':{'stage':'printing','updatedAt':now,'order':True,'readyDate':None}}))
    for path,fragment,ready in [('quote','1'*64,'.q-lines'),('print-status',reference+'/'+'2'*64,'.pj-progress [aria-current=step]')]:
        page.goto(base+'/site/'+path+'.html?lang='+locale+'#'+fragment)
        frame(page,locale,ready)
        expect(page.locator('[data-review-home]')).to_have_attribute('href','/site/?lang='+locale+'#/')
        if folder:page.screenshot(path=folder/(path+'.jpg'),type='jpeg',quality=79)
        if path=='quote':
            page.locator('#request-changes').click()
            page.locator('#cancel-action').click()
            expect(page.locator('#approve')).to_be_enabled()
        else:
            assert page.locator('.pj-progress').evaluate(r"""panel=>{
              function luminance(css) {
                const [r,g,b]=css.match(/[\d.]+/g).slice(0,3).map(x=>{
                  const c=Number(x)/255; return c<=.04045?c/12.92:((c+.055)/1.055)**2.4;
                });
                return .2126*r+.7152*g+.0722*b;
              }
              const bg=luminance(getComputedStyle(panel).backgroundColor);
              return [...panel.querySelectorAll('li,dt,dd')].every(el=>{
                const fg=luminance(getComputedStyle(el).color);
                return (Math.max(bg,fg)+.05)/(Math.min(bg,fg)+.05)>=4.5;
              });
            }"""), 'Tracking stage or date has insufficient contrast'


def partner_dashboard(page, base, locale, folder):
    data={'identity':{'email':'sample@example.invalid','name':'Noor'},
          'account':{'id':'local-sample','name':'Noor','code':'SAMPLE','role':'vendor','status':'active','claimed':True},
          'summary':{'availableMinor':12500,'reservedMinor':0,'balanceMinor':12500,'pendingMinor':0,'earnedMinor':12500,'paidMinor':0},
          'offers':[]}
    def read_account(route):
        if route.request.method=='GET':route.fulfill(json=data)
        else:route.abort()
    page.route('**/api/partners*',read_account)
    retrieve(page,base,locale,'partners/payouts','[data-partner-payout-form]',folder)
    expect(page.locator('[data-partner-metric=available]')).to_be_visible()
    expect(page.locator('[data-partner-tab=payouts]')).to_have_attribute('aria-selected','true')


def marketplace_preview(page):
    card=page.locator('.shop-card[data-shop-sku="name-necklace"]')
    button=card.locator('[data-market-quick]')
    button.click()
    dialog=page.locator('dialog.market-preview')
    expect(dialog).to_be_visible()
    expect(dialog.locator('h2')).to_have_text(card.locator('h3').inner_text())
    expect(dialog.locator('[data-shop-one-piece]')).to_have_text(card.locator('[data-shop-one-piece]').inner_text())
    expect(dialog.locator('.market-primary')).to_have_attribute('href','#/shop/name-necklace/customise')
    dialog.locator('img').evaluate('img => img.decode()')
    page.keyboard.press('Escape')
    expect(dialog).to_be_hidden()
    expect(button).to_be_focused()


def shopping(browser, base, locale, width, folder, full):
    context=browser.new_context(viewport={'width':width,'height':860},locale='ar-QA' if locale=='ar' else 'en-GB',
        is_mobile=width<700,has_touch=width<700,reduced_motion='reduce' if width<700 else 'no-preference')
    errors=[]
    page=context.new_page()
    page.set_default_timeout(10000)
    page.on('pageerror',lambda err:errors.append(str(err)))
    try:
        retrieve(page,base,locale,'shop','.edition-piece',folder)
        expect(page.locator('.edition-piece')).to_have_count(2)
        page.locator('[data-shop-browse]').click()
        expect(page.locator('#shop-collections')).to_be_focused()
        page.locator('#shop-search').fill('acrylic')
        assert 0 < page.locator('.shop-card').count() < 19
        page.locator('#shop-search').fill('')
        marketplace_preview(page)
        for group in (COLLECTIONS if full else ['decor']):
            retrieve(page,base,locale,'shop/collection/'+group,'.collection-cover h1',folder)
            expect(page.locator('.collection-photo img')).to_be_visible()
            if width>=700:
                photo=page.locator('.collection-photo');photo.hover()
                page.wait_for_function("document.querySelector('.collection-photo').style.getPropertyValue('--photo-x')!==''")
        retrieve(page,base,locale,'shop/wall-piece','.shop-gallery',folder)
        page.locator('[data-shop-gallery-open]').click()
        expect(page.locator('.shop-gallery-dialog')).to_be_visible()
        page.keyboard.press('Escape')
        expect(page.locator('[data-shop-gallery-open]')).to_be_focused()
        if full:
            page.locator('.shop-buy [type=submit]').click()
            expect(page.locator('.shop-buy .shop-status a')).to_be_visible()
            page.locator('.shop-buy .shop-status a').click()
            frame(page,locale,'[data-bag-total]')
            if folder:page.screenshot(path=folder/'bag-filled.jpg',type='jpeg',quality=79)
        for service in (SERVICES if full else ['uv-printing']):
            retrieve(page,base,locale,'service/'+service,'.specimen-copy h1,.atelier h1',folder)
            expect(page.locator('.studio-curtain')).to_have_count(0)
            dest='gifts-faq' if service=='gifts' else 'service-faq'
            page.locator('[data-work-jump="'+dest+'"]').click()
            expect(page.locator('#'+dest)).to_be_focused()
            page.locator('#'+dest+' summary').first.click()
            expect(page.locator('#'+dest+' details[open]')).to_have_count(1)
        for path,ready in (EDITORS.items() if full else [('shop/build-a-box',EDITORS['shop/build-a-box'])]):
            retrieve(page,base,locale,path,ready,folder)
            if path=='builder/keychain':
                page.locator('#message').fill('نور' if locale=='ar' else 'Noor')
                page.locator('[data-work-jump="gift-order"]').click()
                expect(page.locator('#gift-order')).to_be_focused()
                expect(page.locator('#message')).to_have_value('نور' if locale=='ar' else 'Noor')
            if path=='shop/wall-piece/customise':
                menu=page.locator('.studio-menu');menu.locator('summary').click()
                page.keyboard.press('Escape');expect(menu.locator('summary')).to_be_focused()
                assert not menu.evaluate('m=>m.open')
        retrieve(page,base,locale,'contact/decor','#enquiry',folder)
        page.locator('[data-work-jump=enquiry]').click();expect(page.locator('#enquiry')).to_be_focused()
        if full:
            retrieve(page,base,locale,'partners','.partner-access',folder)
            partner_dashboard(page,base,locale,folder)
            local_documents(page,base,locale,folder)
        assert not errors,errors
    finally:context.close()


def run(output):
    harness=runpy.run_path(str(Path(__file__).with_name('tide-quote-flow.py')))
    with harness['local_worker'](0,mail_enabled=False) as base, sync_playwright() as automation:
        browser=automation.chromium.launch(channel='chrome',args=['--enable-unsafe-swiftshader','--use-angle=swiftshader'])
        try:
            for locale,width,full in [('en',1440,True),('ar',390,True),('en',320,False),('ar',768,False)]:
                folder=output/(locale+'-'+str(width)) if output else None
                if folder:folder.mkdir(parents=True,exist_ok=True)
                shopping(browser,base,locale,width,folder,full)
                team=browser.new_context(viewport={'width':width,'height':860},extra_http_headers=harness['HEADERS'],reduced_motion='reduce')
                try:
                    p=team.new_page()
                    for path,ready in [('admin','.admin-filters'),('admin/catalogue','.cat-index'),('admin/partners','.pa-index')]:
                        retrieve(p,base,locale,path,ready,folder)
                        expect(p.locator('.team-sections a[aria-current=page]')).to_have_count(1)
                finally:team.close()
                print(locale,width,'shopping, studio and workspace checks passed',flush=True)
            for locale in ('en','ar'):
                static=browser.new_context(java_script_enabled=False)
                try:
                    page=static.new_page();response=page.goto(base+'/p/wall-piece?lang='+locale)
                    assert response.status==200
                    expect(page.locator('.shared-edition [data-shared-product]')).to_be_visible()
                    assert page.goto(base+'/p/nonexistent-sample-sku?lang='+locale).status==404
                    expect(page.locator('.shared-unavailable a')).to_be_visible()
                finally:static.close()
        finally:browser.close()


if __name__=='__main__':
    cli=argparse.ArgumentParser()
    cli.add_argument('--output',type=Path)
    run(cli.parse_args().output)
