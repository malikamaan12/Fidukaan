"""Run against tests/account_desks_preview.mjs. No emails, quotes or files."""
from playwright.sync_api import sync_playwright, expect
import json
import urllib.request
import urllib.error
import os
base='http://127.0.0.1:'+str(int(os.environ.get('DUKAAN_QA_PORT','5176')))
def auth(tag):
 return {'oai-authenticated-user-id':tag,'oai-authenticated-user-email':tag+'@example.invalid'}
def api(tag,path,data=None):
 try:
  f=urllib.request.urlopen(urllib.request.Request(base+path,headers={**auth(tag),'Content-Type':'application/json','Origin':base},data=json.dumps(data).encode() if data else None))
 except urllib.error.HTTPError as e:f=e
 return f.status,f.read().decode()


def boundary_checks():
    customers = {'action':'customers'}
    assert api('vendor','/api/admin',customers)[0] == 403
    assert api('vendor','/api/admin/partners')[0] == 403
    assert api('admin','/api/admin',{**customers,'group':'unknown'})[0] == 400
    assert api('admin','/api/admin',{**customers,'page':-1})[0] == 400
    def records(**query):
        status,text = api('admin','/api/admin',{**customers,**query})
        assert status == 200
        return json.loads(text)
    assert records()['total']==31
    assert records(group='members')['total']==2
    assert records(group='guests')['total']==29
    assert records(tests=True)['total']==1
    assert records(group='referred')['total']==30
    assert records(contact='member@example.invalid')['total']==2
    row=records(contact='member@example.invalid')['items'][0]
    plan={'action':'workflow','id':row['id'],'priority':'normal','assignedTo':'Test team',
          'nextAction':'Check mock record','followUpOn':'','isTest':False,'expectedRevision':row['revision'] or 0}
    assert api('vendor','/api/admin',plan)[0]==403
    assert api('admin','/api/admin',plan)[0]==200
    assert api('admin','/api/admin',plan)[0]==409
    status, data = api('vendor','/api/partners')
    assert status==200 and 'Sample customer' not in data and 'member@example.invalid' not in data
    account=json.loads(data)
    assert account['summary']['byStage']=={'open':27,'declined':3}
    assert api('vendor','/api/partners?refState=invalid')[0]==400
    other=json.loads(api('second','/api/partners?id='+account['account']['id'])[1])
    assert other['account']['id']!=account['account']['id'] and other['referrals']['total']==2
    accounts=json.loads(api('admin','/api/admin/partners?role=vendor')[1])
    assert accounts['summary']=={'active':3} and accounts['roleSummary']=={'active':2}
    print('Directory, access boundaries and referral counts passed',flush=True)


