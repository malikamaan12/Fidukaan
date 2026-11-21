function quoteScopeMarkup(brief,locale) {
  if (!brief?.service) return tideScopeMarkup(brief,locale);
  const heading=ServiceQuotes.definitions[brief.service].heading[locale==='ar'?1:0];
  const rows=ServiceQuotes.summaryRows(brief,locale);
  return `<section class="tide-scope" aria-label="${esc(heading)}"><h3>${esc(heading)}</h3><dl>${rows.map(([label,value])=>
    `<div><dt>${esc(label)}</dt><dd dir="auto">${esc(value)}</dd></div>`).join('')}</dl></section>`;
}

function printDesignFields(state) {
  const f=ServiceQuotes.fieldsFor('3d-printing');
  const options=Object.entries(f.item.options).map(([code,names])=>`<option value="${code}" ${state.item===code?'selected':''}>${projectText(names)}</option>`).join('');
  const suggestions=key=>Object.entries(f[key].options).filter(([code])=>!['other','review'].includes(code)).map(([,label])=>`<option value="${projectText(label)}"></option>`).join('');
  return `<label>${projectText(f.item.label)}<select id="model-item">${options}</select></label>
    <label>${projectText(f.designNote.label)}<textarea id="model-description" maxlength="1200" dir="auto">${esc(state.designNote)}</textarea></label>
    <datalist id="model-material-options">${suggestions('material')}</datalist><datalist id="model-finish-options">${suggestions('finish')}</datalist>`;
}

function serviceCard(id,project,source) {
  if (ServiceQuotes.isProduction(id)) {
    let href='#/service/'+id,photo='objects/'+id+'.webp',label=studioText('Explore the service','استكشف الخدمة');
    if (id==='3d-printing') {href+='/model';label=studioText('Open the 3D print studio','افتح استوديو الطباعة ثلاثية الأبعاد');}
    if (id==='gifts') {href='#/builder';label=studioText('Open the gift studio','افتح استوديو الهدايا');}
    const studio=['gift','jewellery','print'].includes(source?.kind);
    if (source?.kind==='gift') {photo='products/'+source.productCode+'.png';href='#/builder/'+source.productCode;}
    if (source?.kind==='jewellery') {photo='products/name-necklace.webp';href='#/jewellery';}
    if (studio) label=studioText('Edit your design','عدّل تصميمك');
    if (source?.kind==='gift'||source?.kind==='jewellery') {
      const scope=ServiceQuotes.productionSeed(id,source);
      return `<div id="draft-summary" class="production-card">${designPreview({service:id,scope},lang)}<a class="edit-production" href="${href}">${label}</a></div>`;
    }
    return `<div class="production-card" ${studio?'id="draft-summary"':''}><a class="service-world-link" href="${href}"><img src="${photo}" alt="" width="640" height="420"><span>${label}</span></a>
      ${id==='gifts'&&!studio?`<a class="production-studio-link" href="#/jewellery">${studioText('Design a name necklace','صمّم قلادة باسمك')}</a>`:''}</div>`;
  }
  if (project) return `<div class="service-reference-card" id="draft-summary">${digitalCover(id,project,true)}
    <div class="service-reference-caption"><span>${studioText('Portfolio reference','المشروع المرجعي')}</span>
    <a href="${projectPath(id,project)}">${projectText(project.name)} <span aria-hidden="true">↗</span></a></div></div>`;
  return `<a class="service-world-link" href="#/service/${id}"><img src="objects/${id}.webp" alt="" width="640" height="420">
    <span>${studioText('Explore the service','استكشف الخدمة')} <span aria-hidden="true">↗</span></span></a>`;
}

function serviceEnquiryLayout(id,project,form,editorSummary) {
  const definition=ServiceQuotes.definitions[id];
  const nav=ServiceQuotes.isProduction(id)?studioNavigation('#/services',studioText('Services','الخدمات')):studioNavigation('#/portfolio',studioText('Portfolio','الأعمال'));
  return `<main class="tide-enquiry digital-enquiry" data-quote-world="${id}">${nav}
    <section class="studio-shell columns tide-layout"><div class="tide-reference"><h1 data-service-title>${projectText(definition.title)}</h1>
    <p data-service-intro>${projectText(definition.intro)}</p><div data-service-art>${serviceCard(id,project)}</div>${editorSummary}</div>
    <div class="panel tide-form-panel">${form}</div></section>${footer()}</main>`;
}

const serviceFormStates=new WeakMap();
function enquirySource(form) {
  const id=form.elements.service.value;
  return form.dataset.draftService===id && designMatchesService(draft,id)?draft:null;
}

