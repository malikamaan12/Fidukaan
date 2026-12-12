"""Packaging additions preserve existing owner products, taxonomy names and migration replay."""
from pathlib import Path
import json,sqlite3
root=Path(__file__).resolve().parents[1]
migration=root/'drizzle/0036_custom_packaging.sql'
new={'packaging-magnetic-gift-box','packaging-kraft-mailer-box','packaging-rope-handle-bag','packaging-kraft-paper-bag','packaging-round-logo-stickers','packaging-die-cut-stickers','packaging-product-labels','packaging-clear-labels','packaging-flat-thank-you-card','packaging-folded-thank-you-card','packaging-logo-hang-tags','packaging-printed-tissue-paper'}
def latest(db):
    return {r['sku_key']:dict(r) for r in db.execute('SELECT * FROM shop_product_versions v WHERE revision=(SELECT MAX(h.revision) FROM shop_product_versions h WHERE h.sku_key=v.sku_key)')}
for owner_fixture in [False,True]:
    with sqlite3.connect(':memory:') as db:
        db.row_factory=sqlite3.Row
        for path in sorted((root/'drizzle').glob('*.sql')):
            if path.name<migration.name:db.executescript(path.read_text(encoding='utf-8'))
        if owner_fixture:
            row=latest(db)['office-desk-nameplate']
            row.update(sku_key='packaging-magnetic-gift-box',sku='packaging-magnetic-gift-box',name_en='Owner box',active=0,unit_minor=7654)
            db.execute('INSERT INTO shop_product_versions ('+','.join(row)+') VALUES ('+','.join('?' for _ in row)+')',tuple(row.values()))
            tree=json.loads(db.execute('SELECT categories FROM shop_catalogue_taxonomy').fetchone()[0])
            tree.append({'id':'custom-packaging','name':['Owner packaging','تغليف المالك'],'subcategories':[{'id':'owner-special','name':['Special','خاص']}]})
            db.execute('UPDATE shop_catalogue_taxonomy SET categories=?',(json.dumps(tree),))
        before=latest(db);history=[tuple(r) for r in db.execute('SELECT * FROM shop_product_versions ORDER BY sku_key,revision')]
        db.executescript(migration.read_text(encoding='utf-8'));after=latest(db)
        added=new-({'packaging-magnetic-gift-box'} if owner_fixture else set())
        assert set(after)-set(before)==added
        for sku,row in before.items():assert after[sku]==row,sku
        for sku in added:
            row=after[sku];details=json.loads(row['print_details'])
            assert details['collections']==['packaging','corporate'] and details['artwork'] and details['personalisation']
            assert all(row[k] for k in ['name_en','name_ar','description_en','description_ar'])
            assert json.loads(row['category_path'])[0]=='custom-packaging'
            image=json.loads(row['gallery_json'])[0]
            for filename in [image,image.replace('.webp','-480.webp')]:assert (root/'public'/filename.lstrip('/')).is_file(),filename
        all_history=[tuple(r) for r in db.execute('SELECT * FROM shop_product_versions ORDER BY sku_key,revision')]
        assert all(row in all_history for row in history)
        taxonomy=json.loads(db.execute('SELECT categories FROM shop_catalogue_taxonomy').fetchone()[0])
        parent=next(x for x in taxonomy if x['id']=='custom-packaging')
        if owner_fixture:assert parent['name'][0]=='Owner packaging' and parent['subcategories'][0]['id']=='owner-special'
        assert {'gift-boxes','paper-bags','stickers','labels-tags','thank-you-cards','tissue-wrap'}<={x['id'] for x in parent['subcategories']}
        # Simulate later owner changes to a new product and then retry the same migration.
        row={**after['packaging-clear-labels'],'revision':after['packaging-clear-labels']['revision']+1,'active':0,'unit_minor':999}
        db.execute('INSERT INTO shop_product_versions ('+','.join(row)+') VALUES ('+','.join('?' for _ in row)+')',tuple(row.values()))
        state=[tuple(r) for r in db.execute('SELECT * FROM shop_product_versions ORDER BY sku_key,revision')]
        tree=tuple(db.execute('SELECT revision,categories FROM shop_catalogue_taxonomy').fetchone())
        db.executescript(migration.read_text(encoding='utf-8'))
        assert state==[tuple(r) for r in db.execute('SELECT * FROM shop_product_versions ORDER BY sku_key,revision')]
        assert tree==tuple(db.execute('SELECT revision,categories FROM shop_catalogue_taxonomy').fetchone())
print('Packaging catalogue: 12 additions, owner products and taxonomy preserved, migration replay stable.')
