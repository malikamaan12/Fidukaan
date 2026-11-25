"""Exercise partner applications, referral checkout and payouts on the isolated Worker and mailbox."""
import json
import re
from urllib.parse import urlsplit
from uuid import uuid4

from playwright.sync_api import expect

from catalogue_admin_checks import products, save
from fresh_quote_checks import age_sample, fixture_database
from quote_revision_checks import respond
from storefront_checks import money


MEMBER = '/api/partners'
STAFF = '/api/admin/partners'


def identity(tag):
    return {'oai-authenticated-user-id':'sample-' + tag, 'oai-authenticated-user-email':tag + '@example.invalid'}


def post(api, base, path, data, ok=(200, 201)):
    response = api.post(base + path, data=data)
    assert response.status in ok, (path, data.get('action'), response.status, response.text())
    return response


def own(api, base):
    response = api.get(base + MEMBER)
    assert response.ok, response.text()
    return response.json()


def staff_detail(api, base, account_id):
    response = api.get(base + STAFF + '?id=' + account_id)
    assert response.ok, response.text()
    return response.json()


def send_form(page, form, base, endpoint):
    with page.expect_response(lambda r: r.url == base + endpoint and r.request.method == 'POST') as sent:
        form.locator('[type=submit]').click()
    assert sent.value.ok, (sent.value.status, sent.value.text())
    return sent.value


def apply(browser, base, language, role, locale, auth):
    with browser.new_context(extra_http_headers=auth, reduced_motion='reduce',
                             viewport={'width':390 if locale == 'ar' else 1280, 'height':850}) as member:
        page = member.new_page()
        page.goto(base + '/site/#/partners')
        language(page, locale)
        form = page.locator('[data-partner-apply]')
        profile = {'role':role, 'name':'شريك تجريبي' if locale == 'ar' else 'Sample partner',
                   'company':'Doha sample workshop', 'phone':'+97400000000', 'website':'https://studio.example.invalid',
                   'locale':locale, 'payoutMethod':'contact', 'payoutContact':auth['oai-authenticated-user-email']}
        for field, value in profile.items():
            control = form.locator('[name=' + field + ']')
            if field in ('role', 'locale', 'payoutMethod'):
                control.select_option(value)
            else:
                control.fill(value)
        send_form(page, form, base, MEMBER)
        result = own(member.request, base)
        assert result['account']['status'] == 'pending' and result['account']['role'] == role
        assert not result['offers'] and result['summary']['balanceMinor'] == 0
        assert page.evaluate('document.documentElement.scrollWidth <= innerWidth + 1')
        return result['account'], profile


def change(api, base, account, action, **fields):
    current = staff_detail(api, base, account)['account']
    return post(api, base, STAFF, dict(action=action, id=account, expectedRevision=current['revision'], **fields))


def attrib_checkout(browser, base, language, locale, code, sku, *, box=False, share_url=None):
    with browser.new_context(reduced_motion='reduce') as context:
        page = context.new_page()
        page.goto(share_url or base + '/site/?ref=' + code + '#/shop/' + ('build-a-box' if box else sku))
        language(page, locale)
        if box:
            page.locator('[data-box-filter=gifts]').click()
            page.locator('[data-box-add="' + sku + '"]').click()
            expect(page.locator('[data-box-line]')).to_have_count(1)
            form = page.locator('[data-box-quote]')
        else:
            buy = page.locator('.shop-buy')
            buy.locator('[name=quantity]').fill('2')
            buy.locator('[type=submit]').click()
            page.locator('.shop-status a').click()
            form = page.locator('.bag-checkout')
        expect(form.locator('[name=partnerCode]')).to_have_value(code)
        form.locator('[name=name]').fill('عميل تجريبي' if locale == 'ar' else 'Sample customer')
        form.locator('[name=email]').fill('partner-customer-' + uuid4().hex[:10] + '@example.invalid')
        page.evaluate("""() => {
            const send = window.fetch;
            window.fetch = (url, opts) => {
                if (url === '/api/enquiries' && opts?.body instanceof FormData)
                    window.submittedPartnerFixture = Object.fromEntries(opts.body);
                return send(url, opts);
            };
        }""")
        with page.expect_response(lambda r:r.url == base + '/api/enquiries' and r.request.method == 'POST') as created:
            form.locator('button[type=submit]').click()
        assert created.value.status == 201, created.value.text()
        payload = page.evaluate('window.submittedPartnerFixture')
        assert payload['partnerCode'] == code
        assert ('giftBox' in json.loads(payload['design'])['quoteScope']) == box
        return created.value.json()['id'], payload


