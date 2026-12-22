/* The gift box uses its own persistent draft and shares the catalogue design studios. */
let giftBoxWrites=Promise.resolve();
let giftBoxSending=false,giftBoxFilter='';
const giftBoxContact={name:'',email:''};
const packingViewMemory={};

function giftBoxProductName(product){
  return product.sku==='gift-box'&&!product.revision?studioText('Box with a personalised lid','علبة بغطاء مخصّص'):shopPair(product.name);
}

function giftBoxPage(){
  const t=studioText,Q=ServiceQuotes;
  const packages=Object.entries(Q.giftBoxPackaging).map(([key,pack])=>`
    <label class="box-option" data-pack-option="${key}">
      <input type="radio" name="packaging" value="${key}" ${key==='kraft'?'checked':''}>
      <img class="box-swatch-photo" src="shop-media/box-${key}.webp" alt="" width="72" height="48"><span>${shopPair(pack.name)}</span><bdi>${shopMoney(pack.price)}</bdi>
    </label>`).join('');
  const sizes=Object.entries(Q.giftBoxSizes).map(([key,size])=>`<label class="box-size" data-size-option="${key}">
      <input type="radio" name="boxSize" value="${key}" ${key==='small'?'checked':''}><span>${shopPair(size.name)}</span>
      <small>${Q.giftBoxDimensionsLabel(key,lang)}</small></label>`).join('');
  const filters=[['',t('All','الكل')],...shopGroupOrder.filter(collectionOpen).map(group=>[group,shopPair(Q.shopGroups[group])])];
  return `<main class="shop-shell box-shell" data-edition="box" data-shop data-gift-box>
    ${studioNavigation('#/shop/bag',t('Quote bag','سلّة عرض السعر'))}
    <div class="shop-wrap">
      <a class="shop-crumb" href="#/shop">${t('Back to the shop','العودة إلى المتجر')}</a>
      <div data-box-workspace aria-busy="true" inert>
        ${workspaceNavigation([['box-selection','Packaging','التغليف'],['box-catalogue','Choose items','اختيار القطع'],['box-packing','3D preview','المعاينة ثلاثية الأبعاد'],['box-review','Review box','مراجعة الصندوق']])}
        <header class="box-opening" id="box-selection">
          <div class="box-intro">
            <h1>${t('Build your','كوّن صندوق')} <em>${t('gift box.','هداياك.')}</em></h1>
            <p>${t('Choose your packaging, add personalised pieces and see how they fit before requesting one quote.','اختر التغليف وأضف هداياك المخصّصة، ثم تأكّد من ملاءمة المقاس قبل طلب عرض سعر واحد.')}</p>
            <fieldset class="box-packaging"><legend data-pack-legend>${t('Choose your packaging','اختر التغليف')}</legend><div>${packages}</div></fieldset>
            <fieldset class="box-packaging box-sizes"><legend>${t('Box size','مقاس الصندوق')} <small>${t('Inside · width × depth × height','من الداخل · العرض × العمق × الارتفاع')}</small></legend><div>${sizes}</div></fieldset>
            <div class="box-split-mode" data-box-split-mode hidden><strong data-box-set-label></strong><button type="button" class="box-jump" data-box-single>${t('Return to one box','العودة إلى صندوق واحد')}</button></div>
            <div class="box-merge-note" data-box-merge hidden><p></p><button type="button" class="box-jump" data-box-confirm-single>${t('Return to one box','العودة إلى صندوق واحد')}</button> <button type="button" class="box-jump" data-box-cancel-single>${t('Keep all boxes','احتفظ بكل الصناديق')}</button></div>
            <button type="button" class="shop-btn box-main-btn" data-box-jump="box-catalogue">${t('Choose your items','اختر قطعك')} <span aria-hidden="true">↓</span></button>
          </div>
          <div class="box-visual" id="box-packing" tabindex="-1">
          ${packingPreviewMarkup(lang,true)}
          <details class="box-photo"><summary>${t('Packaging photograph','صورة التغليف')}</summary><figure class="box-package-preview">
            <img data-pack-photo src="shop-media/box-kraft.webp" width="1080" height="720" fetchpriority="high" alt="${shopPair(Q.giftBoxPackaging.kraft.description)}">
            <figcaption><strong data-pack-name>${shopPair(Q.giftBoxPackaging.kraft.name)}</strong><span data-pack-caption>${shopPair(Q.giftBoxPackaging.kraft.description)}</span></figcaption>
          </figure></details></div>
        </header>
        <div class="box-layout">
          <section class="box-catalogue" id="box-catalogue" aria-labelledby="box-catalogue-title" tabindex="-1">
            <div class="box-section-bar"><h2 id="box-catalogue-title">${t('Fill your box','اختر محتويات الصندوق')}</h2>
              <button type="button" class="box-jump" data-box-jump="box-review">${t('Review box','راجع الصندوق')} <bdi data-box-jump-count></bdi> <span aria-hidden="true">↓</span></button></div>
            <p><a class="box-personalise" href="#/shop/bag">${t('Choose a saved design from your quote bag','اختر تصميماً محفوظاً من سلّة عرض السعر')}</a></p>
            <div class="box-filters" role="group" aria-label="${t('Filter items by collection','تصفية القطع حسب المجموعة')}">
              ${filters.map(([key,label])=>`<button type="button" data-box-filter="${key}" aria-pressed="${!key}">${label}</button>`).join('')}
            </div>
            <div class="box-grid" data-box-cards></div>
          </section>
          <aside id="box-review" class="box-review" tabindex="-1" aria-labelledby="box-review-title">
            <header><h2 id="box-review-title">${t('Your gift box','صندوق هداياك')}</h2><p data-box-count></p><button class="box-more" type="button" data-box-jump="box-catalogue" hidden>${t('Add more items','أضف قطعاً أخرى')}</button></header>
            <div data-box-lines></div>
            <button type="button" class="box-open-packing" data-box-arrange>${t('Arrange and preview in 3D','رتّب الصندوق وعاينه ثلاثي الأبعاد')} <span aria-hidden="true">↗</span></button>
            <button type="button" class="box-open-packing" data-box-another hidden>${t('Start a second gift box','أضف صندوق هدايا ثانياً')} <span aria-hidden="true">+</span></button>
            <button type="button" class="box-open-packing" data-box-edit-cards hidden>${t('Personalise each box','خصّص كل صندوق')} <span aria-hidden="true">↗</span></button>
            <details class="box-recipient-review" data-box-recipients hidden><summary>${t('Recipients and packaging','المستلمون والتغليف')}</summary><ol></ol></details>
            <div class="box-card-note" data-box-shared-card>
              <div data-box-single-recipient><label for="box-recipient">${t('Recipient name','اسم المستلم')} <small>${t('Optional','اختياري')}</small></label>
              <input id="box-recipient" type="text" dir="auto" maxlength="${Q.giftRecipientLimit}"></div>
              <label for="box-message">${t('Gift card message','رسالة بطاقة الهدية')} <small>${t('Optional','اختياري')}</small></label>
              <textarea id="box-message" rows="3" dir="auto" maxlength="${Q.giftBoxMessageLimit}" aria-describedby="box-counter" placeholder="${t('Write a note for the person opening the box…','اكتب بضع كلمات لمن سيفتح الصندوق…')}"></textarea>
              <small id="box-counter"></small>
            </div>
            <div class="box-fit-review" data-box-fit-review><strong data-box-fit-summary></strong><p data-box-fit-advice hidden></p><button type="button" data-box-upgrade hidden></button> <button type="button" data-box-split hidden></button> <button class="box-fit-link" type="button" data-box-view-fit>${t('See the fit in 3D','تحقّق من المقاس في المعاينة ثلاثية الأبعاد')}</button></div>
            <div data-box-deal class="deal-summary"></div><dl class="box-totals" data-box-totals></dl>
            <p class="chain-inventory" data-box-stock-issue role="status" hidden></p>
            <p data-box-catalogue-notice hidden></p><button type="button" class="shop-btn light" data-box-catalogue-review hidden>${t('Update item details and prices','حدّث تفاصيل القطع وأسعارها')}</button>
            <form class="box-quote" data-box-quote>
              <label>${L().name}<input name="name" required maxlength="150" dir="auto" autocomplete="name" value="${esc(giftBoxContact.name)}"></label>
              <label>${L().email}<input name="email" type="email" required maxlength="254" dir="ltr" autocomplete="email" value="${esc(giftBoxContact.email)}"></label>${shopPartnerField()}
              <button type="submit" class="shop-btn box-main-btn" disabled>${t('Request one box quote','اطلب عرض سعر للصندوق')}</button>
            </form>
          </aside>
        </div>
      </div>
      <section data-box-receipt class="box-receipt" hidden tabindex="-1"></section>
      <p class="box-feedback" data-box-status role="status" aria-live="polite"></p>
    </div>${footer()}</main>`;
}

