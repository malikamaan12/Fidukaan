import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import LocomotiveScroll from 'locomotive-scroll';

gsap.registerPlugin(ScrollTrigger);
ScrollTrigger.config({ignoreMobileResize:true});

const app=document.getElementById('app');
const reduce=matchMedia('(prefers-reduced-motion: reduce)');
const fine=matchMedia('(pointer: fine)');
let userPaused=false;
try { userPaused=localStorage.getItem('dukaan-pause-motion')==='yes'; } catch {}
let releasePage=()=>{}, driver=null, mounted=null, routeKey='';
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
  if(menu.matches('.ph-menu')){
    document.addEventListener('click',e=>{if(!menu.contains(e.target))menu.open=false;},{signal});
    document.addEventListener('keydown',e=>{
      if(e.key==='Escape'&&menu.open){menu.open=false;menu.querySelector('summary').focus();}
    },{signal});
  }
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
      if(location.hash!==link.hash)history.pushState(null,'',location.pathname+location.search+link.hash);
      target.focus({preventScroll:true});
      if(driver)driver.scrollTo(top,{duration:.7,force:true});
      else target.scrollIntoView({behavior:paused()?'instant':'smooth'});
      return;
    }
    if(!root.matches('.studio-home'))return;
    const route=link.hash.slice(2);
    if(!['','services','approach'].includes(route))return;
    const target=route ? document.getElementById(route) : root;
    if(!target)return;
    e.preventDefault();
    if(location.hash!==link.hash)history.pushState(null,'',location.pathname+location.search+link.hash);
    if(driver)driver.scrollTo(target,{duration:.85,force:true});
    else target.scrollIntoView({behavior:paused()?'instant':'smooth'});
  },{signal});
}

function mount(force=false) {
  const page=app.firstElementChild;
  if(page===mounted&&!force)return;
  const nextKey=location.hash.split('/').slice(0,3).join('/');
  const transitioning=!!mounted && routeKey!==nextKey && !paused();
  releasePage(); mounted=page; routeKey=nextKey;
  const home=page?.matches('.studio-home');
  const section=home?page:page?.querySelector('[data-service-stage]');
  const initiallyStill=paused();
  let still=initiallyStill;
  document.documentElement.classList.toggle('motion-paused',still);
  document.documentElement.classList.toggle('compact-motion',initiallyStill);
  setScrollDriver(!!section&&!still&&fine.matches);
  if(!section){releasePage=()=>{};return;}
  const host=home?null:section.querySelector('[data-scene]');
  const controller=new AbortController(), {signal}=controller;
  const ar=document.documentElement.dir==='rtl';
  const text=(en,arabic)=>ar?arabic:en;
  let scene=null,started=false,playhead=0,manualLayers=null;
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
  const button=host?.querySelector('[data-motion-toggle]');
  const motionButtons=[button].filter(Boolean);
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
  const lazy=host?new IntersectionObserver(async entries=>{
    if(started||!entries.some(e=>e.isIntersecting))return;
    started=true;lazy.disconnect();
    try{
      const {mountScene}=await import('./scenes.js');
      if(!signal.aborted){
        scene=mountScene(host,{paused:still,initialProgress:manualLayers??playhead,signal});
        if(slider)slider.disabled=false;
      }
    }catch{
      if(!signal.aborted){host.classList.add('scene-unavailable');if(button)button.hidden=true;}
    }
  },{rootMargin:'220px'}):null;
  if(host)lazy.observe(host);
  let curtain=null;
  const context=gsap.context(()=>{
    if(still)return;
    if(!home) {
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
      const anchor=section, before=anchor.getBoundingClientRect().top;
      mount(true);
      const top=Math.round(window.scrollY+anchor.getBoundingClientRect().top-before);
      window.scrollTo({top,behavior:'instant'});driver?.scrollTo(top,{immediate:true,force:true});
      return;
    }
    still=paused();
    document.documentElement.classList.toggle('motion-paused',still);
    labelMotionControl();scene?.setPaused(still);
    if(sync)sync.textContent=still?text('Reset','إعادة ضبط'):text('Follow scroll','مزامنة مع التمرير');
    setScrollDriver(!still&&fine.matches);
    for(const trigger of triggers){
      if(still)trigger.disable(false);
      else trigger.enable(false,false);
    }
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
    controller.abort();lazy?.disconnect();cancelAnimationFrame(refresh);cancelAnimationFrame(alignmentFrame);
    ScrollTrigger.removeEventListener('refresh',queueEntry);context.revert();curtain?.remove();
    scene?.dispose();section.querySelector('.opening-pin')?.classList.remove('is-immersed');
    const entry=section.querySelector('.opening-signature');
    if(entry){entry.inert=true;entry.setAttribute('aria-hidden','true');section.classList.remove('material-still');}
  };
}

new MutationObserver(()=>mount()).observe(app,{childList:true});
reduce.addEventListener('change',()=>mount(true));fine.addEventListener('change',()=>mount(true));
mount();
