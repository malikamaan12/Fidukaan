import { Group, MeshPhysicalMaterial } from 'three';
import { mountProductStage } from './product-stage.js';
import { giftCanvasRenderer } from './gift-canvas.js';
import { necklaceFont, shapeName } from './name-outline.js';
import { finishMetal, makeNecklace, disposeNecklace } from './necklace-model.js';

export function mountJewelleryStudio(host, state, sampleName) {
  const stage = mountProductStage(host, state, canvas => giftCanvasRenderer(canvas), { yaw:-.16, pitch:.10 });
  stage.scene.environmentIntensity = 1.18;
  const display = new Group(), metal = new MeshPhysicalMaterial();
  const stencil = document.createElement('canvas');
  stage.group.add(display);
  let model, profile, shownName, shownView, shownMetal, shownFinish, pending = 0, dead = false;
  function update() {
    if (dead || pending) return;
    pending = requestAnimationFrame(() => {
      pending = 0;
      const name = /\p{Letter}/u.test(state.name) ? state.name.trim() : sampleName;
      if (name !== shownName) {
        profile = shapeName(stencil,name);
        if (!profile) return;
        const next = makeNecklace(profile,metal);
        if (model) { display.remove(model); disposeNecklace(model); }
        display.add(next); model=next; shownName=name; shownView=undefined;
        host.dataset.modelName=name;
      }
      if (state.metal !== shownMetal || state.finish !== shownFinish) {
        finishMetal(metal,state.metal,state.finish);
        shownMetal=state.metal; shownFinish=state.finish;
      }
      if (state.view !== shownView) {
        const full=state.view === 'whole';
        display.position.set(0,full ? -1.86 : -.18,full ? .44 : 0);
        stage.frame(full ? 5.25 : Math.max(1.9,profile.width*1.42),full ? 6.35 : Math.max(1.7,profile.height*2.05));
        shownView=state.view;
      }
      stage.invalidate();
    });
  }
  update();
  document.fonts?.load('160px '+necklaceFont,'Noor نُور').then(() => {
    if (!dead) { shownName=undefined; update(); }
  }).catch(() => {});
  return { update, dispose() {
    dead=true; cancelAnimationFrame(pending); stage.dispose();
    if (model) disposeNecklace(model);
    metal.dispose(); stencil.width=stencil.height=1;
  } };
}