function readServiceScope(form) {
  const scope={...form.studioSpecification};
  for (const group of form.querySelectorAll('[data-scope-key]')) {
    const inputs=Array.from(group.querySelectorAll('input,select,textarea'));
    scope[group.dataset.scopeKey]=inputs[0].type==='checkbox' ? inputs.filter(input=>input.checked).map(input=>input.value) : inputs[0].value;
  }
  if (ServiceQuotes.isProduction(form.elements.service.value)) {
    const file=form.querySelector('#attachment')?.files[0] || (enquirySource(form)?pendingFile:null);
    if (file) scope.designFile=ServiceQuotes.attachmentName(file.name);
    else delete scope.designFile;
  }
  return scope;
}

function serviceScopeError(field,reason) {
  const ar=lang==='ar';
  if (reason==='design') return ar?'صِف التصميم أو أرفق ملفه.':'Describe your design or attach its file.';
  if (field.type==='measurement') return ar?'أدخل قياساً بين ١٠ و١٠٠ سم، بمنزلتين عشريتين كحد أقصى.':'Enter a measurement from 10 to 100 cm, with up to two decimal places.';
  if (field.type==='text') return ar?`أدخل النص المطلوب بحد أقصى ${field.max} حرفاً.`:`Enter the requested text, up to ${field.max} characters.`;
  if (reason==='volume') return ar?'خفّض عدد الأشهر أو حجم الحملة بحيث لا تتجاوز الكمية ١٠٠٬٠٠٠ وحدة في أي بند.':'Reduce the months or campaign volume to keep each quote line within 100,000 units.';
  if (field.type==='count') return ar?`أدخل عدداً صحيحاً بين ${field.min?'١':'٠'} و١٠٠٬٠٠٠.`:`Enter a whole number from ${field.min} to 100,000.`;
  if (field.type==='date') return ar?'اختر تاريخ اليوم أو تاريخاً لاحقاً.':'Choose today or a later date.';
  if (field.type==='url') return ar?'أدخل رابط موقع صالحاً، مثل example.com.':'Enter a website address such as example.com.';
  if (field.type==='multi') return ar?'اختر خياراً واحداً على الأقل.':'Choose at least one option.';
  return ar?'اختر أحد الخيارات.':'Choose an option.';
}

function serviceField(key,field) {
  const label=projectText(field.label),id='scope-'+key;
  const optional=field.optional&&!(key==='designNote'&&field.hint)?studioText(' (optional)',' (اختياري)'):'';
  const described=`aria-describedby="${field.hint?id+'-hint ':''}${id}-error"`;
  const help=`${field.hint?`<small id="${id}-hint">${projectText(field.hint)}</small>`:''}<span class="tide-error" id="${id}-error" data-scope-error></span>`;
  if (field.type==='multi') {
    return `<fieldset class="scope-options" data-scope-key="${key}"><legend>${label}</legend><div class="scope-checks">
      ${Object.entries(field.options).map(([value,name])=>`<label><input type="checkbox" name="${key}" value="${value}" ${described}>${projectText(name)}</label>`).join('')}
      </div>${help}</fieldset>`;
  }
  let control;
  if (field.type==='select') control=`<select id="${id}" name="${key}" ${field.optional?'':'required'} ${described}><option value="">${studioText('Choose an option','اختر أحد الخيارات')}</option>
    ${Object.entries(field.options).map(([value,name])=>`<option value="${value}">${projectText(name)}</option>`).join('')}</select>`;
  else if (key==='designNote') control=`<textarea id="${id}" name="${key}" maxlength="${field.max}" dir="auto" ${described}></textarea>`;
  else if (field.type==='text'||field.type==='measurement') control=`<input type="text" id="${id}" name="${key}" ${field.type==='measurement'?'inputmode="decimal"':''} maxlength="${field.max||10}" dir="auto" ${field.optional?'':'required'} ${described}>`;
  else {
    const attrs=field.type==='date'?`type="date" min="${ServiceQuotes.qatarDate()}" ${field.optional?'':'required'}`:field.type==='url'?'type="text" inputmode="url" maxlength="500" dir="ltr"':'type="text" inputmode="numeric" maxlength="12" required';
    control=`<input id="${id}" name="${key}" ${attrs} ${described}>`;
  }
  return `<div class="scope-field" data-scope-key="${key}"><label for="${id}">${label}${optional}</label>${control}${help}</div>`;
}

