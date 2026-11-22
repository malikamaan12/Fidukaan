import * as T from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { crossSection } from './print-geometry.js';

const colours={terracotta:'#ed9970',ivory:'#eee2c8',graphite:'#858d99',blue:'#629de4',sage:'#8cbaa8'};
export function printStage(host) {
  const scene=new T.Scene(),camera=new T.OrthographicCamera(-1,1,1,-1,.01,10000);
  let canvas=document.createElement('canvas'),renderer,ctx;
  try {renderer=new T.WebGLRenderer({canvas,alpha:true,antialias:true,powerPreference:'low-power'});renderer.setPixelRatio(Math.min(devicePixelRatio||1,1.8));}
  catch {canvas=document.createElement('canvas');ctx=canvas.getContext('2d');}
  const section=document.createElement('canvas');section.className='print-section-canvas';section.hidden=true;
  host.replaceChildren(canvas,section);host.dataset.renderer=renderer?'webgl':'canvas';
  canvas.setAttribute('aria-hidden','true');section.setAttribute('aria-hidden','true');
  scene.add(new T.HemisphereLight(0xffefe2,0x758899,1.65));
  const key=new T.DirectionalLight(0xffe6d6,2.65);key.position.set(-3,6,4);scene.add(key);
  const rim=new T.DirectionalLight(0xc4e5ff,2.0);rim.position.set(4,3,-3);scene.add(rim);
  const mat=new T.MeshStandardMaterial({color:colours.terracotta,roughness:.68,side:T.DoubleSide,polygonOffset:true,polygonOffsetFactor:1,polygonOffsetUnits:1});
  const grid=new T.GridHelper(1,20,0x78847f,0x596765);grid.material.transparent=true;grid.material.opacity=.45;scene.add(grid);
  let geometry=new T.BufferGeometry(),object=new T.Mesh(geometry,mat);scene.add(object);
  const outlineMaterial=new T.LineBasicMaterial({color:'#683c28',transparent:true,opacity:.53});
  let outlines,letterFaces=null,framed=[72,72,84],framingDirection=[.76,.72,1.12];
  const controls=new OrbitControls(camera,canvas);controls.enablePan=false;controls.minZoom=.4;controls.maxZoom=5;
  controls.maxPolarAngle=Math.PI*.91;controls.enableDamping=false;
  let vertices=new Float32Array(),dims=[72,72,84],bed=[220,220,250],mode='solid',slice=.5,colour='terracotta',finish='raw';
  let width=1,height=1,span=120,frame=0,dead=false;
  const proj=new T.Matrix4(),v=new T.Vector3();
  function px(x,y,z) {
    v.set(x,z,-y).applyMatrix4(proj);return [(1+v.x)*width/2,(1-v.y)*height/2,v.z];
  }
  function software(){
    const c=ctx;c.clearRect(0,0,width,height);
    proj.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse);
    c.lineWidth=.7;c.strokeStyle='rgba(148,170,159,.31)';c.beginPath();
    for(let i=0;i<=20;i++){
      const x=(i/20-.5)*bed[0],y=(i/20-.5)*bed[1];
      for(const [a,b] of [[px(x,-bed[1]/2,0),px(x,bed[1]/2,0)],[px(-bed[0]/2,y,0),px(bed[0]/2,y,0)]]){c.moveTo(a[0],a[1]);c.lineTo(b[0],b[1]);}
    }
    c.stroke();
    const faces=[],base=parseInt(colours[colour].slice(1),16);
    for(let i=0;i<vertices.length;i+=9){
      const a=px(vertices[i],vertices[i+1],vertices[i+2]),b=px(vertices[i+3],vertices[i+4],vertices[i+5]),d=px(vertices[i+6],vertices[i+7],vertices[i+8]);
      if((b[0]-a[0])*(d[1]-a[1])-(b[1]-a[1])*(d[0]-a[0])>=0 && mode!=='wire')continue;
      const dx=vertices[i+3]-vertices[i],dy=vertices[i+4]-vertices[i+1],dz=vertices[i+5]-vertices[i+2],ex=vertices[i+6]-vertices[i],ey=vertices[i+7]-vertices[i+1],ez=vertices[i+8]-vertices[i+2];
      const nx=dy*ez-dz*ey,ny=dz*ex-dx*ez,nz=dx*ey-dy*ex;
      const diffuse=Math.max(0,(-nx*.5-ny*.3+nz*.8)/(Math.hypot(nx,ny,nz)||1)),light=.54+.55*diffuse;
      const tint=letterFaces?.[i/9] ? .72 : 1;
      const gloss=finish==='painted'?Math.pow(diffuse,10)*42:finish==='sanded'?diffuse*3:diffuse*8;
      const rgb=[16,8,0].map(k=>Math.min(255,Math.round(((base>>k)&255)*light*tint+gloss))).join(',');
      faces.push([a,b,d,a[2]+b[2]+d[2],'rgb('+rgb+')']);
    }
    faces.sort((a,b)=>b[3]-a[3]);c.lineWidth=mode==='wire'?.55:.55;
    for(const [a,b,d,,shade] of faces){
      c.beginPath();c.moveTo(a[0],a[1]);c.lineTo(b[0],b[1]);c.lineTo(d[0],d[1]);c.closePath();
      if(mode!=='wire'){c.fillStyle=shade;c.fill();}c.strokeStyle=mode==='wire'?colours[colour]:shade;c.stroke();
    }
  }
  function drawSection(){
    const c=section.getContext('2d'),z=Math.max(0,dims[2]*slice);
    c.clearRect(0,0,width,height);
    const scale=.78*Math.min(width/Math.max(dims[0],1e-9),height/Math.max(dims[1],1e-9));
    const step=10**Math.floor(Math.log10(Math.max(dims[0],dims[1],1e-6)))/2;
    const spacing=step*scale;c.lineWidth=1;c.strokeStyle='rgba(175,192,182,.18)';c.beginPath();
    if(spacing>2){
      for(let x=width/2%spacing;x<width;x+=spacing){c.moveTo(x,0);c.lineTo(x,height);}
      for(let y=height/2%spacing;y<height;y+=spacing){c.moveTo(0,y);c.lineTo(width,y);}
    }
    c.stroke();const lines=crossSection(vertices,z);section.dataset.segments=String(lines.length/4);
    c.beginPath();for(let i=0;i<lines.length;i+=4){c.moveTo(width/2+lines[i]*scale,height/2-lines[i+1]*scale);c.lineTo(width/2+lines[i+2]*scale,height/2-lines[i+3]*scale);}
    c.strokeStyle=colours[colour];c.lineWidth=2.4;c.stroke();
  }
  function draw(){frame=0;if(dead||!host.isConnected)return;if(mode==='section'){drawSection();return;}camera.updateMatrixWorld();if(renderer)renderer.render(scene,camera);else software();}
  function invalidate(){if(!frame&&!dead)frame=requestAnimationFrame(draw);}
  function resize(){
    width=Math.max(1,Math.round(host.clientWidth));height=Math.max(1,Math.round(host.clientHeight));
    if(renderer)renderer.setSize(width,height,false);else {canvas.width=width;canvas.height=height;}
    section.width=width;section.height=height;
    const ratio=width/height,normal=new T.Vector3(...framingDirection).normalize();
    const right=new T.Vector3(normal.z,0,-normal.x).normalize(),up=new T.Vector3().crossVectors(normal,right);
    const extent=axis=>Math.abs(axis.x)*framed[0]+Math.abs(axis.y)*framed[2]+Math.abs(axis.z)*framed[1];
    const half=Math.max(extent(up),extent(right)/ratio,.00001)*.64;
    Object.assign(camera,{left:-half*ratio,right:half*ratio,top:half,bottom:-half});camera.updateProjectionMatrix();invalidate();
  }
  function view(which='home'){
    const flat=dims[2]<Math.max(dims[0],dims[1])*.25;
    const target=new T.Vector3(0,dims[2]*.48,0),direction=which==='top'?[0,1,.0001]:which==='front'?[0,.05,1]:flat?[.19,1.65,.88]:[.76,.72,1.12];
    framingDirection=direction;framed=[...dims];
    span=Math.max(...dims,.00001)*1.32;
    camera.near=.0001*span;camera.far=span*1000;
    camera.zoom=1;camera.position.copy(target).addScaledVector(new T.Vector3(...direction).normalize(),span*2.5);
    controls.target.copy(target);camera.lookAt(target);controls.update();resize();
  }
  function model(points,size,plate,fit=false,source=null,shape=null){
    vertices=points;dims=size;bed=plate;geometry.dispose();geometry=new T.BufferGeometry();
    const display=new Float32Array(points.length);
    for(let i=0;i<points.length;i+=3){display[i]=points[i];display[i+1]=points[i+2];display[i+2]=-points[i+1];}
    geometry.setAttribute('position',new T.BufferAttribute(display,3));geometry.computeVertexNormals();object.geometry=geometry;
    if(outlines){scene.remove(outlines);outlines.geometry.dispose();outlines=null;}
    const lettered=source&&shape?.kind!=='organiser'&&(shape?.text||shape?.logo);
    letterFaces=null;mat.vertexColors=!!lettered;mat.needsUpdate=true;
    if(lettered){
      const ends=[],shading=new Float32Array(points.length);
      if(shape.text)ends.push(shape.wall+(shape.lettering==='engraved'?-shape.relief:shape.relief));
      if(shape.logo)ends.push(shape.wall+(shape.logo.style==='engraved'?-shape.logo.depth:shape.logo.depth));
      letterFaces=new Uint8Array(source.length/9);
      for(let i=0;i<source.length;i+=9){
        const letter=[source[i+2],source[i+5],source[i+8]].some(z=>ends.some(end=>Math.abs(z-end)<.00001));
        letterFaces[i/9]=Number(letter);shading.fill(letter ? .57 : 1,i,i+9);
      }
      geometry.setAttribute('color',new T.BufferAttribute(shading,3));
      outlines=new T.LineSegments(new T.EdgesGeometry(geometry,40),outlineMaterial);
      outlines.visible=mode==='solid';scene.add(outlines);
    }
    grid.scale.set(bed[0],1,bed[1]);grid.position.y=-Math.max(...dims)*.001;
    if(fit||Math.max(...dims)>span*2.2||Math.max(...dims)<span*.26)view();
    else {const dy=dims[2]*.48-controls.target.y;controls.target.y+=dy;camera.position.y+=dy;controls.update();invalidate();}
  }
  function style(options){
    ({mode=mode,slice=slice,colour=colour,finish=finish}=options);
    mat.color.set(colours[colour]||colours.terracotta);mat.roughness=finish==='painted'?.29:finish==='sanded'?.76:.58;mat.wireframe=mode==='wire';if(outlines)outlines.visible=mode==='solid';
    canvas.hidden=mode==='section';section.hidden=mode!=='section';controls.enabled=mode!=='section';host.dataset.view=mode;invalidate();
  }
  function nudge(step){
    const offset=camera.position.clone().sub(controls.target).applyAxisAngle(new T.Vector3(0,1,0),step);
    camera.position.copy(controls.target).add(offset);controls.update();invalidate();
  }
  function zoom(factor){camera.zoom=Math.max(.4,Math.min(5,camera.zoom*factor));camera.updateProjectionMatrix();invalidate();}
  function keys(e){if(mode==='section')return;const actions={ArrowLeft:()=>nudge(-.22),ArrowRight:()=>nudge(.22),Home:()=>view(),'+':()=>zoom(1.15),'-':()=>zoom(1/1.15)};if(Object.hasOwn(actions,e.key)){e.preventDefault();actions[e.key]();}}
  controls.addEventListener('change',invalidate);host.addEventListener('keydown',keys);
  const observer=new ResizeObserver(resize);observer.observe(host);view();
  return {model,style,view,nudge,zoom,dispose(){dead=true;cancelAnimationFrame(frame);observer.disconnect();host.removeEventListener('keydown',keys);controls.dispose();geometry.dispose();mat.dispose();grid.geometry.dispose();grid.material.dispose();outlines?.geometry.dispose();outlineMaterial.dispose();renderer?.dispose();renderer?.forceContextLoss();host.replaceChildren();}};
}
