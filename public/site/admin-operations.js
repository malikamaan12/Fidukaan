/* Owner-only enquiry queue, follow-ups and complete filtered exports. */
async function mountAdminEnquirySearch(root) {
  const a=A(),locale=lang,ar=locale==='ar',number=new Intl.NumberFormat(ar?'ar-QA':'en-QA');
  const t=(en,arabic)=>ar?arabic:en;
  const states=['new','reviewing','quoted','changes_requested','accepted','declined','expired'];
  const priorities={normal:t('Normal','عادية'),high:t('High','مرتفعة'),urgent:t('Urgent','عاجلة')};
  adminState.queue??='';adminState.tests??='live';
  root.innerHTML=`<div class="admin-heading"><h2>${t('Daily enquiry desk','متابعة الاستفسارات اليومية')}</h2></div>
    <div class="ops-summary" data-enquiry-summary></div><p class="ops-note ops-summary-note">${t('Counts follow your search, service, status and test filter. Follow-up dates use Doha time.','تتبع الأعداد البحث والخدمة والحالة ومرشح التجارب. مواعيد المتابعة بتوقيت الدوحة.')}</p>
    <div id="pj-queue"></div><section id="reminder-tracker" aria-label="${reminderLabels[locale].title}"></section>
    <div class="admin-filters"><label>${a.search}<input id="admin-search" type="search" maxlength="250" value="${esc(adminState.search)}" placeholder="${t('Name, email, reference or assigned person','الاسم أو البريد أو المرجع أو المكلّف')}"></label>
    <label>${a.service}<select id="admin-service"><option value="">${a.allServices}</option></select></label>
    <label>${a.status}<select id="admin-status"><option value="">${a.allStatuses}</option>${states.map(state=>`<option value="${state}" ${state===adminState.status?'selected':''}>${a[state]}</option>`).join('')}</select></label>
    <label>${t('Follow-ups','المتابعات')}<select data-enquiry-queue><option value="">${t('All follow-ups','كل المتابعات')}</option><option value="due">${t('Due today or overdue','مستحقة اليوم أو متأخرة')}</option><option value="urgent">${t('Urgent','عاجلة')}</option><option value="unplanned">${t('Needs a follow-up plan','بحاجة إلى خطة متابعة')}</option></select></label>
    <label>${t('Enquiry type','نوع الاستفسار')}<select data-enquiry-tests><option value="live">${t('Business enquiries','طلبات العمل')}</option><option value="test">${t('Test enquiries','طلبات تجريبية')}</option><option value="all">${t('All enquiries','كل الاستفسارات')}</option></select></label></div>
    <div class="ops-actions"><button type="button" class="secondary" data-enquiry-refresh>${t('Refresh','تحديث')}</button><button type="button" class="secondary" data-enquiry-reset>${t('Clear filters','مسح التصفية')}</button><button type="button" class="secondary" data-enquiry-export>${t('Export filtered enquiries (CSV)','تصدير الاستفسارات المصفّاة (CSV)')}</button></div>
    <p data-enquiry-export-message class="admin-muted" role="status"></p><p id="admin-count" class="admin-muted" role="status"></p><div id="admin-list"></div>
    <nav class="admin-filters" data-enquiry-pages hidden aria-label="${t('Enquiry pages','صفحات الاستفسارات')}"><button type="button" class="textlink" data-enquiry-prev>${t('Previous','السابق')}</button><span data-enquiry-page></span><button type="button" class="textlink" data-enquiry-next>${t('Next','التالي')}</button></nav>`;
  const find=s=>root.querySelector(s),search=find('#admin-search'),service=find('#admin-service'),status=find('#admin-status'),queue=find('[data-enquiry-queue]'),tests=find('[data-enquiry-tests]');
  const count=find('#admin-count'),list=find('#admin-list'),nav=find('[data-enquiry-pages]'),previous=find('[data-enquiry-prev]'),next=find('[data-enquiry-next]'),exportButton=find('[data-enquiry-export]');
  queue.value=adminState.queue;tests.value=adminState.tests;
  let history=[null],index=0,following=null,generation=0,timer,initial=true;
  const valid=()=>search.isConnected&&lang===locale&&!adminState.id;
  const parameters=limit=>new URLSearchParams({view:'enquiries',limit:String(limit),q:adminState.search||'',service:adminState.service||'',status:adminState.status||'',queue:adminState.queue||'',tests:adminState.tests||'live'});
  async function fetchPage(){
    const current=++generation,params=parameters(50);if(history[index])params.set('cursor',history[index]);
    count.textContent=L().loading;previous.disabled=next.disabled=true;
    try{
      const response=await fetch('/api/admin?'+params,{cache:'no-store'});if(!response.ok)throw Error(String(response.status));
      const result=await response.json();if(!valid()||current!==generation)return;
      if(initial){initial=false;const choices=availableTeamServices(result.recordedServices);const services=[...new Set(['storefront',...choices.map(s=>s.id),...result.recordedServices])];
        service.innerHTML=`<option value="">${a.allServices}</option>`+services.map(id=>`<option value="${esc(id)}">${esc(serviceName(id))}</option>`).join('');service.value=adminState.service||'';
        mountPrintQueue(find('#pj-queue'),id=>{adminState.id=id;showEnquiry(id)});mountReminderDashboard(find('#reminder-tracker'),result.reminderRun,choices);}
      following=result.nextCursor;
      find('[data-enquiry-summary]').innerHTML=[['',t('Matching enquiries','الاستفسارات المطابقة'),'total'],['due',t('Follow-up due','متابعة مستحقة'),'due'],['urgent',t('Urgent','عاجلة'),'urgent'],['unplanned',t('Needs a plan','بحاجة إلى خطة'),'unplanned']].map(([value,label,key])=>`<button type="button" data-enquiry-shortcut="${value}" aria-pressed="${queue.value===value}">${label}<strong>${number.format(result.summary?.[key]||0)}</strong></button>`).join('');
      const start=result.matched?index*50+1:0,end=Math.min(start+result.enquiries.length-1,result.matched);
      count.textContent=result.matched?t(`Showing ${number.format(start)}–${number.format(end)} of ${number.format(result.matched)} matches`,`عرض ${number.format(start)}–${number.format(end)} من ${number.format(result.matched)} نتيجة`):t('No matching enquiries.','لا توجد استفسارات مطابقة.');
      list.innerHTML=result.enquiries.length?`<div class="table-wrap"><table class="admin-table"><thead><tr><th>${a.customer}</th><th>${a.service}</th><th>${a.status}</th><th>${t('Next action','الإجراء التالي')}</th><th>${a.date}</th></tr></thead><tbody>${result.enquiries.map(e=>`<tr><td><button class="linkbutton" data-enquiry="${esc(e.id)}">${esc(e.name)}</button><br><small>${esc(e.email)}</small>${e.is_test?`<br><span class="ops-tag">${t('TEST','تجربة')}</span>`:''}</td><td>${esc(serviceName(e.service))}</td><td><span class="status-badge">${esc(a[e.status]||e.status)}</span><br><span class="ops-tag ${e.priority==='urgent'?'ops-tag-urgent':''}">${esc(priorities[e.priority]||priorities.normal)}</span></td><td>${e.follow_up_on?`<bdi>${esc(e.follow_up_on)}</bdi>${e.follow_up_on<=result.today&&!['declined','expired'].includes(e.status)?` <span class="ops-tag">${t('Due','مستحقة')}</span>`:''}`:'—'}<br><small dir="auto">${esc(e.assigned_to||'')}</small><p class="ops-note" dir="auto">${esc(e.next_action||'')}</p></td><td>${dateText(e.created_at,locale)}</td></tr>`).join('')}</tbody></table></div>`:`<p>${a.empty}</p>`;
      nav.hidden=!index&&!following;previous.disabled=index===0;next.disabled=!following;find('[data-enquiry-page]').textContent=t('Page ','الصفحة ')+number.format(index+1);
    }catch(error){if(!valid()||current!==generation)return;list.replaceChildren();find('[data-enquiry-summary]').replaceChildren();nav.hidden=true;
      count.textContent=error.message==='403'?L().unauth:t('Enquiries could not be loaded.','تعذّر تحميل الاستفسارات.');
      if(error.message==='403'){const login=document.createElement('a');login.className='textlink';login.href='/signin-with-chatgpt?return_to='+encodeURIComponent('/site/?lang='+locale+'#/admin');login.textContent=t('Sign in with your admin account','تسجيل الدخول بحساب المسؤول');login.target='_top';list.append(login);}}
  }
  function filter(delay){clearTimeout(timer);generation++;Object.assign(adminState,{search:search.value,service:service.value,status:status.value,queue:queue.value,tests:tests.value});history=[null];index=0;following=null;nav.hidden=true;if(delay)timer=setTimeout(fetchPage,160);else fetchPage();}
  list.onclick=event=>{const button=event.target.closest('[data-enquiry]');if(button){location.hash='#/admin/enquiry/'+encodeURIComponent(button.dataset.enquiry);}};
  find('[data-enquiry-summary]').onclick=event=>{const button=event.target.closest('[data-enquiry-shortcut]');if(button){queue.value=button.dataset.enquiryShortcut;filter(false);}};
  search.oninput=()=>filter(true);service.onchange=status.onchange=queue.onchange=tests.onchange=()=>filter(false);
  find('[data-enquiry-refresh]').onclick=()=>filter(false);
  find('[data-enquiry-reset]').onclick=()=>{search.value=service.value=status.value=queue.value='';tests.value='live';filter(false);};
  next.onclick=()=>{if(following){history[++index]=following;fetchPage();}};previous.onclick=()=>{if(index){index--;fetchPage();}};
  exportButton.onclick=async()=>{
    const message=find('[data-enquiry-export-message]'),params=parameters(500),rows=[];exportButton.disabled=true;message.textContent=t('Preparing export…','جارٍ تجهيز التصدير…');
    try{for(;;){const response=await fetch('/api/admin?'+params,{cache:'no-store'});if(!response.ok)throw Error();const data=await response.json();if(!valid())return;
        if(data.matched>10000){message.textContent=t('Narrow the filters to 10,000 enquiries or fewer before exporting.','ضيّق التصفية إلى ١٠٬٠٠٠ استفسار أو أقل قبل التصدير.');return;}
        rows.push(...data.enquiries);if(!data.nextCursor)break;params.set('cursor',data.nextCursor);}
      DukaanOperations.download([['Reference','Customer','Email','Service','Status','Priority','Follow-up (Doha)','Assigned to','Next action','Test enquiry','Created (Doha)'],...rows.map(e=>[e.id,e.name,e.email,serviceName(e.service),e.status,e.priority,e.follow_up_on,e.assigned_to,e.next_action,e.is_test?'Yes':'No',DukaanOperations.today(new Date(e.created_at))])],'fidukaan-enquiries-'+DukaanOperations.today()+'.csv');
      message.textContent=t(`Exported ${rows.length} enquiries.`,`تم تصدير ${number.format(rows.length)} استفساراً.`);
    }catch{if(valid())message.textContent=L().error;}finally{exportButton.disabled=false;}
  };
  await fetchPage();
}

