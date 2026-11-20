import * as T from 'three';
import { gpuRenderer } from './studio-renderer.js';
import { giftCanvasRenderer } from './gift-canvas.js';
import { makeGift, disposeGift, giftSurfaces, paperGrain } from './gift-models.js';
import { paintGiftArtwork, surfaceFinishes } from './gift-artwork.js';

const clampPitch = value => Math.max(-1.31, Math.min(1.31, value));
const rad = Math.PI / 180;
export function mountGiftStudio(host, state, language) {
  const surface = host.querySelector('[data-gift-surface]');
  const controls = host.querySelector('[data-view-controls]');
  const scene = new T.Scene(), camera = new T.OrthographicCamera(-2, 2, 2, -2, .1, 30);
  camera.position.z = 7;
  scene.add(new T.HemisphereLight('#fff7e8', '#977f88', .70));
  const key = new T.DirectionalLight('#fff2dd', 1.55), rim = new T.DirectionalLight('#e6eaff', .82);
  key.position.set(-3, 5, 5); rim.position.set(4, 1, -2); scene.add(key, rim);
  const artwork = document.createElement('canvas'), bump = document.createElement('canvas');
  const map = new T.CanvasTexture(artwork), relief = new T.CanvasTexture(bump), grain = paperGrain();
  map.colorSpace = T.SRGBColorSpace;
  const ink = new T.MeshPhysicalMaterial({ map, bumpMap: relief, transparent: true, alphaTest: .015,
    depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 });
  const group = new T.Group(); scene.add(group);
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const pose = state.pose || (state.pose = { yaw: -.45, pitch: .25 });
  let yaw = pose.yaw, pitch = pose.pitch, goalYaw = yaw, goalPitch = pitch;
  let frame = 0, lastTime = 0, model, modelKey = '', previousArt = [], dead = false, pointer;
  let canvas = document.createElement('canvas'), renderer;
  try { renderer = gpuRenderer(canvas, scene, matchMedia('(max-width: 650px)').matches); } catch {}
  scene.environmentIntensity = .68;
  if (!renderer) {
    canvas = document.createElement('canvas');
    renderer = giftCanvasRenderer(canvas, artwork, () => state.finish);
  }
  function install() {
    canvas.setAttribute('aria-hidden', 'true');
    surface.prepend(canvas); host.dataset.renderer = renderer.mode;
    canvas.addEventListener('webglcontextlost', contextLost);
  }
  function invalidate() { if (!dead && !frame) frame = requestAnimationFrame(draw); }
  function draw(time) {
    frame = 0;
    const dt = Math.max(1, Math.min(60, time - lastTime)); lastTime = time;
    const ease = reduced.matches || document.documentElement.classList.contains('motion-paused') ? 1 : 1 - Math.exp(-dt / 64);
    yaw += (goalYaw - yaw) * ease; pitch += (goalPitch - pitch) * ease;
    if (Math.abs(goalYaw - yaw) < .001) yaw = goalYaw;
    if (Math.abs(goalPitch - pitch) < .001) pitch = goalPitch;
    group.rotation.set(pitch, yaw, 0, 'XYZ');
    pose.yaw = yaw; pose.pitch = pitch;
    host.dataset.yaw = String(Math.round(yaw / rad)); host.dataset.pitch = String(Math.round(pitch / rad));
    renderer.draw(scene, camera);
    if (yaw !== goalYaw || pitch !== goalPitch) invalidate();
  }
  function resize() {
    const { width, height } = surface.getBoundingClientRect();
    if (!width || !height) return;
    const aspect = width / height, visible = Math.max(3.38, 3.4 / aspect) / 2;
    Object.assign(camera, { left: -aspect * visible, right: aspect * visible, top: visible, bottom: -visible });
    camera.updateProjectionMatrix();
    renderer.resize(Math.round(width), Math.round(height)); invalidate();
  }
  function contextLost(event) {
    event.preventDefault();
    if (dead || renderer.mode !== 'webgl') return;
    canvas.removeEventListener('webglcontextlost', contextLost); canvas.remove();
    renderer.dispose(); canvas = document.createElement('canvas');
    renderer = giftCanvasRenderer(canvas, artwork, () => state.finish);
    install(); resize();
  }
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
  function turn(action) {
    if (action === 'front') {
      const full = Math.PI * 2;
      goalYaw = Math.round(yaw / full) * full; goalPitch = 0;
    } else if (action === 'left' || action === 'right') goalYaw += (action === 'left' ? -1 : 1) * 30 * rad;
    else goalPitch = clampPitch(goalPitch + (action === 'up' ? -1 : 1) * 18 * rad);
    invalidate();
  }
  const abort = new AbortController(), opts = { signal: abort.signal };
  surface.addEventListener('keydown', event => {
    const action = { ArrowLeft: 'left', ArrowRight: 'right', ArrowUp: 'up', ArrowDown: 'down', Home: 'front' }[event.key];
    if (action) { event.preventDefault(); turn(action); }
  }, opts);
  controls.addEventListener('click', event => {
    const button = event.target.closest('[data-turn]');
    if (button) turn(button.dataset.turn);
  }, opts);
  surface.addEventListener('pointerdown', event => {
    if (pointer || event.button !== 0 || !event.isPrimary) return;
    pointer = { id: event.pointerId, x: event.clientX, y: event.clientY, startYaw: yaw, startPitch: pitch };
    goalYaw = yaw; goalPitch = pitch; surface.setPointerCapture(event.pointerId);
    host.classList.add('is-turning');
  }, opts);
  surface.addEventListener('pointermove', event => {
    if (pointer?.id !== event.pointerId) return;
    const scale = Math.PI * 1.6 / Math.max(240, Math.min(surface.clientWidth, surface.clientHeight * 1.45));
    goalYaw = pointer.startYaw + (event.clientX - pointer.x) * scale;
    goalPitch = clampPitch(pointer.startPitch + (event.clientY - pointer.y) * scale);
    invalidate();
  }, opts);
  const end = event => {
    if (pointer?.id !== event.pointerId) return;
    pointer = null; host.classList.remove('is-turning');
  };
  for (const name of ['pointerup', 'pointercancel', 'lostpointercapture']) surface.addEventListener(name, end, opts);
  install(); update(true); resize();
  const observer = new ResizeObserver(resize); observer.observe(surface);
  if (document.fonts) document.fonts.ready.then(() => { if (!dead) update(true); });
  return { update, dispose() {
    dead = true; abort.abort(); observer.disconnect(); cancelAnimationFrame(frame);
    canvas.removeEventListener('webglcontextlost', contextLost); canvas.remove();
    if (model) disposeGift(model, ink);
    ink.dispose(); map.dispose(); relief.dispose(); grain.dispose(); renderer.dispose();
  } };
}
