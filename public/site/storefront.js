// Quick navigation for small screens. Installation is always a shopper action.
const DukaanStorefront=(()=>{
  const icons={
    home:'<path d="M3 10 12 3l9 7v10a1 1 0 0 1-1 1h-5v-7H9v7H4a1 1 0 0 1-1-1z"/>',
    browse:'<rect x="3" y="3" width="7" height="7" rx="2"/><rect x="14" y="3" width="7" height="7" rx="2"/><rect x="3" y="14" width="7" height="7" rx="2"/><rect x="14" y="14" width="7" height="7" rx="2"/>',
    upload:'<path d="M12 15V3m-5 5 5-5 5 5M4 14v5q0 2 2 2h12q2 0 2-2v-5"/>',
    bag:'<path d="M4.5 8h15L21 21H3zM8.5 8V6a3.5 3.5 0 0 1 7 0v2"/>',
    help:'<path d="M21 11.5c0 5-4 8.5-9 8.5a10 10 0 0 1-4-.75L3 21l1.3-5.2A8.2 8.2 0 0 1 3 11.5C3 6.8 7 3 12 3s9 3.8 9 8.5zM8 10h8m-8 4h5"/>',
    install:'<rect x="5" y="2" width="14" height="20" rx="3"/><path d="M12 7v7m-3-3 3 3 3-3m-5 7h4"/>'
  };
  const icon=k=>`<svg viewBox="0 0 24 24" width="22" height="22" stroke="currentColor" stroke-width="1.8" fill="none" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true">${icons[k]}</svg>`;
  let installPrompt;
  window.addEventListener('beforeinstallprompt',e=>{e.preventDefault();installPrompt=e;});
  window.addEventListener('appinstalled',()=>{
    installPrompt=null;
    document.querySelectorAll('[data-install-shop]').forEach(el=>el.remove());
  });
  async function install(){
    if(installPrompt){
      const prompt=installPrompt;installPrompt=null;
      try{await prompt.prompt();return;}catch{/* Show browser instructions if the prompt expired. */}
    }
    const t=studioText,guide=document.createElement('dialog');
    guide.className='shortcut-info';guide.setAttribute('aria-labelledby','shortcut-heading');
    guide.innerHTML=`<img src="/site/brand/dukaan-app-192.png" alt="" width="66" height="66">
      <h2 id="shortcut-heading">${t('Dukaan on your home screen','دكان على شاشتك الرئيسية')}</h2>
      <p><b>iPhone · iPad</b><br>${t('Open this page in Safari. Tap Share, then Add to Home Screen.','افتح هذه الصفحة في سفاري واضغط على مشاركة ثم إضافة إلى الشاشة الرئيسية.')}</p>
      <p><b>Android</b><br>${t('Open the Chrome menu and tap Add to Home screen or Install app.','افتح قائمة كروم واختر الإضافة إلى الشاشة الرئيسية أو تثبيت التطبيق.')}</p>
      <form method="dialog"><button>${t('Done','تم')}</button></form>`;
    guide.onclose=()=>guide.remove();document.body.appendChild(guide);guide.showModal();
  }
  function mount(page,id,slug){
    if(!['','services','approach','shop','help','contact','privacy','service'].includes(page))return;
    const t=studioText;
    if(!matchMedia('(display-mode: standalone)').matches&&!navigator.standalone){
      for(const host of app.querySelectorAll('.ph-footer-bottom, .ph-menu nav, .studio-nav .studio-menu-links')){
        if(host.querySelector('[data-install-shop]'))continue;
        const btn=document.createElement('button');
        btn.type='button';btn.dataset.installShop='';
        btn.innerHTML=icon('install')+t('Add to home screen','أضف إلى الشاشة الرئيسية');
        btn.onclick=()=>{const menu=host.closest('details');if(menu)menu.open=false;install();};
        host.append(btn);
      }
    }
    if(page==='service'||slug==='customise'||id==='build-a-box'||app.querySelector('.quick-nav'))return;
    const here=page==='shop'?id==='bag'?'bag':'browse':['contact','help'].includes(page)?'help':page==='privacy'?'':'home';
    const links=[
      ['home','#/',t('Home','الرئيسية')],
      ['browse','#/shop',t('Shop','المتجر')],
      ...(collectionOpen('print')?[['upload','#/service/3d-printing/model/upload',t('Upload','رفع ملف')]]:[]),
      ['help','#/help',t('Contact','تواصل')],
      ['bag','#/shop/bag',t('Bag','السلّة')]
    ];
    app.insertAdjacentHTML('beforeend',`<nav class="quick-nav" aria-label="${t('Quick links','روابط سريعة')}">${links.map(([key,url,label])=>
      `<a href="${url}" ${here===key?'aria-current="page"':''}>${icon(key)}${label}${key==='bag'?'<span data-shop-badge></span>':''}</a>`).join('')}</nav>`);
    refreshShopBadge();
  }
  return {mount};
})();
