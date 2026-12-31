/* Owner-only enquiry and quote workspace. */
let closeAdminModel=()=>{};
function bindAdminPrintModel(root,brief,id){
  const details=root.querySelector('[data-admin-model]');
  if(!details)return;
  let release=()=>{};
  details.ontoggle=()=>{
    release();release=()=>{};
    if(details.open)release=mountDesignPreview(details.querySelector('[data-design-preview]'),brief.scope,lang,async line=>{
      const r=await fetch('/api/admin?file='+encodeURIComponent(id)+(Number.isInteger(line)?'&line='+line:''),{cache:'no-store'});
      if(!r.ok)throw Error('file');return r.blob();
    },brief.necklaceProduct);
  };
  closeAdminModel=()=>{details.ontoggle=null;release();closeAdminModel=()=>{};};
  releaseProductStudio=closeAdminModel;
}
const adminCopy={en:{withdrawn:'Withdrawn',expired:'Expired',fresh:'Create fresh quote',freshBased:'New quote based on',freshValidity:'Choose a new validity date, or leave it blank for a 30-day approval link.',freshFrom:'New offer following',changes_requested:'Changes requested',superseded:'Replaced by a revision',changeNote:'Customer’s requested changes',title:'Enquiries',subtitle:'Find requests, prepare quotes and keep the team up to date.',search:'Search name, email or service',all:'All',allServices:'All services',allStatuses:'All statuses',new:'New',reviewing:'Reviewing',quoted:'Quoted',accepted:'Accepted',declined:'Declined',draft:'Draft',issued:'Issued',filters:'Filter enquiries',shown:'Showing',of:'of',empty:'No enquiries match these filters.',limit:'Showing up to the latest 500 enquiries.',service:'Service',status:'Status',date:'Date',customer:'Customer',language:'Language',back:'Back to enquiries',request:'Request details',notes:'Internal notes',save:'Save enquiry',saved:'Saved.',failed:'Could not save. Please try again.',attachment:'Download attachment',design:'Customer selections',quoteBuilder:'Quote builder',newQuote:'New quote draft',revision:'New revision based on',add:'Add line item',description:'Description',quantity:'Quantity',unit:'Unit price (QAR)',line:'Line total',remove:'Remove',delivery:'Delivery charge (QAR)',valid:'Valid until (optional)',terms:'Terms and notes',quoteLanguage:'Quote language',subtotal:'Subtotal',total:'Total',saveDraft:'Save draft',cancelRevision:'Cancel revision',quotes:'Quote history',noQuotes:'No quotes have been created for this enquiry.',print:'Print / save PDF',revise:'Create revision',quoteStatus:'Quote status',saveStatus:'Save status',original:'Revision of',business:'Dukaan',businessPlaceholder:'Contact details coming soon',quotation:'QUOTATION',reference:'Reference',prepared:'Prepared for',issuedOn:'Created',validUntil:'Valid until',notSet:'Not specified',draftNotice:'Draft quote — subject to confirmation.',manual:'Record an approval here when a customer confirms outside the shop. An accepted quote releases the order to production.',priceHelp:'Enter QAR amounts to two decimal places.',en:'English',ar:'Arabic',copy:'Copy enquiry reference',copied:'Reference copied',quoteError:'Please check the line items, date and delivery charge.',noNotes:'No customer message provided.'},ar:{withdrawn:'مسحوب',expired:'منتهي الصلاحية',fresh:'إنشاء عرض سعر جديد',freshBased:'عرض سعر جديد بناءً على',freshValidity:'اختر تاريخ صلاحية جديداً، أو اتركه فارغاً ليبقى رابط الموافقة صالحاً لمدة ٣٠ يوماً.',freshFrom:'عرض جديد بعد',changes_requested:'طلب العميل تعديلاً',superseded:'حلّ محله عرض معدّل',changeNote:'التعديلات التي طلبها العميل',title:'الاستفسارات',subtitle:'ابحث عن الطلبات وأعد عروض الأسعار وتابع حالة العمل.',search:'ابحث بالاسم أو البريد أو الخدمة',all:'الكل',allServices:'جميع الخدمات',allStatuses:'جميع الحالات',new:'جديد',reviewing:'قيد المراجعة',quoted:'تم التسعير',accepted:'مقبول',declined:'مرفوض',draft:'مسودة',issued:'صدر',filters:'تصفية الاستفسارات',shown:'عرض',of:'من',empty:'لا توجد استفسارات تطابق البحث.',limit:'يتم عرض أحدث 500 استفسار كحد أقصى.',service:'الخدمة',status:'الحالة',date:'التاريخ',customer:'العميل',language:'اللغة',back:'العودة إلى الاستفسارات',request:'تفاصيل الطلب',notes:'ملاحظات داخلية',save:'حفظ الاستفسار',saved:'تم الحفظ.',failed:'تعذر الحفظ. يرجى المحاولة مجدداً.',attachment:'تنزيل المرفق',design:'اختيارات العميل',quoteBuilder:'إعداد عرض سعر',newQuote:'مسودة عرض جديدة',revision:'مراجعة جديدة بناءً على',add:'إضافة بند',description:'الوصف',quantity:'الكمية',unit:'سعر الوحدة (ر.ق)',line:'إجمالي البند',remove:'حذف',delivery:'رسوم التوصيل (ر.ق)',valid:'صالح حتى (اختياري)',terms:'الشروط والملاحظات',quoteLanguage:'لغة عرض السعر',subtotal:'المجموع الفرعي',total:'الإجمالي',saveDraft:'حفظ المسودة',cancelRevision:'إلغاء المراجعة',quotes:'سجل عروض الأسعار',noQuotes:'لم يتم إنشاء عروض أسعار لهذا الاستفسار.',print:'طباعة / حفظ PDF',revise:'إنشاء مراجعة',quoteStatus:'حالة عرض السعر',saveStatus:'حفظ الحالة',original:'مراجعة لـ',business:'دكان',businessPlaceholder:'بيانات الاتصال ستُضاف لاحقاً',quotation:'عرض سعر',reference:'المرجع',prepared:'معدّ لـ',issuedOn:'تاريخ الإنشاء',validUntil:'صالح حتى',notSet:'غير محدد',draftNotice:'مسودة عرض سعر — تخضع للتأكيد.',manual:'سجّل هنا الموافقة التي تتلقاها من العميل خارج المتجر ليدخل الطلب المعتمد في قائمة الإنتاج.',priceHelp:'أدخل المبالغ بالريال القطري حتى منزلتين عشريتين.',en:'الإنجليزية',ar:'العربية',copy:'نسخ مرجع الاستفسار',copied:'تم نسخ المرجع',quoteError:'يرجى التحقق من البنود والتاريخ ورسوم التوصيل.',noNotes:'لم تُقدّم رسالة من العميل.'}};
let adminState={id:null,search:'',service:'',status:''};
// Only keep comparisons for the mounted editors. No customer drafts in browser storage.
const enquiryDrafts=(()=>{
  const saved=new WeakMap();
  function values(form){
    return JSON.stringify([...form.querySelectorAll('input,textarea,select')].map(field=>
      field.type==='checkbox'?field.checked:field.value));
  }
  const remember=form=>saved.set(form,values(form));
  const changed=form=>saved.has(form)&&saved.get(form)!==values(form);
  const dirty=except=>[...document.querySelectorAll('#admin-root form,[data-payment-form]')].some(form=>form!==except&&changed(form));
  const warn=()=>confirm(studioText('This will discard unsaved edits. Continue? Cancel to keep editing.',
    'ستفقد التعديلات غير المحفوظة. هل تريد المتابعة؟ اختر إلغاء لمواصلة التعديل.'));
  const allow=except=>!dirty(except)||warn();
  window.addEventListener('beforeunload',event=>{
    if(dirty()){event.preventDefault();event.returnValue=true;}
  });
  document.addEventListener('click',event=>{
    if(event.target.closest?.('#language')&&!allow()){event.preventDefault();event.stopImmediatePropagation();}
  },true);
  return {remember,changed,allow,replace:form=>!changed(form)||warn()};
})();

