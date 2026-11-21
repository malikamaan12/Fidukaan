const dict={en:{title:'Your quote',hello:'Prepared for',ref:'Reference',created:'Created',valid:'Valid until',expires:'Link expires',description:'Description',quantity:'Quantity',price:'Unit price',line:'Line total',subtotal:'Subtotal',delivery:'Delivery',total:'Total',terms:'Terms and notes',approve:'Approve quote',decline:'Decline quote',confirmApprove:'Confirm approval',confirmDecline:'Confirm decline',cancel:'Cancel',review:'Please review the quote and terms before responding.',confirmText:'Your response will be recorded for the team.',approved:'Your approval has been recorded. Thank you.',declined:'Your response has been recorded.',expired:'This link is unavailable or has expired. Please contact the team for a new quote.',error:'We could not complete your request. Please try again or contact the team.',loading:'Loading your quote…',notSet:'Not specified',business:'Contact details will be added.'},ar:{title:'عرض السعر الخاص بك',hello:'معدّ لـ',ref:'المرجع',created:'تاريخ الإنشاء',valid:'صالح حتى',expires:'تنتهي صلاحية الرابط',description:'الوصف',quantity:'الكمية',price:'سعر الوحدة',line:'إجمالي البند',subtotal:'المجموع الفرعي',delivery:'التوصيل',total:'الإجمالي',terms:'الشروط والملاحظات',approve:'الموافقة على العرض',decline:'رفض العرض',confirmApprove:'تأكيد الموافقة',confirmDecline:'تأكيد الرفض',cancel:'إلغاء',review:'يرجى مراجعة عرض السعر والشروط قبل الرد.',confirmText:'سيتم تسجيل ردك لدى الفريق.',approved:'تم تسجيل موافقتك. شكراً لك.',declined:'تم تسجيل ردك.',expired:'هذا الرابط غير متاح أو انتهت صلاحيته. يرجى التواصل مع الفريق للحصول على عرض جديد.',error:'تعذر إكمال الطلب. يرجى المحاولة مجدداً أو التواصل مع الفريق.',loading:'جارٍ تحميل عرض السعر…',notSet:'غير محدد',business:'ستُضاف بيانات الاتصال لاحقاً.'}};
let token=location.hash.slice(1);
if (/^[a-f0-9]{64}$/.test(token)) {
  sessionStorage.setItem('quote-access-token',token);
  history.replaceState(null,'',location.pathname);
} else token=sessionStorage.getItem('quote-access-token')||'';

let quote=null,language='en',pending=null,responding=false;
const content=document.getElementById('content');
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const itemMinor=item=>Math.round(Number(item.quantity)*Math.round(Number(item.price)*100));

async function quoteRequest(action) {
  const response=await fetch('/api/quote-access',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({token,action}),cache:'no-store'});
  if (!response.ok) throw new Error('Quote unavailable');
  return response;
}

async function quoteAction(action) {
  const response=await quoteRequest(action);
  return (await response.json()).quote;
}

