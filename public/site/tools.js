/* Interactive customer tools and owner dashboard. */
let draft=null, pendingFile=null, releaseProductStudio=()=>{}, giftState=giftDefault();
const labels={en:{admin:'Team workspace',name:'Name',email:'Email',details:'Details',status:'Status',notes:'Internal notes',save:'Save changes',quote:'Build a quote',add:'Add line',description:'Description',quantity:'Quantity',price:'Unit price (QAR)',terms:'Terms and notes',saveQuote:'Save quote draft',total:'Total',enquiries:'Enquiries',loading:'Loading…',empty:'No enquiries yet.',unauth:'The team workspace is available to the site owner only.',sent:'Your enquiry was received. Reference:',error:'We could not submit your enquiry. Please try again.',file:'Add a file (optional, up to 10 MB)',choose:'Choose a 3D model',model:'Preview your 3D model',modelhelp:'Upload an STL, OBJ or GLB file to rotate and inspect it. Preview is illustrative; we will review printability.',material:'Material / finish',placeholder:'Describe size, quantity and your deadline',download:'Download attachment',design:'Personalization details',drafts:'Saved quote drafts',print:'Print quote',art:'Upload artwork (optional)',method:'Production method',uv:'UV printing',engrave:'Engraving',note:'This is a visual approximation; our team will confirm the final design.',go:'Continue to enquiry',unavailable:'The 3D viewer could not load. Check your connection and try again.',noFile:'Select an STL, OBJ or GLB file up to 10 MB.',remove:'Remove',customer:'Customer',created:'Date',service:'Service'},ar:{admin:'مساحة الفريق',name:'الاسم',email:'البريد الإلكتروني',details:'التفاصيل',status:'الحالة',notes:'ملاحظات داخلية',save:'حفظ التغييرات',quote:'إنشاء عرض سعر',add:'إضافة بند',description:'الوصف',quantity:'الكمية',price:'سعر الوحدة (ر.ق)',terms:'الشروط والملاحظات',saveQuote:'حفظ مسودة عرض السعر',total:'الإجمالي',enquiries:'الاستفسارات',loading:'جارٍ التحميل…',empty:'لا توجد استفسارات بعد.',unauth:'مساحة الفريق متاحة لمالك الموقع فقط.',sent:'تم استلام استفسارك. الرقم المرجعي:',error:'تعذر إرسال الاستفسار. يرجى المحاولة مجدداً.',file:'إرفاق ملف (اختياري، حتى 10 ميجابايت)',choose:'اختر نموذجاً ثلاثي الأبعاد',model:'عاين نموذجك ثلاثي الأبعاد',modelhelp:'ارفع ملف STL أو OBJ أو GLB لتدويره وفحصه. المعاينة توضيحية وسنراجع إمكانية الطباعة.',material:'المادة / التشطيب',placeholder:'اذكر الحجم والكمية والموعد المطلوب',download:'تنزيل المرفق',design:'تفاصيل التخصيص',drafts:'مسودات عروض الأسعار',print:'طباعة عرض السعر',art:'إرفاق تصميم (اختياري)',method:'طريقة الإنتاج',uv:'طباعة UV',engrave:'نقش',note:'هذه معاينة تقريبية، وسيؤكد الفريق التصميم النهائي.',go:'المتابعة إلى الاستفسار',unavailable:'تعذر تحميل العارض ثلاثي الأبعاد. تحقق من الاتصال وحاول مجدداً.',noFile:'اختر ملف STL أو OBJ أو GLB بحجم لا يتجاوز 10 ميجابايت.',remove:'حذف',customer:'العميل',created:'التاريخ',service:'الخدمة'}};
const L=()=>labels[lang]; const esc=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const oldNav=nav;nav=function(){return oldNav().replace('</div></nav>',`<a class="hide-mobile" href="#/admin">${L().admin}</a></div></nav>`)};
function designMatchesService(design, service) {
  if (!design) return false;
  if (design.kind==='gift' || design.kind==='jewellery') return service==='gifts';
  if (design.kind==='uv') return service==='uv-printing';
  if (design.kind==='print') return service==='3d-printing';
  return (design.kind==='service' || design.kind==='portfolio') && design.serviceCode===service;
}
contact=function(id,slug) {
  const c=t(),l=L(),ar=lang==='ar',project=digitalProjectFor(id,slug);
  const tide=project?.slug==='tide-objects', showDraft=!project&&designMatchesService(draft,id);
  const summary=project?digitalReferenceSummary(id,project):showDraft?`<div class="draft-summary" id="draft-summary"><strong>${draft.kind==='service'?(ar?'ملخص المشروع':'Project brief'):l.design}</strong><dl>${Object.entries(draft).filter(([k,v])=>!k.endsWith('Code')&&k!=='kind'&&k!=='quoteScope'&&k!=='printPlan'&&k!=='uvPlan'&&v!==''&&v!=null).map(([k,v])=>`<div><dt>${esc(({product:ar?'المنتج':'Product',inscription:ar?'الاسم على التعليقة':'Name on the pendant',metal:ar?'لون المعدن':'Metal colour',message:ar?'الرسالة':'Message',colour:ar?'اللون':'Colour',placement:ar?'الموضع':'Placement',method:ar?'الطريقة':'Method',quantity:ar?'الكمية':'Quantity',ink:ar?'لون النص':'Text colour',textSize:ar?'حجم النص':'Text size',material:ar?'المادة':'Material',dimensions:ar?'الأبعاد المطلوبة':'Requested dimensions',finish:ar?'التشطيب':'Finish',filename:ar?'الملف':'File',scope:ar?'نطاق الاهتمام':'Areas of interest',goals:ar?'تفاصيل الفكرة':'Project details',timeline:ar?'الإطار الزمني':'Timeline',targetDate:ar?'التاريخ المستهدف':'Target date'})[k]||jewellerySizes[k]?.label?.[ar?1:0]||k)}</dt><dd dir="auto">${esc(designDisplayValue(draft,k,v))}</dd></div>`).join('')}</dl><a class="textlink" href="${draft.kind==='jewellery'?'#/jewellery':draft.kind==='gift'?'#/builder':draft.kind==='service'?'#/service/'+draft.serviceCode+(draft.serviceCode==='gifts'?'/brief':''):'#/service/3d-printing'}">${ar?'تعديل التفاصيل':'Edit details'}</a></div>`:'';
  const contactFields=`<label>${c.name}<input required name="name" maxlength="150" autocomplete="name"></label>
    <label>${c.email}<input required type="email" name="email" maxlength="254" autocomplete="email"></label>`;
  const form=`<form class="form" id="enquiry" data-draft-service="${showDraft?id:''}" ${project?`data-portfolio-project="${project.slug}" data-portfolio-service="${id}"`:''}>
    ${tide?tideBriefFields(lang):''}
    <label>${c.service}<select name="service">${services.map(s=>`<option value="${s.id}" ${id===s.id?'selected':''}>${title(s)}</option>`).join('')}</select></label>
    <div data-service-fields hidden></div>
    ${tide||ServiceQuotes.hasService(id)?`<div class="tide-contact-pair">${contactFields}</div>`:contactFields}
    <label><span data-notes-label ${tide?'data-tide-notes':''}>${tide?tideCopy[lang].notes:c.details}</span><textarea name="details" maxlength="5000" ${tide?'':'required'} placeholder="${l.placeholder}">${showDraft&&draft.kind==='service'&&!ServiceQuotes.isProduction(id)?esc(draft.goals):''}</textarea></label>
    <label>${l.file}<input type="file" id="attachment" accept=".stl,.obj,.glb,.png,.jpg,.jpeg,.webp,.pdf"></label>
    ${showDraft&&pendingFile?`<small id="pending-attachment">${ar?'الملف المرفق من التصميم':'Attached from your design'}: ${esc(pendingFile.name)}. ${ar?'اختيار ملف آخر يستبدله.':'Choosing another file replaces it.'}</small>`:''}
    <button class="pill" type="submit">${ar?'إرسال الاستفسار':'Send enquiry'}</button><div id="form-message" role="status"></div></form>`;
  if (tide) return tideEnquiryLayout(project,form);
  if (ServiceQuotes.hasService(id)) return serviceEnquiryLayout(id,project,form,showDraft&&draft.kind==='service'?summary:'');
  return `${subHeader(c.navContact,c.contact,c.ctaText,'#a85c3d')}<section class="section"><div class="wrap columns"><div><span class="eyebrow">QATAR</span><h2>${c.ctaTitle}</h2><p>${c.placeholder}</p>${summary}</div><div class="panel">${form}</div></div></section>${footer()}`;
};
builder=giftBuilderPage;
const oldService=servicePage;
servicePage=function(service){
  if(service.id==='uv-printing'){
    if(location.hash.split('/')[3]==='studio')return uvStudioPage();
    return oldService(service);
  }
  if(service.id!=='3d-printing')return oldService(service);
  if(location.hash.split('/')[3]==='model')return printStudioPage();
  const launch=`<section class="pm-launch"><div class="wrap"><h2>${pmText('Design your own 3D print','صمّم قطعتك للطباعة ثلاثية الأبعاد')}</h2><a href="#/service/3d-printing/model">${pmText('Open the print builder','افتح مصمّم الطباعة')}</a></div></section>`;
  return oldService(service).replace('<!--3d-viewer-->',launch);
};
function adminPage(){let c=t(),l=L();return `${subHeader(l.admin,l.enquiries,'',' #4d4743')}<section class="section"><div class="wrap"><div id="admin-root" class="panel">${l.loading}</div></div></section>${footer()}`}
const pendingEnquirySends = new Set();
const uvIntakeKeys=new WeakMap();

