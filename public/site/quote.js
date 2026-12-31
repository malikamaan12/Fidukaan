const dict={en:{fresh:'Your new quote',expiredTitle:'This quote has expired',unavailableTitle:'Quote unavailable',unavailable:'Please open the complete link from your quote email.',revised:'Your revised quote',previous:'Previous quote',requestChanges:'Request changes',requestLabel:'What would you like us to change?',sendRequest:'Send change request',noteError:'Describe the change in 1 to 2,000 characters.',requestSent:'Your change request has been sent to the team.',requestHeading:'Your change request',superseded:'The team has issued a revised quote. Open the latest link to review it.',title:'Your quote',hello:'Prepared for',ref:'Reference',created:'Created',valid:'Valid until',expires:'Link expires (Doha time)',description:'Description',quantity:'Quantity',price:'Unit price',line:'Line total',subtotal:'Subtotal',delivery:'Delivery',total:'Total',terms:'Terms and notes',approve:'Approve quote',decline:'Decline quote',confirmApprove:'Confirm approval',confirmDecline:'Confirm decline',cancel:'Cancel',review:'Please review the quote and terms before responding.',confirmText:'Your response will be recorded for the team.',approved:'Your approval has been recorded. Thank you.',declined:'You declined this quote. Your decision has been recorded.',expired:'Open the latest quote email to review a new offer, or contact the team for a fresh quote.',error:'We could not complete your request. Please try again or contact the team.',loading:'Loading your quote…',notSet:'Not specified',business:'Contact details will be added.'},ar:{fresh:'عرض السعر الجديد',expiredTitle:'انتهت صلاحية عرض السعر',unavailableTitle:'عرض السعر غير متاح',unavailable:'يرجى فتح الرابط الكامل الوارد في رسالة عرض السعر.',revised:'عرض السعر المعدّل',previous:'العرض السابق',requestChanges:'طلب تعديل',requestLabel:'ما الذي تودّ تعديله في العرض؟',sendRequest:'إرسال طلب التعديل',noteError:'اكتب التعديل المطلوب بما لا يتجاوز ٢٠٠٠ حرف.',requestSent:'أُرسل طلب التعديل إلى الفريق.',requestHeading:'طلب التعديل الخاص بك',superseded:'أصدر الفريق عرضاً معدّلاً. افتح أحدث رابط لمراجعته.',title:'عرض السعر الخاص بك',hello:'معدّ لـ',ref:'المرجع',created:'تاريخ الإنشاء',valid:'صالح حتى',expires:'تنتهي صلاحية الرابط (بتوقيت الدوحة)',description:'الوصف',quantity:'الكمية',price:'سعر الوحدة',line:'إجمالي البند',subtotal:'المجموع الفرعي',delivery:'التوصيل',total:'الإجمالي',terms:'الشروط والملاحظات',approve:'الموافقة على العرض',decline:'رفض العرض',confirmApprove:'تأكيد الموافقة',confirmDecline:'تأكيد الرفض',cancel:'إلغاء',review:'يرجى مراجعة عرض السعر والشروط قبل الرد.',confirmText:'سيتم تسجيل ردك لدى الفريق.',approved:'تم تسجيل موافقتك. شكراً لك.',declined:'رفضت عرض السعر. سُجّل قرارك لدى الفريق.',expired:'افتح أحدث رسالة عرض سعر لمراجعة العرض الجديد، أو تواصل مع الفريق لطلب عرض جديد.',error:'تعذر إكمال الطلب. يرجى المحاولة مجدداً أو التواصل مع الفريق.',loading:'جارٍ تحميل عرض السعر…',notSet:'غير محدد',business:'ستُضاف بيانات الاتصال لاحقاً.'}};
const requestedLocale=new URLSearchParams(location.search).get('lang');
let token='',quote=null,language=['en','ar'].includes(requestedLocale)?requestedLocale:(navigator.language.startsWith('ar')?'ar':'en'),pending=null,responding=false,changeNote='';
let pageState='loading',expiryTimer,localDeadline=0;
const content=document.getElementById('content');
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const itemMinor=item=>Math.round(Number(item.quantity)*Math.round(Number(item.price)*100));

async function quoteRequest(action,note,line) {
  const response=await fetch('/api/quote-access',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({token,action,note,line}),cache:'no-store'});
  if (!response.ok) {
    const error=new Error('Quote unavailable');
    error.status=response.status;
    if (response.status===410) {const detail=await response.json();error.quoteLanguage=detail.language;error.quoteState=detail.code==='withdrawn'?'withdrawn':'expired';}
    if(response.status===409){
      const detail=await response.json().catch(()=>null);
      if(['chain_stock','chain_units_review'].includes(detail?.code))error.stockIssue=detail;
    }
    throw error;
  }
  return response;
}