def issue(owner, base, messages, enquiry, locale):
    record = owner.request.get(base + '/api/admin?id=' + enquiry).json()['serviceQuote']
    items = [{'description':row['labels'][locale], 'quantity':row['quantity'], 'price':row['price']} for row in record['items']]
    quote = post(owner.request, base, '/api/admin', {'action':'quote', 'id':enquiry, 'items':items, 'language':locale}).json()['id']
    result = owner.request.post(base + '/api/quote-send', data={'enquiryId':enquiry, 'quoteId':quote})
    assert result.ok, result.text()
    mail = messages['quote/' + quote]
    assert mail['to'].endswith('@example.invalid')
    url = re.search(re.escape(base) + r'/site/quote\.html#[a-f0-9]{64}', mail['text']).group()
    return quote, url


def approve(customer, base, link, locale, code):
    page = customer.new_page()
    page.goto(link)
    expect(page.locator('html')).to_have_attribute('lang', locale)
    expect(page.locator('body')).not_to_contain_text(code)
    page.locator('#approve').click()
    quote = respond(page, base)
    assert quote['status'] == 'accepted' and quote['currency'] == 'QAR'
    payload = json.dumps(quote)
    private = [code, '"partnerId"', '"partnerCode"', '"partnerTerms"', '"partner_id"', '"partner_terms"',
               '"defaultBps"', '"payoutContact"', '"partnerEstimateMinor"']
    assert all(key not in payload for key in private)
    page.close()


def balance(api, base, *, pending=0, earned=0, paid=0):
    values = own(api, base)['summary']
    assert [values[k] for k in ('pendingMinor','earnedMinor','paidMinor','balanceMinor')] == [pending,earned,paid,earned-paid], values


def check_rate(api, base, sku, kind, value, profit, overridden):
    offer = next(o for o in own(api, base)['offers'] if o['sku'] == sku)
    assert offer['rule'] == {'kind':kind,'value':value} and offer['overridden'] == overridden
    assert offer['profitMinor'] == profit and offer['netMinor'] == offer['retailMinor'] - profit


def clone_referral(api, base, template, code, fail=False):
    response = api.post(base + '/api/enquiries', multipart={
        **template, 'requestKey':str(uuid4()), 'partnerCode':code, 'email':'ref-' + uuid4().hex[:7] + '@example.invalid'
    })
    if fail:
        assert response.status == 400 and response.json()['field'] == 'partnerCode' and response.json()['reason'] == 'partner_code', response.text()
        return None
    assert response.status == 201, response.text()
    return response.json()['id']


def open_staff(page, base, language, locale, account):
    page.goto(base + '/site/#/admin/partners')
    page.reload()
    language(page, locale)
    page.locator('[data-pa-search]').fill(account['email'])
    page.locator('[data-pa-account="' + account['id'] + '"]').click()


def confirm_sale(account_id, enquiry_id, quote_id, quantity, unit_minor):
    return {'action':'confirm', 'id':account_id, 'enquiryId':enquiry_id, 'quoteId':quote_id,
            'lines':[{'quantity':quantity, 'unitMinor':unit_minor}]}


def simultaneous_entries(page, payloads):
    return page.evaluate("""data => Promise.all(data.map(async body => {
        const r = await fetch('/api/admin/partners', {
            method: 'POST', headers: {'content-type':'application/json'}, body: JSON.stringify(body)
        });
        return {status:r.status, data:await r.json()};
    }))""", payloads)


