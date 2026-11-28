"""Exercise the staff stock report on one disposable Worker and its isolated D1 database."""
import codecs
import csv
import io
import json
import runpy
import sqlite3
from contextlib import closing
from pathlib import Path
from urllib.error import HTTPError
from urllib.parse import urlencode, urlsplit
from urllib.request import Request, urlopen
from uuid import uuid4

from chain_history_export_checks import DAY, KEY, START, TITLES, seed_history
from fresh_quote_checks import fixture_database


ZERO = 'cable|62|silver|polished'
CARRY = 'cable|63|gold|polished'
ENDED = 'cable|64|gold|satin'
OLD_STOCK = 'cable|65|silver|satin'
SPARSE = 'cable|66|rose|polished'
NEVER_TRACKED = 'cable|68|gold|satin'
LEAP_DAY = {'from': '2028-02-29', 'to': '2028-02-29'}
METALS = {'gold': ('Yellow gold', 'ذهبي أصفر'), 'rose': ('Rose gold', 'ذهبي وردي'), 'silver': ('Silver', 'فضي')}
FINISHES = {'satin': ('Satin', 'ساتان مطفأ'), 'polished': ('Polished', 'لامع مصقول')}
STYLES = {'cable': ['Fine cable', 'سلسلة رفيعة'], 'curb': ['Curb chain', 'سلسلة مسطحة'],
          'figaro': ['Figaro chain', 'سلسلة فيغارو']}


def make_product(sku, names, opening, unrecorded=()):
    styles = {}
    for key in [*opening, *unrecorded]:
        code, length, metal, finish = key.split('|')
        style = styles.setdefault(code, dict(label=STYLES[code],
                                  profile=dict(pattern=code, width=100, length=100, thickness=100), combinations=[]))
        style['combinations'].append(dict(length=length, metal=metal, finish=finish, priceMinor=1900, available=True))
    return dict(sku=sku, template='name-necklace', name=names, description=['Report sample', 'عيّنة التقرير'],
                unit=90, setup=8, active=True, chainCombinationVersion=1, chainStockVersion=1,
                necklaceOptions={'chainStyle': styles},
                chainStockEdits=[dict(key=k, expected=None, quantity=v) for k,v in opening.items()])