async function quoteAction(action,note) {
  const response=await quoteRequest(action,note);
  return (await response.json()).quote;
}

function closeExpiredQuote(state='expired') {
  clearTimeout(expiryTimer);quote=null;pending=null;changeNote='';pageState=state;
  draw();
}
function checkDeadline() {
  clearTimeout(expiryTimer);
  if (!quote) return;
  const remaining=localDeadline-Date.now();
  if (remaining<=0) {closeExpiredQuote();return;}
  // A full 30-day link outlasts a browser's maximum single timer.
  expiryTimer=setTimeout(checkDeadline,Math.min(remaining,2_147_000_000));
}
function useQuote(result) {
  quote=result;pageState='ready';
  const now=Date.now();
  localDeadline=now+Math.max(0,result.expiresAt-(result.serverNow??now));
  checkDeadline();
}
document.addEventListener('visibilitychange',()=>{if (!document.hidden) checkDeadline();});
window.addEventListener('pageshow',checkDeadline);

function quoteStockNotice(issue,number){
  if(!issue)return '';
  const ar=language==='ar';
  if(issue.code==='chain_units_review')return ar?'اطلب تعديلاً ليؤكد الفريق عدد القلائد قبل الموافقة.':'Request a change so the team can confirm the necklace quantity before approval.';
  const design=quote.necklaceUnits?.find(d=>d.sku===issue.sku && d.key===issue.key);
  const chain=design?.labels?.[ar?1:0];
  const message=ar?'الكمية المطلوبة '+number.format(issue.requested)+' والمتاحة '+number.format(issue.available)+'. يمكنك طلب تعديل العرض أو التحقق من التوافر مجدداً.':
    'This quote needs '+number.format(issue.requested)+'. The available quantity is '+number.format(issue.available)+'. Request a change or check availability again.';
  return (chain?chain+' · ':'')+message;
}

