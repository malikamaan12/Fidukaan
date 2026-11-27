"""Check bilingual payout notices, immutable balances and gateway recovery on a disposable Worker."""
from contextlib import ExitStack, closing
import sqlite3
import time
import re
from uuid import uuid4

from playwright.sync_api import expect

from fresh_quote_checks import fixture_database
from partner_account_checks import MEMBER, STAFF, identity, own
from payout_request_checks import post, request_data, require_local, seed_earning, staff_action


def event_key(rid, event):
    return f'payout/{rid}/{event}'


def notice_list(api, base, path):
    result = api.get(base + path, params={'view':'notices','page':0})
    assert result.ok, result.text()
    return result.json()


def find_notice(api, base, path, rid, event):
    return next(n for n in notice_list(api,base,path)['items'] if n['requestId'] == rid and n['event'] == event)


def read_notice(api, base, path, rid, event, ok=(200,)):
    return post(api,base,path,{'action':'readPayoutNotice','requestId':rid,'event':event},ok=ok)


def mail_state(database, rid, event, wanted):
    deadline = time.monotonic() + 12
    while True:
        with closing(sqlite3.connect(database,timeout=8)) as db:
            result = db.execute('SELECT mail_state FROM payout_notifications WHERE request_id=? AND event=?',
                                (rid,event)).fetchone()
        if result and result[0] in wanted:
            return result[0]
        assert time.monotonic() < deadline, (rid,event,wanted,result)
        time.sleep(.05)


def make_due(database, base, rid, event):
    require_local(base)
    with closing(sqlite3.connect(database,timeout=8)) as db, db:
        # Only advance the retry clock for this synthetic account's already attempted event.
        changed = db.execute("""UPDATE payout_notifications SET next_attempt_at=0
            WHERE request_id=? AND event=? AND mail_state IN ('failed','uncertain')
              AND EXISTS (SELECT 1 FROM partner_payout_requests r JOIN partner_accounts a ON a.id=r.partner_id
                          WHERE r.id=? AND a.email LIKE '%@example.invalid')""",(rid,event,rid)).rowcount
        assert changed == 1


def maintenance(api, base, key):
    require_local(base)
    result = api.post(base + '/api/quote-reminders', headers={'X-Dukaan-Reminder-Key':key})
    assert result.ok, result.text()


def concurrent_staff(page, base, body):
    require_local(base)
    return page.evaluate("""body => Promise.all([1,2].map(async () => {
        const r=await fetch('/api/admin/partners',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});
        return r.status;
    }))""",body)


def check_snapshot(row, amount, available, reserved, paid):
    fields = ['amountMinor','availableMinor','reservedMinor','paidMinor']
    assert [row[k] for k in fields] == [amount,available,reserved,paid], row
    assert row['createdAt'] > 0


def switched_contact(account, email, locale):
    profile = {key:account[key] for key in ('name','role','company','phone','website','payoutMethod')}
    return dict(action='profile',expectedRevision=account['revision'],profile=dict(profile,payoutContact=email,locale=locale))


def see_notice(page, base, language, locale, audience, rid, event, read=False):
    path = '#/admin/partners' if audience == 'staff' else '#/partners/payouts'
    page.goto(base + '/site/' + path)
    page.reload()
    language(page,locale)
    panel = page.locator('[data-payout-notices="' + audience + '"]')
    toggle = panel.locator('[data-payout-notices-toggle]')
    expect(toggle).to_be_visible()
    if toggle.get_attribute('aria-expanded') != 'true':
        toggle.click()
    row = panel.locator('[data-payout-notice-request="' + rid + '"][data-payout-notice-event="' + event + '"]')
    expect(row).to_be_visible()
    expect(row).to_have_attribute('data-read','false')
    if read:
        before = int(panel.locator('[data-payout-notices-unread]').get_attribute('data-count'))
        row.locator('[data-payout-notice-read]').click()
        expect(row).to_have_attribute('data-read','true')
        expect(panel.locator('[data-payout-notices-unread]')).to_have_attribute('data-count',str(before-1))
    assert page.evaluate('document.documentElement.scrollWidth <= innerWidth + 1')
    return panel


