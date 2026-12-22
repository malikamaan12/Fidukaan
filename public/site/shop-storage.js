let shopDB;
function openShopDB(){
  if(!shopDB)shopDB=new Promise((resolve,reject)=>{
    const r=indexedDB.open('dukaan-product-shop',1);
    r.onupgradeneeded=()=>r.result.createObjectStore('records');
    r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);
  }).catch(e=>{shopDB=null;throw e;});
  return shopDB;
}
async function shopRecord(key,change,completedDraft){
  const db=await openShopDB();
  return new Promise((resolve,reject)=>{
    const tx=db.transaction('records',change?'readwrite':'readonly'),store=tx.objectStore('records'),req=store.get(key);
    let value,problem;
    req.onsuccess=()=>{try{
      value=change?change(req.result):req.result;
      if(change){
        if(value===undefined)store.delete(key);else store.put(value,key);
        if(completedDraft){
          const draft=store.get(completedDraft.key);
          draft.onsuccess=()=>{if(draft.result?.revision===completedDraft.revision)store.delete(completedDraft.key);};
        }
      }
    }catch(e){problem=e;tx.abort();}};
    tx.oncomplete=()=>resolve(value);tx.onabort=tx.onerror=()=>reject(problem||tx.error||Error('storage'));
  });
}
const boxPath='#/shop/build-a-box';
let boxReviewOnReturn=false;
const shopDestinationPath=destination=>destination==='box'?boxPath:'#/shop/bag';
const shopDestinationLabel=destination=>destination==='box'?studioText('Your gift box','صندوقك'):studioText('Quote bag','سلّة عرض السعر');
function shopSaveLabel(destination,editing){
  if(destination==='box')return editing?studioText('Save to gift box','احفظ في صندوق الهدايا'):studioText('Add to gift box','أضف إلى صندوق الهدايا');
  return editing?studioText('Save changes to bag','حفظ التعديلات في السلّة'):studioText('Add design to quote bag','أضف التصميم إلى سلّة عرض السعر');
}
const shopEmptyBag=key=>({lines:[],revision:crypto.randomUUID(),...(key==='box'?{giftBox:{packaging:'kraft',size:'small',message:''}}:{})});
async function getShopBag(key='bag'){
  const saved=await shopRecord(key);
  if(saved){
    const missing=saved.lines.filter(line=>line.file&&!line.artworkDigest);
    if(missing.length){
      const digests=new Map();
      for(const line of missing){
        try{digests.set(line,await ServiceQuotes.shopArtworkDigest(line,await line.file.arrayBuffer()));}
        catch{/* Earlier artwork that cannot be verified remains eligible for a separate setup. */}
      }
      if(digests.size)return shopRecord(key,current=>{
        const latest=current||shopEmptyBag(key);
        for(const [previous,digest] of digests){
          const line=latest.revision===saved.revision?latest.lines[saved.lines.indexOf(previous)]:
            previous.id&&previous.stamp&&latest.lines.find(value=>value.id===previous.id&&value.stamp===previous.stamp);
          if(line)line.artworkDigest=digest;
        }
        return latest;
      });
    }
    return saved;
  }
  return key==='box'?shopRecord(key,old=>old||shopEmptyBag(key)):shopEmptyBag(key);
}
function shopSplitInputs(bag){
  return JSON.stringify([bag.lines.map(l=>[l.id,l.quantity,ServiceQuotes.giftProductDimensions(l)]),
    Boolean(bag.giftBox.message.trim()),bag.giftBox.layout]);
}
function refitShopSplit(bag,oldIds){
  const Q=ServiceQuotes,{lines,giftBox}=bag,plan=Q.giftPackingPlan(lines,giftBox.message,giftBox.layout);
  const sameDesigns=lines.length===oldIds.length&&lines.every((line,i)=>line.id===oldIds[i]);
  if(sameDesigns&&Q.readGiftSplit(giftBox.split,plan)&&Q.giftSplitFits(lines,plan,giftBox.split))return;
  if(giftBox.split.version===2){
    const result=Q.refitPersonalParcels(lines,plan,giftBox.split,oldIds,giftBox.packaging);
    if(!result)throw Error('design');
    if(result.split)giftBox.split=result.split;
    else{
      delete giftBox.split;
      if(result.single)Object.assign(giftBox,result.details,{size:result.single,layout:result.layout});
    }
    return;
  }
  const kept=sameDesigns&&Q.updateGiftSplitCard(lines,plan,giftBox.split);
  const split=kept||Q.suggestGiftSplit(lines,plan);
  if(split){giftBox.split=split;return;}
  delete giftBox.split;
  if(lines.length&&Q.fitGiftBox(lines,plan,giftBox.size||'small').outside.length){
    const larger=Q.nextGiftBox(lines,plan,giftBox.size||'small');
    if(larger)giftBox.size=larger;
  }
}
function updateShopContents(old,fn,expectedRevision,key){
    const bag=old||shopEmptyBag(key);
    if(expectedRevision&&bag.revision!==expectedRevision)throw Error('stale');
    if(key==='box')delete bag.receipt;
    const before=key==='box'?bag.lines.map(l=>l.id):null;
    const oldSplit=bag.giftBox?.split,oldSplitInputs=oldSplit?shopSplitInputs(bag):null;
    fn(bag.lines,bag);
    if(before&&bag.giftBox.layout)bag.giftBox.layout=ServiceQuotes.remapGiftPacking(bag.giftBox.layout,before,bag.lines,bag.giftBox.message);
    if(bag.lines.length>ServiceQuotes.shopBagLimit)throw Error('count');
    if(bag.lines.reduce((sum,l)=>sum+(l.file?.size||0),0)>20000000)throw Error('bytes');
    if(oldSplit&&bag.giftBox.split===oldSplit&&shopSplitInputs(bag)!==oldSplitInputs)refitShopSplit(bag,before);
    bag.revision=crypto.randomUUID();return bag;
}
async function changeShopBag(fn,expectedRevision,key='bag',completedDraft){
  const bag=await shopRecord(key,old=>updateShopContents(old,fn,expectedRevision,key),completedDraft);
  if(key==='bag')window.dispatchEvent(new Event('dukaan-bag'));
  return bag;
}
async function sendBagLineToBox(id,sourceRevision,boxRevision,mode){
  if(!collectionOpen('gifts'))throw Error('coming_soon');
  if(!['move','copy'].includes(mode))throw Error('design');
  const db=await openShopDB();
  const moved=await new Promise((resolve,reject)=>{
    const tx=db.transaction('records','readwrite'),store=tx.objectStore('records');
    const bagRequest=store.get('bag'),boxRequest=store.get('box');
    let problem;
    boxRequest.onsuccess=()=>{
      try{
        const bag=bagRequest.result,source=bag?.lines.find(line=>line.id===id);
        if(!source||bag.revision!==sourceRevision)throw Error('stale');
        if(shopLineListingState(source)!=='current')throw Error('catalogue_changed');
        if(source.sku==='name-necklace'&&!source.spec?.inscription)throw Error('design');
        const box=updateShopContents(boxRequest.result,lines=>{
          const fresh={...source,id:crypto.randomUUID(),stamp:crypto.randomUUID()};
          if(fresh.sku==='name-necklace'){
            const stock=shopChainStockRows([...lines,fresh]).get(fresh.id);
            if(shopChainStockExceeded(stock))throw Object.assign(Error('chain_stock'),stock);
          }
          lines.push(fresh);
        },boxRevision,'box');
        store.put(box,'box');
        if(mode==='move')store.put(updateShopContents(bag,lines=>lines.splice(lines.findIndex(line=>line.id===id),1),sourceRevision,'bag'),'bag');
      }catch(error){problem=error;tx.abort();}
    };
    tx.oncomplete=()=>resolve(mode==='move');
    tx.onabort=tx.onerror=()=>reject(problem||tx.error||Error('storage'));
  });
  if(moved)window.dispatchEvent(new Event('dukaan-bag'));
}
function shopLinePayload(line){
  return {sku:line.sku,quantity:line.quantity,note:line.note||'',...(line.product?{product:line.product}:{}),...(line.uvPlan?{uvPlan:line.uvPlan}:{}),...(line.spec?{spec:line.spec}:{})};
}
async function saveShopLine(input,editId,stamp,key='bag',expectedRevision,completedDraft){
  if(shopListing(shopLineSku(input))?.comingSoon||(key==='box'&&!collectionOpen('gifts')))throw Error('coming_soon');
  const normalized=ServiceQuotes.normalizeBag([shopLinePayload(input)])?.[0];
  if(!normalized||(input.file?.name||'')!==ServiceQuotes.shopAttachment(normalized))throw Error('design');
  if(input.file)normalized.artworkDigest=await ServiceQuotes.shopArtworkDigest(normalized,await input.file.arrayBuffer());
  const shape=input.spec?.printPlan?.shape;
  const printLogoMasks={};
  for(const [side,logo] of [['front',shape?.logo],['back',shape?.back?.logo]]){
    if(logo){
      if(!ServiceQuotes.hasEditableLogo(logo))throw Error('design');
      printLogoMasks[side]=logo.mask;
    }
  }
  return changeShopBag(lines=>{
    const fresh={...normalized,file:input.file||null,id:editId||crypto.randomUUID(),stamp:crypto.randomUUID()};
    if(Object.keys(printLogoMasks).length)fresh.printLogoMasks=printLogoMasks;
    if(fresh.sku==='name-necklace'){
      const stock=shopChainStockRows([...lines.filter(line=>line.id!==editId),fresh]).get(fresh.id);
      if(shopChainStockExceeded(stock))throw Object.assign(Error('chain_stock'),stock);
    }
    if(editId){const i=lines.findIndex(l=>l.id===editId);if(i<0||lines[i].stamp!==stamp||lines[i].sku!==fresh.sku||shopLineSku(lines[i])!==shopLineSku(fresh))throw Error('stale');lines[i]=fresh;return;}
    const existing=!fresh.file&&lines.find(l=>!l.file&&l.sku===fresh.sku&&shopLineSku(l)===shopLineSku(fresh)&&
      (l.product?.revision||0)===(fresh.product?.revision||0)&&l.note===fresh.note&&JSON.stringify(l.uvPlan)===JSON.stringify(fresh.uvPlan)&&JSON.stringify(l.spec)===JSON.stringify(fresh.spec));
    if(existing){if(existing.quantity+fresh.quantity>10000)throw Error('quantity');existing.quantity+=fresh.quantity;existing.stamp=fresh.stamp;}
    else lines.push(fresh);
  },expectedRevision,key,completedDraft).then(bag=>{
    if(!editId)window.dukaanShopEvent?.('bag');
    return bag;
  });
}
function shopLineTotalMinor(rates,quantity){
  return Math.round(rates.setup*100)+quantity*Math.round(rates.unit*100);
}
async function finishShopBag(order,id,requestedAt,promotion){
  const sent=new Map(order.lines.map(line=>[line.id,line.stamp]));
  const receipt={id,requestedAt,pieces:0,totalMinor:0};
  const charges=ServiceQuotes.shopSetupCharges(order.lines);
  for(const [i,line] of order.lines.entries()){
    receipt.pieces+=line.quantity;
    receipt.totalMinor+=shopLineTotalMinor(charges[i],line.quantity);
  }
  if(promotion){receipt.promotion=promotion;receipt.totalMinor=promotion.total;}
  const bag=await shopRecord('bag',current=>{
    const latest=current||shopEmptyBag('bag');
    const remaining=latest.lines.filter(line=>!sent.has(line.id)||sent.get(line.id)!==line.stamp);
    if(remaining.length!==latest.lines.length){
      latest.lines=remaining;
      latest.revision=crypto.randomUUID();
    }
    if(!latest.receipt||latest.receipt.requestedAt<=requestedAt)latest.receipt=receipt;
    return latest;
  });
  window.dispatchEvent(new Event('dukaan-bag'));
  return bag;
}
async function reviewShopCatalogueChanges(order,key='bag'){
  return changeShopBag(lines=>{
    for(const line of lines){
      if(shopLineListingState(line)!=='changed')continue;
      const current=shopListing(shopLineSku(line));
      if(current.revision){
        const product=shopListingSnapshot(current);
        line.product=line.sku==='name-necklace'?ServiceQuotes.selectedNecklaceProduct(product,line.spec):product;
      }
      else delete line.product;
      line.stamp=crypto.randomUUID();
    }
  },order.revision,key);
}
let shopReferralCode='';
function updateShopPartnerCode(value){
  shopReferralCode=String(value||'').trim().toUpperCase().slice(0,32);
  try{
    if(shopReferralCode)sessionStorage.setItem('dukaan-partner-ref',shopReferralCode);
    else sessionStorage.removeItem('dukaan-partner-ref');
  }catch{}
}
{
  const url=new URL(location.href);
  if(url.searchParams.has('ref')){
    updateShopPartnerCode(url.searchParams.get('ref'));
    url.searchParams.delete('ref');
    history.replaceState(history.state,'',url.pathname+url.search+url.hash);
  }else{
    try{updateShopPartnerCode(sessionStorage.getItem('dukaan-partner-ref'));}catch{}
  }
}
function shopPartnerField(){
  return '<label>'+studioText('Partner code (optional)','رمز الشريك (اختياري)')+'<input name="partnerCode" dir="ltr" maxlength="32" autocapitalize="characters" spellcheck="false" value="'+esc(shopReferralCode)+'"></label>';
}
async function postShopOrder(order,contact,language){
  const data=new FormData();
  for(const k of ['name','email','details'])data.set(k,(contact[k]||'').trim());
  const code=String(contact.partnerCode||'').trim().toUpperCase();
  if(code)data.set('partnerCode',code);
  data.set('service','storefront');data.set('language',language);data.set('requestKey',order.revision);
  data.set('offerStamp',contact.offerStamp||'');
  if(DukaanOffers.code())data.set('offerCode',DukaanOffers.code());
  const quoteScope={lines:order.lines.map(line=>{
    const payload=shopLinePayload(line);
    if(payload.product)payload.product={sku:payload.product.sku,revision:payload.product.revision};
    return payload;
  })};
  if(order.giftBox){
    const plan=ServiceQuotes.giftPackingPlan(order.lines,order.giftBox.message,order.giftBox.layout);
    quoteScope.giftBox={...order.giftBox,size:order.giftBox.size||'small',layout:ServiceQuotes.giftPackingLayout(plan)};
  }
  data.set('design',JSON.stringify({kind:'shop',serviceCode:'storefront',quoteScope}));
  order.lines.forEach((line,i)=>{if(line.file)data.set('art-'+i,line.file,ServiceQuotes.shopAttachment(line));});
  const response=await fetch('/api/enquiries',{method:'POST',body:data});
  if(response.status===400||response.status===409){
    const error=await response.json().catch(()=>null);
    if(error?.reason==='offer_changed'){
      await DukaanOffers.refresh().catch(()=>{});
      throw Error('offer_changed');
    }
    if(['partner_code','partner_changed','partner_locked'].includes(error?.reason))throw Error(error.reason);
    if(['catalogue_changed','chain_stock','coming_soon','availability_changed'].includes(error?.reason)){
      try{await ensureShopCatalogue(true);}catch{throw Error('catalogue');}
      throw Object.assign(Error(error.reason),{available:error.available,requested:error.requested});
    }
  }
  if(!response.ok)throw Error('send');
  const {id,promotion}=await response.json();
  if(typeof id!=='string'||!/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(id))throw Error('send');
  return {id,promotion};
}
function shopFailure(e){
  const t=studioText;
  if(e?.message==='offer_changed')return t('The offer or eligibility changed. Check the updated total before submitting again.','تغيّر العرض أو شروط الاستحقاق. راجع الإجمالي الجديد قبل الإرسال مجددًا.');
  if(e?.message==='partner_code')return t('This partner code is unavailable. Check the code or clear it to continue.','رمز الشريك غير متاح. تحقّق من الرمز أو امسحه للمتابعة.');
  if(e?.message==='partner_changed')return t('The partner terms just changed. Submit your request again to use the current terms.','تغيّرت شروط الشريك للتو. أعد إرسال الطلب لتطبيق الشروط الحالية.');
  if(e?.message==='partner_locked')return t('This request already has a referral recorded. Use the original partner code to retrieve its reference.','سُجّلت إحالة لهذا الطلب بالفعل. استخدم رمز الشريك الأصلي لاسترجاع رقم الطلب.');
  if(e?.message==='catalogue')return t('The catalogue could not be refreshed. Please try again.','تعذّر تحديث الكتالوج. يرجى المحاولة مجدداً.');
  if(e?.message==='coming_soon')return shopCatalogueNotice('coming_soon');
  if(e?.message==='availability_changed')return t('Availability changed. Review your bag before sending.','تغيّر التوافر. راجع سلّتك قبل الإرسال.');
  if(e?.message==='unavailable')return t('This item is currently unavailable in the shop.','هذه القطعة غير متوفرة في المتجر حالياً.');
  if(e?.message==='chain_stock')return Number.isSafeInteger(e.available)&&Number.isSafeInteger(e.requested)?shopChainStockMessage(e):t('Chain availability changed. Check the available quantity or choose another chain.','تغيّر مخزون السلاسل. راجع الكمية المتاحة أو اختر سلسلة أخرى.');
  if(e?.message==='catalogue_changed')return t('The catalogue has changed. Review the marked items before requesting your quote.','تغيّر الكتالوج. راجع القطع المحدّدة قبل طلب عرض السعر.');
  return ({count:t('A bag can hold up to 25 different designs.','تتّسع السلّة لما يصل إلى ٢٥ تصميماً مختلفاً.'),bytes:t('The artwork in one bag can total up to 20 MB.','يمكن أن يبلغ مجموع ملفات السلّة ٢٠ ميغابايت.'),quantity:t('Use a quantity from 1 to 10,000 per design.','حدّد كمية من ١ إلى ١٠٬٠٠٠ لكل تصميم.'),stale:t('This bag item changed. Reopen it from the bag.','تغيّرت هذه القطعة. افتحها مجدداً من السلّة.'),design:t('Check the design and artwork before continuing.','راجع التصميم وملفه قبل المتابعة.')}[e?.message])||t('Could not save on this device. Please try again.','تعذّر الحفظ على هذا الجهاز. حاول مجدداً.');
}
const shopNumber=v=>new Intl.NumberFormat(lang==='ar'?'ar-QA-u-nu-arab':'en-GB',{maximumFractionDigits:1}).format(v);
const shopMoney=v=>new Intl.NumberFormat(lang==='ar'?'ar-QA-u-nu-arab':'en-QA',{style:'currency',currency:'QAR',maximumFractionDigits:2,minimumFractionDigits:0}).format(v);
const shopPair=pair=>pair[lang==='ar'?1:0];
const shopDigits=v=>String(v).trim().replace(/[٠-٩]/g,c=>String(c.charCodeAt(0)-1632)).replace(/[۰-۹]/g,c=>String(c.charCodeAt(0)-1776));
const shopCount=(v,max=10000)=>/^\d+$/.test(shopDigits(v))&&Number(shopDigits(v))>=1&&Number(shopDigits(v))<=max?Number(shopDigits(v)):null;
function shopOption(options,current){return Object.entries(options).map(([k,v])=>`<option value="${esc(k)}" ${k===current?'selected':''}>${esc(shopPair(v))}</option>`).join('');}

async function refreshShopBadge(){
  const badges=document.querySelectorAll('[data-shop-badge]');if(!badges.length)return;
  try{const bag=await getShopBag(),n=bag.lines.reduce((total,line)=>total+line.quantity,0);
    for(const badge of badges)if(badge.isConnected)badge.textContent=n?(badge.closest('.quick-nav')?shopNumber(n):' ('+shopNumber(n)+')'):'';}catch{}
}
window.addEventListener('dukaan-bag',refreshShopBadge);
window.addEventListener('focus',refreshShopBadge);
