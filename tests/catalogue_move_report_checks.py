"""Check filtered move receipts and bilingual CSV against a disposable, migrated Worker."""
import codecs
import csv
import io
import json
import sqlite3
from contextlib import closing
from datetime import datetime, timedelta, timezone
from pathlib import Path
from urllib.error import HTTPError
from urllib.parse import urlencode, urlsplit
from urllib.request import Request, urlopen
from uuid import uuid4

from catalogue_bulk_move_checks import selection
from catalogue_category_checks import ADMIN, product_values, taxonomy_tree
from catalogue_move_history_checks import path_for
from fresh_quote_checks import fixture_database


DOHA = timezone(timedelta(hours=3))
HEADERS = {
    'en': ['Move ID', 'Moved at (Doha)', 'Undo status', 'Undone at (Doha)', 'SKU', 'Product',
           'Previous category', 'Previous subcategory', 'New category', 'New subcategory'],
    'ar': ['معرّف النقل', 'وقت النقل (الدوحة)', 'حالة التراجع', 'وقت التراجع (الدوحة)', 'رمز المنتج', 'المنتج',
           'الفئة السابقة', 'الفئة الفرعية السابقة', 'الفئة الجديدة', 'الفئة الفرعية الجديدة']
}


def timestamp(ms):
    return datetime.fromtimestamp(ms / 1000, DOHA).strftime('%Y-%m-%d %H:%M:%S') if ms is not None else ''


def matches(moves, filters):
    found = []
    for move in sorted(moves, key=lambda m: (m['createdAt'], m['id']), reverse=True):
        day = timestamp(move['createdAt'])[:10]
        if (filters.get('from') and day < filters['from']) or (filters.get('to') and day > filters['to']):
            continue
        status = 'applied' if move['undoneAt'] is None else 'undone'
        if filters.get('status') and filters['status'] != status:
            continue
        category = filters.get('category')
        items = []
        for item in sorted(move['items'], key=lambda i: i['sku'].lower()):
            if filters.get('skuQuery', '').strip().lower() not in item['sku'].lower():
                continue
            parents = [p['categoryId'] or 'uncategorised' for p in (item['from'], move['destination'])]
            if not category or category in parents:
                items.append(item)
        if items:
            found.append((move, items))
    return found


def expected_csv(matched, lang):
    index = int(lang == 'ar')
    missing = ('Uncategorised', 'بلا فئة')[index]
    def text(value):
        return "'" + value if value.startswith(("'", '=', '+', '-', '@')) else value
    rows = []
    for move, items in matched:
        status = ('Applied', 'نُفّذ النقل')[index] if move['undoneAt'] is None else ('Undone', 'تم التراجع')[index]
        for item in items:
            cells = [move['id'], timestamp(move['createdAt']), status, timestamp(move['undoneAt']), item['sku'], text(item['name'][index])]
            for path in (item['from'], move['destination']):
                cells.extend([text(path['categoryName'][index]) if path['categoryName'] else missing,
                              text(path['subcategoryName'][index]) if path['subcategoryName'] else ''])
            rows.append(cells)
    return rows