let releaseDesignPreview=()=>{};
function draw(){
  const wasOpen=Boolean(content.querySelector('.customer-design')?.open);
  releaseDesignPreview();releaseDesignPreview=()=>{};
  const a=dict[language], tag=language==='ar'?'ar-QA-u-nu-arab':'en-GB';
  document.documentElement.lang=language;
  document.documentElement.dir=language==='ar'?'rtl':'ltr';
  document.title=a.title+' | '+(language==='ar'?'دكان':'Dukaan');
  document.getElementById('language').textContent=language==='en'?'العربية':'English';
  if (!quote) {content.innerHTML=`<div class="panel"><p class="error">${a.expired}</p></div>`;return;}
  const number=new Intl.NumberFormat(tag), currency=new Intl.NumberFormat(tag,{style:'currency',currency:'QAR',currencyDisplay:language==='ar'?'symbol':'code'});
  const money=minor=>currency.format(minor/100);
  const date=value=>new Intl.DateTimeFormat(tag,{calendar:'gregory',timeZone:typeof value==='string'?'UTC':'Asia/Qatar',year:'numeric',month:'short',day:'numeric'}).format(new Date(typeof value==='string'?value+'T00:00:00Z':value));
  const subtotal=quote.items.reduce((n,item)=>n+itemMinor(item),0),delivery=Number(quote.deliveryMinor)||0;
  const rows=quote.items.map(item=>`<tr role="row"><td role="cell">${esc(item.labels?.[language]||item.description)}</td>
    <td role="cell"><span class="q-cell-label" aria-hidden="true">${a.quantity}</span>${number.format(item.quantity)}</td>
    <td role="cell"><span class="q-cell-label" aria-hidden="true">${a.price}</span><bdi>${money(Math.round(Number(item.price)*100))}</bdi></td>
    <td role="cell"><span class="q-cell-label" aria-hidden="true">${a.line}</span><bdi>${money(itemMinor(item))}</bdi></td></tr>`).join('');
  const decision=quote.status==='accepted'?a.approved:quote.status==='declined'?a.declined:'';
  content.innerHTML=`<article class="panel"><div class="heading"><div><h1>${a.title}</h1><p class="muted">${a.hello} <strong>${esc(quote.name)}</strong><br>
    ${a.created} · ${date(quote.createdAt)}<br>${a.valid} · ${quote.validUntil?date(quote.validUntil):a.notSet}<br>${a.expires} · ${date(quote.expiresAt)}</p>
    <p class="ref muted">${a.ref} · <bdi>${esc(quote.reference)}</bdi></p></div></div>
    ${quote.serviceBrief||quote.catalogue?`<div class="tide-quote-brief"><strong>${tideCopy[language].sample}</strong>${quoteScopeMarkup(quote.serviceBrief||quote.catalogue,language)}${previewableDesign(quote.serviceBrief)?`<details class="customer-design"${wasOpen?' open':''}><summary>${language==='ar'?'معاينة التصميم':'Preview your design'}</summary>${designPreview(quote.serviceBrief,language)}</details>`:''}${quote.hasDesignFile?`<button type="button" id="download-design" class="secondary">${language==='ar'?'تنزيل ملف التصميم':'Download design file'}</button><span id="design-download-status" role="status"></span>`:''}</div>`:''}
    <div class="table-wrap"><table class="q-lines" role="table"><thead role="rowgroup"><tr role="row"><th scope="col">${a.description}</th><th scope="col">${a.quantity}</th><th scope="col">${a.price}</th><th scope="col">${a.line}</th></tr></thead><tbody role="rowgroup">${rows}</tbody></table></div>
    <div class="totals"><div><span>${a.subtotal}</span><bdi>${money(subtotal)}</bdi></div><div><span>${a.delivery}</span><bdi>${money(delivery)}</bdi></div>
    <div class="total"><span>${a.total}</span><bdi>${money(subtotal+delivery)}</bdi></div></div>
    ${quote.terms?`<h2>${a.terms}</h2><p class="terms muted" dir="auto">${esc(quote.terms)}</p>`:''}<p class="muted">${a.business}</p>
    <div class="notice" role="status">${decision||a.review}</div>${decision?'':`<div class="actions"><button class="primary" id="approve">${a.approve}</button>
    <button class="secondary" id="decline">${a.decline}</button></div><div id="confirm"></div>`}</article>`;
  const preview=content.querySelector('.customer-design');
  if (preview) {
    let showing=false;
    const refresh=()=>{
      if (!preview.isConnected || showing===preview.open) return;
      showing=preview.open;
      releaseDesignPreview();releaseDesignPreview=()=>{};
      if (preview.open) releaseDesignPreview=mountDesignPreview(preview.querySelector('[data-design-preview]'),quote.serviceBrief.scope,language,
        async()=>quote.hasDesignFile?(await quoteRequest('design-file')).blob():null);
    };
    preview.ontoggle=refresh;
    if (preview.open) refresh();
  }
  const download=document.getElementById('download-design');
  if (download) download.onclick=async()=>{
    download.disabled=true;
    try {
      const response=await quoteRequest('design-file'),url=URL.createObjectURL(await response.blob());
      const link=document.createElement('a');
      link.href=url;link.download=quote.serviceBrief.scope.designFile;document.body.append(link);link.click();link.remove();
      setTimeout(()=>URL.revokeObjectURL(url),60000);
    } catch {
      const status=document.getElementById('design-download-status');
      if (status) status.textContent=language==='ar'?'تعذّر تنزيل الملف. يُرجى المحاولة مجدداً.':'The file could not be downloaded. Please try again.';
    } finally { download.disabled=false; }
  };
  if (decision) return;
  document.getElementById('approve').onclick=()=>confirmChoice('approve');
  document.getElementById('decline').onclick=()=>confirmChoice('decline');
  if (pending) confirmChoice(pending,false);
}

function confirmChoice(action,focus=true){
  const a=dict[language],box=document.getElementById('confirm');
  pending=action;
  for (const id of ['approve','decline']) document.getElementById(id).disabled=responding;
  box.innerHTML=`<div class="confirm"><p>${a.confirmText}</p><div class="actions"><button class="primary" id="confirm-action" ${responding?'disabled':''}>${action==='approve'?a.confirmApprove:a.confirmDecline}</button>
    <button class="secondary" id="cancel-action" ${responding?'disabled':''}>${a.cancel}</button></div><p id="response-error" class="error" role="status"></p></div>`;
  document.getElementById('cancel-action').onclick=()=>{pending=null;box.replaceChildren();document.getElementById(action).focus();};
  const confirm=document.getElementById('confirm-action');
  if (focus) confirm.focus();
  confirm.onclick=async()=>{
    if (responding) return;
    responding=true;confirmChoice(action,false);
    try {
      quote=await quoteAction(action);pending=null;
    } catch {
      // If another tab already submitted a decision, display the recorded result.
      try { const latest=await quoteAction('view');if (latest.status!=='sent') {quote=latest;pending=null;} } catch {}
    } finally {
      responding=false;draw();
      const error=document.getElementById('response-error');
      if (error) error.textContent=dict[language].error;
    }
  };
}
document.getElementById('language').onclick=()=>{language=language==='en'?'ar':'en';draw();};
(async()=>{
  try { quote=await quoteAction('view');language=quote.language==='ar'?'ar':'en'; } catch {}
  draw();
})();
