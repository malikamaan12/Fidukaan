function cataloguePrintFacts(product) {
  const t=studioText,Q=ServiceQuotes,d=product.printDetails;
  return `<dl class="uv-facts">${d.process?`<div><dt>${t('Making process','طريقة الصنع')}</dt><dd>${esc(shopPair(d.process))}</dd></div>`:''}<div><dt>${d.dimensionLabel?esc(shopPair(d.dimensionLabel)):t('Standard dimensions','الأبعاد القياسية')}</dt><dd><bdi>${d.size.map(shopNumber).join(' × ')} ${t('mm','مم')}</bdi></dd></div>${['materials','finishes'].map(key=>`<div><dt>${esc(shopPair(Q.printChoiceLabels(d)[key]))}</dt><dd>${d[key].map(v=>esc(shopPair(Q.printOptionText(v)))).join(' / ')}</dd></div>`).join('')}</dl><p class="catalogue-care">${esc(shopPair(d.care))}</p><p class="catalogue-lead">${esc(shopPair(d.leadTime))}</p>`;
}
function mountCataloguePrintDesigner(host,listingSku,id,destination='bag') {
  const Q=ServiceQuotes,t=studioText,product=shopListing(listingSku),details=product.printDetails,corporate=details.collections?.includes('corporate'),office=details.collections?.includes('office'),packaging=details.collections?.includes('packaging'),signage=details.collections?.includes('signage'),awards=details.collections?.includes('awards');
  const back=shopDestinationPath(destination),draftKey=['sculptural-draft',destination,product.sku,id||'new'].join('/');
  let alive=true,pending=false,reading=false,line,selection,quantity=1,draftRevision,file=null,note='',previewUrl='',qrDraft='',qrInvalid=false,write=Promise.resolve();
  async function start(){
    const [bag,draft]=await Promise.all([getShopBag(destination),shopRecord(draftKey).catch(()=>null)]);
    if(!alive)return;
    line=id?bag.lines.find(v=>v.id===id&&shopLineSku(v)===product.sku):null;
    if(id&&!line)throw Error('stale');
    selection=Q.printSelection(details,line?.spec?.cataloguePrint)||Q.printSelection(details);
    qrDraft=selection.qrUrl||'';
    quantity=line?.quantity||1;
    file=details.artwork?line?.file||null:null;note=line?.note||'';
    if(draft?.stamp===(line?.stamp||null)&&draft.productRevision===product.revision){
      selection=Q.printSelection(details,draft.selection)||selection;
      qrDraft=details.qr&&typeof draft.qrDraft==='string'?draft.qrDraft.slice(0,512):selection.qrUrl||'';
      quantity=shopCount(draft.quantity)||quantity;
      file=details.artwork?draft.file||null:null;note=typeof draft.note==='string'?draft.note.slice(0,240):note;
    }
    draftRevision=draft?.revision;
    host.innerHTML=`<main class="shop-shell">${studioNavigation(back,shopDestinationLabel(destination))}<div class="shop-wrap">
      ${shopBreadcrumbs([['#/shop',t('Shop','المتجر')],['#/shop/'+encodeURIComponent(product.sku),shopPair(product.name)]])}
      <section class="catalogue-customiser"><div class="catalogue-customiser-photo">${shopProductGallery(product)}<div class="catalogue-selected" data-print-selection></div></div>
      <form class="catalogue-customiser-form"><p class="catalogue-eyebrow">${t('Made for you','صُنعت لك')}</p><h1 tabindex="-1">${esc(shopPair(product.name))}</h1><p>${esc(Q.shopCardDescription(product,lang))}</p>
      ${Object.entries(Q.printChoiceLabels(details)).map(([key,label])=>`<label>${esc(shopPair(label))}<select name="${key}">${details[key].map(v=>`<option value="${esc(v.id)}" ${selection[key]===v.id?'selected':''}>${esc(shopPair(Q.printOptionText(v)))}${v.extra?' + '+shopMoney(v.extra):''}</option>`).join('')}</select></label>`).join('')}
      ${details.personalisation?`<label>${awards?t('Recipient name','اسم المكرَّم'):signage?t('Company name or sign text','اسم الشركة أو نص اللافتة'):packaging?t('Company name or short message','اسم الشركة أو رسالة قصيرة'):office?t('Name, company or title','الاسم أو الشركة أو المسمّى'):corporate?t('Company name or slogan','اسم الشركة أو شعارها النصي'):t('Name or short message','اسم أو رسالة قصيرة')}<input name="text" dir="auto" maxlength="40" value="${esc(selection.text)}" placeholder="${t('English or Arabic','بالعربية أو الإنجليزية')}"><small>${t('We confirm lettering placement with your quote.','نؤكّد موضع الكتابة مع عرض السعر.')}</small></label>`:''}
      <small>${t('The product photo shows a design example. Your selected colours, artwork and details are confirmed in the proof.','تعرض صورة المنتج مثالاً للتصميم. تُؤكّد ألوانك وتصميمك وتفاصيلك المختارة في المعاينة.')}</small>
      ${details.qr?`<fieldset class="catalogue-qr"><legend>${t('Your QR code','رمز QR الخاص بك')}</legend><label>${t('Destination link (optional)','الرابط المستهدف (اختياري)')}<input name="qrUrl" type="text" inputmode="url" dir="ltr" autocomplete="off" autocapitalize="off" spellcheck="false" maxlength="512" value="${esc(qrDraft)}" placeholder="https://example.com/menu" aria-describedby="catalogue-qr-help catalogue-qr-status"></label><small id="catalogue-qr-help">${t('Add a website, menu or review link to generate a scannable preview. You can also supply existing QR artwork below.','أضف رابط موقع أو قائمة أو تقييم لإنشاء معاينة قابلة للمسح. يمكنك أيضاً رفع تصميم QR جاهز أدناه.')}</small><p id="catalogue-qr-status" role="status"></p><div data-print-qr-preview hidden><canvas aria-label="${t('QR preview for your destination link','معاينة رمز QR للرابط المستهدف')}"></canvas><bdi dir="ltr" data-print-qr-destination></bdi><small>${t('Scan the preview with your phone. Final placement, print size and scan quality are checked with the production proof.','امسح المعاينة بهاتفك. تُراجَع المواضع ومقاس الطباعة وجودة المسح مع معاينة الإنتاج.')}</small></div></fieldset>`:''}
      ${details.artwork?`<fieldset class="catalogue-artwork"><legend>${awards?t('Company logo or award artwork','شعار الشركة أو تصميم الجائزة'):signage?t('Company logo or sign artwork','شعار الشركة أو تصميم اللافتة'):packaging?t('Company logo or packaging artwork','شعار الشركة أو تصميم التغليف'):office?t('Logo, artwork or card layout','الشعار أو التصميم أو مخطّط البطاقة'):corporate?t('Company logo','شعار الشركة'):t('Your artwork or reference photo','تصميمك أو صورتك المرجعية')}</legend><label>${(awards||signage||packaging)?t('Upload your logo or artwork (optional)','ارفع شعارك أو تصميمك (اختياري)'):office?t('Upload your artwork (optional)','ارفع تصميمك (اختياري)'):corporate?t('Upload your logo (optional)','ارفع شعارك (اختياري)'):t('Upload an image (optional)','ارفع صورة (اختياري)')}<input type="file" name="artwork" accept=".png,.jpg,.jpeg,.webp"><small>${t('PNG, JPG or WebP · up to 10 MB. The studio confirms the crop, colours and placement before production.','PNG أو JPG أو WebP · حتى 10 ميجابايت. يؤكّد الاستوديو القص والألوان والموضع قبل الإنتاج.')}</small></label><div data-print-artwork></div><button type="button" class="shop-inline" data-print-remove hidden>${t('Remove image','إزالة الصورة')}</button><p role="status" data-print-artwork-status></p></fieldset>`:''}
      <label>${t('Design notes (optional)','ملاحظات التصميم (اختياري)')}<textarea name="note" dir="auto" maxlength="240" rows="3" placeholder="${awards?t('Company name, award title, achievement message, event and date','اسم الشركة وعنوان الجائزة ورسالة التكريم والمناسبة والتاريخ'):signage?t('Logo placement, room name, mounting surface or sign dimensions','موضع الشعار أو اسم الغرفة أو سطح التثبيت أو أبعاد اللافتة'):packaging?t('Brand colours, logo placement, print dimensions or thank-you message','ألوان الهوية أو موضع الشعار أو أبعاد الطباعة أو رسالة الشكر'):office?t('Job title, contact details, print colours or layout instructions','المسمّى الوظيفي أو بيانات التواصل أو ألوان الطباعة أو تعليمات التصميم'):corporate?t('Brand colours, logo position, event date or recipient names','ألوان الهوية أو موضع الشعار أو تاريخ الفعالية أو أسماء المستلمين'):details.collections?.includes('fabric')?t('Print position, garment measurements or team names','موضع الطباعة أو قياسات القطعة أو أسماء الفريق'):details.collections?.includes('jewellery')?t('Preferred fit, engraving placement or other details','المقاس المفضّل أو موضع الحفر أو تفاصيل أخرى'):details.collections?.[0]==='gifts'?t('Occasion, gift message, logo placement or recipient details','المناسبة أو رسالة الهدية أو موضع الشعار أو تفاصيل المستلم'):t('Phone model, artwork changes or other details','طراز الهاتف أو تعديلات التصميم أو تفاصيل أخرى')}">${esc(note)}</textarea></label>
      <label>${packaging?t('Quantity (individual pieces)','الكمية (قطع فردية)'):t('Quantity','الكمية')}<input name="quantity" inputmode="numeric" value="${quantity}" maxlength="5" required></label>
      <div class="catalogue-live-price"><span>${t('Sample total including setup','الإجمالي التقديري شاملاً التجهيز')}</span><strong data-print-total></strong><small data-print-breakdown></small></div>
      <button type="submit" class="shop-btn">${shopSaveLabel(destination,id)}</button><p data-print-status role="status"></p><small data-print-draft role="status"></small>
      ${cataloguePrintFacts(product)}</form></section></div></main>`;
    const form=host.querySelector('form'),status=host.querySelector('[data-print-status]');
    function showArtwork(){
      if(previewUrl)URL.revokeObjectURL(previewUrl);previewUrl='';
      if(!details.artwork)return;
      const slot=host.querySelector('[data-print-artwork]');slot.replaceChildren();
      host.querySelector('[data-print-remove]').hidden=!file;
      if(file){
        previewUrl=URL.createObjectURL(file);
        const img=document.createElement('img');img.src=previewUrl;img.alt=t('Uploaded reference','الصورة المرجعية المرفوعة');
        const caption=document.createElement('p');caption.textContent=file.name;caption.dir='auto';slot.append(img,caption);
      }
    }
    const galleryRelease=mountShopGallery(host.querySelector('[data-shop-gallery]'),product);
    const offers=document.createElement('div');offers.className='deal-estimate';
    host.querySelector('.catalogue-live-price').after(offers);
    window.addEventListener('dukaan-offers',render);
    release=()=>{window.removeEventListener('dukaan-offers',render);if(typeof galleryRelease==='function')galleryRelease();};
    host.querySelector('#language').onclick=async()=>{await write;if(alive)toggleStudioLanguage();};
    refreshShopBadge();
    function read(){
      const values=Object.fromEntries(new FormData(form));
      if(details.qr){
        qrDraft=String(values.qrUrl||'');const url=qrDraft.trim()?Q.qrUrl(qrDraft):'';
        qrInvalid=url===null;
        values.qrUrl=qrInvalid?'':url;
        form.elements.qrUrl.setCustomValidity(qrInvalid?t('Enter a valid http or https link, up to 512 characters.','أدخل رابط http أو https صالحاً حتى 512 حرفاً.'):'');
        form.elements.qrUrl.setAttribute('aria-invalid',String(qrInvalid));
      }
      selection=Q.printSelection(details,values);
      quantity=shopCount(values.quantity);
      note=String(values.note||'').slice(0,240);
    }
    function render(){
      const rate=Q.printListingRates(product,selection);
      const lines=Q.offerRows([{sku:product.template,product,quantity:quantity||0}],[rate]);
      const priced=quantity?DukaanOffers.preview(lines):null;
      const p=priced?.promotion;
      const total=host.querySelector('[data-print-total]');
      total.textContent=priced?shopMoney(priced.total/100):'—';
      total.previousElementSibling.textContent=p?.giftSku?t('Subtotal before delivery','المجموع قبل التوصيل'):t('Sample total including setup','الإجمالي التقديري شاملاً التجهيز');
      offers.innerHTML=priced?(p?`<strong>${esc(shopPair(p.name))} · ${t('Save ','وفّر ')}${shopMoney(p.saving/100)}${p.delivery?' · '+t('Delivery included','يشمل التوصيل'):''}</strong>`:DukaanOffers.hint(product))+DukaanOffers.goalMarkup(priced,lines):'';
      host.querySelector('[data-print-breakdown]').textContent=p?.giftSku?(quantity>1?t('One piece and setup free. Additional pieces at ','قطعة وتجهيزها مجانًا. سعر القطعة الإضافية ')+shopMoney(rate.unit):t('One piece and setup free. Just pay delivery.','قطعة وتجهيزها مجانًا. ادفع رسوم التوصيل فقط.')):DukaanOffers.unitPrice(priced,lines)||shopMoney(rate.unit)+' '+t('per piece','للقطعة')+' + '+shopMoney(rate.setup)+' '+t('setup','للتجهيز');
      const rows=Q.printSelectionRows(product,selection,lang);
      host.querySelector('[data-print-selection]').innerHTML=`<h2>${t('Your choices','اختياراتك')}</h2><dl>${rows.map(([label,value])=>`<div><dt>${esc(label)}</dt><dd dir="auto">${esc(value)}</dd></div>`).join('')}</dl>`;
      if(details.qr){
        host.querySelector('#catalogue-qr-status').textContent=qrInvalid?t('Enter a valid http or https link, up to 512 characters.','أدخل رابط http أو https صالحاً حتى 512 حرفاً.'):'';
        const preview=host.querySelector('[data-print-qr-preview]'),url=selection?.qrUrl;
        preview.hidden=qrInvalid||!url;preview.dataset.url=preview.hidden?'':url;
        if(!preview.hidden){
          const {rows,total}=Q.uvQrSymbol(url),pitch=Math.max(3,Math.floor(340/total)),canvas=preview.querySelector('canvas');
          canvas.width=canvas.height=total*pitch;
          const ctx=canvas.getContext('2d');ctx.fillStyle='#fff';ctx.fillRect(0,0,canvas.width,canvas.height);ctx.fillStyle='#000';
          rows.forEach((runs,y)=>runs.forEach(([left,right])=>ctx.fillRect(left*pitch,(y+4)*pitch,(right-left)*pitch,pitch)));
          preview.querySelector('[data-print-qr-destination]').textContent=url;
        }
      }
    }
    function saveDraft(){
      const record={selection,quantity,note,file,...(details.qr?{qrDraft}:{}),stamp:line?.stamp||null,productRevision:product.revision,revision:crypto.randomUUID()};
      write=write.then(()=>shopRecord(draftKey,previous=>{
        if(previous?.revision!==draftRevision)throw Error('draft_changed');
        return record;
      })).then(()=>{draftRevision=record.revision;if(alive)host.querySelector('[data-print-draft]').textContent=t('Draft saved on this device','تم حفظ المسودة على هذا الجهاز');}).catch(()=>{if(alive)host.querySelector('[data-print-draft]').textContent=t('Keep this page open to retain your choices.','أبقِ الصفحة مفتوحة للاحتفاظ باختياراتك.');});
    }
    form.oninput=event=>{if(event.target.type==='file')return;read();render();saveDraft();};
    if(details.artwork){
      const upload=form.elements.artwork,uploadStatus=host.querySelector('[data-print-artwork-status]');
      upload.onchange=async()=>{
        const next=upload.files[0];if(!next||reading)return;
        reading=true;form.querySelector('button[type=submit]').disabled=true;uploadStatus.textContent='';
        try{
          if(!Q.uvRasterName(next.name)||!next.size||next.size>10000000)throw Error('image');
          if(!Q.uvImagePixels(await next.arrayBuffer(),next.name))throw Error('image');
          const img=await createImageBitmap(next),valid=img.width<=16000&&img.height<=16000&&img.width*img.height<=40000000;img.close();
          if(!valid)throw Error('image');
          if(alive){file=next;showArtwork();saveDraft();uploadStatus.textContent=t('Reference attached. A proof is confirmed before production.','تم إرفاق المرجع. تُؤكّد المعاينة قبل الإنتاج.');}
        }catch{if(alive)uploadStatus.textContent=t('Choose a valid PNG, JPG or WebP up to 10 MB and 40 megapixels.','اختر صورة PNG أو JPG أو WebP صالحة حتى 10 ميجابايت و40 ميجابكسل.');}
        finally{reading=false;upload.value='';if(alive)form.querySelector('button[type=submit]').disabled=false;}
      };
      host.querySelector('[data-print-remove]').onclick=()=>{file=null;showArtwork();saveDraft();uploadStatus.textContent='';};
    }
    form.onsubmit=async event=>{
      event.preventDefault();if(pending||reading)return;read();
      if(qrInvalid){form.elements.qrUrl.reportValidity();form.elements.qrUrl.focus();return;}
      if(!quantity||!selection){status.textContent=shopFailure(Error('quantity'));return;}
      pending=true;form.querySelector('button[type=submit]').disabled=true;status.textContent='';
      try{
        await write;
        await ensureShopCatalogue(true);
        const current=shopListing(product.sku);
        if(!current||current.revision!==product.revision)throw Error('catalogue_changed');
        await saveShopLine(shopListingLine(current,{quantity,note,file,spec:{cataloguePrint:selection,...(file?{designFile:file.name}:{})}}),id,line?.stamp,destination,undefined,{key:draftKey,revision:draftRevision});
        if(alive){if(destination==='box')boxReviewOnReturn=true;location.hash=back;}
      }catch(error){if(alive)status.textContent=shopFailure(error);}
      finally{pending=false;if(alive)form.querySelector('button[type=submit]').disabled=false;}
    };
    read();showArtwork();render();host.querySelector('h1').focus({preventScroll:true});
  }
  let release=()=>{};
  start().catch(error=>{if(alive)host.innerHTML=`<main class="shop-shell"><div class="shop-wrap"><p role="alert">${esc(shopFailure(error))}</p><a href="${back}">${shopDestinationLabel(destination)}</a></div></main>`;});
  return ()=>{alive=false;release();if(previewUrl)URL.revokeObjectURL(previewUrl);};
}
