const shopStudioSessions=new Map();
function shopDesignPath(sku,id){
  if(ServiceQuotes.isUV(sku))return uvPath(sku,id);
  return '#/shop/'+sku+'/customise'+(id?'/'+id:'');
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
function mountShopDesigner(host,sku,id){
  const Q=ServiceQuotes,p=Q.shopItems[sku],key=shopDesignPath(sku,id),t=studioText;
  let alive=true,dispose=()=>{},pending=false,releaseLogo=null;
  async function start(){
    const line=id?(await getShopBag()).lines.find(l=>l.id===id&&l.sku===sku):null;
    if(!alive)return;
    if(id&&!line)throw Error('stale');
    let session=shopStudioSessions.get(key);
    const fresh=!session||session.stamp!==line?.stamp;
    if(fresh){
      if(session?.state.artUrl)URL.revokeObjectURL(session.state.artUrl);
      session={state:shopBuilderState(sku,line),stamp:line?.stamp};shopStudioSessions.set(key,session);
    }
    const state=session.state;
    const shop={sku,state,
      navigation:()=>studioNavigation('#/shop/bag',t('Quote bag','سلّة عرض السعر')),
      back:()=>`<a class="shop-studio-back" href="#/shop/${sku}">${esc(shopPair(p.name))} <span aria-hidden="true">↗</span></a>`,
      action:()=>id?t('Save changes to bag','حفظ التعديلات في السلّة'):t('Add design to quote bag','أضف التصميم إلى سلّة عرض السعر'),
      priceMarkup:()=>`<div class="shop-editor-price"><small>${t('Sample total including setup','السعر التقديري شاملاً التجهيز')}</small><strong data-shop-price>—</strong></div><p class="shop-editor-status" data-shop-issue role="status"></p>`,
      price(spec,raw){
        const el=host.querySelector('[data-shop-price]');if(!el)return;
        const qty=shopCount(raw);if(!qty){el.textContent='—';return;}
        const r=Q.shopLineRates({sku,quantity:qty,spec});el.textContent=shopMoney((Math.round(r.setup*100)+Math.round(r.unit*100)*qty)/100);
      },
      issue(code){const el=host.querySelector('[data-shop-issue]');if(el)el.textContent=shopFailure(Error(code));},
      async save(spec,raw,file){
        if(pending||!alive)return;const qty=shopCount(raw);if(!qty){shop.issue('quantity');return;}
        pending=true;host.setAttribute('aria-busy','true');
        try{
          await saveShopLine({sku,quantity:qty,note:line?.note||'',spec,file},id,line?.stamp);shopConfirmation='';
          if(state.artUrl)releaseLogo=state.artUrl;
          shopStudioSessions.delete(key);if(alive)location.hash='#/shop/bag';
        }catch(err){if(alive)shop.issue(err.message);}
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
    language.onclick=()=>{lang=lang==='ar'?'en':'ar';localStorage.setItem('studio-lang',lang);render();};
    refreshShopBadge();
  }
  start().catch(err=>{if(!alive)return;host.innerHTML=`<main class="shop-shell">${studioNavigation('#/shop/bag',t('Quote bag','سلّة عرض السعر'))}<div class="shop-wrap"><p role="status">${esc(shopFailure(err))}</p><a class="shop-btn" href="#/shop/bag">${t('Return to bag','العودة إلى السلّة')}</a></div></main>`;const language=host.querySelector('#language');if(language)language.onclick=()=>{lang=lang==='ar'?'en':'ar';localStorage.setItem('studio-lang',lang);render();};});
  return ()=>{alive=false;dispose();if(releaseLogo)URL.revokeObjectURL(releaseLogo);};
}
