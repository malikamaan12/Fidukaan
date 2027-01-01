// Only loaded on authenticated dashboard sections. The underlying shop editors
// keep their own controls and data. Give every section the same way back.
(()=>{
 const role=document.currentScript.dataset.role;
 const section=location.pathname.split('/')[2];
 const all=role==='owner'||role==='admin';
 const labels={
  home:['Overview','نظرة عامة'], orders:['Orders','الطلبات'],customers:['Customers','العملاء'],enquiries:['Enquiries','الاستفسارات'],
  catalogue:['Catalogue','الكتالوج'], inventory:['Inventory','المخزون'],offers:['Offers','العروض'],
  marketing:['Email marketing','التسويق بالبريد'],partners:['Partners','الشركاء'],
  activity:['Shop activity','نشاط المتجر'],team:['Team access','صلاحيات الفريق']
 };
 const keys=all?Object.keys(labels).filter(k=>k!=='team'||role==='owner'):role==='orders'?['home','orders','customers']:['home',role];
 const bar=document.createElement('nav');
 bar.id='staff-bar';
 function paint(){
  const ar=document.documentElement.lang==='ar',t=(en,arText)=>ar?arText:en,locale=ar?'?lang=ar':'';
  const link=k=>{
   const url='/dashboard'+(k==='team'||k==='home'?'':'/'+k)+locale+(k==='team'?'#team':'');
   return `<a href="${url}" ${section===k?'aria-current="page"':''}>${t(...labels[k])}</a>`;
  };
  bar.setAttribute('aria-label',t('Team navigation','تنقل الفريق'));
  bar.innerHTML=`<a class="studio-home" href="/dashboard${locale}"><img src="/site/brand/dukaan-header.svg" alt="DUKAAN"></a>
   <div class="staff-wide">${keys.slice(0,5).map(link).join('')}</div>
   <details><summary><span class="wide-title">${t('More','المزيد')}</span><span class="narrow-title">${t('Menu','القائمة')}</span> ▾</summary>
    <div>${keys.map(link).join('')}<a href="/${ar?'ar':'en'}">${t('View shop','عرض المتجر')}</a></div>
   </details>
   <button id="staff-language" type="button">${t('العربية','English')}</button>
   <button id="staff-exit" type="button">${t('Sign out','تسجيل الخروج')}</button>`;
  bar.querySelector('#staff-language').onclick=()=>{
    const toggle=document.getElementById(section==='orders'||section==='customers'?'lang':'language');
    if(toggle){toggle.click();paint()}
  };
  bar.querySelector('#staff-exit').onclick=async e=>{
   const btn=e.currentTarget;
   btn.disabled=true;
   try{
    const res=await fetch('/api/team/auth',{method:'POST',headers:{'Content-Type':'application/json','X-Dukaan':'team'},body:'{"action":"logout"}'});
    if(!res.ok)throw Error();
    location.replace('/dashboard'+locale);
   }catch{btn.textContent=t('Retry sign out','أعد تسجيل الخروج');btn.disabled=false}
  };
 }
 paint();
 document.body.prepend(bar);
 new MutationObserver(paint).observe(document.documentElement,{attributes:true,attributeFilter:['lang']});
 const close=()=>{bar.querySelector('details').open=false};
 document.addEventListener('click',e=>{if(!bar.contains(e.target))close()});
 document.addEventListener('keydown',e=>{
  if(e.key==='Escape'&&bar.querySelector('details').open){close();bar.querySelector('summary').focus()}
 });
 window.addEventListener('pageshow',e=>{if(e.persisted)location.reload()});
})();
