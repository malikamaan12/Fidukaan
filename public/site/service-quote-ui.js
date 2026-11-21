function quoteScopeMarkup(brief,locale) {
  if (!brief?.service) return tideScopeMarkup(brief,locale);
  const heading=ServiceQuotes.definitions[brief.service].heading[locale==='ar'?1:0];
  const rows=ServiceQuotes.summaryRows(brief,locale);
  return `<section class="tide-scope" aria-label="${esc(heading)}"><h3>${esc(heading)}</h3><dl>${rows.map(([label,value])=>
    `<div><dt>${esc(label)}</dt><dd dir="auto">${esc(value)}</dd></div>`).join('')}</dl></section>`;
}

function serviceCard(id,project) {
  if (project) return `<div class="service-reference-card" id="draft-summary">${digitalCover(id,project,true)}
    <div class="service-reference-caption"><span>${studioText('Portfolio reference','المشروع المرجعي')}</span>
    <a href="${projectPath(id,project)}">${projectText(project.name)} <span aria-hidden="true">↗</span></a></div></div>`;
  return `<a class="service-world-link" href="#/service/${id}"><img src="objects/${id}.webp" alt="" width="640" height="420">
    <span>${studioText('Explore the service','استكشف الخدمة')} <span aria-hidden="true">↗</span></span></a>`;
}

function serviceEnquiryLayout(id,project,form,editorSummary) {
  const definition=ServiceQuotes.definitions[id];
  return `<main class="tide-enquiry digital-enquiry" data-quote-world="${id}">${studioNavigation('#/portfolio',studioText('Portfolio','الأعمال'))}
    <section class="studio-shell columns tide-layout"><div class="tide-reference"><h1 data-service-title>${projectText(definition.title)}</h1>
    <p data-service-intro>${projectText(definition.intro)}</p><div data-service-art>${serviceCard(id,project)}</div>${editorSummary}</div>
    <div class="panel tide-form-panel">${form}</div></section>${footer()}</main>`;
}

const serviceFormStates=new WeakMap();
function readServiceScope(form) {
  const scope={};
  for (const group of form.querySelectorAll('[data-scope-key]')) {
    const inputs=Array.from(group.querySelectorAll('input,select'));
    scope[group.dataset.scopeKey]=inputs[0].type==='checkbox' ? inputs.filter(input=>input.checked).map(input=>input.value) : inputs[0].value;
  }
  return scope;
}

function serviceScopeError(field,reason) {
  const ar=lang==='ar';
  if (reason==='volume') return ar?'خفّض عدد الأشهر أو حجم الحملة بحيث لا تتجاوز الكمية ١٠٠٬٠٠٠ وحدة في أي بند.':'Reduce the months or campaign volume to keep each quote line within 100,000 units.';
  if (field.type==='count') return ar?`أدخل عدداً صحيحاً بين ${field.min?'١':'٠'} و١٠٠٬٠٠٠.`:`Enter a whole number from ${field.min} to 100,000.`;
  if (field.type==='date') return ar?'اختر تاريخ اليوم أو تاريخاً لاحقاً.':'Choose today or a later date.';
  if (field.type==='url') return ar?'أدخل رابط موقع صالحاً، مثل example.com.':'Enter a website address such as example.com.';
  if (field.type==='multi') return ar?'اختر خياراً واحداً على الأقل.':'Choose at least one option.';
  return ar?'اختر أحد الخيارات.':'Choose an option.';
}

