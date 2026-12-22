/* Bind the project brief to the same enquiry used by the product studios. */
const priorDetailRender=render;
let editingGiftEnquiry=null;
let serviceContact=null;

function bindProductionChoices(id,form,state) {
  if (!['uv-printing','decor'].includes(id)) return;
  const fields=ServiceQuotes.fieldsFor(id),values=state.production||{};
  const group=document.createElement('fieldset');group.className='production-editor';
  group.innerHTML=`<legend>${studioPair(ServiceQuotes.definitions[id].heading)}</legend>${['item','quantity','material','finish'].map(key=>{
    const field=fields[key],value=values[key]||'';
    const input=key==='quantity'?`<input type="text" inputmode="numeric" maxlength="12" data-production-key="quantity" value="${esc(value)}">`:
      `<select data-production-key="${key}"><option value="">${studioText('Choose in the enquiry','اختَر في نموذج الاستفسار')}</option>${Object.entries(field.options).map(([code,label])=>`<option value="${code}" ${value===code?'selected':''}>${studioPair(label)}</option>`).join('')}</select>`;
    return `<label>${studioPair(field.label)}${input}</label>`;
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

function bindServiceBrief(id) {
  const state=serviceBriefState[id] ||= {choices:[],notes:'',timeline:'exploring'};
  const form=document.getElementById('detail-form'), notes=document.getElementById('detail-notes'), timeline=document.getElementById('detail-timeline');
  bindProductionChoices(id,form,state);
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

let catalogueRender=0;
window.addEventListener('dukaan-catalogue-changed',()=>{
  invalidateShopCatalogue();
  try{localStorage.setItem('dukaan-catalogue-update',crypto.randomUUID());}catch{}
});
window.addEventListener('storage',event=>{
  if(event.key==='dukaan-catalogue-update')invalidateShopCatalogue();
});
function waitForCatalogue(ticket, keepPreview=false){
  releaseProductStudio();releaseProductStudio=()=>{};
  document.documentElement.lang=lang;document.documentElement.dir=lang==='ar'?'rtl':'ltr';
  if(!keepPreview){
    app.innerHTML=`<div class="catalogue-wait">${studioNavigation('#/shop/bag',studioText('Quote bag','سلّة عرض السعر'))}<main role="status"><p>${studioText('Loading products…','جارٍ تحميل المنتجات…')}</p></main></div>`;
    document.getElementById('language').onclick=toggleStudioLanguage;
  }
  ensureShopCatalogue().then(()=>{
    if(ticket===catalogueRender)render();
  }).catch(()=>{
    if(ticket!==catalogueRender)return;
    if(keepPreview)return; // Product and language links still work without the live catalogue.
    const main=app.querySelector('main');
    main.innerHTML='<p>'+studioText('The catalogue could not be loaded.','تعذّر تحميل الكتالوج.')+'</p><button class="secondary" type="button">'+studioText('Try again','حاول مجدداً')+'</button>';
    main.querySelector('button').onclick=render;
  });
}
function closedDestination(hash) {
  const [page,id,slug,sku]=hash.replace(/^#\/?/,'').split('/');
  const t=studioText, groups=ServiceQuotes.shopGroups;
  const collection=key=>({group:key,name:shopPair(groups[key])});
  if(page==='shop'){
    if(id==='collection'&&Object.hasOwn(groups,slug)&&!collectionOpen(slug))return collection(slug);
    if(id==='build-a-box'&&!collectionOpen('gifts'))return {group:'gifts',name:t('Build a gift box','كوّن صندوق هدايا')};
    const product=shopListing(id==='build-a-box'&&slug==='design'?sku:id);
    if(product?.comingSoon)return {product,name:shopPair(product.name)};
  }
  if(page==='builder'&&!collectionOpen('gifts'))return collection('gifts');
  if(page==='jewellery'&&(!collectionOpen('jewellery')||shopListing('name-necklace')?.comingSoon))return collection('jewellery');
  if(page==='service'||page==='contact'){
    const service=services.find(s=>s.id===id);
    if(page==='contact'&&id==='gifts'&&draft?.kind==='jewellery')return closedDestination('#/jewellery');
    if(page==='service'&&id==='uv-printing'&&slug==='studio'&&shopListing(sku)?.comingSoon)return closedDestination('#/shop/'+sku);
    if(service&&!serviceOpen(id))return {name:title(service),service:id};
    if(!id&&page==='contact'&&!services.some(s=>serviceOpen(s.id)))return {name:t('Custom orders','طلبات خاصة')};
  }
  return null;
}

function renderComingSoon({name,product,group,service}) {
  releaseProductStudio();releaseProductStudio=()=>{};
  document.documentElement.lang=lang;document.documentElement.dir=lang==='ar'?'rtl':'ltr';
  const tr=studioText;
  const piece=product||(group&&shopListings().find(p=>ServiceQuotes.catalogueCollections(p).includes(group)));
  const photo=service&&homeStudioPhotos()[service];
  const image=piece?`<img ${shopPhotoAttrs(piece,shopListingImage(piece),'(max-width:700px) 92vw, 530px')} alt="${esc(shopPair(piece.name))}" width="620" height="454">`:
    photo?homeProductPhoto(photo.image,photo.alt,'(max-width:700px) 92vw, 530px'):'';
  const destination=collectionOpen('print')?'#/shop/collection/print':'#/shop';
  const link=collectionOpen('print')?tr('Browse 3D prints','تصفّح المطبوعات ثلاثية الأبعاد'):tr('Browse the shop','تصفّح المتجر');
  document.title=name+' · '+comingSoonLabel()+' | '+tr('Dukaan','دكان');
  app.innerHTML=`<main class="shop-shell storefront-pages">${studioNavigation('#/shop/bag',tr('Quote bag','سلّة عرض السعر'))}
    <div class="shop-wrap"><section class="availability-preview">
      ${image?`<figure>${image}</figure>`:''}
      <div>${availabilityBadge()}<h1>${esc(name)}</h1>
        <p>${tr('We’re getting this ready. Orders will open here soon.','نعمل على التجهيز. سنفتح باب الطلبات هنا قريبًا.')}</p>
        <a class="shop-btn" href="${destination}">${link}</a>
        <a class="shop-inline" href="#/help">${tr('Contact the studio','تواصل مع الاستوديو')}</a>
      </div></section></div></main>`;
  document.getElementById('language').onclick=toggleStudioLanguage;
  DukaanStorefront.mount('shop',group);
  window.scrollTo({top:0,behavior:'instant'});
}

let releaseAvailability=()=>{};
render=function() {
  releaseAvailability();releaseAvailability=()=>{};
  const ticket=++catalogueRender;
  const previous=document.getElementById('enquiry');
  const [requested,idRequested]=studioRoute().replace(/^#\/?/,'').split('/');
  if(requested==='portfolio'||(['service','contact'].includes(requested)&&idRequested&&!ServiceQuotes.isProduction(idRequested))){
    history.replaceState(history.state,'',idRequested==='storefront'?'#/shop/bag':'#/shop');
  }
  const hash=studioRoute(),[page,id,slug]=hash.replace(/^#\/?/,'').split('/');
  if((page==='admin'||page==='partners')&&!studioAccess.ready){
    releaseProductStudio();releaseProductStudio=()=>{};
    document.documentElement.lang=lang;document.documentElement.dir=lang==='ar'?'rtl':'ltr';
    app.innerHTML=studioNavigation()+'<main class="studio-help" role="status">'+L().loading+'</main>';
    document.getElementById('language').onclick=toggleStudioLanguage;
    studioAccess.loadWorkspace().then(()=>{if(ticket===catalogueRender)render();}).catch(()=>{
      if(ticket!==catalogueRender)return;
      const main=app.querySelector('main');main.textContent=studioText('The workspace could not load. ','تعذّر تحميل مساحة العمل. ');
      const retry=document.createElement('button');retry.textContent=studioText('Try again','أعد المحاولة');retry.onclick=render;main.append(retry);
    });return;
  }
  if(page==='privacy'||page==='help'){
    if(page==='help'&&id&&!shopCatalogueReady()){waitForCatalogue(ticket);return;}
    const item=page==='help'&&id?shopListing(ServiceQuotes.productSku(id)):null;
    if(item?.comingSoon){renderComingSoon({product:item,name:shopPair(item.name)});return;}
    const quoteItem=item?.printDetails?.quoteOnly?item:null;
    releaseProductStudio();releaseProductStudio=()=>{};
    document.documentElement.lang=lang;document.documentElement.dir=lang==='ar'?'rtl':'ltr';
    app.innerHTML=studioAccess.page(page,quoteItem);
    if(location.hash.startsWith('#/')||!document.querySelector('meta[name=dukaan-route]')){
      document.title=app.querySelector('h1').textContent+' | '+studioText('Dukaan Qatar','دكان قطر');
    }
    document.getElementById('language').onclick=toggleStudioLanguage;studioAccess.bindQuestion(quoteItem);
    DukaanStorefront.mount(page,id,slug);
    if(page==='help')bindStudioSocialSection();
    window.scrollTo({top:0,behavior:'instant'});return;
  }
  if(!['admin','partners'].includes(page)){
    const onHome=['','services','approach'].includes(page);
    if(!shopCatalogueReady()){waitForCatalogue(ticket,(onHome&&!!app.querySelector('[data-print-preview]'))||!!app.querySelector('[data-product-preview]'));return;}
    const revision=shopAvailability.revision, closed=closedDestination(hash);
    // An unrelated setting change must not wipe a designer with work in progress.
    const editing=page==='builder'||page==='jewellery'||page==='service'||(page==='shop'&&slug==='customise');
    releaseAvailability=watchShopBrowseCatalogue(()=>{
      if(ticket!==catalogueRender)return;
      if(onHome || (!editing&&shopAvailability.revision!==revision) || !!closed!==!!closedDestination(hash)){
        if(app.firstElementChild?.matches('.studio-home'))app.firstElementChild.remove();
        render();
      }
    });
    if(closed){renderComingSoon(closed);return;}
  }
  const contact=hash==='#/contact/gifts';
  if (editingGiftEnquiry && !contact && !(page==='service' && id==='gifts' && editingGiftEnquiry.kind==='service') &&
      !(page==='builder' && editingGiftEnquiry.kind==='gift') && !(page==='jewellery' && editingGiftEnquiry.kind==='jewellery')) editingGiftEnquiry=null;
  // Switching language rebuilds the form. Carry customer-entered fields and
  // explicitly selected artwork through a language switch or a design edit.
  if (serviceContact && !(page==='service' && id===serviceContact.id) && hash!==serviceContact.route) serviceContact=null;
  const fromEditor=contact && editingGiftEnquiry && editingGiftEnquiry.kind===draft?.kind ? editingGiftEnquiry : null;
  const returning=serviceContact?.route===hash?serviceContact:null;
  const returningFromService=returning?.form;
  const restore=(previous?.dataset.contactRoute===hash?previous:null) || returningFromService || (contact && previous?.dataset.giftEnquiry==='true' ? previous : fromEditor?.form);
  if(location.hash.startsWith('#/')||!document.querySelector('meta[name=dukaan-route]')){
    const brand=studioText('Dukaan Qatar','دكان قطر');
    const name=services.find(s=>s.id===id);
    const titles={shop:page==='shop'?shopPageTitle(id,slug):'',builder:studioText('Design a gift','صمّم هديتك'),jewellery:studioText('Name necklace studio','استوديو قلادات الأسماء'),partners:studioText('Partner account','حساب الشريك'),contact:t().navContact,admin:L().admin};
    const inventoryTitle=slug==='report'?studioText('Chain stock report','تقرير مخزون السلاسل'):studioText('Chain inventory','مخزون السلاسل');
    document.title=(page==='admin'&&id==='partners'?studioText('Partner accounts','حسابات الشركاء'):page==='admin'&&id==='catalogue'?studioText('Product catalogue','كتالوج المنتجات'):page==='admin'&&id==='inventory'?inventoryTitle:page==='service'&&name?title(name):titles[page]||ServiceQuotes.printHomeTitle(lang))+' | '+brand;
    if(page==='service' && (id==='3d-printing' && slug==='model' || id==='uv-printing' && slug==='studio')){
      document.title=(id==='3d-printing'?studioText('3D print builder','مصمّم الطباعة ثلاثية الأبعاد'):studioText('UV print studio','استوديو طباعة UV'))+' | '+brand;
    }
    const metadata=document.querySelector('meta[name=description]');
    if(metadata)metadata.content=page==='shop'?studioText('Shop 3D-printed gifts, lamps, vases and desk accessories in Qatar. Compare sizes, finishes and prices in QAR.','تسوّق الهدايا والمصابيح والمزهريات ومستلزمات المكتب المطبوعة ثلاثية الأبعاد في قطر. قارن المقاسات والتشطيبات والأسعار بالريال القطري.'):ServiceQuotes.printHomeDescription(lang);
    if(metadata&&page==='shop'&&shopListing(id))metadata.content=ServiceQuotes.shopCardDescription(shopListing(id),lang);
  }
  priorDetailRender();
  DukaanStorefront.mount(page,id,slug);
  DukaanOffers.mount(page);
  if(page==='contact')bindStudioSocialSection();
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
          if (state.production) for (const key of ['item','quantity','material','finish']) state.production[key]=spec[key];
        }
      });
    }
    const fields=enquiry.elements, selector=fields.service;
    if (restore) {
      const old=restore.elements;
      for (const key of ['name','email','service']) fields.namedItem(key).value=old.namedItem(key).value;
      if ((ServiceQuotes.isProduction(id)||(!returningFromService && (!fromEditor || draft?.kind!=='service'))) && old.details.value!==old.details.defaultValue) fields.details.value=old.details.value;
      const attachment=restore.querySelector('#attachment');
      if (attachment.files.length && (!fromEditor || fromEditor.designFile===pendingFile) && (!returning || returning.designFile===pendingFile)) enquiry.querySelector('#attachment').replaceWith(attachment);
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
      const match=designMatchesService(draft,selector.value);
      for (const id of ['draft-summary','pending-attachment']) {
        const element=document.getElementById(id);if (element) element.hidden=!match;
      }
    };
    selector.addEventListener('change',updateDraftVisibility);updateDraftVisibility();
    bindServiceQuoteFields(enquiry,restore);
  }
  if (page!=='service' || (id!=='gifts' && !Object.hasOwn(serviceDetailContent,id))) return;
  if (id==='gifts') releaseProductStudio=bindGiftsService(document.querySelector('[data-gifts-service]'));
  if(document.getElementById('detail-form')) bindServiceBrief(id);
};
window.removeEventListener('hashchange',priorDetailRender);
window.addEventListener('hashchange',render);
