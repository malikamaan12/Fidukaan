"""Verify bilingual move receipts, atomic undo and pagination on an isolated Dukaan Worker."""
import json
import sqlite3
import time
from concurrent.futures import ThreadPoolExecutor
from contextlib import closing
from pathlib import Path
from threading import Barrier
from urllib.error import HTTPError
from urllib.parse import urlencode, urlsplit
from urllib.request import Request, urlopen
from uuid import UUID, uuid4

from catalogue_bulk_move_checks import compare, gallery_form, selection
from catalogue_category_checks import ADMIN, PUBLIC, assignment, product_values, taxonomy_tree
from fresh_quote_checks import fixture_database
from uv_shop_checks import art


def path_for(tree, category_id, subcategory_id=None):
    category = tree.get(category_id)
    child = next((c for c in category['subcategories'] if c['id'] == subcategory_id), None) if category else None
    return dict(categoryId=category_id, subcategoryId=subcategory_id,
                categoryName=category['name'] if category else None, subcategoryName=child['name'] if child else None)


def run(base, headers, state):
    host, state = urlsplit(base), Path(state).resolve()
    assert host.scheme == 'http' and host.hostname == '127.0.0.1' and host.port
    assert state.name == 'state' and state.parent.name.startswith('dukaan-tide-')
    db_path = fixture_database(state)
    token = uuid4().hex[:8]
    number = str(int(token, 16) % 1_000_000)
    arabic = number.translate(str.maketrans('0123456789', '٠١٢٣٤٥٦٧٨٩'))

    def call(path=ADMIN, data=None, auth=None, *, body=None, mime=None):
        identity = dict(headers if auth is None else auth)
        if data is not None:
            body, mime = json.dumps(data).encode(), 'application/json'
        if mime:
            identity['Content-Type'] = mime
        try:
            response = urlopen(Request(base + path, headers=identity, data=body), timeout=30)
        except HTTPError as error:
            response = error
        with response:
            return response.status, json.load(response)

    def ok(result, status=200):
        code, data = result
        assert code == status, (code, data)
        return data

    def catalogue(public=False):
        data = ok(call(PUBLIC, auth={}) if public else call())
        return {p['sku']: p for p in data['products']}, data['taxonomy']

    _, taxonomy = catalogue()

    def category(en, ar, parent=None, existing=None):
        nonlocal taxonomy
        request = dict(action='saveCategory', parentId=parent, name=[en, ar], expectedRevision=taxonomy['revision'])
        if existing:
            request['id'] = existing
        data = ok(call(data=request), 200 if existing else 201)
        taxonomy = data['taxonomy']
        return data['id']

    def save(product, revision=None):
        return ok(call(data=dict(action='save', product=product, expectedRevision=revision)), 201 if revision is None else 200)['product']

    def sample(key, names, origin, active=True):
        return save(dict(sku=f'qa-history-{token}-{key}', template='maple-coaster', name=names,
                         description=['Personalised in Doha.', 'تُخصّص في الدوحة.'], unit=51, setup=9.25, active=active,
                         categoryId=origin[0], subcategoryId=origin[1]))

    def move(products, target):
        return call(data=dict(action='moveProducts', items=selection(products), categoryId=target[0], subcategoryId=target[1]))

    def undo(move_id, auth=None):
        return call(data=dict(action='undoMove', moveId=move_id), auth=auth)

    def history(move_id=None, cursor=None, auth=None):
        query = {'view': 'moveHistory'}
        if move_id:
            query['id'] = move_id
        if cursor:
            query['after' if move_id else 'before'] = cursor
        return call(ADMIN + '?' + urlencode(query), auth=auth)

    def pages(move_id=None, first=None):
        key, continuation, unique = ('items', 'nextAfter', 'sku') if move_id else ('moves', 'nextBefore', 'id')
        result, seen = [], set()
        page = first if first is not None else ok(history(move_id))
        while True:
            assert len(page[key]) <= (25 if move_id else 10)
            result.extend(page[key])
            cursor = page[continuation]
            if cursor is None:
                assert len({row[unique] for row in result}) == len(result)
                return result
            assert isinstance(cursor, str) and cursor and cursor not in seen, cursor
            seen.add(cursor)
            page = ok(history(move_id, cursor))

    def movement(products, target, count=None):
        changed = len(products) if count is None else count
        result = ok(move(products, target))
        assert (result['moved'], result['unchanged']) == (changed, len(products)-changed), result
        if changed:
            assert str(UUID(result['moveId'])) == result['moveId']
        else:
            assert result['moveId'] is None
        return result

    def assert_conflict(move_id, conflicts):
        status, data = undo(move_id)
        assert status == 409 and data['error'] == 'undo_conflict', (status, data)
        assert {sku.lower() for sku in data['skus']} == {sku.lower() for sku in conflicts}, data
        assert ok(history(move_id))['move']['undoneAt'] is None

    # An ordinary, category-only, unassigned and pre-taxonomy listing have four different original paths.
    source = category('Studio shelf '+number, 'رف الاستوديو '+arabic)
    leaf = category('House pieces', 'قطع منزلية', source)
    dest = category('Event shelf '+number, 'رف الفعاليات '+arabic)
    dest_leaf = category('Wedding pieces', 'قطع الزفاف', dest)
    source_path, dest_path = (source, leaf), (dest, dest_leaf)
    tree_before = taxonomy_tree(taxonomy)
    piece = sample('dish', ['Palm dish', 'طبق النخلة'], source_path)
    hidden = sample('sample', ['Private prototype', 'نموذج خاص'], (source, None), False)
    bare = sample('plain', ['Pearl coaster', 'قاعدة اللؤلؤ'], (None, None))
    anchor = sample('display', ['Wedding sample', 'عيّنة زفاف'], dest_path)
    legacy_sku = f'Qa-History-{token}-Old'
    with closing(sqlite3.connect(db_path, timeout=10)) as db, db:
        db.execute("""INSERT INTO shop_product_versions
            (sku_key,revision,sku,template,name_en,name_ar,description_en,description_ar,unit_minor,setup_minor,active,updated_at)
            VALUES (?,6,?,'maple-coaster','Archive coaster','قاعدة الأرشيف','Sample','عيّنة',3200,1000,1,?)""",
                   (legacy_sku.lower(), legacy_sku, int(time.time()*1000)))
    products, _ = catalogue()
    original = [products[p['sku']] for p in (piece, hidden, bare)] + [products[legacy_sku]]
    assert original[-1]['quoteRevision'] == 6 and assignment(original[-1])[0] is not None
    sku_set = {p['sku'] for p in original}
    source_snapshot = {p['sku']: path_for(tree_before, *assignment(p)) for p in original}
    dest_snapshot = path_for(tree_before, *dest_path)
    history_before = {item['id'] for item in pages()}
    changed = movement([*original, anchor], dest_path, len(original))
    move_id = changed['moveId']
    receipt = ok(history(move_id))
    head = receipt['move']
    assert head['id'] == move_id and head['moved'] == 4 and head['unchanged'] == 1 and head['undoneAt'] is None
    assert type(head['createdAt']) is int and head['createdAt'] > 0 and head['destination'] == dest_snapshot
    details = {item['sku']: item for item in pages(move_id, receipt)}
    assert set(details) == sku_set and anchor['sku'] not in details
    for product in original:
        line = details[product['sku']]
        assert line['from'] == source_snapshot[product['sku']] and line['name'] == product['name'], line
        assert line['movedRevision'] == product['revision']+1
    assert {m['id'] for m in pages()} == history_before | {move_id}
    after_move, _ = catalogue()
    public, public_tree = catalogue(True)
    assert hidden['sku'] not in public and path_for(taxonomy_tree(public_tree), *dest_path) == dest_snapshot
    for product in original:
        compare(product, after_move[product['sku']], dest_path)
    for product in (piece, bare):
        assert public[product['sku']]['name'] == product['name'] and assignment(public[product['sku']]) == dest_path
    movement([after_move[p['sku']] for p in original], dest_path, 0)
    stale = [after_move[bare['sku']], original[0]]
    assert move(stale, source_path)[0] == 409
    latest, _ = catalogue()
    assert all(latest[sku] == after_move[sku] for sku in [*sku_set, anchor['sku']])
    assert {m['id'] for m in pages()} == history_before | {move_id}

    customer = {'oai-authenticated-user-id':'history-customer', 'oai-authenticated-user-email':'customer@example.invalid'}
    for identity in ({}, customer):
        assert history(auth=identity)[0] == 403 and history(move_id, auth=identity)[0] == 403
        assert undo(move_id, identity)[0] == 403
    assert undo(move_id, {**headers, 'Origin':'https://example.invalid'})[0] == 403
    missing = str(uuid4())
    assert history(missing)[0] == 404 and undo(missing)[0] == 404
    assert history('not-a-move')[0] == 400 and undo('not-a-move')[0] == 400
    assert ok(history(move_id))['move']['undoneAt'] is None

    # Receipts retain the original names. Undo copies the latest product version, including a later price/photo edit.
    category('Workshop shelf '+number, 'رف الورشة '+arabic, existing=source)
    category('Ceramic pieces', 'قطع خزفية', source, leaf)
    category('Celebration shelf '+number, 'رف المناسبات '+arabic, existing=dest)
    category('Reception pieces', 'قطع الاستقبال', dest, dest_leaf)
    edited = dict(product_values(after_move[piece['sku']]), name=['Palm serving dish', 'طبق تقديم النخلة'],
                  unit=71.50, setup=12.25, salePrice=64.75, clearance=True, featured=True)
    photo = art('palm-dish.png', '#bb9064')
    body, mime = gallery_form(dict(action='save', product=edited, expectedRevision=after_move[piece['sku']]['revision'],
                                   gallery=[{'upload':0}, 'template']), [photo])
    ok(call(body=body, mime=mime))
    before_undo, _ = catalogue()
    new_piece = before_undo[piece['sku']]
    assert new_piece['name'] == edited['name'] and len(new_piece['gallery']) == 2 and new_piece['salePrice'] == 64.75
    receipt_again = ok(history(move_id))
    assert receipt_again['move'] == head and {r['sku']:r for r in pages(move_id, receipt_again)} == details
    undone = ok(undo(move_id))
    assert undone['moveId'] == move_id and undone['alreadyUndone'] is False and undone['restored'] == len(original)
    assert type(undone['undoneAt']) is int and undone['undoneAt'] >= head['createdAt']
    returned = {p['sku']:p for p in undone['products']}
    assert set(returned) == sku_set
    restored, _ = catalogue()
    for old in original:
        sku = old['sku']
        compare(before_undo[sku], restored[sku], assignment(old))
        assert assignment(returned[sku]) == assignment(old) and returned[sku]['revision'] == restored[sku]['revision']
    assert restored[anchor['sku']] == before_undo[anchor['sku']]
    assert restored[legacy_sku]['quoteRevision'] == 6
    replay = ok(undo(move_id))
    assert replay['alreadyUndone'] is True and replay['undoneAt'] == undone['undoneAt'] and replay['moveId'] == move_id
    again, _ = catalogue()
    assert all(again[sku] == restored[sku] for sku in sku_set)
    assert {m['id'] for m in pages()} == history_before | {move_id}
    assert ok(history(move_id))['move'] == dict(head, undoneAt=undone['undoneAt'])
    public, public_tree = catalogue(True)
    assert public[piece['sku']]['name'] == edited['name'] and public[piece['sku']]['unit'] == 64.75
    assert public[piece['sku']]['gallery'] == new_piece['gallery'] and hidden['sku'] not in public
    assert path_for(taxonomy_tree(public_tree), *source_path)['subcategoryName'] == ['Ceramic pieces', 'قطع خزفية']
    assert assignment(public[bare['sku']]) == (None, None)

    # A later overlapping move must be undone first, including when both undo clicks arrive together.
    x, y, z = [sample(k, ['Desk piece '+k,'قطعة مكتب '+k], source_path, False) for k in ('x','y','z')]
    first = movement([x, y], dest_path)['moveId']
    current, _ = catalogue()
    second = movement([current[y['sku']], z], (dest, None))['moveId']
    current, _ = catalogue()
    assert_conflict(first, [y['sku']])
    still, _ = catalogue()
    assert all(still[p['sku']] == current[p['sku']] for p in (x, y, z))
    assert ok(undo(second))['restored'] == 2
    after_second, _ = catalogue()
    assert assignment(after_second[y['sku']]) == dest_path and assignment(after_second[z['sku']]) == source_path
    barrier = Barrier(2)
    def simultaneous_undo(_):
        barrier.wait(timeout=10)
        return ok(undo(first))
    with ThreadPoolExecutor(max_workers=2) as pool:
        receipts = list(pool.map(simultaneous_undo, range(2)))
    assert sorted(r['alreadyUndone'] for r in receipts) == [False, True]
    assert receipts[0]['undoneAt'] == receipts[1]['undoneAt']
    current, _ = catalogue()
    for p in (x, y):
        compare(after_second[p['sku']], current[p['sku']], source_path)

    # A manual round trip has the same ending category, but it was a staff decision after the move.
    manual = movement([current[x['sku']], current[y['sku']]], dest_path)['moveId']
    current, _ = catalogue()
    for new_path in (source_path, dest_path):
        item = current[y['sku']]
        save(dict(product_values(item), categoryId=new_path[0], subcategoryId=new_path[1]), item['revision'])
        before_denial, _ = catalogue()
        assert_conflict(manual, [y['sku']])
        current, _ = catalogue()
        assert all(current[p['sku']] == before_denial[p['sku']] for p in (x, y))

    # Detail pagination uses a real mixed-SKU move. Every line must retain its own source and moved revision.
    batch_skus = [f'qa-history-{token}-batch-{i:02d}' for i in range(27)]
    with closing(sqlite3.connect(db_path, timeout=10)) as db, db:
        db.executemany("""INSERT INTO shop_product_versions
            (sku_key,revision,sku,template,name_en,name_ar,description_en,description_ar,unit_minor,setup_minor,
             active,updated_at,category_path) VALUES (?,1,?,'maple-coaster',?,?,'Sample','عيّنة',2700,0,0,?,?)""",
             [(sku, sku, 'Porcelain edition '+str(i), 'نسخة البورسلان '+str(i), int(time.time()*1000),
               json.dumps(source_path if i % 2 else (None, None))) for i, sku in enumerate(batch_skus)])
    current, _ = catalogue()
    batch = [current[sku] for sku in batch_skus]
    big = movement(batch, dest_path)['moveId']
    front = ok(history(big))
    assert len(front['items']) == 25 and front['nextAfter']
    assert history(move_id, front['nextAfter'])[0] == 400
    second_page = ok(history(big, front['nextAfter']))
    assert len(second_page['items']) == 2 and second_page['nextAfter'] is None
    batch_items = {p['sku']:p for p in pages(big, front)}
    assert set(batch_items) == set(batch_skus)
    tree = taxonomy_tree(taxonomy)
    for old in batch:
        item = batch_items[old['sku']]
        assert item['from'] == path_for(tree, *assignment(old)) and item['name'] == old['name'] and item['movedRevision'] == 2

    pager = sample('pages', ['Staff display', 'عرض الفريق'], source_path, False)
    generated = []
    for index in range(12):
        moved = movement([pager], dest_path if index % 2 == 0 else source_path)
        pager = moved['products'][0]
        generated.append(moved['moveId'])
    front = ok(history())
    assert len(front['moves']) == 10 and front['nextBefore']
    previous = [m['id'] for m in pages(first=front)]
    assert set(generated) <= set(previous)
    newest = movement([pager], dest_path)['moveId']
    old_tail = pages(first=ok(history(cursor=front['nextBefore'])))
    assert [m['id'] for m in old_tail] == previous[10:]
    fresh = pages()
    assert fresh[0]['id'] == newest and [m['createdAt'] for m in fresh] == sorted((m['createdAt'] for m in fresh), reverse=True)
    assert {m['id'] for m in fresh} == set(previous) | {newest}

    # This last move stays open for the owner and storefront browser checks.
    origin_name = ['Doha keepsakes '+number, 'تذكارات الدوحة '+arabic]
    origin_leaf_name = ['Desk gifts', 'هدايا المكتب']
    target_name = ['Celebration collection '+number, 'تشكيلة المناسبات '+arabic]
    target_leaf_name = ['Personalised favours', 'توزيعات مخصّصة']
    origin = category(*origin_name)
    origin_leaf = category(*origin_leaf_name, parent=origin)
    target = category(*target_name)
    target_leaf = category(*target_leaf_name, parent=target)
    start, finish = (origin, origin_leaf), (target, target_leaf)
    source_anchor = sample('source-anchor', ['Desk display piece', 'قطعة عرض المكتب'], start)
    destination_anchor = sample('target-anchor', ['Reception display piece', 'قطعة عرض الاستقبال'], finish)
    pendant = sample('palm', ['Palm keepsake', 'تذكار النخلة'], start)
    mosaic = sample('mosaic', ['Mosaic coaster', 'قاعدة الفسيفساء'], start)
    draft = sample('draft', ['Unpublished porcelain sample', 'عيّنة بورسلان غير منشورة'], (None, None), False)
    sample_products = [pendant, mosaic, draft]
    latest_move = movement(sample_products, finish)['moveId']
    assert ok(history())['moves'][0]['id'] == latest_move
    receipts = pages(latest_move)
    live, public_tree = catalogue(True)
    assert draft['sku'] not in live and all(assignment(live[p['sku']]) == finish for p in (pendant, mosaic, destination_anchor))
    assert assignment(live[source_anchor['sku']]) == start
    assert path_for(taxonomy_tree(public_tree), *finish) == path_for(taxonomy_tree(taxonomy), *finish)
    return dict(moveId=latest_move, sourceCategoryId=origin, sourceSubcategoryId=origin_leaf,
                destinationCategoryId=target, destinationSubcategoryId=target_leaf, sourceCategoryName=origin_name,
                sourceSubcategoryName=origin_leaf_name, destinationCategoryName=target_name,
                destinationSubcategoryName=target_leaf_name, skus=[p['sku'] for p in sample_products],
                visibleSkus=[pendant['sku'], mosaic['sku']], hiddenSku=draft['sku'],
                fromPaths={r['sku']:r['from'] for r in receipts}, names={p['sku']:p['name'] for p in sample_products},
                sourceAnchorSku=source_anchor['sku'], anchorSku=destination_anchor['sku'],
                bigMoveId=big, blockedMoveId=manual, blockedSku=y['sku'])
