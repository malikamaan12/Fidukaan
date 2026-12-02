const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
let locale=navigator.language.startsWith('ar')?'ar':'en',tracking=null,identity='',state='loading',serial=0,chosen=false;
const target=document.getElementById('tracking');
function drawTracking(){
  const ar=locale==='ar',t=(en,arabic)=>ar?arabic:en,title=tracking?.job.order?t('Order production tracking','تتبّع إنتاج طلب المتجر'):t('Print production tracking','تتبّع إنتاج طلب الطباعة');
  document.documentElement.lang=locale;document.documentElement.dir=ar?'rtl':'ltr';document.title=title+' | '+(ar?'دكان':'Dukaan');
  document.getElementById('language').textContent=ar?'English':'العربية';
  const homeLink=document.querySelector('[data-review-home]');
  homeLink.href='/site/?lang='+locale+'#/';
  homeLink.setAttribute('aria-label',t('Dukaan home','صفحة دكان الرئيسية'));
  target.innerHTML=`<h1>${title}</h1>${tracking?`<p class="muted pj-ref"><span>${t('Quote reference','مرجع عرض السعر')}</span><bdi>${esc(tracking.reference)}</bdi></p>${printProgress(tracking.job,locale)}
    `:''}
    <p class="muted" id="track-message" role="status">${state==='loading'?t('Checking production status…','جارٍ التحقّق من حالة الإنتاج…'):state==='error'?t('The status could not be loaded. Try again.','تعذّر تحميل الحالة. أعد المحاولة.'):state==='missing'?t('Open the tracking link from your approved print quote.','افتح رابط التتبّع من عرض سعر الطباعة الذي وافقت عليه.'):''}</p>
    <div class="actions">${tracking?`<button type="button" class="secondary" id="tracking-copy">${t('Copy tracking link','نسخ رابط التتبّع')}</button>`:''}
    ${identity?`<button type="button" class="secondary" id="tracking-refresh" ${state==='loading'?'disabled':''}>${t('Refresh status','تحديث الحالة')}</button>`:''}</div><p role="status" id="copied"></p>`;
  const refresh=document.getElementById('tracking-refresh');if(refresh)refresh.onclick=lookup;
  const copy=document.getElementById('tracking-copy');if(copy)copy.onclick=async()=>{
    const url=new URL(location.href);url.hash=identity;
    const status=document.getElementById('copied');
    try{await navigator.clipboard.writeText(url.href);status.textContent=t('Tracking link copied.','نُسخ رابط التتبّع.');}
    catch{const input=document.createElement('input');input.readOnly=true;input.dir='ltr';input.value=url.href;input.setAttribute('aria-label',t('Tracking link','رابط التتبّع'));status.replaceChildren(input);input.select();}
  };
}
async function lookup(){
  const id=++serial;
  if(!identity){state='missing';drawTracking();return;}
  state='loading';drawTracking();
  const [reference,key]=identity.split('/');
  try{
    const r=await fetch('/api/print-tracking',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({reference,key}),cache:'no-store'});
    if(id!==serial)return;
    if(!r.ok){if(r.status===404){tracking=null;state='missing';}else state='error';}
    else{const data=await r.json();if(id!==serial)return;tracking=data;state='ready';if(!chosen)locale=data.language==='ar'?'ar':'en';}
  }catch{if(id!==serial)return;state='error';}
  drawTracking();
}
function openTracking(){
  const fragment=location.hash.slice(1);
  if(fragment){
    identity=/^[a-f0-9-]{36}\/[a-f0-9]{64}$/.test(fragment)?fragment:'';
    try{if(identity)sessionStorage.setItem('dukaan-print-tracking',identity);else sessionStorage.removeItem('dukaan-print-tracking');}catch{}
    if(identity)history.replaceState(null,'',location.pathname+location.search);
  }else{try{identity=sessionStorage.getItem('dukaan-print-tracking')||'';}catch{identity='';}}
  tracking=null;const preferred=new URLSearchParams(location.search).get('lang');
  chosen=preferred==='en'||preferred==='ar';if(chosen)locale=preferred;lookup();
}
document.getElementById('language').onclick=()=>{chosen=true;locale=locale==='ar'?'en':'ar';const url=new URL(location.href);url.searchParams.set('lang',locale);history.replaceState(null,'',url);drawTracking();};
window.addEventListener('hashchange',openTracking);openTracking();
