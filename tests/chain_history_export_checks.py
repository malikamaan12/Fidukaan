"""Check filtered inventory history and its two CSV languages on a disposable Dukaan Worker."""
import codecs
import csv
import io
import json
import runpy
import sqlite3
from contextlib import closing
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import NamedTuple
from urllib.error import HTTPError
from urllib.parse import urlencode, urlsplit
from urllib.request import Request, urlopen
from uuid import uuid4

from fresh_quote_checks import fixture_database


DOHA = timezone(timedelta(hours=3))
DAY = 86_400_000
START = int(datetime(2028, 2, 29, tzinfo=DOHA).timestamp() * 1000)
KEY = 'cable|47.5|rose|satin'
TITLES = {
    'en': ['SKU', 'Product', 'Chain style', 'Length (cm)', 'Metal colour', 'Finish', 'Date and time (Qatar)',
           'Movement type', 'Pieces added', 'Pieces deducted', 'Balance after', 'Quote reference'],
    'ar': ['رمز المنتج', 'المنتج', 'نوع السلسلة', 'الطول (سم)', 'لون المعدن', 'التشطيب', 'التاريخ والوقت (قطر)',
           'نوع الحركة', 'القطع المضافة', 'القطع المخصومة', 'الرصيد بعد الحركة', 'مرجع عرض السعر'],
}
MOVEMENTS = {
    'opening': ['Opening balance', 'الرصيد الافتتاحي'], 'quote_approved': ['Quote approved', 'تمت الموافقة على عرض السعر'],
    'restock': ['Stock received', 'توريد مخزون'], 'correction': ['Stock correction', 'تصحيح المخزون'],
    'tracking_ended': ['Tracking ended', 'انتهت متابعة المخزون'],
}


class Event(NamedTuple):
    kind: str
    change: int | None
    balance: int | None
    time: int
    quote: str | None = None