let releaseDesignPreview=()=>{};
function draw(){
  const wasOpen=Boolean(content.querySelector('.customer-design')?.open);
  releaseDesignPreview();releaseDesignPreview=()=>{};
  const a=dict[language], tag=language==='ar'?'ar-QA-u-nu-arab':'en-GB';
  document.documentElement.lang=language;
  document.documentElement.dir=language==='ar'?'rtl':'ltr';
  const homeLink=document.querySelector('[data-review-home]');
  homeLink.href='/'+language;
  homeLink.setAttribute('aria-label',language==='ar'?'صفحة دكان الرئيسية':'Dukaan home');
  const title=quote
    ? (quote.fresh?a.fresh:quote.revisionOf?a.revised:a.title)
    : ({loading:a.title,expired:a.expiredTitle,withdrawn:language==='ar'?'سُحب عرض السعر':'Quote withdrawn'}[pageState]||a.unavailableTitle);
  document.title=title+' | '+(language==='ar'?'دكان':'Dukaan');
  document.getElementById('language').textContent=language==='en'?'العربية':'English';
  if (!quote) {
    if (pageState==='loading') {content.textContent=a.loading;return;}
    const message=pageState==='withdrawn'?(language==='ar'?'سُحب هذا العرض. تواصل مع الاستوديو إذا كنت ترغب في عرض جديد.':'This offer has been withdrawn. Contact the studio if you would like a new quote.'):pageState==='expired'?a.expired:pageState==='unavailable'?a.unavailable:a.error;
    content.innerHTML=`<article class="panel quote-unavailable"><div class="heading"><h1>${title}</h1></div><p class="muted" role="status">${message}</p></article>`;
    return;
  }
  const number=new Intl.NumberFormat(tag), currency=new Intl.NumberFormat(tag,{style:'currency',currency:'QAR',currencyDisplay:language==='ar'?'symbol':'code'});
  const money=minor=>currency.format(minor/100);
  const date=value=>new Intl.DateTimeFormat(tag,{calendar:'gregory',timeZone:typeof value==='string'?'UTC':'Asia/Qatar',year:'numeric',month:'short',day:'numeric'}).format(new Date(typeof value==='string'?value+'T00:00:00Z':value));
  const expiry=new Intl.DateTimeFormat(tag,{calendar:'gregory',timeZone:'Asia/Qatar',dateStyle:'medium',timeStyle:'short'}).format(quote.expiresAt);
  const subtotal=quote.items.reduce((n,item)=>n+itemMinor(item),0),delivery=Number(quote.deliveryMinor)||0;
  const rows=quote.items.map(item=>`<tr role="row"><td role="cell">${esc(item.labels?.[language]||item.description)}</td>
    <td role="cell"><span class="q-cell-label" aria-hidden="true">${a.quantity}</span>${number.format(item.quantity)}</td>
    <td role="cell"><span class="q-cell-label" aria-hidden="true">${a.price}</span><bdi>${money(Math.round(Number(item.price)*100))}</bdi></td>
    <td role="cell"><span class="q-cell-label" aria-hidden="true">${a.line}</span><bdi>${money(itemMinor(item))}</bdi></td></tr>`).join('');
  const decision=quote.decisionPending?(language==='ar'?'يتحقّق الفريق من إرسال عرض آخر لهذا الطلب. حدّث الحالة قبل الرد.':'The team is checking another offer for this enquiry. Refresh its status before responding.'):
    {accepted:quote.respondedBy==='staff'?(language==='ar'?'سجّل الفريق موافقتك على هذا العرض.':'The team recorded your approval of this quote.'):a.approved,declined:a.declined,changes_requested:a.requestSent,superseded:a.superseded}[quote.status];
  const note=quote.changeRequest||quote.previousChangeRequest;
  const ar=language==='ar',issue=quote.stockIssue;
  const necklaces=(quote.necklaceUnits||[]).map(d=>`<li><span><strong dir="auto">${esc(d.name)}</strong> <small>${esc(d.labels[ar?1:0])}</small></span><bdi>× ${number.format(d.quantity)}</bdi></li>`).join('');
  content.innerHTML=`<article class="panel"><div class="heading"><div><h1>${title}</h1><p class="muted">${a.hello} <strong>${esc(quote.name)}</strong><br>
    ${a.created} · ${date(quote.createdAt)}<br>${a.valid} · ${quote.validUntil?date(quote.validUntil):a.notSet}<br>${a.expires} · ${expiry}</p>
    <p class="ref muted">${a.ref} · <bdi>${esc(quote.reference)}</bdi>${quote.revisionOf?`<br>${a.previous} · <bdi>${esc(quote.revisionOf)}</bdi>`:''}</p></div></div>
    ${quote.serviceBrief||quote.catalogue?`<div class="tide-quote-brief"><strong>${tideCopy[language].sample}</strong>${quoteScopeMarkup(quote.serviceBrief||quote.catalogue,language)}${previewableDesign(quote.serviceBrief)?`<details class="customer-design"${wasOpen?' open':''}><summary>${language==='ar'?'معاينة التصميم':'Preview your design'}</summary>${designPreview(quote.serviceBrief,language)}</details>`:''}${quote.hasDesignFile?`<button type="button" id="download-design" class="secondary">${language==='ar'?'تنزيل ملف التصميم':'Download design file'}</button><span id="design-download-status" role="status"></span>`:''}</div>`:''}
    ${necklaces?`<section class="quote-chain-units" data-quoted-necklaces><h2>${ar?'عدد القلائد في العرض':'Necklaces in this quote'}</h2><ul>${necklaces}</ul></section>`:''}
    <div class="table-wrap"><table class="q-lines" role="table"><thead role="rowgroup"><tr role="row"><th scope="col">${a.description}</th><th scope="col">${a.quantity}</th><th scope="col">${a.price}</th><th scope="col">${a.line}</th></tr></thead><tbody role="rowgroup">${rows}</tbody></table></div>
    <div class="totals"><div><span>${a.subtotal}</span><bdi>${money(subtotal)}</bdi></div><div><span>${a.delivery}</span><bdi>${money(delivery)}</bdi></div>
    <div class="total"><span>${a.total}</span><bdi>${money(subtotal+delivery)}</bdi></div></div>
    ${quote.terms?`<h2>${a.terms}</h2><p class="terms muted" dir="auto">${esc(quote.terms)}</p>`:''}<p class="muted">${a.business}</p>
    ${note?`<section class="quote-change-note"><h2>${a.requestHeading}</h2><p dir="auto">${esc(note)}</p></section>`:''}
    ${quote.status==='accepted'&&(quote.payment||quote.methods?.tap||quote.methods?.beneficiary)?dukaanPaymentPanel(quote.methods,quote.payment?.method,quote.payment?.captured_at,language,esc):''}
    ${quote.production?`<section class="pj-card"><h2>${quote.production.order?(language==='ar'?'إنتاج طلب المتجر':'Order production'):(language==='ar'?'إنتاج طلب الطباعة':'Print production')}</h2>${printProgress(quote.production,language)}<a id="print-tracking-link" href="print-status.html?lang=${language}#${esc(quote.reference)}/${esc(quote.production.key)}">${language==='ar'?'فتح رابط تتبّع الإنتاج':'Open production tracking'}</a><p>${language==='ar'?'احتفظ برابط التتبّع لمراجعة الحالة بعد انتهاء صلاحية رابط عرض السعر.':'Save the tracking link to check progress after the quote link expires.'}</p></section>`:''}
    <div class="notice" role="status" ${issue?'data-quote-stock-issue':''}>${esc(decision||quoteStockNotice(issue,number)||a.review)}</div>${decision?'':`<div class="actions"><button class="primary" id="approve" ${issue?'disabled':''}>${a.approve}</button>
    <button class="secondary" id="request-changes">${a.requestChanges}</button><button class="secondary" id="decline">${a.decline}</button>${issue?`<button class="secondary" type="button" id="refresh-stock">${ar?'تحقّق من التوافر':'Check availability'}</button>`:''}</div><div id="confirm"></div>`}</article>`;
  for(const form of content.querySelectorAll('[data-write=checkout]'))form.onsubmit=async event=>{
    event.preventDefault();
    const button=form.querySelector('button'),message=form.querySelector('[role=status]');
    button.disabled=true;
    try{
      const result=await (await quoteRequest('checkout',{...Object.fromEntries(new FormData(form)),settingsRevision:Number(form.elements.settingsRevision.value)})).json();
      if(result.url){location.assign(result.url);return;}
      useQuote(await quoteAction('view'));draw();
    }catch{message.textContent=ar?'تعذر التحقق. راجع المرجع وحالة الدفع قبل المحاولة مجدداً.':'Check the transfer reference and payment status before retrying.';}
    finally{button.disabled=false;}
  };
  const preview=content.querySelector('.customer-design');
  if (preview) {
    let showing=false;
    const refresh=()=>{
      if (!preview.isConnected || showing===preview.open) return;
      showing=preview.open;
      releaseDesignPreview();releaseDesignPreview=()=>{};
      if (preview.open) releaseDesignPreview=mountDesignPreview(preview.querySelector('[data-design-preview]'),quote.serviceBrief.scope,language,
        async line=>(quote.hasDesignFile||quote.serviceBrief?.service==='storefront')?(await quoteRequest('design-file',undefined,line)).blob():null,quote.serviceBrief.necklaceProduct);
    };
    preview.ontoggle=refresh;
    if (preview.open) refresh();
  }
  const download=document.getElementById('download-design');
  if (download) download.onclick=async()=>{
    download.disabled=true;
    const current=token;
    try {
      const response=await quoteRequest('design-file'),url=URL.createObjectURL(await response.blob());
      const link=document.createElement('a');
      link.href=url;link.download=quote.serviceBrief.scope.designFile;document.body.append(link);link.click();link.remove();
      setTimeout(()=>URL.revokeObjectURL(url),60000);
    } catch (error) {
      if (token!==current) return;
      if (error.status===410) {closeExpiredQuote(error.quoteState);return;}
      const status=document.getElementById('design-download-status');
      if (status) status.textContent=language==='ar'?'تعذّر تنزيل الملف. يُرجى المحاولة مجدداً.':'The file could not be downloaded. Please try again.';
    } finally { download.disabled=false; }
  };
  if(quote.decisionPending){
    const refresh=document.createElement('button');refresh.type='button';refresh.className='secondary';refresh.id='refresh-offer';
    refresh.textContent=ar?'تحديث حالة العرض':'Refresh quote status';refresh.onclick=openQuote;
    content.querySelector('.notice').after(refresh);
  }
  if (decision) return;
  document.getElementById('approve').onclick=()=>confirmChoice('approve');
  document.getElementById('decline').onclick=()=>confirmChoice('decline');
  document.getElementById('request-changes').onclick=()=>confirmChoice('request-changes');
  const refresh=document.getElementById('refresh-stock');
  if(refresh)refresh.onclick=async()=>{
    const current=token;refresh.disabled=true;
    try{
      const latest=await quoteAction('view');
      if(token===current){useQuote(latest);pending=null;draw();}
    }catch(error){if(token===current){if(error.status===410)closeExpiredQuote(error.quoteState);else refresh.disabled=false;}}
  };
  if (pending) confirmChoice(pending,false);
}

