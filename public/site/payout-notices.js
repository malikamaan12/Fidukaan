const dukaanPayoutNotices = (() => {
  const channel = 'dukaan-payout-notices-updated';
  const pendingReads = new Set();
  const labels = {
    requested:['Payout requested','طلب صرف جديد'], approved:['Payout approved','تمت الموافقة على الصرف'],
    declined:['Payout declined','رُفض طلب الصرف'], paid:['Payment completed','تم صرف المستحقات']
  };
  const t = (en,ar) => studioText(en,ar);
  const locale = () => document.documentElement.lang==='ar'?'ar-QA-u-nu-arab':'en-QA';
  const escape = value => String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const number = value => new Intl.NumberFormat(locale()).format(value);
  const cash = value => Number.isSafeInteger(value)?new Intl.NumberFormat(locale(),{style:'currency',currency:'QAR'}).format(value/100):'—';
  const integer = value => Number.isSafeInteger(value)&&value>=0;

  function changed() {
    window.dispatchEvent(new Event(channel));
    // Other tabs only receive an invalidation. Each fetches its own authenticated records.
    try{localStorage.setItem(channel,crypto.randomUUID());}catch{}
  }

  function timestamp(value) {
    if(!Number.isFinite(value))return '—';
    const date=new Date(value);
    if(!Number.isFinite(date.getTime()))return '—';
    const display=new Intl.DateTimeFormat(locale(),{timeZone:'Asia/Qatar',dateStyle:'medium',timeStyle:'short'}).format(date);
    return `<time datetime="${date.toISOString()}">${escape(display)}</time>`;
  }

  async function call(endpoint,page,payload,signal) {
    const url=payload?endpoint:endpoint+'?'+new URLSearchParams({view:'notices',page:String(page)});
    const options={cache:'no-store',credentials:'same-origin',signal};
    if(payload)Object.assign(options,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload)});
    const response=await fetch(url,options);
    if(!response.ok)throw Object.assign(Error('notices'),{status:response.status});
    return response.json();
  }

  function card(row,staff,waiting) {
    const read=row.readAt!=null;
    const facts=[
      [t('Available balance','الرصيد المتاح'),row.availableMinor],
      [t('Held for payout','محجوز للصرف'),row.reservedMinor],
      [t('Total paid','إجمالي المدفوعات'),row.paidMinor]
    ];
    return `<li class="pnotice-card" data-payout-notice-request="${escape(row.requestId)}" data-payout-notice-event="${escape(row.event)}" data-read="${read}">
      <div class="pnotice-card-head"><h3 tabindex="-1">${escape(t(...labels[row.event]))}</h3><strong class="pnotice-amount"><span>${t('Request amount','مبلغ الطلب')}</span> <bdi>${escape(cash(row.amountMinor))}</bdi></strong></div>
      <p class="pnotice-meta">${staff&&row.partnerName?`<bdi dir="auto">${escape(row.partnerName)}</bdi> · `:''}${t('Request','الطلب')} <bdi>${escape(row.requestId)}</bdi></p>
      <dl class="pnotice-facts">${facts.filter(([,value])=>Number.isSafeInteger(value)).map(([label,value])=>`<div><dt>${label}</dt><dd><bdi>${escape(cash(value))}</bdi></dd></div>`).join('')}</dl>
      ${row.event==='declined'&&row.reason?`<p class="pnotice-detail">${t('Reason','سبب الرفض')} · <bdi dir="auto">${escape(row.reason)}</bdi></p>`:''}
      ${row.event==='paid'&&row.reference?`<p class="pnotice-detail">${t('Transfer reference','مرجع التحويل')} · <bdi dir="auto">${escape(row.reference)}</bdi></p>`:''}
      <div class="pnotice-card-foot"><span>${timestamp(row.createdAt)}</span>
      ${read?`<span class="pnotice-read">${t('Read','مقروء')}</span>`:`<button type="button" class="pnotice-text" data-payout-notice-read ${waiting?'disabled':''}>${t('Mark as read','تحديد كمقروء')}</button>`}</div></li>`;
  }

  function mount(root,role,identity,saved) {
    const staff=role==='staff', endpoint=staff?'/api/admin/partners':'/api/partners';
    const regionId='payout-notices-'+role+'-list',scope=role+'/'+identity;
    let open=!!saved?.open,page=integer(saved?.page)?saved.page:0;
    let data=null,controller=null,loadingPage=null,sequence=0,timer=0,alive=true,rowsHTML=null,refreshAfterPage=false;
    const title=t('Payout notifications','إشعارات الصرف');
    root.hidden=false;
    root.dataset.payoutNotices=role;
    root.setAttribute('aria-label',title);
    root.innerHTML=`<button type="button" class="pnotice-toggle" data-payout-notices-toggle aria-expanded="${open}" aria-controls="${regionId}">
      <strong>${title}</strong><span class="pnotice-count" data-payout-notices-unread aria-live="polite">${t('Checking…','جارٍ التحقق…')}</span><span class="pnotice-arrow" aria-hidden="true"></span></button>
      <div class="pnotice-panel" id="${regionId}" ${open?'':'hidden'}><div class="pnotice-tools">
      <p>${t('Balances are as of each update. Times are shown in Qatar time.','تظهر الأرصدة وقت كل إشعار، وتُعرض الأوقات بتوقيت قطر.')}</p>
      <button type="button" class="pnotice-text" data-payout-notices-refresh>${t('Refresh','تحديث')}</button></div>
      <p data-payout-notices-status role="status" aria-live="polite"></p>
      <div class="pnotice-scroll" data-payout-notices-list role="region" aria-label="${title}" tabindex="0"></div>
      <nav class="pnotice-pages" data-payout-notices-pages aria-label="${t('Notification pages','صفحات الإشعارات')}" hidden>
      <button type="button" class="pnotice-text" data-payout-notices-page="prev">${t('Previous','السابق')}</button><span data-payout-notices-position></span>
      <button type="button" class="pnotice-text" data-payout-notices-page="next">${t('Next','التالي')}</button></nav></div>`;
    const find=selector=>root.querySelector(selector);
    const toggle=find('[data-payout-notices-toggle]'),panel=find('.pnotice-panel'),badge=find('[data-payout-notices-unread]');
    const status=find('[data-payout-notices-status]'),list=find('[data-payout-notices-list]'),pager=find('[data-payout-notices-pages]');
    const prev=find('[data-payout-notices-page=prev]'),next=find('[data-payout-notices-page=next]');
    const key=row=>JSON.stringify([scope,row.requestId,row.event]);
    const same=(a,b)=>a.requestId===b.requestId&&a.event===b.event;
    const pageCount=()=>data?Math.max(1,Math.ceil(data.total/data.pageSize)):1;
    const active=()=>alive&&root.isConnected;
    const canShow=row=>typeof row?.requestId==='string'&&Object.hasOwn(labels,row.event)&&(staff?row.event==='requested':row.event!=='requested');
    function findCard(requestId,event) {
      return [...list.querySelectorAll('[data-payout-notice-request]')].find(el=>el.dataset.payoutNoticeRequest===requestId&&el.dataset.payoutNoticeEvent===event);
    }

    function paint(resetScroll=false) {
      const count=data?.unread;
      if(integer(count)){
        if(badge.dataset.count!==String(count)){badge.dataset.count=String(count);badge.textContent=t('Unread','غير مقروءة')+' · '+number(count);}
      }
      else{delete badge.dataset.count;badge.textContent='—';}
      const rows=data?.items||[];
      const html=rows.length?`<ol role="list">${rows.map(row=>card(row,staff,pendingReads.has(key(row)))).join('')}</ol>`:
        data?`<p class="pnotice-empty">${t('No payout notifications yet.','لا توجد إشعارات صرف بعد.')}</p>`:'';
      if(html!==rowsHTML){
        const focused=document.activeElement?.closest('[data-payout-notice-request]');
        const scroll=list.scrollTop;
        list.innerHTML=html;rowsHTML=html;
        list.scrollTop=resetScroll?0:scroll;
        if(focused&&document.activeElement===document.body){
          const replacement=findCard(focused.dataset.payoutNoticeRequest,focused.dataset.payoutNoticeEvent);
          (replacement?.querySelector('[data-payout-notice-read]:enabled')||replacement?.querySelector('h3')||list).focus({preventScroll:true});
        }
      }
      pager.hidden=!data||pageCount()<=1;
      const changingPage=!!controller&&loadingPage!==page;
      prev.disabled=changingPage||page===0;
      next.disabled=changingPage||page+1>=pageCount();
      find('[data-payout-notices-position]').textContent=t('Page ','الصفحة ')+number(page+1)+' / '+number(pageCount());
    }

    function showError(error,marking) {
      status.dataset.feedback='error';
      if(error?.status===401||error?.status===403){
        data=null;page=0;paint();
        status.textContent=t('Sign in with an authorised account to view notifications.','سجّل الدخول بحساب مخوّل لعرض الإشعارات.');
      }else status.textContent=marking?t('Could not confirm the update. Refresh the notifications and try again.','تعذّر تأكيد التحديث. حدّث الإشعارات ثم حاول مجدداً.'):
        t('Could not load notifications. Refresh to try again.','تعذّر تحميل الإشعارات. حدّث القائمة للمحاولة مجدداً.');
      if(!data){delete badge.dataset.count;badge.textContent=t('Unavailable','غير متاحة');}
    }

    async function load(target=page,force=false,moveFocus=false) {
      if(!active()||controller&&loadingPage===target&&!force)return;
      controller?.abort();controller=new AbortController();
      const id=++sequence;loadingPage=target;
      list.setAttribute('aria-busy','true');
      if(target!==page)prev.disabled=next.disabled=true;
      try{
        const result=await call(endpoint,target,null,controller.signal);
        if(!active()||sequence!==id)return;
        if(!integer(result?.page)||!integer(result.unread)||!integer(result.total)||!Number.isSafeInteger(result.pageSize)||result.pageSize<1||!Array.isArray(result.items))throw Error('notices');
        const lastPage=Math.max(0,Math.ceil(result.total/result.pageSize)-1);
        if(result.page>lastPage&&target!==lastPage){load(lastPage,true,moveFocus);return;}
        const changedPage=page!==result.page;
        data={...result,items:result.items.filter(canShow)};page=result.total?result.page:0;
        if(status.dataset.feedback==='error'||changedPage){status.textContent='';delete status.dataset.feedback;}
        controller=null;paint(changedPage);
        if(moveFocus&&open)list.focus({preventScroll:true});
      }catch(error){
        if(!active()||sequence!==id||error.name==='AbortError')return;
        controller=null;paint();showError(error,false);
      }finally{
        if(active()&&sequence===id){
          controller=null;loadingPage=null;list.removeAttribute('aria-busy');
          if(refreshAfterPage){refreshAfterPage=false;load();}
        }
      }
    }

    async function mark(row,button) {
      const id=key(row);
      if(row.readAt!=null||pendingReads.has(id))return;
      const focused=document.activeElement===button;
      pendingReads.add(id);button.disabled=true;
      try{
        const result=await call(endpoint,null,{action:'readPayoutNotice',requestId:row.requestId,event:row.event});
        if(result?.ok!==true)throw Error('notice');
        if(active()){
          const local=data?.items.find(item=>same(item,row));
          if(local&&local.readAt==null){local.readAt=Date.now();data.unread=Math.max(0,data.unread-1);}
          if(controller&&loadingPage===page){
            controller.abort();++sequence;controller=null;loadingPage=null;list.removeAttribute('aria-busy');
          }
          paint();status.dataset.feedback='read';status.textContent=t('Marked as read.','تم تحديد الإشعار كمقروء.');
          if(open&&focused&&document.activeElement===document.body)findCard(row.requestId,row.event)?.querySelector('h3')?.focus({preventScroll:true});
        }
        changed();
      }catch(error){if(active())showError(error,true);else changed();}
      finally{
        pendingReads.delete(id);
        if(active()&&button.isConnected)button.disabled=false;
      }
    }

    function schedule(force) {
      clearTimeout(timer);
      if(active()&&!document.hidden)timer=setTimeout(()=>{
        if(controller&&loadingPage!==page){if(force)refreshAfterPage=true;return;}
        load(page,force);
      },100);
    }
    const invalidate=()=>schedule(true),wake=()=>schedule(false);
    function onStorage(event){if(event.key===channel)invalidate();}
    function click(event){
      const button=event.target.closest('button');
      if(!button||button.disabled||!root.contains(button))return;
      if(button===toggle){
        open=!open;panel.hidden=!open;toggle.setAttribute('aria-expanded',String(open));
        if(open)load();
      }else if(button.hasAttribute('data-payout-notices-refresh'))load(page,true);
      else if(button===prev||button===next){
        const target=page+(button===next?1:-1);
        if(target>=0&&target<pageCount())load(target,false,true);
      }else if(button.hasAttribute('data-payout-notice-read')){
        const node=button.closest('[data-payout-notice-request]');
        const row=data?.items.find(item=>item.requestId===node?.dataset.payoutNoticeRequest&&item.event===node.dataset.payoutNoticeEvent);
        if(row)mark(row,button);
      }
    }
    root.addEventListener('click',click);
    window.addEventListener(channel,invalidate);window.addEventListener('storage',onStorage);
    window.addEventListener('focus',wake);document.addEventListener('visibilitychange',wake);
    const poll=setInterval(()=>{if(active()&&!document.hidden&&!controller)load();},45000);
    load();
    return {refresh:()=>load(loadingPage??page,true),snapshot:()=>({open,page}),dispose:()=>{
      alive=false;++sequence;controller?.abort();clearTimeout(timer);clearInterval(poll);
      root.removeEventListener('click',click);
      window.removeEventListener(channel,invalidate);window.removeEventListener('storage',onStorage);
      window.removeEventListener('focus',wake);document.removeEventListener('visibilitychange',wake);
      root.hidden=true;root.replaceChildren();delete root.dataset.payoutNotices;
    }};
  }
  return {mount,changed};
})();
