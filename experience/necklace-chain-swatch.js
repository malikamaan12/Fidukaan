import * as T from 'three';
import { giftCanvasRenderer } from './gift-canvas.js';
import { finishMetal, makeChainGeometry, metals, resolveChainProfile } from './necklace-model.js';
import { gpuRenderer } from './studio-renderer.js';

const curve=new T.CatmullRomCurve3([
  new T.Vector3(-1.04,.125,-.025),new T.Vector3(-.56,-.02,.018),new T.Vector3(-.03,-.12,.055),
  new T.Vector3(.53,-.07,.022),new T.Vector3(1.04,.15,-.015)
]);
const thumbnails=new Map(), pixelBudget=1_500_000;
let pixels=0, studio=null, releaseTimer, allowGPU=true;

function releaseStudio() {
  clearTimeout(releaseTimer);
  if (!studio) return;
  const {canvas,renderer,material}=studio;
  studio=null;
  window.removeEventListener('pagehide',releaseStudio);
  canvas.removeEventListener('webglcontextlost',contextLost);
  material.dispose(); renderer.dispose(); canvas.width=canvas.height=1;
}
function contextLost(event) {
  event.preventDefault();
  allowGPU=false; releaseStudio();
}

function getStudio() {
  clearTimeout(releaseTimer);
  if (!studio) {
    const scene=new T.Scene(), camera=new T.OrthographicCamera(-1,1,1,-1,.1,10);
    camera.position.z=4;
    const light=new T.DirectionalLight('#fff7e8',2.0), rim=new T.DirectionalLight('#e6efff',1.1);
    light.position.set(-3,4,4); rim.position.set(3,1,2);
    scene.add(light,rim,new T.HemisphereLight('#fff6de','#68566b',.72));
    let canvas=document.createElement('canvas'), renderer;
    if (allowGPU) {
      try { renderer=gpuRenderer(canvas,scene,true); } catch { /* Use the same mesh with the illustrated renderer. */ }
      allowGPU=!!renderer;
    }
    if (!renderer) {
      canvas=document.createElement('canvas');
      renderer=giftCanvasRenderer(canvas);
    } else canvas.addEventListener('webglcontextlost',contextLost);
    const material=new T.MeshPhysicalMaterial();
    studio={scene,camera,canvas,renderer,material};
    window.addEventListener('pagehide',releaseStudio);
  }
  releaseTimer=setTimeout(releaseStudio,15_000);
  return studio;
}

function renderThumbnail(profile,metal,width,height) {
  const {scene,camera,canvas,renderer,material}=getStudio();
  const aspect=width/height, halfHeight=Math.max(.25,1.19/aspect);
  Object.assign(camera,{left:-halfHeight*aspect,right:halfHeight*aspect,top:halfHeight,bottom:-halfHeight});
  camera.updateProjectionMatrix(); renderer.resize(width,height);
  finishMetal(material,metal,'polished');
  const chain=new T.Mesh(makeChainGeometry(curve,profile),material);
  scene.add(chain);
  try {
    renderer.draw(scene,camera);
    const copy=document.createElement('canvas');
    copy.width=width; copy.height=height;
    copy.getContext('2d').drawImage(canvas,0,0,width,height);
    return {image:copy,mode:renderer.mode};
  } finally {
    scene.remove(chain); chain.geometry.dispose();
  }
}

// A chooser can show dozens of designs. Only this temporary studio holds a GPU context;
// individual cards retain 2D pixels, including when the temporary studio goes idle.
export function renderNecklaceChainSwatch(canvas,profile,metal='gold') {
  const ctx=canvas?.getContext('2d');
  if (!ctx) return false;
  if (!canvas.hasAttribute('width')) canvas.width=240;
  if (!canvas.hasAttribute('height')) canvas.height=96;
  if (!canvas.width || !canvas.height) return false;
  const scale=Math.min(1,640/canvas.width,256/canvas.height);
  const width=Math.max(1,Math.round(canvas.width*scale)), height=Math.max(1,Math.round(canvas.height*scale));
  const selected=resolveChainProfile(profile), tone=Object.hasOwn(metals,metal)?metal:'gold';
  const key=[selected.pattern,selected.width,selected.length,selected.thickness,tone,width,height].join('|');
  let thumb=thumbnails.get(key);
  if (thumb) thumbnails.delete(key);
  else {
    thumb=renderThumbnail(selected,tone,width,height);
    pixels+=width*height;
    while (pixels>pixelBudget || thumbnails.size>=40) {
      const [oldKey,old]=thumbnails.entries().next().value;
      pixels-=old.image.width*old.image.height; thumbnails.delete(oldKey);
      old.image.width=old.image.height=1;
    }
  }
  thumbnails.set(key,thumb);
  ctx.clearRect(0,0,canvas.width,canvas.height);
  ctx.drawImage(thumb.image,0,0,canvas.width,canvas.height);
  canvas.dataset.chainPreview=thumb.mode;
  return true;
}
