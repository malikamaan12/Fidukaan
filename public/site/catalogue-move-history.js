/* Read-only cursor pages and the staff action for a recorded catalogue move. */
window.DukaanCatalogueMoveHistory=(()=>{
  const emptyFilters={skuQuery:'',category:'',from:'',to:'',status:''};
  function mount(root,{lang,t,html,categories,read,downloadBlob,exporting,undo,saved}) {
    const panel=root.querySelector('[data-catalogue-history]'),toggle=root.querySelector('[data-catalogue-history-toggle]');
    const state={open:!!saved?.open,before:[...(saved?.before??[null])],expanded:saved?.expanded??null,
      after:[...(saved?.after??[null])],notice:saved?.notice?{...saved.notice,refreshFailed:false}:null,
      applied:{...emptyFilters,...saved?.applied},draft:{...emptyFilters,...saved?.draft},exportLang:saved?.exportLang??null};
    const regional=lang==='ar'?'ar-QA':'en-QA',num=new Intl.NumberFormat(regional);
    const dates=new Intl.DateTimeFormat(regional,{timeZone:'Asia/Qatar',dateStyle:'medium',timeStyle:'short'});
    const local=pair=>Array.isArray(pair)?pair[lang==='ar'?1:0]||pair[lang==='ar'?0:1]||'':'';
    const alive=()=>!disposed&&panel.isConnected;
    let disposed=false,locked=false,undoing=null,headers=[],nextBefore=null,listState='idle',listSeq=0;
    let detail=null,detailCursor=null,detailState='idle',detailSeq=0;
    let exportPending=false,exportNotice=null,filterError=saved?.filterError??null,invalidField=saved?.invalidField??null;
    panel.innerHTML=`<header class="cat-history-head"><h2 id="cat-history-title" tabindex="-1">${t('Category move history','سجل نقل فئات المنتجات')}</h2>
      <button class="cat-text-link" type="button" data-catalogue-history-refresh>${t('Refresh history','تحديث السجل')}</button></header>
      <p class="cat-help">${t('Recording began when batch undo was introduced. Times are shown in Doha time.','بدأ تسجيل النقل عند إتاحة التراجع الجماعي. تُعرض الأوقات بتوقيت الدوحة.')}</p>
      <form data-catalogue-history-filters novalidate><fieldset class="cat-history-filter-set"><legend>${t('Filter moves','تصفية عمليات النقل')}</legend>
        <div class="cat-history-filters"><label class="cat-field">${t('SKU contains','رمز المنتج يحتوي على')}
          <input type="search" dir="ltr" autocomplete="off" name="skuQuery" data-catalogue-history-filter-sku aria-describedby="cat-history-filter-note"></label>
          <label class="cat-field">${t('Previous or new category','الفئة السابقة أو الجديدة')}<select name="category" data-catalogue-history-filter-category></select></label>
          <label class="cat-field">${t('Undo status','حالة التراجع')}<select name="status" data-catalogue-history-filter-status>
            <option value="">${t('All statuses','كل الحالات')}</option><option value="applied">${t('Applied','نُفّذ النقل')}</option><option value="undone">${t('Undone','تم التراجع')}</option></select></label>
          <label class="cat-field">${t('Move date from (Doha)','تاريخ النقل من (الدوحة)')}<input type="date" dir="ltr" name="from" data-catalogue-history-filter-from aria-describedby="cat-history-filter-note"></label>
          <label class="cat-field">${t('Move date through (Doha)','تاريخ النقل حتى (الدوحة)')}<input type="date" dir="ltr" name="to" data-catalogue-history-filter-to aria-describedby="cat-history-filter-note"></label></div>
        <div class="cat-history-filter-actions"><button class="cat-button cat-primary" type="submit" data-catalogue-history-apply>${t('Apply filters','تطبيق التصفية')}</button>
          <button class="cat-text-link" type="button" data-catalogue-history-reset>${t('Clear filters','مسح عوامل التصفية')}</button></div>
        <p class="cat-help" role="status" id="cat-history-filter-note" data-catalogue-history-filter-note></p></fieldset></form>
      <div class="cat-history-export"><label class="cat-field">${t('CSV language','لغة ملف CSV')}<select data-catalogue-history-csv-lang>
        <option value="en" lang="en">English</option><option value="ar" lang="ar">العربية</option></select></label>
        <button class="cat-button" type="button" data-catalogue-history-download aria-describedby="cat-history-filter-note">${t('Download filtered CSV','تنزيل النتائج بصيغة CSV')}</button></div>
      <p class="cat-message" data-catalogue-history-export-status role="status"></p>
      <p class="cat-message" data-catalogue-history-status role="status" tabindex="-1"></p>
      <details class="cat-history-conflicts" data-catalogue-history-conflicts hidden><summary></summary><p dir="ltr"></p></details>
      <p class="cat-count" data-catalogue-history-list-state role="status"></p>
      <div data-catalogue-history-list></div>
      <nav class="cat-history-pager" data-catalogue-history-pages aria-label="${t('Move history pages','صفحات سجل النقل')}"></nav>`;
    const find=selector=>panel.querySelector(selector),list=find('[data-catalogue-history-list]'),pages=find('[data-catalogue-history-pages]');
    const notice=find('[data-catalogue-history-status]'),conflicts=find('[data-catalogue-history-conflicts]');
    const form=find('[data-catalogue-history-filters]'),filterNote=find('[data-catalogue-history-filter-note]');
    const csvLang=find('[data-catalogue-history-csv-lang]'),csvStatus=find('[data-catalogue-history-export-status]');
    const fields=Object.fromEntries(Object.keys(emptyFilters).map(key=>[key,form.elements.namedItem(key)]));
    const head=()=>headers.find(row=>row.id===state.expanded);
    const last=cursors=>cursors[cursors.length-1];
    const time=ms=>`<time datetime="${new Date(ms).toISOString()}">${html(dates.format(ms))}</time>`;
    const path=record=>{
      if(!record?.categoryId)return t('Uncategorised','بلا فئة');
      return [local(record.categoryName)||record.categoryId,record.subcategoryId&&(local(record.subcategoryName)||record.subcategoryId)].filter(Boolean).join(' / ');
    };

    function appliedQuery() {
      return Object.fromEntries(Object.entries(state.applied).filter(([,value])=>value!==''));
    }

    function dirtyFilters() {
      return fields.from.validity.badInput||fields.to.validity.badInput||Object.keys(fields).some(key=>state.draft[key]!==state.applied[key]);
    }

    function categoriesChanged() {
      const options=[[ '',t('All categories','كل الفئات')],['uncategorised',t('Uncategorised','بلا فئة')],
        ...categories().map(category=>[category.id,local(category.name)||category.id])];
      for(const id of [state.applied.category,state.draft.category]){
        if(id&&!options.some(([value])=>value===id))options.push([id,id]);
      }
      fields.category.innerHTML=options.map(([value,label])=>`<option value="${html(value)}">${html(label)}</option>`).join('');
      fields.category.value=state.draft.category;
    }

    function restoreFilters() {
      categoriesChanged();
      for(const [key,input] of Object.entries(fields))input.value=state.draft[key];
      if(invalidField&&fields[invalidField])fields[invalidField].setAttribute('aria-invalid','true');
      csvLang.value=state.exportLang??lang;
    }

    function syncFilters() {
      const hasEdits=dirtyFilters(),busy=locked||!!undoing||exportPending;
      form.querySelector('fieldset').disabled=busy;
      csvLang.disabled=busy;
      find('[data-catalogue-history-download]').disabled=busy||hasEdits||listState!=='ready';
      find('[data-catalogue-history-reset]').disabled=busy||!hasEdits&&!Object.values(state.applied).some(Boolean);
      const message=filterError==='sku'?t('Use up to 64 English letters, digits, hyphens or underscores for the SKU.','استخدم حتى ٦٤ حرفاً إنجليزياً أو رقماً أو شرطة أو شرطة سفلية في رمز المنتج.'):
        filterError==='range'?t('The end date must be on or after the start date.','يجب أن يوافق تاريخ النهاية تاريخ البداية أو يليه.'):
        filterError==='date'?t('Enter a valid move date.','أدخل تاريخ نقل صالحاً.'):
        hasEdits?t('Apply your changes to update the results and download the matching CSV.','طبّق التعديلات لتحديث النتائج وتنزيل ملف CSV المطابق.'):'';
      filterNote.setAttribute('role',filterError?'alert':'status');filterNote.classList.toggle('cat-error',!!filterError);
      if(filterNote.textContent!==message)filterNote.textContent=message;
    }

    function showExport() {
      let message='';
      if(exportPending)message=t('Preparing the CSV…','جارٍ تجهيز ملف CSV…');
      else if(exportNotice==='saved')message=t('CSV download started.','بدأ تنزيل ملف CSV.');
      else if(exportNotice==='denied')message=t('Sign in with a staff account to download this CSV.','سجّل الدخول بحساب الفريق لتنزيل ملف CSV.');
      else if(exportNotice==='error')message=t('The CSV download could not be completed. Try again.','تعذّر إكمال تنزيل ملف CSV. حاول مجدداً.');
      const failed=exportNotice==='error'||exportNotice==='denied';
      csvStatus.setAttribute('role',failed?'alert':'status');csvStatus.classList.toggle('cat-error',failed);
      if(csvStatus.textContent!==message)csvStatus.textContent=message;
    }

    function editFilters() {
      for(const [key,input] of Object.entries(fields)){
        state.draft[key]=input.value;input.removeAttribute('aria-invalid');
      }
      filterError=null;invalidField=null;exportNotice=null;syncFilters();showExport();
    }

    function rejectFilter(key,reason) {
      filterError=reason;invalidField=key;fields[key].setAttribute('aria-invalid','true');
      syncFilters();fields[key].focus();
    }

    function submitFilters(reset=false) {
      if(locked||undoing||exportPending)return;
      if(reset){state.draft={...emptyFilters};restoreFilters();}
      editFilters();
      const skuQuery=state.draft.skuQuery.trim();
      if(skuQuery&&!/^[A-Za-z0-9_-]{1,64}$/.test(skuQuery)){rejectFilter('skuQuery','sku');return;}
      for(const key of ['from','to']){
        const value=state.draft[key],date=value&&new Date(value+'T00:00:00Z');
        if(fields[key].validity.badInput||value&&(!/^\d{4}-\d{2}-\d{2}$/.test(value)||!Number.isFinite(+date)||date.toISOString().slice(0,10)!==value)){
          rejectFilter(key,'date');return;
        }
      }
      if(state.draft.from&&state.draft.to&&state.draft.from>state.draft.to){
        rejectFilter('to','range');return;
      }
      state.draft.skuQuery=skuQuery;fields.skuQuery.value=skuQuery;
      state.applied={...state.draft};state.before=[null];state.notice=null;
      resetDetails();headers=[];nextBefore=null;loadHeaders();
      if(reset)fields.skuQuery.focus();
    }

    async function download() {
      if(exportPending||undoing||locked||dirtyFilters()||listState!=='ready')return;
      const language=csvLang.value;
      if(language!=='en'&&language!=='ar')return;
      exportPending=true;exportNotice=null;syncFilters();showExport();exporting(true);
      try{
        const file=await read({...appliedQuery(),format:'csv',lang:language});
        if(!alive())return;
        downloadBlob(file,'dukaan-category-move-history-'+language+'.csv');
        exportNotice='saved';
      }catch(error){if(alive())exportNotice=error.status===401||error.status===403?'denied':'error';}
      finally{
        exportPending=false;exporting(false);
        if(alive()){syncFilters();showExport();}
      }
    }

    function showNotice() {
      const n=state.notice;
      let message='',error=false;
      if(undoing)message=t('Undoing the move…','جارٍ التراجع عن النقل…');
      else if(n?.kind==='restored'){
        message=n.already?t('This move was already undone.','سبق التراجع عن عملية النقل هذه.'):
          t('Products restored to their previous categories','المنتجات التي أُعيدت إلى فئاتها السابقة')+' · '+num.format(n.count);
        if(n.refreshFailed)message+=' '+t('Reload product details to see the latest revisions.','حمّل أحدث بيانات المنتجات لعرض الإصدارات الحالية.');
      }else if(n?.kind==='conflict'){
        error=true;message=t('A later category change prevents this undo. If a newer bulk move includes these SKUs, undo that move first, then refresh this history.',
          'يمنع تغيير لاحق للفئات هذا التراجع. إذا شملت عملية نقل جماعي أحدث هذه الرموز، فتراجع عن تلك العملية أولاً، ثم حدّث هذا السجل.');
      }else if(n?.kind==='dirty'){
        error=true;message=t('Save or discard your edits to ','احفظ تعديلاتك على المنتج أو تجاهلها ')+n.sku+t(' before undoing this move.',' قبل التراجع عن هذا النقل.');
      }else if(n?.kind==='error'){
        error=true;message=n.status===401||n.status===403?t('Sign in with a staff account to undo this move.','سجّل الدخول بحساب الفريق للتراجع عن هذا النقل.'):
          n.status===404?t('This move could not be found. Refresh the history.','تعذّر العثور على عملية النقل هذه. حدّث السجل.'):
          n.code==='history_unavailable'?t('The affected SKUs could not be checked. Try again after the history loads.','تعذّر التحقّق من الرموز المعنيّة. أعد المحاولة بعد تحميل السجل.'):
          t('The undo could not be confirmed. Refresh history to check its status.','تعذّر تأكيد التراجع. حدّث السجل للتحقّق من الحالة.');
      }
      notice.textContent=message;notice.setAttribute('role',error?'alert':'status');notice.classList.toggle('cat-error',error);
      const skus=n?.kind==='conflict'?n.skus:[];
      conflicts.hidden=!skus?.length;
      if(skus?.length){
        conflicts.querySelector('summary').textContent=t('Affected SKUs','رموز المنتجات المعنيّة')+' · '+num.format(skus.length);
        conflicts.querySelector('p').textContent=skus.join(', ');
      }else conflicts.open=false;
    }

    function itemMarkup(row,destination) {
      const names=lang==='ar'?[['ar',row.name[1]],['en',row.name[0]]]:[['en',row.name[0]],['ar',row.name[1]]];
      return `<li data-catalogue-history-item="${html(row.sku)}"><div class="cat-history-product">
        ${names.filter(([,v],i)=>v&&(i===0||v!==names[0][1])).map(([code,label],i)=>`<${i?'span':'strong'} lang="${code}" dir="${code==='ar'?'rtl':'ltr'}">${html(label)}</${i?'span':'strong'}>`).join('')}
        <bdi>${html(row.sku)}</bdi></div><dl><div><dt>${t('Previous category','الفئة السابقة')}</dt><dd data-catalogue-history-from dir="auto">${html(path(row.from))}</dd></div>
        <div><dt>${t('Moved to','نُقل إلى')}</dt><dd data-catalogue-history-to dir="auto">${html(path(destination))}</dd></div></dl></li>`;
    }

    function detailMarkup(row) {
      if(detailState==='error')return `<p class="cat-message cat-error" role="alert">${t('The changed SKUs could not be loaded.','تعذّر تحميل رموز المنتجات التي تغيّرت.')}</p>
        <button class="cat-text-link" type="button" data-catalogue-history-retry-items>${t('Try again','إعادة المحاولة')}</button>`;
      if(detailState!=='ready'||!detail)return `<p class="cat-help" role="status">${t('Loading changed SKUs…','جارٍ تحميل رموز المنتجات التي تغيّرت…')}</p>`;
      const entries=detail.items.map(item=>itemMarkup(item,row.destination)).join('');
      return `<h4>${t('Changed products','المنتجات التي تغيّرت')}</h4>${entries?`<ul class="cat-history-items" role="list">${entries}</ul>`:
        `<p class="cat-help">${t('No changed products on this page.','لا توجد منتجات تغيّرت في هذه الصفحة.')}</p>`}
        ${state.after.length>1||detail.nextAfter!=null?`<nav class="cat-history-pager" aria-label="${t('Changed product pages','صفحات المنتجات التي تغيّرت')}">
        <button type="button" class="cat-page-button" data-catalogue-history-prev ${state.after.length===1?'disabled':''}>${t('Previous products','المنتجات السابقة')}</button>
        <span>${t('Page ','الصفحة ')}${num.format(state.after.length)}</span>
        <button type="button" class="cat-page-button" data-catalogue-history-next ${detail.nextAfter==null?'disabled':''}>${t('Next products','المنتجات التالية')}</button></nav>`:''}`;
    }

    function draw() {
      if(!alive())return;
      const prior=document.activeElement;
      const focusKey=panel.contains(prior)&&prior.tagName==='BUTTON'?prior.getAttributeNames().find(name=>name.startsWith('data-catalogue-history-')):null;
      toggle.setAttribute('aria-expanded',String(state.open));panel.hidden=!state.open;
      showNotice();
      const listStatus=find('[data-catalogue-history-list-state]');
      listStatus.dataset.state=listState;
      listStatus.textContent=listState==='loading'?t('Loading move history…','جارٍ تحميل سجل النقل…'):
        listState==='error'?t('Move history could not be loaded. Refresh the history to try again.','تعذّر تحميل سجل النقل. حدّث السجل للمحاولة مرة أخرى.'):
        listState==='ready'&&!headers.length?(Object.values(state.applied).some(Boolean)?t('No category moves match these filters.','لا توجد عمليات نقل فئات تطابق هذه التصفية.'):
          t('There are no recorded bulk moves on this page.','لا توجد عمليات نقل جماعي مسجّلة في هذه الصفحة.')):'';
      listStatus.setAttribute('role',listState==='error'?'alert':'status');
      list.innerHTML=headers.map(row=>{
        const expanded=row.id===state.expanded,id=html(row.id),undone=row.undoneAt!=null,blocked=state.notice?.kind==='conflict'&&state.notice.id===row.id;
        const matched=Number.isInteger(row.matched)?row.matched:row.moved,partial=matched<row.moved;
        const summary=Object.values(state.applied).some(Boolean)?t('Matching products ','المنتجات المطابقة ')+num.format(matched)+t(' of ',' من أصل ')+num.format(row.moved):t('Moved ','نُقل ')+num.format(row.moved);
        return `<article class="cat-history-row" data-catalogue-history-row="${id}">
          <div class="cat-history-row-head"><div><h3 dir="auto">${html(path(row.destination))}</h3>
          <p>${time(row.createdAt)} · <span data-catalogue-history-matched data-matched="${matched}" data-total="${row.moved}">${summary}</span> · ${t('Already at destination','في الوجهة مسبقاً')} ${num.format(row.unchanged)}</p></div>
          <span class="cat-history-state" data-catalogue-history-state="${undone?'undone':'applied'}">${undone?t('Undone','تم التراجع'):t('Applied','نُفّذ النقل')}</span></div>
          ${undone?`<p class="cat-help">${t('Undone on','تاريخ التراجع')} ${time(row.undoneAt)}</p>`:''}
          ${partial&&!undone?`<p class="cat-help" id="cat-history-scope-${id}" data-catalogue-history-undo-scope>${t('Undo restores all '+num.format(row.moved)+' products in this move.','يعيد التراجع جميع منتجات هذه العملية وعددها '+num.format(row.moved)+' إلى فئاتها السابقة.')}</p>`:''}
          <div class="cat-history-actions"><button type="button" class="cat-text-link" data-catalogue-history-expand="${id}" aria-expanded="${expanded}" aria-controls="cat-history-detail-${id}">
            ${expanded?t('Hide products','إخفاء المنتجات'):t('View changed products','عرض المنتجات التي تغيّرت')}</button>
            ${undone?'':`<button type="button" class="cat-button" data-catalogue-history-undo="${id}" ${partial?`aria-describedby="cat-history-scope-${id}"`:''} ${blocked?'data-conflicted disabled':''}>${t('Undo entire move','التراجع عن النقل بالكامل')}</button>`}</div>
          <div id="cat-history-detail-${id}" class="cat-history-detail" ${expanded?'':'hidden'}>${expanded?detailMarkup(row):''}</div></article>`;
      }).join('');
      pages.innerHTML=state.before.length>1||nextBefore!=null?`<button type="button" class="cat-page-button" data-catalogue-history-newer ${state.before.length===1?'disabled':''}>${t('Newer moves','عمليات أحدث')}</button>
        <span>${t('Page ','الصفحة ')}${num.format(state.before.length)}</span><button type="button" class="cat-page-button" data-catalogue-history-older ${nextBefore==null?'disabled':''}>${t('Older moves','عمليات أقدم')}</button>`:'';
      sync(locked);
      if(focusKey&&!prior.isConnected&&state.open){
        const buttons=panel.querySelectorAll('['+focusKey+']');
        const same=Array.from(buttons).find(button=>button.getAttribute(focusKey)===prior.getAttribute(focusKey)&&!button.disabled);
        const expanded=Array.from(panel.querySelectorAll('[data-catalogue-history-expand]')).find(button=>button.dataset.catalogueHistoryExpand===state.expanded&&!button.disabled);
        (same||expanded||find('#cat-history-title')).focus({preventScroll:true});
      }
    }

    function sync(busy) {
      locked=busy;
      const unavailable=busy||!!undoing||exportPending;
      toggle.disabled=unavailable;
      find('[data-catalogue-history-refresh]').disabled=unavailable||listState==='loading';
      for(const button of panel.querySelectorAll('[data-catalogue-history-undo]'))button.disabled=unavailable||listState!=='ready'||button.hasAttribute('data-conflicted');
      for(const button of panel.querySelectorAll('[data-catalogue-history-expand]'))button.disabled=unavailable||listState==='loading';
      for(const [selector,boundary] of [['newer',state.before.length===1],['older',nextBefore==null],['prev',state.after.length===1],['next',detail?.nextAfter==null]]){
        const button=find('[data-catalogue-history-'+selector+']');
        if(button)button.disabled=unavailable||listState!=='ready'||boundary;
      }
      syncFilters();
    }

    async function readDetail(id,after) {
      const answer=await read({...appliedQuery(),id,...(after==null?{}:{after})});
      if(answer.move?.id!==id||!Array.isArray(answer.items))throw new Error('history_unavailable');
      return answer;
    }

    async function loadDetail() {
      const id=state.expanded,after=last(state.after),token=++detailSeq;
      if(!id)return;
      detail=null;detailState='loading';draw();
      try{
        const answer=await readDetail(id,after);
        if(!alive()||token!==detailSeq)return;
        detail=answer;detailCursor=after;detailState='ready';
        headers=headers.map(row=>row.id===id?answer.move:row);
      }catch{if(!alive()||token!==detailSeq)return;detailState='error';}
      draw();
    }

    async function loadHeaders() {
      if(!state.open||!alive())return;
      const before=last(state.before),token=++listSeq;
      detailSeq++;listState='loading';draw();
      try{
        const answer=await read({...appliedQuery(),...(before==null?{}:{before})});
        if(!alive()||token!==listSeq)return;
        if(!Array.isArray(answer.moves))throw new Error('history_unavailable');
        headers=answer.moves;nextBefore=answer.nextBefore??null;listState='ready';
        if(!headers.length&&state.before.length>1){state.before.pop();resetDetails();return loadHeaders();}
        if(state.expanded&&!head()){state.expanded=null;state.after=[null];}
      }catch{if(!alive()||token!==listSeq)return;listState='error';}
      draw();
      if(listState==='ready'&&state.expanded)await loadDetail();
    }

    async function hasSku(id,sku) {
      if(detail?.move.id===id){
        if(detail.items.some(item=>item.sku===sku))return true;
        if(detailCursor==null&&detail.nextAfter==null&&detail.items.length===detail.move.moved)return false;
      }
      const answer=await read({id,sku});
      if(answer.moveId!==id||typeof answer.included!=='boolean')throw new Error('history_unavailable');
      return answer.included;
    }

    async function undoRow(row) {
      if(undoing||locked||row.undoneAt!=null)return;
      undoing=row.id;state.notice=null;showNotice();sync(locked);
      try{
        const result=await undo(row.id,sku=>hasSku(row.id,sku));
        if(!alive())return;
        headers=headers.map(entry=>entry.id===row.id?{...entry,undoneAt:result.undoneAt}:entry);
        state.notice={kind:'restored',count:result.restored,already:result.alreadyUndone,refreshFailed:result.refreshFailed};
        await loadHeaders();
      }catch(error){
        if(!alive())return;
        state.notice=error.message==='undo_conflict'?{kind:'conflict',id:row.id,skus:error.skus??[]}:
          error.message==='dirty_editor'?{kind:'dirty',sku:error.sku}:{kind:'error',code:error.message,status:error.status};
      }finally{
        undoing=null;
        if(alive()){draw();notice.focus({preventScroll:true});}
      }
    }

    function resetDetails() {detailSeq++;state.expanded=null;state.after=[null];detail=null;detailState='idle';}

    function click(event) {
      const button=event.target.closest('button');
      if(!button||button.disabled||locked||undoing||exportPending)return;
      const action=button.dataset;
      if('catalogueHistoryReset' in action)submitFilters(true);
      else if('catalogueHistoryDownload' in action)download();
      else if('catalogueHistoryExpand' in action){
        const id=action.catalogueHistoryExpand,closing=state.expanded===id;
        resetDetails();
        if(closing)draw();else{state.expanded=id;loadDetail();}
      }else if('catalogueHistoryUndo' in action){
        const row=headers.find(move=>move.id===action.catalogueHistoryUndo);
        if(row)undoRow(row);
      }else if('catalogueHistoryRetryItems' in action)loadDetail();
      else if('catalogueHistoryRefresh' in action){
        state.notice=null;loadHeaders();
      }else if('catalogueHistoryNewer' in action||'catalogueHistoryOlder' in action){
        if(listState!=='ready')return;
        if('catalogueHistoryOlder' in action&&nextBefore!=null)state.before.push(nextBefore);
        else if('catalogueHistoryNewer' in action&&state.before.length>1)state.before.pop();else return;
        resetDetails();headers=[];nextBefore=null;loadHeaders();
      }else if('catalogueHistoryPrev' in action||'catalogueHistoryNext' in action){
        if(detailState!=='ready')return;
        if('catalogueHistoryNext' in action&&detail.nextAfter!=null)state.after.push(detail.nextAfter);
        else if('catalogueHistoryPrev' in action&&state.after.length>1)state.after.pop();else return;
        loadDetail();
      }
    }

    function togglePanel() {
      if(locked||undoing||exportPending)return;
      state.open=!state.open;
      if(state.open){loadHeaders();find('#cat-history-title').focus();}
      else{listSeq++;detailSeq++;draw();}
    }
    function submit(event){event.preventDefault();submitFilters();}
    function selectLanguage(){state.exportLang=csvLang.value;exportNotice=null;showExport();}
    form.addEventListener('input',editFilters);form.addEventListener('change',editFilters);form.addEventListener('submit',submit);
    csvLang.addEventListener('change',selectLanguage);
    toggle.addEventListener('click',togglePanel);panel.addEventListener('click',click);
    restoreFilters();
    draw();if(state.open)loadHeaders();
    return {sync,categoriesChanged,snapshot:()=>({...state,filterError,invalidField,applied:{...state.applied},draft:{...state.draft},before:[...state.before],after:[...state.after]}),
      catalogueReloaded:()=>{if(state.notice?.refreshFailed){state.notice.refreshFailed=false;showNotice();}},
      newMove:()=>{state.before=[null];state.notice=null;resetDetails();headers=[];nextBefore=null;if(state.open)loadHeaders();},
      release:()=>{disposed=true;listSeq++;detailSeq++;toggle.removeEventListener('click',togglePanel);panel.removeEventListener('click',click);
        form.removeEventListener('input',editFilters);form.removeEventListener('change',editFilters);form.removeEventListener('submit',submit);csvLang.removeEventListener('change',selectLanguage);}};
  }
  return {mount};
})();