function serviceField(key,field) {
  const label=projectText(field.label),id='scope-'+key;
  const optional=field.optional?studioText(' (optional)',' (اختياري)'):'';
  const described=`aria-describedby="${field.hint?id+'-hint ':''}${id}-error"`;
  const help=`${field.hint?`<small id="${id}-hint">${projectText(field.hint)}</small>`:''}<span class="tide-error" id="${id}-error" data-scope-error></span>`;
  if (field.type==='multi') {
    return `<fieldset class="scope-options" data-scope-key="${key}"><legend>${label}</legend><div class="scope-checks">
      ${Object.entries(field.options).map(([value,name])=>`<label><input type="checkbox" name="${key}" value="${value}" ${described}>${projectText(name)}</label>`).join('')}
      </div>${help}</fieldset>`;
  }
  let control;
  if (field.type==='select') control=`<select id="${id}" name="${key}" required ${described}><option value="">${studioText('Choose an option','اختر أحد الخيارات')}</option>
    ${Object.entries(field.options).map(([value,name])=>`<option value="${value}">${projectText(name)}</option>`).join('')}</select>`;
  else {
    const attrs=field.type==='date'?`type="date" min="${ServiceQuotes.qatarDate()}"`:field.type==='url'?'type="text" inputmode="url" maxlength="500" dir="ltr"':'type="text" inputmode="numeric" maxlength="12" required';
    control=`<input id="${id}" name="${key}" ${attrs} ${described}>`;
  }
  return `<div class="scope-field" data-scope-key="${key}"><label for="${id}">${label}${optional}</label>${control}${help}</div>`;
}

function bindServiceQuoteFields(form,previous) {
  const host=form.querySelector('[data-service-fields]');
  if (!host) return;
  const selector=form.elements.service,details=form.elements.details,notes=form.querySelector('[data-notes-label]');
  const state=serviceFormStates.get(previous) || {drafts:new Map(),service:null};
  if (previous && state.service) state.drafts.set(state.service,readServiceScope(previous));
  serviceFormStates.set(form,state);
  const page=form.closest('.digital-enquiry'), touched=new Set();
  let active;
  function validate(reveal) {
    if (!active) return;
    if (reveal) touched.add(reveal);
    const {errors}=ServiceQuotes.validateScope(active,readServiceScope(form),ServiceQuotes.qatarDate());
    for (const group of host.querySelectorAll('[data-scope-key]')) {
      const key=group.dataset.scopeKey,field=ServiceQuotes.definitions[active].fields[key];
      const control=group.querySelector('input,select'),message=errors[key]?serviceScopeError(field,errors[key]):'';
      control.setCustomValidity(message);
      control.setAttribute('aria-invalid',String(Boolean(message && touched.has(key))));
      group.querySelector('[data-scope-error]').textContent=touched.has(key)?message:'';
    }
  }
  function sync() {
    if (active) state.drafts.set(active,readServiceScope(form));
    active=ServiceQuotes.hasService(selector.value)?selector.value:null;
    state.service=active;touched.clear();host.hidden=!active;host.replaceChildren();
    const definition=active && ServiceQuotes.definitions[active];
    if (page) {
      const project=active===form.dataset.portfolioService?digitalProjectFor(active,form.dataset.portfolioProject):null;
      page.dataset.quoteWorld=active||'';
      page.querySelector('[data-service-title]').textContent=definition?projectText(definition.title):t().navContact;
      page.querySelector('[data-service-intro]').textContent=definition?projectText(definition.intro):t().ctaText;
      page.querySelector('[data-service-art]').innerHTML=active?serviceCard(active,project):'';
    }
    const tideActive=form.dataset.portfolioProject==='tide-objects' && selector.value==='websites';
    details.required=!active&&!tideActive;
    notes.textContent=active||tideActive?tideCopy[lang].notes:t().details;
    details.placeholder=tideActive?tideCopy[lang].notesHint:active?studioText('Anything else we should know?','هل تود إضافة تفاصيل أخرى؟'):L().placeholder;
    if (!active) return;
    host.innerHTML=`<fieldset class="tide-fields service-fields"><legend>${projectText(definition.heading)}</legend>
      ${Object.entries(definition.fields).map(([key,field])=>serviceField(key,field)).join('')}</fieldset>`;
    const values=state.drafts.get(active)||{};
    for (const input of host.querySelectorAll('input,select')) {
      const value=values[input.name];
      if (input.type==='checkbox') input.checked=Array.isArray(value)&&value.includes(input.value);
      else if (value!=null) input.value=value;
    }
    validate();
  }
  const changed=event=>{if (event.target.name) validate(event.target.name);};
  host.addEventListener('input',changed);
  host.addEventListener('change',changed);
  host.addEventListener('invalid',changed,true);
  selector.addEventListener('change',sync);
  form.addEventListener('reset',()=>{state.drafts.clear();active=null;queueMicrotask(sync);});
  sync();
}
