window.DukInventoryReport=(()=>{
  const endpoint='/api/admin/inventory',tr=(en,ar)=>studioText(en,ar);
  const pair=labels=>Array.isArray(labels)?labels[lang==='ar'?1:0]||labels[0]||'':'';
  const locale=()=>lang==='ar'?'ar-QA-u-nu-arab':'en-QA';
  const number=(n,signed=false)=>new Intl.NumberFormat(locale(),{signDisplay:signed?'exceptZero':'auto'}).format(n);
  const blank=()=>({sku:'',from:'',to:'',kind:'all'});
  const same=(a,b)=>a.sku===b.sku&&a.from===b.from&&a.to===b.to&&a.kind===b.kind;
  const state={draft:blank(),applied:blank(),badFrom:false,badTo:false,section:'summary',page:0,snapshot:''};
  const signedOut=e=>e.status===401||e.status===403;
  const reportChanged=e=>e.status===409&&e.message==='report_changed';
  function params(){
    const {sku,from,to,kind}=state.applied;
    return {view:'report',...(sku?{sku}:{}),...(from?{from}:{}),...(to?{to}:{}),...(kind==='all'?{}:{kind})};
  }
  function fieldError(){
    const v=state.draft;
    if(v.sku&&!/^[a-z0-9](?:[a-z0-9_-]{0,62}[a-z0-9])?$/i.test(v.sku))return 'sku';
    if(state.badFrom)return 'from';
    if(state.badTo)return 'to';
    if(v.from&&v.to&&v.from>v.to)return 'range';
    return '';
  }
  const dirty=()=>!!fieldError()||!same(state.draft,state.applied);
  const notices={
    loading:['Loading stock report…','جارٍ تحميل تقرير المخزون…'],
    denied:['Sign in with an authorised team account to view this report.','سجّل الدخول بحساب فريق مخوّل لعرض هذا التقرير.'],
    unavailable:['The report could not be loaded. Refresh to try again.','تعذّر تحميل التقرير. حدّثه للمحاولة مجدداً.'],
    cached:['Could not refresh. The last loaded figures are shown.','تعذّر التحديث. تُعرض آخر الأرقام التي تم تحميلها.'],
    changed:['Stock changed. Review the refreshed first page.','تغيّر المخزون. راجع الصفحة الأولى بعد التحديث.'],
    stale:['Stock changed. Refresh the report to continue.','تغيّر المخزون. حدّث التقرير للمتابعة.'],
    preparing:['Preparing the grouped CSV…','جارٍ تجهيز ملف CSV المجمّع…'],
    started:['CSV download started.','بدأ تنزيل ملف CSV.'],
    failed:['The CSV could not be completed. Try downloading it again.','تعذّر إكمال ملف CSV. أعد محاولة تنزيله.'],
    interrupted:['CSV download cancelled.','أُلغي تنزيل ملف CSV.'],
    moved:['Stock changed before the CSV was complete. Review the refreshed report, then download again.','تغيّر المخزون قبل اكتمال ملف CSV. راجع التقرير المحدّث ثم أعد التنزيل.']
  };
  function page(){
    return `<main class="cat-page stock-report">${studioNavigation('#/admin',tr('Team workspace','مساحة الفريق'))}
      <div class="cat-wrap" data-inventory-report>${teamNavigation('inventory')}
        <a class="cat-text-link rep-back" href="#/admin/inventory">${tr('Back to chain inventory','العودة إلى مخزون السلاسل')}</a>
        <header class="cat-heading rep-heading"><h1>${tr('Stock report','تقرير المخزون')}</h1>
          <button type="button" class="cat-button" data-report-refresh>${tr('Refresh report','تحديث التقرير')}</button></header>
        <p class="rep-status" data-report-status role="status">${tr('Loading stock report…','جارٍ تحميل تقرير المخزون…')}</p>
        <div data-report-access hidden><a class="cat-text-link" href="/signin-with-chatgpt?return_to=${encodeURIComponent('/site/?lang='+lang+'#/admin/inventory/report')}">${tr('Sign in with a team account','تسجيل الدخول بحساب الفريق')}</a></div>
        <div data-report-work hidden>
          <section class="cat-panel rep-filters" aria-labelledby="stock-report-filters"><h2 id="stock-report-filters">${tr('Report filters','تصفية التقرير')}</h2>
            <form data-report-filters novalidate><div class="rep-fields">
              <label>${tr('Product SKU','رمز المنتج')}<input type="text" maxlength="64" data-report-sku dir="ltr" autocapitalize="off" autocomplete="off" spellcheck="false" placeholder="${tr('All SKUs','كل رموز المنتجات')}" aria-describedby="report-filter-status"></label>
              <label>${tr('From date','من تاريخ')}<input type="date" min="0001-01-01" max="9999-12-31" data-report-from aria-describedby="report-date-help report-filter-status"></label>
              <label>${tr('To date','إلى تاريخ')}<input type="date" min="0001-01-01" max="9999-12-31" data-report-to aria-describedby="report-date-help report-filter-status"></label>
              <label>${tr('Movement type','نوع الحركة')}<select data-report-kind><option value="all">${tr('All movements','كل الحركات')}</option>
                ${Object.entries(ServiceQuotes.chainMovementNames).map(([key,label])=>`<option value="${key}">${esc(pair(label))}</option>`).join('')}</select></label>
            </div><div class="rep-filter-foot"><small id="report-date-help">${tr('Dates include the full day in Qatar.','تشمل التواريخ اليوم كاملاً بتوقيت قطر.')}</small>
              <div><button type="submit" class="cat-button cat-primary" data-report-apply>${tr('Apply filters','تطبيق التصفية')}</button>
                <button type="button" class="cat-text-link" data-report-clear>${tr('Clear filters','مسح التصفية')}</button></div></div>
              <p class="rep-status" data-report-filter-status id="report-filter-status" role="status"></p></form>
          </section>
          <section class="cat-panel rep-results" aria-labelledby="stock-report-results">
            <div class="rep-bar"><div role="group" class="rep-switch" aria-label="${tr('Report view','طريقة عرض التقرير')}">
              <button type="button" data-report-section="summary" aria-pressed="false">${tr('Stock summary','ملخّص المخزون')}</button>
              <button type="button" data-report-section="movements" aria-pressed="false">${tr('Movements','حركات المخزون')}</button></div>
              <div class="rep-download" role="group" aria-label="${tr('Download the grouped stock report','تنزيل تقرير المخزون المجمّع')}">
                <span>${tr('Grouped CSV · all pages','ملف CSV مجمّع · كل الصفحات')}</span>
                <button type="button" class="cat-button" data-report-export="en" aria-label="${tr('Download grouped CSV in English','تنزيل ملف CSV المجمّع بالإنجليزية')}">English CSV</button>
                <button type="button" class="cat-button" data-report-export="ar" aria-label="${tr('Download grouped CSV in Arabic','تنزيل ملف CSV المجمّع بالعربية')}">CSV بالعربية</button>
                <button type="button" class="cat-text-link" data-report-cancel-export hidden>${tr('Cancel download','إلغاء التنزيل')}</button>
              </div></div><p class="rep-status" data-report-export-status role="status"></p>
            <header class="rep-results-head"><h2 id="stock-report-results" tabindex="-1"></h2><span data-report-total></span></header>
            <p class="rep-explanation" data-report-explanation></p>
            <div data-report-results></div>
            <nav class="rep-pager" data-report-pager aria-label="${tr('Stock report pages','صفحات تقرير المخزون')}" hidden>
              <button type="button" class="cat-page-button" data-report-prev>${tr('Previous','السابق')}</button><span data-report-position></span>
              <button type="button" class="cat-page-button" data-report-next>${tr('Next','التالي')}</button></nav>
          </section>
        </div>
      </div>${footer()}</main>`;
  }
  function stamp(ms){
    if(!Number.isFinite(ms))return '—';
    const date=new Date(ms);
    return `<time datetime="${date.toISOString()}">${esc(new Intl.DateTimeFormat(locale(),{dateStyle:'medium',timeStyle:'medium',timeZone:'Asia/Qatar'}).format(date))}</time>`;
  }
  function product(row){
    const details=[pair(row.chain),numLength(row.length),pair(ServiceQuotes.metalColours[row.metal]),pair(ServiceQuotes.necklaceFinishes[row.finish])].filter(Boolean).join(' · ');
    return `<th scope="row" role="rowheader" class="rep-product"><bdi dir="auto">${esc(pair(row.product)||row.sku)}</bdi> <bdi class="rep-sku" dir="ltr">${esc(row.sku)}</bdi><small dir="auto">${esc(details)}</small></th>`;
  }
  function numLength(length){return length==null||length===''?'':number(Number(length))+' '+tr('cm','سم');}
  function quantity(n,signed=false,missing=tr('Unknown','غير معروف')){
    return Number.isSafeInteger(n)?`<bdi dir="ltr">${esc(number(n,signed))}</bdi>`:esc(missing);
  }
  function cell(label,body,attributes=''){
    return `<td role="cell"><span class="rep-mobile-label" aria-hidden="true">${esc(label)}</span><span class="rep-value" ${attributes}>${body}</span></td>`;
  }
  function summaryRow(row,labels){
    const untracked=tr('Untracked','غير متابَع'),unknown=tr('Unknown','غير معروف');
    const closing=row.closingState==='untracked'?untracked:row.closingState==='unknown'?unknown:quantity(row.closing);
    const carried=row.closingState==='known'&&row.movementCount===0&&state.applied.kind==='all'&&!!state.applied.from;
    const balance=closing+(carried?`<small data-report-carried>${tr('Carried forward','رصيد مُرحّل')}</small>`:'');
    const movementCount=quantity(row.movementCount)+(row.partial?`<small class="rep-partial" data-report-partial>${tr('Some records are incomplete','بعض السجلات غير مكتملة')}</small>`:'');
    return `<tr role="row" data-report-row data-sku="${esc(row.sku)}" data-key="${esc(row.key)}">${product(row)}${cell(labels[1],movementCount,'data-report-movement-count')}
      ${cell(labels[2],quantity(row.added),'data-report-added')}${cell(labels[3],quantity(row.deducted),'data-report-deducted')}
      ${cell(labels[4],balance,'data-report-closing data-state="'+esc(row.closingState)+'"')}</tr>`;
  }
  function movementRow(row,labels){
    const emptyChange=['opening','tracking_ended'].includes(row.kind)?tr('Not applicable','لا ينطبق'):tr('Unknown','غير معروف');
    const emptyBalance=row.kind==='tracking_ended'?tr('Untracked','غير متابَع'):tr('Unknown','غير معروف');
    const proof=(row.quoteId?`<small>${tr('Quote','عرض السعر')} <bdi data-report-quote dir="ltr">${esc(row.quoteId)}</bdi></small>`:'')+
      (row.enquiryId?`<a class="cat-text-link" data-report-enquiry href="#/admin/enquiry/${encodeURIComponent(row.enquiryId)}">${tr('View enquiry','عرض الاستفسار')}</a>`:'');
    return `<tr role="row" data-report-row data-sku="${esc(row.sku)}" data-key="${esc(row.key)}" data-id="${esc(row.id)}" data-kind="${esc(row.kind)}">
      ${product(row)}${cell(labels[1],stamp(row.occurredAt),'data-report-time')}${cell(labels[2],esc(pair(ServiceQuotes.chainMovementNames[row.kind]))+proof)}
      ${cell(labels[3],quantity(row.change,true,emptyChange),'data-report-change')}${cell(labels[4],quantity(row.balance,false,emptyBalance),'data-report-balance')}</tr>`;
  }
  function resultsTable(section,rows){
    const first=tr('Product and chain','المنتج والسلسلة'),summary=section==='summary';
    const labels=summary?[first,tr('Movements','الحركات'),tr('Pieces added','القطع المضافة'),tr('Pieces deducted','القطع المخصومة'),tr('Closing stock','رصيد الإقفال')]:
      [first,tr('Date and time (Qatar)','التاريخ والوقت (قطر)'),tr('Movement type','نوع الحركة'),tr('Change in pieces','التغيّر في عدد القطع'),tr('Balance after','الرصيد بعدها')];
    const row=summary?summaryRow:movementRow;
    return `<table class="rep-table" role="table" aria-labelledby="stock-report-results"><thead role="rowgroup"><tr role="row">
      ${labels.map(label=>`<th scope="col" role="columnheader">${esc(label)}</th>`).join('')}</tr></thead>
      <tbody role="rowgroup">${rows.map(value=>row(value,labels)).join('')}</tbody></table>`;
  }
  function mount(){
    const root=document.querySelector('[data-inventory-report]'),find=selector=>root.querySelector(selector);
    const work=find('[data-report-work]'),form=find('[data-report-filters]'),results=find('[data-report-results]');
    const sku=find('[data-report-sku]'),from=find('[data-report-from]'),to=find('[data-report-to]'),kind=find('[data-report-kind]');
    let live=true,authorised=false,loading=false,problem='loading',exportStatus='',data=null,lastHTML='';
    let queryJob,csvJob,latestExport='';
    sku.value=state.draft.sku;from.value=state.draft.from;to.value=state.draft.to;kind.value=state.draft.kind;
    const refreshButton=find('[data-report-refresh]');
    const stopBadge=staffChainInventory.teamBadge();
    function stopQuery(){queryJob?.abort();queryJob=null;loading=false;}
    function stopExport(message='interrupted'){
      if(!csvJob)return;
      csvJob.abort();csvJob=null;exportStatus=message;
    }
    function status(node,code){
      const value=pair(notices[code]);if(node.textContent!==value)node.textContent=value;
      node.dataset.warning=String(['unavailable','cached','denied','stale','failed','moved'].includes(code));
    }
    function setTable(html){if(html!==lastHTML){results.innerHTML=html;lastHTML=html;}}
    function paint(){
      if(!live)return;
      work.hidden=!authorised;find('[data-report-access]').hidden=problem!=='denied';
      status(find('[data-report-status]'),problem);status(find('[data-report-export-status]'),exportStatus);
      const pending=dirty(),issue=fieldError(),good=!!data&&!pending&&authorised;
      const reliable=good&&!['cached','stale','unavailable','denied'].includes(problem);
      const summary=state.section==='summary',heading=summary?tr('Closing stock by combination','رصيد الإقفال حسب التركيبة'):tr('Stock movements','حركات المخزون');
      find('#stock-report-results').textContent=heading;
      const filterMessage=issue==='sku'?tr('Use the full product SKU, including any internal hyphens or underscores.','أدخل رمز المنتج كاملاً، بما في ذلك الشرطات أو الشرطات السفلية في وسطه.'):
        issue==='range'?tr('Choose an end date on or after the start date.','اختر تاريخ انتهاء يوافق تاريخ البدء أو يليه.'):
        issue?tr('Enter a complete date or clear the date field.','أدخل تاريخاً كاملاً أو امسح حقل التاريخ.'):
        pending?tr('Apply your filters to view or download the matching report.','طبّق التصفية لعرض التقرير المطابق أو تنزيله.'):'';
      const filterStatus=find('[data-report-filter-status]');filterStatus.textContent=filterMessage;filterStatus.dataset.warning=String(!!issue);
      sku.setAttribute('aria-invalid',String(issue==='sku'));from.setAttribute('aria-invalid',String(state.badFrom));to.setAttribute('aria-invalid',String(state.badTo||issue==='range'));
      find('[data-report-apply]').disabled=!pending||!!issue;
      find('[data-report-clear]').disabled=!pending&&same(state.applied,blank());
      refreshButton.disabled=pending&&authorised;
      for(const b of root.querySelectorAll('[data-report-section]')){b.setAttribute('aria-pressed',String(b.dataset.reportSection===state.section));b.disabled=pending;}
      for(const b of root.querySelectorAll('[data-report-export]'))b.disabled=!reliable||!!csvJob;
      find('[data-report-cancel-export]').hidden=!csvJob;
      find('[data-report-pager]').hidden=!good||data.total<=data.pageSize;
      find('[data-report-prev]').disabled=!good||loading||data.page===0;
      find('[data-report-next]').disabled=!good||loading||(data.page+1)*data.pageSize>=data.total;
      results.setAttribute('aria-busy',String(loading));
      const explain=find('[data-report-explanation]');
      if(!good){
        setTable('');find('[data-report-total]').textContent='';find('[data-report-position]').textContent='';explain.textContent='';return;
      }
      const end=state.applied.to?new Intl.DateTimeFormat(locale(),{calendar:'gregory',dateStyle:'medium',timeZone:'Asia/Qatar'}).format(new Date(state.applied.to+'T12:00:00Z')):'';
      explain.textContent=summary?(end?tr('Added and deducted pieces follow your filters. Closing stock includes all movement types through '+end+' in Qatar.',
        'تتبع القطع المضافة والمخصومة التصفية المحددة. يشمل رصيد الإقفال جميع أنواع الحركات حتى '+end+' بتوقيت قطر.'):
        tr('Added and deducted pieces follow your filters. Closing stock includes all movement types up to the time of this report.','تتبع القطع المضافة والمخصومة التصفية المحددة. يشمل رصيد الإقفال جميع أنواع الحركات حتى وقت إعداد التقرير.')):
        tr('Movement times are shown in Qatar time.','تُعرض أوقات الحركات بتوقيت قطر.');
      find('[data-report-total]').textContent=(summary?tr('Combinations','التركيبات'):tr('Movements','الحركات'))+' · '+number(data.total);
      find('[data-report-position]').textContent=tr('Page ','الصفحة ')+number(data.page+1)+' / '+number(Math.max(1,Math.ceil(data.total/data.pageSize)));
      const empty=summary?tr('No combinations match these filters.','لا توجد تركيبات تطابق هذه التصفية.'):tr('No movements match these filters.','لا توجد حركات تطابق هذه التصفية.');
      setTable(data.rows.length?resultsTable(state.section,data.rows):`<p class="rep-empty" data-report-empty>${empty}</p>`);
    }
    function rejectAccess(){
      authorised=false;data=null;state.snapshot='';stopExport('denied');problem='denied';paint();
    }
    async function fetchReport(query,signal){
      const response=await fetch(endpoint+'?'+query,{cache:'no-store',credentials:'same-origin',signal,redirect:'error'});
      if(!response.ok){
        const body=await response.json().catch(()=>null);
        throw Object.assign(Error(body?.error||'unavailable'),{status:response.status});
      }
      return response;
    }
    function recoverSnapshot(duringExport=false,origin=null){
      const interrupted=!!csvJob||duringExport;
      stopQuery();stopExport('moved');if(interrupted)exportStatus='moved';
      state.snapshot='';state.page=0;data=null;
      return load({after:'changed',recover:false,origin});
    }
    async function load({background=false,after='',recover=true,origin=null}={}){
      if(!live)return;
      stopQuery();const request=new AbortController();queryJob=request;loading=true;
      const pin=state.snapshot,section=state.section,page=state.page;
      const query=new URLSearchParams({...params(),section,page:String(page)});
      if(pin)query.set('snapshot',pin);
      if(!background){problem='loading';data=null;}
      paint();
      try{
        const response=await fetchReport(query,request.signal),record=await response.json();
        if(!live||queryJob!==request||request.signal.aborted)return;
        const snapshot=typeof record.snapshot==='string'||Number.isSafeInteger(record.snapshot)?String(record.snapshot):'';
        if(!snapshot||record.section!==section||!Array.isArray(record.rows)||!Number.isSafeInteger(record.total)||record.total<0||
           !Number.isSafeInteger(record.pageSize)||record.pageSize<1||!Number.isSafeInteger(record.page)||record.page<0)throw Error('unavailable');
        if(pin&&pin!==snapshot)throw Object.assign(Error('report_changed'),{status:409});
        authorised=true;state.snapshot=snapshot;
        const last=Math.max(0,Math.ceil(record.total/record.pageSize)-1);
        if(record.page>last){state.page=last;return load({after,origin});}
        state.page=record.page;data=record;problem=after;loading=false;paint();
        if(origin&&!dirty()&&(document.activeElement===origin||document.activeElement===document.body))find('#stock-report-results').focus();
      }catch(e){
        if(!live||queryJob!==request||request.signal.aborted)return;
        if(signedOut(e)){rejectAccess();return;}
        if(reportChanged(e)&&recover&&pin)return recoverSnapshot(false,origin);
        if(reportChanged(e)){stopExport('moved');data=null;state.snapshot='';problem='stale';}
        else problem=background&&data?'cached':'unavailable';
        paint();
      }finally{if(queryJob===request){queryJob=null;loading=false;paint();}}
    }
    function capture(){
      const next={sku:sku.value.trim(),from:from.value,to:to.value,kind:kind.value};
      const bad=field=>field.validity.badInput||field.validity.rangeOverflow||field.validity.rangeUnderflow;
      const badFrom=bad(from),badTo=bad(to);
      if(same(state.draft,next)&&state.badFrom===badFrom&&state.badTo===badTo)return;
      state.draft=next;state.badFrom=badFrom;state.badTo=badTo;
      stopQuery();stopExport();if(exportStatus!=='interrupted')exportStatus='';
      if(problem==='loading')problem='';
      if(!dirty()&&!data&&authorised){load();return;}
      paint();
    }
    function apply(reset=false){
      if(!reset){
        capture();const invalid=fieldError();if(invalid){(invalid==='sku'?sku:invalid==='from'?from:to).focus();return;}
      }
      stopExport('');exportStatus='';state.snapshot='';state.page=0;state.badFrom=state.badTo=false;
      if(reset){state.draft=blank();sku.value='';from.value='';to.value='';kind.value='all';}
      state.applied={...state.draft};load();
    }
    function csvFilename(response,language){
      const raw=/(?:^|;)\s*filename\s*=\s*(?:"([^"]+)"|([^;]+))/i.exec(response.headers.get('Content-Disposition')||'');
      const value=(raw?.[1]||raw?.[2]||'').trim();
      return /^[\x20-\x7e]+\.csv$/i.test(value)&&!(/[/\\:*?"<>|]/.test(value))?value:'dukaan-stock-report-'+language+'.csv';
    }
    async function csv(language){
      if(!live||!authorised||!data||dirty()||csvJob||!state.snapshot||!['en','ar'].includes(language))return;
      const request=new AbortController(),snapshot=state.snapshot;
      csvJob=request;latestExport=language;exportStatus='preparing';paint();
      const query={...params(),format:'csv',part:'1',lang:language,snapshot},chunks=[];
      const active=()=>live&&csvJob===request&&!request.signal.aborted&&state.snapshot===snapshot;
      let page=0,name;
      try{
        for(;;){
          const response=await fetchReport(new URLSearchParams({...query,page:String(page)}),request.signal);
          if(!active())return;
          if(response.headers.get('X-Report-Snapshot')!==snapshot)throw Object.assign(Error('report_changed'),{status:409});
          if(!/^text\/csv(?:\s*;|$)/i.test(response.headers.get('Content-Type')||''))throw Error('csv');
          if(page===0)name=csvFilename(response,language);
          const bytes=await response.blob();if(!active())return;chunks.push(bytes);
          const next=response.headers.get('X-Report-Next');
          if(next===null||next==='')break;
          if(!/^\d+$/.test(next)||Number(next)!==page+1)throw Error('page');
          page++;
        }
        const file=new Blob(chunks,{type:'text/csv;charset=utf-8'}),url=URL.createObjectURL(file);
        const link=document.createElement('a');link.href=url;link.download=name;
        try{document.body.append(link);link.click();}
        finally{link.remove();setTimeout(()=>URL.revokeObjectURL(url),30000);}
        exportStatus='started';
      }catch(e){
        if(!active())return;
        if(signedOut(e)){rejectAccess();return;}
        if(reportChanged(e)){recoverSnapshot(true);return;}
        exportStatus='failed';
      }finally{if(csvJob===request){csvJob=null;paint();}}
    }
    form.addEventListener('input',capture);form.addEventListener('change',capture);
    form.addEventListener('submit',e=>{e.preventDefault();apply();});
    root.addEventListener('click',e=>{
      const b=e.target.closest('button');if(!b||b.disabled)return;
      if(b===refreshButton){stopExport();state.snapshot='';state.page=0;load();return;}
      if(b.hasAttribute('data-report-clear')){apply(true);return;}
      if(b.hasAttribute('data-report-cancel-export')){stopExport();paint();return;}
      if(b.dataset.reportExport){
        if(e.detail<=1||exportStatus!=='started'||b.dataset.reportExport!==latestExport)csv(b.dataset.reportExport);return;
      }
      if(dirty())return;
      if(b.dataset.reportSection&&b.dataset.reportSection!==state.section){
        state.section=b.dataset.reportSection;state.page=0;load({origin:b});return;
      }
      if(data&&(b.hasAttribute('data-report-prev')||b.hasAttribute('data-report-next'))){
        state.page+=b.hasAttribute('data-report-prev')?-1:1;load({origin:b});
      }
    });
    root.addEventListener('keydown',e=>{if(e.repeat&&e.target.closest('[data-report-export]')&&['Enter',' '].includes(e.key))e.preventDefault();});
    function verify(){if(live&&!document.hidden&&!queryJob&&!csvJob&&!dirty()&&authorised)load({background:true});}
    const storage=e=>{if(e.key==='dukaan-catalogue-update')verify();};
    window.addEventListener('focus',verify);window.addEventListener('dukaan-catalogue-changed',verify);window.addEventListener('storage',storage);
    document.addEventListener('visibilitychange',verify);
    load();
    return ()=>{
      live=false;stopQuery();stopExport();stopBadge();
      window.removeEventListener('focus',verify);window.removeEventListener('dukaan-catalogue-changed',verify);window.removeEventListener('storage',storage);
      document.removeEventListener('visibilitychange',verify);
    };
  }
  return {page,mount};
})();