def populate(database, primary, secondary, bulk, bulk_openings, revisions):
    primary_id, second_id, bulk_id = primary.lower(), secondary.lower(), bulk.lower()
    known = seed_history(database, primary_id, revisions[primary])
    approved = next(event for event in known if event.quote and START <= event.time < START+DAY)
    quote_id, enquiry_id, receipt = (str(uuid4()) for _ in range(3))
    with closing(sqlite3.connect(database, timeout=15)) as db, db:
        for sku, revision in revisions.items():
            changed = db.execute('UPDATE shop_product_versions SET updated_at=? WHERE sku_key=? AND revision=?',
                                 (START-3*DAY, sku.lower(), revision))
            assert changed.rowcount == 1
        # Existing legacy receipts and alerts are also present beside their matching new ledger entry.
        query = """UPDATE shop_chain_movements SET source=?
            WHERE sku_key=? AND combination_key=? AND kind='restock' AND created_at=?"""
        assert db.execute(query, ('restock/'+receipt, primary_id, KEY, START+DAY-1)).rowcount == 1
        db.execute("""INSERT INTO shop_chain_restocks (request_id,sku_key,combination_key,added,result_quantity,created_at)
            VALUES (?,?,?,2,14,?)""", (receipt, primary_id, KEY, START+DAY-1))
        db.execute("""INSERT INTO shop_chain_alerts
            (id,source,sku_key,combination_key,kind,quantity,catalogue_revision,created_at,mail_state)
            VALUES (?,?,?,?,'low',8,?,?,'sent')""", (str(uuid4()), 'quote/'+approved.quote, primary_id, KEY,
                     revisions[primary], approved.time))

        # Corrections and receipts may share a clock tick. Commit sequence chooses the closing balance.
        db.execute("""INSERT INTO enquiries (id,name,email,service,details,language,status,created_at)
            VALUES (?, 'Inventory report', 'report@example.invalid', 'gifts', '', 'ar', 'accepted', ?)""",
                   (enquiry_id, START-DAY))
        db.execute("""INSERT INTO quotes (id,enquiry_id,items,status,created_at,chain_requirements)
            VALUES (?,?,'[]','accepted',?,?)""", (quote_id, enquiry_id, START-DAY,
                   json.dumps([dict(sku=second_id, key=KEY, quantity=2)])))
        for sku in (primary_id, second_id, bulk_id):
            db.execute("""UPDATE shop_chain_movements SET created_at=?
                WHERE sku_key=? AND kind='opening' AND (sku_key<>? OR combination_key<>?)""",
                       (START-1, sku, primary_id, KEY))
        rows = [
            (primary, ZERO, 'correction', -2, 0, START, None),
            (primary, ENDED, 'tracking_ended', None, None, START+DAY//2, None),
            (secondary, KEY, 'quote_approved', -2, 13, START+1, quote_id),
            (secondary, KEY, 'restock', 3, 16, START+DAY-1, None),
            (secondary, KEY, 'correction', -6, 10, START+DAY-1, None),
            (secondary, KEY, 'restock', 2, 12, START+DAY, None),
        ]
        rows.extend((bulk, key, 'restock', 1, n+1, START+9000, None) for key,n in bulk_openings.items())
        db.executemany("""INSERT INTO shop_chain_movements
            (sku_key,combination_key,kind,source,change,balance,created_at,quote_id,catalogue_revision)
            VALUES (?,?,?,?,?,?,?,?,?)""", [(sku.lower(), key, kind, 'quote/'+q if q else 'qa/'+str(uuid4()),
                        change, after, time, q, revisions[sku]) for sku,key,kind,change,after,time,q in rows])
        db.execute('UPDATE shop_chain_stock SET quantity=0 WHERE sku_key=? AND combination_key=?', (primary_id, ZERO))
        db.execute('DELETE FROM shop_chain_stock WHERE sku_key=? AND combination_key=?', (primary_id, ENDED))
        db.execute('INSERT INTO shop_chain_stock (sku_key,combination_key,quantity,state) VALUES (?,?,9,1)',
                   (primary_id, OLD_STOCK))
        db.execute("""INSERT INTO shop_chain_restocks
            (request_id,sku_key,combination_key,added,result_quantity,created_at) VALUES (?,?,?,3,9,?)""",
                   (str(uuid4()), primary_id, SPARSE, START+DAY//2))
        db.execute('UPDATE shop_chain_stock SET quantity=12 WHERE sku_key=? AND combination_key=?', (second_id, KEY))
        updated = db.execute('UPDATE shop_chain_stock SET quantity=quantity+1 WHERE sku_key=?', (bulk_id,))
        assert updated.rowcount == len(bulk_openings)
        primary_enquiry = db.execute('SELECT enquiry_id FROM quotes WHERE id=?',(approved.quote,)).fetchone()[0]
    return approved.quote, primary_enquiry, quote_id, enquiry_id


def csv_table(raw, header, language):
    assert raw.count(codecs.BOM_UTF8) == int(header) and raw.startswith(codecs.BOM_UTF8) == header
    assert raw.endswith(b'\r\n') and b'\n' not in raw.replace(b'\r\n', b'')
    rows = list(csv.reader(io.StringIO(raw.decode('utf-8-sig'), newline='')))
    if header:
        columns = rows.pop(0)
        assert columns[:6] == TITLES[language][:6] and len(columns) == len(set(columns)) == 10, columns
        if language == 'en':
            assert columns[6:] == ['Total pieces added', 'Total pieces deducted', 'Closing balance', 'History coverage'], columns
        else:
            assert columns[6:] == ['إجمالي القطع المضافة', 'إجمالي القطع المخصومة', 'الرصيد الختامي', 'تغطية السجل'], columns
        assert columns not in rows
    assert all(len(row) == 10 for row in rows)
    return rows


def csv_matches(data, rows, language):
    i = int(language == 'ar')
    assert len(data) == len(rows)
    for exported, row in zip(data,rows):
        assert exported[:6] == [row['sku'], row['product'][i], row['chain'][i], str(row['length']),
                                METALS[row['metal']][i], FINISHES[row['finish']][i]], (row, exported)
        unknown = ('Unknown','غير معروف')[i]
        expected = [unknown if row[v] is None else str(row[v]) for v in ('added','deducted')]
        if row['closingState'] == 'known':
            expected.append(str(row['closing']))
        else:
            expected.append(('Untracked','غير متابَع')[i] if row['closingState'] == 'untracked' else unknown)
        assert exported[6:9] == expected, (exported, expected)
        coverage = ('Partial history','سجل جزئي') if row['partial'] else ('Complete','مكتمل')
        assert exported[9] == coverage[i], exported


def run(base, headers, state):
    origin, state = urlsplit(base), Path(state).resolve()
    assert origin.scheme == 'http' and origin.hostname == '127.0.0.1' and origin.port
    assert state.name == 'state' and state.parent.name.startswith('dukaan-tide-')
    database = fixture_database(state)
    run_id = uuid4().hex[:9]
    primary, second, bulk = (f'qa-report-{code}-{run_id}' for code in ('a','b','lots'))
    bulk_openings = {}
    for index in range(253):
        code = ('cable','curb','figaro')[index//85]
        bulk_openings[f'{code}|{30+index%85}|gold|polished'] = index

    def request(path, data=None, identity=None):
        auth = dict(headers if identity is None else identity)
        if data is not None:
            auth['Content-Type'] = 'application/json'
        req = Request(base+path, headers=auth, data=None if data is None else json.dumps(data).encode())
        try:
            response = urlopen(req, timeout=35)
        except HTTPError as ex:
            response = ex
        with response:
            return response.status, response.headers, response.read()

    def get(params, identity=None):
        return request('/api/admin/inventory?'+urlencode({'view':'report', **params}), identity=identity)

    def pages(params):
        rows, snapshot, total = [], None, None
        for number in range(200):
            query = dict(params, page=number)
            if snapshot:
                query['snapshot'] = snapshot
            code, _, raw = get(query)
            assert code == 200, (query, code, raw[:500])
            page = json.loads(raw)
            assert (page['section'],page['page'],page['pageSize']) == (params['section'],number,25), page
            if snapshot is None:
                snapshot, total = page['snapshot'], page['total']
                assert isinstance(snapshot,str) and snapshot and isinstance(total,int)
            assert (snapshot,total) == (page['snapshot'],page['total'])
            assert len(page['rows']) == min(25,total-len(rows)), (len(rows), page)
            rows.extend(page['rows'])
            if len(rows) == total:
                break
        else:
            raise AssertionError('The report did not reach its reported row count')
        ids = [r['id'] if params['section']=='movements' else (r['sku'],r['key']) for r in rows]
        assert len(set(ids)) == total
        return rows, snapshot

    def summary(sku, filters):
        rows, _ = pages({'section':'summary','sku':sku, **filters})
        assert all(r['sku'].lower() == sku.lower() for r in rows)
        return {r['key']: r for r in rows}

    def check(row, added, deducted, closing, state, count):
        assert (row['added'],row['deducted'],row['closing'],row['closingState'],row['movementCount']) == (
            added,deducted,closing,state,count), row
        assert isinstance(row['partial'], bool), row

    def download(params, language, first=True):
        code, hdr, raw = get({'format':'csv','lang':language, **params})
        assert code == 200 and hdr.get_content_type() == 'text/csv' and 'attachment' in hdr['Content-Disposition'], (code, raw[:500])
        return hdr, raw, csv_table(raw, first, language)

    products = [
        make_product(primary, ['Pearl, "sample" collection','مجموعة "اللؤلؤ"، التجريبية'],
                     {KEY:10, ZERO:2, CARRY:7, ENDED:4}, [OLD_STOCK,SPARSE,NEVER_TRACKED]),
        make_product(second, ['Doha chain','سلسلة الدوحة'], {KEY:15}),
        make_product(bulk, ['Chain size samples','عيّنات مقاسات السلاسل'], bulk_openings),
    ]
    revisions = {}
    for product in products:
        code, _, body = request('/api/admin/catalogue', {'action':'save', 'expectedRevision':None, 'product':product})
        assert code == 201, (code,body[:500])
        revisions[product['sku']] = json.loads(body)['product']['revision']
    primary_quote, primary_enquiry, quote, enquiry = populate(database,primary,second,bulk,bulk_openings,revisions)

    # Totals use the selected movements. The balance includes every kind through the end of the Doha date.
    report = summary(primary.upper(), dict(LEAP_DAY,kind=''))
    check(report[KEY], 6, 2, 14, 'known', 4)
    check(report[ZERO], 0, 2, 0, 'known', 1)
    check(report[CARRY], 0, 0, 7, 'known', 0)
    check(report[ENDED], 0, 0, None, 'untracked', 1)
    assert report[OLD_STOCK]['closing'] is None and report[OLD_STOCK]['closingState']=='unknown' and report[OLD_STOCK]['partial']
    assert report[SPARSE]['closing'] is None and report[SPARSE]['closingState']=='unknown' and report[SPARSE]['partial']
    only = summary(primary, dict(LEAP_DAY,kind='correction'))
    assert set(only) == {KEY,ZERO}
    check(only[KEY], 4, 0, 14, 'known', 1)
    check(only[ZERO], 0, 2, 0, 'known', 1)
    check(summary(primary, {})[NEVER_TRACKED], 0, 0, None, 'untracked', 0)
    assert NEVER_TRACKED not in summary(primary, {'kind':'opening'})
    assert summary(primary[:-3], LEAP_DAY) == {}, 'A valid SKU prefix must not match the full listing code'
    check(summary(second, LEAP_DAY)[KEY], 3, 8, 10, 'known', 3)
    check(summary(second, dict(LEAP_DAY,kind='restock'))[KEY], 3, 0, 10, 'known', 1)
    check(summary(second, {'to':'2028-02-28'})[KEY], 0, 0, 15, 'known', 1)
    check(summary(second, {'from':'2028-03-01','to':'2028-03-01'})[KEY], 2, 0, 12, 'known', 1)

    combined, _ = pages({'section':'summary', 'kind':'correction', **LEAP_DAY})
    ours = {(r['sku'].lower(),r['key']):r for r in combined if r['sku'].lower() in (primary,second,bulk)}
    assert set(ours) == {(primary,KEY),(primary,ZERO),(second,KEY)}
    check(ours[(second,KEY)], 0, 6, 10, 'known', 1)
    all_summaries, _ = pages({'section':'summary', **LEAP_DAY})
    across = {(r['sku'].lower(),r['key']):r for r in all_summaries}
    assert all(across[(primary,key)] == row for key,row in report.items())
    assert set(bulk_openings) == {key for (sku,key) in across if sku == bulk}
    check(across[(second,KEY)], 3, 8, 10, 'known', 3)
    all_sales, _ = pages({'section':'movements','kind':'quote_approved', **LEAP_DAY})
    pairs = {(r['sku'].lower(),r['key'],r['quoteId'],r['enquiryId'],r['change'],r['balance'])
             for r in all_sales if r['sku'].lower() in (primary,second,bulk)}
    assert pairs == {(primary,KEY,primary_quote,primary_enquiry,-2,8),(second,KEY,quote,enquiry,-2,13)}, pairs
    global_changes, _ = pages({'section':'movements','kind':'correction', **LEAP_DAY})
    dates = [r['occurredAt'] for r in global_changes]
    assert dates == sorted(dates, reverse=True), dates
    # The midnight correction was inserted after the noon correction. Across SKUs event time wins.
    own_changes = [(r['sku'].lower(),r['key'],r['change'],r['occurredAt']) for r in global_changes
                   if r['sku'].lower() in (primary,second,bulk)]
    assert own_changes == [(second,KEY,-6,START+DAY-1),(primary,KEY,4,START+DAY//2),(primary,ZERO,-2,START)], own_changes
    detail, _ = pages({'section':'movements','sku':second.upper(), **LEAP_DAY})
    assert [(r['kind'],r['change'],r['balance']) for r in detail] == [
        ('correction',-6,10),('restock',3,16),('quote_approved',-2,13)], detail
    assert detail[0]['occurredAt'] == detail[1]['occurredAt'] == START+DAY-1
    assert (detail[2]['quoteId'],detail[2]['enquiryId']) == (quote,enquiry)
    legacy = summary(primary, {'from':'2028-02-28','to':'2028-02-28'})[KEY]
    # This observation is at the last millisecond of the day. SPARSE above leaves hours unobserved.
    check(legacy, 0, None, 10, 'known', 2)
    assert legacy['partial'], legacy
    old_detail, _ = pages({'section':'movements','sku':primary,'kind':'correction','from':'2028-02-28','to':'2028-02-28'})
    assert len(old_detail)==1 and old_detail[0]['change'] is None and old_detail[0]['balance']==10, old_detail

    bulk_query = {'section':'summary','sku':bulk, 'kind':'restock', **LEAP_DAY}
    ordered, snapshot = pages(bulk_query)
    assert len(ordered) == 253 and {r['key'] for r in ordered} == set(bulk_openings)
    for row in ordered:
        check(row, 1, 0, bulk_openings[row['key']]+1, 'known', 1)
        assert row['partial'] is False and row['chain'] == STYLES[row['key'].split('|')[0]]
    selected, selected_snapshot = pages({'section':'summary','sku':primary, **LEAP_DAY})
    for lang in ('en','ar'):
        _, _, rendered = download({'sku':primary,'snapshot':selected_snapshot, **LEAP_DAY}, lang)
        csv_matches(rendered, selected, lang)
        _, full, data = download(dict(bulk_query,snapshot=snapshot), lang)
        csv_matches(data, ordered, lang)
        part0, raw0, data0 = download(dict(bulk_query,part=1,page=0,snapshot=snapshot),lang)
        assert part0['X-Report-Snapshot'] == snapshot and part0['X-Report-Next'] == '1' and len(data0)==250, part0
        part1, raw1, data1 = download(dict(bulk_query,part=1,page=1,snapshot=snapshot),lang,first=False)
        assert part1['X-Report-Snapshot'] == snapshot and not part1.get('X-Report-Next') and len(data1)==3, part1
        assert data0+data1 == data and raw0+raw1 == full
        _, _, empty = download({'sku':second,'kind':'tracking_ended', **LEAP_DAY},lang)
        assert empty == []

    shopper = {'oai-authenticated-user-id':'report-customer','oai-authenticated-user-email':'report@example.invalid'}
    for identity in ({},shopper):
        for opts in ({'section':'summary'},{'section':'movements'},{'format':'csv','lang':'ar'}):
            code, hdr, _ = get({'sku':primary, **opts},identity)
            assert code == 403 and hdr.get_content_type()!='text/csv', code
    for invalid in [{'section':'other'}, {'page':'-1'}, {'page':'0.4'}, {'kind':'everything'},
                    {'from':'2027-02-29'}, {'from':'2028-03-01','to':'2028-02-29'}, {'sku':'bad sku'},
                    {'snapshot':'invalid'}, {'format':'csv','lang':'zz'}]:
        code, _, raw = get({'section':'summary', **invalid})
        assert code == 400, (invalid,code,raw[:200])

    # The next page and the next CSV chunk must reject a changed catalogue/stock snapshot.
    for_change = {'section':'summary','sku':bulk}
    _, old = pages(for_change)
    changed_key = next(iter(bulk_openings))
    status, _, raw = request('/api/admin/inventory', dict(action='restock',sku=bulk,key=changed_key,add=3,requestId=str(uuid4())))
    assert status == 200, (status,raw[:200])
    for extra in [{'page':1}, {'format':'csv','lang':'ar','part':1,'page':1}]:
        code, hdr, raw = get({**for_change, **extra,'snapshot':old})
        assert code == 409 and hdr.get_content_type()!='text/csv', (code, raw[:300])
    fresh, fresh_stamp = pages(for_change)
    assert fresh_stamp != old and len(fresh) == 253
    return dict(sku=primary,secondSku=second,bulkSku=bulk,key=KEY,zeroKey=ZERO,carryKey=CARRY,retiredKey=ENDED,
                unknownKey=OLD_STOCK,sparseKey=SPARSE,neverTrackedKey=NEVER_TRACKED,date=LEAP_DAY['from'],bulkCount=len(ordered),
                quoteId=primary_quote,enquiryId=primary_enquiry)


if __name__ == '__main__':
    fixture = runpy.run_path(str(Path(__file__).with_name('tide-quote-flow.py')))
    with fixture['mailbox'](0) as (port, _), fixture['local_worker'](port, include_state=True) as (base, state):
        run(base, fixture['HEADERS'], state)
    print('Bilingual inventory report regression passed.')
