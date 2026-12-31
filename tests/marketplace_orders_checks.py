"""Offline only. Run with the in-memory account_desks_preview.mjs test fixture."""
from vendor_sales_checks import base, auth, uid, call, order, rows, move, account
from playwright.sync_api import sync_playwright, expect
import json
from concurrent.futures import ThreadPoolExecutor
from account_desks_checks import api

def credit(oid,lines,shipping=0,status=200,tag='admin',ref=None):
    return call(tag,dict(action='refund',id=oid,expectedRevision=order('admin',oid)['revision'],
        reference=ref or uid(),confirmed=True,reason='Fixture only',shipping=shipping,
        lines=[dict(amount=a,setup=s,restock=r) for a,s,r in lines]),status=status)

def resales():
    offers=rows('supplier','catalogue')
    first=rows('supplier','catalogue&q=alpine')[0]
    other=next(o for o in offers if o['sku']!=first['sku'] and o['profitMinor']>0)
    items=[dict(sku=o['sku'],unit=o['retailMinor'],quantity=2,setup=o['setupMinor'],earning=o['profitMinor']*2) for o in [first,other]]
    data=dict(action='order',requestKey=uid(),lines=items,customer='Synthetic',email='member@example.invalid',instructions='Test only',consent=True)
    call('supplier',dict(data,lines=items*2),status=400)
    call('supplier',dict(data,lines=[items[0],dict(items[1],unit=1)]),status=409)
    initial=account('supplier')['summary']['earnedMinor']
    oid=call('supplier',data)['id']
    assert order('admin',oid)['earning']==sum(v['earning'] for v in items)
    move('admin',order('admin',oid),'approved',400,shipping=-1)
    move('admin',order('admin',oid),'approved',shipping=1999)
    credit(oid,[(1,0,0),(0,0,0)],status=409)
    call('member',dict(action='checkout',method='tap',id=oid),scope='shop')
    move('admin',order('admin',oid),'paid')
    def earned():
        return account('supplier')['summary']['earnedMinor']-initial
    assert earned()==sum(v['earning'] for v in items)
    empty=(0,0,0)
    credit(oid,[empty,empty],shipping=2000,status=400)
    credit(oid,[empty,empty],shipping=1999,status=403,tag='supplier')
    ref=uid()
    assert credit(oid,[(0,first['setupMinor'],0),empty],shipping=1999,ref=ref)['reversed']==0
    assert earned()==sum(v['earning'] for v in items)
    credit(oid,[(100,0,0),empty],ref=ref,status=409)
    credit(oid,[(100,0,1),empty],status=400)
    credit(oid,[(2*first['retailMinor']+1,0,0),empty],status=400)
    # Two distinct external references race against the very same revision.
    rev=order('admin',oid)['revision']
    def run(_):
        body=dict(action='refund',id=oid,expectedRevision=rev,reference=uid(),confirmed=True,reason='Concurrent partial',
            shipping=0,lines=[dict(amount=a,setup=0,restock=0) for a in (333,0)])
        return api('admin','/api/sales?scope=admin',body)[0]
    with ThreadPoolExecutor(max_workers=2) as workers:
        assert sorted(workers.map(run,range(2)))==[200,409]
    assert earned()==sum(v['earning'] for v in items)-17
    credit(oid,[(first['retailMinor']-333,0,0),empty])
    assert earned()==first['profitMinor']+items[1]['earning']
    assert credit(oid,[(first['retailMinor'],0,0),(2*other['retailMinor'],other['setupMinor'],0)])['full']
    assert earned()==0 and order('admin',oid)['state']=='refunded'
    credit(oid,[empty,empty],status=409)
    print('Multi-SKU resale, setup, shipping, partial rounding, duplicate and full refunds passed',flush=True)

def product(sku,price=5000):
    return dict(action='product',id=uid(),sku=sku,nameEn='Fixture '+sku,nameAr='نموذج '+sku,descriptionEn='Local only',
        descriptionAr='تجربة محلية',price=price,stock=4,expectedRevision=0)

def edit(tag,sku):
    return rows(tag,'products&q='+sku)[0]

def approve(tag,sku,fee=1250):
    p=edit(tag,sku)
    call('admin',dict(action='review',brandReviewed=True,id=p['id'],state='approved',expectedRevision=p['revision'],feeBps=fee))

