"""Qatar collection migration preserves owner edits, quote history and gallery rows."""
from pathlib import Path
import json
import sqlite3

root = Path(__file__).resolve().parents[1]
migration = root / 'drizzle/0030_qatar_collection.sql'
with sqlite3.connect(':memory:') as db:
    db.row_factory = sqlite3.Row
    for path in sorted((root / 'drizzle').glob('*.sql')):
        if path.name < migration.name:
            db.executescript(path.read_text(encoding='utf-8'))
    # Simulate an owner edit, including a gallery upload and a sale, before rollout.
    key = 'doha-skyline-relief-frame'
    original = dict(db.execute('SELECT * FROM shop_product_versions WHERE sku_key=?', (key,)).fetchone())
    edited = dict(original, revision=7, quote_revision=4, name_en='Owner frame title',
                  unit_minor=61234, sale_price_minor=59999, active=0,
                  image_key='owner-photo.webp', gallery_json=None,
                  merchandising='{"newUntil":"","trendingUntil":""}', updated_at=1)
    options = json.loads(edited['print_details'])
    options['finishes'][0]['label'][0] = 'Owner custom finish'
    edited['print_details'] = json.dumps(options)
    db.execute('INSERT INTO shop_product_versions (' + ','.join(edited) + ') VALUES (' + ','.join('?' for _ in edited) + ')', tuple(edited.values()))
    db.execute('INSERT INTO shop_product_gallery VALUES (?,?,?,?)', (key,7,1,'extra-owner-photo.webp'))
    taxonomy = tuple(db.execute('SELECT categories,revision FROM shop_catalogue_taxonomy').fetchone())
    db.executescript(migration.read_text(encoding='utf-8'))
    current = dict(db.execute('SELECT * FROM shop_product_versions WHERE sku_key=? ORDER BY revision DESC LIMIT 1', (key,)).fetchone())
    assert current['revision'] == 8
    for field in edited:
        if field not in ('revision','updated_at','print_details'):
            assert current[field] == edited[field], field
    latest_options = json.loads(current['print_details'])
    assert latest_options.pop('collections') == ['qatar', *options['collections']]
    options.pop('collections')
    assert latest_options == options
    assert tuple(db.execute('SELECT position,image_key FROM shop_product_gallery WHERE sku_key=? AND revision=8', (key,)).fetchone()) == (1,'extra-owner-photo.webp')
    assert dict(db.execute('SELECT * FROM shop_product_versions WHERE sku_key=? AND revision=1', (key,)).fetchone()) == original
    assert dict(db.execute('SELECT * FROM shop_product_versions WHERE sku_key=? AND revision=7', (key,)).fetchone()) == edited
    heads = db.execute('SELECT v.* FROM shop_product_versions v JOIN (SELECT sku_key,MAX(revision) revision FROM shop_product_versions GROUP BY sku_key) h USING(sku_key,revision)').fetchall()
    qatar = {p['sku_key'] for p in heads if 'qatar' in json.loads(p['print_details'] or '{}').get('collections',[])}
    assert len(qatar) == 23
    assert {'doha-skyline-relief-frame','qatar-plate-keychain','qatar-skyline-magnet','doha-steel-bottle','qatar-ceramic-mug','qatar-skyline-tshirt','qatar-skyline-phone-case','souq-courtyard-miniature'} <= qatar
    assert not {'keffiyeh-phone-case','truck-art-phone-case','world-landmark-magnets'} & qatar
    assert taxonomy == tuple(db.execute('SELECT categories,revision FROM shop_catalogue_taxonomy').fetchone())
    # An owner can later remove collection membership; replay must respect that choice.
    removed = dict(current, revision=9, name_en='Later owner title', unit_minor=63210, updated_at=2)
    details = json.loads(current['print_details']); details['collections'].remove('qatar')
    removed['print_details'] = json.dumps(details)
    db.execute('INSERT INTO shop_product_versions (' + ','.join(removed) + ') VALUES (' + ','.join('?' for _ in removed) + ')', tuple(removed.values()))
    before = [tuple(p) for p in db.execute('SELECT * FROM shop_product_versions ORDER BY sku_key,revision')]
    galleries = [tuple(p) for p in db.execute('SELECT * FROM shop_product_gallery ORDER BY sku_key,revision,position')]
    db.executescript(migration.read_text(encoding='utf-8'))
    assert before == [tuple(p) for p in db.execute('SELECT * FROM shop_product_versions ORDER BY sku_key,revision')]
    assert galleries == [tuple(p) for p in db.execute('SELECT * FROM shop_product_gallery ORDER BY sku_key,revision,position')]
print('Qatar migration: 23 pieces; owner edits, history, pricing, gallery and replay verified.')
