import * as T from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { softwareRenderer } from './software-renderer.js';
import { createField } from './material-field.js';
import { serviceSpecimen } from './models.js';

function gpuRenderer(canvas, scene, compact) {
  const gl = canvas.getContext('webgl2', {alpha:true,antialias:true,powerPreference:'low-power'});
  if (!gl) return null;
  const renderer = new T.WebGLRenderer({canvas,context:gl,alpha:true,antialias:true});
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1,compact ? 1.3 : 1.65));
  renderer.setClearColor(0,0);
  renderer.toneMapping = T.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.13;
  renderer.shadowMap.enabled = !compact;
  renderer.shadowMap.type = T.PCFSoftShadowMap;

  const studio = new RoomEnvironment();
  const pmrem = new T.PMREMGenerator(renderer);
  const reflection = pmrem.fromScene(studio,.03);
  studio.dispose(); pmrem.dispose();
  scene.environment = reflection.texture;
  scene.environmentIntensity = .93;
  return {
    mode:'webgl', resize(w,h) { renderer.setSize(w,h,false); },
    draw(s,camera) { renderer.render(s,camera); },
    dispose() {
      scene.environment=null; reflection.dispose(); renderer.dispose();
      if (!gl.isContextLost()) renderer.forceContextLoss();
    }
  };
}