def check_partner_accounts(browser, base, messages, language, headers, artifacts=None, state=None):
    assert urlsplit(base).hostname in ('127.0.0.1', 'localhost', '::1') and state is not None
    database = fixture_database(state)
    key = uuid4().hex[:8]
    account = profile = None
    main_auth = identity('vendor-en-' + key)
    invite_auth = identity('invite-' + key)
    initial_mail = set(messages)
    with browser.new_context(extra_http_headers=headers, reduced_motion='reduce') as owner, \
            browser.new_context(reduced_motion='reduce') as public, \
            browser.new_context(extra_http_headers=main_auth, reduced_motion='reduce') as member, \
            browser.new_context(extra_http_headers=invite_auth, reduced_motion='reduce') as invited:
        guest = public.new_page()
        for locale in ('en','ar'):
            guest.goto(base + '/site/#/partners')
            language(guest, locale)
            signin = guest.locator('[data-partner-signin]')
            expect(signin).to_be_visible()
            expect(signin).to_have_attribute('href', re.compile('signin-with-chatgpt'))
            expect(signin).to_have_attribute('target','_top')
        assert public.request.get(base + MEMBER).status == 401
        post(public.request, base, MEMBER, {'action':'claim'}, ok=(401,))
        assert member.request.get(base + STAFF).status == 403
        for role in ('influencer','vendor','supplier'):
            for locale in ('en','ar'):
                auth = identity(role + '-' + locale + '-' + key)
                candidate, fields = apply(browser, base, language, role, locale, auth)
                if auth == main_auth:
                    account, profile = candidate, fields
        assert account and profile
        aid = account['id']
        code = account['code']
        assert re.fullmatch(r'DUK-[0-9A-F]{10}', code)

        post(member.request, base, MEMBER, {'action':'profile', 'profile':{**profile, 'company':'Revised studio'},
                                          'expectedRevision':account['revision']})
        post(member.request, base, MEMBER, {'action':'profile', 'profile':profile,
                                          'expectedRevision':account['revision']}, ok=(409,))
        assert own(member.request, base)['account']['company'] == 'Revised studio'
        post(member.request, base, STAFF, {'action':'terms','id':aid}, ok=(403,))
        assert set(messages) == initial_mail
        invite_data = {'action':'invite','email':invite_auth['oai-authenticated-user-email'], 'name':'عضو مدعو',
                       'role':'supplier','defaultBps':1500}
        iid = post(owner.request, base, STAFF, invite_data).json()['id']
        assert set(messages) == initial_mail, 'Preapproval should stay inside the studio.'
        with browser.new_context(extra_http_headers=identity('uninvited-' + key)) as stranger:
            post(stranger.request, base, MEMBER, {'action':'claim','id':iid}, ok=(404,))
        invited_page = invited.new_page()
        invited_page.goto(base + '/site/#/partners')
        language(invited_page,'ar')
        with invited_page.expect_response(lambda r:r.url == base + MEMBER and r.request.method == 'POST') as claimed:
            invited_page.locator('[data-partner-claim]').click()
        assert claimed.value.ok, claimed.value.text()
        other = own(invited.request, base)['account']
        assert other['id'] == iid and other['status'] == 'active' and other['claimed']
        other_code = other['code']
        staff = owner.new_page()
        open_staff(staff, base, language, 'en', account)
        terms = staff.locator('[data-pa-terms]')
        terms.locator('[name=status]').select_option('active')
        terms.locator('[name=defaultPercent]').fill('20')
        send_form(staff, terms, base, STAFF)
        assert own(member.request, base)['account']['defaultBps'] == 2000
        sample = {'sku':'partner-coaster-' + key,'template':'maple-coaster','active':True,
                  'name':['Bay coaster','قاعدة الخليج'],'description':['Sample maple coaster.','قاعدة كوب من القيقب.'],
                  'unit':25,'setup':55}
        result = save(owner.request, base, sample, None)
        assert result.ok, result.text()
        sku = sample['sku']
        check_rate(member.request, base, sku, 'percent', 2000, 500, False)
        open_staff(staff, base, language, 'en', account)
        offer = staff.locator('[data-pa-offer]')
        staff.locator('[data-pa-offer-search]').fill(sku)
        staff.locator('[data-pa-sku]').select_option(sku)
        offer.locator('[name=kind]').select_option('net')
        offer.locator('[name=value]').fill('20')
        send_form(staff, offer, base, STAFF)
        change(owner.request, base, aid, 'offer', sku='gift-keyring', kind='percent', value=1500)
        check_rate(member.request, base, sku, 'net', 2000, 500, True)
        check_rate(member.request, base, 'gift-keyring', 'percent', 1500, 450, True)
        portal = member.new_page()
        portal.goto(base + '/site/#/partners')
        language(portal,'en')
        expect(portal.locator('[data-partner-code]')).to_contain_text(code)
        portal.locator('[data-partner-tab=rates]').click()
        portal.locator('[data-partner-rate-search]').fill(sku)
        row = portal.locator('[data-partner-rate="' + sku + '"]')
        expect(row).to_be_visible()
        expect(portal.locator('[data-partner-shop-link]')).to_have_attribute('href', re.compile(r'\?ref=' + code + r'#/shop$'))
        shared = row.locator('[data-partner-product-link]').evaluate('link => link.href')
        assert shared == base + '/site/?ref=' + code + '#/shop/' + sku
        bag, payload = attrib_checkout(browser, base, language, 'en', code, sku, share_url=shared)
        box, _ = attrib_checkout(browser, base, language, 'ar', code, 'gift-keyring', box=True)
        # A new rate must not leak into either referral created before the change.
        change(owner.request, base, aid, 'offer', sku=sku, kind='net', value=2400)
        change(owner.request, base, aid, 'offer', sku='gift-keyring', kind='inherit', value=0)
        check_rate(member.request, base, 'gift-keyring', 'percent', 2000, 600, False)
        clone_referral(public.request, base, payload, 'DUK-0000000000', fail=True)
        alternative = clone_referral(public.request, base, payload, other_code)
        assert own(invited.request, base)['summary']['referralCount'] == 1
        member_data = own(member.request, base)
        assert member_data['summary']['referralCount'] == 2
        frozen = {r['id']: r for r in member_data['referrals']['items']}
        assert frozen[bag]['lines'][0]['rule'] == {'kind':'net','value':2000} and frozen[bag]['estimatedMinor'] == 1000
        assert frozen[box]['lines'][0]['rule'] == {'kind':'percent','value':1500} and frozen[box]['estimatedMinor'] == 450
        assert alternative not in frozen
        assert bag not in json.dumps(own(invited.request, base)['referrals'])
        cross = invited.request.get(base + MEMBER + '?id=' + aid)
        if cross.ok:
            assert cross.json()['account']['id'] == iid and bag not in cross.text()
        else:
            assert cross.status in (400, 403, 404)

        bag_id, bag_url = issue(owner, base, messages, bag, 'en')
        box_id, box_url = issue(owner, base, messages, box, 'ar')
        bag_sale = confirm_sale(aid, bag, bag_id, 2, 2500)
        box_sale = confirm_sale(aid, box, box_id, 1, 3000)
        post(owner.request, base, STAFF, bag_sale, ok=(400,409,422))
        balance(member.request, base)
        approve(public, base, bag_url, 'en', code)
        post(owner.request, base, STAFF, confirm_sale(aid, bag, bag_id, 3, 2500), ok=(400,))
        balance(member.request, base, pending=1000)
        approve(public, base, box_url, 'ar', code)
        balance(member.request, base, pending=1450)

        for decision in ('decline','expire'):
            enquiry = clone_referral(public.request, base, payload, code)
            quote_id, url = issue(owner, base, messages, enquiry, 'en')
            if decision == 'expire':
                age_sample(database, enquiry, quote_id)
                post(public.request, base, '/api/quote-access', {'action':'approve','token':urlsplit(url).fragment}, ok=(410,))
            else:
                post(public.request, base, '/api/quote-access', {'action':'decline','token':urlsplit(url).fragment})
            post(owner.request, base, STAFF, confirm_sale(aid, enquiry, quote_id, 2, 2500), ok=(400,409,422))
            referral = next(r for r in own(member.request, base)['referrals']['items'] if r['id'] == enquiry)
            assert referral['status'] == ('declined' if decision == 'decline' else 'expired') and referral['earnedMinor'] is None
            balance(member.request, base, pending=1450)
        open_staff(staff, base, language, 'ar', account)
        staff.locator('[data-pa-referral="' + bag + '"] summary').click()
        receipt = staff.locator('[data-pa-confirm="' + bag + '"]')
        receipt.locator('[name=quantity]').fill('2')
        receipt.locator('[name=unit]').fill('25')
        receipt.locator('[name=paymentConfirmed]').check()
        send_form(staff, receipt, base, STAFF)
        balance(member.request, base, pending=450, earned=1000)
        post(owner.request, base, STAFF, bag_sale, ok=(200,201,409))
        same_sale = simultaneous_entries(staff, [box_sale, box_sale])
        assert sorted(x['status'] for x in same_sale) == [200, 201], same_sale
        assert same_sale[0]['data']['id'] == same_sale[1]['data']['id']
        balance(member.request, base, earned=1450)
        open_staff(staff, base, language, 'en', account)
        payout = staff.locator('[data-pa-payout]')
        payout.locator('[name=amount]').fill('4.50')
        payout.locator('[name=reference]').fill('STUDIO-SAMPLE-' + key)
        paid = send_form(staff, payout, base, STAFF)
        paid_payload = paid.request.post_data_json
        post(owner.request, base, STAFF, paid_payload)
        post(owner.request, base, STAFF, {**paid_payload,'amountMinor':451}, ok=(409,))
        balance(member.request, base, earned=1450, paid=450)
        post(owner.request, base, STAFF, {**paid_payload,'amountMinor':1001,'reference':'OVER-' + key,
                                         'requestKey':str(uuid4())}, ok=(400,409,422))
        balance(member.request, base, earned=1450, paid=450)
        balance(invited.request, base)
        assert own(invited.request, base)['entries']['total'] == 0
        assert own(member.request, base)['entries']['total'] == 3
        portal.reload()
        language(portal, 'ar')
        expect(portal.locator('[data-partner-metric=balance]')).to_be_visible()
        assert money(portal.locator('[data-partner-metric=balance]').inner_text()) == 10
        portal.locator('[data-partner-tab=entries]').click()
        expect(portal.locator('[data-partner-entry]')).to_have_count(3)
        portal.locator('[data-partner-tab=referrals]').click()
        expect(portal.locator('[data-partner-referral="' + bag + '"]')).to_be_visible()
        expect(portal.locator('[data-partner-referral="' + alternative + '"]')).to_have_count(0)
        if artifacts:
            for locale, width in [('en', 1360), ('ar', 390)]:
                portal.set_viewport_size({'width':width, 'height':850})
                language(portal, locale)
                portal.locator('[data-partner-tab=entries]').click()
                expect(portal.locator('[data-partner-entry]')).to_have_count(3)
                assert money(portal.locator('[data-partner-metric=earned]').inner_text()) == 14.50
                assert portal.evaluate('document.documentElement.scrollWidth <= innerWidth + 1')
                portal.evaluate('document.fonts.ready')
                portal.screenshot(path=artifacts / ('partner-dashboard-' + locale + '.png'),
                                  animations='disabled', full_page=True)
        # Two transfers can each fit on their own while exceeding the available balance together.
        # Use the invited account so the vendor's bilingual statement remains a separate check.
        other_quote, other_link = issue(owner, base, messages, alternative, 'en')
        approve(public, base, other_link, 'en', other_code)
        post(owner.request, base, STAFF, confirm_sale(iid, alternative, other_quote, 2, 2500))
        balance(invited.request, base, earned=750)
        transfers = [dict(action='payout', id=iid, amountMinor=500, reference='RACE-' + key + str(i),
                          requestKey=str(uuid4())) for i in range(2)]
        raced = simultaneous_entries(staff, transfers)
        assert sorted(x['status'] for x in raced) == [201, 409], raced
        assert next(x for x in raced if x['status'] == 409)['data']['error'] == 'insufficient_balance'
        balance(invited.request, base, earned=750, paid=500)
        balance(member.request, base, earned=1450, paid=450)
        change(owner.request, base, aid, 'terms', status='paused',role='vendor',defaultBps=2000)
        clone_referral(public.request, base, payload, code, fail=True)
        current = products(owner.request, base)[sku]
        hidden = save(owner.request, base, dict(current,active=False), current['revision'])
        assert hidden.ok, hidden.text()
        print('Partners | Six bilingual applications, a claimed invitation, frozen bag/box rates, declined/expired exclusions, '
              'QAR 14.50 earned, QAR 4.50 paid once and QAR 10.00 available.', flush=True)
