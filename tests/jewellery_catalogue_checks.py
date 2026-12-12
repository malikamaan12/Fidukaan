"""Custom jewellery seeds must preserve owner data when migrations are replayed."""
from pathlib import Path
import json
import sqlite3

root=Path(__file__).resolve().parents[1]
migration=root/'drizzle/0031_custom_jewellery.sql'
expected={'engraved-name-bracelet','initials-disc-necklace','flower-name-pendant','engraved-signet-ring','initial-stud-earrings','monogram-cufflinks','charm-anklet','qatar-map-pendant'}
with sqlite3.connect(':memory:') as db:
    db.row_factory=sqlite3.Row
    for path in sorted((root/'drizzle').glob('*.sql')):
        if path.name<migration.name:db.executescript(path.read_text(encoding='utf-8'))
    original=[tuple(p) for p in db.execute('SELECT * FROM shop_product_versions ORDER BY sku_key,revision')]
    tree=json.loads(db.execute('SELECT categories FROM shop_catalogue_taxonomy').fetchone()[0])
    parent=next(c for c in tree if c['id']=='personal-accessories')
    parent['name'][0]='Owner accessories'
    next(s for s in parent['subcategories'] if s['id']=='necklaces')['name'][0]='Owner necklaces'
    db.execute('UPDATE shop_catalogue_taxonomy SET categories=?',(json.dumps(tree),))
    db.executescript(migration.read_text(encoding='utf-8'))
    after=[tuple(p) for p in db.execute('SELECT * FROM shop_product_versions WHERE sku_key NOT IN ('+','.join('?' for _ in expected)+') ORDER BY sku_key,revision',tuple(expected))]
    assert after==original
    rows=db.execute('SELECT * FROM shop_product_versions WHERE sku_key IN ('+','.join('?' for _ in expected)+')',tuple(expected)).fetchall()
    assert {p['sku_key'] for p in rows}==expected and len(rows)==8
    for p in rows:
        details=json.loads(p['print_details'])
        assert 'jewellery' in details['collections'] and 'gifts' in details['collections']
        assert details['artwork'] and details['personalisation']
        assert all(s['scale']==100 for s in details['sizes'])
        assert p['name_en'] and p['name_ar'] and p['description_en'] and p['description_ar']
        image=json.loads(p['gallery_json'])[0]
        assert (root/'public'/image.lstrip('/')).is_file()
        assert (root/'public'/image.lstrip('/').replace('.webp','-480.webp')).is_file()
    qatar=next(p for p in rows if p['sku_key']=='qatar-map-pendant')
    assert json.loads(qatar['print_details'])['collections']==['qatar','jewellery','gifts']
    tree=json.loads(db.execute('SELECT categories FROM shop_catalogue_taxonomy').fetchone()[0])
    parent=next(c for c in tree if c['id']=='personal-accessories')
    assert parent['name'][0]=='Owner accessories'
    assert next(s for s in parent['subcategories'] if s['id']=='necklaces')['name'][0]=='Owner necklaces'
    assert len({s['id'] for s in parent['subcategories']})==len(parent['subcategories'])
    assert {'necklaces','bracelets','rings','earrings','cufflinks','anklets','phone-cases','keyrings-tags'}=={s['id'] for s in parent['subcategories']}
    db.execute("UPDATE shop_product_versions SET name_en='Owner ring',unit_minor=17300,active=0 WHERE sku_key='engraved-signet-ring'")
    before=[tuple(p) for p in db.execute('SELECT * FROM shop_product_versions ORDER BY sku_key,revision')]
    taxonomy=tuple(db.execute('SELECT revision,categories FROM shop_catalogue_taxonomy').fetchone())
    db.executescript(migration.read_text(encoding='utf-8'))
    assert before==[tuple(p) for p in db.execute('SELECT * FROM shop_product_versions ORDER BY sku_key,revision')]
    assert taxonomy==tuple(db.execute('SELECT revision,categories FROM shop_catalogue_taxonomy').fetchone())
print('Jewellery seeds: 8 listings, bilingual copy, assets, category preservation and replay passed.')
