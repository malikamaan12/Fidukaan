"""Exercise category administration, public visibility and editable CSVs on a disposable Worker."""
import codecs
import csv
import io
import json
import runpy
import sqlite3
import time
from concurrent.futures import ThreadPoolExecutor
from contextlib import closing
from pathlib import Path
from urllib.error import HTTPError
from urllib.parse import urlsplit
from urllib.request import Request, urlopen
from uuid import uuid4

from fresh_quote_checks import fixture_database


ADMIN = '/api/admin/catalogue'
PUBLIC = '/api/catalogue'
OLDEST = ('sku','template','name_en','name_ar','description_en','description_ar','unit_qar','setup_qar','active','revision')
PREVIOUS = (*OLDEST[:-1], 'featured','sale_price_qar','clearance','revision')
CURRENT = (*PREVIOUS[:-1], 'category_id','subcategory_id','revision')


def assignment(product):
    return product['categoryId'], product['subcategoryId']


def product_values(product):
    # Older clients still submit these exact fields without category IDs.
    return {field:product[field] for field in ('sku','template','name','description','unit','setup','active')}


def taxonomy_tree(taxonomy):
    assert isinstance(taxonomy['revision'], int)
    categories = {c['id']:c for c in taxonomy['categories']}
    ids = set()
    assert len(categories) == len(taxonomy['categories'])
    for category_id, category in categories.items():
        assert isinstance(category_id,str) and category_id and category_id not in ids
        ids.add(category_id)
        for node in [category, *category['subcategories']]:
            assert isinstance(node['name'],list) and len(node['name'])==2 and all(node['name']), node
        for leaf in category['subcategories']:
            assert isinstance(leaf['id'],str) and leaf['id'] and leaf['id'] not in ids, leaf
            ids.add(leaf['id'])
    return categories


def multipart_csv(rows, columns, preview):
    text = io.StringIO(newline='')
    writer = csv.DictWriter(text, fieldnames=columns, extrasaction='ignore')
    writer.writeheader()
    writer.writerows(rows)
    boundary = 'dukaan-category-' + uuid4().hex
    raw = (
        f'--{boundary}\r\nContent-Disposition: form-data; name="payload"\r\n\r\n'.encode()
        + json.dumps({'action':'import','preview':preview}).encode()
        + f'\r\n--{boundary}\r\nContent-Disposition: form-data; name="csv"; filename="categories.csv"\r\n'
          'Content-Type: text/csv; charset=utf-8\r\n\r\n'.encode()
        + text.getvalue().encode('utf-8-sig') + f'\r\n--{boundary}--\r\n'.encode()
    )
    return raw, 'multipart/form-data; boundary='+boundary


