import * as T from 'three';
import { mountProductStage } from './product-stage.js';
import { giftCanvasRenderer } from './gift-canvas.js';
import { makeGift, disposeGift, giftSurfaces, paperGrain } from './gift-models.js';
import { paintGiftArtwork, surfaceFinishes } from './gift-artwork.js';

export function mountGiftStudio(host, state, language) {
  const artwork = document.createElement('canvas'), bump = document.createElement('canvas');
  const map = new T.CanvasTexture(artwork), relief = new T.CanvasTexture(bump), grain = paperGrain();
  map.colorSpace = T.SRGBColorSpace;
  const ink = new T.MeshPhysicalMaterial({ map, bumpMap: relief, transparent: true, alphaTest: .015,
    depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 });
  const stage = mountProductStage(host, state, canvas => giftCanvasRenderer(canvas, artwork, () => state.finish));
  const { group, invalidate } = stage;
  let model, modelKey = '', previousArt = [], dead = false;
  function update(force = false) {
    if (dead) return;
    const next = state.product + ':' + state.colour;
    if (next !== modelKey) {
      if (model) { group.remove(model); disposeGift(model, ink); }
      model = makeGift(state.product, state.colour, ink, grain); group.add(model); modelKey = next;
      force = true;
    }
    const art = [state.message, state.placement, state.textSize, state.ink, state.finish, state.artImage];
    if (force || art.some((value, i) => value !== previousArt[i])) {
      paintGiftArtwork(artwork, bump, state, giftSurfaces[state.product], language);
      const f = surfaceFinishes[state.finish];
      ink.roughness = f.roughness; ink.metalness = f.metalness; ink.clearcoat = f.clearcoat;
      ink.clearcoatRoughness = .12; ink.bumpScale = f.relief; ink.needsUpdate = true;
      map.needsUpdate = relief.needsUpdate = true; previousArt = art;
      invalidate();
    }
  }
  update(true);
  if (document.fonts) document.fonts.ready.then(() => { if (!dead) update(true); });
  return { update, dispose() {
    dead = true; stage.dispose();
    if (model) disposeGift(model, ink);
    ink.dispose(); map.dispose(); relief.dispose(); grain.dispose();
  } };
}