def check_mail(messages, base, rid, event, expected_recipient, locale, balances, detail=''):
    key = event_key(rid,event)
    message = messages[key]
    assert message['to'] == expected_recipient and not message.get('cc') and not message.get('bcc')
    assert message['idempotency_key'] == key and message == messages.first_payload[key]
    assert messages.delivered_keys[key] == 1, (key,messages.attempts[key],messages.delivered_keys[key])
    subject = message['subject']
    en = re.search('[A-Za-z]',subject)
    ar = re.search('[\u0621-\u064a]',subject)
    assert en and ar and (en.start() < ar.start()) == (locale == 'en'), subject
    body = message['text'].translate(str.maketrans('٠١٢٣٤٥٦٧٨٩٫٬','0123456789.,'))
    first, second = subject.split(' · ',1)[0].split(' | ')
    assert body.startswith(first + '\n') and ('\n' + second + '\n') in body and rid in body
    assert base + ('/site/#/admin/partners' if event=='requested' else '/site/#/partners/payouts') in body
    labels = [('Request amount','المبلغ المطلوب'), ('Available balance','الرصيد المتاح للسحب'),
              ('Held for payout requests','المبلغ المحجوز لطلبات الدفع'), ('Total paid','إجمالي المبالغ المدفوعة')]
    for (english,arabic), value in zip(labels,balances):
        decimal = f'{value / 100:.2f}'
        for label in (english,arabic):
            assert re.search(r'^' + re.escape(label) + r'[^\d\n]*' + re.escape(decimal) + r'(?![\d.])',body,re.M), (event,label,decimal,body)
    if detail:
        assert body.count(detail) == 2, body


