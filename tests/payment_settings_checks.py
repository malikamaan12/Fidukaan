"""Isolated local payment settings checks. Start account_desks_preview.mjs without --demo."""
from dukaan_payments_checks import sale, pay, check
from vendor_sales_checks import call, order, uid
from account_desks_checks import auth, base, api
from playwright.sync_api import sync_playwright, expect
import re
import json

path='/api/admin/payment-settings'
route='#/admin/market/settings'
iban='QA80TEST000000000000000000001'
methods=('tap','iban','fawran','qr')

def config():
    status,data=api('admin',path)
    assert status==200 and 'SECRET' not in data and 'sk_live' not in data
    return json.loads(data)

def published():
    shop=call('member',scope='shop')['methods']
    status,data=api('member','/api/quote-access',dict(action='view',token='9'*64))
    assert status==200 and json.loads(data)['quote']['methods']==shop
    return shop

def open_page(browser,lang,w,h,tag='admin'):
    p=browser.new_page(viewport=dict(width=w,height=h),extra_http_headers=auth(tag),is_mobile=w<500,
        has_touch=w<500,service_workers='block',reduced_motion='reduce')
    p.route('**/*',lambda r:r.continue_() if r.request.url.startswith((base+'/','data:','blob:')) else r.abort())
    p.set_default_timeout(4500)
    p.on('dialog',lambda d:d.accept())
    p.goto(base+'/'+lang+route,wait_until='domcontentloaded')
    if tag=='admin':expect(p.locator('[data-payment-form]')).to_be_visible()
    return p

def fit(p):
    assert p.evaluate("document.documentElement.scrollWidth<=innerWidth+1")
    assert p.evaluate("""()=>[...document.querySelectorAll('[data-payment-form] :is(input,button,img)')].every(e=>{
      const r=e.getBoundingClientRect();return !e.checkVisibility()||r.left>=-1&&r.right<=innerWidth+1})""")

def submit(p,status=200):
    fit(p)
    with p.expect_response(lambda r:r.url==base+path and r.request.method=='POST') as response:
        p.locator('[data-payment-form] button[type=submit]').click()
    r=response.value
    assert r.status==status,(r.status,r.text()[:200])
    if status==200:expect(p.locator('[data-feedback]')).not_to_be_empty()
    return r.json()

def exercise(browser,lang,w,h):
    p=open_page(browser,lang,w,h)
    ar=lang=='ar'
    g=p.locator
    assert p.evaluate('document.documentElement.dir')==('rtl' if ar else 'ltr')
    expect(g('[role=switch]')).to_have_count(4)
    fit(p)
    p.add_style_tag(content='html{font-size:150%!important}')
    fit(p)
    beneficiary=('حساب تجريبي ' if ar else 'Test only ')+uid()[:8]
    g('[name=beneficiary]').fill(beneficiary)
    g('[name=iban]').fill('QA00INVALID')
    assert submit(p,400)['error']=='invalid_iban'
    g('[name=iban]').fill(iban[:8]+' '+iban[8:])
    g('[name=fawran]').fill('٠٠٠٠ ٠٠٠١' if ar else '0000 0001')
    g('[name=enable_tap]').press('Space')
    result=submit(p)
    assert not result['enabled']['tap'] and result['fawran']=='+97400000001' and result['iban']==iban
    p.reload(wait_until='domcontentloaded')
    expect(g('[name=beneficiary]')).to_have_value(beneficiary)
    assert published()['beneficiary']==beneficiary and not published()['tap']
    g('[name=enable_tap]').check()
    for k in ['iban','fawran','qr']:g('[name=enable_'+k+']').uncheck()
    submit(p)
    assert set(published())=={'tap','revision'}
    for k in ['iban','fawran','qr']:g('[name=enable_'+k+']').check()
    submit(p)
    assert all(published()[k] for k in methods)
    g('[name=beneficiary]').fill('Discard')
    g('[data-discard]').click()
    expect(g('[name=beneficiary]')).to_have_value(beneficiary)
    fit(p)
    p.context.close()
    print(lang,w,'settings, validation, keyboard toggle, discard, reload, orders and quotes passed',flush=True)

