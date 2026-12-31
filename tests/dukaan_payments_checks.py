"""Uses only the synthetic checkout fixture with all Worker traffic intercepted."""
from marketplace_orders_checks import *
from concurrent.futures import ThreadPoolExecutor
from account_desks_checks import api

def sale(price=2900,approve_order=True):
    sku='PRIVATE-'+uid()[:8]
    row=product(sku,price)
    row.update(nameEn='DUKAAN tray',nameAr='صينية دكان')
    call('vendor',row)
    call('admin',dict(action='review',id=row['id'],state='approved',feeBps=1000,expectedRevision=1),status=400)
    approve('vendor',sku,1000)
    d=dict(action='order',productId=row['id'],expectedRevision=2,unit=price,setup=0,quantity=1,
        requestKey=uid(),customer='Buyer',instructions='Private address',consent=True)
    oid=call('member',d,scope='shop')['id']
    internal=order('vendor',oid)
    assert all(key not in internal for key in ('customer','email','instructions'))
    public=rows('member','orders&q='+oid,'shop')[0]
    assert all(k not in public for k in ('source','rule','product_id','partner_id','earning','sku','payment_ref'))
    assert public['seller']=='DUKAAN' and sku not in json.dumps(public)
    assert not rows('member','orders&q='+sku,'shop')
    assert not rows('member','products&q='+sku,'shop')
    if approve_order:move('admin',order('admin',oid),'approved',shipping=0)
    return oid

def pay(oid,method,reference='',status=200):
    return call('member',dict(action='checkout',id=oid,method=method,reference=reference),scope='shop',status=status)

def check(oid,decision='approve',tag='admin',status=200,amount=2900):
    return call(tag,dict(action='reviewTransfer',attempt=order('admin',oid)['attempt'],
        confirmed=True,amount=amount,decision=decision),status=status)

def boundaries():
    before=account('vendor')['summary']['earnedMinor']
    oid=sale(approve_order=False)
    pay(oid,'iban','TEST-123',409)
    move('admin',order('admin',oid),'approved')
    move('admin',order('admin',oid),'paid',400,reference='FAKE',confirmed=True)
    move('admin',order('admin',oid),'paid',409)
    call('vendor',dict(action='checkout',id=oid,method='tap'),status=403)
    pay(oid,'iban','TEST-REJECT')
    check(oid,tag='vendor',status=403)
    move('admin',order('admin',oid),'paid',409)
    move('admin',order('admin',oid),'cancelled',409,reason='Must review first')
    check(oid,amount=2800,status=400)
    check(oid,'reject')
    assert not order('admin',oid)['method']
    for amount in range(101,107):
        pending=sale(amount)
        pay(pending,'tap')
        move('admin',order('admin',pending),'paid',409)
        assert order('admin',pending)['state']=='approved'
    assert account('vendor')['summary']['earnedMinor']==before
    ref=uid()
    pay(oid,'fawran',ref)
    attempt=order('admin',oid)['attempt']
    def race(_):
        return api('admin','/api/sales?scope=admin',dict(action='reviewTransfer',attempt=attempt,
                   confirmed=True,amount=2900,decision='approve'))[0]
    with ThreadPoolExecutor(2) as pool:
        assert sorted(pool.map(race,range(2)))==[200,409]
    assert account('vendor')['summary']['earnedMinor']==before+2610
    duplicate=sale()
    pay(duplicate,'qr',ref)
    check(duplicate,status=409)
    assert order('admin',duplicate)['state']=='approved'
    move('vendor',order('vendor',oid),'preparing',403)
    move('admin',order('admin',oid),'preparing')
    move('admin',order('admin',oid),'shipped',400,branded=False)
    move('admin',order('admin',oid),'shipped')
    print('Privacy, admin-only, brand checks, transfer rejection, duplicate and concurrent approval, gateway mismatches passed',flush=True)

