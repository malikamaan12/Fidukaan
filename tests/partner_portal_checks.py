"""Local partner journeys. Run on a fresh account_desks_preview.mjs fixture only."""
import json, sys
from uuid import uuid4
from urllib.parse import urlsplit, parse_qs
from playwright.sync_api import sync_playwright, expect
from account_desks_checks import api, auth, base

def get_account(user):
    status, body = api(user, '/api/partners')
    assert status == 200
    return json.loads(body)

def run(browser):
    errors = []
    def open_page(user, path='/partners', width=390):
        p = browser.new_page(viewport={'width': width, 'height': 845},
            extra_http_headers=auth(user), reduced_motion='reduce', service_workers='block')
        p.route('**/*', lambda r: r.continue_() if r.request.url.startswith((base+'/', 'data:', 'blob:')) else r.abort())
        p.on('pageerror', lambda error: errors.append(str(error)))
        p.set_default_timeout(7500)
        p.goto(base + path, wait_until='domcontentloaded')
        return p
    def fit(p):
        assert p.evaluate('document.documentElement.scrollWidth <= innerWidth+1'), p.url
        assert not errors, errors
    if '--mail-check' in sys.argv:
        assert json.loads(api('admin','/api/admin/partners?view=payoutEmails')[1])['configured']
        assert not json.loads(api('admin','/api/sales?scope=admin&view=products')[1])['paymentsReady']
        payload=dict(action='print-job',id='00000000-0000-4000-8000-000000000083',
                     quoteId='00000000-0000-4000-8000-000000000398',stage='complete',readyDate='',revision=0)
        assert api('admin','/api/admin',payload)[0]==200
    guest = open_page('guest', '/partners?lang=ar#/partners/payouts', 320)
    link = urlsplit(guest.locator('[data-partner-signin]').get_attribute('href'))
    assert link.path == '/signin-with-chatgpt'
    assert parse_qs(link.query)['return_to'] == ['/partners?lang=ar#/partners/payouts']
    fit(guest)
    guest.close()
    assert api('guest','/api/partners')[0] == 401
    assert api('vendor','/api/admin/partners')[0] == 403
    assert api('vendor','/api/admin/payment-settings')[0] == 403
    assert api('vendor','/api/sales?scope=admin')[0] == 403
    admin = open_page('admin','/dashboard/partners',1320)
    g = admin.locator
    expect(g('[data-pa-payout-queue]')).to_be_hidden()
    expect(g('[data-pa-open-count]')).to_have_text('1')
    g('[data-pa-state=pending]').click()
    expect(g('[data-pa-account]')).to_have_count(0)
    expect(g('[data-pa-terms]')).to_have_count(0)
    g('[data-pa-state=pending]').press('Enter')
    expect(g('[data-pa-account]')).to_have_count(3)
    g('[data-pa-view=csv]').click()
    expect(g('[data-pa-csv]')).to_be_visible()
    g('[data-pa-invite-open]').click()
    form = g('[data-pa-invite]')
    form.locator('[name=name]').fill('Invitation example')
    form.locator('[name=email]').fill('invited@example.invalid')
    form.locator('[name=role]').select_option('supplier')
    form.locator('[name=defaultPercent]').fill('8.5')
    form.locator('[type=submit]').click()
    expect(g('[data-pa-name]')).to_have_text('Invitation example')
    admin.context.grant_permissions(['clipboard-read','clipboard-write'],origin=base)
    g('[data-pa-copy]').click()
    expect(g('[data-pa-copied]')).to_have_text('Copied')
    assert admin.evaluate('navigator.clipboard.readText()') == base+'/partners'
    assert not get_account('newcomer')['invitation']
    assert api('newcomer','/api/partners',{'action':'claim'})[0] == 404
    partner = open_page('invited','/partners?lang=ar',320)
    find = partner.locator
    find('[data-partner-claim]').click()
    expect(find('[data-partner-status=active]')).to_be_visible()
    assert get_account('invited')['account']['defaultBps']==850
    find('[data-partner-tab=overview]').press('ArrowLeft')
    expect(find('[data-partner-tab=rates]')).to_be_focused()
    expect(find('[data-partner-rate]').first).to_be_visible()
    fit(partner)
    find('[data-partner-tab=rates]').press('Home')
    find('[data-ref-stage=open]').click()
    expect(find('[data-ref-stage=open]')).to_have_attribute('aria-pressed','true')
    find('.vs-entry').click()
    expect(find('[data-sales=vendor]')).to_be_visible()
    expect(find('[data-vs-results] details').first).to_be_visible()
    fit(partner)
    partner.close()
    applicant = open_page('newcomer')
    application = applicant.locator('[data-partner-apply]')
    application.locator('[name=name]').fill('Sample Partner')
    application.locator('[name=role]').select_option('influencer')
    application.locator('[type=submit]').click()
    expect(applicant.locator('[data-partner-status=pending]')).to_be_visible()
    expect(applicant.locator('[data-partner-copy],.vs-entry')).to_have_count(0)
    g('[data-pa-search]').fill('newcomer')
    expect(g('[data-pa-name]')).to_have_text('Sample Partner')
    terms=g('[data-pa-terms]')
    terms.locator('[name=status]').select_option('active')
    with admin.expect_response(lambda r:r.url==base+'/api/admin/partners' and r.request.method=='POST') as saved:
        terms.locator('[type=submit]').click()
    assert saved.value.ok
    applicant.reload()
    expect(applicant.locator('[data-partner-copy=link]')).to_be_visible()
    assert api('newcomer','/api/sales?scope=vendor')[0]==403
    expect(applicant.locator('.vs-entry')).to_have_count(0)
    fit(applicant)
    applicant.close()
    print('Invitation, claim, application, activation, filters, keyboard, RTL, store and role boundaries passed')
    g('[data-pa-view=queue]').click()
    queue = g('[data-pa-queue-request]').first
    expect(queue).to_be_visible()
    queue.locator('summary').click()
    queue.locator('[data-pa-queue-partner]').click()
    expect(g('[data-pa-name]')).to_contain_text('second')
    expect(g('[data-pa-view=accounts]')).to_have_attribute('aria-pressed','true')
    g('[data-pa-view=queue]').click()
    if not queue.evaluate('(el)=>el.open'):
        queue.locator('summary').click()
    queue.locator('[data-pa-payout-decline] [name=reason]').fill('Fixture only')
    queue.locator('[data-pa-payout-decline] [type=submit]').click()
    expect(g('[data-pa-open-count]')).to_have_text('')
    assert get_account('second')['summary']['availableMinor']==1000
    pay = open_page('second','/partners#/partners/payouts')
    pay.locator('[data-partner-payout-form] [name=amount]').fill('4.50')
    pay.locator('[data-partner-payout-submit]').click()
    expect(pay.locator('[data-partner-payout-status]')).to_have_attribute('data-feedback','confirmed')
    assert get_account('second')['summary']['reservedMinor']==450
    assert api('second','/api/partners',dict(action='requestPayout',amountMinor=551,requestKey=str(uuid4())))[0]==409
    assert get_account('vendor')['summary']['reservedMinor']==0
    g('[data-pa-queue-refresh]').click()
    expect(g('[data-pa-open-count]')).to_have_text('1')
    queue.locator('summary').click()
    queue.locator('[data-pa-payout-approve]').click()
    expect(queue).to_have_attribute('data-status','approved')
    if not queue.evaluate('(el)=>el.open'):
        queue.locator('summary').click()
    queue.locator('[data-pa-payout-pay] [name=reference]').fill('SYNTHETIC-TRANSFER')
    queue.locator('[data-pa-payout-pay] [type=submit]').click()
    expect(g('[data-pa-open-count]')).to_have_text('')
    state=get_account('second')['summary']
    assert (state['reservedMinor'],state['availableMinor'],state['paidMinor'])==(0,550,450)
    if '--mail-check' in sys.argv:
        counts=json.loads(api('admin','/api/admin/partners?view=payoutEmails')[1])['counts']
        assert counts==dict(pending=0,sent=4,failed=0), counts
        print('Verified 4 simulated bilingual receipts and no-method fallback')
    fit(pay)
    pay.close()
    g('[data-pa-view=accounts]').click()
    g('.pa-top a[href="#/admin/market"]').click()
    expect(g('[data-sales=admin]')).to_be_visible()
    expect(g('#staff-bar')).to_be_visible()
    assert urlsplit(admin.url).path=='/dashboard/partners'
    fit(admin)
    admin.close()
    print('Payout rejection, hold, overdraft block, approval, manual settlement and marketplace navigation passed')

if __name__ == '__main__':
    with sync_playwright() as pw:
        browser=pw.chromium.launch()
        run(browser)
        browser.close()
