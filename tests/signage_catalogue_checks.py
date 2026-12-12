"""Signage migration preserves the existing desk nameplate, gallery and later owner changes."""
from pathlib import Path
import json,sqlite3
root=Path(__file__).resolve().parents[1]
migration=root/'drizzle/0037_signage_display.sql'
new={'signage-acrylic-logo-sign','signage-frosted-acrylic-sign','signage-reception-logo-display','signage-door-nameplate','signage-room-number-plate','signage-hanging-door-sign','signage-acrylic-qr-stand','signage-wooden-qr-stand','signage-desk-information-sign','signage-reserved-table-sign'}
def latest(db):
    return {r['sku_key']:dict(r) for r in db.execute('SELECT * FROM shop_product_versions v WHERE revision=(SELECT MAX(h.revision) FROM shop_product_versions h WHERE h.sku_key=v.sku_key)')}
with sqlite3.connect(':memory:') as db:
    db.row_factory=sqlite3.Row
    for path in sorted((root/'drizzle').glob('*.sql')):
        if path.name<migration.name:db.executescript(path.read_text(encoding='utf-8'))
    sku='office-desk-nameplate';row=latest(db)[sku]
    db.execute("UPDATE shop_product_versions SET name_en='Owner desk plate',unit_minor=23400,active=0 WHERE sku_key=? AND revision=?",(sku,row['revision']))
    db.execute('INSERT INTO shop_product_gallery (sku_key,revision,position,image_key) VALUES (?,?,0,?)',(sku,row['revision'],'owner-photo'))
    before=latest(db);history=[tuple(r) for r in db.execute('SELECT * FROM shop_product_versions ORDER BY sku_key,revision')]
    db.executescript(migration.read_text(encoding='utf-8'));after=latest(db)
    assert set(after)-set(before)==new
    for key,old in before.items():
        current=after[key]
        if key==sku:
            assert current['revision']==old['revision']+1
            for field in old:
                if field not in ['revision','updated_at','print_details']:assert current[field]==old[field],field
            prior=json.loads(old['print_details']);now=json.loads(current['print_details'])
            assert now['collections']==prior['collections']+['signage']
            assert {k:v for k,v in now.items() if k!='collections'}=={k:v for k,v in prior.items() if k!='collections'}
        else:assert current==old,key
    assert db.execute('SELECT image_key FROM shop_product_gallery WHERE sku_key=? AND revision=?',(sku,after[sku]['revision'])).fetchone()['image_key']=='owner-photo'
    for key in new:
        row=after[key];details=json.loads(row['print_details'])
        assert details['collections']==['signage','corporate'] and details['artwork'] and details['personalisation']
        assert bool(details.get('qr'))==(key in {'signage-acrylic-qr-stand','signage-wooden-qr-stand'})
        assert all(row[k] for k in ['name_en','name_ar','description_en','description_ar'])
        image=json.loads(row['gallery_json'])[0]
        for filename in [image,image.replace('.webp','-480.webp')]:assert (root/'public'/filename.lstrip('/')).is_file(),filename
    all_history=[tuple(r) for r in db.execute('SELECT * FROM shop_product_versions ORDER BY sku_key,revision')]
    assert all(row in all_history for row in history)
    changed={**after[sku],'revision':after[sku]['revision']+1,'updated_at':1797080400001,'active':1}
    details=json.loads(changed['print_details']);details['collections']=['office'];changed['print_details']=json.dumps(details)
    db.execute('INSERT INTO shop_product_versions ('+','.join(changed)+') VALUES ('+','.join('?' for _ in changed)+')',tuple(changed.values()))
    state=[tuple(r) for r in db.execute('SELECT * FROM shop_product_versions ORDER BY sku_key,revision')]
    tree=tuple(db.execute('SELECT revision,categories FROM shop_catalogue_taxonomy').fetchone())
    db.executescript(migration.read_text(encoding='utf-8'))
    assert state==[tuple(r) for r in db.execute('SELECT * FROM shop_product_versions ORDER BY sku_key,revision')]
    assert tree==tuple(db.execute('SELECT revision,categories FROM shop_catalogue_taxonomy').fetchone())
print('Signage catalogue: 10 additions, desk nameplate membership, QR metadata, owner gallery and history preservation passed.')
