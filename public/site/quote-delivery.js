/* Quote delivery controls; unavailable until provider and customer access are configured. */
const deliveryText={en:{expired:'This quote expired. Create a fresh quote to send a new approval link.',sendFresh:'Review & send fresh quote',datePassed:'The validity date has passed. Prepare a new draft with a current validity date.',latest:'Check the latest quote and customer response in the history before sending another version.',sendRevision:'Review & send revision',requested:'The customer requested changes.',superseded:'A revised quote has replaced this version.',setup:'Quote sending is not active. Configure an email delivery gateway and customer-accessible site before sending.',ready:'Review the recipient and quote before sending. Gateway acceptance does not guarantee inbox delivery.',send:'Review & send',recipient:'Send to',confirm:'Confirm and send',cancel:'Cancel',sending:'Sending…',accepted:'Accepted by the email gateway. The customer has not yet responded.',approved:'Customer approved this quote.',declined:'Customer declined this quote.',sendingState:'Sending in progress; do not send again.',uncertain:'Delivery could not be confirmed. Check the provider before taking further action.',error:'Could not send the quote. Review the delivery status.',locked:'Quote status is controlled by customer response once sending begins.',expiry:'The approval link expires after 30 days or on the quote validity date, whichever comes first.'},ar:{expired:'انتهت صلاحية هذا العرض. أنشئ عرضاً جديداً لإرسال رابط موافقة جديد.',sendFresh:'مراجعة العرض الجديد وإرساله',datePassed:'تجاوز العرض تاريخ صلاحيته. أعدّ مسودة جديدة بتاريخ صلاحية مناسب.',latest:'راجع أحدث عرض وردّ العميل في السجل قبل إرسال نسخة أخرى.',sendRevision:'مراجعة التعديل وإرساله',requested:'طلب العميل تعديل هذا العرض.',superseded:'حلّ عرض معدّل محل هذه النسخة.',setup:'إرسال عروض الأسعار غير مفعّل. اضبط خدمة البريد وإمكانية وصول العملاء إلى الموقع قبل الإرسال.',ready:'راجع المستلم والعرض قبل الإرسال. قبول خدمة البريد لا يضمن وصول الرسالة إلى صندوق الوارد.',send:'مراجعة وإرسال',recipient:'الإرسال إلى',confirm:'تأكيد الإرسال',cancel:'إلغاء',sending:'جارٍ الإرسال…',accepted:'قبلت خدمة البريد الرسالة. لم يرد العميل بعد.',approved:'وافق العميل على عرض السعر.',declined:'رفض العميل عرض السعر.',sendingState:'الإرسال قيد التنفيذ؛ لا ترسل مرة أخرى.',uncertain:'تعذر تأكيد الإرسال. تحقق من خدمة البريد قبل اتخاذ إجراء آخر.',error:'تعذر إرسال العرض. راجع حالة الإرسال.',locked:'تتحكم استجابة العميل في حالة العرض بعد بدء الإرسال.',expiry:'تنتهي صلاحية رابط الموافقة بعد 30 يوماً أو عند انتهاء صلاحية العرض، أيهما أقرب.'}};
function appendReminderStatus(card,quote) {
  if (!quote.reminder_status) return;
  const ar=lang==='ar', note=document.createElement('p');
  note.className='expiry-reminder';
  if (quote.reminder_status==='sent' && quote.reminder_sent_at) {
    note.textContent=(ar?'قبلت خدمة البريد تذكير انتهاء الصلاحية في ':'Expiry reminder accepted by the email gateway on ')+reminderCheckedAt(quote.reminder_sent_at)+(ar?' بتوقيت الدوحة':' Doha time');
  } else if (quote.reminder_status==='failed') {
    note.textContent=ar?'أكدت خدمة البريد فشل إرسال التذكير.':'The email gateway confirmed that the reminder failed.';
  } else if (quote.reminder_status==='pending') {
    note.textContent=(ar?'التذكير قيد الانتظار · ':'Reminder pending · ')+reminderCheckedAt(quote.reminder_due_at)+(ar?' بتوقيت الدوحة':' Doha time');
  } else if (quote.reminder_status==='sending') {
    note.textContent=ar?'جارٍ إرسال تذكير انتهاء الصلاحية.':'Sending the expiry reminder.';
  } else {
    note.textContent=ar?'تعذّر تأكيد إرسال التذكير. تحقق من سجل خدمة البريد.':'Reminder delivery is unconfirmed. Check the email gateway record.';
  }
  card.appendChild(note);
}
function quoteDecisionMessage(code,result={}) {
  const words={
    artwork_erased:['The artwork for this enquiry has been erased. Start a new enquiry with the original files.','مُسحت ملفات تصميم هذا الطلب. ابدأ طلباً جديداً وأرفق الملفات الأصلية.'],
    accepted_locked:['This enquiry already has an approved quote. Its approval is final.','يوجد عرض سعر معتمد لهذا الطلب، وموافقته نهائية.'],
    choose_approved_quote:['Choose the quote the customer approved and record their approval on that offer.','اختر عرض السعر الذي وافق عليه العميل وسجّل الموافقة عليه.'],
    chain_units_review:['Review the quoted necklace quantities before recording approval.','راجع كميات القلائد في عرض السعر قبل تسجيل الموافقة.'],
    expired:['The approval deadline has passed. Create a fresh quote.','انتهت مهلة الموافقة. أنشئ عرض سعر جديداً.'],
    validity_passed:['The approval deadline has passed. Create a fresh quote with a current validity date.','انتهت مهلة الموافقة. أنشئ عرضاً جديداً بتاريخ صلاحية سارٍ.'],
    unconfirmed:['The gateway has no conclusive receipt yet. No additional email was sent.','لم تُرجع خدمة البريد إيصالاً حاسماً بعد. لم تُرسل أي رسالة إضافية.'],
    failed:['The gateway confirmed it did not accept the email. You can retry this exact quote.','أكدت خدمة البريد أنها لم تقبل الرسالة. يمكنك إعادة إرسال عرض السعر نفسه.'],
    uncertain:['The email may have been accepted. Check the gateway receipt before retrying.','ربما قبلت خدمة البريد الرسالة. تحقّق من الإيصال قبل إعادة المحاولة.'],
    in_progress:['This send is in progress. Refresh the history before checking its receipt.','جارٍ إرسال الرسالة. حدّث السجل قبل التحقّق من الإيصال.'],
    check_first:['Check the gateway receipt before retrying.','تحقّق من إيصال خدمة البريد قبل إعادة المحاولة.'],
    original_gateway:['Use the original sending account to check this delivery. To issue a different offer, withdraw this one first.','استخدم حساب الإرسال الأصلي للتحقّق من الرسالة. لإصدار عرض مختلف، اسحب هذا العرض أولاً.'],
    unverifiable:['The original sending account for this older quote cannot be verified. You may withdraw the offer and issue a fresh one.','يتعذّر التحقّق من حساب إرسال هذا العرض القديم. يمكنك سحب العرض وإصدار عرض جديد.'],
    withdrawn:['This offer has been withdrawn. Its approval links are closed.','سُحب هذا العرض وأُغلقت روابط الموافقة عليه.'],
    manual:['The team recorded the customer’s offline approval.','سجّل الفريق موافقة العميل التي وردت خارج المتجر.'],
    changed:['Another team member updated this attempt. Review the latest delivery status.','حدّث أحد أفراد الفريق محاولة الإرسال. راجع أحدث حالة.'],
    quote_closed:['This offer cannot be changed. Review the current quote and any unresolved deliveries.','يتعذّر تغيير هذا العرض. راجع العرض الحالي والرسائل التي لم تتأكّد حالتها.'],
    invalid_email:['Check the customer’s email address before sending.','تحقّق من عنوان بريد العميل قبل الإرسال.'],
    email_setup:['Configure the studio’s email service before sending a quote.','اضبط خدمة بريد الاستوديو قبل إرسال عرض السعر.'],
    quote_unavailable:['Review the latest quote and its delivery status before continuing.','راجع أحدث عرض سعر وحالة إرساله قبل المتابعة.'],
    unavailable:['The change could not be confirmed. Refresh the history and check its status.','تعذّر تأكيد التغيير. حدّث السجل وتحقّق من الحالة.']
  };
  if(code==='chain_stock') {
    if(!Number.isFinite(result.available)||!Number.isFinite(result.requested))return studioText('The selected chain is short of stock. Review its available quantity.','مخزون السلسلة المختارة غير كافٍ. راجع الكمية المتاحة.');
    const n=new Intl.NumberFormat(lang==='ar'?'ar-QA-u-nu-arab':'en-GB');
    return studioText('Available chain pieces: '+n.format(result.available)+'. Required: '+n.format(result.requested)+'.','عدد قطع السلسلة المتاحة '+n.format(result.available)+'، والمطلوبة '+n.format(result.requested)+'.');
  }
  return studioText(...(words[code]||words.unavailable));
}
function actionButton(text,onClick) {
  const button=document.createElement('button');
  button.type='button';button.className='secondary';button.textContent=text;button.onclick=onClick;
  return button;
}
function quoteConfirmation(card,section,lines,label,operation) {
  if(card.querySelector('.delivery-confirm,.team-quote-confirm'))return;
  const box=document.createElement('div');box.className=section==='team-quote-confirm'?'delivery-confirm team-quote-confirm':'delivery-confirm';
  lines.forEach(text=>{const p=document.createElement('p');p.textContent=text;box.appendChild(p);});
  const confirm=actionButton(label,async()=>{
    confirm.disabled=true;cancel.disabled=true;
    await operation();
    if(box.isConnected)box.remove();
  });
  confirm.className='pill';
  const cancel=actionButton(deliveryText[lang].cancel,()=>{box.remove();focusTarget?.focus();});
  const focusTarget=document.activeElement;
  box.append(confirm,cancel);card.appendChild(box);confirm.focus();
}
async function updateQuoteAction(id,path,payload,card) {
  const feedback=card.querySelector('.delivery-status')||card.querySelector('[role="status"]');
  if(feedback)feedback.textContent=lang==='ar'?'جارٍ التحديث…':'Updating…';
  let message='';
  try{
    const r=await fetch(path,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload),cache:'no-store'});
    const result=await r.json();
    if(!r.ok||['unconfirmed','unverifiable','failed'].includes(result.code))message=quoteDecisionMessage(result.code,result);
  }catch{message=quoteDecisionMessage('unavailable');}
  if(adminState.id!==id||!card.isConnected)return;
  await showEnquiry(id);
  if(message && adminState.id===id){
    const target=document.querySelector('#admin-root #quote-history');
    if(!target)return;
    const note=document.createElement('p');note.className='delivery-status';note.setAttribute('role','status');note.textContent=message;target.before(note);
  }
}
function changeTeamQuote(card,id,quoteId,status) {
  const approval=status==='accepted',withdraw=['withdrawn','declined'].includes(status);
  const operation=()=>updateQuoteAction(id,'/api/admin',{action:'quote-status',id,quoteId,status},card);
  if(!approval&&!withdraw){void operation();return;}
  const message=approval?studioText('Record approval only after the customer has accepted this exact quote outside the shop. This deducts tracked stock and opens eligible production work.','سجّل الموافقة بعد أن يقبل العميل هذا العرض تحديداً خارج المتجر. سيُخصم المخزون المتتبّع وتُفتح أعمال الإنتاج المؤهلة.'):
    studioText('Withdraw this offer and close its customer and reminder approval links. A fresh quote will need its own approval.','سيُسحب هذا العرض وتُغلق روابطه في رسالة العرض والتذكير. سيحتاج العرض الجديد إلى موافقة مستقلة.');
  const label=approval?studioText('Confirm offline approval','تأكيد الموافقة الخارجية'):studioText('Confirm withdrawal','تأكيد سحب العرض');
  quoteConfirmation(card,'team-quote-confirm',[message],label,operation);
}
function bindDelivery(card,q,enquiry,quotes,ready,id) {
  const t=deliveryText[lang],actions=card.querySelector('.quote-actions'),state=q.delivery_status;
  const status=document.createElement('p');status.className='delivery-status';status.setAttribute('role','status');
  const states={sent:t.accepted,accepted:q.response_source==='staff'?quoteDecisionMessage('manual'):t.approved,declined:t.declined,
    changes_requested:t.requested,expired:t.expired,superseded:t.superseded,withdrawn:quoteDecisionMessage('withdrawn'),
    failed:quoteDecisionMessage('failed'),uncertain:quoteDecisionMessage('uncertain'),sending:t.sendingState};
  status.textContent=states[state]||'';
  if(['accepted','declined','withdrawn','changes_requested'].includes(state)&&q.responded_at)
    status.textContent+=' · '+new Date(q.responded_at).toLocaleString(lang==='ar'?'ar-QA':'en-GB',{timeZone:'Asia/Qatar'});
  card.appendChild(status);appendReminderStatus(card,q);
  if(state){
    const select=actions.querySelector('select'),save=actions.querySelector('[data-status-save]');
    if(select)select.disabled=true;if(save)save.disabled=true;
  }
  const approved=quotes.some(item=>item.delivery_status==='accepted');
  for(const value of ['accepted','withdrawn']){
    if(approved||!['sent','failed','uncertain','sending'].includes(state))continue;
    if(value==='accepted'&&(!['sent','failed'].includes(state)||(q.expires_at&&q.expires_at<=Date.now())))continue;
    const control=actionButton(value==='accepted'?studioText('Record offline approval','تسجيل موافقة خارج المتجر'):studioText('Withdraw offer','سحب العرض'),()=>changeTeamQuote(card,id,q.id,value));
    control.dataset.quoteDecision=value;actions.appendChild(control);
  }
  const expired=q.expires_at&&q.expires_at<=Date.now(),leaseStart=q.delivery_attempted_at||q.delivery_created_at||0;
  let action,label;
  if(!state&&['draft','issued'].includes(q.status)&&!approved){
    action='send';label=q.fresh?t.sendFresh:q.revision_of?t.sendRevision:t.send;
  }else if(state==='failed'&&!approved){
    action='retry';label=studioText('Retry quote email','إعادة إرسال رسالة العرض');
  }else if(['uncertain','sending'].includes(state)){
    action='check';label=studioText('Check email receipt','التحقّق من إيصال البريد');
  }else return;
  const control=actionButton(label,()=>{
    const payload={action,enquiryId:id,quoteId:q.id,...(action==='send'?{}:{attempt:q.delivery_attempts||1})};
    const operation=()=>updateQuoteAction(id,'/api/quote-send',payload,card);
    if(action==='check'){control.disabled=true;void operation();return;}
    const recipient=t.recipient+' '+enquiry.email+' · '+(adminCopy[lang][q.language]||q.language);
    quoteConfirmation(card,'delivery-confirm',[recipient,action==='send'?t.expiry:
      studioText('Retry the same message and approval link after confirmed non-delivery.','ستُعاد محاولة إرسال الرسالة ورابط الموافقة نفسيهما بعد التأكّد من عدم قبول الإرسال السابق.')],action==='retry'?label:t.confirm,operation);
  });
  control.dataset.quoteMail=action;control.disabled=!ready||(action==='retry'&&expired)||(state==='sending'&&leaseStart>Date.now()-15*60*1000);
  if(action==='retry'&&expired)status.textContent=quoteDecisionMessage('validity_passed');
  actions.appendChild(control);
}
const previousShowEnquiry=showEnquiry;
showEnquiry=async function(id){
  await previousShowEnquiry(id);
  const root=document.getElementById('admin-root'),history=root?.querySelector('#quote-history');
  if(!history||adminState.id!==id)return;
  const t=deliveryText[lang];
  try{
    const [settingsResponse,detailsResponse]=await Promise.all([
      fetch('/api/quote-send',{cache:'no-store'}),fetch('/api/admin?id='+encodeURIComponent(id),{cache:'no-store'})]);
    if(!settingsResponse.ok||!detailsResponse.ok)throw Error();
    const {ready}=await settingsResponse.json(),{enquiry,quotes}=await detailsResponse.json();
    if(!history.isConnected||adminState.id!==id)return;
    const intro=document.createElement('p');intro.className='delivery-notice';intro.textContent=ready?t.ready:t.setup;history.before(intro);
    root.querySelectorAll('.quote-history-card').forEach(card=>{
      const quoteId=card.querySelector('[data-revise]')?.dataset.revise,q=quotes.find(x=>x.id===quoteId);
      if(q)bindDelivery(card,q,enquiry,quotes,ready,id);
    });
  }catch{
    if(!history.isConnected)return;
    const note=document.createElement('p');note.className='delivery-notice';note.textContent=t.setup;history.before(note);
  }
};
