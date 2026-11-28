"""Exercise chain availability, alerts and stock history on a disposable Worker and test inbox."""
import json
import re
import runpy
from concurrent.futures import ThreadPoolExecutor
from datetime import date, timedelta
from pathlib import Path
from threading import Barrier
from urllib.error import HTTPError
from urllib.parse import urlencode
from urllib.request import Request, urlopen
from uuid import uuid4


def run(base, inbox, admin_headers):
    assert base.startswith('http://127.0.0.1:')

    def api(path, data=None, admin=False, form=False, identity=None):
        headers = dict(admin_headers if admin else identity or {})
        body = None
        if data is not None:
            headers['Content-Type'] = 'application/x-www-form-urlencoded' if form else 'application/json'
            body = (urlencode(data) if form else json.dumps(data)).encode()
        req = Request(base + path, data=body, headers=headers)
        try:
            with urlopen(req, timeout=20) as answer:
                return answer.status, json.load(answer)
        except HTTPError as err:
            return err.code, json.load(err)

    sku = 'qa-chain-' + uuid4().hex[:8]
    key_a, key_b = 'cable|47.5|rose|satin', 'cable|62|silver|polished'
    template = next(p for p in api('/api/admin/catalogue', admin=True)[1]['templates'] if p['sku'] == 'name-necklace')
    def combination(key):
        _, length, metal, finish = key.split('|')
        return dict(length=length, metal=metal, finish=finish, priceMinor=2275, available=True)
    option = dict(label=['Sample cable', 'سلسلة تجريبية'], profile=dict(pattern='cable', width=100, length=100, thickness=100),
                  combinations=[combination(key_a), combination(key_b)])
    draft = dict(template, sku=sku, necklaceOptions={'chainStyle': {'cable': option}}, chainCombinationVersion=1, chainStockVersion=1)
    def edit(key, expected, quantity):
        return dict(key=key, expected=expected, quantity=quantity)
    def save(product, expected_revision, edits):
        return api('/api/admin/catalogue', dict(action='save', expectedRevision=expected_revision,
                   product=dict(product, chainStockEdits=edits, chainStockVersion=1)), admin=True)
    status, saved = save(draft, None, [edit(key_a, None, 1), edit(key_b, None, 3)])
    assert status == 201, saved
    product = saved['product']
    def counts():
        p = next(p for p in api('/api/catalogue')[1]['products'] if p['sku'] == sku)
        return [row.get('stock') for row in p['necklaceOptions']['chainStyle']['cable']['combinations']]
    def line(key, quantity, name):
        row = combination(key)
        return dict(sku='name-necklace', product=dict(sku=sku, revision=product['quoteRevision']), quantity=quantity, note='',
                    spec=dict(item='name-necklace', inscription=name, chainStyle='cable', chainLength=row['length'],
                              metalColour=row['metal'], finish=row['finish'], material='steel', pendantSize='32'))
    def enquire(lines, locale):
        design = dict(serviceCode='storefront', kind='shop', quoteScope=dict(lines=lines))
        return api('/api/enquiries', dict(service='storefront', name='Inventory fixture', email='stock@example.invalid',
                   language=locale, requestKey=str(uuid4()), design=json.dumps(design)), form=True)
    quote_sources = {}
    def issue(lines, locale, bind_designs=False):
        status, result = enquire(lines, locale)
        assert status == 201, result
        eid = result['id']
        detail = api('/api/admin?id=' + eid, admin=True)[1]
        items = [dict(description=i['labels'][locale], quantity=i['quantity'], price=i['price'])
                 for i in detail['serviceQuote']['items']]
        offer = dict(action='quote', id=eid, language=locale, items=items, validUntil=str(date.today()+timedelta(days=10)))
        if bind_designs:
            for item, ref in zip(items, detail['chainTemplateRefs'], strict=True):
                if ref:
                    item['necklaceRef'] = ref
            offer['necklaceQuantities'] = [dict(ref=d['ref'], quantity=d['quantity']) for d in detail['chainDesigns']]
        status, q = api('/api/admin', offer, admin=True)
        assert status == 201, q
        sent = api('/api/quote-send', dict(enquiryId=eid, quoteId=q['id']), admin=True)
        assert sent[0] == 200, sent
        token = re.search(r'quote\.html#([0-9a-f]{64})', inbox['quote/'+q['id']]['text']).group(1)
        quote_sources[token] = (q['id'], eid)
        return token
    def respond(token, action, **extra):
        return api('/api/quote-access', dict(token=token, action=action, **extra))

    def history_path(stock_sku, key, before=None):
        query = dict(view='history', sku=stock_sku, key=key)
        if before is not None:
            query['before'] = before
        return '/api/admin/inventory?' + urlencode(query)

    def expect_history(key, expected, stock_sku=None):
        selected_sku = stock_sku or sku
        entries, cursors = [], set()
        before = None
        while True:
            status, page = api(history_path(selected_sku, key, before), admin=True)
            assert status == 200 and (page['sku'], page['key']) == (selected_sku, key), (status, page)
            assert page['legacyPartial'] is False, page
            entries.extend(page['entries'])
            before = page['nextBefore']
            if before is None:
                break
            assert isinstance(before, str) and before and before not in cursors and page['entries'], page
            cursors.add(before)
        ids = [e['id'] for e in entries]
        dates = [e['occurredAt'] for e in entries]
        assert all(isinstance(i, str) and i for i in ids) and len(set(ids)) == len(ids), ids
        assert all(isinstance(d, int) and d > 0 for d in dates), dates
        actual = [(e['kind'], e['change'], e['balance'], e['quoteId'], e['enquiryId']) for e in reversed(entries)]
        wanted = [row if len(row) == 5 else (*row, None, None) for row in expected]
        assert actual == wanted, (selected_sku, key, actual, wanted)
        return ids

    def sale(token, pieces, balance):
        return ('quote_approved', -pieces, balance, *quote_sources[token])

    first_sku = sku
    initial_a, initial_b = [('opening', None, 1)], [('opening', None, 3)]
    opening_a_id = expect_history(key_a, initial_a)
    expect_history(key_b, initial_b)
    customer_identity = {'oai-authenticated-user-id': 'local-stock-shopper',
                         'oai-authenticated-user-email': 'stock@example.invalid'}
    for identity in ({}, customer_identity):
        status, denied = api(history_path(sku, key_a), identity=identity)
        assert status == 403 and 'entries' not in denied, (status, denied)

    a, b = line(key_a, 1, 'Noor'), line(key_b, 2, 'لينا')
    assert counts() == [1, 3]
    too_many = enquire([a, line(key_a, 1, 'Rana')], 'ar')
    assert too_many[0] == 409 and (too_many[1]['available'], too_many[1]['requested']) == (1, 2), too_many
    for action in ['decline', 'request-changes']:
        assert respond(issue([a], 'ar'), action, note='تعديل الكمية')[0] == 200
        assert counts() == [1, 3]
    tokens = [issue([a, b], 'en'), issue([a], 'ar')]
    assert counts() == [1, 3]
    assert expect_history(key_a, initial_a) == opening_a_id
    expect_history(key_b, initial_b)
    barrier = Barrier(2)
    def compete(token):
        barrier.wait(timeout=10)
        return respond(token, 'approve')
    with ThreadPoolExecutor(2) as pool:
        answers = list(pool.map(compete, tokens))
    assert sorted(status for status, _ in answers) == [200, 409], answers
    winner = next(i for i, (status, _) in enumerate(answers) if status == 200)
    loser = 1-winner
    assert answers[loser][1]['code'] == 'chain_stock' and answers[loser][1]['available'] == 0
    assert respond(tokens[loser], 'view')[1]['quote']['status'] == 'sent'
    assert respond(tokens[winner], 'approve')[0] == 409
    assert counts() == [0, 1 if winner == 0 else 3]
    first_a = [*initial_a, sale(tokens[winner], 1, 0)]
    winner_ids = expect_history(key_a, first_a)
    expect_history(key_b, initial_b + ([sale(tokens[0], 2, 1)] if winner == 0 else []))

    stale = save(product, product['revision'], [edit(key_a, 1, 8)])
    assert stale[0] == 409 and stale[1]['error'] == 'stock_conflict', stale
    status, untouched = save(product, product['revision'], [])
    assert status == 200 and untouched['product']['quoteRevision'] == product['quoteRevision'], untouched
    assert counts()[0] == 0
    assert expect_history(key_a, first_a) == winner_ids
    status, restocked = save(untouched['product'], untouched['product']['revision'], [edit(key_a, 0, 1)])
    assert status == 200 and restocked['product']['quoteRevision'] == product['quoteRevision'], restocked
    assert respond(tokens[loser], 'approve')[0] == 200
    assert counts() == [0, 1]
    first_a += [('correction', 1, 1), sale(tokens[loser], 1, 0)]
    first_b = [*initial_b, sale(tokens[0], 2, 1)]
    expect_history(key_a, first_a)
    expect_history(key_b, first_b)

    # A withdrawn fractional-length chain blocks its previous quote. Returning to standard pricing
    # reopens ordinary 45 cm chains, including options whose earlier tracked stock was zero.
    open_quote = issue([line(key_b, 1, 'Noor')], 'en')
    standard = 'cable|45|gold|polished'
    supplied = restocked['product']
    new_style = dict(option, combinations=option['combinations']+[combination(standard)])
    changed = dict(supplied, necklaceOptions={'chainStyle': {'cable': new_style}}, chainCombinationVersion=1)
    status, result = save(changed, supplied['revision'], [edit(standard, None, 0)])
    assert status == 200, result
    product = result['product']
    assert enquire([line(standard, 1, 'Rana')], 'ar')[0] == 409
    status, result = save(dict(product, necklaceOptions={}, chainCombinationVersion=1), product['revision'], [])
    assert status == 200, result
    product = result['product']
    assert enquire([line(standard, 1, 'Rana')], 'ar')[0] == 201
    assert respond(open_quote, 'approve')[1]['code'] == 'chain_stock'
    tracking_ended = ('tracking_ended', None, None)
    expect_history(key_a, first_a + [tracking_ended])
    first_b.append(tracking_ended)
    archived_b_ids = expect_history(key_b, first_b)
    expect_history(standard, [('opening', None, 0), tracking_ended])
    restored = dict(product, necklaceOptions={'chainStyle': {'cable': option}}, chainCombinationVersion=1)
    code, result = save(restored, product['revision'], [edit(key_b, None, 4)])
    assert code == 200, result
    first_b.append(('opening', None, 4))
    assert expect_history(key_b, first_b)[1:] == archived_b_ids

    # A second SKU keeps alert checks independent of earlier stock races.
    sku = 'qa-alert-' + uuid4().hex[:8]
    def policy(key, expected, threshold):
        return dict(key=key, expected=expected, threshold=threshold)
    def dash(query=''):
        code, result = api('/api/admin/inventory'+query, admin=True)
        assert code == 200, (code, result)
        return result
    def action(kind, key=key_a, stock_sku=None, **fields):
        return api('/api/admin/inventory', dict(action=kind, sku=stock_sku or sku, key=key, **fields), admin=True)
    def notices():
        return [n for n in dash()['notices'] if n['sku'] == sku]
    def add_stock(n, ident=None, key=key_a, stock_sku=None):
        return action('restock', key, stock_sku=stock_sku, add=n, requestId=ident or str(uuid4()))
    def approve(key, qty, locale):
        token = issue([line(key, qty, 'نور' if locale == 'ar' else 'Noor')], locale)
        status, answer = respond(token, 'approve')
        assert status == 200, answer
        return token
    start = dict(draft, sku=sku, chainAlertVersion=1, chainThresholdEdits=[policy(key_a, None, 3)])
    code, result = save(start, None, [edit(key_a, None, 8), edit(key_b, None, 2)])
    assert code == 201 and result['product']['chainAlertThresholds'] == {key_a:3}, result
    product = result['product']
    alert_a, alert_b = [('opening', None, 8)], [('opening', None, 2)]
    expect_history(key_a, alert_a)
    expect_history(key_b, alert_b)
    assert api('/api/admin/inventory')[0] == 403
    assert api('/api/admin/inventory', dict(action='restock', sku=sku, key=key_a, add=1, requestId=str(uuid4())))[0] == 403
    assert b'chainAlertThresholds' not in json.dumps(api('/api/catalogue')[1]).encode()
    assert dash('?q='+sku)['total'] == 2 and notices() == []
    assert action('threshold', expected=4, threshold=5)[1]['error'] == 'threshold_conflict'
    assert action('threshold', expected=3, threshold=-1)[0] == 400

    # Two personalised designs draw from one exact chain combination and make one movement.
    token = issue([line(key_a, 2, 'Noor'), line(key_a, 3, 'Rana')], 'en', bind_designs=True)
    status, answer = respond(token, 'approve')
    assert status == 200, answer
    alert_a.append(sale(token, 5, 3))
    expect_history(key_a, alert_a)
    low = notices()
    assert [(n['kind'], n['quantity'], n['threshold']) for n in low] == [('low', 3, 3)], low
    ar_token = approve(key_a, 2, 'ar')
    alert_a.append(sale(ar_token, 2, 1))
    assert len(notices()) == 1 and respond(token, 'approve')[0] == 409
    alert_a.append(sale(approve(key_a, 1, 'ar'), 1, 0))
    # Sell-out from healthy with low-stock alerts switched off.
    alert_b.append(sale(approve(key_b, 2, 'en'), 2, 0))
    expect_history(key_a, alert_a)
    b_ids = expect_history(key_b, alert_b)
    assert sorted((n['key'], n['kind'], n['quantity']) for n in notices()) == sorted([
        (key_a, 'low', 3), (key_a, 'sold_out', 0), (key_b, 'sold_out', 0)])
    for event in notices():
        ident = 'chain-stock/'+event['id']
        envelope = inbox[ident]
        assert inbox.delivered_keys[ident] == 1 and envelope['to'] == admin_headers['oai-authenticated-user-email']
        assert sku in envelope['text'] and 'Remaining pieces' in envelope['text'] and 'الكمية المتبقية' in envelope['text']
        assert 'سلسلة تجريبية' in envelope['text'] and 'Sample cable' in envelope['text']
        assert event['mailState'] == 'sent'

    ident = str(uuid4())
    with ThreadPoolExecutor(2) as pool:
        double = list(pool.map(lambda _: add_stock(8, ident), range(2)))
    assert all(code == 200 and body['quantity'] == 8 for code, body in double), double
    assert counts() == [8, 0] and add_stock(1, ident)[1]['error'] == 'request_conflict'
    assert add_stock(1000000)[1]['error'] == 'stock_limit'
    alert_a.append(('restock', 8, 8))
    after_restock = expect_history(key_a, alert_a)
    assert action('threshold', expected=3, threshold=5)[0] == 200
    assert action('threshold', expected=3, threshold=None)[1]['error'] == 'threshold_conflict'
    stale_policy = dict(product, chainAlertVersion=1, chainThresholdEdits=[policy(key_a, 3, 1)])
    assert save(stale_policy, product['revision'], [])[1]['error'] == 'threshold_conflict'
    assert len(notices()) == 3
    assert expect_history(key_a, alert_a) == after_restock
    token = approve(key_a, 4, 'ar')
    alert_a.append(sale(token, 4, 4))
    assert notices()[0]['kind'] == 'low' and notices()[0]['quantity'] == 4
    assert add_stock(8, ident)[1]['quantity'] == 8 and counts() == [4, 0]
    assert action('threshold', expected=5, threshold=None)[0] == 200
    # A stock correction made by staff shares the same crossing and email rules as a sale.
    code, result = save(product, product['revision'], [edit(key_a, 4, 0)])
    assert code == 200 and len(notices()) == 5, result
    product = result['product']
    alert_a.append(('correction', -4, 0))
    expect_history(key_a, alert_a)
    assert notices()[0]['kind'] == 'sold_out' and notices()[0]['threshold'] is None
    with ThreadPoolExecutor(2) as pool:
        increments = [2, 4]
        combined = list(pool.map(add_stock, increments))
    assert all(code == 200 for code, _ in combined) and counts() == [6, 0]
    # Competing staff additions can commit in either order. Each response carries its committed balance.
    additions = sorted((reply['quantity'], increment) for increment, (_, reply) in zip(increments, combined))
    alert_a.extend(('restock', increment, balance) for balance, increment in additions)
    assert additions in ([(2, 2), (6, 4)], [(4, 4), (6, 2)]), additions
    after_parallel = expect_history(key_a, alert_a)
    assert action('threshold', expected=None, threshold=3)[0] == 200
    query = '?'+urlencode(dict(q='سلسلة تجريبية', sku=sku, key=key_a))
    match = dash(query)['rows']
    assert len(match) == 1 and (match[0]['state'], match[0]['quantity'], match[0]['threshold']) == ('healthy', 6, 3)
    older = notices()[-1]
    assert action('read', id=older['id'])[0] == 200
    assert action('read', id=older['id'])[0] == 200
    assert next(n for n in notices() if n['id'] == older['id'])['readAt'] is not None
    assert all(inbox.delivered_keys['chain-stock/'+n['id']] == 1 for n in notices())
    code, untouched = save(product, product['revision'], [edit(key_a, 6, 6)])
    assert code == 200, untouched
    assert expect_history(key_a, alert_a) == after_parallel
    # An explicit increase and reduction are catalogue corrections in the same staff-managed ledger.
    product = untouched['product']
    for old, new in [(6, 10), (10, 6)]:
        code, changed = save(product, product['revision'], [edit(key_a, old, new)])
        assert code == 200, changed
        product = changed['product']
        alert_a.append(('correction', new-old, new))
    expect_history(key_a, alert_a)
    assert counts() == [6, 0]
    assert expect_history(key_b, alert_b) == b_ids
    # Page through an independent tuple while a newer restock is committed between the two reads.
    def add_history_piece(quantity):
        code, receipt = add_stock(quantity, key=key_b, stock_sku=first_sku)
        balance = first_b[-1][2] + quantity
        assert code == 200 and receipt['quantity'] == balance, (code, receipt)
        first_b.append(('restock', quantity, balance))

    while len(first_b) < 23:
        add_history_piece(1)
    original_ids = expect_history(key_b, first_b, stock_sku=first_sku)
    original_balances = [row[2] for row in reversed(first_b)]
    code, newest = api(history_path(first_sku, key_b), admin=True)
    assert code == 200 and len(newest['entries']) == 20 and newest['nextBefore'], (code, newest)
    cursor = newest['nextBefore']
    add_history_piece(3)
    code, older = api(history_path(first_sku, key_b, cursor), admin=True)
    assert code == 200 and len(older['entries']) == 3 and older['nextBefore'] is None, (code, older)
    saved_pages = newest['entries'] + older['entries']
    assert [row['id'] for row in saved_pages] == original_ids
    assert [row['balance'] for row in saved_pages] == original_balances
    assert expect_history(key_b, first_b, stock_sku=first_sku)[1:] == original_ids
    for other_sku, other_key in [(sku, key_b), (first_sku, key_a)]:
        code, wrong_tuple = api(history_path(other_sku, other_key, cursor), admin=True)
        assert code == 400 and wrong_tuple.get('field') == 'before', (code, wrong_tuple)
    return dict(sku=sku, key=key_a, soldOutKey=key_b, archivedSku=first_sku, archivedKey=key_a,
                historyQuoteId=quote_sources[token][0], historyEnquiryId=quote_sources[token][1])


if __name__ == '__main__':
    fixture = runpy.run_path(str(Path(__file__).with_name('tide-quote-flow.py')))
    with fixture['mailbox'](0) as (port, mail), fixture['local_worker'](port) as worker:
        run(worker, mail, fixture['HEADERS'])
    print('Chain stock approval, restock, alert and history checks passed.')
