// Browser-level journeys are optional and never carry contact details, URLs or search strings.
(()=>{
  const key='dukaan-measure',idKey=key+'-browser',sessionKey=key+'-session',day=86400000;
  const blocked=()=>navigator.globalPrivacyControl||navigator.doNotTrack==='1';
  const read=k=>{try{return JSON.parse(localStorage.getItem(k));}catch{return null;}};
  const save=(k,v)=>{try{if(v)localStorage.setItem(k,JSON.stringify(v));else localStorage.removeItem(k);}catch{}};
  const id=()=>crypto.randomUUID().replaceAll('-',''),locale=()=>document.documentElement.lang==='ar'?'ar':'en';
  const initial=new URL(location.href);
  function source(){
    if(initial.searchParams.get('utm_medium')==='email')return 'email';
    if(initial.searchParams.has('invite'))return 'invite';
    if(!document.referrer)return 'direct';
    try{
      const ref=new URL(document.referrer);
      if(ref.origin===location.origin)return 'direct';
      if(/(^|\.)(google|bing|yahoo|duckduckgo)\./i.test(ref.hostname))return 'search';
      if(/(^|\.)(instagram|tiktok|facebook|snapchat|threads|pinterest|youtube|x|t\.co)(\.|$)/i.test(ref.hostname))return 'social';
    }catch{}
    return 'referral';
  }
  function page(){
    const [section,item]=location.hash.replace(/^#\/?/,'').split('/');
    if(['admin','partners','privacy'].includes(section))return null;
    if(!section)return 'home';
    if(section==='help')return 'help';
    if(section==='shop')return /^[a-z0-9-]{1,96}$/.test(item||'')?item:'shop';
    if(section==='builder'||section==='service')return 'builder';
    return 'other';
  }
  let timer,promptTimer,bar,lastPage='';
  const hide=()=>{bar?.remove();bar=null;};
  const clear=()=>{save(sessionKey,null);save(idKey,null);};
  if(blocked()||read(idKey)?.until<=Date.now())clear();
  const emit=stage=>{
    if(blocked()||read(key)!=='yes'||!page()||typeof crypto.randomUUID!=='function')return;
    const now=Date.now();
    let browser=read(idKey),session=read(sessionKey);
    if(!browser||browser.until<now){browser={id:id(),until:now+90*day};session=null;save(idKey,browser);}
    const fresh=!session||session.until<now;
    if(fresh)session={id:id(),source:source()};
    session.until=now+1800000;save(sessionKey,session);
    if(fresh&&stage!=='view')emit('view');
    fetch('/api/shop-activity',{method:'POST',keepalive:true,headers:{'Content-Type':'application/json'},body:JSON.stringify({
      visitor:browser.id,visit:session.id,language:locale(),stage,page:page(),source:session.source,device:innerWidth<=760?'phone':'desktop'
    })}).catch(()=>{});
  };
  window.dukaanJourney=emit;
  function prompt(force=false){
    if(bar||(!force&&(!page()||read(key)))||blocked())return;
    if(document.querySelector('dialog[open]')||document.hidden){promptTimer=setTimeout(()=>prompt(force),3000);return;}
    const ar=locale()==='ar',t=(en,arabic)=>ar?arabic:en;
    bar=document.createElement('aside');bar.className='measure-choice';bar.dir=ar?'rtl':'ltr';
    bar.innerHTML=`<span>${t('Allow anonymous browser IDs to measure visits and improve shopping for 90 days?','هل تسمح بمعرّفات متصفح عشوائية لقياس الزيارات وتحسين التسوّق لمدة ٩٠ يومًا؟')} <a href="/site/?lang=${locale()}#/privacy">${t('Details','التفاصيل')}</a></span>
      <div><button data-option="no">${t('No thanks','لا، شكرًا')}</button><button data-option="yes">${t('Allow','السماح')}</button></div>`;
    bar.onclick=e=>{
      const value=e.target.dataset.option;if(!value)return;
      save(key,value);hide();
      if(value==='no')clear();
      else if(page()){emit('view');engage();}
    };
    document.body.append(bar);
  }
  function engage(){
    clearTimeout(timer);
    timer=setTimeout(()=>{if(!document.hidden)emit('engaged');},10000);
  }
  function view(){
    clearTimeout(timer);clearTimeout(promptTimer);hide();
    if(!page()||blocked()){lastPage='';return;}
    const next=location.hash+'-'+locale();
    if(next===lastPage)return;
    lastPage=next;
    window.dukaanShopEvent?.('pageview');emit('view');
    if(read(key)==='yes')engage();
    else if(!read(key))promptTimer=setTimeout(()=>prompt(),7000);
  }
  document.addEventListener('click',e=>{
    const button=e.target.closest('button,a');if(!button)return;
    if(button.matches('[data-visit-reset]')){
      if(blocked()){clear();button.textContent=locale()==='ar'?'القياس معطّل من المتصفح':'Disabled by browser privacy settings';}
      else prompt(true);
    }
    if(button.closest('.piece-related'))emit('suggestion');
    if(button.matches('[data-shadow-design],[data-shadow-use]'))emit('options');
    if(button.matches('[data-do="join"],[data-rewards="join"]')||
      (button.matches('[data-rewards="account"]')&&!DukaanOffers.customer()))emit('register');
  },true);
  window.addEventListener('hashchange',view);
  window.addEventListener('dukaan-language',view);
  view();
})();
