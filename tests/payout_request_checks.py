"""Check reservations, approvals and recorded transfers on the disposable local shop only."""
from contextlib import ExitStack
from urllib.parse import urlsplit
from uuid import uuid4

from playwright.sync_api import expect

from partner_account_checks import (
    MEMBER, STAFF, approve, attrib_checkout, confirm_sale, identity, issue, open_staff, own, post as fixture_post, staff_detail,
)
from storefront_checks import money


def require_local(base):
    location = urlsplit(base)
    assert location.scheme == 'http' and location.hostname in ('localhost','127.0.0.1','::1'), 'Use the disposable local Worker.'


def post(api, base, path, data, ok=(200,201)):
    require_local(base)
    return fixture_post(api, base, path, data, ok)


def request_data(amount, key=None):
    return {'action':'requestPayout', 'amountMinor':amount, 'requestKey':key or str(uuid4())}


def staff_action(action, account_id, request_id, **data):
    return dict(action=action, id=account_id, payoutRequestId=request_id, **data)


def check_amounts(summary, *, earned=2000, estimated=0, reserved=0, paid=0):
    expected = {'earnedMinor':earned, 'pendingMinor':estimated, 'reservedMinor':reserved, 'paidMinor':paid,
                'balanceMinor':earned-paid, 'availableMinor':earned-paid-reserved}
    assert {key:summary[key] for key in expected} == expected, (summary, expected)


def check_views(member, staff, base, aid, **amounts):
    check_amounts(own(member.request, base)['summary'], **amounts)
    check_amounts(staff_detail(staff.request, base, aid)['summary'], **amounts)


def seed_earning(browser, owner, member, public, base, messages, language, role, locale, auth):
    require_local(base)
    invitation = post(owner.request, base, STAFF, {
        'action':'invite', 'email':auth['oai-authenticated-user-email'], 'name':role.title() + ' sample',
        'role':role, 'defaultBps':5000, 'locale':locale, 'payoutMethod':'wallet',
        'payoutContact':auth['oai-authenticated-user-email']
    }).json()['id']
    post(member.request, base, MEMBER, {'action':'claim'})
    account = own(member.request, base)['account']
    assert account['id'] == invitation and account['role'] == role
    # Two QAR 20 coasters, a 50% rate and no commission on design setup.
    enquiry, _ = attrib_checkout(browser, base, language, locale, account['code'], 'maple-coaster')
    quote_id, link = issue(owner, base, messages, enquiry, locale)
    approve(public, base, link, locale, account['code'])
    check_amounts(own(member.request, base)['summary'], earned=0, estimated=2000)
    post(member.request, base, MEMBER, request_data(1), ok=(409,))
    post(owner.request, base, STAFF, confirm_sale(invitation, enquiry, quote_id, 2, 2000))
    check_views(member, owner, base, invitation)
    return account


def open_payouts(page, base, language, locale):
    require_local(base)
    page.goto(base + '/site/#/partners')
    page.reload()
    language(page, locale)
    page.locator('[data-partner-open-payouts]').click()
    return page.locator('[data-partner-payout-form]')


def create_request(page, base, language, locale, display_value, *, lose_response=False):
    form = open_payouts(page, base, language, locale)
    form.locator('[name=amount]').fill(display_value)
    submit = form.locator('[data-partner-payout-submit]')
    endpoint = base + MEMBER
    captured = {}
    if lose_response:
        def drop(route):
            request = route.request
            if request.method != 'POST' or request.post_data_json.get('action') != 'requestPayout':
                route.continue_()
                return
            response = route.fetch()
            captured.update(status=response.status, record=response.json(), payload=request.post_data_json)
            route.abort('failed')

        page.route(endpoint, drop)
        try:
            with page.expect_event('requestfailed', predicate=lambda r:r.url == endpoint and r.method == 'POST'):
                submit.click()
        finally:
            page.unroute(endpoint, drop)
        assert captured['status'] == 201, captured
        form = open_payouts(page, base, language, locale)
        submit = form.locator('[data-partner-payout-submit]')
    with page.expect_response(lambda r:r.url == endpoint and r.request.method == 'POST') as result:
        submit.click()
    r = result.value
    assert r.status == (200 if lose_response else 201), (r.status,r.text())
    key = r.request.post_data_json['requestKey']
    request_id = r.json()['id']
    if lose_response:
        assert (key,request_id) == (captured['payload']['requestKey'],captured['record']['id'])
    expect(form.locator('[name=amount]')).to_have_value('')
    return request_id, key


