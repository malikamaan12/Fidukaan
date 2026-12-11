function cataloguePrintFacts(product) {
  const t=studioText,Q=ServiceQuotes,d=product.printDetails;
  return `<dl class="uv-facts">${d.process?`<div><dt>${t('Making process','طريقة الصنع')}</dt><dd>${esc(shopPair(d.process))}</dd></div>`:''}<div><dt>${t('Standard dimensions','الأبعاد القياسية')}</dt><dd><bdi>${d.size.map(shopNumber).join(' × ')} ${t('mm','مم')}</bdi></dd></div>${['materials','finishes'].map(key=>`<div><dt>${esc(shopPair(Q.printChoiceLabels(d)[key]))}</dt><dd>${d[key].map(v=>esc(shopPair(v.label))).join(' / ')}</dd></div>`).join('')}</dl><p class="catalogue-care">${esc(shopPair(d.care))}</p><p class="catalogue-lead">${esc(shopPair(d.leadTime))}</p>`;
}
function mountCataloguePrintDesigner(host,listingSku,id,destination='bag') {
  const Q=ServiceQuotes,t=studioText,product=shopListing(listingSku),details=product.printDetails;
  const back=shopDestinationPath(destination),draftKey=['sculptural-draft',destination,product.sku,id||'new'].join('/');
  let alive=true,pending=false,line,selection,quantity=1,draftRevision,write=Promise.resolve();
  async function start(){
    const [bag,draft]=await Promise.all([getShopBag(destination),shopRecord(draftKey).catch(()=>null)]);
    if(!alive)return;
    line=id?bag.lines.find(v=>v.id===id&&shopLineSku(v)===product.sku):null;
    if(id&&!line)throw Error('stale');
    selection=Q.printSelection(details,line?.spec?.cataloguePrint)||Q.printSelection(details);
    quantity=line?.quantity||1;
    if(draft?.stamp===(line?.stamp||null)&&draft.productRevision===product.revision){
      selection=Q.printSelection(details,draft.selection)||selection;
      quantity=shopCount(draft.quantity)||quantity;
    }
    draftRevision=draft?.revision;
    host.innerHTML=`<main class="shop-shell">${studioNavigation(back,shopDestinationLabel(destination))}<div class="shop-wrap">
      ${shopBreadcrumbs([['#/shop',t('Shop','المتجر')],['#/shop/'+encodeURIComponent(product.sku),shopPair(product.name)]])}
      <section class="catalogue-customiser"><div class="catalogue-customiser-photo">${shopProductGallery(product)}<div class="catalogue-selected" data-print-selection></div></div>
      <form class="catalogue-customiser-form"><p class="catalogue-eyebrow">${t('Made for your space','صُمّمت لمساحتك')}</p><h1 tabindex="-1">${esc(shopPair(product.name))}</h1><p>${esc(shopPair(product.description))}</p>
      ${Object.entries(Q.printChoiceLabels(details)).map(([key,label])=>`<label>${esc(shopPair(label))}<select name="${key}">${details[key].map(v=>`<option value="${esc(v.id)}" ${selection[key]===v.id?'selected':''}>${esc(shopPair(v.label))}${v.extra?' + '+shopMoney(v.extra):''}</option>`).join('')}</select></label>`).join('')}
      ${details.personalisation?`<label>${t('Name or short message','اسم أو رسالة قصيرة')}<input name="text" dir="auto" maxlength="40" value="${esc(selection.text)}" placeholder="${t('English or Arabic','بالعربية أو الإنجليزية')}"><small>${t('We confirm lettering placement with your quote.','نؤكّد موضع الكتابة مع عرض السعر.')}</small></label>`:''}
      <label>${t('Quantity','الكمية')}<input name="quantity" inputmode="numeric" value="${quantity}" maxlength="5" required></label>
      <div class="catalogue-live-price"><span>${t('Sample total including setup','الإجمالي التقديري شاملاً التجهيز')}</span><strong data-print-total></strong><small data-print-breakdown></small></div>
      <button type="submit" class="shop-btn">${shopSaveLabel(destination,id)}</button><p data-print-status role="status"></p><small data-print-draft role="status"></small>
      ${cataloguePrintFacts(product)}</form></section></div></main>`;
    const form=host.querySelector('form'),status=host.querySelector('[data-print-status]');
    const galleryRelease=mountShopGallery(host.querySelector('[data-shop-gallery]'),product);
    release=typeof galleryRelease==='function'?galleryRelease:()=>{};
    host.querySelector('#language').onclick=async()=>{await write;if(alive)toggleStudioLanguage();};
    refreshShopBadge();
    function read(){
      const values=Object.fromEntries(new FormData(form));
      selection=Q.printSelection(details,values);
      quantity=shopCount(values.quantity);
    }
    function render(){
      const rate=Q.printListingRates(product,selection);
      host.querySelector('[data-print-total]').textContent=quantity?shopMoney(shopLineTotalMinor(rate,quantity)/100):'—';
      host.querySelector('[data-print-breakdown]').textContent=shopMoney(rate.unit)+' '+t('per piece','للقطعة')+' + '+shopMoney(rate.setup)+' '+t('setup','للتجهيز');
      const rows=Q.printSelectionRows(product,selection,lang);
      host.querySelector('[data-print-selection]').innerHTML=`<h2>${t('Your choices','اختياراتك')}</h2><dl>${rows.map(([label,value])=>`<div><dt>${esc(label)}</dt><dd dir="auto">${esc(value)}</dd></div>`).join('')}</dl>`;
    }
    function saveDraft(){
      const record={selection,quantity,stamp:line?.stamp||null,productRevision:product.revision,revision:crypto.randomUUID()};
      write=write.then(()=>shopRecord(draftKey,previous=>{
        if(previous?.revision!==draftRevision)throw Error('draft_changed');
        return record;
      })).then(()=>{draftRevision=record.revision;if(alive)host.querySelector('[data-print-draft]').textContent=t('Draft saved on this device','تم حفظ المسودة على هذا الجهاز');}).catch(()=>{if(alive)host.querySelector('[data-print-draft]').textContent=t('Keep this page open to retain your choices.','أبقِ الصفحة مفتوحة للاحتفاظ باختياراتك.');});
    }
    form.oninput=()=>{read();render();saveDraft();};
    form.onsubmit=async event=>{
      event.preventDefault();if(pending)return;read();
      if(!quantity||!selection){status.textContent=shopFailure(Error('quantity'));return;}
      pending=true;form.querySelector('button[type=submit]').disabled=true;status.textContent='';
      try{
        await write;
        await ensureShopCatalogue(true);
        const current=shopListing(product.sku);
        if(!current||current.revision!==product.revision)throw Error('catalogue_changed');
        await saveShopLine(shopListingLine(current,{quantity,note:line?.note||'',spec:{cataloguePrint:selection}}),id,line?.stamp,destination,undefined,{key:draftKey,revision:draftRevision});
        if(alive){if(destination==='box')boxReviewOnReturn=true;location.hash=back;}
      }catch(error){if(alive)status.textContent=shopFailure(error);}
      finally{pending=false;if(alive)form.querySelector('button[type=submit]').disabled=false;}
    };
    render();host.querySelector('h1').focus({preventScroll:true});
  }
  let release=()=>{};
  start().catch(error=>{if(alive)host.innerHTML=`<main class="shop-shell"><div class="shop-wrap"><p role="alert">${esc(shopFailure(error))}</p><a href="${back}">${shopDestinationLabel(destination)}</a></div></main>`;});
  return ()=>{alive=false;release();};
}
