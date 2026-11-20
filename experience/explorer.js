let lastWorld='';
export function rememberWorld(id) {lastWorld=id;}

export function bindExplorer(root,{paused,signal}) {
  const links=[...root.querySelectorAll('[data-world]')];
  const index=root.querySelector('.world-index'), card=root.querySelector('[data-gallery-card]');
  const host=card.querySelector('[data-explorer-model]'), surface=host.querySelector('[data-surface]');
  const poster=surface.querySelector('img'), status=root.querySelector('[data-gallery-status]');
  const heading=card.querySelector('[data-gallery-title]'), link=card.querySelector('[data-gallery-open]');
  const category=card.querySelector('[data-gallery-category]'), description=card.querySelector('[data-gallery-description]');
  const copy=card.querySelector('.gallery-copy');
  const count=root.querySelector('[data-gallery-position]'), rtl=document.documentElement.dir==='rtl';
  const number=new Intl.NumberFormat(rtl?'ar-QA-u-nu-arab':'en',{minimumIntegerDigits:2});
  let active=-1, scene=null, hoverTimer=0, gesture=null, textMotion=null;
  let lastHoverX=null,lastHoverY=null;

  function select(next,direction=1,announce=false) {
    const i=(next+links.length)%links.length;
    if(i===active)return;
    const current=links[i], id=current.dataset.world, name=current.querySelector('span').textContent;
    const changing=active>=0;
    links[active]?.classList.remove('is-selected');
    active=i;lastWorld=id;current.classList.add('is-selected');
    card.style.setProperty('--world-paper',current.style.getPropertyValue('--world-paper'));
    card.style.setProperty('--world-shade',current.style.getPropertyValue('--world-shade'));
    if(scene)scene.selectWorld(id,Math.sign(direction)*(rtl?-1:1));
    else host.dataset.scene=id;
    poster.src='objects/'+id+'.webp';
    heading.textContent=name;category.textContent=current.dataset.category;
    description.textContent=current.dataset.description;link.href=current.hash;
    link.setAttribute('aria-label',(rtl?'استكشف خدمة ':'Explore ')+name);
    count.textContent=number.format(i+1);
    if(announce)status.textContent=name+' · '+number.format(i+1)+' / '+number.format(links.length);
    textMotion?.cancel();
    if(changing && !paused && copy.animate) {
      textMotion=copy.animate([
        {opacity:.28,transform:'translateY(10px)'},{opacity:1,transform:'translateY(0)'}
      ],{duration:260,easing:'cubic-bezier(.22,.65,.3,1)'});
    }
  }
  function step(amount){clearTimeout(hoverTimer);select(active+amount,amount,true);}
  select(Math.max(0,links.findIndex(item=>item.dataset.world===lastWorld)));
  root.querySelector('[data-gallery-controls]').hidden=false;
  root.querySelector('[data-gallery-gesture]').hidden=false;
  for(const button of root.querySelectorAll('[data-step]')){
    button.addEventListener('click',()=>step(Number(button.dataset.step)),{signal});
  }
  index.addEventListener('focusin',e=>{
    const i=links.indexOf(e.target.closest('[data-world]'));
    clearTimeout(hoverTimer);if(i>=0)select(i,Math.sign(i-active));
  },{signal});
  index.addEventListener('pointermove',e=>{
    if(e.pointerType==='touch' || (e.clientX===lastHoverX && e.clientY===lastHoverY))return;
    lastHoverX=e.clientX;lastHoverY=e.clientY;
    const i=links.indexOf(e.target.closest('[data-world]'));
    clearTimeout(hoverTimer);
    if(i>=0 && i!==active)hoverTimer=setTimeout(()=>select(i,Math.sign(i-active)),65);
  },{signal,passive:true});
  index.addEventListener('pointerleave',()=>clearTimeout(hoverTimer),{signal});

  surface.tabIndex=0;
  surface.setAttribute('aria-label',rtl?'معرض الخدمات. استخدم السهمين للتنقّل.':'Service gallery. Use the left and right arrows to browse.');
  surface.addEventListener('keydown',e=>{
    if(e.key==='Home' || e.key==='End'){
      e.preventDefault();select(e.key==='Home'?0:links.length-1,e.key==='Home'?-1:1,true);
    } else if(e.key==='ArrowRight' || e.key==='ArrowLeft'){
      e.preventDefault();step((e.key==='ArrowRight'?1:-1)*(rtl?-1:1));
    }
  },{signal});
  surface.addEventListener('pointerdown',e=>{
    if(e.button!==0 || !e.isPrimary)return;
    gesture={id:e.pointerId,x:e.clientX,y:e.clientY,horizontal:false};
    surface.setPointerCapture(e.pointerId);
  },{signal});
  surface.addEventListener('pointermove',e=>{
    if(!gesture || gesture.id!==e.pointerId)return;
    const dx=e.clientX-gesture.x, dy=e.clientY-gesture.y;
    if(!gesture.horizontal){
      if(Math.max(Math.abs(dx),Math.abs(dy))<7)return;
      if(Math.abs(dy)>Math.abs(dx)){finish(e,false);return;}
      gesture.horizontal=true;surface.classList.add('is-grabbed');
    }
    scene?.setTravel(dx/surface.clientWidth);
  },{signal,passive:true});
  function finish(event,commit) {
    if(!gesture || gesture.id!==event.pointerId)return;
    const dx=event.clientX-gesture.x;
    const threshold=Math.min(78,Math.max(34,surface.clientWidth*.14));
    if(commit && gesture.horizontal && Math.abs(dx)>threshold)step((dx<0?1:-1)*(rtl?-1:1));
    gesture=null;scene?.setTravel(0);surface.classList.remove('is-grabbed');
    if(surface.hasPointerCapture(event.pointerId))surface.releasePointerCapture(event.pointerId);
  }
  surface.addEventListener('pointerup',e=>finish(e,true),{signal});
  surface.addEventListener('pointercancel',e=>finish(e,false),{signal});
  surface.addEventListener('lostpointercapture',e=>finish(e,false),{signal});

  const observer=new IntersectionObserver(async entries=>{
    if(!entries.some(e=>e.isIntersecting))return;
    observer.disconnect();
    try{
      const {mountScene}=await import('./scenes.js');
      if(!signal.aborted)scene=mountScene(host,{paused,signal});
    }catch{
      // The same selectors keep the raster models browsable on devices without canvas.
      host.classList.add('scene-unavailable');
    }
  },{rootMargin:'200px'});
  observer.observe(host);
  signal.addEventListener('abort',()=>{
    observer.disconnect();clearTimeout(hoverTimer);textMotion?.cancel();scene?.dispose();
  },{once:true});
  return {
    setPaused(value){paused=value;if(paused)textMotion?.cancel();scene?.setPaused(value);},
    snapshot(id){return host.dataset.scene===id?scene?.snapshot():null;}
  };
}