def run(base, headers, state):
    target = urlsplit(base)
    state = Path(state).resolve()
    assert target.scheme == 'http' and target.hostname == '127.0.0.1' and target.port
    assert state.name == 'state' and state.parent.name.startswith('dukaan-tide-')
    database = fixture_database(state)
    token = uuid4().hex[:9]
    number = str(int(token,16) % 1_000_000)
    arabic_number = number.translate(str.maketrans('0123456789','٠١٢٣٤٥٦٧٨٩'))

    def call(path, data=None, identity=None, body=None, mime=None):
        auth = dict(headers if identity is None else identity)
        if data is not None:
            body, mime = json.dumps(data).encode(), 'application/json'
        if mime:
            auth['Content-Type'] = mime
        request = Request(base+path, data=body, headers=auth)
        try:
            response = urlopen(request, timeout=20)
        except HTTPError as error:
            response = error
        with response:
            return response.status, response.headers, response.read()

    def catalogue(public=False):
        status, _, raw = call(PUBLIC, identity={}) if public else call(ADMIN)
        assert status == 200, (status,raw[:300])
        payload = json.loads(raw)
        tree = taxonomy_tree(payload['taxonomy'])
        entries = {p['sku']:p for p in payload['products']}
        assert len(entries) == len(payload['products'])
        assigned = {}
        for product in [*entries.values(), *payload.get('templates',[])]:
            parent, child = assignment(product)
            if parent is None:
                assert child is None, product
            else:
                assert parent in tree, product
                assert child is None or child in {c['id'] for c in tree[parent]['subcategories']}, product
            if public and parent:
                children = assigned.setdefault(parent,set())
                if child:
                    children.add(child)
        if public:
            assert all(p['active'] for p in entries.values())
            assert set(tree) == set(assigned), (tree.keys(),assigned.keys())
            for parent, children in assigned.items():
                assert children == {c['id'] for c in tree[parent]['subcategories']}, parent
        return payload, tree, entries

    initial, _, _ = catalogue()
    templates = initial['templates']
    template = next(t for t in templates if t['sku']=='maple-coaster')
    different = next(t for t in templates if t['group']!=template['group'])
    defaults = assignment(template)
    assert defaults[0] is not None, 'The physical template should have its seeded default category'
    taxonomy = initial['taxonomy']

    def category(names, parent=None, target_id=None, expected=None, identity=None):
        command = dict(action='saveCategory', parentId=parent, name=names,
                       expectedRevision=taxonomy['revision'] if expected is None else expected)
        if target_id is not None:
            command['id'] = target_id
        return call(ADMIN,command,identity)

    def change(names, parent=None, target_id=None):
        nonlocal taxonomy
        code, _, raw = category(names,parent,target_id)
        assert code == (201 if target_id is None else 200), (code,raw[:500])
        result = json.loads(raw)
        old_revision = taxonomy['revision']
        taxonomy = result['taxonomy']
        tree = taxonomy_tree(taxonomy)
        assert taxonomy['revision'] > old_revision and (target_id is None or result['id']==target_id)
        node = tree[result['id']] if parent is None else next(c for c in tree[parent]['subcategories'] if c['id']==result['id'])
        assert node['name'] == names
        return result['id']

    def names(en, ar):
        return [en+' '+number, ar+' '+arabic_number]

    top_name = names('Occasions', 'المناسبات')
    child_name = ['Wedding gifts', 'هدايا الزفاف']
    other_name, private_name = names('For the desk','للمكتب'), names('Studio prototypes','نماذج الاستوديو')
    main = change(top_name)
    leaf = change(child_name, main)
    other = change(other_name)
    other_leaf = change(child_name, other)  # The same child name is valid under another parent.
    private = change(private_name)
    private_leaf = change(['Prototype review','مراجعة النماذج'], private)
    hidden_leaf = change(['Unreleased patterns','زخارف قيد التطوير'], main)
    bad_id = 'missing-'+token
    revision = taxonomy['revision']
    for duplicate, parent in [(top_name,None),(child_name,main),([child_name[0].upper(),'زخارف أخرى'],main),
                              (['Different translation',child_name[1]],main)]:
        code, _, raw = category(duplicate,parent)
        assert code in (400,409), (code,raw[:350])
    for parent in (bad_id,leaf):
        code, _, raw = category(names('Invalid parent','أصل غير صالح'), parent)
        assert code in (400,404,409), (code,raw[:350])
    code, _, raw = category(names('Stale update','تحديث قديم'), expected=revision-1)
    assert code == 409, (code,raw[:300])
    shopper = {'oai-authenticated-user-id':'category-shopper','oai-authenticated-user-email':'customer@example.invalid'}
    for identity in ({},shopper):
        assert call(ADMIN,identity=identity)[0] == 403
        assert category(names('Unassigned draft','مسودة خاصة'),identity=identity)[0] == 403
        assert category(top_name,parent=None,target_id=main,identity=identity)[0] == 403
    assert catalogue()[0]['taxonomy'] == taxonomy
    assert {main,other,private}.isdisjoint(catalogue(True)[1])
    with ThreadPoolExecutor(2) as pool:
        answers = list(pool.map(lambda pair:category(pair,main,hidden_leaf,expected=revision),
                                (['Draft artwork','أعمال فنية قيد التطوير'],['Draft ornaments','زخارف تجريبية'])))
    assert sorted(answer[0] for answer in answers)==[200,409], [(s,b[:200]) for s,_,b in answers]
    taxonomy = json.loads(next(raw for status,_,raw in answers if status==200))['taxonomy']
    assert taxonomy['revision']>revision and catalogue()[0]['taxonomy']==taxonomy

    def save(item, version, expected=200):
        code, _, raw = call(ADMIN, dict(action='save',product=item,expectedRevision=version))
        assert code == expected, (item['sku'],code,raw[:450])
        saved = json.loads(raw)['product']
        persisted = catalogue()[2][saved['sku']]
        # The admin list also hydrates read-only inventory metadata.
        assert all(persisted.get(k)==v for k,v in saved.items()), (saved,persisted)
        return persisted

    def create(suffix, title, source=template, **fields):
        item = dict(sku=f'qa-category-{suffix}-{token}', template=source['sku'], name=title,
                    description=['Personalised sample from Doha.','قطعة تجريبية مخصّصة من الدوحة.'],
                    unit=28.5, setup=15, active=True)
        return save({**item,**fields}, None, 201)

    # A row authored before categories existed has none of the new persistence fields.
    legacy_sku = 'qa-category-legacy-'+token
    with closing(sqlite3.connect(database,timeout=10)) as db, db:
        db.execute("""INSERT INTO shop_product_versions
            (sku_key,revision,sku,template,name_en,name_ar,description_en,description_ar,unit_minor,setup_minor,active,updated_at,quote_revision)
            VALUES (?,1,?,?,'Legacy maple sample','عيّنة قيقب سابقة','Sample','عيّنة',2700,1200,1,?,1)""",
                   (legacy_sku,legacy_sku,template['sku'],int(time.time()*1000)))
    assert assignment(catalogue()[2][legacy_sku]) == assignment(catalogue(True)[2][legacy_sku]) == defaults

    visible = create('wedding',['Pearl wedding coaster','قاعدة اللؤلؤ للزفاف'])
    assert assignment(visible) == defaults
    quote_rev = visible['quoteRevision']
    visible = save(dict(product_values(visible),categoryId=main,subcategoryId=leaf,featured=True),visible['revision'])
    assert assignment(visible)==(main,leaf) and visible['quoteRevision']==quote_rev
    visible = save(product_values(visible),visible['revision'])
    assert assignment(visible)==(main,leaf) and visible['quoteRevision']==quote_rev
    parent_only = create('occasion',['Celebration keepsake','تذكار المناسبات'],different,categoryId=main)
    other_product = create('desk',['Pearl desk piece','قطعة اللؤلؤ للمكتب'],different,categoryId=other,subcategoryId=other_leaf)
    draft = create('prototype',['Archive prototype','نموذج الأرشيف'],active=False,categoryId=private,subcategoryId=private_leaf)
    unpublished = create('pattern',['Unpublished print','مطبوعة قيد التطوير'],active=False,categoryId=main,subcategoryId=hidden_leaf)
    clear = create('clear',['Unclassified print','مطبوعة غير مصنّفة'],categoryId=main,subcategoryId=leaf)
    clear_quote = clear['quoteRevision']
    clear = save(dict(product_values(clear),categoryId=None,subcategoryId=None), clear['revision'])
    clear = save(product_values(clear), clear['revision'])
    assert assignment(clear)==(None,None) and clear['quoteRevision']==clear_quote

    for parent, child in [(main,other_leaf),(private,bad_id),(bad_id,None),(None,leaf),(leaf,None)]:
        body = {'action':'save','expectedRevision':visible['revision'],
                'product':dict(product_values(visible),categoryId=parent,subcategoryId=child)}
        code, _, raw = call(ADMIN,body)
        assert code in (400,404), (parent,child,code,raw[:350])
    assert catalogue()[2][visible['sku']] == visible
    _, published_tree, published = catalogue(True)
    assert set(c['id'] for c in published_tree[main]['subcategories']) == {leaf}
    assert set(c['id'] for c in published_tree[other]['subcategories']) == {other_leaf}
    assert private not in published_tree and draft['sku'] not in published and unpublished['sku'] not in published
    assert assignment(published[parent_only['sku']])==(main,None) and assignment(published[clear['sku']])==(None,None)

    final_top = names('Celebrations','الاحتفالات')
    final_child = ['Wedding keepsakes','تذكارات الزفاف']
    change(final_top,target_id=main)
    change(final_child,main,target_id=leaf)
    _, revised_tree, revised_items = catalogue(True)
    assert revised_tree[main]['name']==final_top and revised_tree[main]['subcategories'][0]['name']==final_child
    assert assignment(revised_items[visible['sku']])==(main,leaf) and revised_items[visible['sku']]['quoteRevision']==quote_rev

    def export(selected):
        code, hdr, raw = call(ADMIN,dict(action='export',skus=[p['sku'] for p in selected]))
        assert code==200 and hdr.get_content_type()=='text/csv' and raw.startswith(codecs.BOM_UTF8), (code,raw[:300])
        reader = csv.DictReader(io.StringIO(raw.decode('utf-8-sig'),newline=''))
        assert tuple(reader.fieldnames)==CURRENT, reader.fieldnames
        out = {row['sku']:row for row in reader}
        assert set(out)=={p['sku'] for p in selected}
        return out

    def import_rows(rows, cols=CURRENT, preview=False):
        body,mime = multipart_csv(rows,cols,preview)
        code, _, raw = call(ADMIN,body=body,mime=mime)
        return code, json.loads(raw)

    exported = export([visible,parent_only,clear,draft])
    for p in (visible,parent_only,clear,draft):
        row = exported[p['sku']]
        assert (row['category_id'] or None,row['subcategory_id'] or None)==assignment(p)
        assert (row['name_en'],row['name_ar']) == tuple(p['name']) and int(row['revision'])==p['revision']
    new_row = dict(exported[visible['sku']],category_id=other,subcategory_id=other_leaf)
    code, result = import_rows([new_row],preview=True)
    assert code==200 and result['updated']==1 and catalogue()[2][visible['sku']]==visible
    invalid = dict(exported[parent_only['sku']],category_id=main,subcategory_id=other_leaf)
    code, _ = import_rows([new_row,invalid])
    assert code==400 and catalogue()[2][visible['sku']]==visible
    code, result = import_rows([new_row])
    assert code==200 and result['updated']==1, result
    changed = catalogue()[2][visible['sku']]
    assert assignment(changed)==(other,other_leaf) and changed['quoteRevision']==quote_rev
    assert catalogue(True)[1][main]['subcategories']==[]
    for cols in (PREVIOUS,(*OLDEST[:-1],'featured','revision'),OLDEST):
        row = export([changed])[changed['sku']]
        code, result = import_rows([row],cols)
        assert code==200, result
        changed = catalogue()[2][visible['sku']]
        assert assignment(changed)==(other,other_leaf) and changed['quoteRevision']==quote_rev
    row = export([changed])[changed['sku']]
    code, result = import_rows([dict(row,category_id=main,subcategory_id=leaf)])
    assert code==200, result
    assigned = save(dict(product_values(clear),categoryId=main,subcategoryId=leaf),clear['revision'])
    row = export([assigned])[assigned['sku']]
    code, result = import_rows([dict(row,category_id='',subcategory_id='')])
    assert code==200, result
    clear = catalogue()[2][assigned['sku']]
    assert assignment(clear)==(None,None) and clear['quoteRevision']==clear_quote
    old_csv_sku = 'qa-category-old-csv-'+token
    code, result = import_rows([dict(row,sku=old_csv_sku,revision='',active='false')],PREVIOUS)
    assert code==200 and result['created']==1 and assignment(catalogue()[2][old_csv_sku])==defaults, result
    _, public_tree, active = catalogue(True)
    assert assignment(active[visible['sku']])==(main,leaf) and active[visible['sku']]['quoteRevision']==quote_rev
    assert private not in public_tree and [c['id'] for c in public_tree[main]['subcategories']]==[leaf]
    return dict(sku=visible['sku'], productName=visible['name'], categoryId=main, subcategoryId=leaf,
                categoryName=final_top, subcategoryName=final_child, categoryOnlySku=parent_only['sku'],
                otherSku=other_product['sku'], otherCategoryId=other, otherSubcategoryId=other_leaf,
                privateCategoryId=private, privateSubcategoryId=private_leaf, draftSku=draft['sku'],
                hiddenSubcategoryId=hidden_leaf, unclassifiedSku=clear['sku'], legacySku=legacy_sku,
                template=template['sku'])


if __name__ == '__main__':
    fixture = runpy.run_path(str(Path(__file__).with_name('tide-quote-flow.py')))
    with fixture['mailbox'](0) as (port,_), fixture['local_worker'](port,include_state=True) as (worker,state):
        run(worker,fixture['HEADERS'],state)
    print('Catalogue category and subcategory regression passed.')
