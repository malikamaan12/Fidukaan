/* Optional WebGL scene; the CSS artwork remains as a fallback. */
(()=>{
 const root=document.getElementById('app'),reduce=matchMedia('(prefers-reduced-motion: reduce)');let cleanup=()=>{},generation=0;
 async function setup(){cleanup();cleanup=()=>{};const id=++generation,hero=document.querySelector('.editorial-hero');if(!hero||reduce.matches)return;
  try{const T=await import('https://esm.sh/three@0.170.0');if(id!==generation||!hero.isConnected)return;
   const renderer=new T.WebGLRenderer({alpha:true,antialias:true,powerPreference:'low-power'});renderer.setPixelRatio(Math.min(devicePixelRatio,1.5));renderer.setClearColor(0,0);renderer.domElement.className='hero-webgl';renderer.domElement.setAttribute('aria-hidden','true');hero.prepend(renderer.domElement);
   const scene=new T.Scene(),camera=new T.PerspectiveCamera(35,1,.1,100);camera.position.z=11;
   scene.add(new T.HemisphereLight(0xffffff,0x8797c7,2));const light=new T.DirectionalLight(0xffffff,3);light.position.set(3,5,7);scene.add(light);
   const gold=new T.MeshStandardMaterial({color:0xe6f20a,metalness:.25,roughness:.24}),blue=new T.MeshStandardMaterial({color:0x0569ec,metalness:.3,roughness:.22}),pink=new T.MeshStandardMaterial({color:0xf1a4c4,metalness:.18,roughness:.28});
   const knot=new T.Mesh(new T.TorusKnotGeometry(.8,.25,110,16,2,3),gold);knot.position.set(-3.25,1.5,0);scene.add(knot);
   const ring=new T.Mesh(new T.TorusGeometry(.8,.23,16,70),blue);ring.position.set(3.2,.7,-.2);ring.rotation.x=.9;scene.add(ring);
   const ball=new T.Mesh(new T.IcosahedronGeometry(.58,2),pink);ball.position.set(2.5,-1.8,.1);scene.add(ball);
   const smaller=new T.Mesh(new T.OctahedronGeometry(.42),blue);smaller.position.set(-2.8,-1.9,0);scene.add(smaller);
   let px=0,py=0,raf=0,visible=true;
   function size(){const w=hero.clientWidth,h=innerHeight;camera.aspect=w/h;camera.position.z=w<700?15:11;camera.updateProjectionMatrix();renderer.setSize(w,h,false)}size();
   function move(e){px=(e.clientX/innerWidth-.5)*2;py=(e.clientY/innerHeight-.5)*2}function reset(){px=0;py=0}function onVisible(){visible=!document.hidden;if(visible&&!raf)draw()}
   hero.addEventListener('pointermove',move,{passive:true});hero.addEventListener('pointerleave',reset);addEventListener('resize',size,{passive:true});document.addEventListener('visibilitychange',onVisible);
   let start=performance.now();function draw(now=performance.now()){raf=0;if(!visible||!hero.isConnected)return;const t=(now-start)*.001;const scroll=Math.min(1,Math.max(0,scrollY/Math.max(1,hero.offsetHeight-innerHeight)));knot.rotation.set(t*.18+py*.3,t*.3+px*.4,scroll*.6);ring.rotation.y=t*.28+px*.5;ring.rotation.z=t*.18;ball.rotation.set(t*.25,t*.32,0);smaller.rotation.set(t*.35,t*.45,0);knot.position.y=1.5+Math.sin(t)*.2;ball.position.y=-1.8+Math.sin(t*1.2)*.2;renderer.render(scene,camera);raf=requestAnimationFrame(draw)}draw();hero.classList.add('has-webgl');
   cleanup=()=>{cancelAnimationFrame(raf);hero.removeEventListener('pointermove',move);hero.removeEventListener('pointerleave',reset);removeEventListener('resize',size);document.removeEventListener('visibilitychange',onVisible);[knot,ring,ball,smaller].forEach(x=>x.geometry.dispose());[gold,blue,pink].forEach(x=>x.dispose());renderer.dispose();renderer.domElement.remove()};
  }catch(e){/* WebGL or the module is unavailable: CSS artwork stays visible. */}
 }
 new MutationObserver(rs=>{if(rs.some(r=>r.target===root))setup()}).observe(root,{childList:true});reduce.addEventListener?.('change',setup);setup();
})();
