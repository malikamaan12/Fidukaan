(() => {
  const endpoint = '/api/admin/partners';
  const changeEvent = 'dukaan-payout-email-delivery-updated';
  const noticesEvent = 'dukaan-payout-notices-updated';
  const inFlight = new Set();
  let serial = 0;

  const filters = {all:['All','الكل'],pending:['Pending','قيد الانتظار'],sent:['Sent','أُرسلت'],failed:['Failed','تعذّر الإرسال']};
  const events = {
    requested:['New payout request','طلب صرف جديد'],approved:['Payout approved','تمت الموافقة على الصرف'],
    declined:['Payout declined','رُفض طلب الصرف'],paid:['Payment completed','تم صرف المستحقات']
  };
  const states = {
    pending:['Queued','في قائمة الانتظار'],sending:['Sending','جارٍ الإرسال'],uncertain:['Checking receipt','جارٍ التحقق من الاستلام'],
    sent:filters.sent,failed:filters.failed
  };
  const blocks = {
    sender:['A configured sender is required.','يتطلب الإرسال إعداد بريد المُرسِل.'],
    recipient:['Check the current staff email address.','تحقّق من عنوان البريد الحالي للفريق.'],
    gateway:['Waiting for the original sender and delivery service.','بانتظار إعدادات المُرسِل وخدمة الإرسال الأصلية.'],
    earlier:['Waiting for an earlier email about this request.','بانتظار إرسال رسالة سابقة تخصّ هذا الطلب.']
  };
  const outcomes = {
    sent:['The delivery service accepted the email.','قبلت خدمة الإرسال الرسالة.'],
    failed:['The delivery service reported a failure.','أفادت خدمة الإرسال بتعذّر إرسال الرسالة.'],
    uncertain:['Dukaan is checking whether the delivery service accepted the email.','يتحقّق دكان مما إذا كانت خدمة الإرسال قد قبلت الرسالة.'],
    changed:['The delivery status has changed.','تغيّرت حالة الإرسال.']
  };

  const t = (en,ar) => studioText(en,ar);
  const escape = value => String(value ?? '').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const integer = value => Number.isSafeInteger(value) && value >= 0;
  const keyOf = (id,event) => JSON.stringify([id,event]);

  async function request(query,payload,signal) {
    const url=query ? endpoint+'?'+new URLSearchParams(query) : endpoint;
    const options={cache:'no-store',credentials:'same-origin',signal};
    if(payload)Object.assign(options,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload)});
    const response=await fetch(url,options);
    const body=await response.json().catch(()=>null);
    if(!response.ok)throw Object.assign(Error(body?.error || ''),{status:response.status});
    return body;
  }

  function publishChange() {
    window.dispatchEvent(new Event(changeEvent));
    try {localStorage.setItem(changeEvent,crypto.randomUUID());} catch {}
  }

  function mount(root,saved) {
    const id='payout-email-panel-'+(++serial);
    const locale=document.documentElement.lang.split('-')[0]==='ar'?'ar-QA-u-nu-arab':'en-QA';
    const numbers=new Intl.NumberFormat(locale);
    const currency=new Intl.NumberFormat(locale,{style:'currency',currency:'QAR'});
    const dates=new Intl.DateTimeFormat(locale,{calendar:'gregory',timeZone:'Asia/Qatar',dateStyle:'medium',timeStyle:'short'});
    const expanded=new Set(Array.isArray(saved?.expanded)?saved.expanded:[]);
    let open=saved?.open===true,filter=Object.hasOwn(filters,saved?.status)?saved.status:'all';
    let page=integer(saved?.page)?saved.page:0, data=null,configured=null,counts=null;
    let controller=null,sequence=0,disposed=false,fresh=false,readError=false,markup='',lastView='';
    const title=t('Payout email delivery','إرسال رسائل الصرف');
    root.classList.add('payout-notices','payout-email-dashboard');
    root.setAttribute('aria-label',title);
    root.hidden=false;
    root.innerHTML=`<button type="button" class="pnotice-toggle" data-payout-email-toggle aria-expanded="${open}" aria-controls="${id}">
      <strong>${title}</strong><span class="pnotice-count" data-payout-email-summary aria-live="polite">${t('Checking…','جارٍ التحقق…')}</span>
      <span class="pnotice-arrow" aria-hidden="true"></span></button>
      <div id="${id}" class="pnotice-panel" ${open?'':'hidden'}>
      <p class="pemail-setup" data-payout-email-setup hidden>${t('Configure the sender address and email delivery service to send payout emails. Payout notifications are available in the dashboard.','أعدّ عنوان المُرسِل وخدمة إرسال البريد لتفعيل رسائل الصرف. تظهر إشعارات الصرف في لوحة التحكم.')}</p>
      <div class="pemail-toolbar"><div class="pemail-filters" role="group" aria-label="${t('Filter by delivery status','تصفية حسب حالة الإرسال')}">${Object.entries(filters).map(([value,label])=>`<button type="button" class="pemail-filter" data-payout-email-filter="${value}" aria-pressed="${value===filter}">${t(...label)} <span data-count>—</span></button>`).join('')}</div>
      <button type="button" class="pnotice-text" data-payout-email-refresh>${t('Refresh','تحديث')}</button></div>
      <p class="pemail-feedback" data-payout-email-feedback role="status" aria-live="polite"></p>
      <div class="pemail-list" data-payout-email-list role="region" aria-label="${t('Email history','سجل البريد الإلكتروني')}" tabindex="0"></div>
      <nav class="pnotice-pages pemail-pages" data-payout-email-pages aria-label="${t('Email history pages','صفحات سجل البريد الإلكتروني')}" hidden>
      <button type="button" class="pnotice-text" data-payout-email-page="prev">${t('Previous','السابق')}</button><span data-payout-email-position></span>
      <button type="button" class="pnotice-text" data-payout-email-page="next">${t('Next','التالي')}</button></nav></div>`;

    const find=selector=>root.querySelector(selector);
    const toggle=find('[data-payout-email-toggle]'),panel=find('.pnotice-panel'),summary=find('[data-payout-email-summary]');
    const list=find('[data-payout-email-list]'),feedback=find('[data-payout-email-feedback]'),pager=find('[data-payout-email-pages]');
    const prev=find('[data-payout-email-page=prev]'),next=find('[data-payout-email-page=next]');
    const filterButtons=[...root.querySelectorAll('[data-payout-email-filter]')];
    const active=()=>!disposed&&root.isConnected;
    const visibleData=()=>data?.status===filter&&data.page===page?data:null;
    const totalPages=result=>Math.max(1,Math.ceil(result.total/result.pageSize));
    const cash=minor=>integer(minor)?currency.format(minor/100):'—';
    const timestamp=value=>{
      if(!integer(value))return '—';
      const date=new Date(value);
      return Number.isFinite(date.getTime())?`<time datetime="${date.toISOString()}">${escape(dates.format(date))}</time>`:'—';
    };
    const eligible=row=>configured===true&&row?.status==='failed'&&row.deliveryState==='failed'&&row.canRetry===true&&!row.retryBlock&&integer(row.attempts);
    const cardKey=element=>keyOf(element.dataset.payoutEmailRequest,element.dataset.payoutEmailEvent);

    function captureDetails() {
      for(const card of list.querySelectorAll('[data-payout-email-request]')){
        const key=cardKey(card);
        if(card.querySelector('details').open)expanded.add(key);else expanded.delete(key);
      }
    }

    function card(row) {
      const key=keyOf(row.requestId,row.event);
      const facts=[
        [t('Request ID','رقم الطلب'),`<bdi dir="ltr">${escape(row.requestId)}</bdi>`],
        [t('Created · Qatar time','وقت الإنشاء بتوقيت قطر'),timestamp(row.createdAt)],
        [t('Attempts','عدد المحاولات'),escape(numbers.format(row.attempts))]
      ];
      if(integer(row.attemptedAt))facts.push([t('Last attempt · Qatar time','آخر محاولة بتوقيت قطر'),timestamp(row.attemptedAt)]);
      if(integer(row.sentAt))facts.push([t('Accepted · Qatar time','وقت القبول بتوقيت قطر'),timestamp(row.sentAt)]);
      if(integer(row.availableMinor))facts.push([t('Available balance at the time','الرصيد المتاح عند صدور الإشعار'),`<bdi>${escape(cash(row.availableMinor))}</bdi>`]);
      let hint='';
      if(Object.hasOwn(blocks,row.retryBlock)&&!(row.retryBlock==='sender'&&configured===false))hint=t(...blocks[row.retryBlock]);
      else if(row.deliveryState==='sent')hint=t('The delivery service accepted this email.','قبلت خدمة الإرسال هذه الرسالة.');
      else if(row.deliveryState==='uncertain')hint=t('The delivery service has yet to confirm acceptance.','لم تؤكّد خدمة الإرسال قبول الرسالة بعد.');
      const recipient=row.recipient?`<bdi dir="ltr">${escape(row.recipient)}</bdi>`:t('Awaiting staff email address','بانتظار بريد الفريق');
      return `<li class="pemail-row" data-payout-email-request="${escape(row.requestId)}" data-payout-email-event="${escape(row.event)}" data-payout-email-status="${row.status}" data-payout-email-state="${row.deliveryState}">
        <div class="pemail-row-head"><h3 tabindex="-1">${escape(t(...events[row.event]))}</h3><strong class="pemail-amount"><bdi>${escape(cash(row.amountMinor))}</bdi></strong>
        <span class="pemail-state">${escape(t(...states[row.deliveryState]))}</span></div>
        <p class="pemail-meta">${row.partnerName?`<bdi dir="auto">${escape(row.partnerName)}</bdi><span aria-hidden="true"> · </span>`:''}${t('To','إلى')} ${recipient}</p>
        <div class="pemail-row-foot"><details ${expanded.has(key)?'open':''}><summary>${t('Delivery details','تفاصيل الإرسال')}</summary>
        <dl>${facts.map(([label,value])=>`<div><dt>${label}</dt><dd>${value}</dd></div>`).join('')}</dl></details>
        ${eligible(row)?`<button type="button" class="pemail-retry" data-payout-email-retry aria-label="${escape(t('Retry email to ','إعادة إرسال الرسالة إلى ')+row.recipient)}">${t('Retry email','إعادة الإرسال')}</button>`:''}</div>
        ${hint?`<p class="pemail-hint">${escape(hint)}</p>`:''}</li>`;
    }

    function lockButtons() {
      for(const button of list.querySelectorAll('[data-payout-email-retry]')){
        button.disabled=!fresh||inFlight.has(cardKey(button.closest('[data-payout-email-request]')));
      }
    }

    function paint() {
      const all=counts?counts.pending+counts.sent+counts.failed:0;
      const text=configured===false?t('Setup needed','يلزم إعداد البريد'):counts?
        (counts.failed?t('Failed','تعذّر الإرسال')+' · '+numbers.format(counts.failed):
         counts.pending?t('Pending','قيد الانتظار')+' · '+numbers.format(counts.pending):
         counts.sent?t('Sent','أُرسلت')+' · '+numbers.format(counts.sent):t('No emails yet','لا توجد رسائل بعد')):readError?t('Unavailable','غير متاح'):t('Checking…','جارٍ التحقق…');
      if(summary.textContent!==text)summary.textContent=text;
      summary.dataset.alert=configured===false||!!counts?.failed?'true':'false';
      find('[data-payout-email-setup]').hidden=configured!==false;
      for(const button of filterButtons){
        const status=button.dataset.payoutEmailFilter;
        button.setAttribute('aria-pressed',String(filter===status));
        button.querySelector('[data-count]').textContent=counts?numbers.format(status==='all'?all:counts[status]):'—';
      }

      captureDetails();
      const result=visibleData(),view=filter+'/'+page;
      const html=result?.items.length?`<ol role="list">${result.items.map(card).join('')}</ol>`:
        result?`<p class="pemail-empty">${t('No emails match this status.','لا توجد رسائل بهذه الحالة.')}</p>`:
        readError?'':`<p class="pemail-empty">${t('Loading emails…','جارٍ تحميل الرسائل…')}</p>`;
      if(html!==markup||lastView!==view){
        const focus=document.activeElement,focused=list.contains(focus)?focus.closest('[data-payout-email-request]'):null;
        const wasRetry=focus?.hasAttribute('data-payout-email-retry');
        const top=lastView===view?list.scrollTop:0;
        list.innerHTML=html;markup=html;lastView=view;list.scrollTop=top;
        lockButtons();
        if(focused&&open){
          const replacement=[...list.querySelectorAll('[data-payout-email-request]')].find(node=>cardKey(node)===cardKey(focused));
          const control=replacement?.querySelector(wasRetry?'[data-payout-email-retry]:enabled':'summary');
          (control||replacement?.querySelector('h3')||list).focus({preventScroll:true});
        }
      } else lockButtons();

      const pages=result?totalPages(result):1;
      pager.hidden=!result||pages<=1;prev.disabled=page===0;next.disabled=page+1>=pages;
      find('[data-payout-email-position]').textContent=t('Page ','الصفحة ')+numbers.format(page+1)+' / '+numbers.format(pages);
    }

    function notify(message,kind='') {
      feedback.textContent=message;
      feedback.dataset.kind=kind;
    }

    function deny() {
      data=null;counts=null;configured=null;fresh=false;readError=true;
      notify(t('Sign in with an authorised staff account to view email delivery.','سجّل الدخول بحساب فريق مخوّل لعرض سجل الإرسال.'),'read-error');
      paint();expanded.clear();
    }

    async function load(force=false,focusList=false) {
      if(!active()||(controller&&!force))return;
      controller?.abort();
      const id=++sequence,read=new AbortController();controller=read;
      fresh=false;readError=false;list.setAttribute('aria-busy','true');paint();
      try {
        const result=await request({view:'payoutEmails',status:filter,page:String(page)},null,read.signal);
        if(!active()||sequence!==id)return;
        if(result?.status!==filter||typeof result.configured!=='boolean'||!integer(result.total)||!integer(result.page)||
            !integer(result.pageSize)||result.pageSize<1||!['failed','sent','pending'].every(k=>integer(result.counts?.[k]))||!Array.isArray(result.items))throw Error('invalid');
        configured=result.configured;counts=result.counts;
        const last=totalPages(result)-1;
        if(result.page>last){page=last;return load(true,focusList);}
        data={...result,items:result.items.filter(r=>typeof r?.requestId==='string'&&Object.hasOwn(events,r.event)&&
          Object.hasOwn(states,r.deliveryState)&&['pending','failed','sent'].includes(r.status)&&integer(r.attempts))};
        page=result.page;fresh=true;
        if(feedback.dataset.kind==='read-error')notify('');
        paint();
        if(focusList&&open)list.focus({preventScroll:true});
      } catch(error) {
        if(!active()||sequence!==id||error.name==='AbortError')return;
        if(error.status===401||error.status===403){deny();return;}
        readError=true;
        notify(t('Could not update email history. Refresh to try again.','تعذّر تحديث سجل البريد. حدّث القائمة للمحاولة مجدداً.'),'read-error');paint();
      } finally {
        if(active()&&sequence===id){controller=null;list.removeAttribute('aria-busy');}
      }
    }

    async function retry(row) {
      const key=keyOf(row.requestId,row.event);
      if(!fresh||!eligible(row)||inFlight.has(key))return;
      inFlight.add(key);lockButtons();
      notify(t('Requesting another delivery attempt…','جارٍ طلب إعادة الإرسال…'));
      try {
        const result=await request(null,{action:'retryPayoutEmail',requestId:row.requestId,event:row.event,attempts:row.attempts});
        if(!Object.hasOwn(outcomes,result?.outcome))throw Error('unconfirmed');
        if(active())notify(t(...outcomes[result.outcome]),result.outcome==='failed'?'error':'');
      } catch(error) {
        if(active()){
          if(error.status===401||error.status===403)deny();
          else if(error.message==='mail_unconfigured')notify(t('Configure the sender and delivery service before retrying.','أعدّ المُرسِل وخدمة البريد قبل إعادة المحاولة.'),'error');
          else if(error.message==='retry_unavailable'||error.message==='not_found')notify(t('This email is no longer available to retry.','لم تعد إعادة إرسال هذه الرسالة متاحة.'));
          else notify(t('The attempt could not be confirmed. Check the latest delivery status.','تعذّر تأكيد المحاولة. تحقّق من أحدث حالة للإرسال.'),'error');
        }
      } finally {
        if(active()){fresh=false;lockButtons();}
        inFlight.delete(key);publishChange();
      }
    }

    function click(event) {
      const button=event.target.closest('button');
      if(!button||button.disabled||!root.contains(button))return;
      if(button===toggle){
        open=!open;panel.hidden=!open;toggle.setAttribute('aria-expanded',String(open));
        if(open)load();
      }else if(button.hasAttribute('data-payout-email-refresh'))load(true);
      else if(button.hasAttribute('data-payout-email-filter')){
        const value=button.dataset.payoutEmailFilter;
        if(Object.hasOwn(filters,value)&&value!==filter){filter=value;page=0;notify('');load(true);}
      }else if(button===prev||button===next){
        const target=page+(button===next?1:-1),result=visibleData();
        if(result&&target>=0&&target<totalPages(result)){page=target;notify('');load(true,true);}
      }else if(button.hasAttribute('data-payout-email-retry')){
        const node=button.closest('[data-payout-email-request]');
        const row=visibleData()?.items.find(item=>keyOf(item.requestId,item.event)===cardKey(node));
        if(row)retry(row);
      }
    }

    const refresh=()=>load(true);
    const invalidate=()=>{fresh=false;lockButtons();if(!document.hidden)refresh();};
    const wake=()=>{if(!document.hidden)load();};
    const storage=event=>{if(event.key===changeEvent||event.key===noticesEvent)invalidate();};
    root.addEventListener('click',click);
    window.addEventListener(changeEvent,invalidate);window.addEventListener(noticesEvent,invalidate);
    window.addEventListener('storage',storage);window.addEventListener('focus',wake);document.addEventListener('visibilitychange',wake);
    const poll=setInterval(()=>{if(open&&!document.hidden)load();},45000);
    load();
    return {
      refresh,
      snapshot(){captureDetails();return {open,status:filter,page,expanded:[...expanded]};},
      dispose(){
        disposed=true;sequence++;controller?.abort();clearInterval(poll);
        window.removeEventListener(changeEvent,invalidate);window.removeEventListener(noticesEvent,invalidate);
        window.removeEventListener('storage',storage);window.removeEventListener('focus',wake);document.removeEventListener('visibilitychange',wake);
        root.removeEventListener('click',click);root.hidden=true;root.replaceChildren();
      }
    };
  }
  window.dukaanPayoutEmailDashboard={mount};
})();
