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


def path_matches(path, filters, direction):
    parent = filters.get(direction+'Category')
    child = filters.get(direction+'Subcategory')
    return ((not parent or parent == (path['categoryId'] or 'uncategorised'))
            and (not child or child == (path['subcategoryId'] or 'no-subcategory')))


def matches(moves, filters):
    found = []
    for move in sorted(moves, key=lambda m: (m['createdAt'], m['id']), reverse=True):
        day = timestamp(move['createdAt'])[:10]
        if (filters.get('from') and day < filters['from']) or (filters.get('to') and day > filters['to']):
            continue
        status = 'applied' if move['undoneAt'] is None else 'undone'
        if filters.get('status') not in (None, '', 'all', status):
            continue
        category = filters.get('category')
        items = []
        for item in sorted(move['items'], key=lambda i: i['sku'].lower()):
            if filters.get('skuQuery', '').strip().lower() not in item['sku'].lower():
                continue
            parents = [p['categoryId'] or 'uncategorised' for p in (item['from'], move['destination'])]
            if ((not category or category in parents) and path_matches(item['from'], filters, 'from')
                    and path_matches(move['destination'], filters, 'to')):
                items.append(item)
        if items:
            found.append((move, items))
    return found


def totals(matched):
    skus = [item['sku'].lower() for _, items in matched for item in items]
    return {'products':len(set(skus)), 'entries':len(skus), 'moves':len(matched)}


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
    source_sibling = category(['Glass pieces', 'قطع زجاجية'], source)
    other = category(['Mosaic studio '+number, 'استوديو الفسيفساء '+arabic])
    destination = category(['Archive display '+number, 'عرض الأرشيف '+arabic])
    destination_child = category(['Wedding pieces', 'قطع الزفاف'], destination)
    destination_sibling = category(['Host gifts', 'هدايا الضيافة'], destination)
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
    # The same SKU appeared with different case in two old receipts. Distinct-product totals use its stock key.
    path_query = tag+'-Paths-'
    repeat_sku = path_query+'Pearl'
    side_path = path_for(tree, source, source_sibling)
    other_target = path_for(tree, destination, destination_sibling)
    first_path = receipt(midnight+1000, [
        member(repeat_sku, ['Pearl dish','طبق اللؤلؤ'], pearl),
        member(path_query+'Tile', ['Framed tile','بلاطة مؤطرة'], pearl),
        member(path_query+'Glass', ['Glass stand','حامل زجاجي'], side_path),
        member(path_query+'Mosaic', ['Mosaic panel','لوحة فسيفساء'], mosaic),
        member(path_query+'Plain', ['Plain tag','ميدالية بسيطة'], unassigned)
    ])
    reverse_path = receipt(midnight+2000, [member(repeat_sku, ['Pearl dish','طبق اللؤلؤ'], target)], dest=pearl)
    receipt(midnight+3000, [member(repeat_sku.swapcase(), ['Pearl dish','طبق اللؤلؤ'], pearl),
                            member(path_query+'Cup', ['Ceramic cup','كوب خزفي'], pearl)])
    receipt(midnight+4000, [member(path_query+'Lamp', ['Glass lamp','مصباح زجاجي'], side_path)], dest=other_target)
    receipt(midnight+5000, [member(path_query+'Tile', ['Framed tile','بلاطة مؤطرة'], target)],
            dest=path_for(tree, source), undone=midnight+6000)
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

    def all_pages(filters, move_id=None, snapshot=None):
        key, cursor, arg = ('items','nextAfter','after') if move_id else ('moves','nextBefore','before')
        params = {'id':move_id} if move_id else {}
        if snapshot is not None:
            params['snapshot'] = snapshot
        page = parsed(report(filters, **params))
        first = page
        assert isinstance(first['snapshot'], str) and first['snapshot']
        if snapshot is not None:
            assert first['snapshot'] == snapshot
        params['snapshot'] = first['snapshot']
        values, seen = [], set()
        while True:
            assert len(page[key]) <= (25 if move_id else 10)
            assert page['snapshot'] == first['snapshot']
            if not move_id:
                assert page['totals'] == first['totals']
            values.extend(page[key])
            continuation = page[cursor]
            if continuation is None:
                return first, values
            assert isinstance(continuation, str) and continuation not in seen
            seen.add(continuation)
            page = parsed(report(filters, **params, **{arg:continuation}))

    def assert_list(filters, *, sample=None, snapshot=None):
        expected = matches(receipts if sample is None else sample, filters)
        first, rows = all_pages(filters, snapshot=snapshot)
        assert first['totals'] == totals(expected), (filters, first['totals'], totals(expected))
        assert [r['id'] for r in rows] == [m['id'] for m, _ in expected], (filters, rows)
        for header, (m, items) in zip(rows, expected):
            assert header['matched'] == len(items) and header['moved'] == m['moved'] and header['unchanged'] == m['unchanged']
            assert header['destination'] == m['destination'] and header['undoneAt'] == m['undoneAt']
        return first

    def assert_detail(move_id, filters, *, sample=None, snapshot=None):
        original = receipts if sample is None else sample
        expected = next((items for m, items in matches(original, filters) if m['id'] == move_id), [])
        m = next(m for m in original if m['id'] == move_id)
        first, rows = all_pages(filters, move_id, snapshot)
        assert first['move']['matched'] == len(expected) and first['move']['moved'] == m['moved']
        assert first['move']['undoneAt'] == m['undoneAt'] and first['move']['destination'] == m['destination']
        assert [r['sku'] for r in rows] == [p['sku'] for p in expected], (filters, rows)
        for row, p in zip(rows, expected):
            assert row['from'] == p['from'] and row['name'] == p['name'] and row['movedRevision'] == p['movedRevision']
        return first

    def assert_csv(filters, lang, *, expected=None, snapshot=None):
        params = {'snapshot':snapshot} if snapshot is not None else {}
        code, hdr, raw = report(filters, format='csv', lang=lang, **params)
        assert code == 200 and hdr.get_content_type() == 'text/csv' and 'attachment' in hdr.get('Content-Disposition',''), (code, raw[:400])
        assert raw.startswith(codecs.BOM_UTF8) and raw.count(codecs.BOM_UTF8) == 1 and raw.endswith(b'\r\n')
        assert b'\n' not in raw.replace(b'\r\n', b'')
        rows = list(csv.reader(io.StringIO(raw.decode('utf-8-sig'), newline=''), strict=True))
        assert rows[0] == HEADERS[lang] and HEADERS[lang] not in rows[1:]
        wanted = expected_csv(matches(receipts, filters) if expected is None else expected, lang)
        assert len(rows)-1 == len(wanted), (filters, len(rows)-1, len(wanted))
        for actual, desired in zip(rows[1:], wanted):
            assert actual == desired, (filters, actual, desired)
        return {'products':len({row[4].lower() for row in rows[1:]}), 'entries':len(rows)-1,
                'moves':len({row[0] for row in rows[1:]})}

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

    route = {**dates, 'skuQuery':path_query}
    outward = {**route, 'fromCategory':source, 'fromSubcategory':child,
               'toCategory':destination, 'toSubcategory':destination_child}
    inward = {**route, 'fromCategory':destination, 'fromSubcategory':destination_child,
              'toCategory':source, 'toSubcategory':child}
    missing_child = {**route, 'fromSubcategory':'no-subcategory'}
    cross_member = {**outward, 'skuQuery':path_query+'Glass'}
    wrong_parent = {**outward, 'fromCategory':other}
    for f in (outward, inward, missing_child, cross_member, wrong_parent,
              {**outward, 'category':other}, {**route,'fromSubcategory':source_sibling,'toSubcategory':destination_sibling},
              {**route,'fromCategory':'uncategorised','fromSubcategory':'no-subcategory'},
              {**route,'toCategory':'uncategorised','toSubcategory':'no-subcategory'},
              {**route,'status':'undone','toSubcategory':'no-subcategory'},
              {**route,'toCategory':source,'toSubcategory':destination_child}):
        page = assert_list(f)
        if f == outward:
            assert page['totals'] == {'products':3,'entries':4,'moves':2}
        if f == inward:
            assert page['totals'] == {'products':1,'entries':1,'moves':1}
        for lang in ('en','ar'):
            counts = assert_csv(f, lang, snapshot=page['snapshot'])
            assert counts == page['totals']
    for f in (outward, missing_child, wrong_parent, cross_member):
        assert_detail(first_path['id'], f)
    assert_detail(reverse_path['id'], inward)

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
    wide_path = {**wide, 'fromCategory':source, 'fromSubcategory':child,
                 'toCategory':destination, 'toSubcategory':destination_child}
    wide_page = assert_list(wide_path)
    wide_items = assert_detail(big['id'], wide_path, snapshot=wide_page['snapshot'])
    assert wide_page['nextBefore'] and wide_items['nextAfter']
    for field, changed in (('fromCategory',other), ('fromSubcategory',source_sibling),
                           ('toCategory',source), ('toSubcategory',destination_sibling)):
        changed_filters = {**wide_path, field:changed}
        assert report(changed_filters, before=wide_page['nextBefore'], snapshot=wide_page['snapshot'])[0] == 400
        assert report(changed_filters, id=big['id'], after=wide_items['nextAfter'], snapshot=wide_items['snapshot'])[0] == 400
    for f, page in ((wide, first), (wide_path, wide_page)):
        assert assert_csv(f, 'ar', snapshot=page['snapshot']) == page['totals']

    assert parsed(report(id=start['id'], sku=variant.upper())) == {'moveId':start['id'], 'included':True}
    assert parsed(report(id=start['id'], sku=tag+'-absent')) == {'moveId':start['id'], 'included':False}
    for extra in ({'skuQuery':variant}, {'category':source}, {'from':day}, {'status':'applied'},
                  {'category':''}, {'skuQuery':''}, {'from':''}, {'to':''}, {'status':'all'},
                  {'fromCategory':source}, {'fromSubcategory':child}, {'toCategory':''},
                  {'toSubcategory':'no-subcategory'}, {'snapshot':first['snapshot']}):
        assert report(extra, id=start['id'], sku=variant)[0] == 400
    invalid = [{'skuQuery':'%'}, {'skuQuery':'K'}, {'skuQuery':'z'*65}, {'category':'bad category!'}, {'status':'declined'},
               {'from':'2023-02-29'}, {'to':'2024-2-29'}, {'from':'2024-03-01','to':day},
               {'status':['applied','undone']}, {'fromCategory':'uncategorised','fromSubcategory':child},
               {'toCategory':'uncategorised','toSubcategory':destination_child}, {'fromSubcategory':'Bad ID'},
               {'toCategory':[source,destination]}, {'snapshot':'***'}]
    for f in invalid:
        assert report(f)[0] == 400 and report(f, format='csv', lang='en')[0] == 400, f
    assert report(dates, format='csv', lang='fr')[0] == 400
    for params in ({'before':first['nextBefore']}, {'after':detail['nextAfter']}, {'id':big['id']}):
        assert report(wide, format='csv', lang='en', **params)[0] == 400
    for identity in ({}, {'oai-authenticated-user-id':'report-customer', 'oai-authenticated-user-email':'customer@example.invalid'}):
        for params in ({}, {'id':start['id']}, {'id':start['id'],'sku':variant}, {'format':'csv','lang':'ar'}):
            assert report(identity=identity, **params)[0] == 403

    def full_receipt(move_id):
        data = parsed(report(id=move_id))
        assert data['nextAfter'] is None
        return {**data['move'], 'items':data['items']}

    # Keep an open report while another staff member reverses the move and forwards one product again.
    freeze_query = tag+'-Freeze-'
    clock_items = [sample(freeze_query+sku, names, (source, child)) for sku, names in
                   [('Palm',['Palm plate','طبق النخلة']), ('Tile',['Ceramic tile','بلاطة خزفية'])]]
    dest_path = (destination, destination_child)
    first_live = full_receipt(move(clock_items, dest_path)['moveId'])
    freeze_filters = {'skuQuery':freeze_query, 'fromCategory':source, 'fromSubcategory':child,
                      'toCategory':destination, 'toSubcategory':destination_child}
    applied = {**freeze_filters, 'status':'applied'}
    old_page = assert_list(applied, sample=[first_live])
    old_snapshot = old_page['snapshot']
    assert old_page['totals'] == {'products':2,'entries':2,'moves':1}
    undone = parsed(call(data={'action':'undoMove', 'moveId':first_live['id']}))
    assert undone['restored'] == 2 and not undone['alreadyUndone']
    reopened = next(p for p in undone['products'] if p['sku'] == clock_items[0]['sku'])
    second_live = full_receipt(move([reopened], dest_path)['moveId'])
    current_receipts = [{**first_live, 'undoneAt':undone['undoneAt']}, second_live]
    assert_list(applied, sample=[first_live], snapshot=old_snapshot)
    assert_detail(first_live['id'], applied, sample=[first_live], snapshot=old_snapshot)
    assert report(applied, id=second_live['id'], snapshot=old_snapshot)[0] == 404
    fresh_page = assert_list(applied, sample=current_receipts)
    assert fresh_page['snapshot'] != old_snapshot and fresh_page['totals'] == {'products':1,'entries':1,'moves':1}
    for params in ({'before':wide_page['nextBefore']}, {'id':big['id'], 'after':wide_items['nextAfter']}):
        continuation = parsed(report(wide_path, **params))
        assert continuation['snapshot'] == wide_page['snapshot']
        if 'totals' in continuation:
            assert continuation['totals'] == wide_page['totals']
        assert report(wide_path, snapshot=fresh_page['snapshot'], **params)[0] == 400
    all_statuses = assert_list(freeze_filters, sample=current_receipts)
    assert all_statuses['totals'] == {'products':2,'entries':3,'moves':2}
    finished = {**freeze_filters, 'status':'undone'}
    assert_detail(first_live['id'], finished, sample=current_receipts)
    assert assert_list(finished, sample=current_receipts)['totals'] == {'products':2,'entries':2,'moves':1}
    for lang in ('en','ar'):
        for filters, group, page in ((applied,[first_live],old_page), (applied,current_receipts,fresh_page),
                                     (freeze_filters,current_receipts,all_statuses)):
            assert assert_csv(filters, lang, expected=matches(group,filters), snapshot=page['snapshot']) == page['totals']

    # The owner's browser filters to one member; the open editor belongs to another member of the same move.
    source_names = ['Doha studio '+number, 'استوديو الدوحة '+arabic]
    target_names = ['Gift occasions '+number, 'مناسبات الهدايا '+arabic]
    live_source = category(source_names)
    source_leaf_names, source_sibling_names = ['Desk pieces','قطع المكتب'], ['Wall pieces','قطع جدارية']
    target_leaf_names, target_sibling_names = ['Personalised gifts','هدايا مخصّصة'], ['Corporate gifts','هدايا الشركات']
    live_source_leaf = category(source_leaf_names, live_source)
    live_source_sibling = category(source_sibling_names, live_source)
    live_target = category(target_names)
    live_target_leaf = category(target_leaf_names, live_target)
    live_target_sibling = category(target_sibling_names, live_target)
    live_from, live_to = (live_source, live_source_leaf), (live_target, live_target_leaf)
    editions = [sample(tag+'-Editions-'+key, names, live_from) for key,names in (
        ('Pearl',['Pearl desk cup','كوب المكتب باللؤلؤ']), ('Reed',['Reed coaster','قاعدة القصب']),
        ('Dune',['Dune pen tray','صينية أقلام الكثبان']))]
    wall = sample(tag+'-Editions-Wall', ['Wall rosette','وردة جدارية'], (live_source, live_source_sibling))
    initial_move = move([*editions, wall], live_to)
    moved_editions = {p['sku']:p for p in initial_move['products']}
    repeat_product = moved_editions[editions[0]['sku']]
    reversed_move = move([repeat_product], live_from)
    repeated_move = move(reversed_move['products'], live_to)
    sibling_move = move([moved_editions[wall['sku']]], (live_target, live_target_sibling))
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
    directional = {'fromCategory':live_source, 'fromSubcategory':live_source_leaf,
                   'toCategory':live_target, 'toSubcategory':live_target_leaf}
    collection = [full_receipt(x['moveId']) for x in (initial_move,reversed_move,repeated_move,sibling_move)] + [pending]
    live_page = assert_list(directional, sample=collection)
    assert live_page['totals'] == {'products':4,'entries':5,'moves':3}
    for lang in ('en','ar'):
        assert assert_csv(directional, lang, expected=matches(collection,directional), snapshot=live_page['snapshot']) == live_page['totals']
    return dict(moveId=real, memberSkus=[p['sku'] for p in live_products], matchingSku=palm['sku'],
                nonMatchingSku=dish['sku'], dirtySku=dish['sku'], skuQuery=palm['sku'].lower(),
                filterCategoryId=live_source, sourceCategoryId=live_source, sourceSubcategoryId=live_source_leaf,
                destinationCategoryId=live_target, destinationSubcategoryId=live_target_leaf,
                sourceCategoryName=source_names, destinationCategoryName=target_names, names=historical_names,
                sourceSubcategoryName=source_leaf_names, destinationSubcategoryName=target_leaf_names,
                sourceSiblingSubcategoryId=live_source_sibling, sourceSiblingSubcategoryName=source_sibling_names,
                destinationSiblingSubcategoryId=live_target_sibling, destinationSiblingSubcategoryName=target_sibling_names,
                directionalFilters=directional, directionalTotals=live_page['totals'], directionalRepeatSku=repeat_product['sku'],
                reverseMoveId=reversed_move['moveId'], sourceSiblingMoveId=initial_move['moveId'],
                fromPaths={r['sku']:r['from'] for r in pending['items']}, fromDate=now_date, toDate=now_date,
                bulkMoveId=big['id'], bulkQuery=bulk_query, bulkDate=bulk_date, bulkCount=len(many),
                wideQuery=wide_query, wideCount=len(many)+12)