async function bindStaffArtwork(root,id){
  const form=root.querySelector('#update-enquiry');
  if(!form)return;
  const ar=lang==='ar',t=(en,arabic)=>ar?arabic:en;
  const endpoint='/api/admin/artwork',query=endpoint+'?id='+encodeURIComponent(id);
  const section=document.createElement('details');section.className='form admin-box';
  const title=document.createElement('summary');title.textContent=t('Original artwork and retention','الأعمال الأصلية والاحتفاظ بالملفات');
  const body=document.createElement('div');section.append(title,body);
  form.after(section);
  const live=()=>section.isConnected&&adminState.id===id;
  function draw(data) {
    if(!live())return;
    const state=data.state;
    if(state==='none'){section.remove();return;}
    if(state==='erased'){body.textContent=t('Original files erased on ','مُسحت الملفات الأصلية بتاريخ ')+dateText(data.erasedAt,ar?'ar':'en');return;}
    if(state==='storage_review'){body.textContent=t('The storage record needs individual review before the originals can be removed.',
      'يحتاج سجل التخزين إلى مراجعة فردية قبل مسح الملفات الأصلية.');return;}
    if(state==='active'){
      body.textContent=t('This enquiry is open or still needs its originals. Close the enquiry and any open quotes, or complete its production job first.',
        'هذا الاستفسار مفتوح أو ما زال يحتاج إلى ملفاته الأصلية. أغلق الاستفسار والعروض المفتوحة أو أكمل مهمة الإنتاج أولاً.');return;
    }
    body.innerHTML=`<p>${t('Permanent removal covers the original files for this enquiry. Quotes, production specifications and financial history remain on record.',
      'سيجري المسح النهائي للملفات الأصلية لهذا الاستفسار. تبقى عروض الأسعار ومواصفات الإنتاج والسجلات المالية محفوظة.')}</p>
      ${state==='processing'?`<p>${t('Removal is pending. Retry to finish deleting these files.','المسح قيد التنفيذ. أعد المحاولة لإكمال حذف هذه الملفات.')}</p>`:''}
      <form><label>${t('Type the full enquiry reference','اكتب مرجع الاستفسار كاملاً')} <bdi dir="ltr">${esc(id)}</bdi>
      <input name="confirmation" dir="ltr" required autocomplete="off"></label>
      ${state==='confirm_fulfilment'?`<label><input type="checkbox" name="fulfilled" required> ${t('I verified fulfilment is complete for this enquiry.','تحققت من اكتمال تنفيذ هذا الاستفسار.')}</label>`:''}
      <label><input type="checkbox" name="erase" required> ${t('Permanently erase these originals.','أوافق على مسح هذه الملفات الأصلية نهائياً.')}</label>
      <button type="submit" class="textlink">${t('Erase originals for this enquiry','مسح أصول هذا الاستفسار')}</button><p role="status"></p></form>`;
    const edit=body.querySelector('form');
    edit.onsubmit=async event=>{
      event.preventDefault();const message=edit.querySelector('[role=status]'),confirm=edit.elements.confirmation;
      if(confirm.value!==id||!edit.elements.erase.checked){message.textContent=t('Enter the exact reference and confirm removal.','اكتب المرجع كما يظهر وأكّد المسح.');confirm.focus();return;}
      const submit=edit.querySelector('button');submit.disabled=true;
      try{
        const response=await fetch(endpoint,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({id,confirmation:confirm.value,
          eraseOriginals:true,fulfilmentComplete:!!edit.elements.fulfilled?.checked})});
        if(!response.ok)throw Error(String(response.status));
        if(!live())return;
        await showEnquiry(id);
        const updated=root.querySelector('[data-artwork-retention]');if(updated)updated.open=true;
      }catch(error){
        message.textContent=error.message==='409'?t('Refresh and check the enquiry’s current status.','حدّث الصفحة وتحقق من حالة الاستفسار الحالية.'):
          t('Removal could not finish. Reopen this panel to check and retry.','تعذّر إكمال المسح. افتح اللوحة مجدداً للتحقق وإعادة المحاولة.');
        submit.disabled=false;
      }
    };
  }
  section.setAttribute('data-artwork-retention','');
  section.ontoggle=async()=>{
    if(!section.open)return;
    body.textContent=t('Checking original files…','جارٍ التحقق من الملفات الأصلية…');
    try{const response=await fetch(query,{cache:'no-store'});if(!response.ok)throw Error();draw(await response.json());}
    catch{if(live())body.textContent=t('The file status could not be loaded. Reopen to retry.','تعذّر تحميل حالة الملفات. افتح اللوحة مجدداً لإعادة المحاولة.');}
  };
}