def check_payout_notices(browser, base, messages, language, headers, artifacts=None, state=None, run_key=None):
    require_local(base)
    assert state is not None and state.is_dir() and run_key
    db = fixture_database(state)
    tag = uuid4().hex[:8]
    roles = [('influencer','en',850),('vendor','ar',725),('supplier','ar',500)]
    cases, expected, modes = {}, {}, {}
    destination = headers['oai-authenticated-user-email']
    with ExitStack() as contexts:
        owner = contexts.enter_context(browser.new_context(extra_http_headers=headers, reduced_motion='reduce',
                                                          viewport={'width':1280,'height':850}))
        public = contexts.enter_context(browser.new_context())
        staff = owner.new_page()
        staff.goto(base + '/site/#/admin/partners')
        initial_staff = notice_list(owner.request,base,STAFF)
        for role,locale,amount in roles:
            auth = identity('notice-' + role + '-' + tag)
            member = contexts.enter_context(browser.new_context(extra_http_headers=auth, reduced_motion='reduce',
                locale='ar-QA' if locale=='ar' else 'en-GB', viewport={'width':390 if locale=='ar' else 1360,'height':844}))
            account = seed_earning(browser,owner,member,public,base,messages,language,role,locale,auth)
            contact = 'accounting-' + role + '-' + tag + '@example.invalid'
            post(member.request,base,MEMBER,switched_contact(account,contact,locale))
            assert notice_list(member.request,base,MEMBER)['total'] == 0
            cases[role] = {'member':member,'account':account,'locale':locale,'amount':amount}
        starting = set(messages)
        assert public.request.get(base + MEMBER,params={'view':'notices'}).status == 401
        assert cases['vendor']['member'].request.get(base + STAFF,params={'view':'notices'}).status == 403
        post(public.request,base,MEMBER,request_data(500),ok=(401,))
        assert public.request.post(base + '/api/quote-reminders').status == 403
        old_outcome,old_receipt = messages.outcome,messages.receipt
        contexts.callback(setattr,messages,'outcome',old_outcome)
        contexts.callback(setattr,messages,'receipt',old_receipt)
        messages.outcome = lambda key,attempt: modes.get(key,'ok') if attempt==1 else 'ok'
        for role,data in cases.items():
            member,account,amount,locale = (data[k] for k in ('member','account','amount','locale'))
            req = request_data(amount)
            post(member.request,base,MEMBER,request_data(2001),ok=(409,))
            rid = post(member.request,base,MEMBER,req,ok=(201,)).json()['id']
            data['rid'] = rid
            post(member.request,base,STAFF,staff_action('approvePayout',account['id'],rid),ok=(403,))
            post(member.request,base,MEMBER,req,ok=(200,))
            post(member.request,base,MEMBER,{**req,'amountMinor':amount+1},ok=(409,))
            start = (amount,2000-amount,amount,0)
            expected[event_key(rid,'requested')] = (rid,'requested',destination,'en',start,'')
            staff_row = find_notice(owner.request,base,STAFF,rid,'requested')
            check_snapshot(staff_row,*start)
            assert staff_row['readAt'] is None and notice_list(member.request,base,MEMBER)['total'] == 0
            mail_state(db,rid,'requested',{'sent'})
            if role == 'vendor':
                reason = 'طلب الشريك تغيير المبلغ.'
                modes[event_key(rid,'declined')] = 'reject'
                decline = staff_action('declinePayout',account['id'],rid,reason=reason)
                post(owner.request,base,STAFF,decline,ok=(200,))
                post(owner.request,base,STAFF,decline,ok=(200,))
                declined = find_notice(member.request,base,MEMBER,rid,'declined')
                check_snapshot(declined,amount,2000,0,0)
                assert declined['reason'] == reason
                mail_state(db,rid,'declined',{'failed'})
                key = event_key(rid,'declined')
                assert key not in messages and messages.attempts[key] == 1
                # The stored message must use the original language and balance when a later retry succeeds.
                post(member.request,base,MEMBER,switched_contact(own(member.request,base)['account'],
                     'changed-' + tag + '@example.invalid','en'))
                post(owner.request,base,STAFF,{'action':'payout','id':account['id'],'amountMinor':300,
                     'reference':'LOCAL-DIRECT-' + tag,'requestKey':str(uuid4())})
                assert own(member.request,base)['summary']['availableMinor'] == 1700
                make_due(db,base,rid,'declined')
                maintenance(public.request,base,run_key)
                mail_state(db,rid,'declined',{'sent'})
                assert messages.attempts[key] == 2
                expected[key] = (rid,'declined',account['email'],locale,(amount,2000,0,0),reason)
                continue

            approve = staff_action('approvePayout',account['id'],rid)
            key = event_key(rid,'approved')
            modes[key] = 'accept_receipt_lost' if role=='influencer' else 'reject_receipt_lost'
            assert concurrent_staff(staff,base,approve) == [200,200]
            mail_state(db,rid,'approved',{'uncertain'})
            assert messages.attempts[key] == 1
            assert messages.delivered_keys[key] == (1 if role=='influencer' else 0)
            approved = find_notice(member.request,base,MEMBER,rid,'approved')
            check_snapshot(approved,*start)
            # An inconclusive receipt cannot justify sending again.
            messages.receipt = lambda candidate: {'status':'unknown','idempotency_key':candidate} if candidate==key else None
            make_due(db,base,rid,'approved')
            maintenance(public.request,base,run_key)
            mail_state(db,rid,'approved',{'uncertain'})
            assert messages.lookups[key] >= 1 and messages.attempts[key] == 1
            messages.receipt = old_receipt
            make_due(db,base,rid,'approved')
            maintenance(public.request,base,run_key)
            recovered = mail_state(db,rid,'approved',{'sent','failed'})
            if recovered == 'failed':
                make_due(db,base,rid,'approved')
                maintenance(public.request,base,run_key)
            mail_state(db,rid,'approved',{'sent'})
            assert messages.attempts[key] == (1 if role=='influencer' else 2)
            expected[key] = (rid,'approved',account['email'],locale,start,'')
            reference = 'LOCAL-PAYOUT-' + role.upper() + '-' + tag
            pay = staff_action('payPayout',account['id'],rid,reference=reference)
            assert sorted(concurrent_staff(staff,base,pay)) == [200,201]
            post(owner.request,base,STAFF,{**pay,'reference':reference+'-DIFFERENT'},ok=(409,))
            paid = find_notice(member.request,base,MEMBER,rid,'paid')
            final = (amount,2000-amount,0,amount)
            check_snapshot(paid,*final)
            assert paid['reference'] == reference
            expected[event_key(rid,'paid')] = (rid,'paid',account['email'],locale,final,reference)
            mail_state(db,rid,'paid',{'sent'})
        assert set(messages) - starting == set(expected)
        for args in expected.values():
            check_mail(messages,base,*args)

        staff_inbox = notice_list(owner.request,base,STAFF)
        assert staff_inbox['total'] == initial_staff['total']+3 and staff_inbox['unread'] == initial_staff['unread']+3
        assert all(n['event']=='requested' for n in staff_inbox['items'])
        inf,vendor,supplier = (cases[r] for r in ('influencer','vendor','supplier'))
        for data,events in ((inf,{'approved','paid'}),(vendor,{'declined'}),(supplier,{'approved','paid'})):
            member,rid = data['member'],data['rid']
            inbox = notice_list(member.request,base,MEMBER)
            assert inbox['total'] == inbox['unread'] == len(events)
            assert {n['event'] for n in inbox['items']} == events and all(n['requestId']==rid for n in inbox['items'])
            page2 = member.request.get(base + MEMBER,params={'view':'notices','page':1}).json()
            assert page2['page']==1 and page2['total']==len(events) and not page2['items']
        read_notice(vendor['member'].request,base,MEMBER,inf['rid'],'approved',ok=(404,))
        read_notice(inf['member'].request,base,MEMBER,inf['rid'],'requested',ok=(404,))
        read_notice(owner.request,base,STAFF,inf['rid'],'paid',ok=(404,))
        read_notice(public.request,base,MEMBER,inf['rid'],'paid',ok=(401,))

        ui = [(staff,'en','staff',STAFF,owner.request,vendor['rid'],'requested'),
              (inf['member'].new_page(),'en','partner',MEMBER,inf['member'].request,inf['rid'],'paid'),
              (vendor['member'].new_page(),'ar','partner',MEMBER,vendor['member'].request,vendor['rid'],'declined')]
        for page,locale,audience,path,api,rid,event in ui:
            before = notice_list(api,base,path)['unread']
            panel = see_notice(page,base,language,locale,audience,rid,event,read=True)
            read_at = find_notice(api,base,path,rid,event)['readAt']
            assert read_at
            read_notice(api,base,path,rid,event)
            assert find_notice(api,base,path,rid,event)['readAt'] == read_at
            assert notice_list(api,base,path)['unread'] == before-1
            if audience=='partner' and locale=='en':
                language(page,'ar')
                expect(panel.locator('[data-payout-notices-toggle]')).to_have_attribute('aria-expanded','true')
                language(page,'en')
            if artifacts:
                page.evaluate('document.fonts.ready')
                panel.screenshot(path=artifacts / f'payout-notices-{audience}-{locale}.png', animations='disabled')
        assert notice_list(supplier['member'].request,base,MEMBER)['unread'] == 2
        maintenance(public.request,base,run_key)
        assert set(messages) - starting == set(expected)
        assert all(messages.delivered_keys[key] == 1 for key in expected)
        print('Payout notices | Eight bilingual event emails delivered once across all three roles, '
              'including recovered receipts and a rejected delivery. Private notice read counts and original QAR balances verified.',flush=True)