def ui(browser,lang,width,method):
    oid=sale()
    def page(tag,path):
        p=browser.new_page(viewport=dict(width=width,height=568 if width==320 else 860),is_mobile=width<500,
            has_touch=width<500,extra_http_headers=auth(tag),service_workers='block',reduced_motion='reduce')
        p.set_default_timeout(5000)
        p.route('**/*',lambda r:r.continue_() if r.request.url.startswith((base+'/','data:','blob:')) else r.abort())
        if tag=='member':p.context.add_cookies([dict(name='dukaan_member',value='1'*64,url=base)])
        p.goto(base+'/site/?lang='+lang+'#/'+path,wait_until='domcontentloaded')
        ready(p)
        return p
    def ready(p):
        expect(p.locator('[data-sales]')).to_have_attribute('aria-busy','false')
        assert p.evaluate("document.documentElement.scrollWidth<=innerWidth+1")
    def send(p,f):
        ready(p)
        with p.expect_response(lambda r:'/api/sales?' in r.url and r.request.method=='POST') as sent:
            f.locator('[type=submit]').click()
        assert sent.value.ok,sent.value.text()
        ready(p)
    p=page('member','shop/dukaan/orders')
    card=p.locator('.vs article').filter(has_text=oid)
    assert 'supplier' not in p.locator('.vs').inner_text().lower() and 'بائع' not in p.locator('.vs').inner_text()
    d=card.locator('details').filter(has=p.locator('[name=method][value='+method+']'))
    d.locator('summary').click()
    if method=='qr':
        expect(d.locator('img')).to_be_visible()
        d.locator('img').evaluate('e=>e.decode()')
    ref='LOCAL-'+uid()[:8]
    d.locator('[name=reference]').fill(ref)
    send(p,d.locator('form'))
    assert order('admin',oid)['state']=='approved'
    a=page('admin','admin/market')
    a.locator('nav [data-vs=payments]').click()
    ready(a)
    review=a.locator('article').filter(has_text=ref).locator('[data-write=reviewTransfer]')
    review.locator('[name=decision]').select_option('approve')
    review.locator('[name=amount]').fill('٢٩' if lang=='ar' else '29')
    review.locator('[name=confirmed]').check()
    send(a,review)
    assert order('admin',oid)['state']=='paid'
    p.locator('[data-vs=refresh]').click()
    ready(p)
    expect(card).to_contain_text('مدفوع' if lang=='ar' else 'Paid')
    for tab in [p,a]:tab.context.close()
    print(lang,width,method,'buyer reference and admin receipt passed',flush=True)

def approved_quote(browser):
    qid='00000000-0000-4000-8000-000000000398'
    payload=dict(action='print-job',id='00000000-0000-4000-8000-000000000083',quoteId=qid,stage='complete',readyDate='',revision=0)
    assert api('admin','/api/admin',payload)[0]==402
    p=browser.new_page(viewport={'width':320,'height':568},is_mobile=True,has_touch=True,service_workers='block')
    p.set_default_timeout(4500)
    p.route('**/*',lambda r:r.continue_() if r.request.url.startswith((base+'/','data:','blob:')) else r.abort())
    p.goto(base+'/site/quote.html#'+'9'*64,wait_until='domcontentloaded')
    expect(p.locator('.dukaan-pay')).to_be_visible()
    p.locator('#language').click()
    f=p.locator('.dukaan-pay details').filter(has=p.locator('[value=iban]'))
    f.locator('summary').click()
    ref='TEST-'+uid()
    f.locator('[name=reference]').fill(ref)
    f.locator('button').click()
    expect(p.locator('.dukaan-pay')).to_have_count(0)
    row=rows('admin','payments&q='+ref)[0]
    assert row['total']==4500 and row['purchase']=='quote-'+qid
    assert api('admin','/api/admin',payload)[0]==402
    call('admin',dict(action='reviewTransfer',attempt=row['attempt'],amount=4500,confirmed=True,decision='approve'))
    assert api('admin','/api/admin',payload)[0]==200
    p.context.close()
    print('Accepted local quote, transfer and print completion gate passed',flush=True)

if __name__=='__main__':
    boundaries()
    with sync_playwright() as pw:
        browser=pw.chromium.launch()
        for lang in ('en','ar'):
            for method,w in [('fawran',320),('iban',1366),('qr',393)]:
                ui(browser,lang,w,method)
        approved_quote(browser)
        browser.close()
