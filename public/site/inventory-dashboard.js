const staffChainInventory=(()=>{
  const endpoint='/api/admin/inventory',channel='dukaan-inventory-notices',journalKey='dukaan-inventory-restock-v1';
  const names={
    all:['All stock','كل المخزون'],attention:['Needs attention','بحاجة إلى متابعة'],low:['Low stock','مخزون منخفض'],
    sold_out:['Sold out','نفد المخزون'],healthy:['In stock','مخزون كافٍ'],paused:['Paused','موقوف مؤقتاً'],
    archived:['Past combinations','التركيبات السابقة']
  };
  const errors={
    invalid_field:['Check the entered value and try again.','راجع القيمة المدخلة ثم حاول مجدداً.'],
    threshold_conflict:['The threshold changed. Review the current value before saving your edit.','تغيّر حدّ التنبيه. راجع القيمة الحالية قبل حفظ تعديلك.'],
    stock_limit:['This addition exceeds the stock limit. Enter fewer pieces.','تتجاوز هذه الإضافة الحد الأقصى للمخزون. أدخل كمية أصغر.'],
    not_found:['This combination is no longer tracked.','لم تعد هذه التركيبة ضمن المخزون المتابَع.'],
    request_conflict:['This restock reference belongs to another update. Review the current stock before trying again.','يرتبط مرجع التوريد هذا بتحديث آخر. راجع المخزون الحالي قبل المحاولة مجدداً.'],
    number:['Enter a whole number from 0 to 1,000,000, or leave the field blank.','أدخل عدداً صحيحاً بين ٠ و١٬٠٠٠٬٠٠٠ أو اترك الحقل فارغاً.'],
    add:['Enter a whole number of pieces from 1 to 1,000,000.','أدخل عدداً صحيحاً من القطع بين ١ و١٬٠٠٠٬٠٠٠.'],
    uncertain:['The restock is awaiting confirmation. Retry this restock to check the same request.','تنتظر عملية التوريد التأكيد. أعد محاولة هذه العملية للتحقق من الطلب نفسه.'],
    not_authorized:['Sign in with an authorised team account to open inventory.','سجّل الدخول بحساب فريق مخوّل لعرض المخزون.'],
    storage_unavailable:['Inventory is temporarily unavailable. Refresh to try again.','المخزون غير متاح مؤقتاً. حدّث الصفحة للمحاولة مجدداً.'],
    threshold_saved:['Alert threshold saved.','حُفظ حدّ التنبيه.'],restocked:['Restock confirmed.','تم تأكيد إضافة المخزون.'],
    read:['Notification marked as read.','تم تمييز الإشعار كمقروء.']
  };
  const mail={
    pending:['Email queued','البريد في قائمة الانتظار'],sending:['Sending email','جارٍ إرسال البريد'],
    uncertain:['Email delivery unconfirmed','تسليم البريد غير مؤكّد'],failed:['Email delivery failed','تعذّر تسليم البريد'],
    sent:['Email sent','أُرسل البريد']
  };
  const tr=(en,ar)=>studioText(en,ar);
  const pair=v=>Array.isArray(v)?(v[lang==='ar'?1:0]||v[0]||''):'';
  const locale=()=>lang==='ar'?'ar-QA-u-nu-arab':'en-QA';
  const num=(x,group=true)=>new Intl.NumberFormat(locale(),{useGrouping:group}).format(x);
  const identity=(sku,key)=>JSON.stringify([String(sku).toLowerCase(),key]);
  const stockLimit=ServiceQuotes.chainStockLimit;
  const numberInput=value=>{
    const text=shopDigits(value);
    if(!/^\d+$/.test(text))return null;
    const n=Number(text);
    return Number.isSafeInteger(n)&&n<=stockLimit?n:null;
  };
  const appearance=row=>[
    row.length?num(Number(row.length))+' '+tr('cm','سم'):'',
    pair(ServiceQuotes.metalColours[row.metal]),pair(ServiceQuotes.necklaceFinishes[row.finish])
  ].filter(Boolean).join(' · ');
  const view={state:'all',q:'',page:0,noticePage:0,sku:'',key:''};
  const movementNames=ServiceQuotes.chainMovementNames;
  const csvMessages={
    preparing:['Preparing CSV…','جارٍ تجهيز ملف CSV…'],started:['CSV download started.','بدأ تنزيل ملف CSV.'],
    cancelled:['CSV download cancelled.','أُلغي تنزيل ملف CSV.'],denied:errors.not_authorized,
    changed:['The catalogue changed during export. Download again to use its current details.','تغيّر الكتالوج أثناء التصدير. أعد التنزيل لاستخدام تفاصيله الحالية.'],
    failed:['The CSV could not be downloaded. Please try again.','تعذّر تنزيل ملف CSV. حاول مجدداً.']
  };
  let historySelection=null;
  let historyExportLanguage='auto';
  const emptyHistoryFilters=()=>({from:'',to:'',kind:'all'});
  const sameHistoryFilters=(a,b)=>a.from===b.from&&a.to===b.to&&a.kind===b.kind;
  function historyParams(state){
    const {from,to,kind}=state.applied;
    return {view:'history',sku:state.row.sku,key:state.row.key,...(from?{from}:{}),...(to?{to}:{}),...(kind==='all'?{}:{kind})};
  }
  const drafts=new Map(),pending=new Map(),working=new Set(),reading=new Set();
  // Use the last successful write even if one browser storage surface becomes unavailable.
  let journal=history.state?.[journalKey]||{version:0,items:[]};
  try{
    const session=JSON.parse(sessionStorage.getItem(journalKey)||'null');
    if(session&&Number.isSafeInteger(session.version)&&session.version>=journal.version)journal=session;
  }catch{}
  let journalVersion=Number(journal.version)||0;
  if(Array.isArray(journal.items))for(const item of journal.items){
    if(typeof item?.sku==='string'&&typeof item.key==='string'&&Number.isSafeInteger(item.add)&&item.add>0&&item.add<=stockLimit&&typeof item.requestId==='string'){
      pending.set(identity(item.sku,item.key),item);
    }
  }
  function persist(){
    const values={version:++journalVersion,items:[...pending.values()]};
    // A reload after a lost response must repeat the exact request and quantity.
    try{sessionStorage.setItem(journalKey,JSON.stringify(values));}catch{}
    try{history.replaceState({...history.state,[journalKey]:values},'');}catch{}
  }
  function draftFor(id){
    if(!drafts.has(id))drafts.set(id,{open:false,add:'',threshold:null,feedback:'',conflict:false});
    return drafts.get(id);
  }
  function timestamp(ms){
    if(!Number.isFinite(ms))return '';
    const date=new Date(ms);
    return `<time datetime="${date.toISOString()}">${esc(new Intl.DateTimeFormat(locale(),{timeZone:'Asia/Qatar',dateStyle:'medium',timeStyle:'short'}).format(date))}</time>`;
  }
  let current;
  async function api(params,payload,signal){
    const init={cache:'no-store',credentials:'same-origin',signal};
    if(payload)Object.assign(init,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload)});
    const res=await fetch(endpoint+(params?'?'+new URLSearchParams(params):''),init);
    const body=await res.json().catch(()=>null);
    if(!res.ok)throw Object.assign(Error(body?.error||'storage_unavailable'),{status:res.status});
    if(!body)throw Error('storage_unavailable');
    return body;
  }
  const denied=e=>e.status===401||e.status===403;
  const textError=e=>pair(errors[denied(e)?'not_authorized':Object.hasOwn(errors,e.message)?e.message:'storage_unavailable']);
  function broadcast(catalogue){
    if(catalogue)window.dispatchEvent(new Event('dukaan-catalogue-changed'));
    else{
      window.dispatchEvent(new Event(channel));
      try{localStorage.setItem(channel,crypto.randomUUID());}catch{}
    }
  }
  function badge(node,count){
    if(!node)return;
    node.hidden=!Number.isSafeInteger(count)||count<1;
    node.dataset.count=String(count??'');
    node.textContent=count?num(count):'';
    const link=node.closest('a');
    if(link&&count)link.setAttribute('aria-label',tr('Chain inventory, '+num(count)+' unread alerts','مخزون السلاسل، التنبيهات غير المقروءة '+num(count)));
    else link?.removeAttribute('aria-label');
  }
  function watch(root,refresh){
    const visible=()=>{if(root.isConnected&&!document.hidden)refresh();};
    const storage=e=>{if(e.key===channel||e.key==='dukaan-catalogue-update')visible();};
    window.addEventListener('focus',visible);window.addEventListener(channel,visible);window.addEventListener('dukaan-catalogue-changed',visible);
    window.addEventListener('storage',storage);document.addEventListener('visibilitychange',visible);
    const timer=setInterval(visible,45000);
    return ()=>{clearInterval(timer);window.removeEventListener('focus',visible);window.removeEventListener(channel,visible);
      window.removeEventListener('dukaan-catalogue-changed',visible);window.removeEventListener('storage',storage);document.removeEventListener('visibilitychange',visible);};
  }
  function teamBadge(){
    const node=document.querySelector('[data-inventory-badge]');
    if(!node)return ()=>{};
    let active=true,loading=false,again=false;
    const controller=new AbortController();
    async function refresh(){
      if(loading){again=true;return;}
      loading=true;
      try{const data=await api({view:'summary'},null,controller.signal);
        if(active&&node.isConnected)badge(node,data.counts.unread);
      }catch(err){if(active&&denied(err))badge(node,null);}
      finally{loading=false;if(active&&again){again=false;refresh();}}
    }
    const cleanup=watch(node,refresh);refresh();
    return ()=>{active=false;controller.abort();cleanup();};
  }
  function pager(scope){
    return `<nav class="inv-pager" data-inventory-pager="${scope}" aria-label="${scope==='stock'?tr('Inventory pages','صفحات المخزون'):tr('Notification pages','صفحات الإشعارات')}" hidden>
      <button type="button" class="cat-page-button" data-inventory-prev="${scope}">${tr('Previous','السابق')}</button>
      <span data-inventory-page="${scope}"></span><button type="button" class="cat-page-button" data-inventory-next="${scope}">${tr('Next','التالي')}</button></nav>`;
  }
  function page(){
    return `<main class="cat-page inv-page">${studioNavigation('#/admin',tr('Team workspace','مساحة الفريق'))}
      <div class="cat-wrap" data-inventory-dashboard>${teamNavigation('inventory')}
        <header class="cat-heading inv-heading"><h1>${tr('Chain inventory','مخزون السلاسل')}</h1>
          <div class="inv-head-actions"><a class="cat-button cat-primary" href="#/admin/inventory/report" data-inventory-report-link>${tr('Stock report','تقرير المخزون')}</a>
            <button class="cat-button" type="button" data-inventory-restock-export>${tr("Restock worksheet (CSV)","ورقة إعادة التخزين (CSV)")}</button>
            <button class="cat-button" type="button" data-inventory-refresh>${tr('Refresh','تحديث')}</button>
          <button class="cat-button" type="button" data-inventory-jump aria-controls="inventory-notices" hidden>${tr('Stock alerts','تنبيهات المخزون')} <span data-inventory-unread></span></button></div></header>
        <p class="inv-feedback" data-inventory-status role="status">${tr('Loading inventory…','جارٍ تحميل المخزون…')}</p>
        <div data-inventory-access hidden><a class="cat-text-link" href="/signin-with-chatgpt?return_to=%2Fsite%2F%23%2Fadmin%2Finventory">${tr('Sign in with a team account','تسجيل الدخول بحساب الفريق')}</a></div>
        <div data-inventory-work hidden>
          <div data-inventory-csv></div>
          <section class="cat-panel inv-panel" aria-labelledby="inventory-stock-title">
            <div class="inv-tools"><h2 id="inventory-stock-title" tabindex="-1">${tr('Tracked combinations','تركيبات السلاسل المتابَعة')}</h2>
              <label class="inv-search">${tr('Search stock','ابحث في المخزون')}<input type="search" data-inventory-search maxlength="120" placeholder="${tr('Product, SKU or chain','المنتج أو رمزه أو السلسلة')}" dir="auto"></label></div>
            <div class="inv-filters" role="group" aria-label="${tr('Filter inventory','تصفية المخزون')}">
              ${Object.entries(names).map(([key,label])=>`<button class="cat-button" type="button" data-inventory-filter="${key}" aria-pressed="false">${esc(pair(label))} <span data-inventory-count="${key}"></span></button>`).join('')}</div>
            <div class="inv-selection" data-inventory-selection hidden><bdi data-inventory-selected-sku></bdi><button class="cat-text-link" type="button" data-inventory-reset>${tr('Show all stock','عرض كل المخزون')}</button></div>
            <section class="inv-retries" data-inventory-retries aria-labelledby="inventory-awaiting-title" hidden><h3 id="inventory-awaiting-title">${tr('Restocks awaiting confirmation','توريدات بانتظار التأكيد')}</h3><div data-inventory-retry-list></div></section>
            <section class="inv-history" id="inventory-history" data-inventory-history aria-labelledby="inventory-history-heading" hidden>
              <header><div><h3 id="inventory-history-heading" tabindex="-1">${tr('Stock history','سجلّ المخزون')}</h3>
                <p class="inv-history-item"><bdi data-history-product dir="auto"></bdi> · <bdi data-history-chain dir="auto"></bdi> · <bdi data-history-sku dir="ltr"></bdi></p>
                <p class="inv-history-spec" data-history-spec></p></div>
                <button type="button" class="cat-button" data-inventory-history-close>${tr('Close history','إغلاق السجلّ')}</button></header>
              <form class="inv-hfilters" data-inventory-history-filters novalidate>
                <fieldset><legend>${tr('Filter movements','تصفية حركات المخزون')}</legend><div class="inv-hfilter-fields">
                  <label>${tr('From date','من تاريخ')}<input type="date" data-inventory-history-from min="0001-01-01" max="9999-12-31" aria-describedby="inventory-filter-hint inventory-filter-feedback"></label>
                  <label>${tr('To date','إلى تاريخ')}<input type="date" data-inventory-history-to min="0001-01-01" max="9999-12-31" aria-describedby="inventory-filter-hint inventory-filter-feedback"></label>
                  <label>${tr('Movement type','نوع الحركة')}<select data-inventory-history-kind><option value="all">${tr('All movements','كل الحركات')}</option>
                    ${Object.entries(movementNames).map(([key,label])=>`<option value="${key}">${esc(pair(label))}</option>`).join('')}</select></label></div></fieldset>
                <div class="inv-hfilter-bottom"><small id="inventory-filter-hint">${tr('Dates include the full day in Qatar.','تشمل التواريخ اليوم كاملاً بتوقيت قطر.')}</small>
                  <div><button type="submit" class="cat-button" data-inventory-history-apply>${tr('Apply filters','تطبيق التصفية')}</button>
                  <button type="button" class="cat-text-link" data-inventory-history-clear>${tr('Clear filters','مسح التصفية')}</button></div></div>
                <p class="inv-history-status" id="inventory-filter-feedback" data-inventory-history-filter-status role="status"></p>
              </form>
              <p class="inv-history-legacy" data-inventory-history-legacy hidden>${tr('Earlier stock records may be incomplete.','قد تكون سجلات المخزون السابقة غير مكتملة.')}</p>
              <div class="inv-history-scroll" data-inventory-history-scroll role="region" aria-label="${tr('Stock movements, newest first','حركات المخزون، من الأحدث إلى الأقدم')}" tabindex="0" hidden>
                <ol data-inventory-history-entries></ol></div>
              <p class="inv-history-status" data-inventory-history-status role="status"></p><div class="inv-history-foot">
                <small>${tr('Times are shown in Qatar time.','تُعرض الأوقات بتوقيت قطر.')}</small>
                <button type="button" class="cat-button" data-inventory-history-retry hidden>${tr('Retry history','إعادة تحميل السجلّ')}</button>
                <button type="button" class="cat-button" data-inventory-history-more hidden>${tr('Load older entries','تحميل الحركات الأقدم')}</button></div>
              <div class="inv-hdownload" data-inventory-export-controls><label>${tr('CSV language','لغة ملف CSV')}
                <select data-inventory-export-language><option value="auto">${tr('Dashboard language (English)','لغة اللوحة (العربية)')}</option>
                  <option value="en" lang="en">English</option><option value="ar" lang="ar">العربية</option></select></label>
                <button type="button" class="cat-button" data-inventory-export>${tr('Download CSV','تنزيل ملف CSV')}</button>
                <button type="button" class="cat-text-link" data-inventory-export-cancel hidden>${tr('Cancel download','إلغاء التنزيل')}</button>
                <p class="inv-history-status" data-inventory-export-status role="status"></p></div>
            </section>
            <div class="inv-rows" data-inventory-rows></div><p class="inv-empty" data-inventory-empty hidden></p>${pager('stock')}
          </section>
          <section class="cat-panel inv-panel" id="inventory-notices" aria-labelledby="inventory-notice-title">
            <header class="inv-notice-head"><h2 id="inventory-notice-title" tabindex="-1">${tr('Stock alert history','سجل تنبيهات المخزون')}</h2><p data-inventory-channel></p></header>
            <div class="inv-notices" data-inventory-notices></div><p class="inv-empty" data-inventory-notices-empty hidden>${tr('No stock alerts yet.','لا توجد تنبيهات مخزون حتى الآن.')}</p>${pager('notices')}
          </section>
        </div>
      </div>${footer()}</main>`;
  }
  function rowElement(){
    const card=document.createElement('article');
    card.className='inv-row';card.setAttribute('data-inventory-row','');
    card.innerHTML=`<div class="inv-row-main"><div class="inv-row-info">
      <div class="inv-product"><bdi data-inventory-product dir="auto"></bdi> <bdi class="inv-sku" data-inventory-sku dir="ltr"></bdi></div>
      <h3 data-inventory-chain dir="auto"></h3><span class="inv-spec" data-inventory-spec></span></div>
      <dl class="inv-measures"><div><dt>${tr('Available','الكمية المتاحة')}</dt><dd data-inventory-quantity></dd></div>
        <div><dt>${tr('Low-stock threshold','حدّ انخفاض المخزون')}</dt><dd data-inventory-current-threshold></dd></div></dl>
      <span class="inv-state" data-inventory-state></span></div>
      <div class="inv-row-actions"><button type="button" class="cat-text-link" data-inventory-history-toggle aria-expanded="false" aria-controls="inventory-history">${tr('Stock history','سجلّ المخزون')}</button>
      <details class="inv-controls"><summary data-inventory-manage>${tr('Manage stock','إدارة المخزون')}</summary>
        <div class="inv-forms"><form data-inventory-threshold-form><label>${tr('Alert when stock reaches','أرسل تنبيهاً عندما يبلغ المخزون')}
          <input type="text" inputmode="numeric" maxlength="9" data-inventory-threshold autocomplete="off"></label>
          <small>${tr('Leave blank for sold-out alerts only.','اتركه فارغاً لتنبيهات نفاد المخزون فقط.')}</small>
          <button class="cat-button" type="submit" data-inventory-save>${tr('Save threshold','حفظ الحدّ')}</button></form>
        <form data-inventory-restock-form><label>${tr('Pieces to add','الكمية المراد إضافتها')}
          <input type="text" inputmode="numeric" maxlength="9" data-inventory-add autocomplete="off" required></label>
          <button class="cat-button cat-primary" type="submit" data-inventory-restock>${tr('Add stock','إضافة مخزون')}</button></form></div>
      </details></div><p class="inv-feedback" data-inventory-row-status role="status" hidden></p>`;
    return card;
  }
  function showText(node,value){if(node.textContent!==value)node.textContent=value;}
  function refreshRow(node,row){
    const id=identity(row.sku,row.key),draft=draftFor(id),intent=pending.get(id);
    node.dataset.sku=row.sku;node.dataset.key=row.key;node.dataset.state=row.state;
    const el=sel=>node.querySelector(sel);
    showText(el('[data-inventory-product]'),pair(row.product));showText(el('[data-inventory-sku]'),row.sku);
    showText(el('[data-inventory-chain]'),pair(row.chain));showText(el('[data-inventory-spec]'),appearance(row));
    const archived=row.state==='archived';
    el('[data-inventory-history-toggle]').setAttribute('aria-expanded',String(historySelection?.id===id));
    el('.inv-measures').hidden=archived;el('details').hidden=archived;
    showText(el('[data-inventory-quantity]'),archived?'':num(row.quantity));el('[data-inventory-quantity]').dataset.value=archived?'':row.quantity;
    showText(el('[data-inventory-current-threshold]'),row.threshold==null?tr('Off','معطّل'):num(row.threshold));
    showText(el('[data-inventory-state]'),archived?tr('Archived','مؤرشفة'):pair(names[row.state]));
    if(archived){el('[data-inventory-row-status]').hidden=true;return;}
    if(!node.hasAttribute('data-initialized')){el('details').open=draft.open;node.dataset.initialized='';}
    else draft.open=el('details').open;
    const threshold=el('[data-inventory-threshold]'),add=el('[data-inventory-add]');
    const thresholdText=draft.threshold?draft.threshold.value:row.threshold==null?'':num(row.threshold,false);
    if(threshold.value!==thresholdText)threshold.value=thresholdText;
    const amount=intent?num(intent.add,false):draft.add;
    if(add.value!==amount)add.value=amount;
    const adjusting=working.has('threshold'+id),restocking=working.has('restock'+id);
    const thresholdN=threshold.value.trim()?numberInput(threshold.value):null;
    const changed=!!draft.threshold&&(thresholdN!==row.threshold||!!threshold.value.trim()&&thresholdN===null);
    threshold.readOnly=adjusting;el('[data-inventory-save]').disabled=adjusting||!changed;
    add.readOnly=!!intent||restocking;el('[data-inventory-restock]').disabled=restocking||!add.value.trim();
    showText(el('[data-inventory-restock]'),restocking?tr('Updating…','جارٍ التحديث…'):intent?tr('Retry restock','إعادة محاولة التوريد'):tr('Add stock','إضافة مخزون'));
    const feedback=el('[data-inventory-row-status]'),code=intent&&!restocking?'uncertain':draft.feedback;
    const message=pair(errors[code]);showText(feedback,message);feedback.hidden=!message;
    feedback.dataset.severity=code==='restocked'||code==='threshold_saved'?'success':'warning';
  }
  function movementMarkup(entry){
    const delta=entry.change,balance=entry.balance,bookend=entry.kind==='opening'||entry.kind==='tracking_ended';
    const deltaText=delta===null?(bookend?tr('Not applicable','لا ينطبق'):tr('Unknown','غير معروف')):
      new Intl.NumberFormat(locale(),{signDisplay:'exceptZero'}).format(delta);
    const balanceText=balance===null?(entry.kind==='tracking_ended'?tr('Untracked','غير متابَع'):tr('Unknown','غير معروف')):num(balance);
    const quote=typeof entry.quoteId==='string'&&entry.quoteId;
    const enquiry=typeof entry.enquiryId==='string'&&entry.enquiryId;
    return `<div class="inv-movement-main"><strong>${esc(pair(movementNames[entry.kind]))}</strong>${timestamp(entry.occurredAt)}
      ${quote||enquiry?`<div class="inv-movement-links">${quote?`<span>${tr('Quote','عرض السعر')} <bdi data-inventory-quote dir="ltr">${esc(quote)}</bdi></span>`:''}
        ${enquiry?`<a class="cat-text-link" data-inventory-enquiry href="#/admin/enquiry/${encodeURIComponent(enquiry)}">${tr('View enquiry','عرض الاستفسار')}</a>`:''}</div>`:''}</div>
      <dl><div><dt>${tr('Change in pieces','التغيّر في عدد القطع')}</dt><dd><bdi data-inventory-change data-value="${delta??''}" dir="${delta===null?'auto':'ltr'}">${esc(deltaText)}</bdi></dd></div>
      <div><dt>${tr('Balance after','الرصيد بعدها')}</dt><dd><bdi data-inventory-balance data-value="${balance??''}" dir="${balance===null?'auto':'ltr'}">${esc(balanceText)}</bdi></dd></div></dl>`;
  }
  function mountHistory(root){
    const panel=root.querySelector('[data-inventory-history]'),find=sel=>panel.querySelector(sel);
    const list=find('[data-inventory-history-entries]'),scroll=find('[data-inventory-history-scroll]'),elements=new Map();
    const retry=find('[data-inventory-history-retry]'),more=find('[data-inventory-history-more]'),status=find('[data-inventory-history-status]');
    const form=find('[data-inventory-history-filters]'),from=find('[data-inventory-history-from]'),to=find('[data-inventory-history-to]'),kind=find('[data-inventory-history-kind]');
    const csvLanguage=find('[data-inventory-export-language]'),exportButton=find('[data-inventory-export]'),cancelButton=find('[data-inventory-export-cancel]');
    let boundState,csvController;
    let controller,mode='',failure='',needsHead=false,alive=true;
    function buttons(){
      for(const control of root.querySelectorAll('[data-inventory-history-toggle]')){
        const row=control.closest('[data-inventory-row]');
        control.setAttribute('aria-expanded',String(historySelection?.id===identity(row.dataset.sku,row.dataset.key)));
      }
    }
    function stopList(){
      controller?.abort();controller=null;needsHead=false;mode='';failure='';
    }
    function stopCSV(message='cancelled'){
      if(!csvController)return;
      csvController.abort();csvController=null;
      if(historySelection)historySelection.exportStatus=message;
    }
    function clear(){
      stopList();stopCSV();boundState=null;
      list.replaceChildren();elements.clear();scroll.scrollTop=0;
    }
    function filterIssue(state){
      if(state.badFrom||state.badTo)return 'date';
      return state.draft.from&&state.draft.to&&state.draft.from>state.draft.to?'range':'';
    }
    function unapplied(state){return !!filterIssue(state)||!sameHistoryFilters(state.draft,state.applied);}
    function paintControls(state){
      if(boundState!==state){
        from.value=state.draft.from;to.value=state.draft.to;kind.value=state.draft.kind;
        csvLanguage.value=historyExportLanguage;boundState=state;
      }
      const issue=filterIssue(state),dirty=unapplied(state);
      from.setAttribute('aria-invalid',String(!!state.badFrom));
      to.setAttribute('aria-invalid',String(!!state.badTo||issue==='range'));
      const guidance=issue==='range'?tr('Choose an end date on or after the start date.','اختر تاريخ انتهاء يوافق تاريخ البدء أو يليه.'):
        issue==='date'?tr('Enter a complete date or clear the date field.','أدخل تاريخاً كاملاً أو امسح حقل التاريخ.'):
        dirty?tr('Apply your filters to view or download matching movements.','طبّق التصفية لعرض الحركات المطابقة أو تنزيلها.'):'';
      const feedback=find('[data-inventory-history-filter-status]');showText(feedback,guidance);feedback.dataset.severity=issue?'warning':'';
      find('[data-inventory-history-apply]').disabled=!!issue||!dirty;
      find('[data-inventory-history-clear]').disabled=!dirty&&sameHistoryFilters(state.applied,emptyHistoryFilters());
      exportButton.disabled=!!csvController||dirty||!state.loaded||failure==='denied';
      cancelButton.hidden=!csvController;
      const csvFeedback=find('[data-inventory-export-status]');
      showText(csvFeedback,pair(csvMessages[state.exportStatus]));csvFeedback.dataset.severity=['denied','changed','failed'].includes(state.exportStatus)?'warning':'';
    }
    function paint(){
      const state=historySelection;panel.hidden=!state;
      if(!state)return;
      const row=state.row;
      paintControls(state);
      const dirty=unapplied(state);
      showText(find('[data-history-product]'),pair(row.product));showText(find('[data-history-chain]'),pair(row.chain));
      showText(find('[data-history-sku]'),row.sku);showText(find('[data-history-spec]'),appearance(row));
      find('[data-inventory-history-legacy]').hidden=dirty||!state.partial;
      scroll.hidden=dirty||!state.entries.length;panel.setAttribute('aria-busy',String(!!mode));
      let next=list.firstElementChild;
      const present=new Set();
      for(const entry of state.entries){
        let item=elements.get(entry.id);
        if(!item){
          item=document.createElement('li');item.tabIndex=-1;item.dataset.inventoryHistoryEntry='';item.dataset.id=entry.id;item.dataset.kind=entry.kind;
          item.innerHTML=movementMarkup(entry);elements.set(entry.id,item);
        }
        present.add(entry.id);if(item!==next)list.insertBefore(item,next);next=item.nextElementSibling;
      }
      for(const [id,item] of elements)if(!present.has(id)){item.remove();elements.delete(id);}
      const text=dirty?'':failure==='denied'?pair(errors.not_authorized):failure?tr('Stock history could not be loaded.','تعذّر تحميل سجلّ المخزون.'):
        mode==='older'?tr('Loading older entries…','جارٍ تحميل الحركات الأقدم…'):!state.loaded?tr('Loading stock history…','جارٍ تحميل سجلّ المخزون…'):
        !state.entries.length?(sameHistoryFilters(state.applied,emptyHistoryFilters())?tr('No stock movements have been recorded.','لا توجد حركات مخزون مسجّلة.'):
          tr('No movements match these filters.','لا توجد حركات تطابق هذه التصفية.')):'';
      showText(status,text);status.dataset.severity=failure?'warning':'';
      retry.hidden=dirty||!failure;retry.disabled=!!mode;
      more.hidden=dirty||!state.before||failure==='older';more.disabled=!!mode;
    }
    function validEntry(e){
      return e&&typeof e.id==='string'&&Object.hasOwn(movementNames,e.kind)&&Number.isFinite(e.occurredAt)&&
        (e.change===null||Number.isSafeInteger(e.change))&&(e.balance===null||Number.isSafeInteger(e.balance));
    }
    async function load(older=false){
      const state=historySelection;
      if(!alive||!state||unapplied(state)||older&&!state.before)return;
      if(controller){if(!older)needsHead=true;return;}
      const focused=document.activeElement,restore=focused===retry||focused===more;
      let firstNew;
      const request=new AbortController();controller=request;
      mode=older?'older':'head';failure='';paint();
      try{
        const params=historyParams(state);
        if(older)params.before=state.before;
        const page=await api(params,null,request.signal);
        if(!alive||historySelection!==state||request.signal.aborted)return;
        if(identity(page.sku,page.key)!==state.id||!Array.isArray(page.entries)||!page.entries.every(validEntry)||
          page.nextBefore!==null&&typeof page.nextBefore!=='string')throw Error('history');
        const incoming=page.entries,previous=state.entries;
        const incomingIDs=new Set(incoming.map(e=>e.id));
        if(older){
          const known=new Set(previous.map(e=>e.id));
          const added=incoming.filter(e=>!known.has(e.id));firstNew=added[0]?.id;
          state.entries=previous.concat(added);state.before=page.nextBefore;state.expanded=true;
        }else if(state.expanded&&page.nextBefore&&previous.some(e=>incomingIDs.has(e.id))){
          // The older cursor still points below the already loaded, immutable entries.
          state.entries=incoming.concat(previous.filter(e=>!incomingIDs.has(e.id)));
        }else{
          // If entirely new pages appeared since the last refresh, restart at the new cursor
          // so the next older page cannot skip unseen movements.
          state.entries=incoming;state.before=page.nextBefore;state.expanded=false;
        }
        state.partial=page.legacyPartial===true;state.loaded=true;
      }catch(e){
        if(!alive||historySelection!==state||request.signal.aborted)return;
        failure=denied(e)?'denied':older?'older':'head';
        if(denied(e)){state.entries=[];state.before=null;state.partial=false;}
      }finally{
        if(controller===request){
          controller=null;mode='';paint();
          if(restore&&(document.activeElement===focused||document.activeElement===document.body)){
            const nextFocus=failure?retry:elements.get(firstNew)||(!more.hidden?more:find('#inventory-history-heading'));
            nextFocus.focus();
          }
          if(needsHead&&!failure){needsHead=false;load();}
          else needsHead=false;
        }
      }
    }
    function close(returnFocus=true){
      const id=historySelection?.id;historySelection=null;clear();paint();buttons();
      if(returnFocus){
        const row=[...root.querySelectorAll('[data-inventory-row]')].find(n=>identity(n.dataset.sku,n.dataset.key)===id);
        (row?.querySelector('[data-inventory-history-toggle]')||root.querySelector('#inventory-stock-title')).focus();
      }
    }
    function open(row){
      const id=identity(row.sku,row.key);
      if(historySelection?.id===id){close();return;}
      clear();historySelection={id,row,entries:[],before:null,loaded:false,expanded:false,partial:false,
        applied:emptyHistoryFilters(),draft:emptyHistoryFilters(),badFrom:false,badTo:false,exportStatus:''};
      paint();buttons();find('#inventory-history-heading').focus();load();
    }
    function captureDraft(){
      const state=historySelection;if(!state)return;
      const selection={from:from.value,to:to.value,kind:kind.value};
      const invalid=field=>field.validity.badInput||field.validity.rangeUnderflow||field.validity.rangeOverflow;
      const badFrom=invalid(from),badTo=invalid(to);
      if(sameHistoryFilters(state.draft,selection)&&state.badFrom===badFrom&&state.badTo===badTo)return;
      stopList();stopCSV();
      state.draft=selection;state.badFrom=badFrom;state.badTo=badTo;
      if(state.exportStatus!=='cancelled')state.exportStatus='';
      paint();
      if(!unapplied(state))load();
    }
    function applyFilters(reset=false){
      const state=historySelection;if(!state)return;
      if(!reset){
        captureDraft();
        if(filterIssue(state)){(state.badFrom?from:to).focus();return;}
      }
      clear();
      state.draft=reset?emptyHistoryFilters():{...state.draft};
      state.applied={...state.draft};state.badFrom=false;state.badTo=false;state.exportStatus='';
      state.entries=[];state.before=null;state.expanded=false;state.partial=false;state.loaded=false;
      paint();load();
    }
    function csvFilename(response){
      const match=/(?:^|;)\s*filename\s*=\s*(?:"([^"]+)"|([^;]+))/i.exec(response.headers.get('Content-Disposition')||'');
      const name=(match?.[1]||match?.[2]||'').trim();
      if(!/^[\x20-\x7e]+$/.test(name)||/[/\\:*?"<>|]/.test(name)||!(/\.csv$/i.test(name)))throw Error('filename');
      return name;
    }
    async function exportCSV(){
      const state=historySelection;
      if(csvController||!state||unapplied(state)||!state.loaded||failure==='denied')return;
      const request=new AbortController();csvController=request;
      const valid=()=>alive&&csvController===request&&historySelection===state&&!request.signal.aborted;
      const selectedLanguage=historyExportLanguage==='auto'?lang:historyExportLanguage;
      const params={...historyParams(state),format:'csv',part:'1',lang:selectedLanguage};
      const chunks=[],seen=new Set();let filename,revision,cursor;
      state.exportStatus='preparing';paintControls(state);
      try{
        do{
          const query=new URLSearchParams(params);
          if(cursor){query.set('before',cursor);query.set('revision',revision);}
          const response=await fetch(endpoint+'?'+query,{credentials:'same-origin',cache:'no-store',signal:request.signal,redirect:'error'});
          if(!valid())return;
          if(!response.ok)throw Object.assign(Error('export'),{status:response.status});
          if(!/^text\/csv(?:\s*;|$)/i.test(response.headers.get('Content-Type')||''))throw Error('csv');
          const currentRevision=response.headers.get('X-History-Revision');
          if(!chunks.length){
            filename=csvFilename(response);
            if(!/^\d+$/.test(currentRevision||''))throw Error('revision');
            revision=currentRevision;
          }else if(currentRevision!==null&&currentRevision!==revision)throw Object.assign(Error('revision'),{status:409});
          const bytes=await response.blob();
          if(!valid())return;
          chunks.push(bytes);
          cursor=response.headers.get('X-History-Next');
          if(cursor){if(seen.has(cursor))throw Error('cursor');seen.add(cursor);}
        }while(cursor);
        // Preserve the server's BOM, header and bytes. Expose a download only after the last part.
        const file=new Blob(chunks,{type:'text/csv;charset=utf-8'}),url=URL.createObjectURL(file);
        const link=document.createElement('a');link.href=url;link.download=filename;
        try{document.body.append(link);link.click();}
        finally{link.remove();setTimeout(()=>URL.revokeObjectURL(url),30000);}
        state.exportStatus='started';
      }catch(err){
        if(!valid())return;
        state.exportStatus=denied(err)?'denied':err.status===409?'changed':'failed';
        if(denied(err))current?.refresh();
      }finally{
        if(csvController===request){csvController=null;if(alive&&historySelection===state)paintControls(state);}
      }
    }
    form.addEventListener('input',captureDraft);
    form.addEventListener('change',captureDraft);
    form.addEventListener('submit',e=>{e.preventDefault();applyFilters();});
    csvLanguage.addEventListener('change',()=>{
      stopCSV();historyExportLanguage=csvLanguage.value;
      if(historySelection){if(historySelection.exportStatus!=='cancelled')historySelection.exportStatus='';paintControls(historySelection);}
    });
    panel.addEventListener('click',e=>{
      if(e.target.closest('[data-inventory-history-close]'))close();
      else if(e.target.closest('[data-inventory-history-clear]'))applyFilters(true);
      else if(e.target.closest('[data-inventory-export]')&&(e.detail<=1||historySelection?.exportStatus!=='started'))exportCSV();
      else if(e.target.closest('[data-inventory-export-cancel]')){stopCSV();if(historySelection)paintControls(historySelection);}
      else if(e.target.closest('[data-inventory-history-more]'))load(true);
      else if(e.target.closest('[data-inventory-history-retry]'))load(failure==='older');
    });
    panel.addEventListener('keydown',e=>{
      if(e.repeat&&e.target===exportButton&&['Enter',' '].includes(e.key))e.preventDefault();
      if(e.key==='Escape'){e.preventDefault();close();}
    });
    return {open,close,refresh(rows){if(historySelection){
      historySelection.row=rows.find(row=>identity(row.sku,row.key)===historySelection.id)||historySelection.row;
      paint();load();
    }},dispose(){alive=false;clear();}};
  }
  function noticeMarkup(item){
    const read=item.readAt!=null,notify=Object.hasOwn(names,item.kind)?pair(names[item.kind]):'';
    const quantity=num(item.quantity),threshold=item.threshold==null?'':num(item.threshold);
    return `<article class="inv-notice" data-inventory-notice data-id="${esc(item.id)}" data-kind="${esc(item.kind)}" data-read="${read}">
      <div class="inv-notice-facts"><div class="inv-notice-label"><span class="inv-state" data-state="${esc(item.kind)}">${esc(notify)}</span>
        <span class="inv-read-state">${read?tr('Read','مقروء'):tr('Unread','غير مقروء')}</span> ${timestamp(item.createdAt)}</div>
      <h3 tabindex="-1"><bdi dir="auto">${esc(pair(item.product))}</bdi> · <bdi dir="auto">${esc(pair(item.chain))}</bdi></h3>
      <p><bdi dir="ltr">${esc(item.sku)}</bdi> · ${esc(appearance(item))}</p>
      <p>${tr('Available when alerted','الكمية عند التنبيه')} <strong>${quantity}</strong>${threshold?` · ${tr('Threshold','الحدّ')} <strong>${threshold}</strong>`:''}</p></div>
      <div class="inv-notice-actions"><button class="cat-text-link" type="button" data-inventory-locate>${tr('View combination','عرض التركيبة')}</button>
        ${read?'':`<button class="cat-button" type="button" data-inventory-read ${reading.has(item.id)?'disabled':''}>${tr('Mark as read','تحديد كمقروء')}</button>`}
        ${(item.mailState==='sent'||current?.emailReady())&&Object.hasOwn(mail,item.mailState)?`<small>${esc(pair(mail[item.mailState]))}</small>`:''}</div></article>`;
  }
  function mount(){
    const root=document.querySelector('[data-inventory-dashboard]'),find=sel=>root.querySelector(sel);
    const list=find('[data-inventory-rows]'),noticeList=find('[data-inventory-notices]'),work=find('[data-inventory-work]'),status=find('[data-inventory-status]');
    const search=find('[data-inventory-search]'),rowNodes=new Map(),rowsById=new Map();
    const historyPanel=mountHistory(root);
    const disposeCsv=DukaanCsvImport.mount(find('[data-inventory-csv]'),'inventory',async()=>{broadcast(true);await refresh();});
    let alive=true,data=null,sequence=0,controller,searchTimer,noticeSignature='',retrySignature='',focusOn='',previousQuery='';
    current={refresh,paint,feedback,emailReady:()=>!!data?.emailReady};
    search.value=view.q;
    find('[data-inventory-restock-export]').onclick=async event=>{
      const button=event.currentTarget;button.disabled=true;feedback(tr('Preparing all active low-stock and sold-out combinations…','جارٍ إعداد كل التركيبات النشطة المنخفضة والنافدة…'));
      try{
        const result=await api({view:'restock'});if(!alive||!root.isConnected)return;
        if(!result.rows.length){feedback(tr('No active combinations need restocking.','لا توجد تركيبات نشطة تحتاج إلى إعادة تخزين.'));return;}
        const headers=['SKU','Product (English)','Product (Arabic)','Chain (English)','Chain (Arabic)','Length','Metal','Finish','Stock','Alert threshold','State','Minimum addition to exceed threshold','Quantity to order','Supplier','Notes'];
        DukaanOperations.download([headers,...result.rows.map(row=>[row.sku,...row.product,...row.chain,row.length,row.metal,row.finish,row.quantity,row.threshold,row.state,DukaanOperations.restockMinimum(row),'','',row.threshold===null?'Set an alert threshold before calculating a minimum':row.threshold>=1000000?'Review threshold: at the stock limit':'Minimum only; confirm your purchasing quantity'])],`fidukaan-restock-${DukaanOperations.today()}.csv`);
        feedback(tr('Worksheet downloaded for all active low-stock and sold-out combinations. Stock quantities have not changed.','تم تنزيل ورقة لكل التركيبات النشطة المنخفضة والنافدة. لم تتغير كميات المخزون.'));
      }catch(error){if(alive)feedback(error.message==='export_too_large'?tr('More than 5,000 combinations need attention. Use the stock report to export smaller groups.','تحتاج أكثر من ٥٬٠٠٠ تركيبة إلى المتابعة. استخدم تقرير المخزون لتصدير مجموعات أصغر.'):textError(error),true);}finally{button.disabled=false;}
    };
    function feedback(text,warning=false){showText(status,text);status.dataset.severity=warning?'warning':'success';}
    function pages(total,size){return Math.max(1,Math.ceil(total/size));}
    function showPager(name,page,count){
      find('[data-inventory-pager="'+name+'"]').hidden=count<2;
      showText(find('[data-inventory-page="'+name+'"]'),tr('Page ','الصفحة ')+num(page+1)+' / '+num(count));
      find('[data-inventory-prev="'+name+'"]').disabled=page<=0;
      find('[data-inventory-next="'+name+'"]').disabled=page+1>=count;
    }
    function paintRetries(){
      const waiting=[...pending.entries()].filter(([id])=>!working.has('restock'+id));
      const html=waiting.map(([,item])=>{
        const [style,length,metal,finish]=item.key.split('|'),known=rowsById.get(identity(item.sku,item.key));
        const spec=appearance({length,metal,finish});
        const styleName=known?pair(known.chain):pair(ServiceQuotes.chainStyles[style])||style;
        return `<div class="inv-retry"><span><bdi dir="ltr">${esc(item.sku)}</bdi> · <bdi dir="auto">${esc(styleName)}</bdi> · ${esc(spec)} · ${tr('Pieces to add','الكمية المراد إضافتها')} ${num(item.add)}</span>
          <button type="button" class="cat-button" data-inventory-retry="${esc(item.requestId)}">${tr('Retry restock','إعادة محاولة التوريد')}</button></div>`;
      }).join('');
      find('[data-inventory-retries]').hidden=!html;
      if(html!==retrySignature){find('[data-inventory-retry-list]').innerHTML=html;retrySignature=html;}
    }
    function paint(){
      if(!alive||!data)return;
      work.hidden=false;find('[data-inventory-access]').hidden=true;find('[data-inventory-jump]').hidden=false;
      const counts=data.counts,unread=find('[data-inventory-unread]');
      unread.dataset.count=counts.unread;
      showText(unread,tr(num(counts.unread)+' unread','غير المقروءة '+num(counts.unread)));
      badge(find('[data-inventory-badge]'),counts.unread);
      for(const button of root.querySelectorAll('[data-inventory-filter]')){
        const code=button.dataset.inventoryFilter;button.setAttribute('aria-pressed',String(view.state===code));
        button.hidden=code==='archived'&&!counts.archived;
        showText(button.querySelector('span'),num(counts[code]??0));
      }
      showText(find('#inventory-stock-title'),view.state==='archived'?tr('Past combinations','التركيبات السابقة'):tr('Tracked combinations','تركيبات السلاسل المتابَعة'));
      const targeted=!!view.sku;
      find('[data-inventory-selection]').hidden=!targeted;
      showText(find('[data-inventory-selected-sku]'),view.sku);
      rowsById.clear();
      const focused=document.activeElement,focusRow=focused?.closest('[data-inventory-row]');
      let next=list.firstElementChild;
      for(const row of data.rows){
        const id=identity(row.sku,row.key);rowsById.set(id,row);
        let node=rowNodes.get(id);
        if(!node){node=rowElement();rowNodes.set(id,node);}
        refreshRow(node,row);
        if(node!==next)list.insertBefore(node,next);
        next=node.nextElementSibling;
      }
      for(const [id,node] of rowNodes)if(!rowsById.has(id)){node.remove();rowNodes.delete(id);}
      const empty=find('[data-inventory-empty]');empty.hidden=!!data.rows.length;
      if(!data.rows.length)showText(empty,targeted?pair(errors.not_found):view.q||view.state!=='all'?tr('No combinations match these filters.','لا توجد تركيبات تطابق هذه التصفية.'):
        tr('No chain combinations are tracked yet. Set a stock quantity in the product catalogue to start tracking.','لا توجد تركيبات سلاسل متابَعة بعد. حدّد كمية المخزون في كتالوج المنتجات لبدء المتابعة.'));
      if(!data.rows.length&&(view.q||view.state!=='all'))find('[data-inventory-selection]').hidden=false;
      if(focusRow&&!focusRow.isConnected&&document.activeElement===document.body)find('#inventory-stock-title').focus({preventScroll:true});
      paintRetries();
      showText(find('[data-inventory-channel]'),data.emailReady?tr('Delivery to this dashboard and staff email','تصل التنبيهات إلى لوحة الفريق والبريد الإلكتروني'):
        tr('Delivery to this dashboard','تصل التنبيهات إلى لوحة الفريق'));
      const noticesHtml=data.notices.map(noticeMarkup).join('');
      if(noticeSignature!==noticesHtml){
        const focusNotice=document.activeElement?.closest('[data-inventory-notice]');
        const action=document.activeElement?.hasAttribute('data-inventory-locate')?'[data-inventory-locate]':'[data-inventory-read]';
        noticeList.innerHTML=noticesHtml;noticeSignature=noticesHtml;
        if(focusNotice&&document.activeElement===document.body){
          const replacement=[...noticeList.children].find(n=>n.dataset.id===focusNotice.dataset.id);
          (replacement?.querySelector(action+':enabled')||replacement?.querySelector('h3')||find('#inventory-notice-title')).focus({preventScroll:true});
        }
      }
      find('[data-inventory-notices-empty]').hidden=!!data.notices.length;
      showPager('stock',data.page,pages(data.total,data.pageSize));
      showPager('notices',data.noticePage,pages(data.noticeTotal,data.noticePageSize));
      if(focusOn==='tuple'){
        const node=rowNodes.get(identity(view.sku,view.key));
        const archived=node?.dataset.state==='archived';
        if(node&&!archived)node.querySelector('details').open=true;
        (node?.querySelector(archived?'[data-inventory-history-toggle]':'[data-inventory-manage]')||find('#inventory-stock-title')).focus();
      }else if(focusOn)find(focusOn).focus();
      focusOn='';
    }
    async function refresh(){
      if(!alive)return;
      clearTimeout(searchTimer);controller?.abort();
      controller=new AbortController();const ticket=++sequence;
      const params={state:view.state,page:view.page,q:view.q.trim(),noticePage:view.noticePage};
      if(view.sku){params.sku=view.sku;params.key=view.key;}
      const query=JSON.stringify(params);
      root.setAttribute('aria-busy','true');
      try{
        const next=await api(params,null,controller.signal);
        if(!alive||ticket!==sequence)return;
        if(!next?.counts||!Array.isArray(next.rows)||!Array.isArray(next.notices)||!(next.pageSize>0)||!(next.noticePageSize>0))throw Error('storage_unavailable');
        if(view.state==='archived'&&!next.counts.archived&&!view.sku){view.state='all';view.page=0;return refresh();}
        const last=Math.max(0,pages(next.total,next.pageSize)-1),lastNotice=Math.max(0,pages(next.noticeTotal,next.noticePageSize)-1);
        if(view.page>last||view.noticePage>lastNotice){view.page=Math.min(view.page,last);view.noticePage=Math.min(view.noticePage,lastNotice);return refresh();}
        if(!data||query!==previousQuery||status.dataset.loadError==='true'){feedback('');delete status.dataset.loadError;}
        for(const row of next.rows){
          const draft=drafts.get(identity(row.sku,row.key));
          if(draft?.conflict&&draft.threshold){draft.threshold.expected=row.threshold;draft.conflict=false;}
        }
        data=next;previousQuery=query;view.page=next.page;view.noticePage=next.noticePage;paint();historyPanel.refresh(next.rows);
      }catch(e){
        if(!alive||ticket!==sequence||e.name==='AbortError')return;
        feedback(textError(e),true);status.dataset.loadError='true';
        if(denied(e)){
          historyPanel.close(false);
          data=null;work.hidden=true;find('[data-inventory-jump]').hidden=true;find('[data-inventory-access]').hidden=false;
          list.replaceChildren();noticeList.replaceChildren();rowNodes.clear();rowsById.clear();noticeSignature='';
          badge(find('[data-inventory-badge]'),null);
        }
      }finally{if(alive&&ticket===sequence)root.removeAttribute('aria-busy');}
    }
    function renderOne(id){
      if(!alive||!data)return;
      const node=rowNodes.get(id),row=rowsById.get(id);
      if(node&&row)refreshRow(node,row);
      paintRetries();
    }
    async function restock(intent){
      const id=identity(intent.sku,intent.key),job='restock'+id;
      if(working.has(job))return;
      const draft=draftFor(id);
      working.add(job);pending.set(id,intent);persist();renderOne(id);
      let result;
      try{
        await api(null,{action:'restock',sku:intent.sku,key:intent.key,add:intent.add,requestId:intent.requestId});
        pending.delete(id);draft.add='';result='restocked';persist();
      }catch(e){
        const ambiguous=!e.status||e.status>=500||[408,429].includes(e.status);
        if(ambiguous)result='uncertain';
        else if(denied(e))result='not_authorized';
        else{
          pending.delete(id);persist();draft.add=num(intent.add,false);
          result=Object.hasOwn(errors,e.message)?e.message:'invalid_field';
        }
      }finally{working.delete(job);}
      draft.feedback=result;
      current?.paint();
      current?.feedback(pair(errors[result]),result!=='restocked');
      if(result==='restocked')broadcast(true);
      else if(['not_authorized','not_found','request_conflict'].includes(result))current?.refresh();
    }
    async function threshold(row,id,value){
      const job='threshold'+id;if(working.has(job))return;
      const draft=draftFor(id);
      if(!draft.threshold)return;
      const expected=draft.threshold.expected;
      working.add(job);renderOne(id);
      let code;
      try{
        await api(null,{action:'threshold',sku:row.sku,key:row.key,expected,threshold:value});
        draft.threshold=null;draft.conflict=false;code='threshold_saved';
      }catch(e){
        code=denied(e)?'not_authorized':Object.hasOwn(errors,e.message)?e.message:'storage_unavailable';
        if(code==='threshold_conflict')draft.conflict=true;
      }finally{working.delete(job);}
      draft.feedback=code;current?.paint();current?.feedback(pair(errors[code]),code!=='threshold_saved');
      if(code==='threshold_saved')broadcast(true);else current?.refresh();
    }
    async function read(id){
      if(reading.has(id))return;
      reading.add(id);paint();
      try{
        await api(null,{action:'read',id});current?.feedback(pair(errors.read));broadcast(false);
      }catch(e){current?.feedback(textError(e),true);if(denied(e))current?.refresh();}
      finally{reading.delete(id);current?.paint();}
    }
    function rowFrom(element){
      const node=element.closest('[data-inventory-row]');
      if(!node)return null;
      const id=identity(node.dataset.sku,node.dataset.key);
      return {node,id,row:rowsById.get(id),draft:draftFor(id)};
    }
    root.addEventListener('toggle',e=>{
      if(!e.target.matches?.('.inv-controls'))return;
      const info=rowFrom(e.target);
      if(info)info.draft.open=e.target.open;
    },true);
    root.addEventListener('input',e=>{
      const input=e.target;
      if(input===search){
        view.q=input.value;view.page=0;view.sku='';view.key='';
        clearTimeout(searchTimer);controller?.abort();searchTimer=setTimeout(refresh,220);return;
      }
      const info=rowFrom(input);if(!info?.row)return;
      const {row,draft,id}=info;
      if(input.matches('[data-inventory-add]'))draft.add=input.value;
      else if(input.matches('[data-inventory-threshold]')){
        if(!draft.threshold)draft.threshold={value:input.value,expected:row.threshold};
        else draft.threshold.value=input.value;
      }else return;
      input.setCustomValidity('');draft.feedback='';renderOne(id);
    });
    root.addEventListener('submit',e=>{
      const form=e.target,info=rowFrom(form);
      if(!info?.row)return;
      e.preventDefault();
      const {id,row,draft}=info;
      if(row.state==='archived')return;
      if(form.matches('[data-inventory-restock-form]')){
        if(pending.has(id)){restock(pending.get(id));return;}
        const input=form.querySelector('[data-inventory-add]'),add=numberInput(input.value);
        if(!add){input.setCustomValidity(pair(errors.add));input.reportValidity();return;}
        restock({sku:row.sku,key:row.key,add,requestId:crypto.randomUUID()});
      }else if(form.matches('[data-inventory-threshold-form]')){
        const input=form.querySelector('[data-inventory-threshold]'),raw=input.value.trim();
        const value=raw?numberInput(raw):null;
        if(raw&&value===null){input.setCustomValidity(pair(errors.number));input.reportValidity();return;}
        if(draft.threshold)threshold(row,id,value);
      }
    });
    root.addEventListener('click',e=>{
      const b=e.target.closest('button');if(!b||b.disabled)return;
      if(b.hasAttribute('data-inventory-refresh')){refresh();return;}
      if(b.hasAttribute('data-inventory-jump')){find('#inventory-notice-title').focus();return;}
      if(b.hasAttribute('data-inventory-history-toggle')){const info=rowFrom(b);if(info?.row)historyPanel.open(info.row);return;}
      const state=b.dataset.inventoryFilter;
      if(state){view.state=state;view.page=0;view.sku='';view.key='';refresh();return;}
      if(b.hasAttribute('data-inventory-reset')){
        Object.assign(view,{state:'all',q:'',sku:'',key:'',page:0});search.value='';focusOn='#inventory-stock-title';refresh();return;
      }
      const retry=b.dataset.inventoryRetry;
      if(retry){const intent=[...pending.values()].find(item=>item.requestId===retry);if(intent)restock(intent);return;}
      const scope=b.dataset.inventoryPrev||b.dataset.inventoryNext;
      if(scope){const prop=scope==='stock'?'page':'noticePage';view[prop]+=b.hasAttribute('data-inventory-prev')?-1:1;
        focusOn=scope==='stock'?'#inventory-stock-title':'#inventory-notice-title';refresh();return;}
      const id=b.closest('[data-inventory-notice]')?.dataset.id;
      if(!id)return;
      if(b.hasAttribute('data-inventory-read')){read(id);return;}
      if(b.hasAttribute('data-inventory-locate')){
        const item=data?.notices.find(row=>row.id===id);if(!item)return;
        Object.assign(view,{state:'all',q:'',page:0,sku:item.sku,key:item.key});
        search.value='';draftFor(identity(item.sku,item.key)).open=true;focusOn='tuple';refresh();
      }
    });
    search.addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();refresh();}});
    const cleanup=watch(root,refresh);refresh();
    return ()=>{
      for(const [id,node] of rowNodes)draftFor(id).open=node.querySelector('details').open;
      alive=false;clearTimeout(searchTimer);controller?.abort();historyPanel.dispose();disposeCsv();cleanup();
      if(current?.refresh===refresh)current=null;
    };
  }
  return {page,mount,teamBadge};
})();

