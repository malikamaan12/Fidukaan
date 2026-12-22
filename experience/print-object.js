import * as T from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { gpuRenderer } from './studio-renderer.js';
export {loadPiece} from './product-surface.js';

const DARK = new Set(['orbit-lattice-led-shell','reader-orb-led-shell','falcon-wall-projection-lamp']);

// The lamp is shown against a wall with its original shadow artwork, then on its
// own for inspection. The projection is an illustration, not a throw-distance chart.
// Concept gobos for the optional inserts. The silhouette is projected onto the
// wall behind the same physical housing and lit by its warm point source.
function projection(design,draw){
  if(design==='falcon')return new T.TextureLoader().load('./shop-media/in-use/falcon-shadow.webp',draw);
  const c=document.createElement('canvas');
  c.width=c.height=1536;
  const p=c.getContext('2d');
  p.scale(1.536,1.536);
  p.fillStyle='#fff';p.shadowColor='#fff';p.shadowBlur=5;
  const shape=path=>p.fill(new Path2D(path));
  if(design==='moon'){
    shape('M548 142 A354 354 0 1 0 807 652 A321 321 0 1 1 548 142Z');
    for(const [x,y,r] of [[603,336,52],[760,410,30],[496,261,23],[670,185,19],[444,399,14],[842,319,18],[680,560,22]]){
      p.save();p.translate(x,y);p.scale(r,r);
      shape('M0 -1 Q.09 -.08 .82 0 Q.09 .08 0 1 Q-.09 .08 -.82 0 Q-.09 -.08 0 -1Z');
      p.restore();
    }
  }else if(design==='skyline'){
    const tower=(x,y,w,h)=>p.fillRect(x,y,w,h);
    for(let i=0;i<38;i++){const h=32+Math.round(107*Math.sin(i*5.2)**2);tower(54+i*23,665-h,19,h);}
    shape('M133 661V454Q133 350 164 350T195 454V661Z M227 663L219 362 279 328 275 663Z M303 660L305 290 342 252 383 307 378 660Z M404 658Q456 510 403 248L469 226 Q430 445 476 657Z M536 665L541 308 609 274 595 665Z M642 666V329 Q685 213 725 329V666Z M760 666L750 427 810 448V666Z M840 665V437Q856 364 883 389V665Z');
    tower(341,205,4,116);tower(681,197,4,128);tower(48,653,893,16);
    p.globalCompositeOperation='destination-out';p.shadowBlur=0;
    for(const [x,y,n] of [[148,397,2],[238,369,2],[318,315,4],[552,337,3],[661,349,4],[765,461,2]]){
      for(let k=0;k<n;k++)for(let j=y;j<644;j+=21)if((k+j)%3) tower(x+k*13,j,5,10);
    }
    for(let j=0;j<6;j++)tower(60+j*11,686+j*15,880-22*j,6);
  }else{
    for(const side of [-1,1]){
      p.save();p.translate(500,546);p.scale(side,1);
      for(const [endX,endY,bend] of [[130,-374,36],[302,-330,67],[421,-198,83],[459,-24,86],[392,158,109]]){
        p.save();p.rotate(Math.atan2(endY,endX));
        const w=Math.hypot(endX,endY);
        p.beginPath();p.moveTo(0,0);p.quadraticCurveTo(w*.48,-bend,w,0);p.quadraticCurveTo(w*.52,-bend+10,0,13);p.fill();
        for(let i=3;i<19;i++){
          const k=i/19,x=k*w,y=-2*bend*k*(1-k),l=Math.sin(k*Math.PI)*69;
          p.beginPath();p.moveTo(x,y);p.quadraticCurveTo(x+19,y+6,x+l*.87,y+l);
          p.quadraticCurveTo(x+10,y+l*.55,x-7,y+4);p.fill();
        }
        p.restore();
      }
      p.restore();
    }
  }
  const texture=new T.CanvasTexture(c);
  texture.anisotropy=4;
  return texture;
}
function addWall(scene, draw, design) {
  const wall = new T.Group();
  const face = new T.Mesh(new T.PlaneGeometry(200,200),
    new T.MeshStandardMaterial({color:'#ddb582',roughness:1}));
  wall.add(face);
  const mask = projection(design,draw);
  const wings = new T.Mesh(new T.PlaneGeometry(10,10),
    new T.MeshStandardMaterial({map:mask,color:'#231405',transparent:true,depthWrite:false}));
  wings.position.set(0,.62,.005);
  wall.add(wings);
  wall.userData.project=next=>{
    wings.material.map.dispose();
    wings.material.map=projection(next,draw);
    draw();
  };
  const beam = new T.PointLight('#ffb565',59,13,1.95);
  beam.position.z=2.1;
  wall.add(beam);
  wall.position.z=-.512;
  scene.add(wall);
  return wall;
}

