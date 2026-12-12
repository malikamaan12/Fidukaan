"""Gift catalogue additions must preserve owner-managed data and complete quote metadata."""
from pathlib import Path
import json
import sqlite3

root=Path(__file__).resolve().parents[1]
migration=root/'drizzle/0032_custom_gifts.sql'
expected={
    'workday-welcome-gift-box','executive-wallet-cardholder-set',
    'passport-luggage-tag-set','personalised-tech-organiser',
    'engraved-jewellery-keepsake-box','engraved-compact-mirror',
    'wedding-ring-keepsake-box','baby-memory-keepsake-box',
    'graduation-achievement-award','teacher-thank-you-gift-set',
    'qatar-heritage-coffee-set','ramadan-eid-keepsake-box'
}
with sqlite3.connect(':memory:') as db:
    db.row_factory=sqlite3.Row
    for path in sorted((root/'drizzle').glob('*.sql')):
        if path.name<migration.name:db.executescript(path.read_text(encoding='utf-8'))
    original=[tuple(p) for p in db.execute('SELECT * FROM shop_product_versions ORDER BY sku_key,revision')]
    tree=json.loads(db.execute('SELECT categories FROM shop_catalogue_taxonomy').fetchone()[0])
    parent=next(c for c in tree if c['id']=='gifts-events')
    parent['name'][0]='Owner gifting'
    next(s for s in parent['subcategories'] if s['id']=='gift-boxes')['name'][0]='Owner gift boxes'
    db.execute('UPDATE shop_catalogue_taxonomy SET categories=?',(json.dumps(tree),))
    db.executescript(migration.read_text(encoding='utf-8'))
    old_after=[tuple(p) for p in db.execute('SELECT * FROM shop_product_versions WHERE sku_key NOT IN ('+','.join('?' for _ in expected)+') ORDER BY sku_key,revision',tuple(expected))]
    assert old_after==original
    rows=db.execute('SELECT * FROM shop_product_versions WHERE sku_key IN ('+','.join('?' for _ in expected)+')',tuple(expected)).fetchall()
    assert {p['sku_key'] for p in rows}==expected and len(rows)==12
    for p in rows:
        d=json.loads(p['print_details'])
        assert d['collections'][0]=='gifts'
        assert d['artwork'] and d['personalisation']
        assert d['labels']['sizes']==['Presentation','التغليف']
        assert d['sizes'][0]['extra']==0 and all(s['scale']==100 for s in d['sizes'])
        assert all(p[k] for k in ['name_en','name_ar','description_en','description_ar'])
        assert len(p['description_en'])<1000 and len(p['description_ar'])<1000
        assert p['unit_minor']>0 and p['setup_minor']>=0
        assert json.loads(p['category_path'])[0]=='gifts-events'
        image=json.loads(p['gallery_json'])[0]
        assert (root/'public'/image.lstrip('/')).is_file(),image
        assert (root/'public'/image.lstrip('/').replace('.webp','-480.webp')).is_file(),image
    coffee=next(p for p in rows if p['sku_key']=='qatar-heritage-coffee-set')
    assert json.loads(coffee['print_details'])['collections']==['gifts','qatar']
    for sku in ['personalised-tech-organiser','engraved-jewellery-keepsake-box','wedding-ring-keepsake-box','baby-memory-keepsake-box','ramadan-eid-keepsake-box']:
        assert 'empty' in next(p for p in rows if p['sku_key']==sku)['description_en'].lower()
    tree=json.loads(db.execute('SELECT categories FROM shop_catalogue_taxonomy').fetchone()[0])
    parent=next(c for c in tree if c['id']=='gifts-events')
    assert parent['name'][0]=='Owner gifting'
    assert next(s for s in parent['subcategories'] if s['id']=='gift-boxes')['name'][0]=='Owner gift boxes'
    assert len({s['id'] for s in parent['subcategories']})==len(parent['subcategories'])
    db.execute("UPDATE shop_product_versions SET name_en='Owner welcome box',unit_minor=28700,active=0 WHERE sku_key='workday-welcome-gift-box'")
    before=[tuple(p) for p in db.execute('SELECT * FROM shop_product_versions ORDER BY sku_key,revision')]
    taxonomy=tuple(db.execute('SELECT revision,categories FROM shop_catalogue_taxonomy').fetchone())
    db.executescript(migration.read_text(encoding='utf-8'))
    assert before==[tuple(p) for p in db.execute('SELECT * FROM shop_product_versions ORDER BY sku_key,revision')]
    assert taxonomy==tuple(db.execute('SELECT revision,categories FROM shop_catalogue_taxonomy').fetchone())
print('Custom gifts: 12 complete bilingual listings, assets, owner-data preservation and migration replay passed.')