async function submitStudioEnquiry(event) {
  event.preventDefault();
  const form = event.currentTarget;
  const submit = form.querySelector('button[type=submit]');
  const service = form.dataset.portfolioService;
  const project = digitalProjectFor(service,form.dataset.portfolioProject);
  const route=form.dataset.contactRoute, selected=form.elements.service.value;
  if (submit.disabled || pendingEnquirySends.has(route) || !form.reportValidity()) return;
  submit.disabled = true;
  pendingEnquirySends.add(route);

  const data = new FormData(form);
  form.elements.service.disabled=true;
  const sourceDesign = project ? digitalReference(service,project) : enquirySource(form);
  const matches = designMatchesService(sourceDesign,selected);
  const design = matches ? {...sourceDesign} : {};
  if (ServiceQuotes.hasService(selected) && !(matches && project?.slug==='tide-objects')) {
    if (!matches) design.kind='service';
    design.serviceCode=selected;
    design.quoteScope=readServiceScope(form);
    for (const key of Object.keys(design.quoteScope)) data.delete(key);
  }
  if (matches && project?.slug==='tide-objects') {
    design.productCount = tideCountDigits(data.get('productCount'));
    design.catalogueLanguages = data.get('catalogueLanguages');
    design.targetLaunchDate = data.get('targetLaunchDate');
    for (const key of ['productCount','catalogueLanguages','targetLaunchDate']) data.delete(key);
  }
  if (matches && design.kind==='service' && !ServiceQuotes.isProduction(selected)) design.goals = String(data.get('details') || '');
  data.set('language',lang);
  if(matches&&selected==='uv-printing'&&design.quoteScope?.uvPlan){
    if(!uvIntakeKeys.has(sourceDesign))uvIntakeKeys.set(sourceDesign,crypto.randomUUID());
    data.set('requestKey',uvIntakeKeys.get(sourceDesign));
  }
  data.set('design',JSON.stringify(design));
  const file = enquiryAttachment(form,!project && matches ? sourceDesign : null);
  if (file) data.set('file',file);

  // A language switch can replace this form while the Worker saves the enquiry.
  function currentForm() {
    const active = document.getElementById('enquiry');
    return active?.dataset.contactRoute===route && active.elements.service.value===selected ? active : form;
  }
  try {
    const response = await fetch('/api/enquiries',{method:'POST',body:data});
    const result = await response.json();
    if (!response.ok) {
      const active=currentForm();
      const fields=ServiceQuotes.hasService(selected)?ServiceQuotes.fieldsFor(selected,design.quoteScope):{};
      if (Object.hasOwn(fields,result.field)) {
        const message=serviceScopeError(fields[result.field],result.reason);
        const control=active.querySelector('[data-scope-key="'+result.field+'"]')?.querySelector('input,select,textarea');
        if (control) { control.setCustomValidity(message);control.reportValidity(); }
        throw new Error(message);
      }
      const field = result.field && active.elements.namedItem(result.field);
      if (field && project?.slug==='tide-objects' && Object.hasOwn(tideCopy[lang].errors,result.field)) {
        field.setCustomValidity(tideCopy[lang].errors[result.field]);
        field.reportValidity();
        throw new Error(tideCopy[lang].errors[result.field]);
      }
      throw new Error(result.error);
    }
    const target = currentForm();
    target.querySelector('#form-message').textContent = L().sent+' '+result.id;
    target.reset();
    const columns = target.closest('.columns');
    const summary = columns?.querySelector('#draft-summary');
    if (project) {
      if (summary) summary.hidden=false;
    } else {
      summary?.remove();
      columns?.querySelector('#pending-attachment')?.remove();
      if (draft===sourceDesign && matches) {
        if (matches && design.kind==='print' && pmState.mode==='upload') {pmState.upload=null;pmState.loaded=null;pmState.key='';}
        if (matches && design.kind==='gift') setGiftLogo(null);
        draft=null;
        pendingFile=null;
      }
    }
  } catch (error) {
    currentForm().querySelector('#form-message').textContent = L().error+' '+(error.message || '');
  } finally {
    pendingEnquirySends.delete(route);
    submit.disabled=false;form.elements.service.disabled=false;
    const active=document.getElementById('enquiry');
    if(active?.dataset.contactRoute===route) {
      active.querySelector('button[type=submit]').disabled=false;
      active.elements.service.disabled=false;
    }
  }
}

