"""Local integration checks for the in-memory sales fixture only."""
from account_desks_checks import api,auth,base
import json
import uuid
from concurrent.futures import ThreadPoolExecutor
from playwright.sync_api import sync_playwright, expect

def uid():
    return str(uuid.uuid4())

def call(tag, body=None, query='', status=200, scope=None):
    scope=scope or ('admin' if tag=='admin' else 'vendor')
    code,response=api(tag,'/api/sales?scope='+scope+query,body)
    assert code==status,(tag,body,code,response[:300])
    return json.loads(response)

def rows(tag,query='products',scope=None):
    return call(tag,query='&view='+query,scope=scope)['items']

def account(tag):
    return json.loads(api(tag,'/api/partners')[1])

def move(tag,o,state,status=200,**kw):
    if state=='shipped':kw.setdefault('branded',True)
    if state=='approved':kw.setdefault('shipping',0)
    return call(tag,dict(action='transition',id=o['id'],expectedRevision=o['revision'],state=state,**kw),status=status)

def order(tag,oid):
    return rows(tag,'orders&q='+oid)[0]

def verify():
    vendor=account('vendor')
    seller=vendor['account']['id']
    before=vendor['summary']['earnedMinor']
    adminTerms=next(x for x in rows('admin','terms') if x['id']==seller)
    call('admin',dict(action='terms',id=seller,feeBps=1200,expectedRevision=adminTerms['revision']))
    pid=uid()
    sku='FIX-'+pid[:7]
    product=dict(action='product',id=pid,sku=sku,nameEn='Sample desk clock',nameAr='ساعة مكتب',descriptionEn='Small clock',descriptionAr='ساعة صغيرة',price=12000,stock=3,expectedRevision=0)
    call('vendor',product)
    other=dict(product,id=uid(),sku='ALT-'+uid()[:8])
    call('second',other)
    assert call('admin',dict(action='review',brandReviewed=True,id=other['id'],state='approved',expectedRevision=1,feeBps=None),status=409)['error']=='missing_rate'
    call('second',dict(action='archive',id=other['id'],expectedRevision=1))
    assert not rows('second','products&q='+sku)
    assert not rows('vendor','products&q='+sku,'shop')
    call('second',dict(action='stock',id=pid,stock=44,expectedRevision=1),status=409)
    call('vendor',scope='admin',status=403)
    call('vendor',dict(action='stock',id=pid,stock=-1,expectedRevision=1),status=400)
    review=dict(action='review',brandReviewed=True,id=pid,expectedRevision=1,state='approved',feeBps=None)
    call('vendor',review,status=403)
    call('admin',dict(review,state='rejected',review='Include size'))
    call('vendor',dict(product,expectedRevision=2,descriptionEn='10 cm clock'))
    call('admin',dict(review,expectedRevision=3))
    row=rows('vendor','products&q='+sku)[0]
    assert row['stock']==3 and row['fee']==1200
    public=rows('vendor','products&q=Sample%20desk%20clock','shop')[0]
    assert public['seller']=='DUKAAN' and public['sku'].startswith('DK-') and 'storefront' not in public
    assert 'fee' not in public and 'partner_id' not in public
    draft=dict(action='order',productId=pid,requestKey=uid(),unit=12000,quantity=2,expectedRevision=4,
        earning=21120,setup=0,customer='Local buyer',email='member@example.invalid',instructions='Sample',consent=True)
    call('second',draft,status=403)
    call('vendor',draft,scope='shop',status=401)
    call('vendor',dict(draft,earning=25000),status=409)
    call('vendor',dict(draft,quantity=0),status=400)
    def race(d):
        return api('vendor','/api/sales?scope=vendor',d)
    with ThreadPoolExecutor(2) as pool:
        both=list(pool.map(race,[draft,dict(draft,requestKey=uid())]))
    assert sorted(x[0] for x in both)==[200,409],both
    winner=next(i for i,result in enumerate(both) if result[0]==200)
    oid=json.loads(both[winner][1])['id']
    if winner==0:
        assert call('vendor',draft)['id']==oid
    assert rows('vendor','products&q='+sku)[0]['stock']==1
    first=order('vendor',oid)
    assert not rows('second','orders&q='+oid)
    move('second',first,'cancelled',403,reason='forbidden')
    move('vendor',first,'cancelled',403,reason='forbidden')
    move('admin',first,'cancelled',reason='Test cancellation')
    move('admin',first,'cancelled',409,reason='duplicate')
    assert rows('vendor','products&q='+sku)[0]['stock']==3
    call('admin',dict(review,expectedRevision=6,feeBps=1500))
    place=dict(draft,requestKey=uid(),earning=20400,expectedRevision=7)
    sale=call('vendor',place)['id']
    assert call('vendor',place)['id']==sale
    o=order('admin',sale)
    move('vendor',o,'approved',403)
    move('admin',o,'paid',409,reference=uid(),confirmed=True)
    move('admin',o,'approved')
    o=order('admin',sale)
    move('vendor',o,'paid',403,reference=uid(),confirmed=True)
    move('admin',o,'paid',400,reference=uid())
    assert account('vendor')['summary']['earnedMinor']==before
    payment=uid()
    call('admin',dict(review,expectedRevision=8,feeBps=2500))
    call('member',dict(action='checkout',id=sale,method='tap'),scope='shop')
    move('admin',o,'paid')
    move('admin',o,'paid',409,reference=payment,confirmed=True)
    assert account('vendor')['summary']['earnedMinor']==before+20400
    for state in ('preparing','shipped','completed'):
        move('vendor',order('vendor',sale),state,403)
        move('admin',order('admin',sale),state)
    assert len(call('admin',query='&view=events&id='+sale)['items'])==6
    call('vendor',dict(action='archive',id=pid,expectedRevision=9))
    assert not rows('vendor','products&q='+sku,'shop')
    rate=dict(action='offer',id=seller,sku='alpine-glow-led-shell',kind='percent',value=750,
        expectedRevision=account('vendor')['account']['revision'])
    assert api('admin','/api/admin/partners',rate)[0]==200
    listing=rows('vendor','catalogue&q=alpine')[0]
    assert listing['profitMinor']==1313 and rows('supplier','catalogue&q=alpine')[0]['profitMinor']==875
    resale=dict(draft,requestKey=uid(),sku=listing['sku'],productId=None,unit=17500,setup=2000,earning=2626)
    oid=call('vendor',resale)['id']
    assert order('admin',oid)['source']=='resale'
    move('admin',order('admin',oid),'approved')
    move('admin',order('admin',oid),'paid',400,reference=payment,confirmed=True)
    call('member',dict(action='checkout',id=oid,method='tap'),scope='shop')
    move('admin',order('admin',oid),'paid')
    move('vendor',order('vendor',oid),'preparing',403)
    for state in ('preparing','shipped','completed'):
        move('admin',order('admin',oid),state)
    assert account('vendor')['summary']['earnedMinor']==before+20400+2626
    assert not rows('second','contacts&q=member')
    assert len(rows('admin','contacts&q=member'))==1
    directory=json.loads(api('admin','/api/admin',{'action':'customers','search':'member'})[1])
    assert directory['items'][0]['orders']>=3
    assert api('admin','/api/admin/partners',dict(rate,value=500,expectedRevision=account('vendor')['account']['revision']))[0]==200
    print('Seller approval, stock concurrency, cancellation, privacy, split rates, payment and fulfilment passed',flush=True)