function enquiryWriteError(response,message,id){
  if(response.redirected||[401,403].includes(response.status)){
    message.replaceChildren(L().unauth+' ',adminSignIn('#/admin/enquiry/'+encodeURIComponent(id)));
  }else if(response.status===404){
    message.textContent=studioText('The record is no longer available. Return to search and check the reference.',
      'لم يعد السجل متاحاً. عُد إلى البحث وتحقّق من المرجع.');
  }else return false;
  return true;
}


const A=()=>adminCopy[lang];
function reminderCheckedAt(time) {
  return new Intl.DateTimeFormat(lang==='ar'?'ar-QA-u-nu-arab':'en-GB',{dateStyle:'medium',timeStyle:'short',timeZone:'Asia/Qatar',calendar:'gregory'}).format(time);
}
function reminderRunSummary(run) {
  if (!run) return '';
  const ar=lang==='ar', time=reminderCheckedAt(run.checked_at);
  const checked=ar?'آخر فحص لتذكيرات عروض الأسعار':'Quote reminders last checked';
  const setup=run.status==='delivery_disabled'?(ar?' · بانتظار تفعيل بريد العملاء':' · Awaiting customer email setup'):'';
  return `<p id="admin-reminders" class="admin-muted">${checked} <bdi>${esc(time)}</bdi> ${ar?'بتوقيت الدوحة':'Doha time'}${setup}</p>`;
}
function availableTeamServices(recordedServices){
  const historical=new Set(recordedServices);
  return knownServices.filter(service=>ServiceQuotes.isProduction(service.id)||historical.has(service.id));
}
const serviceName=id=>{if(id==='studio-question')return studioText('Studio question','سؤال للاستوديو');if(id==='storefront')return studioText('Dukaan shop','متجر دكان');const s=knownServices.find(x=>x.id===id);return s?title(s):id};
const money=minor=>(minor/100).toFixed(2);
const lineMinor=x=>Math.round(Number(x.quantity)*Math.round(Number(x.price)*100));
const amount=q=>{let items=[];try{items=JSON.parse(q.items)}catch{};let subtotal=items.reduce((n,x)=>n+lineMinor(x),0),delivery=Number(q.delivery_minor)||0;return {items,subtotal,delivery,total:subtotal+delivery}};
function quotedNecklaces(binding,locale){
  if(!binding?.units.length)return '';
  const ar=locale==='ar',numbers=new Intl.NumberFormat(ar?'ar-QA-u-nu-arab':'en-QA');
  return `<section><strong>${ar?'القلائد المشمولة في العرض':'Necklaces in this quote'}</strong><ul>${binding.units.map(unit=>
    `<li><bdi>${esc(unit.name)}</bdi> · ${esc(unit.labels[ar?1:0])} · <bdi>${esc(unit.sku)}</bdi> × <b>${numbers.format(unit.quantity)}</b></li>`).join('')}</ul></section>`;
}

