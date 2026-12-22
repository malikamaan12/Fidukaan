function quoteScopeMarkup(brief,locale) {
  if (!brief?.service) return tideScopeMarkup(brief,locale);
  const box=brief.service==='storefront'&&brief.scope?.giftBox;
  const boxHeading=box?.split?['Gift box packing details','تفاصيل توزيع الهدايا على الصناديق']:['Gift box details','تفاصيل صندوق الهدايا'];
  const heading=(box?boxHeading:ServiceQuotes.definitions[brief.service].heading)[locale==='ar'?1:0];
  const rows=ServiceQuotes.summaryRows(brief,locale);
  return `<section class="tide-scope" aria-label="${esc(heading)}"><h3>${esc(heading)}</h3><dl>${rows.map(([label,value])=>
    `<div><dt>${esc(label)}</dt><dd dir="auto" ${box&&['Gift card message','رسالة بطاقة الهدية'].some(s=>label.endsWith(s))?'class="gift-card-message"':''}>${esc(value)}</dd></div>`).join('')}</dl></section>`;
}

function serviceCard(id,source) {
  const group={'3d-printing':'print','uv-printing':'uv',decor:'decor',gifts:'gifts'}[id];
  const edition=collectionEditions[group], coverSku=edition?.coverSku;
  let href='#/service/'+id,photo=coverSku?ServiceQuotes.shopImage(coverSku):edition?.image||'objects/'+id+'.webp',label=studioText('Explore the service','استكشف الخدمة');
  if (id==='3d-printing') {href+='/model';label=studioText('Open the 3D print studio','افتح استوديو الطباعة ثلاثية الأبعاد');}
  if (id==='uv-printing') {href=uvPath(source?.uvPlan?.sku||'acrylic-plaque');photo='shop-media/uv-collection.webp';label=studioText('Open the UV print studio','افتح استوديو طباعة UV');}
  if (id==='gifts') {href='#/builder';label=studioText('Open the gift studio','افتح استوديو الهدايا');}
  const studio=['gift','jewellery','print','uv'].includes(source?.kind);
  if (source?.kind==='gift') {photo='products/'+source.productCode+'.png';href='#/builder/'+source.productCode;}
  if (source?.kind==='jewellery') {photo='products/name-necklace.webp';href='#/jewellery';}
  if (studio) label=studioText('Edit your design','عدّل تصميمك');
  if (source?.kind==='gift'||source?.kind==='jewellery'||source?.printPlan||source?.uvPlan) {
    const scope={...ServiceQuotes.productionSeed(id,source),designFile:source.filename};
    return `<div id="draft-summary" class="production-card">${designPreview({service:id,scope},lang)}<a class="edit-production" href="${href}">${label}</a></div>`;
  }
  const attrs=coverSku?shopPhotoAttrs({template:coverSku},photo,'(max-width: 680px) 100vw, 480px'):'src="'+esc(photo)+'"';
  return `<div class="production-card" ${studio?'id="draft-summary"':''}><a class="service-world-link" href="${href}"><img ${attrs} alt="" width="640" height="420"><span>${label}</span></a>
    ${id==='gifts'&&!studio&&!closedDestination('#/jewellery')?`<a class="production-studio-link" href="#/jewellery">${studioText('Design a name necklace','صمّم قلادة باسمك')}</a>`:''}</div>`;
}

function serviceEnquiryLayout(id,form,editorSummary) {
  const definition=ServiceQuotes.definitions[id];
  const nav=studioNavigation('#/services',studioText('Studios','الاستوديوهات'));
  return `<main class="tide-enquiry product-enquiry" data-quote-world="${id}">${nav}
    <section class="studio-shell columns tide-layout"><div class="tide-reference"><h1 data-service-title>${studioPair(definition.title)}</h1>
    <p data-service-intro>${studioPair(definition.intro)}</p><button class="enquiry-jump" type="button" data-work-jump="enquiry" aria-controls="enquiry">${studioText('Go to enquiry form','انتقل إلى نموذج الاستفسار')} <span aria-hidden="true">↓</span></button><div data-service-art>${serviceCard(id)}</div>${editorSummary}</div>
    <div class="panel tide-form-panel">${form}</div></section>${studioSocialSection()}${footer()}</main>`;
}

const serviceFormStates=new WeakMap();
function enquirySource(form) {
  const id=form.elements.service.value;
  return form.dataset.draftService===id && designMatchesService(draft,id)?draft:null;
}