function giftBoxCard(sku){
  const t=studioText,Q=ServiceQuotes,p=shopListing(sku),name=giftBoxProductName(p);
  const path=shopDesignPath(sku,null,'box');
  return `<article class="box-item" data-box-sku="${sku}">
  <a class="box-item-image" href="${path}" aria-label="${esc(t('Personalise ','خصّص ')+name)}"><img ${shopPhotoAttrs(p, shopListingImage(p), '(max-width: 680px) 45vw, 250px')} alt="" loading="lazy" width="400" height="280"></a>
    <div class="box-item-info"><small>${shopPair(p.printDetails?.process||Q.shopGroups[p.group])} ${shopOfferLabel(p)}</small><h3>${esc(name)}</h3>
    <div class="box-item-price">${shopListingPrices(p)}</div>
    <div class="box-item-actions">${p.group==='jewellery'
      ?`<a class="box-add" href="${path}">${t('Add a name','أضف اسماً')} <span aria-hidden="true">+</span></a>`
      :`<button class="box-add" type="button" data-box-add="${sku}" aria-label="${esc(t('Add ','أضف ')+name)}"><span aria-hidden="true">+</span> ${t('Add','أضف')}</button>
        <a class="box-personalise" href="${path}" aria-label="${esc(t('Personalise ','خصّص ')+name)}">${t('Personalise','خصّص')}</a>`}</div></div></article>`;
}