def stored(member, base, request_id):
    return next(row for row in own(member.request, base)['payoutRequests']['items'] if row['id'] == request_id)


def queue_card(staff, request_id, status):
    staff.locator('[data-pa-queue-status]').select_option(status)
    card = staff.locator('[data-pa-queue-request="' + request_id + '"]')
    expect(card).to_be_visible()
    if not card.evaluate('details => details.open'):
        card.locator('summary').click()
    return card


def admin_submit(page, base, action, button):
    require_local(base)
    assert urlsplit(page.url).netloc == urlsplit(base).netloc
    def matches(response):
        return (response.url == base + STAFF and response.request.method == 'POST'
                and response.request.post_data_json.get('action') == action)
    with page.expect_response(matches) as result:
        button.click()
    assert result.value.ok, (result.value.status,result.value.text())
    return result.value


def settled_in_ui(staff, member, page, base, language, locale, account, rid, amount, reference, artifacts):
    aid = account['id']
    open_staff(staff, base, language, locale, account)
    expect(staff.locator('[data-pa-reserved]')).to_be_visible()
    assert money(staff.locator('[data-pa-reserved]').inner_text()) == amount / 100
    assert money(staff.locator('[data-pa-available]').inner_text()) == (2000 - amount) / 100
    card = queue_card(staff, rid, 'requested')
    admin_submit(staff, base, 'approvePayout', card.locator('[data-pa-payout-approve]'))
    approved = stored(member, base, rid)
    assert approved['status'] == 'approved' and approved['approvedAt'] and not approved['paidAt']
    post(staff.context.request, base, STAFF, staff_action('approvePayout', aid, rid), ok=(200,))
    assert stored(member, base, rid)['approvedAt'] == approved['approvedAt']
    check_amounts(own(member.request, base)['summary'], reserved=amount)
    members_history(page,base,language,locale,member,rid,'approved',None)
    card = queue_card(staff, rid, 'approved')
    form = card.locator('[data-pa-payout-pay]')
    form.locator('[name=reference]').fill(reference)
    if artifacts and locale == 'ar':
        staff.locator('[data-pa-payout-queue]').screenshot(path=artifacts/'payout-staff-ar.png', animations='disabled')
    result = admin_submit(staff, base, 'payPayout', form.locator('[type=submit]'))
    assert result.status == 201
    paid = stored(member, base, rid)
    assert paid['status'] == 'paid' and paid['paidAt'] and paid['entryId'] and paid['reference'] == reference
    repeated = staff_action('payPayout', aid, rid, reference=reference)
    post(staff.context.request, base, STAFF, repeated, ok=(200,))
    post(staff.context.request, base, STAFF, {**repeated, 'reference':reference + '-OTHER'}, ok=(409,))
    assert stored(member, base, rid) == paid
    check_amounts(own(member.request, base)['summary'], paid=amount)
    expect(queue_card(staff,rid,'paid')).to_contain_text(reference)
    return paid


def decline_in_ui(staff, base, rid, prior, reason):
    card = queue_card(staff, rid, prior)
    form = card.locator('[data-pa-payout-decline]')
    form.locator('[name=reason]').fill(reason)
    admin_submit(staff, base, 'declinePayout', form.locator('[type=submit]'))


