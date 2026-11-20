import test from 'node:test';
import assert from 'node:assert/strict';
import { MeshStandardMaterial, Raycaster, Vector3 } from 'three';
import { makeGift, disposeGift, giftSurfaces } from '../experience/gift-models.js';
import { letteringDirection } from '../experience/gift-artwork.js';

for (const [product, surface] of Object.entries(giftSurfaces)) {
  test(product + ' supports the entire print on its outer face and hides it from the rear', () => {
    const ink = new MeshStandardMaterial(), gift = makeGift(product, 'ivory', ink);
    const print = gift.children.find(mesh => mesh.userData.printSurface);
    const rays = new Raycaster();
    gift.updateMatrixWorld(true);
    for (const x of [-.49, 0, .49]) for (const y of [-.49, 0, .49]) {
      rays.set(new Vector3(x * surface.width, surface.y + y * surface.height, 4), new Vector3(0, 0, -1));
      const hits = rays.intersectObject(gift);
      assert.equal(hits[0].object, print);
      const stock = hits.find(hit => hit.object !== print);
      assert.ok(stock && stock.distance - hits[0].distance < .006, 'Art must sit on the actual product');
    }
    gift.rotation.y = Math.PI; gift.updateMatrixWorld(true);
    rays.set(new Vector3(0, surface.y, 4), new Vector3(0, 0, -1));
    const rear = rays.intersectObject(gift);
    assert.ok(rear.length && rear.every(hit => hit.object !== print));
    disposeGift(gift, ink); ink.dispose();
  });
}
test('mixed Arabic and English lettering follows the first strong letter', () => {
  assert.equal(letteringDirection('2026 – دُكان Doha'), 'rtl');
  assert.equal(letteringDirection('2026 – Doha دُكان'), 'ltr');
  assert.equal(letteringDirection('١٢٣'), 'ltr');
});