export function mountScene(host, {paused,initialProgress=0,signal}) {
  const surface = host.querySelector('[data-surface]');
  const isField = host.dataset.scene === 'home', rtl = document.documentElement.dir === 'rtl';
  const scene = new T.Scene();
  const camera = new T.PerspectiveCamera(35,1,.15,70);
  const fill = new T.HemisphereLight(0xe2e8ff,0x3b3857,.93);
  const key = new T.DirectionalLight(0xfff4eb,2.15);
  const rim = new T.DirectionalLight(0x96b0ff,1.8);
  key.position.set(-3.4,5,7); rim.position.set(2.8,1.6,-3);
  key.castShadow=true; key.shadow.mapSize.set(1024,1024);
  Object.assign(key.shadow.camera,{left:-8,right:8,top:7,bottom:-7,near:.2,far:24});
  key.shadow.bias=-.00045; key.shadow.normalBias=.018;
  scene.add(fill,key,rim);
  const back = new T.Mesh(new T.PlaneGeometry(42,28), new T.ShadowMaterial({opacity:.25}));
  back.position.z=-3.8; back.receiveShadow=true; back.userData.backdrop=true; scene.add(back);
  const field = isField ? createField() : null;
  const specimen = isField ? null : serviceSpecimen(host.dataset.scene);
  const model = (field || specimen).group;
  scene.add(model);
  if (specimen) model.traverse(mesh=>{if(mesh.isMesh){mesh.castShadow=mesh.receiveShadow=true;mesh.userData.largePart=true;}});

  let frame = 0, last = 0, elapsed = 0, progress = initialProgress;
  let visible = true, disposed = false, dragId = null, cursorInside = false;
  let xStart=0, yStart=0, yawStart=0, pitchStart=0, dragYaw=0, dragPitch=0, dragZ=0;
  let w=1,h=1,viewHeight=8,draggingPiece=false, lastSoftwarePaint=0;
  const pointer = {active:false,x:0,y:0};
  const ndc = new T.Vector2(), plane=new T.Plane(new T.Vector3(0,0,1)), ray=new T.Raycaster();
  const point=new T.Vector3(), focus=new T.Vector2(), look=new T.Vector2();
  let canvas = document.createElement('canvas'), renderer;
  function installCanvas() {
    canvas.setAttribute('aria-hidden','true');
    surface.querySelectorAll('canvas').forEach(old=>old.remove()); surface.append(canvas);
    host.dataset.renderer=renderer.mode;
  }
  try { renderer=gpuRenderer(canvas,scene,matchMedia('(max-width:650px)').matches); } catch { renderer=null; }
  if (!renderer) { canvas=document.createElement('canvas'); renderer=softwareRenderer(canvas); }
  installCanvas();
  function resize() {
    w=Math.max(1,surface.clientWidth); h=Math.max(1,surface.clientHeight);
    const aspect=w/h;
    viewHeight=isField ? 8 : Math.max(4.0,3.85/aspect);
    camera.aspect=aspect;
    camera.position.z=viewHeight/(2*Math.tan(camera.fov*Math.PI/360));
    camera.updateProjectionMatrix(); camera.updateMatrixWorld();
    field?.resize(viewHeight*aspect,viewHeight,w<=650,rtl);
    renderer.resize(w,h); requestDraw();
  }
  function coordinate(event) {
    const rect=surface.getBoundingClientRect();
    ndc.set((event.clientX-rect.left)/rect.width*2-1,1-(event.clientY-rect.top)/rect.height*2);
    focus.set(ndc.x,ndc.y);
    ray.setFromCamera(ndc,camera);
    plane.constant = draggingPiece ? -dragZ : 0;
    if(ray.ray.intersectPlane(plane,point)) {
      pointer.x=point.x; pointer.y=point.y; pointer.active=true;
      if(draggingPiece) field.pull(point);
    }
  }
  function move(event) {
    if (paused || (dragId!==null && event.pointerId!==dragId)) return;
    cursorInside=true; coordinate(event);
    if (specimen && dragId!==null) {
      dragYaw=yawStart+(event.clientX-xStart)/w*Math.PI*2;
      dragPitch=T.MathUtils.clamp(pitchStart+(event.clientY-yStart)/h*Math.PI,-1.0,1.0);
    }
    requestDraw();
  }
  function down(event) {
    if(paused || event.button!==0 || dragId!==null) return;
    coordinate(event);
    if(field) {
      const hit=ray.intersectObjects(field.meshes,false)[0];
      if(!hit) return;
      dragZ=hit.point.z; draggingPiece=true; coordinate(event);
      field.grab(hit.object,point);
    }
    dragId=event.pointerId; xStart=event.clientX; yStart=event.clientY;
    yawStart=dragYaw; pitchStart=dragPitch;
    surface.setPointerCapture(event.pointerId); surface.classList.add('is-grabbed');
  }
  function release(event) {
    if (dragId!==event.pointerId) return;
    const id=dragId; dragId=null; draggingPiece=false; field?.release();
    if(surface.hasPointerCapture(id)) surface.releasePointerCapture(id);
    surface.classList.remove('is-grabbed');
    if(event.pointerType==='touch' || !cursorInside) leave();
  }
  function leave() {
    cursorInside=false;
    if(dragId===null){pointer.active=false; focus.set(0,0);}
  }
  function keyInput(event) {
    if(paused || !['ArrowLeft','ArrowRight','Enter'].includes(event.key)) return;
    event.preventDefault();
    const sign=event.key==='ArrowLeft'?-1:1;
    if(field) field.nudge(sign); else dragYaw+=sign*.55;
    requestDraw();
  }
  function draw(now) {
    frame=0;
    if(disposed || document.hidden || !visible) return;
    if(renderer.mode==='canvas' && !paused && now-lastSoftwarePaint<34) {requestDraw(); return;}
    lastSoftwarePaint=now;
    const dt=Math.min(.033, Math.max(.001,(now-(last||now-16))/1000)); last=now;
    if(!paused) elapsed+=dt;
    look.lerp(focus, 1-Math.exp(-dt*7));
    if (field) {
      field.step(progress,elapsed,dt,pointer,!paused);
      const push=Math.sin(Math.PI * progress);
      model.rotation.y=look.x*.065+push*.085; model.rotation.x=-look.y*.055;
      camera.position.x=look.x*.16; camera.position.y=look.y*.11;
      camera.lookAt(0,0,0);
    } else {
      const spread=T.MathUtils.smoothstep(progress,0,.95);
      for(const part of specimen.parts) part.mesh.position.copy(part.home).addScaledVector(part.offset,spread);
      const targetX=.25 + dragPitch - look.y*.21 + spread*.13;
      const targetY=-.48 + dragYaw + look.x*.44 + spread*1.12 + Math.sin(elapsed*.29)*.13;
      model.rotation.x=T.MathUtils.damp(model.rotation.x,targetX,12,dt);
      model.rotation.y=T.MathUtils.damp(model.rotation.y,targetY,12,dt);
      model.rotation.z=-.075+Math.sin(elapsed*.37)*.026;
      model.position.y=Math.sin(elapsed*.63)*.05;
      model.scale.setScalar(1-spread*.10);
    }
    renderer.draw(scene,camera);
    surface.classList.add('is-painted');
    if(!paused) requestDraw();
  }
  function requestDraw() {
    if(!frame && !disposed && visible && !document.hidden) frame=requestAnimationFrame(draw);
  }
  function stopFrame(){cancelAnimationFrame(frame);frame=last=0;}
  function lost(event) {
    event.preventDefault();
    if(disposed || renderer.mode!=='webgl') return;
    renderer.dispose(); canvas=document.createElement('canvas'); renderer=softwareRenderer(canvas);
    installCanvas(); resize();
  }
  canvas.addEventListener('webglcontextlost',lost,{signal});
  surface.addEventListener('pointermove',move,{passive:true,signal});
  surface.addEventListener('pointerdown',down,{signal});
  surface.addEventListener('pointerleave',leave,{signal});
  for(const name of ['pointerup','pointercancel','lostpointercapture']) surface.addEventListener(name,release,{signal});
  surface.addEventListener('keydown',keyInput,{signal});
  surface.tabIndex=paused ? -1 : 0;
  surface.setAttribute('role','group');
  surface.setAttribute('aria-label', isField ?
    (rtl?'مجسم تفاعلي. استخدم مفتاح الإدخال لتحريك القطع.':'Interactive sculpture. Press Enter to stir the pieces.') :
    (rtl?'نموذج تفاعلي. استخدم السهمين للتدوير.':'Interactive model. Use the left and right arrows to rotate.'));
  if(paused && specimen) model.rotation.set(.25,-.48,-.075);
  const resizer=new ResizeObserver(resize); resizer.observe(surface);
  const observer=new IntersectionObserver(([entry])=>{visible=entry.isIntersecting; if(visible)requestDraw();else stopFrame();},{rootMargin:'60px'});
  observer.observe(host);
  document.addEventListener('visibilitychange',()=>{if(document.hidden)stopFrame();else requestDraw();},{signal});
  resize(); requestDraw();
  return {
    setProgress(value) { progress=value; if(visible) requestDraw(); },
    setPaused(value) {
      paused=value; stopFrame(); surface.tabIndex=paused ? -1 : 0;
      if(!paused || !surface.classList.contains('is-painted'))requestDraw();
    },
    dispose() {
      disposed=true; stopFrame(); observer.disconnect(); resizer.disconnect();
      const geometries=new Set(), materials=new Set();
      scene.traverse(mesh=>{if(!mesh.isMesh)return;geometries.add(mesh.geometry);for(const m of [].concat(mesh.material))materials.add(m);});
      geometries.forEach(g=>g.dispose()); materials.forEach(m=>m.dispose());
      key.shadow.dispose(); renderer.dispose(); canvas.remove();
      surface.classList.remove('is-grabbed','is-painted'); surface.removeAttribute('tabindex');
    }
  };
}
