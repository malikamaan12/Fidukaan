/* Owner workspace for the quotation reminder ledger. */
const reminderFilter = {bucket:null, service:'', page:0};
const reminderLabels = {
  en:{title:'Quote reminders',pending:'Pending',sent:'Sent',failed:'Failed',service:'Filter reminders by service',refresh:'Refresh',customer:'Customer and service',quote:'Quote',tracking:'Reminder activity',actions:'Action',due:'Due at the next check',scheduled:'Scheduled',sending:'Sending',uncertain:'Awaiting confirmation',accepted:'Accepted by the email gateway',rejected:'Gateway confirmed non-delivery',window:'Reminder window opens',expires:'Expires',confirmed:'Confirmed',last:'Last attempt',attempts:'Attempts',retry:'Retry reminder',check:'Check delivery',email_setup:'Awaiting customer email setup',original_setup:'Original email settings required',closed:'Quote closed',empty:'No reminders in this view.',previous:'Previous',next:'Next',page:'Page',of:'of',working:'Updating reminder…',loading:'Loading reminders…',loadError:'Could not load reminders. Try Refresh.',en:'English',ar:'Arabic',zone:'Doha time',
    outcomes:{sent:'Reminder sent.',already_sent:'This reminder was already sent.',confirmed_sent:'The gateway confirmed the earlier send.',confirmed_failed:'The gateway confirmed non-delivery. Check the Failed list to retry.',failed:'The gateway confirmed that this attempt failed.',uncertain:'Delivery is unconfirmed. Use Check delivery in Pending.',unconfirmed:'The gateway has not confirmed the outcome yet.',changed:'Another team member updated this reminder.',changed_or_closed:'The quote or reminder has changed. The list has been refreshed.',in_progress:'An attempt is already in progress.',check_first:'Check the earlier delivery before retrying.',unavailable:'This reminder is unavailable.',error:'Could not confirm the result. Refresh the list.'}},
  ar:{title:'تذكيرات عروض الأسعار',pending:'قيد الانتظار',sent:'تم الإرسال',failed:'فشل الإرسال',service:'تصفية التذكيرات حسب الخدمة',refresh:'تحديث',customer:'العميل والخدمة',quote:'عرض السعر',tracking:'حالة التذكير',actions:'الإجراء',due:'مستحق عند الفحص التالي',scheduled:'مجدول',sending:'جارٍ الإرسال',uncertain:'بانتظار تأكيد الإرسال',accepted:'قبلت خدمة البريد الرسالة',rejected:'أكدت خدمة البريد عدم الإرسال',window:'تبدأ مهلة التذكير',expires:'تنتهي الصلاحية',confirmed:'تأكيد الإرسال',last:'آخر محاولة',attempts:'عدد المحاولات',retry:'إعادة محاولة إرسال التذكير',check:'التحقق من الإرسال',email_setup:'بانتظار تفعيل بريد العملاء',original_setup:'يلزم استخدام إعدادات البريد الأصلية',closed:'عرض السعر مغلق',empty:'لا توجد تذكيرات في هذا العرض.',previous:'السابق',next:'التالي',page:'الصفحة',of:'من',working:'جارٍ تحديث التذكير…',loading:'جارٍ تحميل التذكيرات…',loadError:'تعذّر تحميل التذكيرات. اضغط على تحديث للمحاولة مجدداً.',en:'الإنجليزية',ar:'العربية',zone:'بتوقيت الدوحة',
    outcomes:{sent:'تم إرسال التذكير.',already_sent:'سبق إرسال هذا التذكير.',confirmed_sent:'أكدت خدمة البريد إرسال التذكير في المحاولة السابقة.',confirmed_failed:'أكدت خدمة البريد عدم الإرسال. يمكنك إعادة المحاولة من قائمة فشل الإرسال.',failed:'أكدت خدمة البريد فشل هذه المحاولة.',uncertain:'لم يتأكد الإرسال. اختر التحقق من الإرسال في قائمة الانتظار.',unconfirmed:'لم تؤكد خدمة البريد نتيجة المحاولة بعد.',changed:'حدّث أحد أعضاء الفريق هذا التذكير.',changed_or_closed:'تغيّرت حالة العرض أو التذكير. تم تحديث القائمة.',in_progress:'توجد محاولة إرسال قيد التنفيذ.',check_first:'تحقق من نتيجة الإرسال السابق قبل إعادة المحاولة.',unavailable:'هذا التذكير غير متاح.',error:'تعذّر تأكيد النتيجة. حدّث القائمة.'}}
};

