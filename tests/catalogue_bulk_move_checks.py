"""Verify atomic category moves, catalogue preservation and a paged shop/admin sample locally."""
import json
import runpy
import sqlite3
import time
from concurrent.futures import ThreadPoolExecutor
from contextlib import closing
from pathlib import Path
from threading import Barrier
from urllib.error import HTTPError
from urllib.parse import urljoin, urlsplit
from urllib.request import Request, urlopen
from uuid import uuid4

from catalogue_category_checks import ADMIN, PUBLIC, CURRENT, assignment, multipart_csv, product_values, taxonomy_tree
from fresh_quote_checks import fixture_database
from uv_shop_checks import art


def gallery_form(payload, photos):
    boundary = 'bulk-photos-'+uuid4().hex
    pieces = [f'--{boundary}\r\nContent-Disposition: form-data; name="payload"\r\n\r\n'.encode(),
              json.dumps(payload).encode(), b'\r\n']
    for photo in photos:
        pieces.extend([f'--{boundary}\r\nContent-Disposition: form-data; name="galleryPhoto"; filename="{photo["name"]}"\r\n'
                       f'Content-Type: {photo["mimeType"]}\r\n\r\n'.encode(), photo['buffer'], b'\r\n'])
    pieces.append(f'--{boundary}--\r\n'.encode())
    return b''.join(pieces), 'multipart/form-data; boundary='+boundary


def selection(products):
    return [dict(sku=p['sku'], expectedRevision=p['revision']) for p in products]


def compare(before, after, destination):
    unchanged = {k:v for k,v in before.items() if k not in ('categoryId','subcategoryId','revision')}
    current = {k:v for k,v in after.items() if k not in ('categoryId','subcategoryId','revision')}
    # Unedited templates omit the empty threshold map exposed on stored staff records.
    unchanged.setdefault('chainAlertThresholds', {})
    current.setdefault('chainAlertThresholds', {})
    assert unchanged == current, (before['sku'],unchanged,current)
    assert assignment(after) == destination, after
    assert after['revision'] == before['revision'] + int(assignment(before)!=destination), (before,after)