def seller_guards():
    skus=['GUARD-'+uid()[:8] for _ in range(3)]
    for i,sku in enumerate(skus):
        tag='vendor' if i<2 else 'second'
        call(tag,product(sku))
        approve(tag,sku)
    def item(sku):
        p=edit('admin',sku)
        return dict(productId=p['id'],expectedRevision=p['revision'],unit=p['price'],quantity=2,setup=0,earning=8750)
    a,b,c=map(item,skus)
    d=dict(action='order',requestKey=uid(),customer='Local test',email='guard@example.invalid',instructions='Only QA',consent=True)
    call('vendor',dict(d,lines=[a,c]),status=403)
    call('vendor',dict(d,lines=[a,a]),status=400)
    call('vendor',dict(d,lines=[a,dict(b,quantity=6,earning=26250)]),status=409)
    assert edit('vendor',skus[0])['stock']==4
    oid=call('vendor',dict(d,lines=[a,b]))['id']
    assert [edit('vendor',s)['stock'] for s in skus[:2]]==[2,2]
    move('admin',order('admin',oid),'cancelled',reason='Synthetic cancellation')
    assert [edit('vendor',s)['stock'] for s in skus[:2]]==[4,4]
    print('Cross-owner, duplicate, oversell, atomic reservation and cancellation passed',flush=True)