def seed_history(database, sku, revision):
    """All rows belong to the disposable SKU created by the API for this invocation."""
    old_quote, quote, enquiry = (str(uuid4()) for _ in range(3))
    legacy = [
        Event('restock', 2, 12, START-DAY-1),
        Event('quote_approved', -4, 8, START-DAY, old_quote),
        Event('correction', None, 10, START-1),
    ]
    events = [
        Event('opening', None, 10, START),
        Event('quote_approved', -2, 8, START+1, quote),
        Event('correction', 4, 12, START+DAY//2),
        Event('restock', 2, 14, START+DAY-1),
        Event('tracking_ended', None, None, START+DAY),
        Event('opening', None, 14, START+DAY+1000),
    ]
    events.extend(Event('restock', 1, 15+i, START+2*DAY+i*1000) for i in range(253))
    with closing(sqlite3.connect(database, timeout=15)) as db, db:
        db.execute("""INSERT INTO enquiries (id,name,email,service,details,language,status,created_at)
            VALUES (?, 'Stock export fixture', 'stock@example.invalid', 'gifts', '', 'en', 'accepted', ?)""",
                   (enquiry, START-2*DAY))
        for q, n in [(old_quote, 4), (quote, 2)]:
            db.execute("""INSERT INTO quotes (id,enquiry_id,items,status,created_at,chain_requirements)
                VALUES (?,?, '[]','accepted',?,?)""", (q, enquiry, START-2*DAY,
                       json.dumps([{'sku': sku, 'key': KEY, 'quantity': n}])))
        db.execute("""INSERT INTO shop_chain_restocks
            (request_id,sku_key,combination_key,added,result_quantity,created_at) VALUES (?,?,?,?,?,?)""",
                   (str(uuid4()), sku, KEY, 2, 12, legacy[0].time))
        for entry, source in [(legacy[1], 'quote/'+old_quote), (legacy[2], 'catalogue/'+str(uuid4()))]:
            db.execute("""INSERT INTO shop_chain_alerts
                (id,source,sku_key,combination_key,kind,quantity,catalogue_revision,created_at,mail_state)
                VALUES (?,?,?,?,'low',?,?,?,'sent')""",
                       (str(uuid4()), source, sku, KEY, entry.balance, revision, entry.time))
        moved = db.execute("""UPDATE shop_chain_movements SET created_at=?
            WHERE sku_key=? AND combination_key=? AND kind='opening' AND balance=10""", (START, sku, KEY))
        assert moved.rowcount == 1, 'Expected the opening balance created through the catalogue API'
        db.executemany("""INSERT INTO shop_chain_movements
            (sku_key,combination_key,kind,source,change,balance,created_at,quote_id,catalogue_revision)
            VALUES (?,?,?,?,?,?,?,?,?)""", [(sku, KEY, e.kind, 'quote/'+e.quote if e.quote else 'fixture/'+str(uuid4()),
                        e.change, e.balance, e.time, e.quote, revision) for e in events[1:]])
        changed = db.execute('UPDATE shop_chain_stock SET quantity=? WHERE sku_key=? AND combination_key=?',
                             (events[-1].balance, sku, KEY))
        assert changed.rowcount == 1
    return list(reversed(legacy + events))


def read_csv(raw, has_header, lang):
    assert raw.startswith(codecs.BOM_UTF8) is has_header
    assert raw.count(codecs.BOM_UTF8) == int(has_header)
    assert raw.endswith(b'\r\n') and b'\n' not in raw.replace(b'\r\n', b'')
    rows = list(csv.reader(io.StringIO(raw.decode('utf-8-sig'), newline='')))
    if has_header:
        assert rows.pop(0) == TITLES[lang], rows[:1]
    assert all(len(r) == len(TITLES[lang]) and r != TITLES[lang] for r in rows)
    return rows


def check_csv_rows(rows, events, sku, locale, names, styles):
    i = int(locale == 'ar')
    unknown = ['Unknown', 'غير معروف'][i]
    assert len(rows) == len(events), (len(rows), len(events))
    for row, event in zip(rows, events):
        assert row[:6] == [sku, names[i], styles[i], '47.5', ['Rose gold', 'ذهبي وردي'][i],
                           ['Satin', 'ساتان مطفأ'][i]], row
        stamp = datetime.fromtimestamp(event.time / 1000, DOHA).strftime('%Y-%m-%d %H:%M:%S')
        assert row[6:8] == [stamp, MOVEMENTS[event.kind][i]], row
        added, deducted, balance, quote = row[8:]
        if event.kind in ('opening', 'tracking_ended'):
            assert (added, deducted) == ('', ''), row
        elif event.change is None:
            assert unknown in (added, deducted) and {added, deducted} <= {'', unknown}, row
        elif event.change > 0:
            assert added == str(event.change) and deducted in ('', '0'), row
        else:
            assert deducted == str(-event.change) and added in ('', '0'), row
        assert balance == (['Untracked', 'غير متابَع'][i] if event.kind == 'tracking_ended' else str(event.balance)), row
        assert quote == (event.quote or ''), row


def run(base, admin_headers, state, inventory_fixture=None):
    origin = urlsplit(base)
    state = Path(state).resolve()
    assert origin.scheme == 'http' and origin.hostname == '127.0.0.1' and origin.port
    assert state.name == 'state' and state.parent.name.startswith('dukaan-tide-'), state
    database = fixture_database(state)
    sku = 'qa-export-' + uuid4().hex[:10]
    names, styles = ['Studio, "sample" necklace', 'قلادة، "عيّنة"'], ['Cable, "fine"', 'سلسلة، "رفيعة"']
    config = dict(sku=sku, template='name-necklace', name=names, description=['Fixture necklace', 'قلادة تجريبية'],
                  unit=90, setup=10, active=True, chainCombinationVersion=1, chainStockVersion=1,
                  chainStockEdits=[dict(key=KEY, expected=None, quantity=10)],
                  necklaceOptions={'chainStyle': {'cable': dict(label=styles,
                      profile=dict(pattern='cable', width=100, length=100, thickness=100),
                      combinations=[dict(length='47.5', metal='rose', finish='satin', priceMinor=2275, available=True)])}})

    def request(path, data=None, headers=None):
        effective = dict(admin_headers if headers is None else headers)
        if data is not None:
            effective['Content-Type'] = 'application/json'
        req = Request(base+path, data=None if data is None else json.dumps(data).encode(), headers=effective)
        try:
            response = urlopen(req, timeout=20)
        except HTTPError as err:
            response = err
        with response:
            return response.status, response.headers, response.read()

    def get(params, headers=None):
        query = {'view': 'history', 'sku': sku, 'key': KEY, **params}
        return request('/api/admin/inventory?'+urlencode(query), headers=headers)

    def export(params, lang, first=True):
        code, headers, raw = get({'format': 'csv', 'lang': lang, **params})
        assert code == 200, (code, raw[:500])
        assert headers.get_content_type() == 'text/csv' and 'attachment' in headers['Content-Disposition'], headers
        return headers, raw, read_csv(raw, first, lang)

    def history(params):
        entries, cursors = [], []
        while True:
            query = dict(params, **({'before': cursors[-1]} if cursors else {}))
            code, _, raw = get(query)
            assert code == 200, (code, raw[:500])
            page = json.loads(raw)
            assert (page['sku'], page['key']) == (sku, KEY) and page['legacyPartial'] is True, page
            entries.extend(Event(e['kind'], e['change'], e['balance'], e['occurredAt'], e['quoteId']) for e in page['entries'])
            if not page['nextBefore']:
                break
            assert page['entries'] and page['nextBefore'] not in cursors
            cursors.append(page['nextBefore'])
        return entries, cursors

    code, _, raw = request('/api/admin/catalogue', {'action': 'save', 'expectedRevision': None, 'product': config})
    assert code == 201, (code, raw[:500])
    revision = json.loads(raw)['product']['revision']
    events = seed_history(database, sku, revision)
    leap_day = {'from': '2028-02-29', 'to': '2028-02-29'}
    bulk_day = {'from': '2028-03-02', 'to': '2028-03-02', 'kind': 'restock'}
    feb_events = [e for e in events if START <= e.time < START+DAY]
    bulk = [e for e in events if e.time >= START+2*DAY]
    assert len(feb_events) == 4 and len(bulk) == 253
    for params, expected in [
        ({'kind': 'all'}, events), (leap_day, feb_events),
        ({'to': '2028-02-28'}, [e for e in events if e.time < START]),
        ({'from': '2028-03-01'}, [e for e in events if e.time >= START+DAY]),
        ({'from': '2028-03-03'}, []),
    ]:
        assert history(params)[0] == expected, params
    for kind in MOVEMENTS:
        assert history({'kind': kind})[0] == [e for e in events if e.kind == kind], kind
        assert history(dict(leap_day, kind=kind))[0] == [e for e in feb_events if e.kind == kind], kind
    bulk_rows, cursors = history(bulk_day)
    assert bulk_rows == bulk and cursors
    for changed in [{'from': '2028-03-01'}, {'to': '2028-03-03'}, {'kind': 'all'}]:
        code, _, raw = get({**bulk_day, **changed, 'before': cursors[0]})
        assert code == 400 and json.loads(raw).get('field') == 'before', (code, raw)
    invalid = [{'from': '2028-03-02', 'to': '2028-03-01'}, {'from': '2027-02-29'}, {'to': '2028-02-30'},
               {'from': '2028-2-29'}, {'from': '2028-02-29T00:00:00Z'}, {'kind': 'any'}]
    for params in invalid:
        for fmt in [{}, {'format': 'csv', 'lang': 'en'}]:
            code, _, raw = get({**params, **fmt})
            assert code == 400, (params, code, raw[:300])
    for headers in [{}, {'oai-authenticated-user-id':'fixture-shopper', 'oai-authenticated-user-email':'shopper@example.invalid'}]:
        for params in [leap_day, dict(leap_day, format='csv', lang='ar'), dict(bulk_day, format='csv', part='1', lang='en')]:
            code, response_headers, _ = get(params, headers=headers)
            assert code == 403 and response_headers.get_content_type() != 'text/csv'

    for lang in ('en', 'ar'):
        for params, wanted in [({}, events), (dict(leap_day, kind='quote_approved'), [e for e in feb_events if e.kind == 'quote_approved']),
                               ({'from': '2028-03-03'}, [])]:
            _, _, rows = export(params, lang)
            check_csv_rows(rows, wanted, sku, lang, names, styles)
    bulk_exports = {}
    for lang in ('en', 'ar'):
        _, full, rows = export(bulk_day, lang)
        check_csv_rows(rows, bulk, sku, lang, names, styles)
        headers, chunk, first_rows = export(dict(bulk_day, part='1'), lang)
        assert len(first_rows) == 250 and first_rows == rows[:250]
        assert headers['X-History-Next'] and headers['X-History-Revision']
        bulk_exports[lang] = (full, chunk, headers['X-History-Next'], headers['X-History-Revision'])

    renamed = dict(config, name=['Revised sample necklace', 'قلادة تجريبية منقّحة'], chainStockEdits=[])
    renamed_style = dict(config['necklaceOptions']['chainStyle']['cable'], label=['Revised cable', 'سلسلة منقّحة'])
    renamed['necklaceOptions'] = {'chainStyle': {'cable': renamed_style}}
    code, _, raw = request('/api/admin/catalogue', {'action':'save','product':renamed,'expectedRevision':revision})
    assert code == 200, (code, raw[:500])
    for lang, (full, first_chunk, cursor, frozen) in bulk_exports.items():
        headers, last_chunk, rows = export(dict(bulk_day, part='1', before=cursor, revision=frozen), lang, first=False)
        assert not headers.get('X-History-Next') and len(rows) == 3
        assert first_chunk+last_chunk == full
        check_csv_rows(rows, bulk[-3:], sku, lang, names, styles)
        _, _, fresh = export(leap_day, lang)
        check_csv_rows(fresh, feb_events, sku, lang, renamed['name'], renamed_style['label'])

    if inventory_fixture:
        code, _, raw = get({'sku': inventory_fixture['sku'], 'key': inventory_fixture['key'], 'kind': 'quote_approved'})
        assert code == 200
        actual_quote_ids = {e['quoteId'] for e in json.loads(raw)['entries']}
        assert inventory_fixture['historyQuoteId'] in actual_quote_ids
    return dict(sku=sku, key=KEY, date='2028-02-29', dateCount=len(feb_events), bulkDate='2028-03-02',
                bulkCount=len(bulk), total=len(events), legacyDate='2028-02-28')


if __name__ == '__main__':
    fixture = runpy.run_path(str(Path(__file__).with_name('tide-quote-flow.py')))
    with fixture['mailbox'](0) as (port, _), fixture['local_worker'](port, include_state=True) as (worker, state):
        run(worker, fixture['HEADERS'], state)
    print('Filtered chain history and English and Arabic CSV checks passed.')
