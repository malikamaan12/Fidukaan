// Staff access is checked for every read and follow-up write. Keep search terms
// and contact identities out of URLs, persistent browser state and analytics.
const CustomerDesk=(()=>{
  const t=(en,ar)=>studioText(en,ar);
  const num=n=>new Intl.NumberFormat(lang==='ar'?'ar-QA-u-nu-arab':'en-GB').format(n);
  const date=value=>new Intl.DateTimeFormat(lang==='ar'?'ar-QA-u-nu-arab':'en-GB',
    {timeZone:'Asia/Qatar',dateStyle:'medium'}).format(value);
  const statuses={new:['New','جديد'],reviewing:['Reviewing','قيد المراجعة'],quoted:['Quoted','تم التسعير'],
    changes_requested:['Changes requested','تعديلات مطلوبة'],accepted:['Approved','معتمد'],declined:['Declined','مرفوض'],expired:['Expired','منتهي الصلاحية']};
  const groups={all:['All customers','كل العملاء'],members:['Members','الأعضاء'],guests:['Guests','الضيوف'],
    due:['Follow-up due','حان موعد المتابعة'],approved:['With approvals','لديهم طلبات معتمدة'],referred:['Referred','عن طريق شريك']};
  function page(){
    return `<main class="team-page customer-desk">${studioNavigation('#/admin',t('Team workspace','مساحة الفريق'))}
      <div class="team-heading wrap">${teamNavigation('customers')}<h1>${t('Customers','العملاء')}</h1>
      <p>${t('Shop members, seller contacts and enquiries grouped by email. Follow-ups use Doha dates.','أعضاء المتجر وعملاء البائعين والاستفسارات حسب البريد الإلكتروني. مواعيد المتابعة بتوقيت الدوحة.')}</p>
      <div class="desk-links"><a href="#/admin/partners/vendors">${t('Manage vendors','إدارة البائعين')}</a></div></div>
      <section class="wrap" id="admin-root" data-customers>
        <form class="customer-filters" autocomplete="off">
          <label>${t('Name, email, reference, partner or assignee','الاسم أو البريد أو المرجع أو الشريك أو المسؤول')}
            <input type="search" name="search" maxlength="200" dir="auto"></label>
          <label>${t('Show','عرض')}<select name="group">${Object.entries(groups).map(([id,label])=>`<option value="${id}">${t(...label)}</option>`).join('')}</select></label>
          <label>${t('Records','السجلات')}<select name="records"><option value="live">${t('Live','فعلية')}</option><option value="tests">${t('Test only','تجريبية فقط')}</option></select></label>
          <button type="submit">${t('Search','بحث')}</button><button type="button" data-clear>${t('Clear','مسح')}</button>
        </form>
        <p data-feedback role="status"></p><div data-results></div>
      </section>${footer()}</main>`;
  }
  function pager(data){
    const pages=Math.ceil(data.total/data.pageSize);
    return pages<2?'':`<div class="desk-links">
      <button data-step="-1" ${!data.page?'disabled':''}>${t('Previous','السابق')}</button>
      <bdi>${num(data.page+1)} / ${num(pages)}</bdi>
      <button data-step="1" ${data.page+1>=pages?'disabled':''}>${t('Next','التالي')}</button></div>`;
  }
  const identity=row=>`<strong dir="auto">${esc(row.name||t('Customer','عميل'))}</strong><bdi>${esc(row.email)}</bdi>`;
  function directory(data){
    const cards=[['total','all'],['members','members'],['approved','approved'],['due','due']];
    return `<dl class="customer-stats">${cards.map(([field,key])=>`<div><dt>${field==='total'?t('Matching customers','العملاء المطابقون'):t(...groups[key])}</dt><dd>${num(data[field])}</dd></div>`).join('')}</dl>
      <h2 tabindex="-1">${t('Customer directory','دليل العملاء')}</h2>
      ${data.items.map((row,i)=>`<button class="customer-row" data-person="${i}">
        <span>${identity(row)}</span><span>${row.joined?t('Member','عضو'):t('Guest','ضيف')} · ${date(row.latest)}</span>
        <span>${t('Enquiries','الاستفسارات')} · ${num(row.enquiries)} · ${t('Orders','الطلبات')} ${num(row.orders||0)}${row.due?`<b>${t('Due','متابعة مستحقة')} · ${num(row.due)}</b>`:''}</span>
        <span class="desk-action">${t('View history','عرض السجل')}</span></button>`).join('')||`<p>${t('No matching customers. Try clearing your filters.','لا يوجد عملاء مطابقون. جرّب مسح عوامل التصفية.')}</p>`}${pager(data)}`;
  }
  function historyView(person,data){
    return `<button data-return>${t('Back to customers','العودة إلى العملاء')}</button>
      <h2 tabindex="-1">${identity(person)}</h2>
      <p>${person.joined?t('Member since','عضو منذ')+' '+date(person.joined):t('Guest','ضيف')} · ${t('Records','السجلات')} ${num(data.total)}</p>
      ${data.items.map((row,i)=>row.record_type==='contact'||row.record_type==='order'?
        `<article class="customer-case"><h3>${row.record_type==='order'?t('Order','طلب')+' · '+esc(row.service):t('Customer added by seller','عميل أضافه البائع')}</h3>
          <p>${date(row.created_at)} · <bdi>${esc(row.partner)}</bdi></p>
          ${row.record_type==='order'?`<a class="desk-action" href="#/admin/market/orders/${encodeURIComponent(row.id)}">${t('Manage order','إدارة الطلب')} · <bdi>${esc(row.id)}</bdi></a>`:''}</article>`:
        `<article class="customer-case">
        <div class="customer-case-head"><h3>${esc(serviceName(row.service))}</h3><b>${esc(Object.hasOwn(statuses,row.state)?t(...statuses[row.state]):row.state)}</b></div>
        <p>${date(row.created_at)} · <bdi>${esc(row.id)}</bdi></p>
        <p>${identity(row)}</p>
        ${row.partner?`<p>${t('Referred by','إحالة من')} <bdi>${esc(row.partner)}</bdi></p>`:''}
        <div class="desk-links"><a href="#/admin/enquiry/${encodeURIComponent(row.id)}">${t('Manage enquiry','إدارة الاستفسار')}</a></div>
        <details><summary>${t('Follow-up plan','خطة المتابعة')}</summary><div data-plan="${i}"></div></details>
      </article>`).join('')||`<p>${t('No enquiries for this email in this view.','لا توجد استفسارات لهذا البريد في هذا العرض.')}</p>`}${pager(data)}`;
  }
  function mount(){
    const root=document.querySelector('[data-customers]'),form=root.querySelector('form');
    const output=root.querySelector('[data-results]'),feedback=root.querySelector('[data-feedback]');
    let controller,filters={page:0,tests:false},current=null,people=[],detailPage=0;
    async function read(person=null,page=0,focus=true,check=true){
      if(check&&!enquiryDrafts.allow())return;
      controller?.abort();
      controller=new AbortController();
      const {signal}=controller;
      feedback.textContent=t('Loading…','جارٍ التحميل…');
      output.replaceChildren();output.setAttribute('aria-busy','true');
      try{
        const response=await fetch('/api/admin',{method:'POST',signal,cache:'no-store',headers:{'Content-Type':'application/json'},
          body:JSON.stringify({action:'customers',...filters,page,contact:person?.contact||''})});
        if(signal.aborted)return;
        if(response.redirected||[401,403].includes(response.status)){
          people=[];current=null;form.hidden=true;
          feedback.replaceChildren(adminSignIn('#/admin/customers'));return;
        }
        if(!response.ok)throw Error();
        const data=await response.json();
        if(signal.aborted)return;
        current=person;
        if(person)detailPage=page;
        else {filters.page=page;people=data.items;}
        feedback.textContent='';
        output.innerHTML=person?historyView(person,data):directory(data);
        for(const anchor of output.querySelectorAll('[data-plan]')){
          const row=data.items[anchor.dataset.plan];
          bindEnquiryFollowUp(root,row.id,row,anchor);
        }
        if(focus)output.querySelector('h2').focus();
      }catch{
        if(signal.aborted)return;
        feedback.textContent=t('Could not load customer records.','تعذّر تحميل سجلات العملاء.');
        const retry=document.createElement('button');retry.textContent=t('Try again','حاول مجدداً');
        retry.onclick=()=>read(person,page);output.replaceChildren(retry);
      }finally{if(!signal.aborted)output.removeAttribute('aria-busy');}
    }
    form.onsubmit=event=>{
      event.preventDefault();
      if(!enquiryDrafts.allow())return;
      filters={search:form.elements.search.value.trim(),group:form.elements.group.value,tests:form.elements.records.value==='tests',page:0};
      read(null,0,true,false);
    };
    form.querySelector('[data-clear]').onclick=()=>{form.reset();form.requestSubmit();};
    root.onclick=event=>{
      const btn=event.target.closest('button');
      if(!btn)return;
      if(btn.hasAttribute('data-person'))read(people[btn.dataset.person]);
      if(btn.hasAttribute('data-return'))read(null,filters.page);
      if(btn.hasAttribute('data-step'))read(current,(current?detailPage:filters.page)+Number(btn.dataset.step));
    };
    read(null,0,false);
    return ()=>controller?.abort();
  }
  return {page,mount};
})();