def run(base, headers, state):
    origin, state = urlsplit(base), Path(state).resolve()
    assert origin.scheme == 'http' and origin.hostname == '127.0.0.1' and origin.port
    assert state.name == 'state' and state.parent.name.startswith('dukaan-tide-')
    database = fixture_database(state)
    token = uuid4().hex[:9]
    suffix = str(int(token,16)%1_000_000)
    arabic = suffix.translate(str.maketrans('0123456789','٠١٢٣٤٥٦٧٨٩'))

    def request(path, data=None, identity=None, raw=None, mime=None):
        auth = dict(headers if identity is None else identity)
        if data is not None:
            raw,mime = json.dumps(data).encode(),'application/json'
        if mime:
            auth['Content-Type'] = mime
        url = urljoin(base+'/',path)
        assert urlsplit(url).netloc == origin.netloc
        req = Request(url,headers=auth,data=raw)
        try:
            response = urlopen(req,timeout=30)
        except HTTPError as error:
            response = error
        with response:
            return response.status, response.read()

    def catalogue(public=False):
        status,raw = request(PUBLIC if public else ADMIN,identity={} if public else headers)
        assert status==200, (status,raw[:300])
        body = json.loads(raw)
        return {p['sku']:p for p in body['products']},body['taxonomy']

    def category(name, parent=None):
        _, tree = catalogue()
        code, raw = request(ADMIN,{'action':'saveCategory','name':name,'parentId':parent,'expectedRevision':tree['revision']})
        assert code==201, raw[:400]
        return json.loads(raw)['id']

    def sample(part, title, active=True, template='maple-coaster'):
        return dict(sku='qa-move-'+part+'-'+token,template=template,name=title,
                    description=['Made in Doha.','صُنعت في الدوحة.'],unit=44.75,setup=15.5,active=active)

    def save(product, revision=None):
        code, raw = request(ADMIN,{'action':'save','product':product,'expectedRevision':revision})
        assert code==(201 if revision is None else 200), (code,raw[:500])
        return json.loads(raw)['product']

    def move(items, parent, child=None, identity=None):
        data = {'action':'moveProducts','items':items,'categoryId':parent}
        if child is not None:
            data['subcategoryId'] = child
        status, raw = request(ADMIN,data,identity)
        return status,json.loads(raw)

    def successful(reply, expected, moved, destination):
        code, data = reply
        assert code==200 and (data['moved'],data['unchanged']) == (moved,len(expected)-moved), (code,data)
        returned = {p['sku'].lower():p for p in data['products']}
        assert len(data['products'])==len(expected) and set(returned)=={p['sku'].lower() for p in expected}, data
        latest, _ = catalogue()
        for before in expected:
            p = latest[before['sku']]
            result = returned[p['sku'].lower()]
            assert result['revision']==p['revision'] and assignment(result)==destination
            compare(before,p,destination)
        return latest

    def conflicts(reply, skus):
        code,data = reply
        assert code==409 and data['error']=='bulk_conflict', (code,data)
        assert {s.lower() for s in data['skus']} == {s.lower() for s in skus}, data

    test_parent = category(['Stockroom sample '+suffix, 'عيّنة المخزن '+arabic])
    test_a = category(['Production pieces','قطع الإنتاج'],test_parent)
    test_b = category(['Samples on hold','عيّنات قيد المراجعة'],test_parent)
    initial, _ = catalogue()
    built = next(p for p in initial.values() if p['sku']==p['template'] and p['revision']==0)
    built_path = assignment(built)
    present = save(dict(sample('ready',['Reserved sample','عيّنة محجوزة'],False),categoryId=test_parent,subcategoryId=test_a))
    hidden = save(sample('hidden',['Private keepsake','تذكار خاص'],False))
    stocked = dict(sample('stock',['Pearl necklace','قلادة اللؤلؤ'],template='name-necklace'),
                   unit=109.75,setup=13.25,salePrice=83.5,clearance=True,featured=True,
                   chainStockVersion=1,chainCombinationVersion=1,chainAlertVersion=1)
    stock_key = 'cable|47.5|rose|satin'
    stocked.update(chainStockEdits=[dict(key=stock_key,expected=None,quantity=7)],
                   chainThresholdEdits=[dict(key=stock_key,expected=None,threshold=3)],
                   necklaceOptions={'chainStyle':{'cable':dict(label=['Rose cable','سلسلة وردية'],
                       profile=dict(pattern='cable',width=100,length=100,thickness=100),
                       combinations=[dict(length='47.5',metal='rose',finish='satin',priceMinor=2175,available=True)])}})
    photos = [art('cover.png','#ce7862'),art('detail.png','#618bc1')]
    photo_body, mime = gallery_form(dict(action='save',product=stocked,expectedRevision=None,
                                         gallery=[{'upload':0},'template',{'upload':1}]),photos)
    code,raw = request(ADMIN,raw=photo_body,mime=mime)
    assert code==201, (code,raw[:450])
    # Original listings without an explicit quote revision use their original version for outstanding bags.
    legacy = 'Qa-Legacy-'+token
    now = int(time.time()*1000)
    with closing(sqlite3.connect(database,timeout=10)) as db, db:
        db.execute("""INSERT INTO shop_product_versions
            (sku_key,revision,sku,template,name_en,name_ar,description_en,description_ar,unit_minor,
             setup_minor,active,updated_at,quote_revision,sale_price_minor,clearance,featured)
            VALUES (?,7,?,'maple-coaster','Legacy coaster','قاعدة قديمة','Fixture','عيّنة',8300,1750,1,?,NULL,6900,1,1)""",
                   (legacy.lower(),legacy,now))
    before, _ = catalogue()
    public_before, _ = catalogue(True)
    selected = [before[x] for x in (stocked['sku'],hidden['sku'],legacy,built['sku'],present['sku'])]
    posted = selection(selected)
    posted[2]['sku'] = legacy.upper()
    assert before[legacy]['quoteRevision']==7 and before[built['sku']]['quoteRevision']==0
    assert before[stocked['sku']]['chainAlertThresholds']=={stock_key:3}
    assert len(before[stocked['sku']]['gallery'])==3 and before[stocked['sku']]['necklaceOptions']['chainStyle']['cable']['combinations'][0]['stock']==7
    shopper = {'oai-authenticated-user-id':'bulk-customer','oai-authenticated-user-email':'bulk@example.invalid'}
    for identity in ({},shopper,{**headers,'Origin':'https://example.invalid'}):
        assert move(posted,test_parent,test_a,identity)[0]==403
    miss = 'missing-'+token
    malformed = [([],test_parent,test_a), (posted,None,test_a), (posted,None,None), (posted,miss,None),
                 (posted,test_parent,miss),(posted,built_path[0],test_a),
                 ([posted[0],posted[0]],test_parent,test_a),
                 ([posted[2],dict(posted[2],sku=legacy.lower())],test_parent,test_a),
                 ([posted[0],{'sku':'','expectedRevision':1}],test_parent,test_a),
                 ([posted[0],{'sku':hidden['sku'],'expectedRevision':-1}],test_parent,test_a),
                 ([posted[0],{'sku':hidden['sku']}],test_parent,test_a)]
    for rows,parent,child in malformed:
        code,data = move(rows,parent,child)
        assert code==400, (code,data)
    code,data = move([posted[0],dict(sku=miss,expectedRevision=0)],test_parent,test_a)
    assert code in (400,409), (code,data)
    unchanged, _ = catalogue()
    assert all(unchanged[p['sku']]==p for p in selected)
    code, raw = request(ADMIN,dict(action='moveProducts',items=posted,subcategoryId=test_a))
    assert code==400, (code,raw[:300])

    current = successful(move(posted,test_parent,test_a,{**headers,'Origin':base}),selected,4,(test_parent,test_a))
    visible, public_taxonomy = catalogue(True)
    for p in selected:
        if p['active']:
            compare(public_before[p['sku']],visible[p['sku']],(test_parent,test_a))
        else:
            assert p['sku'] not in visible
    tree = taxonomy_tree(public_taxonomy)
    assert tree[test_parent]['name']==['Stockroom sample '+suffix,'عيّنة المخزن '+arabic]
    assert [(c['id'],c['name']) for c in tree[test_parent]['subcategories']]==[(test_a,['Production pieces','قطع الإنتاج'])]
    gallery = visible[stocked['sku']]['gallery']
    for url,photo in [(gallery[0],photos[0]),(gallery[2],photos[1])]:
        status, blob = request(url,identity={})
        assert status==200 and blob==photo['buffer']
    assert visible[stocked['sku']]['regularUnit']==109.75 and visible[stocked['sku']]['unit']==83.5
    original_moves = {p['sku']:current[p['sku']] for p in selected}
    successful(move(selection(original_moves.values()),test_parent,test_a),list(original_moves.values()),0,(test_parent,test_a))
    replay = move(posted,test_parent,test_a)
    successful(replay,list(original_moves.values()),0,(test_parent,test_a))
    latest, _ = catalogue()
    assert all(latest[sku]==p for sku,p in original_moves.items())
    with closing(sqlite3.connect(database,timeout=10)) as db:
        assert db.execute('SELECT count(*) FROM shop_product_versions WHERE sku_key=?',(legacy.lower(),)).fetchone()[0]==2
        assert db.execute('SELECT count(*) FROM shop_chain_movements WHERE sku_key=?',(stocked['sku'],)).fetchone()[0]==1
    successful(move(selection([latest[hidden['sku']]]),test_parent,test_b),[latest[hidden['sku']]],1,(test_parent,test_b))
    assert test_b not in {c['id'] for c in taxonomy_tree(catalogue(True)[1])[test_parent]['subcategories']}
    successful(move(selection([latest[present['sku']]]),test_parent),[latest[present['sku']]],1,(test_parent,None))
    successful(move(selection([latest[built['sku']]]),*built_path),[latest[built['sku']]],1,built_path)

    # A concurrent product edit wins even when another selected SKU was valid and appeared first.
    latest, _ = catalogue()
    pair = [latest[stocked['sku']],latest[legacy]]
    edit = dict(product_values(pair[1]),unit=pair[1]['unit']+2)
    edited = save(edit,pair[1]['revision'])
    conflicts(move(selection(pair),test_parent,test_b),[legacy])
    after, _ = catalogue()
    assert after[stocked['sku']]==pair[0] and after[legacy]['revision']==edited['revision']
    successful(move(selection([after[stocked['sku']],after[legacy]]),test_parent,test_b),
               [after[stocked['sku']],after[legacy]],2,(test_parent,test_b))

    # Two teams choose different destinations for overlapping lists. The losing list is wholly untouched.
    for i in range(3):
        save(sample('shared'+str(i),['Team sample '+str(i),'عيّنة الفريق '+str(i)],False))
    latest, _ = catalogue()
    x,y,z = [latest['qa-move-shared'+str(i)+'-'+token] for i in range(3)]
    lists,dests = ([x,y],[y,z]),(test_a,test_b)
    barrier = Barrier(2)
    def compete(i):
        barrier.wait(timeout=10)
        return move(selection(lists[i]),test_parent,dests[i])
    with ThreadPoolExecutor(2) as workers:
        responses = list(workers.map(compete,range(2)))
    assert sorted(r[0] for r in responses)==[200,409], responses
    winner = next(i for i,r in enumerate(responses) if r[0]==200)
    loser = 1-winner
    conflicts(responses[loser],[y['sku']])
    current = successful(responses[winner],lists[winner],2,(test_parent,dests[winner]))
    unique_loser = z if loser==1 else x
    assert current[unique_loser['sku']]==unique_loser
    retry = [current[p['sku']] for p in lists[loser]]
    successful(move(selection(retry),test_parent,dests[loser]),retry,2,(test_parent,dests[loser]))

    many = [f'qa-lot-{token}-{i:03d}' for i in range(107)]
    with closing(sqlite3.connect(database,timeout=10)) as db, db:
        db.executemany("""INSERT INTO shop_product_versions
            (sku_key,revision,sku,template,name_en,name_ar,description_en,description_ar,unit_minor,setup_minor,active,updated_at)
            VALUES (?,1,?,'maple-coaster','Sample lot','دفعة تجريبية','Fixture','عيّنة',3200,1300,0,?)""",
                       [(sku,sku,now) for sku in many])
    latest, _ = catalogue()
    records = [latest[sku] for sku in many]
    wrong = selection(records)
    wrong[-1]['expectedRevision'] = 0
    conflicts(move(wrong,test_parent,test_b),[many[-1]])
    untouched, _ = catalogue()
    assert all(untouched[p['sku']]==p for p in records)
    successful(move(selection(records),test_parent,test_b),records,len(many),(test_parent,test_b))

    source_name,destination_name = ['Souq gifts '+suffix,'هدايا السوق '+arabic],['Gift occasions '+suffix,'مناسبات الهدايا '+arabic]
    source,destination = category(source_name),category(destination_name)
    source_leaf_name, destination_leaf_name = ['Personalised collection','التشكيلة المخصّصة'],['Wedding favours','توزيعات الزفاف']
    source_leaf = category(source_leaf_name,source)
    sibling = category(['Desk collection','تشكيلة المكتب'],source)
    destination_leaf = category(destination_leaf_name,destination)
    search, search_en, search_ar = 'qa-select-'+token+'-', 'Souq gift series '+suffix, 'سلسلة هدايا السوق '+arabic
    rows, all_skus, visible_skus = [], [], []
    for i in range(1,13):
        sku = search+str(i).zfill(2)
        active = i<12
        rows.append(dict(sku=sku,template='maple-coaster' if i%2 else 'printed-nameplate',
            name_en=f'{search_en} · {i:02d}',name_ar=search_ar+' · '+str(i).translate(str.maketrans('0123456789','٠١٢٣٤٥٦٧٨٩')),
            description_en='Personalised gift piece.',description_ar='قطعة هدايا مخصّصة.',
            unit_qar=str(23+i),setup_qar='10',active=str(active).lower(),featured='false',sale_price_qar='',
            clearance='false',category_id=source,subcategory_id=source_leaf,revision=''))
        all_skus.append(sku)
        if active:
            visible_skus.append(sku)
    csv_body,mime = multipart_csv(rows,CURRENT,False)
    status,raw = request(ADMIN,raw=csv_body,mime=mime)
    assert status==200 and json.loads(raw)['created']==len(rows), (status,raw[:500])
    companion = save(dict(sample('sibling',['Desk keepsake','تذكار للمكتب']),categoryId=source,subcategoryId=sibling))
    anchor = save(dict(sample('anchor',['Wedding favour display','عرض توزيعات الزفاف']),categoryId=destination,subcategoryId=destination_leaf))
    public,tree = catalogue(True)
    staff,_ = catalogue()
    def at(items,group):
        return {p['sku'] for p in items.values() if assignment(p)==group}
    assert at(staff,(source,source_leaf))==set(all_skus) and at(public,(source,source_leaf))==set(visible_skus)
    assert at(public,(destination,destination_leaf))=={anchor['sku']} and at(public,(source,sibling))=={companion['sku']}
    branches = taxonomy_tree(tree)
    assert branches[source]['name']==source_name and branches[destination]['name']==destination_name
    return dict(sourceCategoryId=source,sourceSubcategoryId=source_leaf,sourceSiblingSubcategoryId=sibling,
                destinationCategoryId=destination,destinationSubcategoryId=destination_leaf,
                sourceCategoryName=source_name,sourceSubcategoryName=source_leaf_name,destinationCategoryName=destination_name,
                destinationSubcategoryName=destination_leaf_name,sourceSkus=all_skus,visibleSourceSkus=visible_skus,
                hiddenSku=all_skus[-1],sourceCount=len(all_skus),visibleSourceCount=len(visible_skus),search=search,
                searchEn=search_en,searchAr=search_ar,anchorSku=anchor['sku'],siblingSku=companion['sku'],
                stressCount=len(many))


if __name__ == '__main__':
    fixture = runpy.run_path(str(Path(__file__).with_name('tide-quote-flow.py')))
    with fixture['mailbox'](0) as (port,_), fixture['local_worker'](port,include_state=True) as (worker,state):
        run(worker,fixture['HEADERS'],state)
    print('Atomic bulk category moves passed.')
