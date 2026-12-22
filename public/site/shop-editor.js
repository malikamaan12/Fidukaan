const shopStudioSessions=new Map();
const shopDraftFields={
  gifts:['quantity','material','colour','finish','message','textSize','placement','ink'],
  jewellery:['quantity','name','material','metal','finish','latinFont','arabicFont','chainStyle','chainLength','pendantSize','neckEntry','neckCm','chainChoiceReady'],
  print:['shape','settings','side','qrScans','qrDrafts','tab','view','slice'],
  decor:['quantity','spec']
};
function shopDraftData(group,state){
  const data=Object.fromEntries(shopDraftFields[group].map(field=>[field,state[field]]));
  if(group==='jewellery')data.view=['neck','whole'].includes(state.view)?state.view:'pendant';
  return data;
}
function newShopDraft(key,group,sku,line,saved){
  const state=shopBuilderState(sku,line);
  const compatible=saved?.version===1&&saved.template===sku&&saved.stamp===(line?.stamp||null)&&saved.data;
  if(compatible){
    for(const field of shopDraftFields[group])if(Object.hasOwn(saved.data,field))state[field]=saved.data[field];
    if(group==='print')state.shape=ServiceQuotes.restorePrintShape(state.shape)||ServiceQuotes.defaultShape(ServiceQuotes.shopItems[sku].code);
    if(group==='jewellery')state.view=['neck','whole'].includes(saved.data.view)?saved.data.view:'pendant';
  }
  if(group==='gifts')state.artFile=compatible?saved.file:line?.file||null;
  const session={state,template:sku,stamp:line?.stamp,revision:saved?.revision,last:JSON.stringify(shopDraftData(group,state)),
    file:state.artFile||null,writing:Promise.resolve(),saved:Boolean(compatible),failed:false,sequence:0,notify:()=>{}};
  session.capture=(retry=false)=>{
    const json=JSON.stringify(shopDraftData(group,state)),file=state.artFile||null;
    if(json===session.last&&file===session.file&&!(retry&&session.failed))return session.writing;
    session.last=json;session.file=file;session.failed=false;
    const sequence=++session.sequence;session.notify('saving');
    const record={version:1,template:sku,stamp:line?.stamp||null,data:JSON.parse(json),file,revision:crypto.randomUUID()};
    session.writing=session.writing.then(async()=>{
      try{
        await shopRecord(key,previous=>{
          if(previous?.revision!==session.revision)throw Error('draft_changed');
          return record;
        });
        session.revision=record.revision;session.saved=true;
        if(sequence===session.sequence)session.notify('saved');
      }catch(error){if(sequence===session.sequence){session.failed=true;session.notify(error.message==='draft_changed'?'changed':'failed');}}
    });
    return session.writing;
  };
  return session;
}
function shopDesignPath(sku,id,destination='bag'){
  const product=shopListing(sku),key=encodeURIComponent(product?.sku||sku),suffix=id?'/'+encodeURIComponent(id):'';
  if(product?.printDetails?.quoteOnly)return '#/help/'+encodeURIComponent(ServiceQuotes.productSlug(product.sku));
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
function studioBagButton(){
  return '<button type="button" class="gift-submit" data-studio-bag>'+studioText('Add to quote bag','أضف إلى سلّة عرض السعر')+'</button>';
}
async function addStudioDesign(product,spec,raw,file=null){
  if(!product)throw Error('unavailable');
  const quantity=shopCount(raw);
  if(!quantity)throw Error('quantity');
  return saveShopLine(shopListingLine(product,{quantity,note:'',spec,file}));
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
      for(const [side,logo] of [['front',state.shape.logo],['back',state.shape.back?.logo]]){
        const mask=line.printLogoMasks?.[side];
        if(logo&&mask&&Q.hasEditableLogo({...logo,mask}))logo.mask=mask;
      }
      for(const k of ['units','scale','axis','layer','infill','support','plateGap'])if(plan[k]!=null)q[k]=plan[k];
      Object.assign(q,{material:spec.material,finish:spec.finish,colour:spec.previewColour||q.colour,item:spec.item,designNote:spec.designNote||''});
      state.qrScans={...plan.qrScans};
    }
    return state;
  }
  return {quantity,spec:structuredClone(line?.spec||Q.decorDefaults(sku))};
}
function mountPrintLogoRecovery(host,state,line,destination,missing){
  const t=studioText,back=shopDestinationPath(destination),title=shopDestinationLabel(destination);
  const original=line.file instanceof Blob?URL.createObjectURL(line.file):'';
  const panels=missing.map(([side,face])=>{
    const label=side==='front'?t('Front logo','شعار الوجه الأمامي'):t('Back logo','شعار الوجه الخلفي');
    return `<fieldset class="print-restore-side" data-restore-side="${side}"><legend>${label}</legend>
      <label>${t('Choose the artwork for','اختر ملف التصميم للشعار')} <bdi dir="auto">${esc(face.logo.name)}</bdi>
      <input type="file" required accept=".png,.jpg,.jpeg,.webp,.svg"></label>
      <label><input type="checkbox"> ${t('Remove this logo from my edited design','أزل هذا الشعار من النسخة المعدّلة')}</label></fieldset>`;
  }).join('');
  host.innerHTML=`<main class="shop-shell"><div>${studioNavigation(back,title)}</div><div class="shop-wrap print-restore">
    <a class="shop-crumb" href="${back}">${title}</a><h1>${t('Edit a saved print','تعديل قطعة مطبوعة محفوظة')}</h1>
    <p>${t('This earlier design has the logo built into its STL. To edit the outline, choose the logo file again. You can request the saved print as it is.','يتضمّن ملف STL المحفوظ لهذا التصميم السابق الشعار. لتعديل محيط الشعار، اختر ملفه مرة أخرى. يمكنك أيضاً طلب القطعة بتصميمها المحفوظ.')}</p>
    ${original?`<a class="shop-inline" href="${original}" download="${esc(line.spec.designFile)}">${t('Download saved STL','تنزيل ملف STL المحفوظ')}</a>`:''}
    <form>${panels}<button class="shop-btn" type="submit">${t('Continue editing','متابعة التعديل')}</button><p class="shop-status" role="status"></p></form></div></main>`;
  host.querySelector('#language').onclick=toggleStudioLanguage;
  const form=host.querySelector('form'),status=form.querySelector('[role=status]');
  const fields=Array.from(form.querySelectorAll('fieldset'));
  for(const field of fields){
    const remove=field.querySelector('[type=checkbox]'),input=field.querySelector('[type=file]');
    remove.onchange=()=>{input.disabled=remove.checked;input.required=!remove.checked;};
  }
  let active=true,reading=false;
  form.onsubmit=async event=>{
    event.preventDefault();if(reading||!form.reportValidity())return;
    reading=true;form.inert=true;status.textContent=t('Preparing artwork…','جارٍ تجهيز التصميم…');
    try{
      const next=structuredClone(state.shape);
      for(const field of fields){
        const face=field.dataset.restoreSide==='front'?next:next.back;
        if(field.querySelector('[type=checkbox]').checked){delete face.logo;continue;}
        const api=await import('./interactive/viewer.js');
        const {name,pw,ph,mask}=await api.readLogoArtwork(field.querySelector('[type=file]').files[0]);
        Object.assign(face.logo,{name,pw,ph,mask});
      }
      if(active){state.shape=next;state.qrScans={};render();}
    }catch(error){if(active)status.textContent=printLogoMessage(error.message);}
    finally{reading=false;form.inert=false;}
  };
  return ()=>{active=false;if(original)URL.revokeObjectURL(original);};
}
function mountShopDesigner(host,listingSku,id,destination='bag'){
  if(shopListing(listingSku)?.template==='catalogue-print')return mountCataloguePrintDesigner(host,listingSku,id,destination);
  const Q=ServiceQuotes,product=shopListing(listingSku),sku=product.template,p=Q.shopItems[sku],t=studioText;
  const key=['product-draft',destination,encodeURIComponent(product.sku),id||'new'].join('/');
  const backPath=shopDestinationPath(destination),backLabel=shopDestinationLabel(destination);
  let alive=true,dispose=()=>{},pending=false,session,draftReady=false,completed=false;
  function capture(){if(draftReady&&!completed)session.capture();}
  function draftStatus(status){
    if(!alive)return;
    const label=host.querySelector('[data-shop-draft-status]');if(!label)return;
    const text=status==='saving'?t('Saving draft…','جارٍ حفظ المسودة…'):status==='saved'?t('Draft saved on this device','تم حفظ المسودة على هذا الجهاز'):
      status==='changed'?t('A newer draft was saved in another tab. Reopen this editor to load it.','حُفظت مسودة أحدث في علامة تبويب أخرى. أعد فتح المحرّر لاستعادتها.'):
      t('Draft could not be saved on this device. Keep this page open and try again.','تعذّر حفظ المسودة على هذا الجهاز. أبقِ الصفحة مفتوحة وحاول مجدداً.');
    if(label.dataset.state===status)return;
    label.textContent=text;
    if(status==='failed'){
      const retry=document.createElement('button');retry.type='button';retry.className='shop-inline';
      retry.textContent=t('Retry saving draft','أعد محاولة حفظ المسودة');retry.onclick=()=>session.capture(true);label.append(' ',retry);
    }
    label.dataset.state=status;
  }
  async function start(){
    const stored=id||sku==='name-necklace'?await getShopBag(destination):null;
    const line=id?stored.lines.find(l=>l.id===id&&l.sku===sku&&shopLineSku(l)===product.sku):null;
    if(!alive)return;
    if(id&&!line)throw Error('stale');
    session=shopStudioSessions.get(key);
    const fresh=!session||session.template!==sku||session.stamp!==line?.stamp;
    if(fresh){
      if(session?.state.artUrl)URL.revokeObjectURL(session.state.artUrl);
      const saved=await shopRecord(key).catch(()=>null);
      if(!alive)return;
      session=newShopDraft(key,p.group,sku,line,saved);shopStudioSessions.set(key,session);
    }
    session.notify=draftStatus;
    const state=session.state;
    if(line&&p.group==='print'){
      const missing=[['front',state.shape],['back',state.shape.back]].filter(([,face])=>face?.logo&&!Q.hasEditableLogo(face.logo));
      if(missing.length){dispose=mountPrintLogoRecovery(host,state,line,destination,missing);return;}
    }
    const otherChains=lines=>lines.filter(l=>l.sku==='name-necklace'&&l.id!==id);
    const shop={sku,product,state,editing:Boolean(id),saveDraft:capture,otherChainLines:otherChains(stored?.lines||[]),
      async refreshChainLines(){const latest=await getShopBag(destination);if(alive)shop.otherChainLines=otherChains(latest.lines);},
      navigation:()=>studioNavigation(backPath,backLabel),
      back:()=>`<a class="shop-studio-back" href="${destination==='box'?boxPath:'#/shop/'+encodeURIComponent(product.sku)}">${destination==='box'?backLabel:esc(shopPair(product.name))} <span aria-hidden="true">↗</span></a>`,
      action:()=>shopSaveLabel(destination,id),
      priceMarkup:()=>`<div class="shop-editor-price"><small>${t('Sample total including setup','السعر التقديري شاملاً التجهيز')}</small><strong data-shop-price>—</strong></div><p class="shop-editor-status" data-shop-issue role="status"></p>`,
      price(spec,raw){
        const el=host.querySelector('[data-shop-price]');if(!el)return;
        const qty=shopCount(raw);if(!qty){el.textContent='—';return;}
        const r=Q.shopLineRates(shopListingLine(product,{quantity:qty,spec}));el.textContent=shopMoney(shopLineTotalMinor(r,qty)/100);
      },
      issue(error){const el=host.querySelector('[data-shop-issue]');if(el)el.textContent=shopFailure(typeof error==='string'?Error(error):error);},
      async save(spec,raw,file,quotedProduct=product){
        if(pending||!alive)return;const qty=shopCount(raw);if(!qty){shop.issue('quantity');return;}
        pending=true;host.setAttribute('aria-busy','true');
        try{
          await session.capture(true);
          await saveShopLine(shopListingLine(quotedProduct,{quantity:qty,note:line?.note||'',spec,file}),id,line?.stamp,destination,undefined,{key,revision:session.revision});
          completed=true;
          shopStudioSessions.delete(key);
          if(alive){if(destination==='box')boxReviewOnReturn=true;location.hash=backPath;}
        }catch(err){if(alive)shop.issue(err);}
        finally{pending=false;if(alive)host.removeAttribute('aria-busy');}
      }
    };
    if(p.group==='gifts'){
      host.innerHTML=giftBuilderPage(shop);dispose=bindGiftBuilder(shop);
      if(fresh&&state.artFile)setGiftLogo(state.artFile,state);
    }else if(p.group==='jewellery'){
      host.innerHTML=jewelleryPage(shop);dispose=bindJewelleryBuilder(shop);
    }else if(p.group==='print'){
      const previous=pmState;pmState=state;
      try{host.innerHTML=printStudioPage(shop);const release=mountPrintBuilder(host.querySelector('[data-print-maker]'),shop);dispose=()=>{try{release();}finally{pmState=previous;}};}
      catch(e){pmState=previous;throw e;}
    }else{
      host.innerHTML=shopDecorPage(shop);bindShopDecor(host,shop);
    }
    const issue=host.querySelector('[data-shop-issue]');
    if(issue){const label=document.createElement('small');label.className='shop-draft-status';label.dataset.shopDraftStatus='';label.setAttribute('role','status');issue.before(label);}
    draftReady=true;if(session.saved)draftStatus('saved');
    const language=host.querySelector('#language');
    language.onclick=toggleStudioLanguage;
    refreshShopBadge();
  }
  start().catch(err=>{if(!alive)return;host.innerHTML=`<main class="shop-shell">${studioNavigation(backPath,backLabel)}<div class="shop-wrap"><p role="status">${esc(shopFailure(err))}</p><a class="shop-btn" href="${backPath}">${backLabel}</a></div></main>`;const language=host.querySelector('#language');if(language)language.onclick=toggleStudioLanguage;});
  return ()=>{
    alive=false;dispose();capture();draftReady=false;
    if(!session)return;
    session.writing.then(()=>{
      if(session.notify!==draftStatus || session.failed&&!completed)return;
      if(session.state.artUrl){URL.revokeObjectURL(session.state.artUrl);session.state.artUrl='';}
      if(shopStudioSessions.get(key)===session)shopStudioSessions.delete(key);
    });
  };
}
