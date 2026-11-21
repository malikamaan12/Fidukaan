/* Bind the project brief to the same enquiry used by the product studios. */
const priorDetailRender=render;
let editingGiftEnquiry=null;
let portfolioEnquiry=null;
let serviceContact=null;

function bindServiceBrief(id) {
  const state=serviceBriefState[id] ||= {choices:[],notes:'',timeline:'exploring'};
  const form=document.getElementById('detail-form'), notes=document.getElementById('detail-notes'), timeline=document.getElementById('detail-timeline');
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
    if (!form.reportValidity()) return;
    state.notes=notes.value; state.timeline=timeline.value;
    const labels=worlds[id][lang==='ar'?9:8];
    draft={kind:'service',serviceCode:id,scopeCode:[...state.choices],scope:state.choices.map(i=>labels[i]).join(lang==='ar'?'، ':', '),
      goals:state.notes,timelineCode:state.timeline,timeline:detailTimeline[lang][state.timeline]};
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
  const returningFromService=serviceContact?.route===hash?serviceContact.form:null;
  const restore=portfolioEnquiry || (previous?.dataset.contactRoute===hash?previous:null) || returningFromService || (contact && previous?.dataset.giftEnquiry==='true' ? previous : fromEditor?.form);
  priorDetailRender();
  const enquiry=document.getElementById('enquiry');
  if (enquiry) {
    enquiry.dataset.contactRoute=hash;
    if (!slug && ServiceQuotes.hasService(id)) {
      serviceContact=null;
      enquiry.closest('.columns')?.querySelector('.draft-summary a')?.addEventListener('click',()=>{
        serviceContact={id,route:hash,form:enquiry};
        if (draft?.serviceCode===id && enquiry.elements.service.value===id) {
          draft.goals=enquiry.elements.details.value;
          serviceBriefState[id].notes=draft.goals;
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
      if (!returningFromService && (!fromEditor || draft?.kind!=='service') && old.details.value!==old.details.defaultValue) fields.details.value=old.details.value;
      const attachment=restore.querySelector('#attachment');
      if (attachment.files.length && (!fromEditor || fromEditor.designFile===pendingFile)) enquiry.querySelector('#attachment').replaceWith(attachment);
      portfolioEnquiry=null;
    }
    if (contact) {
      editingGiftEnquiry=null;
      enquiry.dataset.giftEnquiry='true';
      document.querySelector('#draft-summary a')?.addEventListener('click',event=>{
        if (event.button===0 && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey && draft) {
          editingGiftEnquiry={form:enquiry,kind:draft.kind,designFile:pendingFile};
        }
      });
      fields.details.addEventListener('input',()=>{
        if (selector.value==='gifts' && draft?.kind==='service' && draft.serviceCode==='gifts') {
          draft.goals=fields.details.value;serviceBriefState.gifts.notes=draft.goals;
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
  bindServiceBrief(id);
};
window.removeEventListener('hashchange',priorDetailRender);
window.addEventListener('hashchange',render);