def exercise(browser,lang,w,h):
    errors=[]
    def start(tag,route):
        p=browser.new_page(viewport={'width':w,'height':h},is_mobile=w<500,has_touch=w<500,
            extra_http_headers=auth(tag),service_workers='block',reduced_motion='reduce')
        p.route('**/*',lambda r:r.continue_() if r.request.url.startswith((base+'/','data:','blob:')) else r.abort())
        p.on('pageerror',lambda e: errors.append(str(e)))
        p.set_default_timeout(6000)
        p.goto(base+'/site/?lang='+lang+'#/'+route,wait_until='domcontentloaded')
        return p
    def fit():
        assert p.evaluate('document.documentElement.dir')==('rtl' if lang=='ar' else 'ltr')
        assert p.evaluate('document.documentElement.scrollWidth<=innerWidth+1'),(p.url,w,lang)
        assert not errors,errors
    p=start('admin','admin/customers')
    g=p.locator
    expect(g('.customer-row')).to_have_count(20)
    fit()
    p.route(base+'/api/admin',lambda route:route.fulfill(status=503,body='{}'),times=1)
    g('.customer-filters button[type=submit]').click()
    expect(g('.customer-row')).to_have_count(0)
    g('[data-results] button').click()
    expect(g('.customer-row')).to_have_count(20)
    g('[data-step="1"]').click()
    expect(g('.customer-row')).to_have_count(11)
    search=g('.customer-filters input')
    search.fill('missing address')
    search.press('Enter')
    expect(g('.customer-row')).to_have_count(0)
    expect(g('[data-results]')).to_contain_text('لا يوجد عملاء مطابقون' if lang=='ar' else 'No matching customers')
    search.fill('member@example.invalid')
    search.press('Enter')
    expect(g('.customer-row')).to_have_count(1)
    g('.customer-row').press('Enter')
    expect(g('.customer-case')).to_have_count(2)
    g('.customer-case summary').first.click()
    plan=g('[data-followup-form]').first
    assigned='فريق' if lang=='ar' else 'Demo studio'
    plan.locator('[name=assignedTo]').fill(assigned)
    plan.locator('[name=followUpOn]').fill('2025-01-02')
    plan.locator('[name=priority]').select_option('urgent')
    with p.expect_response(lambda r:r.url==base+'/api/admin') as sent:
        plan.locator('[type=submit]').click()
    assert sent.value.ok
    expect(plan.locator('[data-followup-message]')).to_contain_text('حفظ' if lang=='ar' else 'saved')
    fit()
    g('[data-return]').click()
    g('.customer-row').click()
    expect(g('[data-followup-form] [name=assignedTo]').first).to_have_value(assigned)
    assert json.loads(api('admin','/api/admin',{'action':'customers','group':'due'})[1])['total']==1
    g('.desk-links a[href="#/admin/partners/vendors"]').first.click()
    expect(g('[data-pa-role-filter]')).to_have_value('vendor')
    expect(g('[data-pa-account]')).to_have_count(2)
    expect(g('[data-pa-terms]')).to_be_visible()
    fit()
    g('[data-pa-search]').fill('second')
    expect(g('[data-pa-account]')).to_have_count(1)
    g('[data-pa-account]').click()
    expect(g('[data-pa-name]')).to_contain_text('second')
    terms=g('[data-pa-terms]')
    for state in ['paused','active']:
        terms.locator('[name=status]').select_option(state)
        previous=terms.get_attribute('data-revision')
        with p.expect_response(lambda r:r.url==base+'/api/admin/partners' and r.request.method=='POST') as changed:
            terms.locator('button[type=submit]').click()
        assert changed.value.ok,changed.value.text()
        expect(terms).not_to_have_attribute('data-revision',previous)
        assert json.loads(api('second','/api/partners')[1])['account']['status']==state
    p.close()
    p=start('vendor','partners')
    g=p.locator
    expect(g('[data-partner-tab=overview]')).to_have_attribute('aria-selected','true')
    fit()
    g('[data-ref-stage=declined]').click()
    expect(g('[data-partner-referral]')).to_have_count(3)
    g('[data-ref-stage=open]').click()
    expect(g('[data-partner-referral]')).to_have_count(25)
    g('[data-partner-direction=next]').click()
    expect(g('[data-partner-referral]')).to_have_count(2)
    g('[data-partner-referral] summary').first.click()
    fit()
    g('[data-partner-tab=rates]').click()
    g('[data-partner-rate-search]').fill('no-such-product-0000')
    expect(g('.partner-rate-table')).to_have_count(0)
    g('[data-partner-rate-search]').fill('alpine')
    expect(g('.partner-rate-table')).to_be_visible()
    fit()
    g('[data-partner-tab=entries]').click()
    expect(g('.partner-empty')).to_be_visible()
    g('[data-partner-tab=payouts]').click()
    expect(g('[data-partner-payout-refresh]')).to_be_visible()
    expect(g('[data-partner-body]')).to_have_attribute('aria-busy','false')
    fit()
    g('[data-partner-tab=profile]').click()
    profile=g('[data-partner-profile]')
    profile.locator('[name=company]').fill('Example studio '+lang+str(w))
    with p.expect_response(lambda r:r.url==base+'/api/partners' and r.request.method=='POST') as saved:
        profile.locator('button[type=submit]').click()
    assert saved.value.ok
    expect(g('.partner-identity')).to_contain_text('Example studio '+lang+str(w))
    fit()
    p.close()
    print(lang,w,'customer follow-up, vendor management, referrals and profile passed',flush=True)


if __name__=='__main__':
    boundary_checks()
    with sync_playwright() as pw:
        browser=pw.chromium.launch()
        for lang in ['en','ar']:
            for w,h in [(1366,880),(320,568),(393,852)]:
                exercise(browser,lang,w,h)
        browser.close()
