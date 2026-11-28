/* Read-only cursor pages and the staff action for a recorded catalogue move. */
window.DukaanCatalogueMoveHistory=(()=>{
  function mount(root,{lang,t,html,read,undo,saved}) {
    const panel=root.querySelector('[data-catalogue-history]'),toggle=root.querySelector('[data-catalogue-history-toggle]');
    const state={open:!!saved?.open,before:[...(saved?.before??[null])],expanded:saved?.expanded??null,
      after:[...(saved?.after??[null])],notice:saved?.notice?{...saved.notice,refreshFailed:false}:null};
    const regional=lang==='ar'?'ar-QA':'en-QA',num=new Intl.NumberFormat(regional);
    const dates=new Intl.DateTimeFormat(regional,{timeZone:'Asia/Qatar',dateStyle:'medium',timeStyle:'short'});
    const local=pair=>Array.isArray(pair)?pair[lang==='ar'?1:0]||pair[lang==='ar'?0:1]||'':'';
    const alive=()=>!disposed&&panel.isConnected;
    let disposed=false,locked=false,undoing=null,headers=[],nextBefore=null,listState='idle',listSeq=0;
    let detail=null,detailCursor=null,detailState='idle',detailSeq=0;
    panel.innerHTML=`<header class="cat-history-head"><h2 id="cat-history-title" tabindex="-1">${t('Category move history','سجل نقل فئات المنتجات')}</h2>
      <button class="cat-text-link" type="button" data-catalogue-history-refresh>${t('Refresh history','تحديث السجل')}</button></header>
      <p class="cat-help">${t('Recording began when batch undo was introduced. Times are shown in Doha time.','بدأ تسجيل النقل عند إتاحة التراجع الجماعي. تُعرض الأوقات بتوقيت الدوحة.')}</p>
      <p class="cat-message" data-catalogue-history-status role="status" tabindex="-1"></p>
      <details class="cat-history-conflicts" data-catalogue-history-conflicts hidden><summary></summary><p dir="ltr"></p></details>
      <p class="cat-count" data-catalogue-history-list-state role="status"></p>
      <div data-catalogue-history-list></div>
      <nav class="cat-history-pager" data-catalogue-history-pages aria-label="${t('Move history pages','صفحات سجل النقل')}"></nav>`;
    const find=selector=>panel.querySelector(selector),list=find('[data-catalogue-history-list]'),pages=find('[data-catalogue-history-pages]');
    const notice=find('[data-catalogue-history-status]'),conflicts=find('[data-catalogue-history-conflicts]');
    const head=()=>headers.find(row=>row.id===state.expanded);
    const last=cursors=>cursors[cursors.length-1];
    const time=ms=>`<time datetime="${new Date(ms).toISOString()}">${html(dates.format(ms))}</time>`;
    const path=record=>{
      if(!record?.categoryId)return t('Uncategorised','بلا فئة');
      return [local(record.categoryName)||record.categoryId,record.subcategoryId&&(local(record.subcategoryName)||record.subcategoryId)].filter(Boolean).join(' / ');
    };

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
        listState==='ready'&&!headers.length?t('There are no recorded bulk moves on this page.','لا توجد عمليات نقل جماعي مسجّلة في هذه الصفحة.'):'';
      listStatus.setAttribute('role',listState==='error'?'alert':'status');
      list.innerHTML=headers.map(row=>{
        const expanded=row.id===state.expanded,id=html(row.id),undone=row.undoneAt!=null,blocked=state.notice?.kind==='conflict'&&state.notice.id===row.id;
        return `<article class="cat-history-row" data-catalogue-history-row="${id}">
          <div class="cat-history-row-head"><div><h3 dir="auto">${html(path(row.destination))}</h3>
          <p>${time(row.createdAt)} · ${t('Moved','نُقل')} ${num.format(row.moved)} · ${t('Already at destination','في الوجهة مسبقاً')} ${num.format(row.unchanged)}</p></div>
          <span class="cat-history-state" data-catalogue-history-state="${undone?'undone':'applied'}">${undone?t('Undone','تم التراجع'):t('Applied','نُفّذ النقل')}</span></div>
          ${undone?`<p class="cat-help">${t('Undone on','تاريخ التراجع')} ${time(row.undoneAt)}</p>`:''}
          <div class="cat-history-actions"><button type="button" class="cat-text-link" data-catalogue-history-expand="${id}" aria-expanded="${expanded}" aria-controls="cat-history-detail-${id}">
            ${expanded?t('Hide products','إخفاء المنتجات'):t('View changed products','عرض المنتجات التي تغيّرت')}</button>
            ${undone?'':`<button type="button" class="cat-button" data-catalogue-history-undo="${id}" ${blocked?'data-conflicted disabled':''}>${t('Undo entire move','التراجع عن النقل بالكامل')}</button>`}</div>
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
      toggle.disabled=busy||!!undoing;
      find('[data-catalogue-history-refresh]').disabled=busy||!!undoing||listState==='loading';
      for(const button of panel.querySelectorAll('[data-catalogue-history-undo]'))button.disabled=busy||!!undoing||listState!=='ready'||button.hasAttribute('data-conflicted');
      for(const button of panel.querySelectorAll('[data-catalogue-history-expand]'))button.disabled=busy||!!undoing||listState==='loading';
      for(const [selector,unavailable] of [['newer',state.before.length===1],['older',nextBefore==null],['prev',state.after.length===1],['next',detail?.nextAfter==null]]){
        const button=find('[data-catalogue-history-'+selector+']');
        if(button)button.disabled=busy||!!undoing||listState!=='ready'||unavailable;
      }
    }

    async function readDetail(id,after) {
      const answer=await read({id,...(after==null?{}:{after})});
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
        const answer=await read(before==null?{}:{before});
        if(!alive()||token!==listSeq)return;
        if(!Array.isArray(answer.moves))throw new Error('history_unavailable');
        headers=answer.moves;nextBefore=answer.nextBefore??null;listState='ready';
        if(state.expanded&&!head()){state.expanded=null;state.after=[null];}
      }catch{if(!alive()||token!==listSeq)return;listState='error';}
      draw();
      if(listState==='ready'&&state.expanded)await loadDetail();
    }

    async function hasSku(id,sku) {
      if(detail?.move.id===id){
        if(detail.items.some(item=>item.sku===sku))return true;
        if(detailCursor==null&&detail.nextAfter==null)return false;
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
      if(!button||button.disabled||locked||undoing)return;
      const action=button.dataset;
      if('catalogueHistoryExpand' in action){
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
      if(locked||undoing)return;
      state.open=!state.open;
      if(state.open){loadHeaders();find('#cat-history-title').focus();}
      else{listSeq++;detailSeq++;draw();}
    }
    toggle.addEventListener('click',togglePanel);panel.addEventListener('click',click);
    draw();if(state.open)loadHeaders();
    return {sync,snapshot:()=>({...state,before:[...state.before],after:[...state.after]}),
      catalogueReloaded:()=>{if(state.notice?.refreshFailed){state.notice.refreshFailed=false;showNotice();}},
      newMove:()=>{state.before=[null];state.notice=null;resetDetails();headers=[];nextBefore=null;if(state.open)loadHeaders();},
      release:()=>{disposed=true;listSeq++;detailSeq++;toggle.removeEventListener('click',togglePanel);panel.removeEventListener('click',click);}};
  }
  return {mount};
})();