function giftBoxLine(line){
  const t=studioText,Q=ServiceQuotes,p=shopLineProduct(line),name=giftBoxProductName(p),priced=shopPricedNecklace(line),rate=Q.shopLineRates(priced),state=shopLineListingState(line);
  const detail=line.uvPlan?[line.uvPlan.text,shopPair(Q.uvFinishes[line.uvPlan.finish])].filter(Boolean).join(' · '):shopDesignSummary(priced);
  return `<article class="box-line" data-box-line="${esc(line.id)}">
    <img ${shopPhotoAttrs(p, shopListingImage(p), '64px')} width="64" height="64" alt="">
    <div><strong>${esc(name)}</strong>${detail?`<small dir="auto">${esc(detail)}</small>`:''}${line.note?`<small>${t('Delivery or packing note','ملاحظة التوصيل أو التغليف')} · <bdi dir="auto">${esc(line.note)}</bdi></small>`:''}
    ${state==='unavailable'||state==='coming_soon'?'':state==='replaced'?`<a href="${shopDesignPath(p.sku,null,'box')}">${t('Customise the updated product','خصّص المنتج المحدّث')}</a>`:`<a href="${shopDesignPath(p.sku,line.id,'box')}">${t('Edit design','عدّل التصميم')}</a>`}
    ${state==='current'?'':`<small>${shopCatalogueNotice(state)}</small>`}
    ${line.sku==='name-necklace'?'<small class="chain-inventory" data-box-chain-stock role="status" hidden></small>':''}
    <div class="box-line-controls">
      <div class="box-stepper" role="group" aria-label="${esc(t('Quantity for ','كمية ')+name)}">
        <button type="button" data-box-step="-1" aria-label="${t('Decrease quantity','تقليل الكمية')}" ${line.quantity===1?'disabled':''}>−</button>
        <span data-box-qty>${shopNumber(line.quantity)}</span>
        <button type="button" data-box-step="1" aria-label="${t('Increase quantity','زيادة الكمية')}" ${line.quantity>=10000?'disabled':''}>+</button>
      </div><button class="box-remove" type="button" data-box-remove aria-label="${esc(t('Remove ','احذف ')+name)}">${t('Remove','حذف')}</button></div></div>
    <bdi>${['coming_soon','combination_unavailable','option_removed'].includes(state)?'—':shopMoney(line.quantity*Math.round(rate.unit*100)/100)}</bdi></article>`;
}