function confirmChoice(action,focus=true){
  const a=dict[language],box=document.getElementById('confirm'),requesting=action==='request-changes';
  if(action==='approve' && quote.stockIssue)return;
  pending=action;
  for (const id of ['approve','decline','request-changes']) document.getElementById(id).disabled=responding||(id==='approve'&&!!quote.stockIssue);
  const buttonText=requesting?a.sendRequest:action==='approve'?a.confirmApprove:a.confirmDecline;
  box.innerHTML=`<form class="confirm" novalidate>${requesting?`<label for="change-note">${a.requestLabel}</label>
    <textarea id="change-note" dir="auto" required maxlength="2000" aria-describedby="response-error" ${responding?'disabled':''}></textarea>`:`<p>${a.confirmText}</p>`}
    <div class="actions"><button class="primary" type="submit" id="confirm-action" ${responding?'disabled':''}>${buttonText}</button>
    <button class="secondary" type="button" id="cancel-action" ${responding?'disabled':''}>${a.cancel}</button></div><p id="response-error" class="error" role="status"></p></form>`;
  const note=box.querySelector('textarea'),error=box.querySelector('#response-error');
  if (note) {
    note.value=changeNote;
    note.oninput=()=>{changeNote=note.value;note.removeAttribute('aria-invalid');error.textContent='';};
  }
  box.querySelector('#cancel-action').onclick=()=>{pending=null;box.replaceChildren();document.getElementById(action).focus();};
  if (focus) (note||box.querySelector('#confirm-action')).focus();
  box.querySelector('form').onsubmit=async event=>{
    event.preventDefault();
    if (responding) return;
    if (note) {
      changeNote=note.value;
      if (!changeNote.trim() || changeNote.trim().length>2000) {
        note.setAttribute('aria-invalid','true');error.textContent=a.noteError;note.focus();return;
      }
    }
    const current=token;
    responding=true;confirmChoice(action,false);
    try {
      const result=await quoteAction(action,requesting?changeNote.trim():undefined);
      if (token!==current) return;
      useQuote(result);pending=null;changeNote='';
      if(action==='approve' && result.necklaceUnits?.length){
        try{localStorage.setItem('dukaan-catalogue-update',crypto.randomUUID());}catch{}
        window.dispatchEvent(new Event('dukaan-catalogue-changed'));
      }
    } catch (error) {
      if (token!==current) return;
      if (error.status===410) {closeExpiredQuote(error.quoteState);return;}
      if(error.stockIssue){quote.stockIssue=error.stockIssue;pending=null;}
      // Another tab may already have recorded a response to this version.
      try {
        const latest=await quoteAction('view');
        if(token===current && (latest.status!=='sent'||latest.stockIssue||latest.decisionPending||error.stockIssue)){useQuote(latest);pending=null;if(latest.status!=='sent')changeNote='';}
      } catch (error) {if (token===current && error.status===410) closeExpiredQuote(error.quoteState);}
    } finally {
      if (token===current) {
        responding=false;draw();
        const message=document.getElementById('response-error');
        if (message) message.textContent=dict[language].error;
      }
    }
  };
}
document.getElementById('language').onclick=()=>{language=language==='en'?'ar':'en';draw();};
async function openQuote() {
  const fragment=location.hash.slice(1);
  if (fragment) {
    token=/^[a-f0-9]{64}$/.test(fragment)?fragment:'';
    if (token) sessionStorage.setItem('quote-access-token',token);
    else sessionStorage.removeItem('quote-access-token');
    history.replaceState(null,'',location.pathname+location.search);
  } else token=sessionStorage.getItem('quote-access-token')||'';
  const current=token;
  releaseDesignPreview();releaseDesignPreview=()=>{};
  clearTimeout(expiryTimer);pageState='loading';quote=null;pending=null;responding=false;changeNote='';
  content.textContent=dict[language].loading;
  try {
    const result=await quoteAction('view');
    if (token!==current) return;
    language=result.language==='ar'?'ar':'en';useQuote(result);
  } catch (error) {
    if (token!==current) return;
    if (error.status===410) {pageState=error.quoteState;language=error.quoteLanguage==='ar'?'ar':'en';}
    else pageState=[404,409].includes(error.status)?'unavailable':'error';
  }
  if (token===current) draw();
}
window.addEventListener('hashchange',openQuote);
openQuote();