// The stock count belongs to an enquiry design even when its billable rows are renamed or replaced.
function bindQuotedNecklaces(container,designs,updateTotal){
  const fields=new Map();
  const panel=document.createElement('fieldset'),notice=document.createElement('p'),ar=lang==='ar';
  if(designs.length){
    panel.className='quote-necklace-counts';
    const title=document.createElement('legend');title.textContent=ar?'عدد القلائد في العرض':'Necklaces in this quote';
    const hint=document.createElement('small');
    hint.textContent=ar?'حدّد عدد القلائد لكل تصميم. تتحدّث البنود المرتبطة بالتصميم مع العدد. أدخل صفراً لاستبعاد التصميم.':'Set the piece count for each design. Linked billing quantities update together. Enter zero to leave a design out.';
    notice.hidden=true;notice.setAttribute('role','status');
    notice.textContent=ar?'أكّد الكمية لكل تصميم تُسعّره ببنود مخصّصة.':'Confirm the piece count for each design with custom billing rows.';
    const list=document.createElement('div');list.className='quote-settings';panel.append(title,hint,notice,list);
    for(const design of designs){
      const label=document.createElement('label'),name=document.createElement('bdi'),details=document.createElement('small');
      name.textContent=design.name;details.textContent=design.labels[ar?1:0]+' · '+design.sku;
      const input=document.createElement('input');input.type='number';input.min='0';input.max='100000';input.step='1';input.required=true;
      input.setAttribute('data-quoted-necklaces',design.ref);label.append(name,details,input);list.append(label);fields.set(design.ref,input);
      input.oninput=()=>apply(design.ref,input.value);
    }
    container.before(panel);
  }
  function apply(ref,value){
    const input=fields.get(ref);if(!input)return;
    input.value=value;
    for(const row of container.children)if(row.dataset.necklaceRef===ref)row.querySelector('.qty').value=value;
    if([...fields.values()].every(field=>field.value!==''))notice.hidden=true;
    updateTotal();
  }
  container.addEventListener('input',event=>{
    if(event.target.matches('.qty'))apply(event.target.closest('.quote-row').dataset.necklaceRef,event.target.value);
  });
  return {
    restore(units){for(const [ref,input] of fields)input.value=units?.find(unit=>unit.ref===ref)?.quantity??'';notice.hidden=units!=null;},
    removed(ref){
      if(ref&&fields.get(ref)?.valueAsNumber>0&&![...container.children].some(row=>row.dataset.necklaceRef===ref)){fields.get(ref).value='';notice.hidden=false;}
    },
    counts:()=>[...fields].map(([ref,input])=>({ref,quantity:input.valueAsNumber}))
  };
}
const dateText=(v,locale)=>{if(!v)return '';if(typeof v==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(v))return v;return new Date(Number(v)).toLocaleDateString(locale==='ar'?'ar-QA':'en-GB')};
adminPage=function(){
  return `<main class="team-page">${studioNavigation('#/shop',studioText('View shop','عرض المتجر'))}
    <div class="team-heading wrap">${teamNavigation('enquiries')}<h1>${A().title}</h1><p>${A().subtitle}</p></div>
    <section class="section admin-section"><div class="wrap"><div id="admin-root" class="panel">${L().loading}</div></div></section>${footer()}</main>`;
};
loadAdmin=async function(){closeAdminModel();if(adminState.id)return showEnquiry(adminState.id);return mountAdminEnquirySearch(document.getElementById('admin-root'));};
function printQuote(q,e,catalogue){const locale=q.language==='ar'?'ar':'en',a=adminCopy[locale],v=amount(q),ar=locale==='ar';const html=`<!doctype html><html lang="${locale}" dir="${ar?'rtl':'ltr'}"><head><meta charset="utf-8"><title>${a.quotation}</title><style>body{font:15px Arial,sans-serif;color:#171717;max-width:860px;margin:45px auto;padding:0 24px;line-height:1.5}header{display:flex;justify-content:space-between;gap:20px;border-bottom:2px solid #222;padding-bottom:20px}h1{margin:0}small{color:#666}.meta{display:flex;justify-content:space-between;gap:20px;margin:30px 0;flex-wrap:wrap}table{width:100%;border-collapse:collapse}th,td{text-align:start;border-bottom:1px solid #ddd;padding:12px 6px}.totals{margin:24px 0 24px auto;width:min(330px,100%)}.totals div{display:flex;justify-content:space-between;padding:7px 0}.total{border-top:2px solid #222;font-weight:bold}.terms{white-space:pre-wrap;overflow-wrap:anywhere}.note{margin-top:35px;color:#777;font-size:13px}</style></head><body><header><div><strong>${a.business}</strong><br><small>${a.businessPlaceholder}</small></div><h1>${a.quotation}</h1></header><div class="meta"><div><strong>${a.prepared}</strong><br>${esc(e.name)}<br>${esc(e.email)}</div><div><strong>${a.reference}:</strong> ${esc(q.id)}<br>${a.issuedOn}: ${dateText(q.created_at,locale)}<br>${a.validUntil}: ${esc(dateText(q.valid_until,locale)||a.notSet)}</div></div>${catalogue?`<strong>${tideCopy[locale].sample}</strong>${quoteScopeMarkup(catalogue,locale)}`:''}${quotedNecklaces(q.chainBinding,locale)}<table><thead><tr><th>${a.description}</th><th>${a.quantity}</th><th>${a.unit}</th><th>${a.line}</th></tr></thead><tbody>${v.items.map(x=>`<tr><td>${esc(x.description)}</td><td>${esc(x.quantity)}</td><td>${money(Math.round(x.price*100))}</td><td>${money(lineMinor(x))}</td></tr>`).join('')}</tbody></table><div class="totals"><div><span>${a.subtotal}</span><span>${money(v.subtotal)} QAR</span></div><div><span>${a.delivery}</span><span>${money(v.delivery)} QAR</span></div><div class="total"><span>${a.total}</span><span>${money(v.total)} QAR</span></div></div>${q.terms?`<strong>${a.terms}</strong><p class="terms">${esc(q.terms)}</p>`:''}<p class="note">${q.status==='draft'?a.draftNotice:''}</p></body></html>`;const doc=new DOMParser().parseFromString(html,'text/html');const old=document.querySelector('.quote-print-preview');if(old)old.remove();const overlay=document.createElement('section');overlay.className='quote-print-preview';overlay.setAttribute('role','dialog');overlay.setAttribute('aria-modal','true');overlay.setAttribute('aria-label',a.quotation);overlay.lang=locale;overlay.dir=ar?'rtl':'ltr';overlay.innerHTML=`<div class="quote-preview-actions"><button type="button" class="secondary" data-close>${ar?'إغلاق':'Close'}</button><button type="button" class="pill" data-print-now>${a.print}</button></div><article class="quote-print-sheet">${doc.body.innerHTML}</article>`;document.body.appendChild(overlay);document.body.classList.add('quote-print-active');let close=()=>{overlay.remove();document.body.classList.remove('quote-print-active');document.removeEventListener('keydown',onKey)};let onKey=event=>{if(event.key==='Escape')close()};overlay.querySelector('[data-close]').onclick=close;overlay.querySelector('[data-print-now]').onclick=()=>window.print();document.addEventListener('keydown',onKey);overlay.querySelector('[data-close]').focus();}
showEnquiry=async function(id){closeAdminModel();adminState.id=id;const root=document.getElementById('admin-root'),a=A();root.textContent=L().loading;try{const response=await fetch('/api/admin?id='+encodeURIComponent(id),{cache:'no-store'});if(!response.ok)throw Error();const {enquiry:e,workflow,artworkFiles=[],quotes,catalogueQuote,serviceQuote,chainDesigns=[],chainTemplateRefs=[]}=await response.json();const template=serviceQuote||catalogueQuote;let design={};try{design=JSON.parse(e.design||'{}')}catch{}const keys={reference:studioText('Portfolio reference','المشروع المرجعي'),product:lang==='ar'?'المنتج':'Product',inscription:lang==='ar'?'الاسم على التعليقة':'Name on the pendant',metal:lang==='ar'?'لون المعدن':'Metal colour',message:lang==='ar'?'الرسالة':'Message',colour:lang==='ar'?'اللون':'Colour',placement:lang==='ar'?'الموضع':'Placement',method:lang==='ar'?'طريقة الإنتاج':'Method',quantity:a.quantity,ink:lang==='ar'?'لون النص':'Text colour',textSize:lang==='ar'?'حجم النص':'Text size',material:lang==='ar'?'المادة':'Material',dimensions:lang==='ar'?'الأبعاد المطلوبة':'Requested dimensions',finish:lang==='ar'?'التشطيب':'Finish',filename:lang==='ar'?'الملف':'File',scope:lang==='ar'?'نطاق الاهتمام':'Areas of interest',goals:lang==='ar'?'تفاصيل الفكرة':'Project details',timeline:lang==='ar'?'الإطار الزمني':'Timeline',targetDate:lang==='ar'?'التاريخ المستهدف':'Target date'};let designRows=Object.entries(design).filter(([k,v])=>k!=='quoteScope'&&(!serviceQuote||k!=='reference')&&(!serviceQuote||!ServiceQuotes.isProduction(e.service)||['scope','timeline','targetDate'].includes(k))&&(!catalogueQuote || !Object.hasOwn(catalogueQuote.brief,k))&&!k.endsWith('Code')&&k!=='kind'&&v!==''&&v!=null);root.innerHTML=`<button class="linkbutton" id="back-admin">${a.back}</button> <a class="linkbutton" href="/dashboard/orders?lang=${lang}&amp;enquiry=${encodeURIComponent(id)}">${studioText('Create design approval','إنشاء طلب اعتماد التصميم')}</a><div class="admin-detail-heading"><div><span class="eyebrow">${esc(serviceName(e.service))}</span><h2>${esc(e.name)}</h2><p>${esc(e.email)} · ${dateText(e.created_at,lang)} · ${a.language}: ${esc(a[e.language]||e.language)}</p></div><span class="status-badge">${esc(a[e.status]||e.status)}</span></div><div class="admin-details-grid"><div class="admin-box"><h3>${a.request}</h3><p class="preserve">${esc(e.details||a.noNotes)}</p><small>${a.reference}: ${esc(e.id)}</small>${e.file_key&&e.file_name?`<p><a class="textlink" href="/api/admin?file=${encodeURIComponent(id)}">${a.attachment}: ${esc(e.file_name)}</a></p>`:''}${artworkFiles.map(file=>`<p><a class="textlink" href="/api/admin?file=${encodeURIComponent(id)}&amp;line=${file.index}">${a.attachment} · <bdi>${esc(file.name)}</bdi></a></p>`).join('')}${designRows.length?`<div class="admin-selections"><strong>${a.design}</strong><dl>${designRows.map(([k,v])=>`<div><dt>${esc(keys[k]||jewellerySizes[k]?.label?.[lang==='ar'?1:0]||k)}</dt><dd dir="auto">${esc(designDisplayValue(design,k,v))}</dd></div>`).join('')}</dl></div>`:''}${template?quoteScopeMarkup(template.brief,lang):''}${['3d-printing','uv-printing','storefront'].includes(template?.brief?.service)&&!e.originals_removed_at&&previewableDesign(template.brief)?`<details class="customer-design" data-admin-model><summary>${template.brief.service==='3d-printing'?studioText('Inspect print model','معاينة نموذج الطباعة'):studioText('Inspect print artwork','معاينة تصميم الطباعة')}</summary>${designPreview(template.brief,lang)}</details>`:''}</div><form id="update-enquiry" class="form admin-box"><h3>${a.status}</h3><label>${a.status}<select name="status">${e.status==='expired'?`<option value="expired" selected>${a.expired}</option>`:''}${['new','reviewing','quoted','changes_requested','accepted','declined'].map(v=>`<option value="${v}" ${e.status===v?'selected':''}>${a[v]}</option>`).join('')}</select></label><label>${a.notes}<textarea name="notes" maxlength="5000">${esc(e.notes)}</textarea></label><button class="pill">${a.save}</button><div id="update-status" role="status"></div></form></div><div id="pj-detail"></div><section class="admin-quote-section"><div class="admin-quote-heading"><div><span class="eyebrow">${a.quoteBuilder}</span><h2 id="quote-form-heading">${a.newQuote}</h2></div><button class="secondary" id="cancel-revision" hidden>${a.cancelRevision}</button></div><form id="quote-form" class="form"><div class="revision-note" id="revision-request" hidden><strong>${a.changeNote}</strong><p class="preserve" dir="auto"></p></div>${template?`<div class="tide-rate-note"><strong>${tideCopy[lang].sample}</strong><small>${serviceQuote&&ServiceQuotes.isProduction(e.service)?studioText('Setup is charged once. Material and finishing rates apply to each piece. You can edit each line.','يُحتسب تجهيز التصميم مرة واحدة، وتُطبّق تكلفة الخامة والتشطيب على كل قطعة. يمكنك تعديل كل بند.'):serviceQuote?studioText('You can edit these quantities and sample rates before saving.','يمكنك تعديل الكميات والأسعار التجريبية قبل حفظ العرض.'):tideCopy[lang].rateHelp}</small></div>`:''}<div id="quote-items"></div><button type="button" class="secondary align-start" id="add-item">${a.add}</button><small>${a.priceHelp}</small><div class="quote-settings"><label>${a.quoteLanguage}<select name="language"><option value="en">${a.en}</option><option value="ar" ${e.language==='ar'?'selected':''}>${a.ar}</option></select></label><label>${a.valid}<input name="validUntil" type="date"><small id="fresh-validity" hidden>${a.freshValidity}</small></label><label>${a.delivery}<input name="delivery" type="number" min="0" max="10000000" step="0.01" value="0"></label></div><label>${a.terms}<textarea name="terms" maxlength="5000"></textarea></label><div class="quote-totals"><div><span>${a.subtotal}</span><strong id="quote-subtotal">0.00 QAR</strong></div><div><span>${a.total}</span><strong id="quote-total">0.00 QAR</strong></div></div><button class="pill align-start">${a.saveDraft}</button><div id="quote-status" role="status"></div></form></section><section class="admin-history"><h2>${a.quotes}</h2><p class="admin-muted">${a.manual}</p><div id="quote-history">${quotes.length?quotes.map(q=>historyHtml(q)).join(''):`<p>${a.noQuotes}</p>`}</div></section>`;
bindEnquiryFollowUp(root,id,workflow);
if(ServiceQuotes.tracksProduction(e.service))mountPrintJobEditor(root.querySelector('#pj-detail'),id,quotes.find(q=>q.status==='accepted'&&q.delivery_status==='accepted'),e.service);
if(e.file_key||e.originals_removed_at)bindStaffArtwork(root,id);bindAdminPrintModel(root,template?.brief,id);root.querySelector('#back-admin').onclick=()=>{adminState.id=null;if(location.hash.startsWith('#/admin/enquiry/'))location.hash='#/admin';else loadAdmin()};const update=root.querySelector('#update-enquiry');
const acceptance=update.querySelector('option[value="accepted"]');
if(acceptance && e.status!=='accepted')acceptance.remove();
const declined=update.querySelector('option[value="declined"]');
if(declined)declined.textContent=studioText('Decline enquiry and withdraw open offers','رفض الاستفسار وسحب العروض المفتوحة');
update.onsubmit=async ev=>{
  ev.preventDefault();const f=new FormData(update),message=root.querySelector('#update-status'),button=update.querySelector('button');button.disabled=true;
  try {
    const r=await fetch('/api/admin',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'update',id,status:f.get('status'),notes:f.get('notes')})});
    const result=await r.json();
    if(!r.ok){message.textContent=quoteDecisionMessage(result.code);return;}
    if(result.status!==e.status){await showEnquiry(id);const updated=root.querySelector('#update-status');if(updated)updated.textContent=a.saved;}
    else message.textContent=a.saved;
  }catch{message.textContent=a.failed;}finally{button.disabled=false;}
};
const form=root.querySelector('#quote-form'),container=root.querySelector('#quote-items'),heading=root.querySelector('#quote-form-heading'),cancel=root.querySelector('#cancel-revision'),delivery=form.elements.namedItem('delivery'),quoteStatus=root.querySelector('#quote-status');let revisionOf=null;
function updateTotal(){let sub=[...container.querySelectorAll('.quote-row')].reduce((n,row)=>n+lineMinor({quantity:Number(row.querySelector('.qty').value)||0,price:Number(row.querySelector('.price').value)||0}),0),d=Math.round((Number(delivery.value)||0)*100);root.querySelector('#quote-subtotal').textContent=money(sub)+' QAR';root.querySelector('#quote-total').textContent=money(sub+d)+' QAR';container.querySelectorAll('.quote-row').forEach(row=>row.querySelector('.line-total').textContent=money(lineMinor({quantity:Number(row.querySelector('.qty').value)||0,price:Number(row.querySelector('.price').value)||0})||0)+' QAR')}
const necklaceEditor=bindQuotedNecklaces(container,chainDesigns,updateTotal);
const campaignCredit=template?.brief?.scope?.promotion;
let distance;
const metres=()=>distance?.value?Math.round(distance.valueAsNumber*1000):null;
function applyDistance(custom=''){
  if(!distance)return;
  const price=ServiceQuotes.giftDelivery(campaignCredit,metres());
  delivery.readOnly=price!==null;
  delivery.placeholder=price===null?studioText('Custom fee','رسوم مخصصة'):'';
  delivery.value=price===null?custom:price===undefined?'':money(price);
  updateTotal();
}
if(campaignCredit){
  const note=document.createElement('p');note.className='admin-reward-note';
  note.textContent=shopPair(campaignCredit.name)+' · '+studioText('Saved discount','الخصم المحفوظ')+' '+shopMoney(campaignCredit.saving/100);
  container.before(note);
  if(campaignCredit.giftSku){
    const [near,far]=campaignCredit.zones;
    note.textContent+=' · '+campaignCredit.giftSku+' · '+studioText('Delivery by distance from the studio','التوصيل حسب المسافة من الاستوديو')+
      ' · ≤ '+near.km+' km / '+shopMoney(near.fee/100)+' · ≤ '+far.km+' km / '+shopMoney(far.fee/100)+
      ' · '+studioText('Further away, enter a custom fee','للمسافات الأبعد، أدخل رسومًا مخصصة');
    const label=document.createElement('label');
    label.textContent=studioText('Delivery distance (km)','مسافة التوصيل (كم)');
    distance=document.createElement('input');
    Object.assign(distance,{type:'number',min:'0',max:'1000',step:'0.001',required:true,placeholder:'km'});
    label.append(distance);note.after(label);
    delivery.min='0.01';delivery.required=true;
    distance.oninput=()=>applyDistance();
  }else if(campaignCredit.method==='delivery'){
    delivery.defaultValue=money(campaignCredit.delivery);delivery.readOnly=true;
    note.textContent+=' · '+studioText('Delivery only','التوصيل فقط')+' '+shopMoney(campaignCredit.delivery/100);
  }
}
function addItem(item={description:'',quantity:1,price:0}){
  if(container.children.length>=(campaignCredit?51:50))return;
  const row=document.createElement('div');row.className='quote-row';
  if(item.necklaceRef)row.dataset.necklaceRef=item.necklaceRef;
  row.innerHTML=`<label>${a.description}<input class="desc" required maxlength="300" value="${esc(item.description)}"></label><label>${a.quantity}<input class="qty" type="number" min="0.01" max="100000" step="0.01" value="${esc(item.quantity)}" required></label><label>${a.unit}<input class="price" type="number" min="0" max="10000000" step="0.01" value="${esc(item.price)}" required></label><div class="quote-line"><small>${a.line}</small><strong class="line-total"></strong><button type="button" class="secondary">${a.remove}</button></div>`;
  if(item.necklaceRef){const qty=row.querySelector('.qty');qty.min='0';qty.step='1';}
  if(item.price<0&&campaignCredit){
    row.classList.add('admin-reward-row');
    row.querySelector('.price').removeAttribute('min');
    for(const input of row.querySelectorAll('input'))input.readOnly=true;
    row.querySelector('button').hidden=true;
  }
  row.querySelector('button').onclick=()=>{row.remove();necklaceEditor.removed(row.dataset.necklaceRef);updateTotal();};
  row.oninput=updateTotal;container.appendChild(row);updateTotal();
}
const quoteLanguage=form.elements.namedItem('language');
function resetQuote(){
  revisionOf=null;heading.textContent=a.newQuote;cancel.hidden=true;form.reset();
  form.querySelector('#revision-request').hidden=true;
  form.querySelector('#fresh-validity').hidden=true;form.elements.validUntil.removeAttribute('min');
  quoteLanguage.value=e.language==='ar'?'ar':'en';container.replaceChildren();
  if (template?.items.length) {
    template.items.forEach((item,i)=>addItem({description:item.labels[quoteLanguage.value],quantity:item.quantity,price:item.price,necklaceRef:chainTemplateRefs[i]}));
  } else addItem();
  necklaceEditor.restore(chainDesigns);
  quoteStatus.textContent='';applyDistance();updateTotal();
}
quoteLanguage.addEventListener('change',()=>{
  if (!template) return;
  for (const input of container.querySelectorAll('.desc')) {
    const known=template.items.find(item=>Object.values(item.labels).includes(input.value));
    if (known) input.value=known.labels[quoteLanguage.value];
  }
});
root.querySelector('#add-item').onclick=()=>addItem();cancel.onclick=resetQuote;delivery.oninput=updateTotal;resetQuote();
form.onsubmit=async ev=>{
  ev.preventDefault();
  const items=[...container.querySelectorAll('.quote-row')].map(row=>({
    description:row.querySelector('.desc').value,quantity:Number(row.querySelector('.qty').value),price:Number(row.querySelector('.price').value),
    ...(row.dataset.necklaceRef?{necklaceRef:row.dataset.necklaceRef}:{})
  })).filter(item=>!item.necklaceRef||item.quantity!==0);
  if(!items.length){quoteStatus.textContent=a.quoteError;return;}
  const payload={action:'quote',id,items,terms:form.elements.namedItem('terms').value,language:form.elements.namedItem('language').value,
    ...(distance?{deliveryDistanceM:metres()}:{}),
    validUntil:form.elements.namedItem('validUntil').value,deliveryMinor:Math.round(Number(delivery.value)*100),revisionOf,
    ...(chainDesigns.length?{necklaceQuantities:necklaceEditor.counts()}:{})};
  try{
    const r=await fetch('/api/admin',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload)});
    if(!r.ok){
      const error=await r.json().catch(()=>null);
      if(error?.code==='offer_mismatch'){quoteStatus.textContent=studioText('Keep the saved discount and check the original subtotal and delivery charge.','حافظ على الخصم المحفوظ وتحقق من المجموع الأصلي ورسوم التوصيل.');return;}
      if(error?.code==='artwork_erased'){quoteStatus.textContent=quoteDecisionMessage(error.code);return;}
      if(error?.reason==='necklace_quantities'){quoteStatus.textContent=studioText('Confirm the number of necklaces offered for each design.','حدّد عدد القلائد لكل تصميم في العرض.');return;}
      throw Error();
    }
    await showEnquiry(id);
  }catch{quoteStatus.textContent=a.quoteError;}
};
root.querySelectorAll('[data-revise]').forEach(button=>button.onclick=()=>{
  const q=quotes.find(x=>x.id===button.dataset.revise);
  if (!q) return;
  const v=amount(q),fresh=['declined','expired','withdrawn'].includes(q.status);
  revisionOf=q.id;
  const request=form.querySelector('#revision-request');
  request.hidden=!q.change_request;request.querySelector('p').textContent=q.change_request||'';
  heading.textContent=(fresh?a.freshBased:a.revision)+' '+q.id.slice(0,8);
  cancel.hidden=false;container.replaceChildren();
  v.items.forEach((item,i)=>addItem({...item,necklaceRef:q.chainBinding?.refs[i]}));
  necklaceEditor.restore(q.chainBinding?.units);
  quoteLanguage.value=q.language||'en';
  const validity=form.elements.validUntil;
  form.querySelector('#fresh-validity').hidden=!fresh;
  if (fresh) {validity.value='';validity.min=ServiceQuotes.qatarDate();}
  else {validity.removeAttribute('min');validity.value=q.valid_until||'';}
  delivery.value=money(v.delivery);form.elements.terms.value=q.terms||'';updateTotal();
  if(distance){distance.value=q.delivery_distance_m==null?'':String(q.delivery_distance_m/1000);applyDistance(money(v.delivery));}
  form.scrollIntoView({behavior:'smooth',block:'start'});
});
root.querySelectorAll('[data-print]').forEach(button=>button.onclick=()=>{let q=quotes.find(x=>x.id===button.dataset.print);if(q)printQuote(q,e,template?.brief)});root.querySelectorAll('[data-status-save]').forEach(button=>{
  const card=button.closest('.quote-history-card'),select=card.querySelector('.quote-actions select'),row=quotes.find(q=>q.id===button.dataset.statusSave);
  const offline=select.querySelector('option[value="accepted"]'),stop=select.querySelector('option[value="declined"]');
  offline.textContent=studioText('Record approval received offline','تسجيل موافقة وردت خارج المتجر');
  stop.textContent=studioText('Withdraw this offer','سحب هذا العرض');
  if(row?.delivery_status || !['draft','issued','accepted'].includes(row?.status)){button.disabled=true;select.disabled=true;}
  button.onclick=()=>changeTeamQuote(card,id,button.dataset.statusSave,select.value);
});
}catch{root.textContent=a.failed}};
function historyHtml(q){let a=A(),v=amount(q);return `<article class="quote-history-card"><div class="quote-history-head"><div><strong>${a.quotation}</strong> <span class="status-badge">${esc(a[q.status]||q.status)}</span><p class="admin-muted">${dateText(q.created_at,lang)} · ${esc(a[q.language]||q.language)} · ${a.reference}: ${esc(q.id)}</p>${q.revision_of?`<small>${q.fresh?a.freshFrom:a.original}: ${esc(q.revision_of)}</small>`:''}</div><strong>${money(v.total)} QAR</strong></div>${quotedNecklaces(q.chainBinding,lang)}<div class="table-wrap"><table class="admin-table"><thead><tr><th>${a.description}</th><th>${a.quantity}</th><th>${a.unit}</th><th>${a.line}</th></tr></thead><tbody>${v.items.map(x=>`<tr><td>${esc(x.description)}</td><td>${esc(x.quantity)}</td><td>${money(Math.round(x.price*100))}</td><td>${money(lineMinor(x))}</td></tr>`).join('')}</tbody></table></div><p class="admin-muted">${a.delivery}: ${money(v.delivery)} QAR · ${a.validUntil}: ${esc(dateText(q.valid_until,lang)||a.notSet)}</p>${q.terms?`<p class="preserve">${esc(q.terms)}</p>`:''}${q.change_request?`<div class="revision-note"><strong>${a.changeNote}</strong><p class="preserve" dir="auto">${esc(q.change_request)}</p></div>`:''}<div class="quote-actions"><button class="secondary" type="button" data-revise="${esc(q.id)}">${['declined','expired','withdrawn'].includes(q.status)?a.fresh:a.revise}</button><button class="secondary" type="button" data-print="${esc(q.id)}">${a.print}</button><label>${a.quoteStatus}<select>${['changes_requested','superseded','expired','withdrawn'].includes(q.status)?`<option value="${esc(q.status)}" selected>${esc(a[q.status])}</option>`:''}${['draft','issued','accepted','declined'].map(v=>`<option value="${v}" ${q.status===v?'selected':''}>${a[v]}</option>`).join('')}</select></label><button class="secondary" type="button" data-status-save="${esc(q.id)}">${a.saveStatus}</button><span role="status"></span></div></article>`}