export function mountObject(screen,sku,t,onFail,options={}) {
  const canvas=document.createElement('canvas');
  canvas.tabIndex=0;
  canvas.setAttribute('aria-label',t('3D model. Use arrow keys to rotate and plus or minus to zoom.','مجسم ثلاثي الأبعاد. استخدم الأسهم للتدوير وزرّي الجمع والطرح للتقريب والإبعاد.'));
  const scene=new T.Scene(), camera=new T.PerspectiveCamera(34,1,.026,150);
  const model=options.piece;
  scene.add(model);
  const renderer=gpuRenderer(canvas,scene,true,1.01,true);
  if(!renderer) throw new Error('WebGL2 unavailable');
  const dark=DARK.has(sku);
  scene.background=new T.Color(dark?'#211d1e':'#f5f4f1');
  const key=new T.DirectionalLight('#fff4e9',dark ? .98 : 1.86);
  key.position.set(-3.6,5,3.5);
  key.castShadow=true;
  Object.assign(key.shadow.camera,{left:-2,right:2,top:2,bottom:-2,near:1,far:12});
  key.shadow.camera.updateProjectionMatrix();
  key.shadow.mapSize.set(1024,1024);key.shadow.normalBias=.008;key.shadow.bias=-.00025;
  key.shadow.radius=3;
  const edge=new T.DirectionalLight('#e6efff',dark ? .58 : 1.46);
  edge.position.set(3,2,-3);
  scene.add(key,edge);
  scene.environmentIntensity=dark ? .28 : .84;
  const box = new T.Box3().setFromObject(model), size=box.getSize(new T.Vector3());
  const isLamp=sku==='falcon-wall-projection-lamp';
  const view=model.userData.camera;
  const framing=Math.max(size.y,Math.hypot(size.x,size.z)*.86);
  const distance=framing*2.26;
  const floor=new T.Mesh(new T.PlaneGeometry(12,12),new T.ShadowMaterial({color:'#352d2c',opacity:.15}));
  floor.rotation.x=-Math.PI/2;floor.position.y=box.min.y-.008;floor.receiveShadow=true;
  const contact=new T.Mesh(new T.PlaneGeometry(size.x*1.9,size.z*2.15),new T.ShaderMaterial({
    transparent:true,depthWrite:false,
    vertexShader:'varying vec2 v; void main(){v=uv-.5;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader:'varying vec2 v; void main(){gl_FragColor=vec4(.12,.085,.07,.28*exp(-26.*dot(v,v)));}'
  }));
  contact.position.y=box.min.y-.003;contact.rotation.x=-Math.PI/2;
  if(!isLamp&&sku!=='articulated-fox-charm')scene.add(floor,contact);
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
  const wall=isLamp ? addWall(scene,draw,options.selected||'falcon') : null;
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
  const direction=view?.azimuth??.17;
  const elevation=view?.elevation??(size.y<.37*Math.max(size.x,size.z)?.88:.29);
  function position() {
    const projecting=wall?.visible;
    controls.minAzimuthAngle=projecting?-.7:-Infinity;
    controls.maxAzimuthAngle=projecting? .7:Infinity;
    controls.minPolarAngle=projecting?1.1:.18;
    controls.maxPolarAngle=projecting?2.05:Math.PI-.18;
    controls.minDistance=projecting?3.6:distance*.39;
    controls.maxDistance=projecting?28:distance*1.85;
    camera.position.setFromSphericalCoords(projecting?19:distance,projecting?1.57:Math.PI*.5-elevation,projecting?0:isLamp? .59:direction);
    controls.target.set(0,projecting? .15:0,0);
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
    const select=document.createElement('select');
    select.className='projection-selector';
    select.setAttribute('aria-label',t('Shadow design','تصميم الظل'));
    for(const [id,en,ar] of options.designs||[])select.add(new Option(t(en,ar),id,false,id===options.selected));
    select.onchange=()=>{
      wall.userData.project(select.value);
      options.choose?.(select.value);
    };
    const mode=createButton(detail,detail,()=>{
      wall.visible=!wall.visible;
      select.hidden=!wall.visible;
      mode.textContent=mode.title=wall.visible?detail:projection;
      mode.setAttribute('aria-label',mode.title);
      position();
    });
    mode.className='print-lamp-mode';
    if(select.options.length)tools.append(select);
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
    key.shadow.dispose();
    observer.disconnect();
    scene.traverse(item=>{
      item.geometry?.dispose();
      for(const material of [item.material].flat()){
        material?.map?.dispose();
        material?.dispose();
      }
    });
    renderer.dispose();
  };
}