function enquiryAttachment(form,source){
  const input=form.querySelector('#attachment');
  if(source?.uvPlan||source?.kind==='print'&&source.printPlan)return pendingFile;
  return input?.files[0] || (source?pendingFile:null);
}
function readServiceScope(form) {
  const scope={...form.studioSpecification};
  for (const group of form.querySelectorAll('[data-scope-key]')) {
    const inputs=Array.from(group.querySelectorAll('input,select,textarea'));
    scope[group.dataset.scopeKey]=inputs[0].type==='checkbox' ? inputs.filter(input=>input.checked).map(input=>input.value) : inputs[0].value;
  }
  if (ServiceQuotes.isProduction(form.elements.service.value)) {
    const file=enquiryAttachment(form,enquirySource(form));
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
  const label=studioPair(field.label),id='scope-'+key;
  const optional=field.optional&&!(key==='designNote'&&field.hint)?studioText(' (optional)',' (اختياري)'):'';
  const described=`aria-describedby="${field.hint?id+'-hint ':''}${id}-error"`;
  const help=`${field.hint?`<small id="${id}-hint">${studioPair(field.hint)}</small>`:''}<span class="tide-error" id="${id}-error" data-scope-error></span>`;
  if (field.type==='multi') {
    return `<fieldset class="scope-options" data-scope-key="${key}"><legend>${label}</legend><div class="scope-checks">
      ${Object.entries(field.options).map(([value,name])=>`<label><input type="checkbox" name="${key}" value="${value}" ${described}>${esc(studioPair(name))}</label>`).join('')}
      </div>${help}</fieldset>`;
  }
  let control;
  if (field.type==='select') control=`<select id="${id}" name="${key}" ${field.optional?'':'required'} ${described}><option value="">${studioText('Choose an option','اختر أحد الخيارات')}</option>
    ${Object.entries(field.options).filter(([value])=>value==='name-necklace'?!closedDestination('#/jewellery'):
      key!=='item'||!Object.hasOwn(field.options,'name-necklace')||collectionOpen('gifts')).map(([value,name])=>`<option value="${value}">${esc(studioPair(name))}</option>`).join('')}</select>`;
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
  const page=form.closest('.product-enquiry'),touched=new Set();
  let active,schema={},signature='',releasePreview=()=>{};
  const estimate=document.createElement('section');estimate.className='necklace-enquiry-estimate';estimate.hidden=true;estimate.setAttribute('aria-live','polite');host.after(estimate);
  const isNecklace=()=>active==='gifts' && readServiceScope(form).item==='name-necklace';
  const necklaceProduct=()=>active==='gifts'?shopListing('name-necklace'):null;
  function scopeStock(spec){
    if(active!=='gifts'||spec.item!=='name-necklace')return null;
    const available=ServiceQuotes.chainStockFor(spec,necklaceProduct()?.necklaceOptions);
    return available==null?null:{available,requested:necklaceQuantity(spec.quantity)||0,designs:1};
  }
  function enquiryStockError(stock){
    if(!stock)return '';
    if(stock.available===0)return shopChainStockCount(0)+studioText('. Choose another chain length or finish.','. اختر طولاً أو تشطيباً آخر للسلسلة.');
    return shopChainStockExceeded(stock)?shopChainStockMessage(stock):'';
  }
  function setStockIssue(message){
    const previousIssue=form.necklaceStockIssue,feedback=form.querySelector('#form-message');
    if(previousIssue&&previousIssue!==message&&feedback&&(feedback.textContent===previousIssue||feedback.textContent===L().error+' '+previousIssue))feedback.textContent='';
    form.necklaceStockIssue=message;
    const button=form.querySelector('button[type=submit]');
    if(button)button.disabled=!!message||pendingEnquirySends.has(form.dataset.contactRoute);
  }
  const replacements=new Set();
  const prices=watchNecklaceCatalogue(()=>{
    const product=necklaceProduct(),scope=readServiceScope(form);
    if(form.studioSpecification){
      if(product?.revision!==form.necklaceRevision)studioSummary();
    } else {
      if(product)for(const [key,choices] of Object.entries(ServiceQuotes.necklaceChoicesFor(product.necklaceOptions))){
        if(scope[key] && !Object.hasOwn(choices,scope[key]))replacements.add(key);
      }
      editable(scope);validate();
    }
    displayPrice();
  },isNecklace);
  let checkingStarted=false;
  form.refreshNecklacePrice=()=>prices.refresh().catch(()=>{
    if(!form.isConnected || !isNecklace())return;
    estimate.hidden=false;estimate.textContent=studioText('Pricing could not be refreshed. ','تعذّر تحديث السعر. ');
    const retry=document.createElement('button');retry.type='button';retry.className='textlink';
    retry.textContent=studioText('Retry','أعد المحاولة');retry.onclick=form.refreshNecklacePrice;estimate.append(retry);
    delete form.necklaceRevision;
  });
  function displayPrice() {
    if(!isNecklace()){estimate.hidden=true;form.querySelector('[data-enquiry-chain-stock]')?.remove();setStockIssue('');delete form.necklaceRevision;return;}
    if(!checkingStarted){checkingStarted=true;queueMicrotask(()=>{if(form.isConnected)form.refreshNecklacePrice();});}
    const product=necklaceProduct(),spec=readServiceScope(form),quantity=necklaceQuantity(spec.quantity);
    const amount=necklaceEstimate(spec,product,quantity);
    estimate.hidden=false;
    const issue=product && necklaceSelectionIssue(spec,product.necklaceOptions);
    const missing=replacements.size?'option_removed':issue;
    if(product && !missing)form.necklaceRevision=product.revision;else delete form.necklaceRevision;
    if(missing)estimate.textContent=shopCatalogueNotice(missing);
    else if(amount) {
      const feeText=ServiceQuotes.necklaceFees(spec,product.necklaceRatesMinor,product.necklaceOptions).map(fee=>fee.labels[lang]+' '+necklaceFeePrice(fee.minor)).join(' · ');
      estimate.innerHTML=`<strong>${studioText('Estimated total','المجموع التقديري')} <bdi data-enquiry-estimate>${esc(shopMoney(amount.total))}</bdi></strong><small>${esc(necklaceEstimateDetail(amount,quantity))}</small>${feeText?`<small>${esc(feeText)}</small>`:''}`;
    } else estimate.textContent=product?studioText('Choose the material, finish, sizes and quantity to see your estimate.','اختر الخامة والتشطيب والمقاسات والكمية لعرض التقدير.')
      :shopCatalogueReady()?studioText('This necklace is currently unavailable.','هذه القلادة غير متوفرة حالياً.'):studioText('Loading necklace prices…','جارٍ تحميل أسعار القلادة…');
    const stock=scopeStock(spec),message=enquiryStockError(stock);
    setStockIssue(message);
    const quantityGroup=host.querySelector('[data-scope-key="quantity"]'),target=quantityGroup||estimate;
    let stockNote=target.querySelector('[data-enquiry-chain-stock]');
    if(!stockNote){
      stockNote=document.createElement('p');stockNote.className='chain-inventory';stockNote.id='enquiry-chain-stock';
      stockNote.setAttribute('data-enquiry-chain-stock','');stockNote.setAttribute('role','status');target.append(stockNote);
    }
    const input=quantityGroup?.querySelector('input');
    if(input&&!input.getAttribute('aria-describedby')?.split(' ').includes(stockNote.id))input.setAttribute('aria-describedby',((input.getAttribute('aria-describedby')||'')+' '+stockNote.id).trim());
    showShopChainStock(stockNote,stock,message||shopChainStockMessage(stock));
    if(message&&form.studioSpecification){
      const edit=document.createElement('a');edit.className='textlink';edit.href='#/jewellery';edit.textContent=studioText('Edit your necklace','عدّل قلادتك');
      estimate.append(edit);
    }
  }
  const previousRelease=releaseProductStudio;
  releaseProductStudio=()=>{prices.dispose();releasePreview();previousRelease();};
  function validate(reveal) {
    if (!active || form.studioSpecification) return;
    if (reveal) touched.add(reveal);
    const scope=readServiceScope(form),{errors}=ServiceQuotes.validateScope(active,scope,ServiceQuotes.qatarDate(),necklaceProduct()?.necklaceOptions);
    const stockError=enquiryStockError(scopeStock(scope));
    for (const group of host.querySelectorAll('[data-scope-key]')) {
      const key=group.dataset.scopeKey,control=group.querySelector('input,select,textarea');
      const message=replacements.has(key)?shopCatalogueNotice('option_removed'):errors[key]?serviceScopeError(schema[key],errors[key]):key==='quantity'?stockError:'';
      control.setCustomValidity(message);
      control.setAttribute('aria-invalid',String(Boolean(message && touched.has(key))));
      const stockExplained=key==='quantity'&&stockError&&message===stockError;
      group.querySelector('[data-scope-error]').textContent=touched.has(key)&&!stockExplained?message:'';
    }
  }
  function editable(values) {
    schema=ServiceQuotes.fieldsFor(active,values,necklaceProduct()?.necklaceOptions);
    if(active==='gifts' && values.item==='name-necklace' && ServiceQuotes.usesChainCombinations(necklaceProduct()?.necklaceOptions)){
      const order=['chainStyle','chainLength','metalColour','finish','pendantSize'];
      const entries=Object.entries(schema).filter(([key])=>!order.includes(key));
      const start=entries.findIndex(([key])=>key==='neckCircumference');
      entries.splice(start<0?entries.length:start,0,...order.map(key=>[key,schema[key]]));
      schema=Object.fromEntries(entries);
    }
    const layout=JSON.stringify(Object.entries(schema).map(([key,field])=>[key,field.options??null]));
    if (layout===signature) return;
    signature=layout;
    const focus=host.contains(document.activeElement)?document.activeElement:null;
    const caret=focus && (focus.type==='text'||focus.type==='textarea')?[focus.selectionStart,focus.selectionEnd]:null;
    host.innerHTML=`<fieldset class="tide-fields service-fields"><legend>${studioPair(ServiceQuotes.definitions[active].heading)}</legend>${Object.entries(schema).map(([key,field])=>serviceField(key,field)).join('')}</fieldset>`;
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
    const scope=readServiceScope(form),product=scope.item==='name-necklace'?necklaceProduct():null;
    const normalized=ServiceQuotes.validateScope(active,scope,'',product?.necklaceOptions).scope;
    host.innerHTML=quoteScopeMarkup({service:active,scope:normalized,necklaceProduct:product},lang);
    releasePreview();
    const preview=page?.querySelector('[data-design-preview]');
    if (preview) releasePreview=mountDesignPreview(preview,normalized,lang,()=>enquiryAttachment(form,enquirySource(form)),product);
  }
  function sync() {
    if (active) state.drafts.set(active,readServiceScope(form));
    releasePreview();releasePreview=()=>{};
    // Removing a focused input can dispatch its final change during the switch.
    active=null;form.studioSpecification=null;host.replaceChildren();estimate.hidden=true;setStockIssue('');delete form.necklaceRevision;
    active=ServiceQuotes.isProduction(selector.value)?selector.value:null;
    state.service=active;signature='';touched.clear();replacements.clear();host.hidden=!active;
    const definition=active && ServiceQuotes.definitions[active],source=enquirySource(form);
    const modelLocked=!!(active==='3d-printing'&&source?.printPlan||active==='uv-printing'&&source?.uvPlan),fileInput=form.querySelector('#attachment');
    fileInput.disabled=modelLocked;fileInput.closest('label').hidden=modelLocked;
    const attached=form.closest('.columns')?.querySelector('#pending-attachment');
    if(modelLocked&&attached)attached.textContent=source.uvPlan?(pendingFile?studioText('Original artwork','ملف التصميم الأصلي')+' · '+pendingFile.name:''):studioText('Source model attached','تم إرفاق النموذج الأصلي')+' · '+(pendingFile?.name||source.filename);
    if (page) {
      page.dataset.quoteWorld=active||'';
      page.querySelector('[data-service-title]').textContent=definition?studioPair(definition.title):t().navContact;
      page.querySelector('[data-service-intro]').textContent=definition?studioPair(definition.intro):t().ctaText;
      page.querySelector('[data-service-art]').innerHTML=active?serviceCard(active,source):'';
    }
    details.required=!active;
    notes.textContent=active?studioText('Additional notes (optional)','ملاحظات إضافية (اختياري)'):t().details;
    details.placeholder=active?studioText('Anything else we should know?','هل تود إضافة تفاصيل أخرى؟'):L().placeholder;
    if (!active) return;
    const seed=ServiceQuotes.isProduction(active)?ServiceQuotes.productionSeed(active,source):source?.quoteScope||{};
    if (source && (['gift','jewellery'].includes(source.kind)||source.printPlan||source.uvPlan)) {
      form.studioSpecification=seed;studioSummary();displayPrice();return;
    }
    const previousSeed=state.seeds.get(active)||{};
    const values={...seed,...state.drafts.get(active)};
    for (const [key,value] of Object.entries(seed)) if (previousSeed[key]!==value) values[key]=value;
    state.seeds.set(active,seed);
    values.designFile=readServiceScope(form).designFile;
    editable(values);validate();displayPrice();
  }
  function changed(event) {
    if (!active) return;
    if (form.studioSpecification) {studioSummary();displayPrice();return;}
    if(event.target.value)replacements.delete(event.target.name);
    if(event.target.name==='item')replacements.clear();
    editable(readServiceScope(form));validate(event.target.name);displayPrice();
  }
  host.addEventListener('input',changed);
  host.addEventListener('change',changed);
  host.addEventListener('invalid',event=>validate(event.target.name),true);
  form.addEventListener('change',event=>{if(event.target.id==='attachment') changed(event);});
  selector.addEventListener('change',sync);
  form.addEventListener('reset',()=>{state.drafts.clear();state.seeds.clear();active=null;queueMicrotask(sync);});
  sync();
}
