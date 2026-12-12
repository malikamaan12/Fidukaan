function shopActivityPage(){
  const t=studioText;
  return '<main class="team-page">'+studioNavigation('#/shop',t('View shop','عرض المتجر'))+
    '<div class="team-heading wrap">'+teamNavigation('activity')+'<h1>'+t('Shop activity','نشاط المتجر')+'</h1><p>'+
    t('Daily business reports in Doha time. Choose a period to review or download.','تقارير العمل اليومية بتوقيت الدوحة. اختر فترة للمراجعة أو التنزيل.')+
    '</p></div><section class="section"><div class="wrap panel" data-activity-result>'+L().loading+'</div></section>'+footer()+'</main>';
}
function mountShopActivity(){
  const root=document.querySelector('[data-activity-result]'),t=studioText,initial=DukaanOperations.range(30);
  const count=new Intl.NumberFormat(lang==='ar'?'ar-QA-u-nu-arab':'en-QA');
  const metrics=[['design','Design starts','مرات بدء التصميم'],['bag','Items added to a bag or box','مرات الإضافة إلى سلّة أو صندوق'],
    ['enquiries','Quote enquiries received','طلبات عروض السعر المستلمة'],['approved','First quote approvals','أول اعتماد لعرض السعر']];
  const vitals=[['lcp_under_2500','Up to 2.5 seconds','حتى ٢٫٥ ثانية'],['lcp_2500_4000','Over 2.5 to 4 seconds','أكثر من ٢٫٥ وحتى ٤ ثوانٍ'],['lcp_over_4000','Over 4 seconds','أكثر من ٤ ثوانٍ']];
  root.innerHTML=`<form data-activity-filters><div class="ops-fields">
    <label>${t('Period','الفترة')}<select name="period"><option value="1">${t('Today','اليوم')}</option><option value="7">${t('Last 7 days','آخر ٧ أيام')}</option><option value="30" selected>${t('Last 30 days','آخر ٣٠ يوماً')}</option><option value="90">${t('Last 90 days','آخر ٩٠ يوماً')}</option><option value="custom">${t('Custom dates','تواريخ مخصّصة')}</option></select></label>
    <label>${t('From · Doha','من · الدوحة')}<input type="date" name="from" required min="0001-01-01" max="9999-12-31" value="${initial.from}"></label>
    <label>${t('Through · Doha','حتى · الدوحة')}<input type="date" name="to" required min="0001-01-01" max="9999-12-31" value="${initial.to}"></label></div>
    <div class="ops-actions"><label class="ops-check"><input type="checkbox" name="tests">${t('Include marked test enquiries and approvals','تضمين الطلبات والاعتمادات التجريبية المحددة')}</label><button class="pill" type="submit">${t('Apply dates / refresh','تطبيق التواريخ / تحديث')}</button><button class="secondary" type="button" data-activity-export disabled>${t('Download displayed report (CSV)','تنزيل التقرير المعروض (CSV)')}</button></div>
    <p class="ops-note">${t('Maximum 366 days. Design and bag counts are actions, not unique customers. Each enquiry is counted once on its first quote approval. Approval does not mean payment. Anonymous browser activity includes all traffic, including tests.','الحد الأقصى ٣٦٦ يوماً. تمثل أعداد التصميم والسلة إجراءات وليست عملاء فريدين. يُحسب كل طلب مرة عند أول اعتماد لعرضه. الاعتماد لا يعني الدفع. يشمل نشاط المتصفح المجهول كل الزيارات ومنها التجريبية.')}</p></form>
    <p class="ops-feedback" data-activity-message role="status"></p><div data-activity-report></div>`;
  const form=root.querySelector('form'),message=root.querySelector('[data-activity-message]'),report=root.querySelector('[data-activity-report]'),exportButton=root.querySelector('[data-activity-export]');
  let sequence=0,displayed=null,controller;
  function dayRows(data){
    const result=[];
    for(let time=Date.parse(data.from+'T12:00:00Z');time<=Date.parse(data.through+'T12:00:00Z');time+=86400000){
      const day=new Date(time).toISOString().slice(0,10),rows=data.daily.filter(row=>row.day===day);
      result.push({day,rows});
    }
    return result;
  }
  function table(data,list){
    return '<div class="table-wrap"><table class="admin-table"><thead><tr><th scope="col">'+t('Measure','المؤشّر')+'</th><th scope="col">'+t('English','الإنجليزية')+'</th><th scope="col">'+t('Arabic','العربية')+'</th></tr></thead><tbody>'+list.map(([key,en,ar])=>'<tr><th scope="row">'+t(en,ar)+'</th>'+['en','ar'].map(code=>'<td>'+count.format(data.rows.find(row=>row.metric===key&&row.language===code)?.total||0)+'</td>').join('')+'</tr>').join('')+'</tbody></table></div>';
  }
  function draw(data){
    const total=metric=>data.rows.filter(row=>row.metric===metric).reduce((sum,row)=>sum+row.total,0);
    report.innerHTML=`<h2>${t('Displayed report','التقرير المعروض')} · <bdi>${esc(data.from)}</bdi> – <bdi>${esc(data.through)}</bdi></h2>
      <p>${data.includeTests?t('Includes marked test enquiries and approvals.','يشمل الطلبات والاعتمادات التجريبية المحددة.'):t('Marked test enquiries and approvals are excluded.','تُستبعد الطلبات والاعتمادات التجريبية المحددة.')}</p>
      <div class="ops-summary">${metrics.map(([key,en,ar])=>`<div>${t(en,ar)}<strong>${count.format(total(key))}</strong></div>`).join('')}</div>
      ${table(data,metrics)}<h2>${t('Daily totals · all languages','الإجماليات اليومية · كل اللغات')}</h2><div class="table-wrap ops-daily-table"><table class="admin-table"><thead><tr><th scope="col">${t('Date · Doha','التاريخ · الدوحة')}</th>${metrics.map(([,en,ar])=>`<th scope="col">${t(en,ar)}</th>`).join('')}</tr></thead><tbody>${dayRows(data).reverse().map(({day,rows})=>`<tr><th scope="row"><bdi>${day}</bdi></th>${metrics.map(([key])=>`<td>${count.format(rows.filter(row=>row.metric===key).reduce((sum,row)=>sum+row.total,0))}</td>`).join('')}</tr>`).join('')}</tbody></table></div>
      <h2>${t('Largest Contentful Paint','مدة عرض أكبر عنصر محتوى')}</h2><p>${t('Page loads observed by supporting browsers, grouped by language.','عمليات التحميل التي قاستها المتصفحات الداعمة، مجمّعة حسب اللغة.')}</p>${table(data,vitals)}`;
  }
  async function load(){
    const n=++sequence;controller?.abort();controller=new AbortController();message.textContent=L().loading;report.setAttribute('aria-busy','true');exportButton.disabled=true;
    const params=new URLSearchParams({from:form.elements.from.value,to:form.elements.to.value,tests:form.elements.tests.checked?'include':'exclude'});
    try{
      const response=await fetch('/api/shop-activity?'+params,{cache:'no-store',signal:controller.signal});
      if(!root.isConnected||n!==sequence)return;
      if(!response.ok){message.textContent=response.status===400?t('Choose valid dates in order, covering no more than 366 days.','اختر تواريخ صحيحة ومرتبة لفترة لا تتجاوز ٣٦٦ يوماً.'):response.status===403?L().unauth:L().error;return;}
      const data=await response.json();if(!root.isConnected||n!==sequence)return;
      displayed=data;draw(data);message.textContent=t('Report updated.','تم تحديث التقرير.');
    }catch(error){if(root.isConnected&&n===sequence&&error.name!=='AbortError')message.textContent=L().error;}
    finally{if(root.isConnected&&n===sequence){report.removeAttribute('aria-busy');exportButton.disabled=!displayed;}}
  }
  form.onsubmit=event=>{event.preventDefault();load();};
  form.elements.period.onchange=()=>{if(form.elements.period.value!=='custom'){const range=DukaanOperations.range(Number(form.elements.period.value));form.elements.from.value=range.from;form.elements.to.value=range.to;}message.textContent=t('Apply dates to update the displayed report.','طبّق التواريخ لتحديث التقرير المعروض.');};
  for(const input of [form.elements.from,form.elements.to])input.onchange=()=>{form.elements.period.value='custom';message.textContent=t('Apply dates to update the displayed report.','طبّق التواريخ لتحديث التقرير المعروض.');};
  form.elements.tests.onchange=()=>{message.textContent=t('Apply dates to update the displayed report.','طبّق التواريخ لتحديث التقرير المعروض.');};
  exportButton.onclick=()=>{
    if(!displayed)return;
    const rows=[['Date (Doha)','Language','Include test enquiries',...metrics.map(([,en])=>en),...vitals.map(([,en])=>'LCP: '+en)]];
    for(const {day,rows:daily} of dayRows(displayed))for(const code of ['en','ar'])rows.push([day,code,displayed.includeTests?'yes':'no',...[...metrics,...vitals].map(([key])=>daily.filter(row=>row.language===code&&row.metric===key).reduce((sum,row)=>sum+row.total,0))]);
    DukaanOperations.download(rows,`fidukaan-activity-${displayed.from}-to-${displayed.through}.csv`);
  };
  load();
}
