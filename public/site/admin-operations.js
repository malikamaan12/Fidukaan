/* Bilingual owner workspace for the full enquiry archive and its original artwork. */
async function mountAdminEnquirySearch(root) {
  const a=A(),locale=lang,ar=locale==='ar',number=new Intl.NumberFormat(ar?'ar-QA':'en-QA');
  const t=(en,arabic)=>ar?arabic:en;
  const states=['new','reviewing','quoted','changes_requested','accepted','declined','expired'];
  root.innerHTML=`<div class="admin-heading"><h2>${a.filters}</h2></div><div id="pj-queue"></div>
    <section id="reminder-tracker" aria-label="${reminderLabels[locale].title}"></section>
    <div class="admin-filters"><label>${a.search}<input id="admin-search" type="search" maxlength="250" value="${esc(adminState.search)}"
      placeholder="${t('Name, email or enquiry reference','الاسم أو البريد أو مرجع الاستفسار')}"></label>
    <label>${a.service}<select id="admin-service"><option value="">${a.allServices}</option></select></label>
    <label>${a.status}<select id="admin-status"><option value="">${a.allStatuses}</option>${states.map(state=>`<option value="${state}" ${state===adminState.status?'selected':''}>${a[state]}</option>`).join('')}</select></label></div>
    <p id="admin-count" class="admin-muted" role="status"></p><div id="admin-list"></div>
    <nav class="admin-filters" data-enquiry-pages hidden aria-label="${t('Enquiry pages','صفحات الاستفسارات')}">
    <button type="button" class="textlink" data-enquiry-prev>${t('Previous','السابق')}</button>
    <span data-enquiry-page></span><button type="button" class="textlink" data-enquiry-next>${t('Next','التالي')}</button></nav>`;
  const find=selector=>root.querySelector(selector),search=find('#admin-search'),service=find('#admin-service'),status=find('#admin-status');
  const count=find('#admin-count'),list=find('#admin-list'),nav=find('[data-enquiry-pages]'),previous=find('[data-enquiry-prev]'),next=find('[data-enquiry-next]');
  let history=[null],index=0,following=null,generation=0,timer,initial=true;
  const valid=()=>search.isConnected&&lang===locale&&!adminState.id;
  async function fetchPage() {
    const current=++generation;
    const params=new URLSearchParams({view:'enquiries',limit:'50',q:adminState.search||'',service:adminState.service||'',status:adminState.status||''});
    if(history[index])params.set('cursor',history[index]);
    count.textContent=L().loading;previous.disabled=next.disabled=true;
    try{
      const response=await fetch('/api/admin?'+params,{cache:'no-store'});
      if(!response.ok)throw Error(String(response.status));
      const result=await response.json();
      if(!valid()||current!==generation)return;
      if(initial){
        initial=false;
        const choices=availableTeamServices(result.recordedServices);
        const services=[...new Set(['storefront',...choices.map(s=>s.id),...result.recordedServices])];
        service.innerHTML=`<option value="">${a.allServices}</option>`+services.map(id=>`<option value="${esc(id)}">${esc(serviceName(id))}</option>`).join('');
        service.value=adminState.service||'';
        mountPrintQueue(find('#pj-queue'),id=>{adminState.id=id;showEnquiry(id)});
        mountReminderDashboard(find('#reminder-tracker'),result.reminderRun,choices);
      }
      following=result.nextCursor;
      const start=result.matched?index*50+1:0,end=Math.min(start+result.enquiries.length-1,result.matched);
      count.textContent=result.matched?t(`Showing ${number.format(start)}–${number.format(end)} of ${number.format(result.matched)} matches · ${number.format(result.total)} enquiries in total`,
        `عرض ${number.format(start)}–${number.format(end)} من ${number.format(result.matched)} نتيجة · إجمالي الاستفسارات ${number.format(result.total)}`):
        t(`0 matches · ${number.format(result.total)} enquiries in total`,`لا توجد نتائج مطابقة · إجمالي الاستفسارات ${number.format(result.total)}`);
      list.innerHTML=result.enquiries.length?`<div class="table-wrap"><table class="admin-table"><thead><tr><th>${a.customer}</th><th>${a.service}</th><th>${a.status}</th><th>${a.date}</th></tr></thead><tbody>${result.enquiries.map(e=>`<tr><td><button class="linkbutton" data-enquiry="${esc(e.id)}">${esc(e.name)}</button><br><small>${esc(e.email)}</small></td><td>${esc(serviceName(e.service))}</td><td><span class="status-badge">${esc(a[e.status]||e.status)}</span></td><td>${dateText(e.created_at,locale)}</td></tr>`).join('')}</tbody></table></div>`:`<p>${a.empty}</p>`;
      nav.hidden=!index&&!following;previous.disabled=index===0;next.disabled=!following;
      find('[data-enquiry-page]').textContent=t('Page ','الصفحة ')+number.format(index+1);
    }catch(error){
      if(!valid()||current!==generation)return;
      list.replaceChildren();nav.hidden=true;
      count.textContent=error.message==='403'?L().unauth:t('Enquiries could not be loaded.','تعذّر تحميل الاستفسارات.');
      if(error.message==='403'){
        const login=document.createElement('a');login.className='textlink';
        login.href='/signin-with-chatgpt?return_to='+encodeURIComponent('/site/?lang='+locale+'#/admin');
        login.textContent=t('Sign in with your admin account','تسجيل الدخول بحساب المسؤول');
        login.target='_top';list.append(login);
      }
      if(error.message!=='403'){const retry=document.createElement('button');retry.type='button';retry.className='textlink';
        retry.textContent=t('Try again','إعادة المحاولة');retry.onclick=fetchPage;list.append(retry);}
    }
  }
  function filter(delay){
    clearTimeout(timer);generation++;adminState.search=search.value;adminState.service=service.value;adminState.status=status.value;
    history=[null];index=0;following=null;nav.hidden=true;
    if(delay)timer=setTimeout(fetchPage,160);else fetchPage();
  }
  list.onclick=event=>{const button=event.target.closest('[data-enquiry]');if(button){adminState.id=button.dataset.enquiry;showEnquiry(adminState.id);}};
  search.oninput=()=>filter(true);service.onchange=status.onchange=()=>filter(false);
  next.onclick=()=>{if(following){history[++index]=following;fetchPage();}};
  previous.onclick=()=>{if(index){index--;fetchPage();}};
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
