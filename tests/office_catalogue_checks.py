"""Office membership migration preserves implicit collections, owner edits and quote history."""
from pathlib import Path
import json,sqlite3
root=Path(__file__).resolve().parents[1]
migration=root/'drizzle/0035_office_supplies.sql'
new={'office-staff-id-card','office-logo-lanyard','office-retractable-badge-reel','office-magnetic-name-badge','office-pin-button-badge','office-visiting-cards','office-metal-visiting-card','office-desk-nameplate','office-logo-pen-cup','office-document-tray','office-custom-mouse-pad','office-desk-calendar'}
retained={'corporate-metal-logo-pen','corporate-bamboo-logo-pen','corporate-a5-logo-notebook','corporate-kraft-notebook','monogram-leather-notebook','corporate-desk-set','modular-desk-trays','cactus-pen-cup'}
def latest(db):
    return {r['sku_key']:dict(r) for r in db.execute('SELECT * FROM shop_product_versions v WHERE revision=(SELECT MAX(h.revision) FROM shop_product_versions h WHERE h.sku_key=v.sku_key)')}
with sqlite3.connect(':memory:') as db:
    db.row_factory=sqlite3.Row
    for path in sorted((root/'drizzle').glob('*.sql')):
        if path.name<migration.name:db.executescript(path.read_text(encoding='utf-8'))
    row=latest(db)['corporate-desk-set'];details=json.loads(row['print_details'])
    details['colours'][0]['label'][0]='Owner blue';details['collections']=['gifts','decor']
    db.execute("UPDATE shop_product_versions SET name_en='Owner desk set',unit_minor=23400,active=0,print_details=?,category_path=? WHERE sku_key=? AND revision=?",(json.dumps(details),json.dumps(['desk-office','business-cards']),'corporate-desk-set',row['revision']))
    db.execute('INSERT INTO shop_product_gallery (sku_key,revision,position,image_key) VALUES (?,?,0,?)',('corporate-desk-set',row['revision'],'owner-custom-photo'))
    before=latest(db);history=[tuple(r) for r in db.execute('SELECT * FROM shop_product_versions ORDER BY sku_key,revision')]
    assert 'collections' not in json.loads(before['modular-desk-trays']['print_details'])
    db.executescript(migration.read_text(encoding='utf-8'));after=latest(db)
    assert set(after)-set(before)==new
    for sku,old in before.items():
        current=after[sku]
        if sku in retained:
            assert current['revision']==old['revision']+1
            for key in old:
                if key not in ['revision','updated_at','print_details']:assert current[key]==old[key],(sku,key)
            prior=json.loads(old['print_details']);now=json.loads(current['print_details'])
            assert now['collections']==prior.get('collections',['print'])+['office']
            assert {k:v for k,v in now.items() if k!='collections'}=={k:v for k,v in prior.items() if k!='collections'}
        else:assert current==old,sku
    copied=db.execute('SELECT image_key FROM shop_product_gallery WHERE sku_key=? AND revision=?',('corporate-desk-set',after['corporate-desk-set']['revision'])).fetchone()
    assert copied['image_key']=='owner-custom-photo'
    for sku in new:
        row=after[sku];details=json.loads(row['print_details'])
        assert details['collections']==['office','corporate']
        assert details['artwork'] and details['personalisation']
        assert all(row[k] for k in ['name_en','name_ar','description_en','description_ar'])
        image=json.loads(row['gallery_json'])[0]
        for filename in [image,image.replace('.webp','-480.webp')]:assert (root/'public'/filename.lstrip('/')).is_file(),filename
    all_history=[tuple(r) for r in db.execute('SELECT * FROM shop_product_versions ORDER BY sku_key,revision')]
    assert all(row in all_history for row in history)
    # A later owner removal must not be undone by a replay.
    changed={**after['corporate-desk-set'],'revision':after['corporate-desk-set']['revision']+1,'updated_at':1797076800001,'active':1}
    details=json.loads(changed['print_details']);details['collections']=['gifts'];changed['print_details']=json.dumps(details)
    db.execute('INSERT INTO shop_product_versions ('+','.join(changed)+') VALUES ('+','.join('?' for _ in changed)+')',tuple(changed.values()))
    state=[tuple(r) for r in db.execute('SELECT * FROM shop_product_versions ORDER BY sku_key,revision')]
    tree=tuple(db.execute('SELECT revision,categories FROM shop_catalogue_taxonomy').fetchone())
    gallery=[tuple(r) for r in db.execute('SELECT * FROM shop_product_gallery ORDER BY sku_key,revision,position')]
    db.executescript(migration.read_text(encoding='utf-8'))
    assert state==[tuple(r) for r in db.execute('SELECT * FROM shop_product_versions ORDER BY sku_key,revision')]
    assert tree==tuple(db.execute('SELECT revision,categories FROM shop_catalogue_taxonomy').fetchone())
    assert gallery==[tuple(r) for r in db.execute('SELECT * FROM shop_product_gallery ORDER BY sku_key,revision,position')]
print('Office catalogue: 12 additions, eight memberships, implicit 3D membership, owner galleries and history preservation passed.')
