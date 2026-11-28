const shopStudioSessions=new Map();
function shopDesignPath(sku,id,destination='bag'){
  const product=shopListing(sku),key=encodeURIComponent(product?.sku||sku),suffix=id?'/'+encodeURIComponent(id):'';
  if(destination==='box')return boxPath+'/design/'+key+suffix;
  if(product?.group==='uv')return uvPath(key,id);
  return '#/shop/'+key+'/customise'+suffix;
}
function shopGiftSpec(s){
  const spec={item:s.product,material:s.material,colour:s.colour,finish:s.finish};
  if(s.message.trim()){spec.message=s.message.trim();spec.textSize=s.textSize;if(['matte','gloss'].includes(s.finish))spec.ink=s.ink;}
  if(spec.message||s.artFile)spec.placement=s.placement;
  if(s.artFile)spec.designFile=s.artFile.name;
  return spec;
}
function shopNecklaceSpec(s){
  return {item:'name-necklace',inscription:s.name.trim(),material:s.material,finish:s.finish,metalColour:s.metal,
    latinFont:s.latinFont,arabicFont:s.arabicFont,chainStyle:s.chainStyle,
    chainLength:String(s.chainLength),pendantSize:String(s.pendantSize),...(s.neckCm!=null?{neckCircumference:s.neckCm}:{})};
}
function shopBuilderState(sku,line){
  const Q=ServiceQuotes,p=Q.shopItems[sku],spec=line?.spec||{},quantity=line?.quantity||1;
  if(p.group==='gifts'){
    const state={...giftDefault(),product:p.code,material:Object.keys(Q.giftMaterials(p.code))[0],quantity};
    for(const k of ['material','colour','finish','message','textSize','placement','ink'])if(spec[k]!=null)state[k]=spec[k];
    return state;
  }
  if(p.group==='jewellery'){
    const s={...jewelleryDefault(),quantity};
    if(line?.spec)Object.assign(s,{name:spec.inscription,material:spec.material,finish:spec.finish,metal:spec.metalColour,
      latinFont:spec.latinFont??s.latinFont,arabicFont:spec.arabicFont??s.arabicFont,chainStyle:spec.chainStyle??s.chainStyle,
      chainLength:spec.chainLength,pendantSize:spec.pendantSize,neckCm:spec.neckCircumference??null,neckEntry:String(spec.neckCircumference??'')});
    return s;
  }
  if(p.group==='print'){
    const q={...pmDefaults,quantity},plan=spec.printPlan;
    const state={...newPrintState(),shop:true,settings:q,shape:plan?structuredClone(plan.shape):Q.defaultShape(p.code)};
    if(plan){
      for(const k of ['units','scale','axis','layer','infill','support','plateGap'])if(plan[k]!=null)q[k]=plan[k];
      Object.assign(q,{material:spec.material,finish:spec.finish,colour:spec.previewColour||q.colour,item:spec.item,designNote:spec.designNote||''});
      state.qrScans={...plan.qrScans};
    }
    return state;
  }
  return {quantity,spec:structuredClone(line?.spec||Q.decorDefaults(sku))};
}
function mountShopDesigner(host,listingSku,id,destination='bag'){
  const Q=ServiceQuotes,product=shopListing(listingSku),sku=product.template,p=Q.shopItems[sku],key=shopDesignPath(product.sku,id,destination),t=studioText;
  const backPath=shopDestinationPath(destination),backLabel=shopDestinationLabel(destination);
  let alive=true,dispose=()=>{},pending=false,releaseLogo=null;
  async function start(){
    const stored=id||sku==='name-necklace'?await getShopBag(destination):null;
    const line=id?stored.lines.find(l=>l.id===id&&l.sku===sku&&shopLineSku(l)===product.sku):null;
    if(!alive)return;
    if(id&&!line)throw Error('stale');
    let session=shopStudioSessions.get(key);
    const fresh=!session||session.template!==sku||session.stamp!==line?.stamp;
    if(fresh){
      if(session?.state.artUrl)URL.revokeObjectURL(session.state.artUrl);
      session={state:shopBuilderState(sku,line),template:sku,stamp:line?.stamp};shopStudioSessions.set(key,session);
    }
    const state=session.state;
    const otherChains=lines=>lines.filter(l=>l.sku==='name-necklace'&&l.id!==id);
    const shop={sku,product,state,editing:Boolean(id),otherChainLines:otherChains(stored?.lines||[]),
      async refreshChainLines(){const latest=await getShopBag(destination);if(alive)shop.otherChainLines=otherChains(latest.lines);},
      navigation:()=>studioNavigation(backPath,backLabel),
      back:()=>`<a class="shop-studio-back" href="${destination==='box'?boxPath:'#/shop/'+encodeURIComponent(product.sku)}">${destination==='box'?backLabel:esc(shopPair(product.name))} <span aria-hidden="true">↗</span></a>`,
      action:()=>shopSaveLabel(destination,id),
      priceMarkup:()=>`<div class="shop-editor-price"><small>${t('Sample total including setup','السعر التقديري شاملاً التجهيز')}</small><strong data-shop-price>—</strong></div><p class="shop-editor-status" data-shop-issue role="status"></p>`,
      price(spec,raw){
        const el=host.querySelector('[data-shop-price]');if(!el)return;
        const qty=shopCount(raw);if(!qty){el.textContent='—';return;}
        const r=Q.shopLineRates(shopListingLine(product,{quantity:qty,spec}));el.textContent=shopMoney((Math.round(r.setup*100)+Math.round(r.unit*100)*qty)/100);
      },
      issue(error){const el=host.querySelector('[data-shop-issue]');if(el)el.textContent=shopFailure(typeof error==='string'?Error(error):error);},
      async save(spec,raw,file,quotedProduct=product){
        if(pending||!alive)return;const qty=shopCount(raw);if(!qty){shop.issue('quantity');return;}
        pending=true;host.setAttribute('aria-busy','true');
        try{
          await saveShopLine(shopListingLine(quotedProduct,{quantity:qty,note:line?.note||'',spec,file}),id,line?.stamp,destination);if(destination==='bag')shopConfirmation='';
          if(state.artUrl)releaseLogo=state.artUrl;
          shopStudioSessions.delete(key);
          if(alive){if(destination==='box')boxReviewOnReturn=true;location.hash=backPath;}
        }catch(err){if(alive)shop.issue(err);}
        finally{pending=false;if(alive)host.removeAttribute('aria-busy');}
      }
    };
    if(p.group==='gifts'){
      host.innerHTML=giftBuilderPage(shop);dispose=bindGiftBuilder(shop);
      if(fresh&&line?.file)setGiftLogo(line.file,state);
    }else if(p.group==='jewellery'){
      host.innerHTML=jewelleryPage(shop);dispose=bindJewelleryBuilder(shop);
    }else if(p.group==='print'){
      const previous=pmState;pmState=state;
      try{host.innerHTML=printStudioPage(shop);const release=mountPrintBuilder(host.querySelector('[data-print-maker]'),shop);dispose=()=>{try{release();}finally{pmState=previous;}};}
      catch(e){pmState=previous;throw e;}
    }else{
      host.innerHTML=shopDecorPage(shop);bindShopDecor(host,shop);
    }
    const language=host.querySelector('#language');
    language.onclick=toggleStudioLanguage;
    refreshShopBadge();
  }
  start().catch(err=>{if(!alive)return;host.innerHTML=`<main class="shop-shell">${studioNavigation(backPath,backLabel)}<div class="shop-wrap"><p role="status">${esc(shopFailure(err))}</p><a class="shop-btn" href="${backPath}">${backLabel}</a></div></main>`;const language=host.querySelector('#language');if(language)language.onclick=toggleStudioLanguage;});
  return ()=>{alive=false;dispose();if(releaseLogo)URL.revokeObjectURL(releaseLogo);};
}