def run(base, headers, state):
    origin, state = urlsplit(base), Path(state).resolve()
    assert origin.scheme == 'http' and origin.hostname == '127.0.0.1' and origin.port
    assert state.name == 'state' and state.parent.name.startswith('dukaan-tide-')
    database = fixture_database(state)
    tag = 'Qa-' + uuid4().hex[:8]
    number = str(int(tag[3:], 16) % 1_000_000)
    arabic = number.translate(str.maketrans('0123456789', '٠١٢٣٤٥٦٧٨٩'))

    def call(query=None, data=None, identity=None):
        auth = dict(headers if identity is None else identity)
        body = None
        if data is not None:
            body = json.dumps(data).encode()
            auth['Content-Type'] = 'application/json'
        suffix = '?' + urlencode(query, doseq=True) if query else ''
        try:
            response = urlopen(Request(base+ADMIN+suffix, headers=auth, data=body), timeout=30)
        except HTTPError as error:
            response = error
        with response:
            return response.status, response.headers, response.read()

    def parsed(reply, status=200):
        code, _, raw = reply
        assert code == status, (code, raw[:700])
        return json.loads(raw)

    def report(filters=None, *, identity=None, **params):
        return call({'view':'moveHistory', **(filters or {}), **params}, identity=identity)

    taxonomy = parsed(call())['taxonomy']
    def category(names, parent=None, target=None):
        nonlocal taxonomy
        command = dict(action='saveCategory', name=names, parentId=parent, expectedRevision=taxonomy['revision'])
        if target:
            command['id'] = target
        data = parsed(call(data=command), 200 if target else 201)
        taxonomy = data['taxonomy']
        return data['id']

    def sample(sku, name, path, active=True):
        product = dict(sku=sku, template='maple-coaster', name=name, description=['Designed in Doha.', 'صُممت في الدوحة.'],
                       unit=54.75, setup=8.25, active=active, categoryId=path[0], subcategoryId=path[1])
        return parsed(call(data=dict(action='save', product=product, expectedRevision=None)), 201)['product']

    def move(products, destination):
        data = parsed(call(data=dict(action='moveProducts', items=selection(products),
                                     categoryId=destination[0], subcategoryId=destination[1])))
        assert data['moved'] == len(products)
        return data

    source = category(['Pearl, "Studio" '+number, 'اللؤلؤ، "الاستوديو" '+arabic])
    child = category(['Ceramic pieces', 'قطع السيراميك'], source)
    other = category(['Mosaic studio '+number, 'استوديو الفسيفساء '+arabic])
    destination = category(['Archive display '+number, 'عرض الأرشيف '+arabic])
    destination_child = category(['Wedding pieces', 'قطع الزفاف'], destination)
    tree = taxonomy_tree(taxonomy)
    pearl = path_for(tree, source, child)
    mosaic = path_for(tree, other)
    target = path_for(tree, destination, destination_child)
    unassigned = path_for(tree, None)
    day, bulk_date = '2024-02-29', '2024-04-11'
    midnight = int(datetime.fromisoformat(day).replace(tzinfo=DOHA).timestamp()*1000)
    bulk_start = int(datetime.fromisoformat(bulk_date).replace(tzinfo=DOHA).timestamp()*1000)
    day_ms = 86_400_000
    date_query, wide_query = tag+'-Dates-', tag+'-Porcelain-'
    bulk_query = wide_query+'Edition-'
    receipts, last_revision = [], {}

    def member(sku, names, original):
        revision = last_revision.get(sku.lower(), 0) + 2
        last_revision[sku.lower()] = revision
        return {'sku':sku, 'name':names, 'from':original, 'movedRevision':revision}

    def receipt(when, members, dest=target, undone=None, unchanged=0):
        m = dict(id=str(uuid4()), createdAt=when, undoneAt=undone, destination=dest, moved=len(members),
                 unchanged=unchanged, items=members)
        receipts.append(m)
        return m

    variant, similar = date_query+'Palm_Cut', date_query+'PalmXCut'
    receipt(midnight-1, [member(variant, ['Earlier palm','نخلة سابقة'], pearl)])
    start = receipt(midnight, [
        member(variant, ['Palm, "Doha"\r\nEdition', 'النخلة، "الدوحة"\r\nإصدار'], pearl),
        member(similar, ['=1+2','+١+٢'], mosaic),
        member(date_query+'Plain', ['Unassigned coaster','قاعدة بلا فئة'], unassigned)
    ], unchanged=4)
    end = receipt(midnight+day_ms-1, [member(date_query+'Last', ['Last piece','آخر قطعة'], mosaic)],
                  dest=pearl, undone=midnight+day_ms+3_720_000)
    after = receipt(midnight+day_ms, [member(date_query+'Next', ['Next day','اليوم التالي'], pearl)])
    many = [member(bulk_query+str(i).zfill(3), ['Porcelain edition '+str(i), 'نسخة البورسلان '+str(i)],
                   pearl if i % 2 else mosaic) for i in range(207)]
    big = receipt(bulk_start+3_600_000, many)
    for i in range(12):
        when = bulk_start+7_200_000+i//3
        receipt(when, [member(wide_query+'Cabinet-'+str(i).zfill(2), ['Display piece '+str(i), 'قطعة عرض '+str(i)], pearl)],
                undone=when+7_200_000 if i % 3 == 0 else None)
    with closing(sqlite3.connect(database, timeout=10)) as db, db:
        db.execute('PRAGMA foreign_keys=ON')
        for m in receipts:
            db.execute("""INSERT INTO shop_catalogue_moves
                (id,created_at,destination,moved_count,unchanged_count,undone_at) VALUES (?,?,?,?,?,?)""",
                (m['id'], m['createdAt'], json.dumps(m['destination']), m['moved'], m['unchanged'], m['undoneAt']))
            db.executemany("""INSERT INTO shop_catalogue_move_items
                (move_id,sku_key,sku,name_en,name_ar,from_path,moved_revision,undone_revision) VALUES (?,?,?,?,?,?,?,?)""",
                [(m['id'], p['sku'].lower(), p['sku'], *p['name'], json.dumps(p['from']), p['movedRevision'],
                  p['movedRevision']+1 if m['undoneAt'] is not None else None) for p in m['items']])
    category(['Renamed shelf '+number, 'الرف المحدّث '+arabic], target=source)
    category(['Current ceramic pieces', 'قطع السيراميك الحالية'], source, child)
    category(['Current wedding range', 'تشكيلة الزفاف الحالية'], destination, destination_child)

    def all_pages(filters, move_id=None):
        key, cursor, arg = ('items','nextAfter','after') if move_id else ('moves','nextBefore','before')
        params = {'id':move_id} if move_id else {}
        page = parsed(report(filters, **params))
        first = page
        values, seen = [], set()
        while True:
            assert len(page[key]) <= (25 if move_id else 10)
            values.extend(page[key])
            continuation = page[cursor]
            if continuation is None:
                return first, values
            assert isinstance(continuation, str) and continuation not in seen
            seen.add(continuation)
            page = parsed(report(filters, **params, **{arg:continuation}))

    def assert_list(filters):
        expected = matches(receipts, filters)
        first, rows = all_pages(filters)
        assert [r['id'] for r in rows] == [m['id'] for m, _ in expected], (filters, rows)
        for header, (m, items) in zip(rows, expected):
            assert header['matched'] == len(items) and header['moved'] == m['moved'] and header['unchanged'] == m['unchanged']
            assert header['destination'] == m['destination'] and header['undoneAt'] == m['undoneAt']
        return first

    def assert_detail(move_id, filters):
        expected = next((items for m, items in matches(receipts, filters) if m['id'] == move_id), [])
        m = next(m for m in receipts if m['id'] == move_id)
        first, rows = all_pages(filters, move_id)
        assert first['move']['matched'] == len(expected) and first['move']['moved'] == m['moved']
        assert [r['sku'] for r in rows] == [p['sku'] for p in expected], (filters, rows)
        for row, p in zip(rows, expected):
            assert row['from'] == p['from'] and row['name'] == p['name'] and row['movedRevision'] == p['movedRevision']
        return first

    def assert_csv(filters, lang, *, expected=None):
        code, hdr, raw = report(filters, format='csv', lang=lang)
        assert code == 200 and hdr.get_content_type() == 'text/csv' and 'attachment' in hdr.get('Content-Disposition',''), (code, raw[:400])
        assert raw.startswith(codecs.BOM_UTF8) and raw.count(codecs.BOM_UTF8) == 1 and raw.endswith(b'\r\n')
        assert b'\n' not in raw.replace(b'\r\n', b'')
        rows = list(csv.reader(io.StringIO(raw.decode('utf-8-sig'), newline=''), strict=True))
        assert rows[0] == HEADERS[lang] and HEADERS[lang] not in rows[1:]
        wanted = expected_csv(matches(receipts, filters) if expected is None else expected, lang)
        assert len(rows)-1 == len(wanted), (filters, len(rows)-1, len(wanted))
        for actual, desired in zip(rows[1:], wanted):
            assert actual == desired, (filters, actual, desired)

    dates = {'skuQuery':date_query, 'from':day, 'to':day}
    this_item = {**dates, 'skuQuery':'  '+variant.swapcase()+'  ', 'category':source, 'status':'applied'}
    different_member = {**this_item, 'category':other}
    empty = {**dates, 'skuQuery':tag+'-no-such-item'}
    for f in (dates, this_item, different_member, {**this_item,'category':destination}, {**dates,'category':'uncategorised'},
              {'skuQuery':date_query,'to':day}, {'skuQuery':date_query,'from':day}, {**dates,'status':'undone'},
              {**dates,'from':'2024-03-01','to':'2024-03-01'}, empty):
        assert_list(f)
    for f in (dates, this_item, different_member, {**dates,'category':'uncategorised'}, {**dates,'status':'undone'}):
        assert_detail(start['id'], f)
    assert_detail(end['id'], {**dates, 'status':'undone'})
    assert_detail(after['id'], dates)
    for lang in ('en','ar'):
        for f in (dates, this_item, different_member, {**dates,'status':'undone'}, {**dates,'category':'uncategorised'}, empty):
            assert_csv(f, lang)

    wide = {'skuQuery':wide_query, 'from':bulk_date, 'to':bulk_date}
    detail_filter = {**wide, 'skuQuery':bulk_query, 'status':'applied'}
    first = assert_list(wide)
    assert len(first['moves']) == 10 and first['nextBefore'] and big['id'] not in {r['id'] for r in first['moves']}
    detail = assert_detail(big['id'], detail_filter)
    assert len(detail['items']) == 25 and detail['nextAfter']
    assert report({**wide,'status':'applied'}, before=first['nextBefore'])[0] == 400
    assert report({**detail_filter,'category':source}, id=big['id'], after=detail['nextAfter'])[0] == 400
    assert report(detail_filter, id=start['id'], after=detail['nextAfter'])[0] == 400
    for lang in ('en','ar'):
        assert_csv(wide, lang)
    assert_csv({**wide, 'category':source, 'status':'applied'}, 'en')

    assert parsed(report(id=start['id'], sku=variant.upper())) == {'moveId':start['id'], 'included':True}
    assert parsed(report(id=start['id'], sku=tag+'-absent')) == {'moveId':start['id'], 'included':False}
    for extra in ({'skuQuery':variant}, {'category':source}, {'from':day}, {'status':'applied'},
                  {'category':''}, {'skuQuery':''}, {'from':''}, {'to':''}, {'status':'all'}):
        assert report(extra, id=start['id'], sku=variant)[0] == 400
    invalid = [{'skuQuery':'%'}, {'skuQuery':'K'}, {'skuQuery':'z'*65}, {'category':'bad category!'}, {'status':'declined'},
               {'from':'2023-02-29'}, {'to':'2024-2-29'}, {'from':'2024-03-01','to':day},
               {'status':['applied','undone']}]
    for f in invalid:
        assert report(f)[0] == 400 and report(f, format='csv', lang='en')[0] == 400, f
    assert report(dates, format='csv', lang='fr')[0] == 400
    for params in ({'before':first['nextBefore']}, {'after':detail['nextAfter']}, {'id':big['id']}):
        assert report(wide, format='csv', lang='en', **params)[0] == 400
    for identity in ({}, {'oai-authenticated-user-id':'report-customer', 'oai-authenticated-user-email':'customer@example.invalid'}):
        for params in ({}, {'id':start['id']}, {'id':start['id'],'sku':variant}, {'format':'csv','lang':'ar'}):
            assert report(identity=identity, **params)[0] == 403

    # The owner's browser filters to one member; the open editor belongs to another member of the same move.
    source_names = ['Doha studio '+number, 'استوديو الدوحة '+arabic]
    target_names = ['Gift occasions '+number, 'مناسبات الهدايا '+arabic]
    live_source = category(source_names)
    live_source_leaf = category(['Desk pieces', 'قطع المكتب'], live_source)
    live_target = category(target_names)
    live_target_leaf = category(['Personalised gifts', 'هدايا مخصّصة'], live_target)
    live_from, live_to = (live_source, live_source_leaf), (live_target, live_target_leaf)
    palm = sample(tag+'-Palm_Tag', ['Palm key tag', 'ميدالية النخلة'], live_from)
    dish = sample(tag+'-Desk-Dish', ['Pearl trinket dish', 'طبق اللؤلؤ'], (other, None))
    hidden = sample(tag+'-Sample', ['Unpublished nameplate', 'لوحة اسم غير منشورة'], (None, None), False)
    live_products = [palm, dish, hidden]
    real = move(live_products, live_to)['moveId']
    summary = parsed(report(id=real, skuQuery=palm['sku'].swapcase(), category=live_source))
    assert summary['move']['moved'] == 3 and summary['move']['matched'] == 1 and summary['items'][0]['sku'] == palm['sku']
    assert parsed(report(id=real, sku=dish['sku']))['included'] is True
    # A later bilingual product-name edit must not alter the receipt or its CSV.
    renamed = dict(product_values(palm), name=['Palm key tag, blue', 'ميدالية النخلة الزرقاء'])
    parsed(call(data=dict(action='save', product=renamed, expectedRevision=summary['items'][0]['movedRevision'])))
    head = summary['move']
    now_date = timestamp(head['createdAt'])[:10]
    pending = {**head, 'items':parsed(report(id=real))['items']}
    historical_names = {r['sku']:r['name'] for r in pending['items']}
    assert historical_names[palm['sku']] == palm['name']
    real_filters = {'skuQuery':palm['sku'].lower(), 'category':live_source, 'status':'applied', 'from':now_date, 'to':now_date}
    for lang in ('en','ar'):
        assert_csv(real_filters, lang, expected=matches([pending], real_filters))
    return dict(moveId=real, memberSkus=[p['sku'] for p in live_products], matchingSku=palm['sku'],
                nonMatchingSku=dish['sku'], dirtySku=dish['sku'], skuQuery=palm['sku'].lower(),
                filterCategoryId=live_source, sourceCategoryId=live_source, sourceSubcategoryId=live_source_leaf,
                destinationCategoryId=live_target, destinationSubcategoryId=live_target_leaf,
                sourceCategoryName=source_names, destinationCategoryName=target_names, names=historical_names,
                fromPaths={r['sku']:r['from'] for r in pending['items']}, fromDate=now_date, toDate=now_date,
                bulkMoveId=big['id'], bulkQuery=bulk_query, bulkDate=bulk_date, bulkCount=len(many),
                wideQuery=wide_query, wideCount=len(many)+12)
