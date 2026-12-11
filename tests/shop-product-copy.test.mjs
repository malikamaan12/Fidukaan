import assert from 'node:assert/strict';
import {existsSync} from 'node:fs';
import test from 'node:test';
import {currentShopDescription, shopCardDescription, shopImage, shopItems, shopSamplePhoto} from '../lib/shop-catalogue.js';
import {baseProduct, catalogueSnapshot} from '../lib/shop-product.js';

test('each catalogue sample has distinct English and Arabic copy and three real photo sizes', () => {
  const descriptions = [new Set(), new Set()];
  const visibleTemplates=Object.entries(shopItems).filter(([,item])=>item.listing!==false);
  for (const [sku, item] of visibleTemplates) {
    const product = baseProduct(sku);
    for (const [index, locale] of ['en', 'ar'].entries()) {
      assert.ok(item.description[index].length > 50);
      descriptions[index].add(item.description[index]);
      const intro = shopCardDescription(product, locale);
      assert.ok(intro.length > 15 && intro.length < item.description[index].length);
      assert.equal(shopCardDescription({...product, sku:'custom-item'}, locale), product.description[index]);
      const photo = shopSamplePhoto(sku, product.image, locale);
      assert.ok(photo.alt.length > 30);
      assert.equal(/[\u0600-\u06ff]/.test(photo.alt), locale === 'ar');
      const sizes = photo.srcset.split(', ').map(entry => entry.split(' '));
      assert.deepEqual(sizes.map(([, width]) => width), ['480w','880w','1440w']);
      for (const [file] of sizes) assert.ok(existsSync(new URL('../public/site/' + file.split('?')[0], import.meta.url)));
    }
    assert.equal(catalogueSnapshot({...product, revision:1}, sku).image, shopImage(sku));
    assert.equal(shopSamplePhoto(sku, '/api/catalogue/photo?id=' + 'a'.repeat(64)), null);
  }
  for (const seen of descriptions) assert.equal(seen.size, visibleTemplates.length);
});

test('only inherited template descriptions are refreshed, independently in each language', () => {
  const sku = 'desk-organiser';
  const original = ['A fluted pen cup with an adjustable profile and wall thickness.', 'حامل أقلام مخدّد بأبعاد وسماكة جدار قابلة للتعديل.'];
  const edited = 'حامل أقلام من تصميم مريم.';
  assert.deepEqual(currentShopDescription(sku, sku, [original[0], edited]), [shopItems[sku].description[0], edited]);
  assert.deepEqual(currentShopDescription(sku.toUpperCase(), sku, ['Studio commission', original[1]]), ['Studio commission', shopItems[sku].description[1]]);
  assert.deepEqual(currentShopDescription('custom-organiser', sku, original), original);
});
