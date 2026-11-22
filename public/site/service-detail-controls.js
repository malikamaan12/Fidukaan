/* Bind the project brief to the same enquiry used by the product studios. */
const priorDetailRender=render;
let editingGiftEnquiry=null;
let portfolioEnquiry=null;
let serviceContact=null;

function bindProductionChoices(id,form,state) {
  if (!['uv-printing','decor'].includes(id)) return;
  const fields=ServiceQuotes.fieldsFor(id),values=state.production||{};
  const group=document.createElement('fieldset');group.className='production-editor';
  group.innerHTML=`<legend>${projectText(ServiceQuotes.definitions[id].heading)}</legend>${['item','quantity','material','finish'].map(key=>{
    const field=fields[key],value=values[key]||'';
    const input=key==='quantity'?`<input type="text" inputmode="numeric" maxlength="12" data-production-key="quantity" value="${esc(value)}">`:
      `<select data-production-key="${key}"><option value="">${studioText('Choose in the enquiry','اختَر في نموذج الاستفسار')}</option>${Object.entries(field.options).map(([code,label])=>`<option value="${code}" ${value===code?'selected':''}>${projectText(label)}</option>`).join('')}</select>`;
    return `<label>${projectText(field.label)}${input}</label>`;
  }).join('')}`;
  form.querySelector('#detail-notes').closest('label').after(group);
  const update=event=>{
    const field=event.target,key=field.dataset.productionKey;
    if (!key) return;
    state.production||={};state.production[key]=field.value;
    if (key==='quantity') {
      const invalid=field.value.trim() && ServiceQuotes.validateScope(id,{quantity:field.value}).errors.quantity;
      field.setCustomValidity(invalid?serviceScopeError(fields.quantity,'count'):'');
    }
  };
  group.addEventListener('input',update);group.addEventListener('change',update);
}

function bindWebsiteChoices(form,state) {
  const fields=ServiceQuotes.fieldsFor('websites'),values=state.websiteScope||={};
  const group=document.createElement('fieldset');
  group.className='production-editor website-editor';
  group.innerHTML=`<legend>${projectText(ServiceQuotes.definitions.websites.heading)}</legend>${Object.entries(fields).map(([key,field])=>serviceField(key,field)).join('')}`;
  form.querySelector('#detail-notes').closest('label').after(group);
  const inputs=group.querySelectorAll('input,select');
  function update(input) {
    const key=input.name;
    values[key]=input.value;
    const reason=input.value && ServiceQuotes.validateScope('websites',values,ServiceQuotes.qatarDate()).errors[key];
    const message=reason?serviceScopeError(fields[key],reason):'';
    input.setCustomValidity(message);
    input.setAttribute('aria-invalid',String(Boolean(message)));
    group.querySelector('#scope-'+key+'-error').textContent=message;
  }
  for (const input of inputs) {
    // An unfinished brief can be completed on the enquiry page.
    input.required=false;
    input.value=values[input.name]||'';
    update(input);
  }
  group.addEventListener('input',event=>update(event.target));
  group.addEventListener('change',event=>update(event.target));
  return ()=>{for (const input of inputs) update(input);};
}

