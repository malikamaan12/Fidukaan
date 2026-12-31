"""Partner passwords. Only use the isolated account_desks_preview.mjs fixture."""
import secrets
from uuid import uuid4
from playwright.sync_api import sync_playwright, expect
from account_desks_checks import auth, base


def run(pw):
    assert base.startswith('http://127.0.0.1:')
    browser = pw.chromium.launch()
    errors = []
    def page(path, who='guest', width=390):
        p = browser.new_page(viewport={'width':width,'height':844}, extra_http_headers=auth(who),
                             reduced_motion='reduce',service_workers='block')
        p.route('**/*',lambda r:r.continue_() if r.request.url.startswith(base+'/') else r.abort())
        p.on('pageerror',lambda error:errors.append(str(error)))
        p.set_default_timeout(7000)
        p.goto(base+path,wait_until='domcontentloaded')
        return p

    def fit(p):
        assert p.evaluate('document.documentElement.scrollWidth <= innerWidth+1')
        assert not errors, errors

    # Chromium handles Secure cookies on trusted loopback origins.
    def call(p,path,data=None):
        from types import SimpleNamespace
        response=p.evaluate("""async ([path,data])=>{
            const r=await fetch(path,data?{method:'POST',headers:{'Content-Type':'application/json','X-Dukaan':'partner'},
                body:JSON.stringify(data)}:{});
            return {status:r.status,ok:r.ok,body:await r.json()}
        }""",[path,data])
        return SimpleNamespace(**response)

    def post(p, path, data, origin=base):
        if origin!=base:
            return p.request.post(base+path,data=data,headers={'Origin':origin,'X-Dukaan':'partner'})
        return call(p,path,data)

    admin_path='/api/admin/partners'
    auth_path='/api/partners/auth'
    portal='/api/partners'
    vendor='/api/sales?scope=vendor&view=products'
    admin=page('/dashboard/partners','admin',1280)
    slug='fixture'+uuid4().hex[:8]
    pw1,pw2,pw3=[secrets.token_urlsafe(18) for i in range(3)]
    username=slug+'.seller'
    admin.locator('[data-pa-invite-open]').click()
    invite=admin.locator('[data-pa-invite]')
    invite.locator('[name=name]').fill(slug)
    invite.locator('[name=email]').fill(slug+'@example.invalid')
    invite.locator('[name=role]').select_option('vendor')
    invite.locator('[type=submit]').click()
    expect(admin.locator('[data-pa-name]')).to_have_text(slug)
    row=call(admin,admin_path+'?search='+slug).body['accounts'][0]
    assert not row['claimed']
    def save(secret):
        admin.locator('.pa-security summary').click()
        form=admin.locator('[data-pa-credentials]')
        form.locator('[name=username]').fill(username)
        form.locator('[name=password]').fill(secret)
        form.locator('[name=confirm]').fill(secret)
        with admin.expect_response(lambda r:r.url==base+admin_path and r.request.method=='POST') as res:
            form.locator('[type=submit]').click()
        assert res.value.ok, res.value.text()
        expect(admin.locator('.pa-claim')).to_contain_text(username)
        expect(admin.locator('.pa-security summary')).to_have_text('Reset partner password')
        expect(form).to_be_hidden()
        fit(admin)

    p=page('/partners')
    sign={'action':'login','username':username,'password':pw1}
    creds={**sign,'action':'credentials','id':row['id'],'version':0}
    assert post(p,portal,creds).status==401
    assert post(p,admin_path,creds).status==403
    assert post(admin,admin_path,{**creds,'password':'short'}).status==400
    assert post(admin,admin_path,{**creds,'username':'Bad User'}).status==400
    assert post(admin,admin_path,creds,'https://example.invalid').status==403
    assert post(p,auth_path,sign,'https://example.invalid').status==403
    save(pw1)
    assert post(admin,admin_path,creds).status==409
    assert post(p,auth_path,{**sign,'password':pw2}).status==401
    assert not call(admin,admin_path+'?id='+row['id']).body['account']['claimed']

    def login(p,secret):
        form=p.locator('[data-partner-login]')
        form.locator('[name=username]').fill(username.upper())
        form.locator('[name=password]').fill(secret)
        reveal=p.locator('[data-partner-reveal]')
        reveal.click()
        expect(form.locator('[name=password]')).to_have_attribute('type','text')
        reveal.click()
        with p.expect_response(lambda r:r.url==base+auth_path) as res:
            form.locator('[name=password]').press('Enter')
        assert res.value.ok, res.value.text()
        expect(p.locator('[data-partner-status=active]')).to_be_visible()
        assert call(p,portal).body['account']['id']==row['id']
        assert call(p,vendor).ok
        cookie=next(c for c in p.context.cookies() if c['name']=='__Host-dukaan-partner')
        assert cookie['httpOnly'] and cookie['secure'] and cookie['sameSite']=='Lax'
        fit(p)
    login(p,pw1)
    assert call(admin,admin_path+'?id='+row['id']).body['account']['claimed']
    assert call(p,admin_path).status==403
    assert call(p,'/api/sales?scope=admin').status==403
    assert call(p,'/api/team').body['user'] is None
    assert post(p,admin_path,creds).status==403
    assert post(p,portal,creds).status==400
    p.reload()
    p.locator('.vs-entry').click()
    expect(p.locator('[data-sales=vendor]')).to_be_visible()
    fit(p)
    print('Admin provisioning, first claim, session, mobile store and access checks passed')
    ar=page('/partners?lang=ar#/partners/payouts',width=320)
    login(ar,pw1)
    expect(ar.locator('[data-partner-tab=payouts]')).to_have_attribute('aria-selected','true')
    ar.locator('[data-partner-tab=profile]').click()
    ar.locator('.partner-security summary').click()
    change=ar.locator('[data-partner-password]')
    change.locator('[name=currentPassword]').fill(pw2)
    change.locator('[name=password]').fill(pw2)
    change.locator('[name=confirm]').fill(pw2)
    change.locator('[type=submit]').click()
    expect(change.locator('[role=alert]')).to_be_visible()
    fit(ar)
    change.locator('[name=currentPassword]').fill(pw1)
    change.locator('[type=submit]').click()
    expect(ar.locator('[data-partner-login]')).to_be_visible()
    assert call(p,portal).status==401
    assert call(p,vendor).status==401
    assert post(p,auth_path,sign).status==401
    login(ar,pw2)
    ar.locator('[data-partner-logout]').click()
    expect(ar.locator('[data-partner-login]')).to_be_visible()
    assert call(ar,portal).status==401
    login(ar,pw2)
    admin.reload()
    admin.locator('[data-pa-search]').fill(slug)
    expect(admin.locator('[data-pa-name]')).to_have_text(slug)
    expect(admin.locator('[data-pa-account]')).to_have_count(1)
    save(pw3)
    assert call(ar,portal).status==401
    assert post(p,auth_path,{**sign,'password':pw2}).status==401
    ar.reload()
    login(ar,pw3)
    print('RTL, password change, wrong password, logout, admin reset and session revocation passed')
    account=call(admin,admin_path+'?id='+row['id']).body['account']
    terms=dict(action='terms',id=account['id'],role=account['role'],expectedRevision=account['revision'],
               defaultBps=account['defaultBps'],status='declined')
    assert post(admin,admin_path,terms).ok
    assert call(ar,portal).status==401
    assert post(ar,auth_path,{**sign,'password':pw3}).status==401
    old=page('/partners','supplier',960)
    old.locator('[data-partner-tab=profile]').click()
    own=old.locator('[data-partner-password]')
    own.locator('[name=username]').fill(username)
    own.locator('[name=password]').fill(pw3)
    own.locator('[name=confirm]').fill(pw3)
    own.locator('[type=submit]').click()
    expect(own.locator('[role=alert]')).to_contain_text('another username')
    own.locator('[name=username]').fill(slug)
    own.locator('[type=submit]').click()
    expect(old.locator('[data-partner-login]')).to_be_visible()
    assert call(old,portal).status==401
    assert post(old,auth_path,{**sign,'username':slug,'password':pw3}).ok
    assert call(old,portal).body['account']['role']=='supplier'
    assert post(old,auth_path,{'action':'logout'}).ok
    assert call(old,portal).status==401
    for i in range(7):
        assert post(p,auth_path,sign).status==401
    assert post(p,auth_path,sign).status==429
    assert not errors, errors
    print('Existing account setup, duplicate login, role retention, logout and throttling passed')
    browser.close()


if __name__=='__main__':
    with sync_playwright() as pw:
        run(pw)
