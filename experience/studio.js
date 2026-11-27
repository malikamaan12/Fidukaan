import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import LocomotiveScroll from 'locomotive-scroll';
import { makeRibbon } from './ribbon.js';
import { bindExplorer, rememberWorld } from './explorer.js';
import { bindHomeFeature } from './home-feature.js';

gsap.registerPlugin(ScrollTrigger);
ScrollTrigger.config({ignoreMobileResize:true});

const app=document.getElementById('app');
const reduce=matchMedia('(prefers-reduced-motion: reduce)');
const fine=matchMedia('(pointer: fine)');
let userPaused=false;
try { userPaused=localStorage.getItem('dukaan-pause-motion')==='yes'; } catch {}
let releasePage=()=>{}, driver=null, mounted=null, routeKey='';
let arrivingPose=null;
const paused=()=>reduce.matches||userPaused;

function setScrollDriver(enabled) {
  if(enabled && !driver) {
    driver=new LocomotiveScroll({
      lenisOptions:{
        lerp:.13,smoothWheel:true,syncTouch:false,anchors:false,
        prevent:el=>!!el.closest?.('textarea,select,.model-canvas,.table-wrap,.quote-print-preview,[data-lenis-prevent]')
      },
      initCustomTicker:next=>gsap.ticker.add(next),
      destroyCustomTicker:next=>gsap.ticker.remove(next),
      scrollCallback:()=>ScrollTrigger.update()
    });
  } else if(!enabled && driver) {
    driver.destroy();driver=null;
  }
}

function bindMenu(root,signal) {
  const menu=root.querySelector('.studio-menu');
  if(!menu)return;
  root.addEventListener('click',e=>{
    const jump=e.target.closest('[data-work-jump]');
    if(driver && jump){
      const target=document.getElementById(jump.dataset.workJump);
      if(target){e.preventDefault();target.tabIndex=-1;target.focus({preventScroll:true});driver.scrollTo(target,{duration:.6,force:true});}
      return;
    }
    const link=e.target.closest('a[href^="#/"]');
    if(!link||e.metaKey||e.ctrlKey||e.shiftKey||e.altKey||e.button!==0)return;
    menu.open=false;
    if(root.hasAttribute('data-gifts-service') && link.hash.startsWith('#/service/gifts/')){
      const target=root.querySelector('#gifts-'+link.hash.split('/')[3]);
      if(!target)return;
      e.preventDefault();
      const top=Math.round(window.scrollY+target.getBoundingClientRect().top);
      if(location.hash!==link.hash)history.pushState(null,'',link.hash);
      target.focus({preventScroll:true});
      if(driver)driver.scrollTo(top,{duration:.7,force:true});
      else target.scrollIntoView({behavior:paused()?'instant':'smooth'});
      return;
    }
    if(!root.matches('.studio-home'))return;
    const route=link.hash.slice(2);
    if(!['','services','approach'].includes(route))return;
    const target=route ? document.getElementById(route) : root;
    e.preventDefault();
    if(location.hash!==link.hash)history.pushState(null,'',link.hash);
    if(driver)driver.scrollTo(target,{duration:.85,force:true});
    else target.scrollIntoView({behavior:paused()?'instant':'smooth'});
  },{signal});
}

