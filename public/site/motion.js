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
    if(hero){const travel=Math.min(scrollY,innerHeight);hero.style.setProperty('--scroll-shift',`${travel*.18}px`);hero.style.setProperty('--scroll-fade',String(Math.max(.3,1-travel/(innerHeight*1.1))))}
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
        hero.addEventListener('pointermove',e=>{const r=hero.getBoundingClientRect();hero.style.setProperty('--pointer-x',`${((e.clientX-r.left)/r.width-.5)*2}`);hero.style.setProperty('--pointer-y',`${((e.clientY-r.top)/r.height-.5)*2}`)});
        hero.addEventListener('pointerleave',()=>{hero.style.setProperty('--pointer-x','0');hero.style.setProperty('--pointer-y','0')});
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