def walkthrough(browser,lang,w,h):
    ar=lang=='ar'
    sku=('UI-'+lang+'-'+uid()[:6]).upper()
    buyer=sku.lower()+'@example.invalid'
    errors=[]
    def visit(role,route):
        p=browser.new_page(viewport={'width':w,'height':h},is_mobile=w<500,has_touch=w<500,
            extra_http_headers=auth(role),reduced_motion='reduce',service_workers='block')
        p.set_default_timeout(4000)
        p.on('pageerror',lambda e:errors.append(str(e)))
        p.route('**/*',lambda r:r.continue_() if r.request.url.startswith((base+'/','data:','blob:')) else r.abort())
        if role=='member':
            p.context.add_cookies([dict(name='dukaan_member',value='1'*64,url=base)])
        p.goto(base+'/site/?lang='+lang+'#/'+route,wait_until='domcontentloaded')
        ready(p)
        assert p.locator('html').evaluate('e=>getComputedStyle(e).direction')==('rtl' if ar else 'ltr')
        return p
    def ready(p):
        expect(p.locator('[data-sales]')).to_have_attribute('aria-busy','false')
        assert p.evaluate('document.documentElement.scrollWidth<=innerWidth+1')
    def tab(p,key):
        p.locator('[data-sales] nav [data-vs="'+key+'"]').click()
        ready(p)
    def search(p,q):
        field=p.locator('[data-vs-search] [name=q]')
        field.fill(q)
        field.press('Enter')
        ready(p)
    def card(p,key=sku):
        return p.locator('.vs article').filter(has_text=key).first
    def fill(f,**fields):
        for k,v in fields.items():
            f.locator('[name="'+k+'"]').fill(v)
    def submit(p,f):
        assert p.evaluate('document.documentElement.scrollWidth<=innerWidth+1')
        with p.expect_response(lambda r:'/api/sales?' in r.url and r.request.method=='POST') as r:
            f.locator('button[type=submit]').click()
        assert r.value.ok,r.value.text()
        ready(p)
        if r.value.json().get('simulated'):
            expect(p.locator('[data-vs-message]')).to_contain_text('محاكاة' if ar else 'simulation')
        else:
            expect(p.locator('[data-vs-message]')).to_contain_text('تم الحفظ' if ar else 'Saved')
        return r.value.json()
    vendor=visit('vendor','partners/store')
    vendor.locator('[data-vs-results]>details>summary').click()
    f=vendor.locator('[data-vs-results]>details [data-write=product]')
    fill(f,sku=sku,price='٨٠٫٥' if ar else '80.50',nameEn='Travel case',nameAr='حافظة سفر',
        descriptionEn='Case\nSize S',descriptionAr='حافظة\nصغيرة',stock='٤' if ar else '4')
    submit(vendor,f)
    c=card(vendor)
    c.locator('summary').first.click()
    f=c.locator('[data-write=product]')
    fill(f,nameEn='Travel case XL',nameAr='حافظة سفر كبيرة')
    submit(vendor,f)
    c.locator('summary').first.click()
    f=c.locator('[data-write=stock]')
    fill(f,stock='٥' if ar else '5')
    submit(vendor,f)
    staff=visit('admin','admin/market')
    staff.locator('[data-filter=pending][data-vs=products]').click()
    ready(staff)
    expect(staff.locator('[data-vs-search] [name=status]')).to_have_value('pending')
    search(staff,sku)
    c=card(staff)
    c.locator('summary').first.click()
    f=c.locator('[data-write=review]')
    f.locator('[name=state]').select_option('approved')
    f.locator('[name=brandReviewed]').check()
    fill(f,feeBps='١٢٫٥' if ar else '12.5')
    submit(staff,f)
    expect(c).to_have_count(0)
    tab(staff,'products')
    search(staff,sku)
    c.locator('[data-vs=events]').click()
    expect(c.locator('[data-log] p')).to_have_count(4)
    member=visit('member','shop/dukaan/collection')
    public_id='DK-'+rows('vendor','products&q='+sku)[0]['id'][:8].upper()
    search(member,public_id)
    c=card(member,public_id)
    expect(c.locator('h2')).to_have_text('حافظة سفر كبيرة' if ar else 'Travel case XL')
    c.locator('summary').click()
    f=c.locator('[data-write=order]')
    fill(f,customer='شخص تجريبي' if ar else 'Test buyer',quantity='٢' if ar else '2',instructions='QA\nOnly')
    f.locator('[name=consent]').check()
    oid=submit(member,f)['id']
    expect(card(member,oid)).to_be_visible()
    assert rows('vendor','products&q='+sku)[0]['stock']==3
    assert call('second')['counts']['pending']==0
    assert call('vendor')['counts']['pending']>=1
    o=order('admin',oid)
    assert o['earning']==14088 and o['unit']==8050 and o['quantity']==2
    staff.goto(base+'/site/?lang='+lang+'#/admin/market/orders/'+oid)
    expect(staff.locator('[data-vs-search] [name=q]')).to_have_value(oid)
    ready(staff)
    c=card(staff,oid)
    fill(c.locator('[data-write=transition]').first,shipping='١٥' if ar else '15')
    submit(staff,c.locator('[data-write=transition]').first)
    f=c.locator('[data-write=transition]').first
    tab(member,'orders')
    submit(member,card(member,oid).locator('[data-write=checkout]').first)
    submit(staff,f)
    tab(vendor,'orders')
    assert not card(vendor,oid).locator('[data-write=transition]').count()
    assert 'member@example.invalid' not in card(vendor,oid).inner_text()
    for state in ('preparing','shipped','completed'):
        f=card(staff,oid).locator('[data-write=transition]').first
        if state=='shipped':f.locator('[name=branded]').check()
        assert submit(staff,f)['state']==state
    tab(vendor,'contacts')
    vendor.locator('[data-vs-results]>details>summary').click()
    f=vendor.locator('[data-write=contact]')
    fill(f,customer='عميل تجريبي' if ar else 'Sample customer',email=buyer)
    f.locator('[name=consent]').check()
    submit(vendor,f)
    card(vendor,buyer).locator('[data-vs=use]').click()
    ready(vendor)
    search(vendor,'alpine')
    c=vendor.locator('.vs article').first
    url=c.locator('[data-referral]').get_attribute('href')
    assert url.startswith(base+'/'+lang+'/') and 'ref=DUK-0000000001' in url,url
    vendor.evaluate("Object.defineProperty(navigator,'clipboard',{value:{writeText:async url=>{window.localCopy=url}}})")
    c.locator('[data-vs=copy]').click()
    assert vendor.evaluate('window.localCopy')==url
    # Follow the real local referral URL in the buyer session, without submitting a quote.
    member.goto(url,wait_until='domcontentloaded')
    member.wait_for_function("sessionStorage.getItem('dukaan-partner-ref')==='DUK-0000000001'")
    c.locator('summary').click()
    f=c.locator('[data-write=order]')
    expect(f.locator('[name=email]')).to_have_value(buyer)
    fill(f,quantity='٢' if ar else '2',instructions='نموذج' if ar else 'Test design')
    output=f.locator('output').inner_text().translate(str.maketrans('٠١٢٣٤٥٦٧٨٩','0123456789'))
    assert '370' in output,output
    f.locator('[name=consent]').check()
    resale=submit(vendor,f)['id']
    assert order('admin',resale)['source']=='resale'
    assert not card(vendor,resale).locator('[data-write=transition]').count()
    assert not errors,errors
    for p in (vendor,member,staff):
        p.context.close()
    print('Vendor, admin, buyer and resale UI passed',lang,w,h,flush=True)