function bindWorldTransition(page,signal,explorer,captureService) {
  const home=!!explorer;
  const serviceSurface=root=>root.querySelector('[data-atelier-art][data-mode=photo] .atelier-still')||root.querySelector('.studio-specimen [data-surface]');
  page.addEventListener('click',event=>{
    const link=event.target.closest(home?'[data-gallery-open],[data-world]':'.specimen-back');
    if(!link || event.defaultPrevented || event.button!==0 || event.metaKey || event.ctrlKey || event.altKey || event.shiftKey)return;
    const id=home?link.hash.split('/')[2]:page.querySelector('[data-scene]').dataset.scene;
    rememberWorld(id);
    if(paused() || !page.animate || document.documentElement.classList.contains('world-travelling'))return;
    if(home && page.querySelector('[data-explorer-model]').dataset.scene!==id)return;
    const source=home?page.querySelector('.gallery-object [data-surface]'):serviceSurface(page), start=source.getBoundingClientRect();
    if(!start.width || !start.height || start.bottom<0 || start.top>innerHeight)return;
    const destination=link.hash, control=new AbortController();
    const ghost=document.createElement('img'), animations=[];
    const pose=home?explorer.snapshot(id):source.matches('.atelier-still')?null:captureService();
    ghost.src=pose?.image||source.querySelector('img').src;
    ghost.alt='';ghost.className='world-flight';ghost.setAttribute('aria-hidden','true');
    if(pose)ghost.style.objectFit='fill';
    let nextFrame=0,expiry=0;
    function cleanup(){
      control.abort();clearTimeout(expiry);cancelAnimationFrame(nextFrame);
      for(const animation of animations)animation.cancel();
      ghost.remove();
      document.documentElement.classList.remove('world-travelling');arrivingPose=null;
    }
    function place(rect){
      Object.assign(ghost.style,{left:rect.left+'px',top:rect.top+'px',width:rect.width+'px',height:rect.height+'px'});
    }
    function arrive(){
      if(location.hash!==destination){cleanup();return;}
      const next=app.firstElementChild;
      const target=home?serviceSurface(next):next.querySelector('.gallery-object [data-surface]');
      if(!target){cleanup();return;}
      const end=target.getBoundingClientRect();
      if(end.width<1 || end.height<1 || end.bottom<0 || end.top>innerHeight){cleanup();return;}
      place(end);
      const dx=start.left-end.left,dy=start.top-end.top;
      const origin=`translate(${dx}px,${dy}px) scale(${start.width/end.width},${start.height/end.height})`;
      const timing={duration:490,easing:'cubic-bezier(.22,.7,.22,1)',fill:'both'};
      const flight=ghost.animate([{transform:origin,opacity:1},{opacity:1,offset:.62},{transform:'none',opacity:0}],timing);
      animations.push(flight,target.animate([{opacity:0},{opacity:0,offset:.42},{opacity:1}],timing));
      flight.onfinish=cleanup;
    }
    event.preventDefault();
    arrivingPose=home?pose:null;place(start);document.body.append(ghost);
    document.documentElement.classList.add('world-travelling');
    window.addEventListener('hashchange',()=>{
      if(location.hash!==destination){cleanup();return;}
      nextFrame=requestAnimationFrame(()=>{nextFrame=requestAnimationFrame(arrive);});
    },{signal:control.signal});
    for(const type of ['pointerdown','keydown','wheel'])
      window.addEventListener(type,cleanup,{signal:control.signal,capture:true,once:true,passive:true});
    expiry=setTimeout(cleanup,1400);
    location.hash=destination;
  },{signal});
}