def exercise(browser,lang,w,h):
    ar=lang=='ar'
    sku='PIC-'+uid()[:7].upper()
    extra='MORE-'+uid()[:7].upper()
    errors=[]
    def visit(tag,route):
        p=browser.new_page(viewport={'width':w,'height':h},is_mobile=w<500,has_touch=w<500,
            extra_http_headers=auth(tag),service_workers='block',reduced_motion='reduce')
        p.set_default_timeout(5000)
        p.on('pageerror',lambda e:errors.append(str(e)))
        p.route('**/*',lambda r:r.continue_() if r.request.url.startswith((base+'/','data:','blob:')) else r.abort())
        if tag=='member':
            p.context.add_cookies([dict(name='dukaan_member',value='1'*64,url=base)])
        p.goto(base+'/site/?lang='+lang+'#/'+route,wait_until='domcontentloaded')
        ready(p)
        return p
    def ready(p):
        expect(p.locator('[data-sales]')).to_have_attribute('aria-busy','false')
        assert p.evaluate('document.documentElement.dir')==('rtl' if ar else 'ltr')
        fit(p)
    def fit(p):
        assert p.evaluate('document.documentElement.scrollWidth<=innerWidth+1'),(p.url,w,p.evaluate('document.documentElement.scrollWidth'))
    def fill(f,**values):
        for k,v in values.items():
            f.locator('[name="'+k+'"]').fill(str(v))
    def card(p,key):
        return p.locator('.vs article').filter(has_text=key).first
    def submit(p,f,status=200):
        fit(p)
        with p.expect_response(lambda r:'/api/sales?' in r.url and r.request.method=='POST') as sent:
            f.locator('button[type=submit]').click()
        assert sent.value.status==status,(sent.value.status,sent.value.text()[:200])
        ready(p)
        return sent.value.json()
    vendor=visit('vendor','partners/store')
    vendor.locator('[data-vs-results]>details>summary').click()
    f=vendor.locator('[data-vs-results]>details [data-write=product]')
    fill(f,sku=sku,price='٨٠' if ar else '80',stock=4,nameEn='Sample tray',nameAr='صينية تجريبية',
         descriptionEn='Synthetic data',descriptionAr='بيانات تجريبية')
    photos=f.locator('[name=photos]')
    invalid=dict(name='fake.png',mimeType='image/png',buffer=b'not an image')
    photos.set_input_files(invalid)
    assert submit(vendor,f,400)['error']=='invalid_photo'
    png=vendor.screenshot(clip={'x':0,'y':0,'width':24,'height':24})
    photos.set_input_files([dict(invalid,name=n,buffer=png) for n in ('a.png','b.png')])
    expect(f.locator('[data-preview] img')).to_have_count(2)
    submit(vendor,f)
    data=edit('vendor',sku)
    ids=json.loads(data['photos'])
    assert len(ids)==2
    image=base+'/api/sales?scope=shop&photo='+ids[0]
    assert vendor.request.get(image).status==404
    assert vendor.request.get(image.replace('scope=shop','scope=vendor')).body()==png
    assert vendor.request.get(image.replace('scope=shop','scope=vendor'),headers=auth('second')).status==404
    call('vendor',product(extra))
    approve('vendor',extra,2000)
    approve('vendor',sku)
    assert vendor.request.get(image).body()==png
    buyer=visit('member','shop/dukaan/collection')
    c=card(buyer,'DK-'+data['id'][:8].upper())
    c.locator('summary').click()
    f=c.locator('[data-write=order]')
    fill(f,quantity='٢' if ar else '2',customer='عميل' if ar else 'Test',instructions='Sample only')
    f.locator('[data-vs=more]').click()
    opts=f.locator('[data-options]')
    expect(opts).to_be_visible()
    idx=opts.locator('option').filter(has_text='DK-'+edit('vendor',extra)['id'][:8].upper()).first.get_attribute('value')
    opts.select_option(idx)
    f.locator('[data-vs=append]').click()
    fill(f,extra='١' if ar else '1')
    f.locator('[name=consent]').check()
    digits=str.maketrans('٠١٢٣٤٥٦٧٨٩','0123456789')
    assert '210' in f.locator('output').inner_text().translate(digits)
    oid=submit(buyer,f)['id']
    expect(card(buyer,oid).locator('.vs-line')).to_have_count(2)
    staff=visit('admin','admin/market/orders/'+oid)
    c=card(staff,oid)
    f=c.locator('[data-write=transition]').first
    fill(f,shipping='١٥٫٥' if ar else '15.50')
    assert '225' in f.locator('output').inner_text().translate(digits)
    submit(staff,f)
    assert order('admin',oid)['shipping']==1550
    before=account('vendor')['summary']['earnedMinor']
    buyer.locator('[data-vs=refresh]').click()
    ready(buyer)
    submit(buyer,card(buyer,oid).locator('[data-write=checkout]').first)
    submit(staff,f)
    assert account('vendor')['summary']['earnedMinor']==before+18000
    def record(full):
        c.locator('summary').click()
        refund=c.locator('[data-write=refund]')
        if full:refund.locator('[data-vs=full]').click()
        else:fill(refund,amount0='٨٠' if ar else '80',restock0='١' if ar else '1',shipping='٥' if ar else '5')
        fill(refund,reference=uid(),reason='مرتجع' if ar else 'Returned')
        refund.locator('[name=confirmed]').check()
        fit(staff)
        return submit(staff,refund)
    result=record(False)
    assert result['amount']==8500 and result['reversed']==7000
    assert account('vendor')['summary']['earnedMinor']==before+11000
    assert edit('vendor',sku)['stock']==3 and edit('vendor',extra)['stock']==3
    result=record(True)
    assert result['amount']==14050 and result['reversed']==11000 and result['full']
    assert account('vendor')['summary']['earnedMinor']==before
    buyer.locator('[data-vs=refresh]').click()
    ready(buyer)
    expect(card(buyer,oid)).to_contain_text('مسترد بالكامل' if ar else 'Refunded')
    vendor.locator('[data-vs=refresh]').click()
    ready(vendor)
    c=card(vendor,sku)
    c.locator('summary').first.click()
    f=c.locator('[data-write=product]')
    f.locator('[name=remove]').first.check()
    submit(vendor,f)
    assert vendor.request.get(image).status==404
    assert json.loads(edit('vendor',sku)['photos'])==ids[1:]
    assert not errors,errors
    for p in (vendor,buyer,staff):p.context.close()
    print('Images, multi-product checkout, shipping, refund ledger, restock passed',lang,w,flush=True)

if __name__=='__main__':
    held='00000000-0000-4000-8000-00000000038e'
    assert credit(held,[(10000,0,0)],status=409)['error']=='payout_hold'
    assert order('admin',held)['lines'][0]['refunded']==0
    assert account('second')['summary']['reservedMinor']==1000
    print('Legacy single item and payout hold passed')
    resales()
    seller_guards()
    with sync_playwright() as pw:
        browser=pw.chromium.launch()
        for lang in ('en','ar'):
            for w,h in ((1366,880),(320,568),(393,852)):
                exercise(browser,lang,w,h)
        browser.close()
