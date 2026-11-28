import * as T from 'three';
import {gpuRenderer} from './studio-renderer.js';
import {makePackedPackaging,makePackedCard,makePackedRecipient,recipientLabelPose} from './packed-packaging.js';
import {makePackedProduct} from './packed-products.js';
import {packingCanvas} from './packing-canvas.js';
import {measuredPackingView,makeOutsideTray,addMeasuredBlock,addOutsideSample} from './packing-fit-view.js';

const rad=Math.PI/180;
const defaultView={yaw:18,elevation:43,zoom:1};
const measuredView={...defaultView,elevation:68};
const floor=new T.Plane(new T.Vector3(0,1,0),0);
const clamp=(value,low,high)=>Math.min(high,Math.max(low,value));

function disposeModel(root){
  if(!root)return;
  const geometries=new Set(),materials=new Set(),textures=new Set();
  root.traverse(node=>{
    if(node.isInstancedMesh)node.dispose();
    if(node.geometry)geometries.add(node.geometry);
    for(const mat of Array.isArray(node.material)?node.material:[node.material])if(mat)materials.add(mat);
  });
  for(const mat of materials)for(const value of Object.values(mat))if(value?.isTexture)textures.add(value);
  for(const entry of [...geometries,...materials,...textures])entry.dispose();
}

function geometryCorners(group){
  group.updateMatrixWorld(true);
  const points=[];
  group.traverse(mesh=>{
    if(!mesh.isMesh)return;
    mesh.geometry.computeBoundingBox();
    const {min,max}=mesh.geometry.boundingBox;
    for(const x of [min.x,max.x])for(const y of [min.y,max.y])for(const z of [min.z,max.z])
      points.push(new T.Vector3(x,y,z).applyMatrix4(mesh.matrixWorld));
  });
  return points;
}

function basePosition(plan,slot){
  return {x:-4+(slot%plan.columns+.5)*8/plan.columns,z:-3+(Math.floor(slot/plan.columns)+.5)*6/plan.rows};
}

function makeGrid(columns,rows){
  const pts=[],xStep=8/columns,zStep=6/rows;
  for(let i=0;i<=columns;i++)pts.push(-4+xStep*i,.05,-3,-4+xStep*i,.05,3);
  for(let i=0;i<=rows;i++)pts.push(-4,.05,-3+zStep*i,4,.05,-3+zStep*i);
  const geometry=new T.BufferGeometry();
  geometry.setAttribute('position',new T.Float32BufferAttribute(pts,3));
  return new T.LineSegments(geometry,new T.LineBasicMaterial({color:'#324561',transparent:true,opacity:.38,depthTest:false}));
}

function makeContactTexture(){
  const canvas=document.createElement('canvas');canvas.width=canvas.height=96;
  const ctx=canvas.getContext('2d'),g=ctx.createRadialGradient(48,48,2,48,48,46);
  g.addColorStop(0,'rgba(65,40,28,.48)');g.addColorStop(.55,'rgba(65,40,28,.24)');g.addColorStop(1,'rgba(65,40,28,0)');
  ctx.fillStyle=g;ctx.fillRect(0,0,96,96);
  return new T.CanvasTexture(canvas);
}