function bindServiceBrief(id) {
  const state=serviceBriefState[id] ||= {choices:[],notes:'',timeline:'exploring'};
  const form=document.getElementById('detail-form'), notes=document.getElementById('detail-notes'), timeline=document.getElementById('detail-timeline');
  bindProductionChoices(id,form,state);
  const readWebsite=id==='websites'?bindWebsiteChoices(form,state):null;
  const qty=form.querySelector('#detail-quantity'), date=form.querySelector('#detail-date');
  const quantityValue=()=>qty.value.trim().replace(/[٠-٩]/g,d=>String(d.charCodeAt(0)-0x660)).replace(/[۰-۹]/g,d=>String(d.charCodeAt(0)-0x6f0));
  document.querySelectorAll('[data-choice]').forEach(button=>button.onclick=()=>{
    const index=Number(button.dataset.choice), selected=state.choices.indexOf(index);
    if (selected<0) state.choices.push(index); else state.choices.splice(selected,1);
    button.setAttribute('aria-pressed',String(state.choices.includes(index)));
  });
  notes.oninput=()=>{state.notes=notes.value;};
  timeline.onchange=()=>{
    state.timeline=timeline.value;
    if (date) date.closest('label').hidden=timeline.value!=='scheduled';
  };
  if (qty) {
    qty.oninput=()=>{
      state.quantity=qty.value;
      const v=quantityValue(), valid=!v || (/^\d+$/.test(v) && Number.isSafeInteger(Number(v)) && Number(v)>0);
      qty.setCustomValidity(valid?'':studioText('Enter a positive whole number.','أدخل عدداً صحيحاً أكبر من صفر.'));
      qty.setAttribute('aria-invalid',String(!valid));
    };
    qty.oninput();
    date.oninput=()=>{state.targetDate=date.value;};
  }
  form.onsubmit=event=>{
    event.preventDefault();
    if (readWebsite) readWebsite();
    if (!form.reportValidity()) return;
    state.notes=notes.value; state.timeline=timeline.value;
    const labels=worlds[id][lang==='ar'?9:8];
    draft={kind:'service',serviceCode:id,scopeCode:[...state.choices],scope:state.choices.map(i=>labels[i]).join(lang==='ar'?'، ':', '),
      goals:state.notes,timelineCode:state.timeline,timeline:detailTimeline[lang][state.timeline]};
    if (readWebsite) draft.quoteScope={...state.websiteScope};
    if (state.production) {
      for (const key of ['item','material','finish']) if (state.production[key]) draft[key+'Code']=state.production[key];
      if (state.production.quantity) draft.quantity=state.production.quantity;
    }
    if (qty && quantityValue()) draft.quantity=Number(quantityValue());
    if (date && state.timeline==='scheduled' && date.value) draft.targetDate=date.value;
    pendingFile=null;location.hash='#/contact/'+id;
  };
  document.querySelectorAll('[data-detail-scroll]').forEach(button=>button.onclick=()=>{
    document.getElementById(button.dataset.detailScroll)?.scrollIntoView({behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth',block:'center'});
  });
}

render=function() {
  const previous=document.getElementById('enquiry'), hash=location.hash;
  const [page,id,slug]=hash.replace(/^#\/?/,'').split('/');
  const contact=hash==='#/contact/gifts';
  if (previous?.dataset.portfolioProject) portfolioEnquiry=previous;
  if (portfolioEnquiry && (!['contact','portfolio'].includes(page) ||
      portfolioEnquiry.dataset.portfolioService!==id || portfolioEnquiry.dataset.portfolioProject!==slug)) portfolioEnquiry=null;
  if (editingGiftEnquiry && !contact && !(page==='service' && id==='gifts' && editingGiftEnquiry.kind==='service') &&
      !(page==='builder' && editingGiftEnquiry.kind==='gift') && !(page==='jewellery' && editingGiftEnquiry.kind==='jewellery')) editingGiftEnquiry=null;
  // Switching language rebuilds the form. Carry customer-entered fields and
  // explicitly selected artwork through a language switch or a design edit.
  if (serviceContact && !(page==='service' && id===serviceContact.id) && hash!==serviceContact.route) serviceContact=null;
  const fromEditor=contact && editingGiftEnquiry && editingGiftEnquiry.kind===draft?.kind ? editingGiftEnquiry : null;
  const returning=serviceContact?.route===hash?serviceContact:null;
  const returningFromService=returning?.form;
  const restore=portfolioEnquiry || (previous?.dataset.contactRoute===hash?previous:null) || returningFromService || (contact && previous?.dataset.giftEnquiry==='true' ? previous : fromEditor?.form);
  priorDetailRender();
  const enquiry=document.getElementById('enquiry');
  if (enquiry) {
    enquiry.dataset.contactRoute=hash;
    if (!slug && id!=='gifts' && ServiceQuotes.hasService(id)) {
      serviceContact=null;
      enquiry.closest('.columns')?.addEventListener('click',event=>{
        if (!event.target.closest('#draft-summary a') || event.button!==0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
        serviceContact={id,route:hash,form:enquiry,designFile:pendingFile};
        if (draft?.kind==='service' && draft.serviceCode===id && enquiry.elements.service.value===id) {
          const spec=readServiceScope(enquiry),state=serviceBriefState[id];
          draft.goals=ServiceQuotes.isProduction(id)?(spec.designNote||''):enquiry.elements.details.value;
          state.notes=draft.goals;
          if (id==='websites') {
            state.websiteScope={...spec};
            // Compare the next editor submission with the values the customer took into it.
            serviceFormStates.get(enquiry).seeds.set(id,spec);
          }
          if (state.production) for (const key of ['item','quantity','material','finish']) state.production[key]=spec[key];
        }
      });
    }
    const fields=enquiry.elements, selector=fields.service;
    if (restore) {
      const old=restore.elements;
      for (const key of ['name','email','service']) fields.namedItem(key).value=old.namedItem(key).value;
      for (const key of ['productCount','catalogueLanguages','targetLaunchDate']) {
        if (fields.namedItem(key) && old.namedItem(key)) fields.namedItem(key).value=old.namedItem(key).value;
      }
      if ((ServiceQuotes.isProduction(id)||(!returningFromService && (!fromEditor || draft?.kind!=='service'))) && old.details.value!==old.details.defaultValue) fields.details.value=old.details.value;
      const attachment=restore.querySelector('#attachment');
      if (attachment.files.length && (!fromEditor || fromEditor.designFile===pendingFile) && (!returning || returning.designFile===pendingFile)) enquiry.querySelector('#attachment').replaceWith(attachment);
      portfolioEnquiry=null;
    }
    if (contact) {
      editingGiftEnquiry=null;
      enquiry.dataset.giftEnquiry='true';
      enquiry.closest('.columns')?.addEventListener('click',event=>{
        if (event.target.closest('#draft-summary a') && event.button===0 && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey && draft) {
          editingGiftEnquiry={form:enquiry,kind:draft.kind,designFile:pendingFile};
          if (draft.kind==='service' && selector.value==='gifts') {
            const spec=readServiceScope(enquiry);
            serviceBriefState.gifts.notes=spec.designNote||'';
            serviceBriefState.gifts.quantity=spec.quantity||'';
          }
        }
      });
    }
    const updateDraftVisibility=()=>{
      const match=enquiry.dataset.portfolioProject ? enquiry.dataset.portfolioService===selector.value : designMatchesService(draft,selector.value);
      for (const id of ['draft-summary','pending-attachment']) {
        const element=document.getElementById(id);if (element) element.hidden=!match;
      }
    };
    selector.addEventListener('change',updateDraftVisibility);updateDraftVisibility();
    bindTideFields(enquiry);
    bindServiceQuoteFields(enquiry,restore);
  }
  if (page==='portfolio') {
    releaseProductStudio=bindDigitalPortfolio(document.querySelector('[data-portfolio]'),id);
    return;
  }
  if (page!=='service' || (id!=='gifts' && !Object.hasOwn(serviceDetailContent,id))) return;
  if (id==='gifts') releaseProductStudio=bindGiftsService(document.querySelector('[data-gifts-service]'));
  if(document.getElementById('detail-form')) bindServiceBrief(id);
};
window.removeEventListener('hashchange',priorDetailRender);
window.addEventListener('hashchange',render);
