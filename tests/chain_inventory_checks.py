"""Exercise competing customer approvals on a disposable Dukaan Worker and test inbox."""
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

    def api(path, data=None, admin=False, form=False):
        headers = dict(admin_headers) if admin else {}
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
    def issue(lines, locale):
        status, result = enquire(lines, locale)
        assert status == 201, result
        eid = result['id']
        offer = api('/api/admin?id=' + eid, admin=True)[1]['serviceQuote']
        items = [dict(description=i['labels'][locale], quantity=i['quantity'], price=i['price']) for i in offer['items']]
        status, q = api('/api/admin', dict(action='quote', id=eid, language=locale, items=items,
                        validUntil=str(date.today()+timedelta(days=10))), admin=True)
        assert status == 201, q
        sent = api('/api/quote-send', dict(enquiryId=eid, quoteId=q['id']), admin=True)
        assert sent[0] == 200, sent
        return re.search(r'quote\.html#([0-9a-f]{64})', inbox['quote/'+q['id']]['text']).group(1)
    def respond(token, action, **extra):
        return api('/api/quote-access', dict(token=token, action=action, **extra))

    a, b = line(key_a, 1, 'Noor'), line(key_b, 2, 'لينا')
    assert counts() == [1, 3]
    too_many = enquire([a, line(key_a, 1, 'Rana')], 'ar')
    assert too_many[0] == 409 and (too_many[1]['available'], too_many[1]['requested']) == (1, 2), too_many
    for action in ['decline', 'request-changes']:
        assert respond(issue([a], 'ar'), action, note='تعديل الكمية')[0] == 200
        assert counts() == [1, 3]
    tokens = [issue([a, b], 'en'), issue([a], 'ar')]
    assert counts() == [1, 3]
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

    stale = save(product, product['revision'], [edit(key_a, 1, 8)])
    assert stale[0] == 409 and stale[1]['error'] == 'stock_conflict', stale
    status, untouched = save(product, product['revision'], [])
    assert status == 200 and untouched['product']['quoteRevision'] == product['quoteRevision'], untouched
    assert counts()[0] == 0
    status, restocked = save(untouched['product'], untouched['product']['revision'], [edit(key_a, 0, 1)])
    assert status == 200 and restocked['product']['quoteRevision'] == product['quoteRevision'], restocked
    assert respond(tokens[loser], 'approve')[0] == 200
    assert counts() == [0, 1]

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


if __name__ == '__main__':
    fixture = runpy.run_path(str(Path(__file__).with_name('tide-quote-flow.py')))
    with fixture['mailbox'](0) as (port, mail), fixture['local_worker'](port) as worker:
        run(worker, mail, fixture['HEADERS'])
    print('Chain stock approval and restock checks passed.')