function mountGiftBox(host){
  const Q=ServiceQuotes,t=studioText,$=selector=>host.querySelector(selector);
  const workspace=$('[data-box-workspace]'),receipt=$('[data-box-receipt]'),status=$('[data-box-status]');
  const form=$('[data-box-quote]'),message=$('#box-message');
  const recipient=$('#box-recipient');
  let box,alive=true,stale=false,noticeTimer,currentFit,reviewKey='',mergeIndex=0,parcelErrors=0;
  function showBoxStock(){
    const lines=box?.lines||[],stocks=shopChainStockRows(lines);
    for(const row of host.querySelectorAll('[data-box-line]')){
      const stock=stocks.get(row.dataset.boxLine),line=lines.find(l=>l.id===row.dataset.boxLine);
      showShopChainStock(row.querySelector('[data-box-chain-stock]'),stock);
      row.querySelector('[data-box-step="1"]').disabled=!line||line.quantity>=10000||!!stock&&stock.requested>=stock.available;
    }
    const shortage=[...stocks.values()].find(shopChainStockExceeded);
    showShopChainStock($('[data-box-stock-issue]'),shortage);
    form.querySelector('[type=submit]').disabled=currentFit?.mode!=='fits'||!lines.length||giftBoxSending||stale||lines.some(l=>shopLineListingState(l)!=='current')||!!shortage;
  }
  let offerStamp='';
  function showFit(info){
    currentFit=info;
    const {mode,name,heading,advice,action,offer,costs,size,packaging,split,boxCount}=info;
    const personal=split?.version===2,charges=Q.packagingBreakdown(packaging,size,split);
    const countLabel=t(shopNumber(boxCount)+' gift boxes','عدد صناديق الهدايا '+shopNumber(boxCount));
    const amounts=[[t('Items','القطع'),costs.pieces],[t('Design setup','تجهيز التصاميم'),costs.setup],
      ...charges.map(row=>[t('Packaging','التغليف')+' · '+shopPair(Q.giftBoxPackaging[row.packaging].name)+' · '+(split?shopNumber(row.quantity)+' × ':'')+shopPair(Q.giftBoxSizes[row.size].name),row.quantity*Q.giftBoxPrice(row.packaging,row.size)]),
      [split?t('Combined sample total','الإجمالي التقديري لكل الصناديق'):t('Sample total','الإجمالي التقديري'),costs.total]];
    const missing=box?.lines.some(line=>['coming_soon','combination_unavailable','option_removed'].includes(shopLineListingState(line)));
    const rows=Q.offerRows((box?.lines||[]).map(shopPricedNecklace));
    const priced=rows.length&&!missing?DukaanOffers.preview(rows,Math.round(costs.packing*100),form.elements.email.value):null;
    offerStamp=Q.promotionStamp(priced?.promotion);
    $('[data-box-deal]').innerHTML=priced?DukaanOffers.summary(priced,rows,false,form.elements.email.value):'';
    if(priced?.promotion)amounts[amounts.length-1]=[priced.promotion.giftSku?t('Before delivery','قبل التوصيل'):priced.promotion.delivery?t('Including delivery','يشمل التوصيل'):t('After discount','بعد الخصم'),priced.total/100];
    $('[data-box-totals]').innerHTML=amounts.map(([label,value],i)=>`<div><dt>${esc(label)}</dt><dd><bdi ${i===amounts.length-1?'data-box-total':''}>${missing && (i===0 || i===amounts.length-1)?'—':shopMoney(value)}</bdi></dd></div>`).join('');
    for(const label of host.querySelectorAll('[data-pack-option]')){
      const material=label.dataset.packOption;
      const total=personal?Q.giftBoxPrice(material,info.visibleSize):charges.reduce((sum,row)=>sum+row.quantity*Q.giftBoxPrice(material,row.size),0);
      label.querySelector('bdi').textContent=shopMoney(total);
    }
    $('[data-pack-legend]').textContent=personal?t('Packaging for box ','تغليف الصندوق ')+shopNumber(info.index+1):split?t('Packaging for all boxes','تغليف جميع الصناديق'):t('Choose your packaging','اختر التغليف');
    if(personal)drawPack(info.detailsForBox.packaging);
    $('[data-box-another]').hidden=!!split||!!info.splitOffer||!(mode==='fits'||offer)||!box||box.lines.reduce((n,l)=>n+l.quantity,0)<2;
    $('[data-box-edit-cards]').hidden=!split;$('[data-box-shared-card]').hidden=!!personal;
    $('[data-box-single-recipient]').hidden=!!split;
    $('[data-box-recipients]').hidden=!personal;
    if(!personal)$('[data-box-merge]').hidden=true;
    const signature=personal?JSON.stringify(split.groups.map(g=>[g.size,g.repeat,g.packaging,g.recipient,g.message])):'';
    if(reviewKey!==signature){
      reviewKey=signature;let first=0;
      const list=personal?split.groups.map(g=>{
        const last=first+g.repeat,label=t(g.repeat===1?'Box ':'Boxes ',g.repeat===1?'الصندوق ':'الصناديق ')+shopNumber(first+1)+(g.repeat>1?'–'+shopNumber(last):'');
        const title=label+(g.recipient?' · '+g.recipient:'');
        const row='<li><button type="button" class="box-jump" data-review-parcel="'+first+'">'+esc(title)+'</button><span>'+esc(shopPair(Q.giftBoxPackaging[g.packaging].name)+' · '+shopPair(Q.giftBoxSizes[g.size].name))+'</span>'+(g.message?'<p dir="auto">'+esc(g.message)+'</p>':'')+'</li>';
        first=last;return row;
      }):[];
      $('[data-box-recipients] ol').innerHTML=list.join('');
    }
    $('.box-sizes').hidden=!!split;$('[data-box-split-mode]').hidden=!split;
    $('[data-box-set-label]').textContent=countLabel;
    $('#box-review-title').textContent=split?t('Your gift boxes','صناديق هداياك'):t('Your gift box','صندوق هداياك');
    const review=$('[data-box-fit-review]');review.dataset.fitState=mode;
    $('[data-box-fit-summary]').textContent=split?countLabel+' · '+(mode==='fits'?t('Each box fits','كل صندوق يتّسع لمحتوياته'):t('Check the fit','تحقّق من المقاس')):name+' · '+heading;
    const notice=$('[data-box-fit-advice]');notice.hidden=!advice;notice.textContent=advice;
    const upgrade=$('[data-box-upgrade]');upgrade.hidden=!offer;upgrade.textContent=action;
    const splitButton=$('[data-box-split]');splitButton.hidden=!info.splitOffer;splitButton.textContent=info.splitAction;
    const needsReview=box?.lines.some(l=>shopLineListingState(l)!=='current');
    const noticeCatalog=$('[data-box-catalogue-notice]');noticeCatalog.hidden=!needsReview;noticeCatalog.textContent=needsReview?shopFailure(Error('catalogue_changed')):'';
    $('[data-box-catalogue-review]').hidden=!box?.lines.some(l=>shopLineListingState(l)==='changed');
    const submit=form.querySelector('[type=submit]');showBoxStock();
    submit.textContent=split?t('Request one quote for all boxes','اطلب عرض سعر واحداً لكل الصناديق'):t('Request one box quote','اطلب عرض سعر للصندوق');
  }
  function chooseSize(size){
    if(!box||giftBoxSending||stale||!Object.hasOwn(Q.giftBoxSizes,size))return;
    host.querySelector('[name=boxSize][value="'+size+'"]').checked=true;
    updatePacking();setField('size',size);
  }
  function saveSplit(split,index=0,singleSize,singleLayout){
    if(!box||giftBoxSending||stale)return Promise.reject(Error('stale'));
    return enqueue(()=>changeShopBag((lines,draft)=>{
      const gift=draft.giftBox;
      if(split){
        const plan=Q.giftPackingPlan(lines,gift.message,gift.layout),clean=Q.readGiftSplit(split,plan);
        if(!clean||!Q.giftSplitFits(lines,plan,clean))throw Error('design');
        gift.split=clean;
        if(clean.version===1&&gift.recipient){
          const migrated=Q.personaliseGiftParcel(lines,gift,0,{packaging:gift.packaging});
          if(migrated.error)throw Error('design');
          gift.split=migrated.split;gift.layout=migrated.layout;gift.message='';delete gift.recipient;
        }
      }else{
        if(gift.split?.version===2)Object.assign(gift,Q.giftParcelDetails(gift,mergeIndex));
        delete gift.split;gift.size=singleSize||gift.size||'xl';
        if(singleLayout)gift.layout=singleLayout;
      }
    },box.revision,'box'),()=>{if(index!==null)packing.setIndex(index);if(!split)draw();else drawSelection();});
  }
  function editParcel(index,operation){
    if(!box||giftBoxSending||stale)return Promise.reject(Error('stale'));
    let answer={};
    return enqueue(()=>changeShopBag((lines,draft)=>{
      const gift=draft.giftBox;
      if(!gift.split)throw Error('stale');
      const result=operation(lines,gift);
      if(result.error){
        answer={error:result.error,details:Q.giftParcelDetails(gift,index)};
        throw Error('parcel');
      }
      if(result.split){
        gift.split=result.split;
        if(result.split.version===2){gift.message='';delete gift.recipient;}
        if(result.layout)gift.layout=result.layout;
      }else if(result.single){
        delete gift.split;gift.size=result.single;
        if(result.details)Object.assign(gift,result.details);
        if(result.layout)gift.layout=result.layout;
      }
      answer={details:result.details,index:result.index};
    },box.revision,'box'),()=>{
      if(Number.isInteger(answer.index))packing.setIndex(answer.index);
      if(box.giftBox.split){updatePacking();}else draw();
    }).then(()=>answer).catch(err=>{
      if(err.message==='parcel'){parcelErrors++;return answer;}
      throw err;
    });
  }
  function personalise(index,patch){
    return editParcel(index,(lines,gift)=>Q.personaliseGiftParcel(lines,gift,index,patch));
  }
  function transferParcel(request){
    return editParcel(request.from,(lines,gift)=>Q.transferGiftPart(lines,Q.giftPackingPlan(lines,gift.message,gift.layout),gift.split,request,gift.packaging));
  }
  function arrangeParcel(index,positions){
    return editParcel(index,(lines,gift)=>{
      const split=Q.setGiftParcelLayout(lines,Q.giftPackingPlan(lines,gift.message,gift.layout),gift.split,index,positions);
      return split?{split}:{error:'capacity'};
    });
  }
  const packing=mountPackingPreview($('[data-packing-panel]'),lang,{memory:packingViewMemory,saveLayout:layout=>setField('layout',layout),chooseSize,saveSplit,personalise,transferParcel,arrangeParcel,fitChanged:showFit});
  function updatePacking(){
    if(!box||box.receipt)return;
    const lines=box.lines.map(shopPricedNecklace);
    if(box.giftBox.split?.version===2){packing.update(lines,box.giftBox);return;}
    const packaging=host.querySelector('input[name=packaging]:checked')?.value||box.giftBox.packaging;
    const size=host.querySelector('[name=boxSize]:checked').value;
    packing.update(lines,{...box.giftBox,packaging,size,message:message.value,recipient:recipient.value});
  }
  document.title=t('Build your gift box | Dukaan Qatar','كوّن صندوق هداياك | دكان قطر');

  function jump(id){
    const area=document.getElementById(id);
    area.focus({preventScroll:true});
    area.scrollIntoView({behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth',block:'start'});
  }
  function showStatus(text,temporary=false){
    clearTimeout(noticeTimer);status.textContent=text;
    if(temporary)noticeTimer=setTimeout(()=>{if(alive)status.textContent='';},3200);
  }
  function drawFilter(){
    if(giftBoxFilter&&!collectionOpen(giftBoxFilter))giftBoxFilter='';
    for(const button of host.querySelectorAll('[data-box-filter]'))button.setAttribute('aria-pressed',String(button.dataset.boxFilter===giftBoxFilter));
    $('[data-box-cards]').innerHTML=shopFeatured().filter(sku=>!shopListing(sku).comingSoon&&!shopListing(sku).printDetails?.quoteOnly&&(!giftBoxFilter||ServiceQuotes.catalogueCollections(shopListing(sku)).includes(giftBoxFilter))).map(giftBoxCard).join('');
  }
  function drawPack(key){
    const pack=Q.giftBoxPackaging[key],photo=$('[data-pack-photo]');
    const src='shop-media/box-'+key+'.webp';
    if(photo.getAttribute('src')!==src)photo.src=src;
    photo.alt=shopPair(pack.description);
    $('[data-pack-name]').textContent=shopPair(pack.name);
    $('[data-pack-caption]').textContent=shopPair(pack.description);
    host.querySelector('input[name=packaging][value="'+key+'"]').checked=true;
  }
  function drawCount(){
    $('#box-counter').textContent=shopNumber(message.value.length)+' / '+shopNumber(Q.giftBoxMessageLimit);
  }
  function drawSelection(){
    if(currentFit?.split?.version===2&&!box.giftBox.split){
      drawPack(box.giftBox.packaging);recipient.value=box.giftBox.recipient||'';message.value=box.giftBox.message;drawCount();
    }
    host.querySelector('[name=boxSize][value="'+(box.giftBox.size||'small')+'"]').checked=true;
    updatePacking();
    const count=box.lines.reduce((n,l)=>n+l.quantity,0);
    $('.box-more').hidden=!count;
    $('[data-box-count]').textContent=t('Pieces','عدد القطع')+' · '+shopNumber(count);
    $('[data-box-jump-count]').textContent='('+shopNumber(count)+')';
    const selected=host.ownerDocument.activeElement;
    const focusedLine=selected?.closest('[data-box-line]');
    const focusKey=focusedLine?.dataset.boxLine,delta=selected?.dataset.boxStep;
    $('[data-box-lines]').innerHTML=box.lines.length?box.lines.map(giftBoxLine).join(''):`<p class="box-empty">${t('Choose a piece from the collections to start filling your box.','أضف قطعة من المجموعات لتبدأ بتجهيز صندوقك.')}</p>`;
    showBoxStock();
    if(focusKey){
      const row=host.querySelector('[data-box-line="'+CSS.escape(focusKey)+'"]');
      const next=delta?row?.querySelector('[data-box-step="'+delta+'"]:enabled'):row?.querySelector('[data-box-remove]');
      (next||row?.querySelector('a')||$('#box-review')).focus({preventScroll:true});
    }

  }
  function draw(){
    const complete=!!box.receipt&&!box.lines.length;
    workspace.hidden=complete;workspace.inert=complete||giftBoxSending;workspace.setAttribute('aria-busy',String(giftBoxSending));
    receipt.hidden=!complete;
    if(complete){
      packing.update([],{packaging:box.giftBox.packaging,message:''});
      form.elements.name.value='';form.elements.email.value='';
      receipt.innerHTML=`<img src="shop-media/box-${box.receipt.packaging}.webp" alt="" width="540" height="360"><div><h1>${box.receipt.boxes>1?t('One quote requested for '+shopNumber(box.receipt.boxes)+' gift boxes.','تم طلب عرض سعر واحد لصناديق الهدايا وعددها '+shopNumber(box.receipt.boxes)+'.'):t('Gift box quote requested.','تم طلب عرض سعر الصندوق.')}</h1><p>${t('Your enquiry reference','الرقم المرجعي لطلبك')} <bdi data-box-reference>${esc(box.receipt.id)}</bdi></p><button type="button" class="shop-btn box-main-btn" data-box-new>${t('Build another box','كوّن صندوقاً آخر')}</button> <a href="#/shop">${t('Back to the shop','العودة إلى المتجر')}</a></div>`;
      if(box.receipt.promotion){
        const p=box.receipt.promotion,info=document.createElement('p');
        info.textContent=shopPair(p.name)+' · '+t('Saved ','وفّرت ')+shopMoney(p.saving/100)+' · '+(p.giftSku?t('Before delivery ','قبل التوصيل '):t('Total ','المجموع '))+shopMoney(p.total/100);
        receipt.querySelector('[data-box-new]').before(info);
      }
      return;
    }
    host.querySelector('[name=boxSize][value="'+(box.giftBox.size||'small')+'"]').checked=true;
    drawPack(box.giftBox.packaging);recipient.value=box.giftBox.recipient||'';message.value=box.giftBox.message;drawCount();drawSelection();
  }
  function report(err){
    if(!alive||err?.message==='parcel')return;
    if(err?.message==='stale'){
      stale=true;form.querySelector('[type=submit]').disabled=true;
      showStatus(t('Your box changed on this device. Reload to see the saved version.','تغيّر صندوقك على هذا الجهاز. أعد تحميله لعرض النسخة المحفوظة.'));
    }else showStatus(shopFailure(err));
    if(stale||!box){
      const retry=document.createElement('button');
      retry.type='button';retry.textContent=t('Reload box','أعد تحميل الصندوق');retry.onclick=()=>render();
      status.append(' ',retry);
    }
  }
  function enqueue(write,updated,fieldEdit=false){
    const operation=giftBoxWrites.then(async()=>{
      if(stale)throw Error('stale');
      box=await write();
      if(alive&&updated)updated();
    });
    giftBoxWrites=operation.catch(err=>{
      if(fieldEdit&&err?.message!=='stale'){stale=true;if(alive)form.querySelector('[type=submit]').disabled=true;}
      report(err);
    });
    return operation;
  }
  function setField(key,value,updated){
    return enqueue(()=>changeShopBag((_,draft)=>{draft.giftBox[key]=value;},box.revision,'box'),updated,true);
  }
  host.addEventListener('click',event=>{
    const button=event.target.closest('button');if(!button)return;
    if(button.hasAttribute('data-box-jump'))return jump(button.dataset.boxJump);
    if(button.hasAttribute('data-box-view-fit')){packing.arrange(false);jump('box-packing');return;}
    if(button.hasAttribute('data-box-upgrade')&&currentFit?.offer){chooseSize(currentFit.offer.size);return;}
    if(button.hasAttribute('data-box-arrange')){packing.arrange();jump('box-packing');return;}
    if(button.hasAttribute('data-box-filter')){giftBoxFilter=button.dataset.boxFilter;drawFilter();return;}
    if(!box||giftBoxSending||stale)return;
    if(button.hasAttribute('data-box-catalogue-review')){
      enqueue(()=>reviewShopCatalogueChanges(box,'box'),()=>{drawSelection();showStatus(t('Review your updated items and total.','راجع القطع وإجماليها بعد التحديث.'));});
      return;
    }
    if(button.hasAttribute('data-box-split')&&currentFit?.splitOffer){
      saveSplit(currentFit.splitOffer).then(()=>{if(alive){packing.arrange(false);jump('box-packing');}}).catch(()=>{});return;
    }
    if(button.hasAttribute('data-box-another')){
      const suggestion=Q.splitForRecipients(box.lines,box.giftBox);
      if(suggestion)saveSplit(suggestion,0).then(()=>{
        if(!alive)return;
        packing.arrange(false);jump('box-packing');
        const editor=$('[data-parcel-personalise]');editor.open=true;editor.querySelector('summary').focus({preventScroll:true});
      }).catch(()=>{});
      return;
    }
    if(button.hasAttribute('data-review-parcel')||button.hasAttribute('data-box-edit-cards')){
      const index=button.hasAttribute('data-review-parcel')?Number(button.dataset.reviewParcel):currentFit.index;
      packing.showBox(index);packing.arrange(false);jump('box-packing');
      const editor=$('[data-parcel-personalise]');editor.open=true;editor.querySelector('summary').focus({preventScroll:true});return;
    }
    const merge=$('[data-box-merge]');
    if(button.hasAttribute('data-box-single')){
      if(box.giftBox.split?.version!==2){saveSplit(null).catch(()=>{});return;}
      mergeIndex=currentFit.index;merge.hidden=false;
      merge.querySelector('p').textContent=t('Keep the wrapping, name and card from box ','احتفظ بتغليف الصندوق ')+shopNumber(mergeIndex+1)+t('. The other boxes’ details will be removed.',' واسم مستلمه وبطاقته. ستُحذف تفاصيل الصناديق الأخرى.');
      $('[data-box-cancel-single]').focus();return;
    }
    if(button.hasAttribute('data-box-cancel-single')){merge.hidden=true;$('[data-box-single]').focus();return;}
    if(button.hasAttribute('data-box-confirm-single')){merge.hidden=true;saveSplit(null).catch(()=>{});return;}
    if(button.hasAttribute('data-box-new')){
      enqueue(()=>changeShopBag(()=>{},box.revision,'box'),()=>{showStatus('');giftBoxFilter='';packing.arrange(false);drawFilter();draw();window.scrollTo({top:0,behavior:'instant'});});
      return;
    }
    const sku=button.dataset.boxAdd;
    if(sku){
      const product=shopListing(sku);
      enqueue(()=>saveShopLine(shopListingLine(product,{quantity:1,note:''}),null,null,'box',box.revision),()=>{
        drawSelection();showStatus(t('Added to your box','أُضيفت إلى صندوقك')+' · '+giftBoxProductName(product),true);
      });return;
    }
    const row=button.closest('[data-box-line]');
    if(!row)return;
    const delta=Number(button.dataset.boxStep),remove=button.hasAttribute('data-box-remove');
    if(!remove&&delta!==1&&delta!==-1)return;
    enqueue(()=>changeShopBag(lines=>{
      const pos=lines.findIndex(l=>l.id===row.dataset.boxLine);
      if(pos<0)throw Error('stale');
      if(remove){lines.splice(pos,1);return;}
      const quantity=lines[pos].quantity+delta;
      if(quantity<1||quantity>10000)throw Error('quantity');
      Object.assign(lines[pos],{quantity,stamp:crypto.randomUUID()});
      if(delta>0&&lines[pos].sku==='name-necklace'){
        const stock=shopChainStockRows(lines).get(lines[pos].id);
        if(shopChainStockExceeded(stock))throw Object.assign(Error('chain_stock'),stock);
      }
    },box.revision,'box'),()=>{drawSelection();showStatus(remove?t('Item removed.','تم حذف القطعة.'):t('Quantity updated.','تم تحديث الكمية.'),true);});
  });
  for(const input of host.querySelectorAll('[name=boxSize]'))input.onchange=()=>chooseSize(input.value);
  for(const input of host.querySelectorAll('[name=packaging]'))input.onchange=()=>{
    if(box.giftBox.split?.version===2){
      personalise(currentFit.index,{packaging:input.value}).catch(report);return;
    }
    drawPack(input.value);updatePacking();setField('packaging',input.value,drawSelection);
  };
  recipient.oninput=()=>{updatePacking();setField('recipient',recipient.value);};
  message.oninput=()=>{drawCount();updatePacking();setField('message',message.value,box?.giftBox.split?drawSelection:undefined);};
  function refreshDeals(){
    if(!alive||!box||box.receipt||giftBoxSending)return;
    const email=form.elements.email,member=DukaanOffers.customer();
    if(member&&!email.value&&!email.dataset.edited){email.value=member.email;giftBoxContact.email=email.value;email.dataset.auto=member.email;}
    if(!member&&email.dataset.auto===email.value){giftBoxContact.email=email.value='';delete email.dataset.auto;}
    if(currentFit)showFit(currentFit);
  }
  window.addEventListener('dukaan-offers',refreshDeals);
  form.elements.partnerCode.oninput=e=>{updateShopPartnerCode(e.target.value);DukaanOffers.partnerChanged();refreshDeals();};
  for(const key of ['name','email'])form.elements[key].oninput=e=>{giftBoxContact[key]=e.target.value;if(key==='email'){e.target.dataset.edited='yes';refreshDeals();}};
  form.onsubmit=async event=>{
    event.preventDefault();
    if(!box||!box.lines.length||currentFit?.mode!=='fits'||giftBoxSending||stale||box.lines.some(l=>shopLineListingState(l)!=='current')||shopChainStockBlocked(box.lines))return;
    giftBoxSending=true;workspace.inert=true;workspace.setAttribute('aria-busy','true');showStatus(t('Requesting your quote…','جارٍ إرسال طلب عرض السعر…'));
    const locale=lang,contact={name:form.elements.name.value,email:form.elements.email.value,partnerCode:form.elements.partnerCode.value};
    let reference='';const previousErrors=parcelErrors;
    try{
      await giftBoxWrites;
      if(previousErrors!==parcelErrors||!box.lines.length||currentFit.mode!=='fits')throw Error('design');
      if(shopChainStockBlocked(box.lines))throw Error('chain_stock');
      const order=box,current=await getShopBag('box');
      if(stale||current.revision!==order.revision)throw Error('stale');
      const confirmation=await postShopOrder(order,{...contact,offerStamp},locale);
      reference=confirmation.id;DukaanOffers.refresh().catch(()=>{});
      box=await shopRecord('box',latest=>{
        if(latest?.revision!==order.revision)return latest;
        return {...shopEmptyBag('box'),receipt:{id:reference,promotion:confirmation.promotion,packaging:order.giftBox.packaging,boxes:order.giftBox.split?Q.splitBoxCount(order.giftBox.split):1}};
      });
      Object.assign(giftBoxContact,{name:'',email:''});form.elements.name.value='';form.elements.email.value='';
      if(alive){
        draw();showStatus(box.receipt?'':t('Quote requested for the earlier box. Your latest changes are saved.','أُرسل طلب الصندوق السابق وحُفظت تعديلاتك الأخيرة.')+' '+reference);
        if(box.receipt){receipt.focus();receipt.scrollIntoView({behavior:'instant'});}
      }
    }catch(err){
      if(alive){
        if(['offer_changed','catalogue_changed','availability_changed','coming_soon'].includes(err.message)){drawFilter();drawSelection();report(err);}
        else if(err.message==='chain_stock'){
          showBoxStock();
          if(shopChainStockBlocked(box.lines))showStatus('');else report(err);
        }
        else if(['stale','catalogue','partner_code','partner_changed','partner_locked'].includes(err.message))report(err);
        else showStatus(reference?t('Quote received. Reference ','تم استلام الطلب. الرقم المرجعي ')+reference:t('Your box is saved. Please try sending the quote request again.','صندوقك محفوظ. حاول إرسال طلب عرض السعر مجدداً.'));
      }
    }finally{
      giftBoxSending=false;
      if(alive){workspace.inert=workspace.hidden;workspace.setAttribute('aria-busy','false');showBoxStock();}
      window.dispatchEvent(new CustomEvent('dukaan-box-settled',{detail:host}));
    }
  };
  function loadBox(){
    giftBoxWrites.then(()=>getShopBag('box')).then(saved=>{
      if(!alive)return;
      box=saved;draw();necklaceVersions=versions();boxPrices.refresh().catch(()=>{});
      if(boxReviewOnReturn){boxReviewOnReturn=false;if(!box.receipt)jump('box-review');}
    }).catch(report);
  }
  let necklaceVersions='';
  const versions=()=>box?.lines.filter(l=>l.sku==='name-necklace').map(l=>shopListing(shopLineSku(l))?.revision??'hidden').join('|');
  const boxPrices=watchNecklaceCatalogue(()=>{
    const next=versions();
    if(!alive || !box || giftBoxSending)return;
    if(next===necklaceVersions){showBoxStock();return;}
    necklaceVersions=next;
    updatePacking();
    $('[data-box-lines]').innerHTML=box.lines.map(giftBoxLine).join('');
    showBoxStock();
  },()=>!!box?.lines.some(l=>l.sku==='name-necklace'));
  const settled=event=>{if(event.detail!==host)loadBox();};
  drawFilter();loadBox();window.addEventListener('dukaan-box-settled',settled);
  return ()=>{alive=false;window.removeEventListener('dukaan-offers',refreshDeals);boxPrices.dispose();packing.dispose();clearTimeout(noticeTimer);window.removeEventListener('dukaan-box-settled',settled);};
}