const originalRender=render;render=function(){releaseProductStudio();releaseProductStudio=()=>{};let page=location.hash.replace(/^#\/?/,'').split('/')[0];if(page==='admin'){document.documentElement.lang=lang;document.documentElement.dir=lang==='ar'?'rtl':'ltr';app.innerHTML=adminPage();document.getElementById('language').onclick=()=>{lang=lang==='en'?'ar':'en';localStorage.setItem('studio-lang',lang);render()};loadAdmin();window.scrollTo(0,0);return}originalRender();const form=document.getElementById('enquiry');if(form){form.onsubmit=submitStudioEnquiry;if(pendingEnquirySends.has(location.hash)){form.querySelector('[type=submit]').disabled=true;form.elements.service.disabled=true;}}if(page==='builder')releaseProductStudio=bindGiftBuilder();else if(page==='jewellery')releaseProductStudio=bindJewelleryBuilder();const printHost=document.querySelector('[data-print-maker]');if(printHost){
  releaseProductStudio=mountPrintBuilder(printHost);
  const shape=location.hash.split('/')[4];
  if(shape&&Object.hasOwn(pmShapes(),shape)){
    if(pmState.mode!=='design')printHost.querySelector('[data-pm-source="design"]')?.click();
    printHost.querySelector('[data-shape="'+shape+'"]')?.click();
    history.replaceState(history.state,'','#/service/3d-printing/model');
  }
}
const uvHost=app.querySelector('[data-uv-studio]'),shopHost=app.querySelector('[data-shop]'),parts=location.hash.split('/');
if(uvHost)releaseProductStudio=mountUVStudio(uvHost,parts[4],parts[5]);
if(shopHost)releaseProductStudio=mountShop(shopHost,parts.slice(2));
if(uvHost||shopHost)refreshShopBadge();};
async function loadAdmin(){const root=document.getElementById('admin-root'),l=L();try{let r=await fetch('/api/admin');if(!r.ok)throw Error();let j=await r.json();if(!j.enquiries.length){root.textContent=l.empty;return}root.innerHTML=`<h2>${l.enquiries}</h2><div class="table-wrap"><table class="admin-table"><thead><tr><th>${l.customer}</th><th>${l.service}</th><th>${l.status}</th><th>${l.created}</th></tr></thead><tbody>${j.enquiries.map(x=>`<tr><td><button class="linkbutton" data-id="${esc(x.id)}">${esc(x.name)}</button><br><small>${esc(x.email)}</small></td><td>${esc(x.service)}</td><td>${esc(x.status)}</td><td>${new Date(x.created_at).toLocaleDateString(lang==='ar'?'ar-QA':'en-GB')}</td></tr>`).join('')}</tbody></table></div>`;root.querySelectorAll('[data-id]').forEach(b=>b.onclick=()=>showEnquiry(b.dataset.id));}catch{root.textContent=l.unauth}}
async function showEnquiry(id){const root=document.getElementById('admin-root'),l=L();root.textContent=l.loading;try{let r=await fetch('/api/admin?id='+encodeURIComponent(id));if(!r.ok)throw Error();let {enquiry:e,quotes}=await r.json();let design={};try{design=JSON.parse(e.design||'{}')}catch{}root.innerHTML=`<button class="linkbutton" id="back-admin">${l.enquiries}</button><h2>${esc(e.name)}</h2><p>${esc(e.email)} · ${esc(e.service)}</p><p class="preserve">${esc(e.details)}</p>${Object.keys(design).length?`<div class="demo-note"><strong>${l.design}</strong><p>${Object.entries(design).map(([k,v])=>`${esc(k)}: ${esc(v)}`).join('<br>')}</p></div>`:''}${e.file_name?`<p><a class="textlink" href="/api/admin?file=${encodeURIComponent(id)}">${l.download}: ${esc(e.file_name)}</a></p>`:''}<div class="columns"><form id="update-enquiry" class="form"><h3>${l.status}</h3><label>${l.status}<select name="status">${['new','reviewing','quoted','accepted','declined'].map(s=>`<option value="${s}" ${s===e.status?'selected':''}>${({new:lang==='ar'?'جديد':'New',reviewing:lang==='ar'?'قيد المراجعة':'Reviewing',quoted:lang==='ar'?'تم التسعير':'Quoted',accepted:lang==='ar'?'مقبول':'Accepted',declined:lang==='ar'?'مرفوض':'Declined'})[s]}</option>`).join('')}</select></label><label>${l.notes}<textarea name="notes">${esc(e.notes)}</textarea></label><button class="pill">${l.save}</button><div id="update-status" role="status"></div></form><form id="quote-form" class="form"><h3>${l.quote}</h3><div id="quote-items"></div><button type="button" class="secondary" id="add-item">${l.add}</button><p><strong>${l.total}: <span id="total">0.00</span> QAR</strong></p><label>${l.terms}<textarea name="terms"></textarea></label><button class="pill">${l.saveQuote}</button><div id="quote-status" role="status"></div></form></div><div class="section"><h3>${l.drafts}</h3>${quotes.length?quotes.map(q=>quoteHtml(q,e)).join(''):`<p>${l.empty}</p>`}</div>`;document.getElementById('back-admin').onclick=loadAdmin;let update=document.getElementById('update-enquiry');update.onsubmit=async ev=>{ev.preventDefault();let f=new FormData(update);let r=await fetch('/api/admin',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'update',id,status:f.get('status'),notes:f.get('notes')})});document.getElementById('update-status').textContent=r.ok?'✓':l.error};let items=document.getElementById('quote-items');function total(){let sum=0;items.querySelectorAll('.quote-row').forEach(row=>{sum+=(Number(row.querySelector('.qty').value)||0)*(Number(row.querySelector('.price').value)||0)});document.getElementById('total').textContent=sum.toFixed(2)}function add(){let row=document.createElement('div');row.className='quote-row';row.innerHTML=`<label>${l.description}<input class="desc" required maxlength="300"></label><label>${l.quantity}<input class="qty" type="number" min="0.01" max="100000" step="0.01" value="1" required></label><label>${l.price}<input class="price" type="number" min="0" max="10000000" step="0.01" value="0" required></label><button type="button" class="secondary">${l.remove}</button>`;row.querySelector('button').onclick=()=>{row.remove();total()};row.oninput=total;items.appendChild(row)}document.getElementById('add-item').onclick=add;add();document.getElementById('quote-form').onsubmit=async ev=>{ev.preventDefault();let list=[...items.querySelectorAll('.quote-row')].map(row=>({description:row.querySelector('.desc').value,quantity:Number(row.querySelector('.qty').value),price:Number(row.querySelector('.price').value)}));let r=await fetch('/api/admin',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'quote',id,items:list,terms:ev.target.terms.value})});if(r.ok)showEnquiry(id);else document.getElementById('quote-status').textContent=l.error};root.querySelectorAll('[data-print]').forEach(b=>b.onclick=()=>{let q=quotes.find(q=>q.id===b.dataset.print);let w=window.open('','_blank');if(w){w.document.write(`<!doctype html><html lang="${lang}" dir="${lang==='ar'?'rtl':'ltr'}"><head><title>Quote</title><style>body{font:16px Arial;padding:40px;color:#222}table{width:100%;border-collapse:collapse}td,th{border-bottom:1px solid #ccc;padding:12px;text-align:start}</style></head><body>${quoteHtml(q,e,false)}</body></html>`);w.document.close();w.print()}})}catch{root.textContent=l.error}}
function quoteHtml(q,e,button=true){let l=L(),items=[];try{items=JSON.parse(q.items)}catch{}let sum=items.reduce((a,x)=>a+x.quantity*x.price,0);return `<div class="quote-card"><h3>${l.quote} · ${esc(e.name)}</h3><p>${new Date(q.created_at).toLocaleDateString()} · ${esc(q.status)} · QAR</p><div class="table-wrap"><table class="admin-table"><thead><tr><th>${l.description}</th><th>${l.quantity}</th><th>${l.price}</th><th>${l.total}</th></tr></thead><tbody>${items.map(x=>`<tr><td>${esc(x.description)}</td><td>${x.quantity}</td><td>${Number(x.price).toFixed(2)}</td><td>${(x.quantity*x.price).toFixed(2)}</td></tr>`).join('')}</tbody></table></div><p><strong>${l.total}: ${sum.toFixed(2)} QAR</strong></p><p class="preserve">${esc(q.terms)}</p>${button?`<button class="secondary" data-print="${esc(q.id)}">${l.print}</button>`:''}</div>`}
window.removeEventListener('hashchange',originalRender);
window.addEventListener('hashchange',render);
