/* Shared owner-workspace reporting helpers. No customer data is stored in the browser. */
globalThis.DukaanOperations=(()=>{
  const readinessLabels={image:['Missing photo','صورة مفقودة'],price:['Review price','مراجعة السعر'],arabic:['Missing Arabic copy','نص عربي مفقود'],category:['No category','بلا تصنيف']};
  function readiness(product){
    const issues=[];
    if(!String(product.image||'').trim())issues.push('image');
    if(!Number.isFinite(product.unit)||product.unit<=0)issues.push('price');
    if(!product.name?.[1]?.trim()||!product.description?.[1]?.trim())issues.push('arabic');
    if(!product.categoryId)issues.push('category');
    return issues;
  }
  function csv(rows){
    const cell=value=>{
      let text=String(value??'');
      if(/^[\s\u0000-\u001f]*[=+@-]/.test(text)||/^[\t\r\n]/.test(text))text="'"+text;
      return '"'+text.replace(/"/g,'""')+'"';
    };
    return '\ufeff'+rows.map(row=>row.map(cell).join(',')).join('\r\n')+'\r\n';
  }
  function download(rows,name){
    const url=URL.createObjectURL(new Blob([csv(rows)],{type:'text/csv;charset=utf-8'}));
    const anchor=document.createElement('a');anchor.href=url;anchor.download=name;document.body.append(anchor);anchor.click();anchor.remove();
    setTimeout(()=>URL.revokeObjectURL(url),1000);
  }
  function today(now=new Date()){
    const parts=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Qatar',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(now);
    const date=Object.fromEntries(parts.map(p=>[p.type,p.value]));return `${date.year}-${date.month}-${date.day}`;
  }
  function range(days,now=new Date()){
    const to=today(now),from=new Date(Date.parse(to+'T12:00:00Z')-(days-1)*86400000).toISOString().slice(0,10);return {from,to};
  }
  function restockMinimum(row){
    if(!['low','sold_out'].includes(row.state)||!Number.isInteger(row.threshold)||row.threshold<0||row.threshold>=1000000)return null;
    return Math.max(0,row.threshold+1-row.quantity);
  }
  return {readiness,readinessLabels,csv,download,today,range,restockMinimum};
})();

function adminSignIn(route){
  const link=document.createElement('a');
  const next=/^#\/admin\/(?:market|partners|customers)(?:\/|$)/.test(route)?'partners':'enquiries';
  link.href='/dashboard?next='+next+(lang==='ar'?'&lang=ar':'');
  link.target='_top';link.className='textlink';
  link.textContent=studioText('Sign in with your admin account','تسجيل الدخول بحساب المسؤول');
  return link;
}

function bindEnquiryFollowUp(root,id,saved,anchor=root.querySelector('#update-enquiry')){
  const t=studioText,section=document.createElement('section');section.className='admin-box ops-followup';
  section.innerHTML=`<h3>${t('Follow-up plan','خطة المتابعة')}</h3><form class="form" data-followup-form>
    <div class="ops-fields"><label>${t('Priority','الأولوية')}<select name="priority"><option value="normal">${t('Normal','عادية')}</option><option value="high">${t('High','مرتفعة')}</option><option value="urgent">${t('Urgent','عاجلة')}</option></select></label>
    <label>${t('Follow-up date · Doha','تاريخ المتابعة · الدوحة')}<input type="date" name="followUpOn"></label>
    <label>${t('Assigned to','المكلّف بالمتابعة')}<input name="assignedTo" maxlength="120" placeholder="${t('Team member name','اسم عضو الفريق')}"></label></div>
    <label>${t('Next action','الإجراء التالي')}<textarea name="nextAction" maxlength="500" placeholder="${t('For example: confirm artwork and delivery date','مثال: تأكيد التصميم وموعد التسليم')}"></textarea></label>
    <label class="ops-check"><input type="checkbox" name="isTest"> ${t('Test enquiry — exclude from business enquiry totals','طلب تجريبي — استبعاده من إجماليات طلبات العمل')}</label>
    <p class="admin-muted">${t('Internal planning only. Saving a plan does not send a message or change production.','للتخطيط الداخلي فقط. حفظ الخطة لا يرسل رسالة ولا يغيّر حالة الإنتاج.')}</p>
    <div class="ops-actions"><button class="pill" type="submit">${t('Save follow-up','حفظ المتابعة')}</button><button class="secondary" type="button" data-followup-clear>${t('Clear follow-up date','مسح تاريخ المتابعة')}</button><button class="secondary" type="button" data-followup-reload hidden>${t('Reload saved plan','تحميل الخطة المحفوظة')}</button></div><p role="status" data-followup-message></p></form>`;
  anchor.after(section);
  const form=section.querySelector('form'),message=form.querySelector('[data-followup-message]'),reload=form.querySelector('[data-followup-reload]');
  let revision=0;
  function restore(value){revision=value?.revision||0;form.elements.priority.value=value?.priority||'normal';form.elements.followUpOn.value=value?.follow_up_on||'';
    form.elements.assignedTo.value=value?.assigned_to||'';form.elements.nextAction.value=value?.next_action||'';form.elements.isTest.checked=!!value?.is_test;reload.hidden=true;enquiryDrafts.remember(form);}
  restore(saved);
  form.querySelector('[data-followup-clear]').onclick=()=>{form.elements.followUpOn.value='';message.textContent=t('Date cleared in this draft. Save to update the plan.','مُسح التاريخ في المسودة. احفظ لتحديث الخطة.');};
  reload.onclick=async()=>{reload.disabled=true;try{const response=await fetch('/api/admin?id='+encodeURIComponent(id),{cache:'no-store'});if(!response.ok)throw Error();const data=await response.json();if(!section.isConnected)return;restore(data.workflow);message.textContent=t('Latest plan loaded.','تم تحميل أحدث خطة.');}catch{message.textContent=L().error;}finally{reload.disabled=false;}};
  form.onsubmit=async event=>{
    event.preventDefault();const button=form.querySelector('[type=submit]');button.disabled=true;message.textContent=L().loading;
    try{const response=await fetch('/api/admin',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'workflow',id,expectedRevision:revision,
      priority:form.elements.priority.value,followUpOn:form.elements.followUpOn.value,assignedTo:form.elements.assignedTo.value,nextAction:form.elements.nextAction.value,isTest:form.elements.isTest.checked})});
      if(enquiryWriteError(response,message,id))return;
      const data=await response.json();if(!section.isConnected)return;
      if(response.status===409){reload.hidden=false;message.textContent=t('Another tab updated this plan. Reload the saved plan before making changes.','عدّلت نافذة أخرى الخطة. حمّل الخطة المحفوظة قبل التعديل.');return;}
      if(!response.ok)throw Error();restore(data.workflow);message.textContent=t('Follow-up saved.','تم حفظ المتابعة.');
    }catch{if(section.isConnected)message.textContent=L().error;}finally{button.disabled=false;}
  };
}
