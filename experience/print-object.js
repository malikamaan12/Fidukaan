import * as T from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { gpuRenderer } from './studio-renderer.js';
import { buildPiece } from './print-models.js';

const DARK = new Set(['orbit-lattice-led-shell','alpine-glow-led-shell','falcon-wall-projection-lamp']);

// The lamp is shown against a wall with its original shadow artwork, then on its
// own for inspection. The projection is an illustration, not a throw-distance chart.
function addWall(scene, draw) {
  const wall = new T.Group();
  const face = new T.Mesh(new T.PlaneGeometry(200,200),
    new T.MeshStandardMaterial({color:'#ddb582',roughness:1}));
  wall.add(face);
  const mask = new T.TextureLoader().load('./shop-media/in-use/falcon-shadow.webp',draw);
  const wings = new T.Mesh(new T.PlaneGeometry(10,10),
    new T.MeshStandardMaterial({map:mask,color:'#231405',transparent:true,depthWrite:false}));
  wings.position.set(0,.62,.005);
  wall.add(wings);
  const beam = new T.PointLight('#ffb565',59,13,1.95);
  beam.position.z=2.1;
  wall.add(beam);
  wall.position.z=-.512;
  scene.add(wall);
  return wall;
}

export function mountObject(screen,sku,t,onFail) {
  const canvas=document.createElement('canvas');
  canvas.tabIndex=0;
  canvas.setAttribute('aria-label',t('3D model. Use arrow keys to rotate and plus or minus to zoom.','مجسم ثلاثي الأبعاد. استخدم الأسهم للتدوير وزرّي الجمع والطرح للتقريب والإبعاد.'));
  const scene=new T.Scene(), camera=new T.PerspectiveCamera(34,1,.026,150);
  const model=buildPiece(sku);
  scene.add(model);
  const renderer=gpuRenderer(canvas,scene,true,1.02);
  if(!renderer) throw new Error('WebGL2 unavailable');
  const dark=DARK.has(sku);
  scene.background=new T.Color(dark?'#181519':'#f4f4f5');
  const key=new T.DirectionalLight('#fff5ec',dark ? .98 : 1.62);
  key.position.set(-3,4,2);
  const edge=new T.DirectionalLight('#e6efff',dark ? .58 : 1.46);
  edge.position.set(3,2,-3);
  scene.add(key,edge);
  scene.environmentIntensity=dark ? .28 : .84;
  const box = new T.Box3().setFromObject(model), size=box.getSize(new T.Vector3());
  const isLamp=sku==='falcon-wall-projection-lamp';
  const framing=Math.max(size.y,Math.hypot(size.x,size.z)*.81);
  const distance=framing*2.42;
  const controls=new OrbitControls(camera,canvas);
  controls.enablePan=false;
  controls.enableDamping=false;
  controls.zoomSpeed=.84;
  let disposed=false, pending=0;
  function draw() {
    if(disposed || pending)return;
    pending=requestAnimationFrame(()=>{
      pending=0;
      renderer.draw(scene,camera);
    });
  }
  const wall=isLamp ? addWall(scene,draw) : null;
  const tools=document.createElement('div');
  tools.className='print-turn';
  const createButton=(symbol,label,action)=>{
    const b=document.createElement('button');
    b.type='button';
    b.setAttribute('aria-label',label);
    b.title=label;
    b.textContent=symbol;
    b.onclick=action;
    tools.append(b);
    return b;
  };
  const direction=sku==='mechanical-dragon-bust' ? .83 : .075;
  function position() {
    const projecting=wall?.visible;
    controls.minAzimuthAngle=projecting?-.7:-Infinity;
    controls.maxAzimuthAngle=projecting? .7:Infinity;
    controls.minPolarAngle=projecting?1.1:.18;
    controls.maxPolarAngle=projecting?2.05:Math.PI-.18;
    controls.minDistance=projecting?3.6:distance*.39;
    controls.maxDistance=projecting?28:distance*1.85;
    camera.position.setFromSphericalCoords(projecting?19:distance,projecting?1.57:1.367,projecting?0:isLamp? .59:direction);
    controls.target.set(0,projecting? .15:-size.y*.041,0);
    controls.update();
    draw();
  }
  function adjust(azimuth,elevation=0,zoom=1) {
    const a=new T.Spherical().setFromVector3(camera.position.clone().sub(controls.target));
    a.theta+=azimuth; a.phi+=elevation; a.radius*=zoom;
    camera.position.setFromSpherical(a).add(controls.target);
    controls.update();
  }
  createButton('−',t('Zoom out','إبعاد'),()=>adjust(0,0,1.215));
  createButton('↺',t('Reset view','إعادة ضبط العرض'),position);
  createButton('+',t('Zoom in','تقريب'),()=>adjust(0,0,1/1.215));
  if(wall){
    const detail=t('Fixture','المصباح'), projection=t('Projection','الإسقاط');
    const mode=createButton(detail,detail,()=>{
      wall.visible=!wall.visible;
      mode.textContent=mode.title=wall.visible?detail:projection;
      mode.setAttribute('aria-label',mode.title);
      position();
    });
    mode.className='print-lamp-mode';
  }
  canvas.onkeydown=e=>{
    const keyMap={ArrowLeft:[-.2],ArrowRight:[.2],ArrowUp:[0,-.15],ArrowDown:[0,.15],'+':[0,0,.82],'=':[0,0,.82],'-':[0,0,1.22]};
    if(e.key==='Home')position();
    else if(Object.hasOwn(keyMap,e.key))adjust(...keyMap[e.key]);
    else return;
    e.preventDefault();
  };
  const lost=()=>{if(!disposed)onFail();};
  canvas.addEventListener('webglcontextlost',lost);
  screen.replaceChildren(canvas,tools);
  const resize=()=>{
    const w=screen.clientWidth, h=screen.clientHeight;
    if (!w || !h) return;
    renderer.resize(w,h);
    camera.aspect=w/h;
    camera.updateProjectionMatrix();
    draw();
  };
  const observer=new ResizeObserver(resize);
  observer.observe(screen);
  controls.addEventListener('change',draw);
  position();
  resize();
  canvas.focus({preventScroll:true});
  return ()=>{
    disposed=true;
    canvas.removeEventListener('webglcontextlost',lost);
    cancelAnimationFrame(pending);
    controls.dispose();
    observer.disconnect();
    scene.traverse(item=>{
      item.geometry?.dispose();
      item.material?.map?.dispose();
      item.material?.dispose();
    });
    renderer.dispose();
  };
}
