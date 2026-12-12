"""Verify textile migration preserves owner data and reusable gallery history."""
from pathlib import Path
import json,sqlite3
root=Path(__file__).resolve().parents[1]
migration=root/'drizzle/0033_fabric_collection.sql'
new={'custom-team-polo','kids-name-tshirt','oversized-art-tshirt','personalised-crewneck-sweatshirt','custom-zip-hoodie','printed-sports-jersey','custom-trucker-cap','personalised-canvas-apron','printed-drawstring-bag','personalised-zip-pouch','printed-cushion-cover','personalised-table-runner'}
retained={'personalised-name-tshirt','studio-team-hoodie','heritage-canvas-tote','qatar-skyline-tshirt','souq-canvas-print','personalised-tech-organiser'}
def latest(db):
    return {r['sku_key']:dict(r) for r in db.execute('SELECT * FROM shop_product_versions v WHERE revision=(SELECT MAX(h.revision) FROM shop_product_versions h WHERE h.sku_key=v.sku_key)')}
with sqlite3.connect(':memory:') as db:
    db.row_factory=sqlite3.Row
    for path in sorted((root/'drizzle').glob('*.sql')):
        if path.name<migration.name:db.executescript(path.read_text(encoding='utf-8'))
    row=latest(db)['personalised-name-tshirt']
    d=json.loads(row['print_details']);d['colours'][0]['label'][0]='Owner ivory';d['collections']=['gifts','decor']
    db.execute("UPDATE shop_product_versions SET name_en='Owner custom shirt',unit_minor=12700,active=0,print_details=?,category_path=? WHERE sku_key='personalised-name-tshirt' AND revision=?",(json.dumps(d),json.dumps(['desk-office','business-cards']),row['revision']))
    before=latest(db)
    history=[tuple(r) for r in db.execute('SELECT * FROM shop_product_versions ORDER BY sku_key,revision')]
    db.executescript(migration.read_text(encoding='utf-8'))
    after=latest(db)
    assert set(after)-set(before)==new
    for sku,old in before.items():
        current=after[sku]
        if sku not in retained:
            assert current==old,sku
            continue
        for key in old:
            if key not in ['revision','updated_at','print_details','category_path']:assert current[key]==old[key],(sku,key)
        prior=json.loads(old['print_details']);now=json.loads(current['print_details'])
        assert 'fabric' in now['collections']
        assert {k:v for k,v in now.items() if k!='collections'}=={k:v for k,v in prior.items() if k!='collections'}
        if 'qatar' in prior['collections']:assert 'qatar' in now['collections']
    shirt=after['personalised-name-tshirt']
    assert shirt['name_en']=='Owner custom shirt' and shirt['unit_minor']==12700 and not shirt['active']
    assert shirt['category_path']==json.dumps(['desk-office','business-cards'])
    assert json.loads(shirt['print_details'])['collections']==['gifts','decor','fabric']
    assert json.loads(after['studio-team-hoodie']['print_details'])['collections']==['fabric','gifts']
    for sku in new:
        row=after[sku];d=json.loads(row['print_details'])
        assert d['collections'][0]=='fabric' and d['artwork'] and d['personalisation']
        assert isinstance(row['featured'],int) and all(row[k] for k in ['name_en','name_ar','description_en','description_ar'])
        assert all(v['scale']==100 for v in d['sizes'])
        assert d['labels']['finishes']==['Print placement','موضع الطباعة']
        image=json.loads(row['gallery_json'])[0]
        assert (root/'public'/image.lstrip('/')).is_file()
        assert (root/'public'/image.lstrip('/').replace('.webp','-480.webp')).is_file()
    assert 'insert is not included' in after['printed-cushion-cover']['description_en']
    assert 'separate quote' in after['personalised-table-runner']['description_en']
    # Existing historical revisions are unchanged; replay must not revert owner choices.
    all_history=[tuple(r) for r in db.execute('SELECT * FROM shop_product_versions ORDER BY sku_key,revision')]
    assert all(r in all_history for r in history)
    d=json.loads(shirt['print_details']);d['collections']=['gifts']
    owner_edit={**shirt,'revision':shirt['revision']+1,'updated_at':shirt['updated_at']+1,'print_details':json.dumps(d)}
    db.execute('INSERT INTO shop_product_versions ('+','.join(owner_edit)+') VALUES ('+','.join('?' for _ in owner_edit)+')',tuple(owner_edit.values()))
    replay_before=[tuple(r) for r in db.execute('SELECT * FROM shop_product_versions ORDER BY sku_key,revision')]
    tree=tuple(db.execute('SELECT revision,categories FROM shop_catalogue_taxonomy').fetchone())
    db.executescript(migration.read_text(encoding='utf-8'))
    assert replay_before==[tuple(r) for r in db.execute('SELECT * FROM shop_product_versions ORDER BY sku_key,revision')]
    assert tree==tuple(db.execute('SELECT revision,categories FROM shop_catalogue_taxonomy').fetchone())
print('Fabric catalogue: 12 new products, six curated textiles, owner fields and replay passed.')
