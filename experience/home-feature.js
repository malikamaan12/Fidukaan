const introduced=new WeakSet();
let lastProduct='';

export function bindHomeFeature(opening,{paused,signal}) {
  const feature=opening.querySelector('[data-maker-feature]');
  const photo=feature.querySelector('[data-maker-image]');
  const pins=[...photo.querySelectorAll('[data-maker-pin]')];
  const selected=feature.querySelector('[data-maker-selected]');
  const position=feature.querySelector('[data-maker-position]');
  const announcement=feature.querySelector('[data-maker-announcement]');
  const rtl=document.documentElement.dir==='rtl';
  const numbers=new Intl.NumberFormat(rtl?'ar-QA-u-nu-arab':'en');
  const pointer=matchMedia('(hover:hover) and (pointer:fine)');
  const animations=new Set();
  let index=-1, frame=0,visible=true,point=null,start=null,captionMotion=null;

  function animate(node,keyframes,options) {
    if(!node?.animate || paused)return null;
    const motion=node.animate(keyframes,options);
    animations.add(motion);
    const forget=()=>animations.delete(motion);
    motion.finished.then(forget,forget);
    return motion;
  }
  function select(i,announce=false) {
    const next=(i+pins.length)%pins.length;
    if(next===index)return;
    const changed=index!==-1;
    index=next;
    pins.forEach((pin,n)=>{
      pin.classList.toggle('is-selected',n===next);
      if(n===next)pin.setAttribute('aria-current','true');
      else pin.removeAttribute('aria-current');
    });
    const pin=pins[index],name=pin.dataset.pieceLabel;
    lastProduct=pin.dataset.pieceKey;
    selected.setAttribute('href',pin.getAttribute('href'));
    selected.querySelector('bdi').textContent=name;
    position.textContent=numbers.format(index+1);
    if(announce)announcement.textContent=name+' · '+numbers.format(index+1)+(rtl?' من ':' of ')+numbers.format(pins.length);
    if(changed){
      captionMotion?.cancel();
      captionMotion=animate(selected,[{transform:'translateY(4px)',opacity:.65},{transform:'none',opacity:1}],{duration:190,easing:'ease-out'});
    }
  }
  select(Math.max(0,pins.findIndex(pin=>pin.dataset.pieceKey===lastProduct)));
  feature.querySelector('[data-maker-steps]').hidden=pins.length<2;
  for(const [i,pin] of pins.entries()) {
    pin.addEventListener('pointerenter',e=>{if(e.pointerType!=='touch')select(i);},{signal});
    pin.addEventListener('focus',()=>select(i),{signal});
  }
  for(const button of feature.querySelectorAll('[data-maker-step]'))
    button.addEventListener('click',()=>select(index+Number(button.dataset.makerStep),true),{signal});
  feature.addEventListener('keydown',event=>{
    if(event.altKey || event.ctrlKey || event.metaKey)return;
    if(event.key!=='ArrowLeft' && event.key!=='ArrowRight')return;
    event.preventDefault();
    select(index+(event.key==='ArrowRight'?1:-1)*(rtl?-1:1),true);
    if(document.activeElement?.matches('[data-maker-pin]'))pins[index].focus({preventScroll:true});
  },{signal});

  const clamp=(value,min,max)=>Math.min(max,Math.max(min,value));
  function paint() {
    frame=0;
    if(!visible || paused || document.hidden)return;
    const bounds=opening.getBoundingClientRect();
    const scroll=clamp(-bounds.top/Math.max(1,bounds.height),0,1);
    const box=feature.getBoundingClientRect();
    const x=point?clamp((point.x-box.left)/box.width*2-1,-1,1):0;
    const y=point?clamp((point.y-box.top)/box.height*2-1,-1,1):0;
    feature.style.setProperty('--maker-yaw',(x*5.2).toFixed(2)+'deg');
    feature.style.setProperty('--maker-pitch',(-y*4.2).toFixed(2)+'deg');
    feature.style.setProperty('--maker-pan-x',(x*3.8).toFixed(2)+'px');
    feature.style.setProperty('--maker-pan-y',(y*3).toFixed(2)+'px');
    feature.style.setProperty('--maker-depth',(-scroll*20).toFixed(2)+'px');
    feature.style.setProperty('--maker-turn',((rtl?1:-1)*scroll*1.25).toFixed(2)+'deg');
    feature.style.setProperty('--maker-scale',(1+scroll*.065+(point ? .032 : 0)).toFixed(4));
  }
  function queue(){
    if(!frame && visible && !paused && !document.hidden)frame=requestAnimationFrame(paint);
  }
  const observe=new IntersectionObserver(entries=>{
    visible=entries[0].isIntersecting;
    if(!visible)point=null;
    else queue();
  });
  observe.observe(opening);
  window.addEventListener('scroll',queue,{passive:true,signal});
  window.addEventListener('resize',queue,{passive:true,signal});
  document.addEventListener('visibilitychange',queue,{signal});
  feature.addEventListener('pointermove',event=>{
    if(paused || !pointer.matches || event.pointerType==='touch')return;
    point={x:event.clientX,y:event.clientY};queue();
  },{passive:true,signal});
  feature.addEventListener('pointerleave',()=>{point=null;queue();},{signal});
  photo.addEventListener('pointerdown',event=>{
    if(!event.isPrimary || event.button!==0 || event.target.closest('a,button'))return;
    start={id:event.pointerId,x:event.clientX,y:event.clientY};
    photo.setPointerCapture(event.pointerId);
  },{signal});
  photo.addEventListener('pointerup',event=>{
    if(start?.id!==event.pointerId)return;
    const dx=event.clientX-start.x,dy=event.clientY-start.y;
    start=null;
    if(Math.abs(dx)>Math.max(34,photo.clientWidth*.08) && Math.abs(dx)>Math.abs(dy)*1.35)
      select(index+(dx<0?1:-1)*(rtl?-1:1),true);
  },{signal});
  photo.addEventListener('pointercancel',()=>{start=null;},{signal});
  photo.addEventListener('lostpointercapture',()=>{start=null;},{signal});

  if(!introduced.has(opening)) {
    introduced.add(opening);
    if(!paused && ['','#/'].includes(location.hash) && Math.abs(opening.getBoundingClientRect().top)<100) {
      for(const [i,line] of opening.querySelectorAll('[data-maker-line]').entries())
        animate(line,[{transform:'translateY(.24em)',opacity:.32},{transform:'none',opacity:1}],{duration:560,delay:i*65,easing:'cubic-bezier(.17,.72,.2,1)',fill:'backwards'});
      animate(feature,[{transform:'translateY(18px) rotate(1.5deg)',opacity:.67},{transform:'none',opacity:1}],{duration:600,easing:'cubic-bezier(.2,.68,.22,1)'});
    }
  }
  function clearMotion(){
    cancelAnimationFrame(frame);frame=0;point=null;
    for(const motion of animations)motion.cancel();
    for(const key of ['yaw','pitch','pan-x','pan-y','depth','turn','scale'])feature.style.removeProperty('--maker-'+key);
  }
  signal.addEventListener('abort',()=>{observe.disconnect();clearMotion();},{once:true});
  queue();
  return {setPaused(value){paused=value;if(paused)clearMotion();else queue();}};
}