export function mountPackingStage(surface,{locale,select,drop,rotatePiece,viewChanged,backendChanged,assetWarning,loadArtwork,cameraState}){
  const scene=new T.Scene(),camera=new T.OrthographicCamera(-6,6,6,-6,.05,120);
  const collection=new T.Group(),ray=new T.Raycaster(),point=new T.Vector3(),ndc=new T.Vector2();
  const view={...defaultView,...cameraState},resources=new Map(),badges=[];
  const labels=document.createElement('div');labels.className='packing-labels';labels.setAttribute('aria-hidden','true');surface.append(labels);
  const canvas=document.createElement('canvas');canvas.setAttribute('aria-hidden','true');surface.prepend(canvas);
  const abort=new AbortController(),opts={signal:abort.signal};
  let device,displayCanvas=canvas,software=false,dead=false,frame=0,width=1,height=1;
  let shell,card,cardText=null,grid,gridKey='',framePoints=[],pointer=null,hover=null,cardCanvas=null;
  let measured,shellHeight,trayBounds=[],recipientName='',recipientLabel=null;
  let state={lines:[],packaging:'',message:'',selected:'',arranging:false,plan:{columns:2,rows:2,pieces:[]}};
  const baseBounds=[];
  for(const x of [-4.28,4.28])for(const z of [-3.28,3.28])for(const y of [-.15,1.1])baseBounds.push(new T.Vector3(x,y,z));
  const flatGeometry=new T.PlaneGeometry(1,1);flatGeometry.rotateX(-Math.PI/2);
  const contactMap=makeContactTexture(),contact=new T.MeshBasicMaterial({map:contactMap,transparent:true,depthWrite:false});
  const highlight=new T.Mesh(flatGeometry,new T.MeshBasicMaterial({color:'#5179ec',transparent:true,opacity:.20,depthWrite:false}));
  const standby=new T.Mesh(new T.BoxGeometry(1,.18,.72),new T.MeshStandardMaterial({color:'#cebaa5',roughness:.8}));
  const standbyBounds=new T.Box3().setFromObject(standby);
  const outsideTray=makeOutsideTray();
  const envelope=new T.Mesh(new T.BoxGeometry(1,1,1),
    new T.MeshStandardMaterial({color:'#b99c72',roughness:.88,transparent:true,opacity:.44,depthWrite:false}));
  const ground=new T.Mesh(new T.PlaneGeometry(160,160),new T.ShadowMaterial({opacity:.14}));
  ground.rotation.x=-Math.PI/2;ground.position.y=-.42;ground.receiveShadow=true;
  const baseShadow=new T.Mesh(flatGeometry,contact);baseShadow.scale.set(12,1,9.7);baseShadow.position.y=-.41;
  const sun=new T.DirectionalLight('#fff3e5',1.85);sun.position.set(-5,14,8);sun.castShadow=true;
  Object.assign(sun.shadow.camera,{left:-10,right:10,top:11,bottom:-10,near:.2,far:38});
  sun.shadow.mapSize.set(1024,1024);sun.shadow.normalBias=.035;
  const fill=new T.DirectionalLight('#e1ebff',.58);fill.position.set(8,6,-2);
  scene.add(new T.HemisphereLight('#fcf6ed','#ad8c7b',.7),sun,fill,ground,baseShadow,collection,highlight,outsideTray);

  function invalidate(){if(!dead&&!frame)frame=requestAnimationFrame(paint);}
  function project(x,y,z){
    point.set(x,y,z).project(camera);
    return [(point.x+1)/2,(1-point.y)/2,point.z];
  }
  function setCamera(){
    const yaw=view.yaw*rad,up=view.elevation*rad;
    camera.position.set(32*Math.sin(yaw)*Math.cos(up),32*Math.sin(up),32*Math.cos(yaw)*Math.cos(up));
    camera.lookAt(0,0,0);camera.updateMatrixWorld();
    let points=state.arranging||view.elevation>85?baseBounds:framePoints;
    if(!state.arranging&&trayBounds.length)points=points.concat(trayBounds);
    let left=Infinity,right=-Infinity,bottom=Infinity,top=-Infinity;
    for(const p of points.length?points:baseBounds){
      point.copy(p).applyMatrix4(camera.matrixWorldInverse);
      left=Math.min(left,point.x);right=Math.max(right,point.x);bottom=Math.min(bottom,point.y);top=Math.max(top,point.y);
    }
    const aspect=width/height,half=Math.max((top-bottom)/2,(right-left)/(2*aspect),1)*1.085/view.zoom;
    const cx=(left+right)/2,cy=(bottom+top)/2;
    Object.assign(camera,{left:cx-half*aspect,right:cx+half*aspect,top:cy+half,bottom:cy-half});
    camera.updateProjectionMatrix();
    surface.dataset.yaw=String(Math.round(view.yaw));surface.dataset.elevation=String(Math.round(view.elevation));
    viewChanged?.({...view});invalidate();
  }
  function frameShell(key,wall){
    shell?.removeFromParent();disposeModel(shell);
    shellHeight=wall;shell=makePackedPackaging(key,wall);scene.add(shell);framePoints=geometryCorners(shell);
    shell.traverse(mesh=>{if(mesh.isMesh){mesh.receiveShadow=true;mesh.castShadow=true;}});
    surface.dataset.packaging=key;setCamera();
  }
  function refreshStationery(message,name){
    const changed=name!==recipientName;
    if(changed){
      recipientName=name;recipientLabel?.removeFromParent();disposeModel(recipientLabel);
      recipientLabel=name?makePackedRecipient(name,locale,invalidate):null;
      if(recipientLabel)scene.add(recipientLabel);
    }
    if(recipientLabel){
      const pose=recipientLabelPose(state.packaging,shellHeight);
      recipientLabel.position.set(pose.x,pose.y,pose.z);recipientLabel.rotation.x=pose.angle;
      recipientLabel.scale.set(pose.width,pose.height,1);
    }
    surface.dataset.hasRecipient=String(!!name);
    surface.dataset.cardHasRecipient=String(!!name&&!!message.trim());
    if(!changed&&message===cardText)return;
    cardText=message;disposeModel(card);card=null;cardCanvas=null;
    if(message.trim()){
      card=makePackedCard(message,locale,invalidate,name);
      card.traverse(node=>{if(node.material?.map?.isCanvasTexture)cardCanvas=node.material.map.image;});
    }
  }
  function keyFor(line,i){return line.id||String(i);}
  let pendingBuilds=0;
  function scheduleModels(){
    if(dead||software)return;
    for(const asset of resources.values()){
      if(pendingBuilds>=2)break;
      if(asset.started)continue;
      asset.started=true;pendingBuilds++;
      const {line,controller}=asset;
      const loadFile=()=>line.file||loadArtwork?.(asset.index)||null;
      Promise.resolve().then(()=>makePackedProduct(line,{locale,loadFile,signal:controller.signal})).then(model=>{
        if(dead||controller.signal.aborted){disposeModel(model);return;}
        asset.model=model;asset.bounds=new T.Box3().setFromObject(model);rebuildPieces();
      }).catch(()=>{
        if(!dead&&!controller.signal.aborted){asset.failed=true;rebuildPieces();}
      }).finally(()=>{pendingBuilds--;scheduleModels();});
    }
  }
  function syncModels(){
    if(software)return;
    const keep=new Set(),active=new Set(state.plan.pieces.map(p=>p.line));
    state.lines.forEach((line,index)=>{
      if(!active.has(index))return;
      const key=keyFor(line,index),signature=JSON.stringify([line.sku,line.spec,line.product?.necklaceOptions,line.uvPlan,line.file?.size,line.file?.lastModified]);
      keep.add(key);
      const previous=resources.get(key);
      if(previous?.signature===signature){previous.index=index;return;}
      if(previous){previous.controller.abort();disposeModel(previous.model);}
      resources.set(key,{signature,line,index,controller:new AbortController(),started:false});
    });
    for(const [key,asset] of resources)if(!keep.has(key)){
      asset.controller.abort();disposeModel(asset.model);resources.delete(key);
    }
    scheduleModels();
  }
  function clearInstances(){
    collection.traverse(node=>{if(node.isInstancedMesh)node.dispose();});
    collection.clear();badges.length=0;
  }
  function addBadge(text,x,y,z,outside=false){
    const badge=document.createElement('span');badge.textContent=text;badge.style.whiteSpace='nowrap';
    if(outside){
      badge.style.background='#79401e';badge.style.direction=locale==='ar'?'rtl':'ltr';
    }
    labels.append(badge);badges.push({badge,x,y,z});
  }
  function visualFor(piece){
    if(piece.key==='card'&&card)return {model:card,bounds:new T.Box3().setFromObject(card)};
    const resource=piece.line!==null&&resources.get(keyFor(state.lines[piece.line],piece.line));
    return resource?.model?resource:{model:standby,bounds:standbyBounds};
  }
  const number=n=>n.toLocaleString(locale==='ar'?'ar-QA-u-nu-arab':'en-GB');
  function drawMeasured(){
    for(const block of measured.contents){
      if(!software){
        const {model,bounds}=visualFor(block.piece);
        addMeasuredBlock(collection,model,bounds,block,envelope);
        if(block.y===0){
          const shade=new T.Mesh(flatGeometry,contact);
          shade.scale.set(block.spanX*1.05,1,block.spanZ*1.05);
          shade.position.set(block.x+(block.cols-1)*block.stepX/2,.002,block.z+(block.rows-1)*block.stepZ/2);
          collection.add(shade);
        }
      }
      if(block.count>1&&measured.contents.length<=16){
        addBadge('×'+number(block.count),block.x+(block.cols-1)*block.stepX/2,
          block.y+block.spanY+.06,block.z+(block.rows-1)*block.stepZ/2);
      }
    }
    const tray=measured.tray;
    if(!tray)return;
    outsideTray.visible=true;
    outsideTray.position.set(tray.x,0,tray.z);outsideTray.scale.set(tray.width,1,tray.depth);
    for(const sample of measured.samples){
      if(!software){
        const {model,bounds}=visualFor(sample.piece);
        addOutsideSample(collection,model,bounds,sample);
      }
      if(sample.count>1&&measured.samples.length>1)addBadge('×'+number(sample.count),sample.x+.69,.06,sample.z+.47);
    }
    addBadge((locale==='ar'?'خارج الصندوق':'Outside')+' · '+number(measured.excluded),tray.x,-.25,tray.z+tray.depth/2+.22,true);
  }
  function rebuildPieces(){
    if(dead)return;
    clearInstances();labels.replaceChildren();
    const {plan,arranging,selected}=state,cw=8/plan.columns,cd=6/plan.rows;
    const gridId=plan.columns+'x'+plan.rows;
    if(gridKey!==gridId){grid?.removeFromParent();disposeModel(grid);grid=makeGrid(plan.columns,plan.rows);grid.renderOrder=3;scene.add(grid);gridKey=gridId;}
    grid.visible=arranging;highlight.visible=false;outsideTray.visible=false;
    if(measured&&!arranging)drawMeasured();
    else for(const piece of plan.pieces){
      const {model,bounds}=visualFor(piece);
      const slot=piece.key===selected&&hover!==null?hover:piece.slot,{x,z}=basePosition(plan,slot);
      const root=new T.Group();root.position.set(x,.09+((piece.key===selected&&hover!==null) ? .16 : 0),z);
      if(!software){
        const visual=model.clone(true),size=bounds.getSize(new T.Vector3()),center=bounds.getCenter(new T.Vector3());
        const sideways=piece.turn%180!==0;
        const scale=Math.min(cw*.84/Math.max(.01,sideways?size.z:size.x),cd*.84/Math.max(.01,sideways?size.x:size.z),Math.min(1.46,cw,cd)/Math.max(.01,size.y));
        visual.scale.multiplyScalar(scale);
        visual.position.sub(new T.Vector3(center.x,bounds.min.y,center.z).multiplyScalar(scale));
        const item=new T.Group();item.add(visual);item.rotation.y=-piece.turn*rad;root.add(item);
        const shade=new T.Mesh(flatGeometry,contact);shade.scale.set(Math.min(cw,size.x*scale*1.25),1,Math.min(cd,size.z*scale*1.32));
        shade.rotation.y=item.rotation.y;root.add(shade);collection.add(root);
      }
      if(piece.count>1)addBadge('×'+number(piece.count),x+cw*.21,.54,z+cd*.2);
      if(arranging&&piece.key===selected){highlight.visible=true;highlight.scale.set(cw*.95,1,cd*.95);highlight.position.set(x,.07,z);}
    }
    surface.dataset.readyModels=String([...resources.values()].filter(a=>a.model).length);
    const unavailable=[...resources.values()].filter(a=>a.failed||a.model?.userData.artworkUnavailable).length;
    surface.dataset.failedModels=String(unavailable);assetWarning?.(unavailable);
    surface.dataset.pieceCount=String(plan.pieces.length);invalidate();
  }
  function paint(){
    frame=0;if(dead||!surface.isConnected||!state.packaging)return;
    if(software)device.draw({...state,measured,hover,cardCanvas,recipientCanvas:recipientLabel?.material.map.image});else device.draw(scene,camera);
    for(const entry of badges){
      const {badge}=entry,[x,y]=project(entry.x,entry.y,entry.z);
      badge.style.left=(x*100)+'%';badge.style.top=(y*100)+'%';
    }
  }
  function resize(){
    const box=surface.getBoundingClientRect();
    if(!box.width||!box.height)return;
    width=Math.round(box.width);height=Math.round(box.height);device.resize(width,height);setCamera();
  }
  function fallback(){
    software=true;device?.dispose();
    displayCanvas=document.createElement('canvas');displayCanvas.setAttribute('aria-hidden','true');canvas.replaceWith(displayCanvas);
    device=packingCanvas(displayCanvas,project,invalidate);surface.dataset.renderer='canvas';backendChanged?.('canvas');
  }
  try{device=gpuRenderer(canvas,scene,matchMedia('(max-width:700px)').matches,.83);}catch{}
  if(!device)fallback();else{scene.environmentIntensity=.36;surface.dataset.renderer='webgl';backendChanged?.('webgl');}
  canvas.addEventListener('webglcontextlost',event=>{
    event.preventDefault();if(dead||software)return;
    for(const asset of resources.values()){asset.controller.abort();disposeModel(asset.model);}resources.clear();
    fallback();rebuildPieces();resize();
  },opts);
  function targetSlot(event){
    const rect=surface.getBoundingClientRect();
    ndc.set((event.clientX-rect.left)/rect.width*2-1,1-(event.clientY-rect.top)/rect.height*2);
    ray.setFromCamera(ndc,camera);
    const p=ray.ray.intersectPlane(floor,point);
    if(!p||p.x< -4||p.x>=4||p.z< -3||p.z>=3)return null;
    return Math.floor((p.z+3)*state.plan.rows/6)*state.plan.columns+Math.floor((p.x+4)*state.plan.columns/8);
  }
  function command(action){
    if(action==='reset')Object.assign(view,measured?measuredView:defaultView);
    if(action==='top')Object.assign(view,{yaw:0,elevation:89.9,zoom:1});
    if(action==='left'||action==='right')view.yaw=(view.yaw+(action==='left'?-24:24)+360)%360;
    if(action==='up'||action==='down')view.elevation=clamp(view.elevation+(action==='up'?12:-12),16,89.9);
    if(action==='closer'||action==='farther')view.zoom=clamp(view.zoom*(action==='closer'?1.18:1/1.18),.8,2);
    setCamera();
  }
  surface.addEventListener('pointerdown',event=>{
    if(pointer||event.button!==0||!event.isPrimary)return;
    const slot=state.arranging?targetSlot(event):null,key=state.plan.pieces.find(p=>p.slot===slot)?.key;
    pointer={id:event.pointerId,x:event.clientX,y:event.clientY,yaw:view.yaw,elevation:view.elevation,key,slot,moved:false};
    if(key)select(key);
    surface.focus({preventScroll:true});surface.setPointerCapture(event.pointerId);
    surface.classList.add('is-packing-drag');
  },opts);
  surface.addEventListener('pointermove',event=>{
    if(pointer?.id!==event.pointerId)return;
    const dx=event.clientX-pointer.x,dy=event.clientY-pointer.y;
    if(Math.hypot(dx,dy)<4&&!pointer.moved)return;
    pointer.moved=true;
    if(!state.arranging){
      view.yaw=(pointer.yaw-dx*225/Math.max(230,width)+720)%360;
      view.elevation=clamp(pointer.elevation+dy*105/Math.max(200,height),16,89.9);setCamera();return;
    }
    if(!pointer.key)return;
    const slot=targetSlot(event);
    if(slot!==hover){hover=slot;rebuildPieces();}
  },opts);
  function end(event){
    if(pointer?.id!==event.pointerId)return;
    const start=pointer,slot=event.type==='pointerup'&&state.arranging?targetSlot(event):null;
    pointer=null;hover=null;surface.classList.remove('is-packing-drag');
    if(surface.hasPointerCapture(event.pointerId))surface.releasePointerCapture(event.pointerId);
    if(slot!==null&&(start.moved&&start.key||!start.key&&start.slot===slot)){
      const key=start.key||state.selected;
      if(key)drop(key,slot);
    }
    rebuildPieces();
  }
  for(const name of ['pointerup','pointercancel','lostpointercapture'])surface.addEventListener(name,end,opts);
  surface.addEventListener('keydown',event=>{
    const key=event.key.toLowerCase(),dir={arrowleft:'left',arrowright:'right',arrowup:'up',arrowdown:'down'}[key];
    if(key==='home'){event.preventDefault();command(state.arranging?'top':'reset');return;}
    if(!state.arranging){if(dir){event.preventDefault();command(dir);}return;}
    const piece=state.plan.pieces.find(p=>p.key===state.selected);if(!piece)return;
    if(key==='r'){event.preventDefault();rotatePiece(piece.key);return;}
    if(!dir)return;
    event.preventDefault();
    const cols=state.plan.columns;
    if(dir==='left'&&piece.slot%cols===0||dir==='right'&&piece.slot%cols===cols-1)return;
    const slot=piece.slot+({left:-1,right:1,up:-cols,down:cols}[dir]);
    if(slot>=0&&slot<cols*state.plan.rows)drop(piece.key,slot);
  },opts);
  const observer=new ResizeObserver(resize);observer.observe(surface);resize();
  return {
    update(next){
      const previous=state;state=next;
      if(next.fit!==previous.fit||next.plan!==previous.plan){
        measured=next.fit?measuredPackingView(next.fit,next.plan):null;
        const tray=measured?.tray;
        trayBounds=[];
        if(tray)for(const x of [-1,1])for(const z of [-1,1])for(const y of [-.25,1.05])
          trayBounds.push(new T.Vector3(tray.x+x*(tray.width/2+.65),y,tray.z+z*(tray.depth/2+.55)));
        if(!previous.fit&&next.fit&&!cameraState&&!next.arranging)Object.assign(view,measuredView);
        if(next.fit){
          surface.dataset.boxSize=next.fit.size;surface.dataset.fitPacked=String(next.fit.packed);
          surface.dataset.fitOutside=String(measured.excluded);
        }else{
          delete surface.dataset.boxSize;delete surface.dataset.fitPacked;delete surface.dataset.fitOutside;
        }
      }
      const wall=measured?.wall;
      if(next.packaging!==previous.packaging||wall!==shellHeight)frameShell(next.packaging,wall);
      else if(next.fit!==previous.fit)setCamera();
      refreshStationery(next.message,next.recipient?.trim()?next.recipient:'');
      syncModels();rebuildPieces();
      if(next.arranging!==previous.arranging){
        hover=null;pointer=null;surface.classList.remove('is-packing-drag');
        command(next.arranging?'top':'reset');
      }
      surface.dataset.mode=next.arranging?'arrange':'rotate';
    },
    command,
    dispose(){
      dead=true;abort.abort();observer.disconnect();cancelAnimationFrame(frame);
      for(const asset of resources.values()){asset.controller.abort();disposeModel(asset.model);}
      resources.clear();clearInstances();
      disposeModel(shell);disposeModel(card);disposeModel(recipientLabel);disposeModel(grid);disposeModel(standby);disposeModel(outsideTray);disposeModel(envelope);
      ground.geometry.dispose();ground.material.dispose();flatGeometry.dispose();highlight.material.dispose();contact.dispose();contactMap.dispose();sun.shadow.map?.dispose();
      device.dispose();displayCanvas.remove();labels.remove();
    }
  };
}