def members_history(page, base, language, locale, member, rid, state, artifacts, filename=None):
    open_payouts(page, base, language, locale)
    record = stored(member, base, rid)
    row = page.locator('[data-partner-payout-request="' + rid + '"]')
    expect(row.locator('[data-payout-state="' + state + '"]')).to_be_visible()
    assert money(row.locator('header strong').inner_text()) == record['amountMinor'] / 100
    if row.evaluate("e => e.tagName === 'DETAILS' && !e.open"):
        row.locator('summary').click()
    if state == 'paid':
        expect(row).to_contain_text(record['reference'])
    elif state == 'declined':
        expect(row).to_contain_text(record['declineReason'])
    values = own(member.request, base)['summary']
    for key in ('available','reserved','paid'):
        assert money(page.locator('[data-partner-metric=' + key + ']').inner_text()) == values[key + 'Minor'] / 100
    assert page.evaluate('document.documentElement.scrollWidth <= innerWidth + 1')
    if artifacts and filename:
        page.evaluate('document.fonts.ready')
        page.screenshot(path=artifacts / filename, full_page=True, animations='disabled')


def competing_requests(page, base, amount):
    require_local(base)
    assert urlsplit(page.url).netloc == urlsplit(base).netloc
    writes = page.evaluate("""payloads => Promise.all(payloads.map(async data => {
        const r = await fetch('/api/partners', {method:'POST', headers:{'content-type':'application/json'},
            body:JSON.stringify(data)});
        return {status:r.status, result:await r.json(), key:data.requestKey};
    }))""", [request_data(amount), request_data(amount)])
    assert sorted(w['status'] for w in writes) == [201,409], writes
    return next(w['result']['id'] for w in writes if w['status'] == 201)