def images(browser):
    p=open_page(browser,'ar',320,568)
    other=open_page(browser,'en',1366,880)
    old=config()
    g=p.locator
    img=g('[data-preview] img')
    img.evaluate('e=>e.decode()')
    png=img.screenshot()
    upload=g('[name=qr]')
    upload.set_input_files(dict(name='fixture.png',mimeType='image/png',buffer=png))
    expect(img).to_have_attribute('src',re.compile('^blob:'))
    saved=submit(p)
    url=saved['qr']
    assert url.startswith('/api/payment-qr?id=')
    assert p.request.get(base+url).body()==png
    assert published()['qr']==url
    other.locator('[name=beneficiary]').fill('Stale override')
    assert submit(other,409)['error']=='revision_conflict'
    other.locator('[data-discard]').click()
    expect(other.locator('[name=beneficiary]')).to_have_value(saved['beneficiary'])
    assert config()['revision']==old['revision']+1
    g('[name=enable_qr]').uncheck()
    submit(p)
    guest=browser.new_page()
    assert guest.request.get(base+url).status==404
    assert p.request.get(base+url).status==200
    g('[name=enable_qr]').check()
    submit(p)
    assert guest.request.get(base+url).body()==png
    upload.set_input_files(dict(name='new.png',mimeType='image/png',buffer=png))
    updated=submit(p)
    assert updated['qr']!=url and p.request.get(base+url).status==404
    g('[data-clear-qr]').click()
    submit(p)
    assert 'qr' not in published() and not config()['qr']
    assert p.request.get(base+updated['qr']).status==404
    g('[name=enable_qr]').check()
    assert submit(p,400)['error']=='missing_qr'
    upload.set_input_files(dict(name='new.png',mimeType='image/png',buffer=png))
    submit(p)
    for tab in (p,guest,other):tab.context.close()
    print('QR upload, replacement, removal, visibility and stale settings guard passed',flush=True)

def buyer_view(browser,oid,available):
    for lang,w in [('ar',320),('en',393)]:
        p=browser.new_page(viewport={'width':w,'height':760},is_mobile=True,has_touch=True,service_workers='block',reduced_motion='reduce')
        p.set_default_timeout(4500)
        p.context.add_cookies([dict(name='dukaan_member',value='1'*64,url=base)])
        p.route('**/*',lambda r:r.continue_() if r.request.url.startswith((base+'/','data:','blob:')) else r.abort())
        p.goto(base+'/'+lang+'#/shop/dukaan/orders',wait_until='domcontentloaded')
        card=p.locator('.vs article').filter(has_text=oid)
        expect(card).to_be_visible()
        for host in ('order','quote'):
            target=card
            if host=='quote':
                p.goto(base+'/site/quote.html#'+'9'*64,wait_until='domcontentloaded')
                target=p.locator('#content')
                expect(target.locator('.notice')).to_be_visible()
                if lang=='ar':p.locator('#language').click()
            expect(target.locator('[data-write=checkout]')).to_have_count(4 if available else 0)
            if available:
                target.locator('details').filter(has=p.locator('[value=iban]')).locator('summary').click()
                expect(target).to_contain_text(iban)
                target.locator('details').filter(has=p.locator('[value=qr]')).locator('summary').click()
                target.locator('img.dukaan-qr').evaluate('e=>e.decode()')
            else:
                expect(target).not_to_contain_text(iban)
        p.context.close()
    print('Buyer order and accepted quote method visibility',available,flush=True)

def boundaries(browser):
    for tag in ['vendor','member','second']:
        assert api(tag,path)[0]==403
    p=open_page(browser,'en',393,852)
    data=config()
    def send(tag,origin,body,binary=None):
        parts={'settings':json.dumps(body)}
        if binary:parts['qr']=dict(name='image.png',mimeType='image/png',buffer=binary)
        return p.request.post(base+path,headers={**auth(tag),'Origin':origin},multipart=parts)
    assert send('vendor',base,data).status==403
    assert send('admin','https://example.invalid',data).status==403
    assert send('admin',base,data,b'bad file').status==400
    assert send('admin',base,data,bytes(1048577)).status==413
    assert send('admin',base,dict(data,beneficiary='')).status==400
    assert send('admin',base,dict(data,fawran='42')).status==400
    assert config()['revision']==data['revision']
    oid=sale()
    pay(oid,'fawran',uid())
    active=sale()
    pay(active,'tap')
    new=sale()
    for k in methods:p.locator('[name=enable_'+k+']').uncheck()
    submit(p)
    assert not any(published().get(k) for k in methods)
    buyer_view(browser,new,False)
    for k in methods:assert pay(new,k,uid(),503)['error']=='gateway_unavailable'
    check(oid)
    assert order('admin',oid)['state']=='paid'
    from vendor_sales_checks import move
    move('admin',order('admin',active),'paid')
    for k in methods:p.locator('[name=enable_'+k+']').check()
    submit(p)
    buyer_view(browser,new,True)
    assert call('member',dict(action='checkout',id=new,method='iban',reference=uid(),settingsRevision=data['revision']),scope='shop',status=409)['error']=='settings_changed'
    assert all(published()[k] for k in methods)
    p.context.close()
    print('Permissions, input validation, all disabled, in-flight payments and stale checkout passed',flush=True)

if __name__=='__main__':
    with sync_playwright() as pw:
        browser=pw.chromium.launch()
        for lang in ('en','ar'):
            for w,h in ((1366,880),(320,568),(393,852)):
                exercise(browser,lang,w,h)
        images(browser)
        boundaries(browser)
        browser.close()