function mount(force=false) {
  const page=app.firstElementChild;
  if(page===mounted&&!force)return;
  const nextKey=location.hash.split('/').slice(0,3).join('/');
  const transitioning=!!mounted && routeKey!==nextKey && !paused() && !document.documentElement.classList.contains('world-travelling');
  releasePage(); mounted=page; routeKey=nextKey;
  const home=page?.matches('.studio-home');
  const section=page?.querySelector('[data-home-stage], [data-service-stage]');
  const initiallyStill=paused();
  let still=initiallyStill;
  document.documentElement.classList.toggle('motion-paused',still);
  document.documentElement.classList.toggle('compact-motion',initiallyStill);
  setScrollDriver(!!section&&!still&&fine.matches);
  if(!section){releasePage=()=>{};return;}
  const host=section.querySelector('[data-scene]');
  const controller=new AbortController(), {signal}=controller;
  const ar=document.documentElement.dir==='rtl';
  const text=(en,arabic)=>ar?arabic:en;
  let scene=null,started=false,playhead=0,manualLayers=null;
  const signature=home?section.querySelector('.opening-signature'):null;
  function syncSignature(){
    if(!signature)return;
    section.classList.toggle('material-still',still);
    const shown=still || playhead>.84;
    signature.inert=!shown;
    signature.setAttribute('aria-hidden',String(!shown));
  }
  syncSignature();
  const initialPose=!home && arrivingPose?.id===host.dataset.scene?arrivingPose:null;
  if(initialPose?.image)host.querySelector('.studio-poster').src=initialPose.image;
  if(!home)rememberWorld(host.dataset.scene);
  const slider=page.querySelector('[data-model-layers]'), output=page.querySelector('[data-layer-value]'), sync=page.querySelector('[data-layer-sync]');
  const percent=new Intl.NumberFormat(ar?'ar-QA-u-nu-arab':'en',{style:'percent',maximumFractionDigits:0});
  function updateLayers(){
    if(!slider)return;
    const value=manualLayers??playhead, step=Math.round(value*100);
    slider.value=step;
    const label=step===0?text('Assembled','مُجمَّع'):step===100?text('Exploded','متباعد بالكامل'):percent.format(step/100);
    output.textContent=label;slider.setAttribute('aria-valuetext',label);
    sync.hidden=manualLayers===null;
    sync.textContent=still?text('Reset','إعادة ضبط'):text('Follow scroll','مزامنة مع التمرير');
    scene?.setProgress(value);
  }
  slider?.addEventListener('input',()=>{manualLayers=Number(slider.value)/100;updateLayers();},{signal});
  sync?.addEventListener('click',()=>{manualLayers=null;updateLayers();slider.focus({preventScroll:true});},{signal});
  updateLayers();
  const button=host.querySelector('[data-motion-toggle]');
  const motionButtons=[button,page.querySelector('[data-gallery-pause]'),page.querySelector('[data-hero-motion]')].filter(Boolean);
  function labelMotionControl(){
    for(const control of motionButtons){
      control.hidden=reduce.matches;
      control.setAttribute('aria-pressed',String(userPaused));
      control.innerHTML=still ? `<span aria-hidden="true">▷</span> ${text('Play','تشغيل')}` : `<span aria-hidden="true">Ⅱ</span> ${text('Pause','إيقاف')}`;
      control.setAttribute('aria-label',still?text('Play motion','تشغيل الحركة'):text('Pause motion','إيقاف الحركة'));
    }
  }
  labelMotionControl();
  bindMenu(page,signal);
  const opening=page.querySelector('[data-maker-opening]');
  const feature=opening?bindHomeFeature(opening,{paused:still,signal}):null;
  const explorer=home?bindExplorer(page.querySelector('[data-world-gallery]'),{paused:still,signal}):null;
  bindWorldTransition(page,signal,explorer,()=>scene?.snapshot());
  const ribbon=home?makeRibbon(page.querySelector('#approach'),still,signal):null;
  const lazy=new IntersectionObserver(async entries=>{
    if(started||!entries.some(e=>e.isIntersecting))return;
    started=true;lazy.disconnect();
    try{
      const {mountScene}=await import('./scenes.js');
      if(!signal.aborted){
        scene=mountScene(host,{paused:still,initialProgress:manualLayers??playhead,initialPose,signal});
        if(slider)slider.disabled=false;
      }
    }catch{
      if(!signal.aborted){host.classList.add('scene-unavailable');button.hidden=true;}
    }
  },{rootMargin:'220px'});
  lazy.observe(host);
  let curtain=null;
  const context=gsap.context(()=>{
    if(still)return;
    if(home) {
      const pin=section.querySelector('.opening-pin');
      // CSS holds the viewport in place. One reversible scroll timeline owns both DOM and geometry.
      const score={p:0};
      const hint=section.querySelector('[data-scene-hint]');
      const initialHint=hint.dataset.initialHint || (hint.dataset.initialHint=hint.textContent);
      hint.textContent=initialHint;
      let assembled=false;
      gsap.timeline({
        scrollTrigger:{trigger:section,start:'top top',end:'bottom bottom',scrub:.25,invalidateOnRefresh:true},
        defaults:{ease:'none'}
      })
        .to(score,{p:1,duration:1,onUpdate:()=>{
          playhead=score.p;scene?.setProgress(playhead);pin.classList.toggle('is-immersed',playhead>.28);
          if(signature.inert===(still || playhead>.84))syncSignature();
          if(assembled!==(playhead>.9)){
            assembled=playhead>.9;
            hint.textContent=assembled?text('Scroll back to scatter.','مرّر للأعلى لتفريق القطع.'):initialHint;
          }
        }},0)
        .fromTo(section,{'--frame':1},{'--frame':0,duration:.33},0)
        .fromTo('.opening-title',{y:0,opacity:1},{y:-58,opacity:0,duration:.21},0)
        .fromTo('.opening-foot',{opacity:1},{opacity:0,duration:.12},0)
        .fromTo(signature,{y:45,opacity:0},{y:0,opacity:1,duration:.22},.68);
      const approach=page.querySelector('#approach');
      ScrollTrigger.create({trigger:approach,start:'top bottom',end:'bottom top',onUpdate:t=>ribbon?.setProgress(t.progress)});
      gsap.fromTo(approach.querySelectorAll('[data-line]'),{xPercent:i=>(i?-8:9)*(ar?-1:1)},{
        xPercent:i=>(i?5:-5)*(ar?-1:1),ease:'none',
        scrollTrigger:{trigger:approach,start:'top bottom',end:'bottom top',scrub:.28}
      });
      for(const card of page.querySelectorAll('.studio-project-card')) {
        gsap.fromTo(card.querySelector('img'),{scale:1.16,yPercent:-4},{
          yPercent:4,scale:1.08,ease:'none',scrollTrigger:{trigger:card,start:'top bottom',end:'bottom top',scrub:.3}
        });
      }
    } else {
      const dial={p:0};
      gsap.to(dial,{p:1,ease:'none',onUpdate:()=>{playhead=dial.p;if(manualLayers===null)updateLayers();},
        scrollTrigger:{trigger:section,start:'top top',end:()=>section.classList.contains('atelier-hero')?'bottom top':innerWidth<=650?'bottom 37%':'bottom bottom',scrub:.22,invalidateOnRefresh:true}});
      const photo=section.querySelector('.atelier-hero-photo');
      if(photo) {
        gsap.fromTo(photo,{'--art-scale':1.025},{'--art-scale':1.10,ease:'none',
          scrollTrigger:{trigger:section,start:'top top',end:'bottom top',scrub:.28}});
        if(fine.matches) {
          const art=photo.closest('[data-atelier-art]');
          const x=gsap.quickTo(photo,'--art-x',{duration:.5,ease:'power2.out'}),y=gsap.quickTo(photo,'--art-y',{duration:.5,ease:'power2.out'});
          art.addEventListener('pointermove',e=>{
            if(still || art.dataset.mode!=='photo')return;
            const r=art.getBoundingClientRect();
            x(((e.clientX-r.left)/r.width-.5)*12);y(((e.clientY-r.top)/r.height-.5)*10);
          },{signal,passive:true});
          art.addEventListener('pointerleave',()=>{x(0);y(0);},{signal});
        }
      }
    }
    for(const item of page.querySelectorAll('[data-rise],.detail-header h2,.world-portfolio-row h2')) {
      gsap.from(item,{y:30,duration:.55,ease:'power2.out',scrollTrigger:{trigger:item,start:'top 92%',once:true}});
    }
    if(transitioning && !home) {
      const text=section.querySelector('.specimen-copy,.atelier-hero-copy');
      if(text)gsap.from(text,{y:12,duration:.38,ease:'power2.out',clearProps:'transform'});
    } else if(transitioning) {
      curtain=document.createElement('div');curtain.className='studio-curtain';curtain.setAttribute('aria-hidden','true');
      curtain.addEventListener('animationend',()=>curtain.remove(),{once:true,signal});
      document.body.append(curtain);
    }
  },page);
  const triggers=ScrollTrigger.getAll().filter(trigger=>page.contains(trigger.trigger));
  function toggleMotion(event){
    userPaused=!userPaused;
    try { localStorage.setItem('dukaan-pause-motion',userPaused?'yes':'no'); } catch {}
    if(initiallyStill){
      const anchor=event.currentTarget.closest('.maker-feature,.gallery-card')||section, before=anchor.getBoundingClientRect().top;
      mount(true);
      const top=Math.round(window.scrollY+anchor.getBoundingClientRect().top-before);
      window.scrollTo({top,behavior:'instant'});driver?.scrollTo(top,{immediate:true,force:true});
      return;
    }
    still=paused();
    document.documentElement.classList.toggle('motion-paused',still);
    labelMotionControl();scene?.setPaused(still);ribbon?.setPaused(still);explorer?.setPaused(still);feature?.setPaused(still);
    if(sync)sync.textContent=still?text('Reset','إعادة ضبط'):text('Follow scroll','مزامنة مع التمرير');
    setScrollDriver(!still&&fine.matches);
    for(const trigger of triggers){
      if(still)trigger.disable(false);
      else trigger.enable(false,false);
    }
    syncSignature();
    if(!still){ScrollTrigger.refresh();ScrollTrigger.update();}
  }
  for(const control of motionButtons)control.addEventListener('click',toggleMotion,{signal});
  const entryHash=location.hash;
  let alignRoute=!force,alignmentFrame=0;
  for(const type of ['wheel','pointerdown','keydown','touchstart'])
    window.addEventListener(type,()=>{alignRoute=false;},{signal,once:true,passive:true});
  function positionEntry(){
    if(signal.aborted || !alignRoute || location.hash!==entryHash)return;
    let anchor=null;
    if(home && (entryHash==='#/services' || entryHash==='#/approach'))anchor=page.querySelector('#'+entryHash.slice(2));
    else if(entryHash==='#/service/3d-printing/model')anchor=page.querySelector('.print-studio');
    else if(/^#\/service\/gifts\/(collection|necklace|brief|faq)$/.test(entryHash))anchor=page.querySelector('#gifts-'+entryHash.split('/')[3]);
    // Measure against native scroll. The smooth driver's last frame may still belong to the previous locale.
    const top=anchor?Math.round(anchor.getBoundingClientRect().top+window.scrollY):0;
    window.scrollTo({top,behavior:'instant'});
    if(driver){driver.resize();driver.scrollTo(top,{immediate:true,force:true});}
    ScrollTrigger.update();
  }
  function queueEntry(){
    if(!alignRoute || signal.aborted)return;
    cancelAnimationFrame(alignmentFrame);alignmentFrame=requestAnimationFrame(positionEntry);
  }
  ScrollTrigger.addEventListener('refresh',queueEntry);
  window.addEventListener('pageshow',queueEntry,{signal});
  const refresh=requestAnimationFrame(()=>{ScrollTrigger.refresh();queueEntry();});
  document.fonts?.ready.then(()=>{if(!signal.aborted){ScrollTrigger.refresh();queueEntry();}});
  releasePage=()=>{
    controller.abort();lazy.disconnect();cancelAnimationFrame(refresh);cancelAnimationFrame(alignmentFrame);
    ScrollTrigger.removeEventListener('refresh',queueEntry);context.revert();curtain?.remove();
    scene?.dispose();section.querySelector('.opening-pin')?.classList.remove('is-immersed');
    const entry=section.querySelector('.opening-signature');
    if(entry){entry.inert=true;entry.setAttribute('aria-hidden','true');section.classList.remove('material-still');}
  };
}

new MutationObserver(()=>mount()).observe(app,{childList:true});
reduce.addEventListener('change',()=>mount(true));fine.addEventListener('change',()=>mount(true));
mount();
