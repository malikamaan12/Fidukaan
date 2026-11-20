/* Motion is progressively enhanced; content stays visible without JavaScript. */
(()=>{
  const app=document.getElementById('app');
  const reduced=matchMedia('(prefers-reduced-motion: reduce)');
  const fine=matchMedia('(hover: hover) and (pointer: fine)');
  let observer=null,frame=0;
  const progress=document.createElement('div');
  progress.className='reading-progress'; progress.setAttribute('aria-hidden','true');
  document.body.append(progress);
  function updateScroll(){
    frame=0;
    const max=document.documentElement.scrollHeight-innerHeight;
    progress.style.transform=`scaleX(${max>0?Math.min(1,Math.max(0,scrollY/max)):0})`;
    if(reduced.matches)return;
    const hero=document.querySelector('.editorial-hero, .world-hero');
    if(hero){const travel=Math.min(scrollY,innerHeight);hero.style.setProperty('--scroll-shift',`${travel*.18}px`);hero.style.setProperty('--scroll-fade',String(Math.max(.3,1-travel/(innerHeight*1.1))));const distance=Math.max(1,hero.offsetHeight-innerHeight);const p=Math.min(1,Math.max(0,(scrollY-hero.offsetTop)/distance));hero.style.setProperty('--scene-progress',p.toFixed(4));hero.style.setProperty('--scene-scale',(1+p*.5).toFixed(3));hero.style.setProperty('--scene-rotate',`${-4+p*9}deg`);hero.style.setProperty('--scene-title-shift',`${Math.round(p*140)}px`);hero.style.setProperty('--scene-opacity',String(1-p*.55))}
  }
  function schedule(){if(!frame)frame=requestAnimationFrame(updateScroll)}
  addEventListener('scroll',schedule,{passive:true});addEventListener('resize',schedule,{passive:true});
  function init(){
    if(observer)observer.disconnect();
    const reveal=document.querySelectorAll('.editorial-statement .editorial-meta,.editorial-statement h1,.statement-bottom,.editorial-worlds .editorial-meta,.editorial-heading-row,.split-card,.all-services-head,.editorial-service-list a,.editorial-gallery h2,.rail-card,.editorial-gift-copy,.editorial-contact h2,.world-manifesto-grid,.world-card,.detail-about-grid,.detail-header,.detail-option,.detail-editor-grid,.detail-pricing-grid,.detail-faq-grid,.world-portfolio-row,.world-brief-grid');
    if(!reduced.matches && 'IntersectionObserver' in window){
      observer=new IntersectionObserver(entries=>entries.forEach(entry=>{if(entry.isIntersecting){entry.target.classList.add('motion-visible');observer.unobserve(entry.target)}}),{threshold:.08,rootMargin:'0px 0px -30px 0px'});
      reveal.forEach((el,i)=>{el.classList.add('motion-reveal');el.style.setProperty('--reveal-delay',`${(i%3)*70}ms`);observer.observe(el)});
    }
    if(fine.matches&&!reduced.matches){
      document.querySelectorAll('.editorial-hero,.world-hero').forEach(hero=>{
        hero.addEventListener('pointermove',e=>{const r=hero.getBoundingClientRect();const x=((e.clientX-r.left)/r.width-.5)*2;const y=(e.clientY/innerHeight-.5)*2;hero.style.setProperty('--pointer-x',`${x}`);hero.style.setProperty('--pointer-y',`${y}`);hero.style.setProperty('--mouse-x',`${e.clientX-r.left}px`);hero.style.setProperty('--mouse-y',`${e.clientY-r.top}px`);hero.style.setProperty('--pointer-move-x',`${x*38}px`);hero.style.setProperty('--pointer-move-y',`${y*28}px`);hero.style.setProperty('--pointer-tilt-x',`${-y*12}deg`);hero.style.setProperty('--pointer-tilt-y',`${x*14}deg`);hero.classList.add('pointer-active')});
        hero.addEventListener('pointerleave',()=>{hero.style.setProperty('--pointer-x','0');hero.style.setProperty('--pointer-y','0');hero.style.setProperty('--pointer-move-x','0px');hero.style.setProperty('--pointer-move-y','0px');hero.style.setProperty('--pointer-tilt-x','0deg');hero.style.setProperty('--pointer-tilt-y','0deg');hero.classList.remove('pointer-active')});
      });
      document.querySelectorAll('.split-card,.rail-card,.detail-option,.world-card').forEach(card=>{
        card.addEventListener('pointermove',e=>{const r=card.getBoundingClientRect();card.style.setProperty('--card-x',`${((e.clientX-r.left)/r.width-.5)*2}`);card.style.setProperty('--card-y',`${((e.clientY-r.top)/r.height-.5)*2}`)});
        card.addEventListener('pointerleave',()=>{card.style.setProperty('--card-x','0');card.style.setProperty('--card-y','0')});
      });
    }
    const rail=document.querySelector('.editorial-rail');
    if(rail&&!rail.parentElement.querySelector('.rail-controls')){
      const controls=document.createElement('div');controls.className='rail-controls';
      const ar=document.documentElement.lang==='ar';
      controls.innerHTML=`<button type="button" data-direction="previous" aria-label="${ar?'العناصر السابقة':'Previous items'}">‹</button><button type="button" data-direction="next" aria-label="${ar?'العناصر التالية':'Next items'}">›</button>`;
      rail.before(controls);
      controls.querySelectorAll('button').forEach(button=>button.addEventListener('click',()=>{const card=rail.querySelector('.rail-card');const amount=(card?card.getBoundingClientRect().width:300)+16;const direction=button.dataset.direction==='next'?1:-1;rail.scrollBy({left:amount*direction*(ar?-1:1),behavior:reduced.matches?'instant':'smooth'})}));
    }
    schedule();
  }
  new MutationObserver(records=>{if(records.some(record=>record.target===app))init()}).observe(app,{childList:true});
  reduced.addEventListener?.('change',()=>init());init();
})();
