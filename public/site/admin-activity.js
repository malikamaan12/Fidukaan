function shopActivityPage(){
  const t=studioText;
  return '<main class="team-page growth-page">'+studioNavigation('#/shop',t('View shop','عرض المتجر'))+
    '<div class="team-heading wrap">'+teamNavigation('activity')+'<h1>'+t('Shop activity','نشاط المتجر')+'</h1><p>'+
    t('Daily business reports in Doha time. Choose a period to review or download.','تقارير العمل اليومية بتوقيت الدوحة. اختر فترة للمراجعة أو التنزيل.')+
    '</p></div><section class="section"><div class="wrap panel" data-activity-result>'+L().loading+'</div></section>'+footer()+'</main>';
}
function mountShopActivity(){
  const root=document.querySelector('[data-activity-result]'),t=studioText,initial=DukaanOperations.range(30);
  const count=new Intl.NumberFormat(lang==='ar'?'ar-QA-u-nu-arab':'en-QA');
  const metrics=[['pageview','Page views','مشاهدات الصفحات'],['design','Design starts','مرات بدء التصميم'],['bag','Items added to a bag or box','مرات الإضافة إلى سلّة أو صندوق'],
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
  function journey(j){
    if(!j)return '';
    const n=v=>count.format(v||0),pct=(a,b)=>b?new Intl.NumberFormat(lang==='ar'?'ar-QA':'en-QA',{style:'percent',maximumFractionDigits:1}).format(a/b):'—';
    const tile=(title,value)=>`<div>${title}<strong>${value}</strong></div>`;
    const bars=(title,list,max)=>`<section><h3>${title}</h3>${list.map(([label,value,suffix])=>`<div class="journey-row"><bdi>${esc(label)}</bdi><bdi>${n(value)}${suffix?' · '+suffix:''}</bdi><meter aria-label="${esc(label)}" min="0" max="${max||1}" value="${value}"></meter></div>`).join('')||'—'}</section>`;
    const channels=kind=>j.channels.filter(c=>c.kind===kind).map(c=>[c.key,c.n,pct(c.conversions,c.n)]);
    return `<h2>${t('Visitor journeys','رحلات الزوّار')}</h2>
      <p class="ops-note">${t('Opted-in browsers only · last 90 days available. A session ends after 30 minutes of inactivity. A bounce is a single view with no other event or 10-second engagement.','المتصفحات الموافقة فقط خلال آخر ٩٠ يومًا. تنتهي الجلسة بعد ٣٠ دقيقة من الخمول. الارتداد مشاهدة واحدة بلا تفاعل أو بقاء لعشر ثوانٍ.')}</p>
      <div class="ops-summary">${tile(t('Visitors','الزوّار'),n(j.visitors))}${tile(t('Sessions','الجلسات'),n(j.sessions))}
      ${tile(t('Bounce rate','معدل الارتداد'),pct(j.bounces,j.sessions))}${tile(t('Returning visitors','الزوّار العائدون'),n(j.returning_users))}
      ${tile(t('7-day retention','الاحتفاظ خلال ٧ أيام'),pct(j.retained,j.eligible))}${tile(t('Quote conversion','تحويل طلبات السعر'),pct(j.quotes,j.sessions))}</div>
      <p class="ops-note">${t('Retention counts new browsers returning on days 1–7, with seven full days observed.','يُحسب الاحتفاظ للمتصفحات الجديدة العائدة في الأيام من ١ إلى ٧ مع توفر أسبوع كامل.')} ${n(j.retained)} / ${n(j.eligible)} · ${t('Conversion counts sessions with a confirmed quote request.','التحويل يحسب الجلسات بطلب سعر مؤكد.')}</p>
      <div class="journey-grid">
      ${bars(t('Shopping funnel · sessions','مسار الشراء · جلسات'),[[t('Visit','زيارة'),j.sessions],[t('Product viewed','عرض منتج'),j.products],[t('Added after viewing','إضافة بعد العرض'),j.bags],[t('Quote after adding','طلب بعد الإضافة'),j.bagQuotes]],j.sessions)}
      ${bars(t('Where shoppers leave','مواقع المغادرة'),[
        [t('No product viewed','بدون عرض منتج'),j.sessions-j.products,pct(j.sessions-j.products,j.sessions)],
        [t('View without quote','عرض دون طلب'),j.products-j.productQuotes,pct(j.products-j.productQuotes,j.products)],
        [t('Bag without quote','سلة دون طلب'),j.bags-j.bagQuotes,pct(j.bags-j.bagQuotes,j.bags)]],j.sessions)}
      ${bars(t('Interactions · sessions','التفاعلات · جلسات'),[[t('3D model','مجسم'),j.models],[t('Video','فيديو'),j.videos],[t('Media fallback','تعذر عرض الوسائط'),j.fallbacks],[t('Lamp options','خيارات المصباح'),j.options],[t('Suggestions','اقتراحات'),j.suggestions],[t('Registration started','بدء التسجيل'),j.registrations]],j.sessions)}
      ${bars(t('Source · quote rate','المصدر · معدل الطلب'),channels('source'),j.sessions)}
      ${bars(t('Device · quote rate','الجهاز · معدل الطلب'),channels('device'),j.sessions)}
      ${bars(t('Top products · views','أعلى مشاهدات المنتجات'),j.top.map(p=>[p.key,p.n]),j.top[0]?.n)}</div>
      <p class="ops-note">${t('Customers requesting a custom quote can skip the bag.','يمكن للعميل طلب سعر خاص دون المرور بالسلّة.')}</p>
      <h2>${t('Verified registrations','التسجيلات الموثّقة')}</h2>
      <div class="ops-summary">${tile(t('Joined in period','سجّلوا خلال الفترة'),n(j.members.verified))}${tile(t('Still subscribed','ما زالوا مشتركين'),n(j.members.opted))}</div>
      <h2>${t('All activity','كل النشاط')}</h2>`;
  }
  function draw(data){
    const total=metric=>data.rows.filter(row=>row.metric===metric).reduce((sum,row)=>sum+row.total,0);
    report.innerHTML=`<h2>${t('Displayed report','التقرير المعروض')} · <bdi>${esc(data.from)}</bdi> – <bdi>${esc(data.through)}</bdi></h2>
      <p>${data.includeTests?t('Includes marked test enquiries and approvals.','يشمل الطلبات والاعتمادات التجريبية المحددة.'):t('Marked test enquiries and approvals are excluded.','تُستبعد الطلبات والاعتمادات التجريبية المحددة.')}</p>
      ${journey(data.journey)}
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
    if(displayed.journey){
      rows.push([],['Opted-in journeys (up to 90 days)','Value']);
      for(const [label,v] of Object.entries(displayed.journey))if(typeof v==='number')rows.push([label,v]);
      rows.push([],['Day','Browsers','Sessions','Views'],...displayed.journey.daily.map(d=>[d.day,d.visitors,d.sessions,d.views]));
      rows.push([],['Channel','Label','Sessions','Quotes'],...displayed.journey.channels.map(c=>[c.kind,c.key,c.n,c.conversions]));
      rows.push([],['Product','Views','Browsers'],...displayed.journey.top.map(p=>[p.key,p.n,p.people]));
    }
    DukaanOperations.download(rows,`fidukaan-activity-${displayed.from}-to-${displayed.through}.csv`);
  };
  load();
}