def check_payout_requests(browser, base, messages, language, headers, artifacts=None, state=None):
    require_local(base)
    assert state is not None and state.is_dir()
    tag = uuid4().hex[:8]
    roles = [('influencer','en',850,'8.50'), ('vendor','ar',725,'٧٫٢٥'), ('supplier','en',500,'5.00')]
    with ExitStack() as contexts:
        owner = contexts.enter_context(browser.new_context(extra_http_headers=headers, reduced_motion='reduce'))
        public = contexts.enter_context(browser.new_context())
        staff = owner.new_page()
        initial_mail = set(messages)
        members, records = {}, {}
        for role,locale,_,_ in roles:
            auth = identity('payout-' + role + '-' + tag)
            member = contexts.enter_context(browser.new_context(extra_http_headers=auth, reduced_motion='reduce',
                locale='ar-QA' if locale == 'ar' else 'en-GB', viewport={'width':390 if locale == 'ar' else 1360,'height':850}))
            a = seed_earning(browser,owner,member,public,base,messages,language,role,locale,auth)
            members[role] = member,a,member.new_page()
        after_quotes = set(messages)
        assert len(after_quotes - initial_mail) == 3
        post(public.request, base, MEMBER, request_data(1), ok=(401,))
        assert public.request.get(base + STAFF + '?view=payouts').status == 403

        for role,locale,amount,display in roles:
            member,account,page = members[role]
            aid = account['id']
            post(member.request,base,MEMBER,request_data(2001),ok=(409,))
            rid,key = create_request(page,base,language,locale,display,lose_response=role == 'influencer')
            record = stored(member,base,rid)
            assert record['partnerId'] == aid and record['amountMinor'] == amount and record['status'] == 'requested'
            assert record['payoutMethod'] == 'wallet' and record['payoutContact'] == account['email']
            assert record['requestedAt'] and not record['approvedAt'] and not record['entryId']
            check_views(member, owner, base, aid, reserved=amount)
            members_history(page,base,language,locale,member,rid,'requested',artifacts)
            post(member.request,base,MEMBER,request_data(amount+1,key),ok=(409,))
            post(member.request,base,STAFF,staff_action('approvePayout',aid,rid),ok=(403,))
            direct = {'action':'payout','id':aid,'amountMinor':2001-amount,
                      'reference':'RESERVED-' + role + tag,'requestKey':str(uuid4())}
            post(owner.request,base,STAFF,direct,ok=(409,))
            if role == 'influencer':
                other,other_account,_ = members['vendor']
                cross = other.request.get(base + MEMBER + '?id=' + aid)
                if cross.ok:
                    assert cross.json()['account']['id'] == other_account['id'] and rid not in cross.text()
                else:
                    assert cross.status in (400,403,404)
                assert other.request.get(base + STAFF + '?view=payouts').status == 403
                post(owner.request,base,STAFF,staff_action('approvePayout',other_account['id'],rid),ok=(404,409))
            reference = 'LOCAL-' + role.upper() + '-' + tag
            settled_in_ui(staff,member,page,base,language,locale,account,rid,amount,reference,artifacts)
            check_views(member,owner,base,aid,paid=amount)
            members_history(page,base,language,locale,member,rid,'paid',artifacts,
                            'payout-partner-' + locale + '.png' if role != 'supplier' else None)
            records[role] = rid,reference

        # The old external-payment entry still works with unreserved earnings.
        first,account,_ = members['influencer']
        manual = {'action':'payout','id':account['id'],'amountMinor':250,
                  'reference':'MANUAL-' + tag,'requestKey':str(uuid4())}
        post(owner.request,base,STAFF,manual,ok=(201,))
        post(owner.request,base,STAFF,manual,ok=(200,))
        check_views(first,owner,base,account['id'],paid=1100)

        supplier,a,page = members['supplier']
        aid = a['id']
        # There is QAR 15 left. Two QAR 12 requests race for the same balance.
        winner = competing_requests(page,base,1200)
        check_views(supplier,owner,base,aid,paid=500,reserved=1200)
        assert own(supplier.request,base)['payoutRequests']['total'] == 2
        open_staff(staff,base,language,'ar',a)
        card = queue_card(staff,winner,'requested')
        admin_submit(staff,base,'approvePayout',card.locator('[data-pa-payout-approve]'))
        previous_reference = records['supplier'][1]
        post(owner.request,base,STAFF,staff_action('payPayout',aid,winner,reference=previous_reference.lower()),ok=(409,))
        check_views(supplier,owner,base,aid,paid=500,reserved=1200)
        release_reason = 'طلب الشريك تحويل الرصيد لاحقاً.'
        decline_in_ui(staff,base,winner,'approved',release_reason)
        declined = stored(supplier,base,winner)
        assert declined['status'] == 'declined' and declined['approvedAt'] and declined['declinedAt']
        assert declined['declineReason'] == release_reason and not declined['paidAt'] and not declined['entryId']
        check_views(supplier,owner,base,aid,paid=500)
        members_history(page,base,language,'ar',supplier,winner,'declined',artifacts)
        post(owner.request,base,STAFF,staff_action('payPayout',aid,winner,reference='LATE-' + tag),ok=(409,))

        before = post(supplier.request,base,MEMBER,request_data(200),ok=(201,)).json()['id']
        open_staff(staff,base,language,'ar',a)
        decline_in_ui(staff,base,before,'requested','Requested a different amount.')
        declined = stored(supplier,base,before)
        assert declined['status'] == 'declined' and not declined['approvedAt']
        check_views(supplier,owner,base,aid,paid=500)
        queue = owner.request.get(base + STAFF + '?view=payouts&status=declined&page=0').json()
        ids = {r['id'] for r in queue['items'] if r['partnerId'] == aid}
        assert {winner,before}.issubset(ids)
        assert not supplier.request.get(base + MEMBER + '?payoutPage=1').json()['payoutRequests']['items']
        assert first.request.get(base + MEMBER).json()['payoutRequests']['total'] == 1
        expected_mail = {f'payout/{rid}/{event}' for rid,_ in records.values() for event in ('requested','approved','paid')}
        expected_mail.update(f'payout/{winner}/{event}' for event in ('requested','approved','declined'))
        expected_mail.update(f'payout/{before}/{event}' for event in ('requested','declined'))
        assert set(messages) - after_quotes == expected_mail
        assert all(messages.delivered_keys[key] == 1 for key in expected_mail)
        print('Payout requests | All three roles received QAR 20.00 in confirmed sample earnings. '
              'Recorded requests of QAR 8.50, 7.25 and 5.00 once. Concurrent and declined reservations, '
              'legacy payouts and bilingual staff/member balances verified.',flush=True)