function bindServiceQuoteFields(form,previous) {
  const host=form.querySelector('[data-service-fields]');
  if (!host) return;
  const selector=form.elements.service,details=form.elements.details,notes=form.querySelector('[data-notes-label]');
  const state=serviceFormStates.get(previous)||{drafts:new Map(),seeds:new Map(),service:null};
  if (previous && state.service) state.drafts.set(state.service,readServiceScope(previous));
  serviceFormStates.set(form,state);
  const page=form.closest('.digital-enquiry'),touched=new Set();
  let active,schema={},signature='',releasePreview=()=>{};
  const previousRelease=releaseProductStudio;
  releaseProductStudio=()=>{releasePreview();previousRelease();};
  function validate(reveal) {
    if (!active || form.studioSpecification) return;
    if (reveal) touched.add(reveal);
    const {errors}=ServiceQuotes.validateScope(active,readServiceScope(form),ServiceQuotes.qatarDate());
    for (const group of host.querySelectorAll('[data-scope-key]')) {
      const key=group.dataset.scopeKey,control=group.querySelector('input,select,textarea');
      const message=errors[key]?serviceScopeError(schema[key],errors[key]):'';
      control.setCustomValidity(message);
      control.setAttribute('aria-invalid',String(Boolean(message && touched.has(key))));
      group.querySelector('[data-scope-error]').textContent=touched.has(key)?message:'';
    }
  }
  function editable(values) {
    schema=ServiceQuotes.fieldsFor(active,values);
    const layout=JSON.stringify(Object.entries(schema).map(([key,field])=>[key,field.options?Object.keys(field.options):null]));
    if (layout===signature) return;
    signature=layout;
    const focus=host.contains(document.activeElement)?document.activeElement:null;
    const caret=focus && (focus.type==='text'||focus.type==='textarea')?[focus.selectionStart,focus.selectionEnd]:null;
    host.innerHTML=`<fieldset class="tide-fields service-fields"><legend>${projectText(ServiceQuotes.definitions[active].heading)}</legend>${Object.entries(schema).map(([key,field])=>serviceField(key,field)).join('')}</fieldset>`;
    for (const input of host.querySelectorAll('input,select,textarea')) {
      const value=values[input.name];
      if (input.type==='checkbox') input.checked=Array.isArray(value)&&value.includes(input.value);
      else if (value!=null) input.value=value;
    }
    if (focus) {
      const replacement=host.querySelector('[name="'+focus.name+'"]');
      replacement?.focus({preventScroll:true});
      if (caret && replacement) replacement.setSelectionRange(...caret);
    }
  }
  function studioSummary() {
    const scope=readServiceScope(form),normalized=ServiceQuotes.validateScope(active,scope).scope;
    host.innerHTML=quoteScopeMarkup({service:active,scope:normalized},lang);
    releasePreview();
    const preview=page?.querySelector('[data-design-preview]');
    if (preview) releasePreview=mountDesignPreview(preview,normalized,lang,()=>form.querySelector('#attachment')?.files[0]||pendingFile);
  }
  function sync() {
    if (active) state.drafts.set(active,readServiceScope(form));
    releasePreview();releasePreview=()=>{};
    // Removing a focused input can dispatch its final change during the switch.
    active=null;form.studioSpecification=null;host.replaceChildren();
    const tideActive=form.dataset.portfolioProject==='tide-objects' && selector.value==='websites';
    active=!tideActive && ServiceQuotes.hasService(selector.value)?selector.value:null;
    state.service=active;signature='';touched.clear();host.hidden=!active;
    const definition=active && ServiceQuotes.definitions[active],source=enquirySource(form);
    if (page) {
      const project=active===form.dataset.portfolioService?digitalProjectFor(active,form.dataset.portfolioProject):null;
      page.dataset.quoteWorld=active||'';
      page.querySelector('[data-service-title]').textContent=definition?projectText(definition.title):t().navContact;
      page.querySelector('[data-service-intro]').textContent=definition?projectText(definition.intro):t().ctaText;
      page.querySelector('[data-service-art]').innerHTML=active?serviceCard(active,project,source):'';
    }
    details.required=!active&&!tideActive;
    notes.textContent=active||tideActive?tideCopy[lang].notes:t().details;
    details.placeholder=tideActive?tideCopy[lang].notesHint:active?studioText('Anything else we should know?','هل تود إضافة تفاصيل أخرى؟'):L().placeholder;
    if (!active) return;
    const seed=ServiceQuotes.isProduction(active)?ServiceQuotes.productionSeed(active,source):source?.quoteScope||{};
    if (source && ['gift','jewellery'].includes(source.kind)) {
      form.studioSpecification=seed;studioSummary();return;
    }
    const previousSeed=state.seeds.get(active)||{};
    const values={...seed,...state.drafts.get(active)};
    for (const [key,value] of Object.entries(seed)) if (previousSeed[key]!==value) values[key]=value;
    state.seeds.set(active,seed);
    values.designFile=readServiceScope(form).designFile;
    editable(values);validate();
  }
  function changed(event) {
    if (!active) return;
    if (form.studioSpecification) {studioSummary();return;}
    editable(readServiceScope(form));validate(event.target.name);
  }
  host.addEventListener('input',changed);
  host.addEventListener('change',changed);
  host.addEventListener('invalid',event=>validate(event.target.name),true);
  form.addEventListener('change',event=>{if(event.target.id==='attachment') changed(event);});
  selector.addEventListener('change',sync);
  form.addEventListener('reset',()=>{state.drafts.clear();state.seeds.clear();active=null;queueMicrotask(sync);});
  sync();
}
