"""Corporate additions and retirement keep owner edits, historical quotes and replay stable."""
from pathlib import Path
import json,sqlite3
root=Path(__file__).resolve().parents[1]
migration=root/'drizzle/0034_corporate_catalogue.sql'
new={'corporate-executive-welcome-set','corporate-meeting-gift-set','corporate-a5-logo-notebook','corporate-kraft-notebook','corporate-metal-logo-pen','corporate-bamboo-logo-pen','corporate-steel-logo-bottle','corporate-logo-travel-cup'}
retained={'corporate-desk-set','monogram-leather-notebook','workday-welcome-gift-box','executive-wallet-cardholder-set','executive-logo-keychain','name-sports-bottle','monogram-travel-tumbler','custom-team-polo'}
def latest(db):
    return {r['sku_key']:dict(r) for r in db.execute('SELECT * FROM shop_product_versions v WHERE revision=(SELECT MAX(h.revision) FROM shop_product_versions h WHERE h.sku_key=v.sku_key)')}
with sqlite3.connect(':memory:') as db:
    db.row_factory=sqlite3.Row
    for path in sorted((root/'drizzle').glob('*.sql')):
        if path.name<migration.name:db.executescript(path.read_text(encoding='utf-8'))
    # Original starter entries with stored price edits are archived, while renamed owner products remain.
    for sku,en,ar in [('gift-award','Acrylic award','درع أكريليك'),('phone-case','Owner special case','غطاء مخصّص')]:
        db.execute('INSERT INTO shop_product_versions (sku_key,revision,sku,template,name_en,name_ar,description_en,description_ar,unit_minor,setup_minor,active,updated_at) VALUES (?,1,?,?,?,?,?,?,3100,2700,1,1)',(sku,sku,sku,en,ar,'Original product','منتج أصلي'))
    row=latest(db)['corporate-desk-set'];details=json.loads(row['print_details'])
    details['colours'][0]['label'][0]='Owner blue';details['collections']=['gifts','decor']
    db.execute("UPDATE shop_product_versions SET name_en='Owner curated desk set',unit_minor=23400,active=0,print_details=?,category_path=? WHERE sku_key=? AND revision=?",(json.dumps(details),json.dumps(['desk-office','business-cards']),'corporate-desk-set',row['revision']))
    before=latest(db);history=[tuple(r) for r in db.execute('SELECT * FROM shop_product_versions ORDER BY sku_key,revision')]
    db.executescript(migration.read_text(encoding='utf-8'));after=latest(db)
    assert set(after)-set(before)==new
    for sku,old in before.items():
        current=after[sku]
        if sku=='gift-award':
            assert current['active']==0 and current['revision']==old['revision']+1
            for key in old:
                if key not in ['active','revision','updated_at']:assert current[key]==old[key],key
        elif sku in retained:
            for key in old:
                if key not in ['revision','updated_at','print_details']:assert current[key]==old[key],(sku,key)
            prior=json.loads(old['print_details']);now=json.loads(current['print_details'])
            assert now['collections']==prior['collections']+['corporate']
            assert {k:v for k,v in now.items() if k!='collections'}=={k:v for k,v in prior.items() if k!='collections'}
        else:assert current==old,sku
    assert after['phone-case']==before['phone-case']
    for sku in new:
        row=after[sku];details=json.loads(row['print_details'])
        assert details['collections']==['corporate','gifts']
        assert details['artwork'] and details['personalisation']
        assert details['labels']['finishes']==['Logo placement','موضع الشعار']
        assert all(row[k] for k in ['name_en','name_ar','description_en','description_ar'])
        image=json.loads(row['gallery_json'])[0]
        for filename in [image,image.replace('.webp','-480.webp')]:assert (root/'public'/filename.lstrip('/')).is_file(),filename
    all_history=[tuple(r) for r in db.execute('SELECT * FROM shop_product_versions ORDER BY sku_key,revision')]
    assert all(row in all_history for row in history)
    # A later owner removal or deliberate reactivation must not be undone by a replay.
    for sku in ['corporate-desk-set','gift-award']:
        changed={**after[sku],'revision':after[sku]['revision']+1,'updated_at':1797072000001,'active':1}
        if sku=='corporate-desk-set':
            details=json.loads(changed['print_details']);details['collections']=['gifts'];changed['print_details']=json.dumps(details)
        db.execute('INSERT INTO shop_product_versions ('+','.join(changed)+') VALUES ('+','.join('?' for _ in changed)+')',tuple(changed.values()))
    state=[tuple(r) for r in db.execute('SELECT * FROM shop_product_versions ORDER BY sku_key,revision')]
    tree=tuple(db.execute('SELECT revision,categories FROM shop_catalogue_taxonomy').fetchone())
    db.executescript(migration.read_text(encoding='utf-8'))
    assert state==[tuple(r) for r in db.execute('SELECT * FROM shop_product_versions ORDER BY sku_key,revision')]
    assert tree==tuple(db.execute('SELECT revision,categories FROM shop_catalogue_taxonomy').fetchone())
print('Corporate catalogue: eight additions, eight memberships, starter retirement and owner/history preservation passed.')
