function mountPrintQueue(container,openEnquiry){
  const ar=lang==='ar',t=(en,arabic)=>ar?arabic:en;
  container.innerHTML=`<details class="pj-queue"><summary>${t('Production queue · 3D, UV and shop orders','قائمة الإنتاج · الطباعة ثلاثية الأبعاد ومطبوعات UV وطلبات المتجر')}</summary><div class="pj-job-list">
    <label>${t('Production stage','مرحلة الإنتاج')}<select id="pj-filter"><option value="">${t('All stages','جميع المراحل')}</option>${Object.keys(ServiceQuotes.printStages).map(stage=>`<option value="${stage}">${printJobLabel(stage,lang)}</option>`).join('')}</select></label>
    <div data-pj-results aria-live="polite"></div><div class="pj-pages"><button type="button" class="secondary" data-page="-1">${t('Previous','السابق')}</button><button type="button" class="secondary" data-page="1">${t('Next','التالي')}</button><button type="button" class="secondary" data-queue-refresh>${t('Refresh','تحديث')}</button></div></div></details>`;
  const details=container.querySelector('details'),filter=container.querySelector('select'),result=container.querySelector('[data-pj-results]');
  const prev=container.querySelector('[data-page="-1"]'),next=container.querySelector('[data-page="1"]');
  let page=0,request=0;
  async function load(){
    const id=++request;result.textContent=t('Loading print jobs…','جارٍ تحميل طلبات الطباعة…');prev.disabled=true;next.disabled=true;
    try{
      const response=await fetch('/api/admin?view=production&stage='+encodeURIComponent(filter.value)+'&page='+page,{cache:'no-store'});
      if(!response.ok)throw Error();
      const data=await response.json();if(id!==request||!container.isConnected)return;
      result.innerHTML=data.jobs.length?`<ul>${data.jobs.map(job=>`<li><div><button type="button" class="linkbutton" data-print-enquiry="${esc(job.enquiry)}">${esc(job.name)}</button><div class="pj-ref">${esc(serviceName(job.service))} · ${t('Expected ready date','الموعد المتوقع للجاهزية')} · ${printJobDate(job.readyDate,lang)}</div></div><strong>${printJobLabel(job.stage,lang,job.order)}</strong></li>`).join('')}</ul>`:`<p>${t('No approved print jobs match this stage.','لا توجد طلبات طباعة معتمدة ضمن هذه المرحلة.')}</p>`;
      prev.disabled=page===0;next.disabled=!data.more;
    }catch{if(id===request){result.textContent=t('Could not load print jobs. Refresh to try again.','تعذّر تحميل الطلبات. حدّث القائمة للمحاولة مجدداً.');prev.disabled=page===0;}}
  }
  details.ontoggle=()=>{if(details.open)load();};
  filter.onchange=()=>{page=0;load();};
  container.onclick=e=>{const b=e.target.closest('button');if(!b)return;if(b.dataset.printEnquiry){openEnquiry(b.dataset.printEnquiry);return;}if(b.dataset.page){page+=Number(b.dataset.page);load();}else if(b.hasAttribute('data-queue-refresh'))load();};
}
function mountPrintJobEditor(box,enquiry,quote,service){
  if(!box||!quote)return;
  const ar=lang==='ar',t=(en,arabic)=>ar?arabic:en,stages=Object.keys(ServiceQuotes.printStages);
  let job={order:service==='storefront',stage:quote.print_stage,readyDate:quote.print_ready_date,updatedAt:quote.print_updated_at||quote.responded_at,revision:quote.print_revision};
  function render(message=''){
    const index=stages.indexOf(job.stage);
    box.innerHTML=`<section class="pj-card"><h2>${job.order?t('Order production','إنتاج طلب المتجر'):t('Print production','إنتاج طلب الطباعة')}</h2>${printProgress(job,lang)}
      <form class="pj-edit"><label>${t('Production stage','مرحلة الإنتاج')}<select name="stage">${stages.slice(index,index+2).map(stage=>`<option value="${stage}">${printJobLabel(stage,lang,job.order)}</option>`).join('')}</select></label>
      <label>${t('Expected ready date','الموعد المتوقع للجاهزية')}<input type="date" name="readyDate" value="${esc(job.readyDate)}"></label>
      <button class="secondary" type="submit">${t('Save production update','حفظ تحديث الإنتاج')}</button><p role="status">${esc(message)}</p></form></section>`;
    const form=box.querySelector('form'),status=form.querySelector('[role=status]'),save=form.querySelector('button');
    enquiryDrafts.remember(form);
    form.onsubmit=async event=>{
      event.preventDefault();if(save.disabled)return;
      save.disabled=true;status.textContent=t('Saving…','جارٍ الحفظ…');
      try{
        const body=JSON.stringify({action:'print-job',id:enquiry,quoteId:quote.id,stage:form.elements.stage.value,readyDate:form.elements.readyDate.value,revision:job.revision});
        const submit=()=>fetch('/api/admin',{method:'POST',headers:{'Content-Type':'application/json'},body});
        let r=await submit().catch(()=>null);
        if(!r||r.status===502||r.status===503){
          // The versioned update is idempotent if the first response was lost.
          await new Promise(resolve=>setTimeout(resolve,350));
          r=await submit();
        }
        if(r.status===402){save.disabled=false;status.textContent=t('Confirm payment to DUKAAN before completing delivery.','يجب تأكيد استلام دكان للمبلغ قبل إتمام التسليم.');return;}
        if(r.status===409){const fresh=await fetch('/api/admin?id='+encodeURIComponent(enquiry),{cache:'no-store'});
          if(!fresh.ok)throw Error();const latest=(await fresh.json()).quotes.find(q=>q.id===quote.id);
          if(!latest)throw Error();
          job={order:service==='storefront',stage:latest.print_stage,readyDate:latest.print_ready_date,updatedAt:latest.print_updated_at||latest.responded_at,revision:latest.print_revision};
          render(t('Another team member updated this job. Review the latest status before saving.','حدّث أحد أعضاء الفريق هذا الطلب. راجع الحالة الأخيرة قبل الحفظ.'));return;
        }
        if(!r.ok)throw Error();job=(await r.json()).job;render(t('Production update saved.','حُفظ تحديث الإنتاج.'));
      }catch{status.textContent=t('Could not save the update. Try again.','تعذّر حفظ التحديث. أعد المحاولة.');save.disabled=false;}
    };
  }
  render();
}