function mountReminderDashboard(root,run,serviceOptions) {
  const t=reminderLabels[lang], state=reminderFilter, buckets=['pending','sent','failed'];
  const locale=lang==='ar'?'ar-QA-u-nu-arab':'en-GB';
  const number=new Intl.NumberFormat(locale), currency=new Intl.NumberFormat(locale,{style:'currency',currency:'QAR',currencyDisplay:lang==='ar'?'symbol':'code'});
  root.innerHTML=`<header class="reminder-heading"><div><h3>${t.title}</h3><div data-reminder-run>${reminderRunSummary(run)}</div></div>
    <div class="reminder-tools"><label>${t.service}<select data-reminder-service><option value="">${A().allServices}</option><option value="storefront">${serviceName('storefront')}</option>${serviceOptions.map(s=>`<option value="${esc(s.id)}">${esc(title(s))}</option>`).join('')}</select></label>
    <button type="button" data-reminder-refresh>${t.refresh}</button></div></header>
    <div class="reminder-counts">${buckets.map(key=>`<button type="button" data-reminder-bucket="${key}" aria-expanded="false" aria-controls="reminder-table"><span>${t[key]}</span><strong>…</strong></button>`).join('')}</div>
    <p class="reminder-message" role="status" aria-live="polite"></p><div id="reminder-table" hidden></div>`;
  const service=root.querySelector('select'), body=root.querySelector('#reminder-table'), message=root.querySelector('[role=status]');
  service.value=state.service;
  let requestNo=0, busy=false, timer, rows=[];
  const time=value=>`<bdi>${esc(reminderCheckedAt(value))}</bdi> ${t.zone}`;
  function rowMarkup(row) {
    const status=row.detail==='sent'?t.accepted:row.detail==='failed'?t.rejected:t[row.detail];
    const stamp=row.sentAt||row.lastAttemptAt||(row.detail==='scheduled'?row.dueAt:row.expiresAt);
    const dateLabel=row.sentAt?t.confirmed:row.lastAttemptAt?t.last:row.detail==='scheduled'?t.window:t.expires;
    const reason=row.reason?t[row.reason]:'';
    return `<tr data-reminder-row="${esc(row.quoteId)}"><td><button type="button" class="reminder-person" data-reminder-enquiry="${esc(row.enquiryId)}">${esc(row.name)}</button><small>${esc(serviceName(row.service))}</small></td>
      <td><bdi class="reminder-amount">${esc(currency.format(row.totalMinor/100))}</bdi><small><bdi>#${esc(row.quoteId.slice(0,8))}</bdi> · ${t[row.language==='ar'?'ar':'en']}</small></td>
      <td><strong>${esc(status)}</strong><small>${dateLabel} · ${time(stamp)}</small>${row.attempts?`<small>${t.attempts} · ${number.format(row.attempts)}</small>`:''}</td>
      <td>${row.action?`<button type="button" class="reminder-action" data-reminder-action="${esc(row.quoteId)}">${row.action==='retry-reminder'?t.retry:t.check}</button>`:reason?`<small>${esc(reason)}</small>`:''}</td></tr>`;
  }
  function paginate(data) {
    const pages=Math.ceil(data.counts[state.bucket]/data.pageSize);
    if(pages<=1) return '';
    return `<div class="reminder-pagination"><button type="button" data-reminder-page="-1" ${state.page===0?'disabled':''}>${t.previous}</button><span>${t.page} ${number.format(state.page+1)} ${t.of} ${number.format(pages)}</span><button type="button" data-reminder-page="1" ${state.page+1>=pages?'disabled':''}>${t.next}</button></div>`;
  }
  function scheduleRefresh() {
    clearTimeout(timer);
    if(root.isConnected) timer=setTimeout(()=>{if(root.isConnected){if(!document.hidden&&!busy)refresh();else scheduleRefresh();}},60000);
  }
  async function refresh() {
    const current=++requestNo, query=new URLSearchParams({view:'reminders',service:state.service,page:String(state.page)});
    if(state.bucket)query.set('state',state.bucket);
    for(const button of root.querySelectorAll('[data-reminder-bucket]')) button.setAttribute('aria-expanded',String(button.dataset.reminderBucket===state.bucket));
    body.hidden=!state.bucket;
    body.setAttribute('aria-busy','true');
    try {
      const response=await fetch('/api/admin?'+query,{cache:'no-store'});
      if(!response.ok)throw Error();
      const data=await response.json();
      if(!root.isConnected||current!==requestNo)return;
      root.querySelector('[data-reminder-run]').innerHTML=reminderRunSummary(data.lastRun);
      for(const bucket of buckets) root.querySelector(`[data-reminder-bucket="${bucket}"] strong`).textContent=number.format(data.counts[bucket]);
      if(state.bucket&&state.page>0&&state.page*data.pageSize>=data.counts[state.bucket]){
        state.page=Math.max(0,Math.ceil(data.counts[state.bucket]/data.pageSize)-1);return refresh();
      }
      rows=data.rows;
      if(state.bucket) body.innerHTML=rows.length?`<table><caption>${t[state.bucket]}</caption><thead><tr>${[t.customer,t.quote,t.tracking,t.actions].map(s=>`<th scope="col">${s}</th>`).join('')}</tr></thead><tbody>${rows.map(rowMarkup).join('')}</tbody></table>${paginate(data)}`:`<p class="reminder-empty">${t.empty}</p>`;
      if(message.dataset.loadError){message.textContent='';delete message.dataset.loadError;}
    } catch {
      if(root.isConnected&&current===requestNo){rows=[];body.replaceChildren();message.textContent=t.loadError;message.dataset.loadError='yes';}
    } finally {
      if(current===requestNo){body.removeAttribute('aria-busy');scheduleRefresh();}
    }
  }
  root.addEventListener('click',async event=>{
    const button=event.target.closest('button');
    if(!button||busy)return;
    if(button.hasAttribute('data-reminder-refresh')){message.textContent='';await refresh();return;}
    if(button.dataset.reminderEnquiry){adminState.id=button.dataset.reminderEnquiry;await showEnquiry(adminState.id);return;}
    if(button.dataset.reminderBucket){state.bucket=state.bucket===button.dataset.reminderBucket?null:button.dataset.reminderBucket;state.page=0;}
    else if(button.dataset.reminderPage){state.page+=Number(button.dataset.reminderPage);}
    else if(button.dataset.reminderAction){
      const row=rows.find(r=>r.quoteId===button.dataset.reminderAction);
      if(!row?.action)return;
      busy=true;button.disabled=true;message.textContent=t.working;
      let outcome='error';
      try {
        const reply=await fetch('/api/admin',{method:'POST',headers:{'Content-Type':'application/json'},cache:'no-store',
          body:JSON.stringify({action:row.action,id:row.enquiryId,quoteId:row.quoteId,attempt:row.attempts})});
        outcome=(await reply.json()).outcome||'error';
      } catch { /* A refresh recovers the recorded result after an interrupted connection. */ }
      busy=false;
      if(!root.isConnected)return;
      message.textContent='#'+row.quoteId.slice(0,8)+' · '+(t.outcomes[outcome]||t[outcome]||t.outcomes.error);
      await refresh();return;
    } else return;
    rows=[];body.textContent=state.bucket?t.loading:'';message.textContent='';await refresh();
  });
  service.onchange=()=>{state.service=service.value;state.page=0;rows=[];body.textContent=state.bucket?t.loading:'';message.textContent='';refresh();};
  refresh();
}
