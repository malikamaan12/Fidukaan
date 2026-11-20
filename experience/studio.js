import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import LocomotiveScroll from 'locomotive-scroll';
import { makeRibbon } from './ribbon.js';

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

function bindDirectory(root,signal) {
  const photos=root.querySelector('.directory-images');
  if(!photos)return;
  const lookup=new Map([...photos.querySelectorAll('[data-preview]')].map(img=>[img.dataset.preview,img]));
  const caption=root.querySelector('[data-preview-title]'), tag=root.querySelector('[data-preview-tag]');
  let current=photos.querySelector('.is-current');
  function select(link) {
    const next=lookup.get(link.dataset.world);
    if(!next||next===current)return;
    current?.classList.remove('is-current');next.classList.add('is-current');current=next;
    caption.textContent=link.querySelector('span').textContent;tag.textContent=link.dataset.tag;
  }
  const list=root.querySelector('.directory-list');
  let pointerX, pointerY;
  list.addEventListener('pointermove',event=>{
    if(event.pointerType==='touch' || (event.clientX===pointerX && event.clientY===pointerY))return;
    pointerX=event.clientX;pointerY=event.clientY;
    const link=event.target.closest('[data-world]');
    if(link)select(link);
  },{signal,passive:true});
  list.addEventListener('focusin',event=>{
    const link=event.target.closest('[data-world]');
    if(link)select(link);
  },{signal});
}

function bindMenu(root,signal) {
  const menu=root.querySelector('.studio-menu');
  if(!menu)return;
  document.addEventListener('pointerdown',e=>{if(menu.open&&!menu.contains(e.target))menu.open=false;},{signal,passive:true});
  root.addEventListener('keydown',e=>{
    if(e.key==='Escape'&&menu.open){menu.open=false;menu.querySelector('summary').focus();}
  },{signal});
  root.addEventListener('click',e=>{
    const link=e.target.closest('a[href^="#/"]');
    if(!link||e.metaKey||e.ctrlKey||e.shiftKey||e.altKey||e.button!==0)return;
    menu.open=false;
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

function mount(force=false) {
  const page=app.firstElementChild;
  if(page===mounted&&!force)return;
  const nextKey=location.hash.split('/').slice(0,3).join('/');
  const transitioning=!!mounted && routeKey!==nextKey && !paused();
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
  let scene=null,started=false,playhead=0;
  const button=host.querySelector('[data-motion-toggle]');
  function labelMotionControl(){
    button.hidden=reduce.matches;
    button.setAttribute('aria-pressed',String(userPaused));
    button.innerHTML=still ? `<span aria-hidden="true">▷</span> ${text('Play','تشغيل')}` : `<span aria-hidden="true">Ⅱ</span> ${text('Pause','إيقاف')}`;
    button.setAttribute('aria-label',still?text('Play motion','تشغيل الحركة'):text('Pause motion','إيقاف الحركة'));
  }
  labelMotionControl();
  bindMenu(page,signal);bindDirectory(page,signal);
  const ribbon=home?makeRibbon(page.querySelector('#approach'),still,signal):null;
  const lazy=new IntersectionObserver(async entries=>{
    if(started||!entries.some(e=>e.isIntersecting))return;
    started=true;lazy.disconnect();
    try{
      const {mountScene}=await import('./scenes.js');
      if(!signal.aborted)scene=mountScene(host,{paused:still,initialProgress:playhead,signal});
    }catch{
      if(!signal.aborted){host.classList.add('scene-unavailable');button.hidden=true;}
    }
  },{rootMargin:'220px'});
  lazy.observe(host);
  let curtain=null;
  const context=gsap.context(()=>{
    if(still)return;
    if(home) {
      const pin=section.querySelector('.opening-pin'),signature=section.querySelector('.opening-signature');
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
      gsap.to(dial,{p:1,ease:'none',onUpdate:()=>{playhead=dial.p;scene?.setProgress(playhead);},
        scrollTrigger:{trigger:section,start:'top top',end:()=>innerWidth<=650?'bottom 37%':'bottom bottom',scrub:.22,invalidateOnRefresh:true}});
    }
    for(const item of page.querySelectorAll('[data-rise],.detail-header h2,.world-portfolio-row h2')) {
      gsap.from(item,{y:30,duration:.55,ease:'power2.out',scrollTrigger:{trigger:item,start:'top 92%',once:true}});
    }
    if(transitioning) {
      curtain=document.createElement('div');curtain.className='studio-curtain';curtain.setAttribute('aria-hidden','true');
      curtain.addEventListener('animationend',()=>curtain.remove(),{once:true,signal});
      document.body.append(curtain);
    }
  },page);
  const triggers=ScrollTrigger.getAll().filter(trigger=>page.contains(trigger.trigger));
  button.addEventListener('click',()=>{
    userPaused=!userPaused;
    try { localStorage.setItem('dukaan-pause-motion',userPaused?'yes':'no'); } catch {}
    if(initiallyStill){mount(true);return;}
    still=paused();
    document.documentElement.classList.toggle('motion-paused',still);
    labelMotionControl();scene?.setPaused(still);ribbon?.setPaused(still);
    setScrollDriver(!still&&fine.matches);
    for(const trigger of triggers){
      if(still)trigger.disable(false);
      else trigger.enable(false,false);
    }
    if(!still){ScrollTrigger.refresh();ScrollTrigger.update();}
  },{signal});
  const refresh=requestAnimationFrame(()=>{if(!signal.aborted)ScrollTrigger.refresh();});
  document.fonts?.ready.then(()=>{if(!signal.aborted)ScrollTrigger.refresh();});
  releasePage=()=>{
    controller.abort();lazy.disconnect();cancelAnimationFrame(refresh);context.revert();curtain?.remove();
    scene?.dispose();section.querySelector('.opening-pin')?.classList.remove('is-immersed');
  };
}

new MutationObserver(()=>mount()).observe(app,{childList:true});
reduce.addEventListener('change',()=>mount(true));fine.addEventListener('change',()=>mount(true));
mount();