def rate_checks(browser):
    for lang,w in [('en',1366),('ar',320)]:
        p=browser.new_page(viewport={'width':w,'height':800},extra_http_headers=auth('admin'),service_workers='block',reduced_motion='reduce')
        p.set_default_timeout(5000)
        p.route('**/*',lambda r:r.continue_() if r.request.url.startswith((base+'/','data:','blob:')) else r.abort())
        p.goto(base+'/site/?lang='+lang+'#/admin/partners/vendors',wait_until='domcontentloaded')
        g=p.locator
        g('[data-pa-search]').fill('second')
        expect(g('[data-pa-account]')).to_have_count(1)
        g('[data-pa-account]').click()
        expect(g('[data-pa-name]')).to_contain_text('second')
        g('[data-pa-offer-search]').fill('alpine')
        expect(g('[data-pa-sku]')).to_have_value('alpine-glow-led-shell')
        f=g('[data-pa-offer]')
        f.locator('[name=kind]').select_option('percent')
        f.locator('[name=value]').fill('٦٫٥' if lang=='ar' else '7.75')
        with p.expect_response(lambda r:r.url==base+'/api/admin/partners' and r.request.method=='POST') as sent:
            f.locator('[type=submit]').click()
        assert sent.value.ok,sent.value.text()
        rate=650 if lang=='ar' else 775
        assert rows('second','catalogue&q=alpine')[0]['rule']['value']==rate
        p.goto(base+'/site/?lang='+lang+'#/admin/market',wait_until='domcontentloaded')
        g('.vs nav [data-vs=terms]').click()
        f=g('.vs article').filter(has_text='second').locator('[data-write=terms]')
        f.locator('[name=feeBps]').fill('١١' if lang=='ar' else '10')
        with p.expect_response(lambda r:'/api/sales?' in r.url and r.request.method=='POST') as sent:
            f.locator('[type=submit]').click()
        assert sent.value.ok
        assert next(x for x in rows('admin','terms') if 'second' in x['name'])['fee_bps']==(1100 if lang=='ar' else 1000)
        assert rows('second','catalogue&q=alpine')[0]['rule']['value']==rate
        p.context.close()
        print(lang,'Independent product and seller commission editors passed')

if __name__=='__main__':
    verify()
    with sync_playwright() as pw:
        browser=pw.chromium.launch()
        for lang in ('en','ar'):
            for w,h in ((1366,880),(320,568),(393,852)):
                walkthrough(browser,lang,w,h)
        rate_checks(browser)
        browser.close()
