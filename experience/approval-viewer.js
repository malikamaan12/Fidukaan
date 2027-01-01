import * as T from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {OrbitControls} from 'three/addons/controls/OrbitControls.js';
import {RoomEnvironment} from 'three/addons/environments/RoomEnvironment.js';
import {lightingRange} from '../lib/approval-lighting.ts';
async function parse(bytes){
 const manager=new T.LoadingManager();
 manager.setURLModifier(url=>{if(!/^(blob:|data:image\/)/.test(url))throw Error('Embedded assets only');return url});
 const {scene:object}=await new GLTFLoader(manager).parseAsync(bytes,'');
 const box=new T.Box3().setFromObject(object);
 if(box.isEmpty())throw Error('Empty model');
 return {object,box};
}
function release(object){
 object.traverse(o=>{o.geometry?.dispose();for(const m of [o.material].flat().filter(Boolean)){for(const tex of Object.values(m))if(tex?.isTexture)tex.dispose();m.dispose()}});
}
export async function validate(bytes){const {object}=await parse(bytes);release(object)}
export async function mount(host,bytes,ar,lighting=lightingRange.standard){
 const {object,box}=await parse(bytes);
 const camera=new T.PerspectiveCamera(32,1,.01,100);
 const extent=box.getSize(new T.Vector3());
 const size=extent.length();
 extent.divideScalar(size);
 const root=new T.Group();
 object.position.sub(box.getCenter(new T.Vector3()));root.add(object);root.scale.setScalar(2/size);
 const scene=new T.Scene();
 const renderer=new T.WebGLRenderer({alpha:true,antialias:true});
 // Roll off bright reflections before display so light finishes retain their detail.
 renderer.toneMapping=T.NeutralToneMapping;
 function applyExposure(value){
  lighting=T.MathUtils.clamp(value,lightingRange.min,lightingRange.max);
  renderer.toneMappingExposure=.74*lighting/lightingRange.standard;
 }
 applyExposure(lighting);
 const canvas=renderer.domElement;
 canvas.tabIndex=0;canvas.setAttribute('aria-label',ar?'نموذج ثلاثي الأبعاد، استخدم الأسهم للتدوير':'3D proof. Arrow keys rotate, plus and minus zoom, Home resets.');
 host.replaceChildren(canvas);
 const generator=new T.PMREMGenerator(renderer),room=new RoomEnvironment(),env=generator.fromScene(room,.06);
 scene.environment=env.texture;scene.environmentIntensity=.52;room.dispose();generator.dispose();
 const key=new T.DirectionalLight(0xffffff,1.4);key.position.set(3,5,4);
 scene.add(root,key,new T.HemisphereLight(0xffffff,0xdcd5cd,.76));
 const controls=new OrbitControls(camera,canvas);
 controls.enablePan=false;controls.minDistance=1.3;controls.maxDistance=12;
 const draw=()=>renderer.render(scene,camera);
 // Preserve the chosen angle and the user's zoom when the phone rotates or
 // the stage expands. A tall model can use more vertical room in portrait.
 const fit=()=>3.84*Math.max(1,Math.hypot(extent.x,extent.z)/camera.aspect);
 function zoom(factor){
  camera.position.multiplyScalar(1/factor);controls.update();draw();
 }
 function snapshot(){
  draw();
  return new Promise((resolve,reject)=>canvas.toBlob(blob=>blob?resolve(blob):reject(Error('Image unavailable')),'image/png'));
 }
 controls.addEventListener('change',draw);
 function view(name){
 const pos={front:[0,0,1],back:[0,0,-1],left:[-1,0,0],right:[1,0,0],top:[0,1,.0001],bottom:[0,-1,.0001],reset:[.23,.24,1]}[name];
 camera.position.set(...pos).normalize().multiplyScalar(fit());controls.update();draw();
 }
 canvas.onkeydown=e=>{
 const s=new T.Spherical().setFromVector3(camera.position);
 switch(e.key){case 'ArrowLeft':s.theta-=.18;break;case 'ArrowRight':s.theta+=.18;break;case 'ArrowUp':s.phi-=.16;break;case 'ArrowDown':s.phi+=.16;break;case '+':case '=':s.radius/=1.15;break;case '-':s.radius*=1.15;break;case 'Home':view('reset');break;default:return}
 e.preventDefault();if(e.key!=='Home'){camera.position.setFromSpherical(s.makeSafe());controls.update()}
 };
 function resize(){
 const w=host.clientWidth,h=host.clientHeight;if(!w||!h)return;
 renderer.setPixelRatio(Math.min(2,window.devicePixelRatio));renderer.setSize(w,h,false);
 const previous=fit();
 camera.aspect=w/h;camera.updateProjectionMatrix();
 camera.position.multiplyScalar(fit()/previous);controls.update();draw();
 }
 const observer=new ResizeObserver(resize);observer.observe(host);resize();view('reset');
 return {view,zoom,snapshot,lightingRange,get lighting(){return lighting},
  setLighting(value){applyExposure(value);draw()},
  dispose(){observer.disconnect();controls.dispose();release(object);env.dispose();renderer.dispose();canvas.remove()}};
}
