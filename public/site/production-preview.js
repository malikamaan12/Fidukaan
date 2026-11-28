// Rebuild the submitted product from its specification. Try-on photos and camera frames stay in the designer.
function shopProofMarkup(scope,locale){
  const ar=locale==='ar',i=ar?1:0;
  return `<section class="shop-order-proof" data-design-preview="shop">${scope.giftBox?packingPreviewMarkup(locale,false):''}<label class="shop-proof-pick">${ar?'قطعة من هذا الطلب':'Item in this quote'}<select data-shop-proof-line>${scope.lines.map((l,index)=>`<option value="${index}">${(index+1).toLocaleString(ar?'ar-QA-u-nu-arab':'en-GB')}. ${esc(shopLineProduct(l).name[i])}</option>`).join('')}</select></label><div data-shop-proof-body></div></section>`;
}
function mountShopProof(host,scope,locale,loadArtwork){
  const ar=locale==='ar',i=ar?1:0,Q=ServiceQuotes,select=host.querySelector('[data-shop-proof-line]'),body=host.querySelector('[data-shop-proof-body]');
  const boxPanel=host.querySelector('[data-packing-panel]');
  const packed=boxPanel?mountPackingPreview(boxPanel,locale,{loadArtwork}):null;
  if(packed)packed.update(scope.lines,scope.giftBox);
  let release=()=>{},revision=0;
  function choose(){
    release();release=()=>{};const current=++revision,index=Number(select.value),l=scope.lines[index],p=shopLineProduct(l),brief=Q.shopLineBrief(l);
    if(brief&&l.product)brief.scope={...brief.scope,product:l.product};
    const name=Q.shopAttachment(l),load=()=>loadArtwork(index);
    let preview='';
    if(l.spec?.decor)preview='<canvas width="800" height="620" class="shop-decor-proof" data-shop-decor role="img"></canvas>';
    else if(brief)preview=designPreview(brief,locale);
    if(!preview)preview=`<img src="${esc(shopListingImage(p))}" alt="${esc(p.name[i])}">`;
    body.innerHTML=`<div class="shop-proof-asset">${preview}${name&&!l.uvPlan?`<button type="button" data-shop-source>${ar?'نزّل ملف التصميم الأصلي':'Download original design'} · <bdi>${esc(name)}</bdi></button><p role="status"></p>`:''}</div>`;
    if(l.spec?.decor)drawDecorPiece(body.querySelector('[data-shop-decor]'),l.sku,l.spec,locale,p);
    const nested=body.querySelector('[data-design-preview]');if(nested)release=mountDesignPreview(nested,brief.scope,locale,load,brief.necklaceProduct);
    const original=body.querySelector('[data-shop-source]');
    if(original)original.onclick=async()=>{
      original.disabled=true;try{const bytes=await load();if(current===revision&&bytes?.size)uvDownload(bytes,name);else if(current===revision)throw Error('file');}
      catch{if(current===revision)original.nextElementSibling.textContent=ar?'تعذّر تنزيل الملف. حاول مجدداً.':'The file could not be downloaded. Try again.';}
      finally{if(current===revision)original.disabled=false;}
    };
    host.dataset.renderer='shop';
  }
  select.onchange=choose;choose();return ()=>{++revision;packed?.dispose();release();};
}

function previewableDesign(brief) {
  const s=brief?.scope;
  if(brief?.service==='uv-printing')return !!s?.uvPlan;
  if(brief?.service==='storefront')return !!s?.lines?.length;
  if(brief?.service==='3d-printing')return !!s?.printPlan && !!s.designFile;
  return brief?.service==='gifts' && (s.item==='name-necklace' || (['gift-box','keychain','acrylic'].includes(s.item) && s.colour));
}
function designPreview(brief,locale) {
  if (!previewableDesign(brief)) return '';
  const s=brief.scope,ar=locale==='ar';
  if(brief.service==='storefront'&&(s.giftBox||s.lines.some(l=>!l.uvPlan)))return shopProofMarkup(s,locale);
  if(brief.service==='uv-printing'||brief.service==='storefront')return uvProofMarkup(s,locale);
  if(brief.service==='3d-printing'){
    const flip=s.printPlan.shape?.kind==='keytag'?`<button type="button" data-print-flip>${ar?'اقلب للوجه الخلفي':'Flip to back'}</button>`:'';
    const batch=s.printPlan.plateGap!==undefined&&s.quantity>1?`<div class="proof-batch" data-proof-batch hidden><button type="button" data-proof-toggle aria-expanded="false">${ar?'منصّات هذا الطلب':'Build plates for this order'}</button><div data-proof-panel hidden>
      <label>${ar?'الدفعة':'Build'} <select data-proof-plate></select></label><canvas data-proof-map role="img"></canvas><button type="button" data-proof-stl>${ar?'تنزيل منصّة الطباعة بصيغة STL':'Download build plate STL'}</button><p data-proof-note role="status"></p></div></div>`:'';
    return `<div class="production-preview" data-design-preview="print"><div class="gift-surface" role="group" tabindex="0" aria-label="${ar?'معاينة نموذج الطباعة، اسحب للتدوير':'Print model preview, drag to rotate'}"><span class="proof-lettering" dir="auto">${esc(s.designFile)}</span></div><div class="proof-controls" data-view-controls hidden>
      ${flip}<button type="button" data-turn="left">${ar?'تدوير لليسار':'Rotate left'}</button><button type="button" data-turn="front">${ar?'إعادة ضبط':'Reset view'}</button><button type="button" data-turn="right">${ar?'تدوير لليمين':'Rotate right'}</button><button type="button" data-print-stl>${ar?'تنزيل STL بالمليمتر' : 'Download STL in mm'}</button></div>${batch}</div>`;
  }
  const kind=s.item==='name-necklace'?'necklace':'gift';
  const wording=s.inscription||s.message||s.designFile||ServiceQuotes.fieldsFor('gifts',s).item.options[s.item][ar?1:0];
  return `<div class="production-preview" data-design-preview="${kind}"><div class="gift-surface" role="group" tabindex="0"
    aria-label="${ar?'معاينة تصميمك، استخدم مفاتيح الأسهم للتدوير':'Your design preview, use the arrow keys to rotate'}">
    <span class="proof-lettering" dir="auto">${esc(wording)}</span></div><div class="proof-controls" data-view-controls hidden>
      <button type="button" data-turn="left" aria-label="${ar?'تدوير لليسار':'Rotate left'}">↶</button>
      <button type="button" data-turn="front">${ar?'الواجهة الأمامية':'Front view'}</button>
      <button type="button" data-turn="right" aria-label="${ar?'تدوير لليمين':'Rotate right'}">↷</button></div></div>`;
}
function mountDesignPreview(host,s,locale,loadArtwork,necklaceProduct=s.product) {
  if(host.dataset.designPreview==='shop')return mountShopProof(host,s,locale,loadArtwork);
  if(host.dataset.designPreview==='uv')return mountUVProof(host,s,locale,loadArtwork);
  if(host.dataset.designPreview==='print')return mountPrintProof(host,s,locale,loadArtwork);
  let dead=false,viewer,url,reference,referencePanel,referenceObserver,modelNote,frameButton;
  delete host.dataset.renderer;delete host.dataset.modelName;
  host.querySelector('[data-view-controls]').hidden=true;
  const lettering=host.querySelector('.proof-lettering');
  const options=necklaceProduct?.necklaceOptions;
  const option=options?.chainStyle?.[s.chainStyle],ar=locale==='ar';
  const necklaceState=s.item==='name-necklace'?{name:s.inscription,view:'pendant',metal:s.metalColour,finish:s.finish,
    latinFont:s.latinFont,arabicFont:s.arabicFont,chainStyle:s.chainStyle,necklaceOptions:options,
    chainLength:s.chainLength,pendantSize:s.pendantSize,neckCm:s.neckCircumference}:null;
  if (necklaceState) {
    ServiceQuotes.registerNecklaceFonts(options);
    lettering.style.fontFamily=ServiceQuotes.necklaceFontFamily(s.latinFont,s.arabicFont,options);
  }
  if(option?.photoKey){
    referencePanel=document.createElement('details');referencePanel.className='chain-proof-media';
    const title=document.createElement('summary'),body=document.createElement('div');
    title.textContent=ar?'اسمك على صورة السلسلة':'Your name on the chain photograph';
    referencePanel.append(title,body);host.append(referencePanel);
    referencePanel.ontoggle=()=>{
      if(dead || !referencePanel.open || reference)return;
      reference=DukaanChainPhoto.create(body,{...necklaceState,photoKey:option.photoKey,photoFit:option.photoFit,locale,
        alt:(ar?'صورة السلسلة':'Chain photograph')+' · '+option.label[ar?1:0]});
    };
    referencePanel.open=!option.modelKey;
  }
  if(option?.modelKey){
    frameButton=document.createElement('button');frameButton.type='button';
    frameButton.textContent=ar?'القلادة كاملة':'Full necklace';
    frameButton.onclick=()=>{
      necklaceState.view=necklaceState.view==='whole'?'pendant':'whole';
      frameButton.textContent=necklaceState.view==='whole'?(ar?'التعليقة':'Pendant'):(ar?'القلادة كاملة':'Full necklace');
      viewer?.update();
    };
    host.querySelector('[data-view-controls]').append(frameButton);
    modelNote=document.createElement('p');modelNote.className='chain-proof-model-note';modelNote.hidden=true;modelNote.setAttribute('role','status');
    host.append(modelNote);
    referenceObserver=new MutationObserver(()=>{
      const phase=host.dataset.chainModel;
      modelNote.hidden=phase!=='error' && phase!=='loading';
      if(!modelNote.hidden)modelNote.textContent=phase==='error'?(ar?'تعذّر عرض نموذج السلسلة المرفوع.':'The uploaded chain model could not be displayed.'):
        (ar?'جارٍ تحميل نموذج السلسلة…':'Loading the chain model…');
    });
    referenceObserver.observe(host,{attributes:true,attributeFilter:['data-chain-model']});
  }
  lettering.textContent=s.inscription||s.message||s.designFile||ServiceQuotes.fieldsFor('gifts',s).item.options[s.item][locale==='ar'?1:0];
  async function show() {
    if (s.item==='name-necklace') {
      const {mountJewelleryStudio}=await import('./interactive/jewellery.js');
      if (dead) return;
      viewer=mountJewelleryStudio(host,necklaceState,s.inscription);
    } else {
      let artImage;
      if (s.designFile) {
        if (!loadArtwork || !/\.(png|jpe?g|webp)$/i.test(s.designFile)) return;
        const blob=await loadArtwork();
        if (dead||!blob) return;
        url=URL.createObjectURL(blob);artImage=new Image();artImage.src=url;await artImage.decode();
      }
      const {mountGiftStudio}=await import('./interactive/gift.js');
      if (dead) return;
      viewer=mountGiftStudio(host,{product:s.item,colour:s.colour,finish:s.finish,message:s.message||'',ink:s.ink||'dark',
        textSize:s.textSize||'medium',placement:s.placement||'center',artImage,sampleLettering:false},locale);
    }
    host.querySelector('[data-view-controls]').hidden=false;
  }
  show().catch(()=>{
    if(dead || !modelNote)return;
    modelNote.hidden=false;modelNote.textContent=ar?'العرض ثلاثي الأبعاد غير متاح على هذا الجهاز.':'3D viewing is unavailable on this device.';
    if(referencePanel)referencePanel.open=true;
  });
  return ()=>{if(dead)return;dead=true;referenceObserver?.disconnect();reference?.dispose();referencePanel?.remove();
    modelNote?.remove();frameButton?.remove();viewer?.dispose();if(url)URL.revokeObjectURL(url);};
}

function mountPrintProof(host,scope,locale,loadFile){
  const controller=new AbortController(),surface=host.querySelector('.gift-surface'),buttons=host.querySelector('[data-view-controls]');
  let stage,observer;
  async function draw(){
    const [engine,blob]=await Promise.all([import('./interactive/viewer.js'),loadFile()]);
    if(!blob||controller.signal.aborted)return;
    const source=await engine.inspectFile(new File([blob],scope.designFile),controller.signal);
    if(controller.signal.aborted)return;
    const plan={...scope.printPlan,mesh:source.mesh},metrics=ServiceQuotes.printMetrics(plan,scope.material);
    const points=engine.preparePrintVertices(source.vertices,plan.axis,ServiceQuotes.unitMM[plan.units]*plan.scale/100,metrics.turned);
    stage=engine.printStage(surface);stage.model(points,metrics.dims,ServiceQuotes.printProfiles[scope.material].bed,true,source.vertices,plan.shape,plan.axis,null,metrics.turned);
    stage.style({colour:scope.previewColour||'terracotta',finish:scope.finish});
    host.dataset.renderer=surface.dataset.renderer;buttons.hidden=false;
    const batch=host.querySelector('[data-proof-batch]');
    const layout=batch&&metrics.closed&&ServiceQuotes.planPlate(metrics.dims,ServiceQuotes.printProfiles[scope.material].bed,scope.quantity,plan.plateGap);
    if(layout){
      const ar=locale==='ar',select=batch.querySelector('select'),map=batch.querySelector('canvas'),save=batch.querySelector('[data-proof-stl]'),note=batch.querySelector('[data-proof-note]');
      const n=(number)=>new Intl.NumberFormat(ar?'ar-QA-u-nu-arab':'en-GB').format(number);
      for(const last of (layout.builds>1?[false,true]:[false])){
        select.add(new Option((ar?'الدفعة ':'Build ')+n(last?layout.builds:1)+' · '+n(last?layout.last:layout.first)+(ar?' قطعة':' pcs'),last?'last':'first'));
      }
      select.disabled=layout.builds===1;batch.hidden=false;
      const paint=()=>{
        if(batch.querySelector('[data-proof-panel]').hidden||controller.signal.aborted)return;
        const last=select.value==='last',copies=last?layout.last:layout.first;
        engine.drawPlate(map,points,layout,last);map.setAttribute('aria-label',(ar?'منظر علوي للمنصّة، ':'Top view of the plate, ')+n(copies)+(ar?' قطعة':' pieces'));
        save.disabled=copies*plan.mesh.triangles>engine.plateTriangleLimit;
        note.textContent=save.disabled?(ar?'يتجاوز حجم هذه المنصّة حد التصدير. استخدم ملف القطعة المفردة والتباعد الموضّح.':'This plate exceeds the export limit. Use the single STL and the specified spacing.'):'';
      };
      const toggle=batch.querySelector('[data-proof-toggle]'),panel=batch.querySelector('[data-proof-panel]');
      toggle.onclick=()=>{panel.hidden=!panel.hidden;toggle.setAttribute('aria-expanded',String(!panel.hidden));paint();};select.onchange=paint;
      if(globalThis.ResizeObserver){observer=new ResizeObserver(paint);observer.observe(batch);}
      save.onclick=()=>{const last=select.value==='last';try{engine.downloadPrintBlob(engine.plateSTL(points,layout,last),'dukaan-build-'+(last?layout.builds:1)+'-mm.stl');}
        catch{note.textContent=ar?'تعذّر تصدير المنصّة. أعد المحاولة.':'Could not export the plate. Try again.';}};
    }
    let shown='front';
    const flip=buttons.querySelector('[data-print-flip]');
    function sideLabel(){
      if(flip)flip.textContent=shown==='front'?(locale==='ar'?'اقلب للوجه الخلفي':'Flip to back'):(locale==='ar'?'اقلب للوجه الأمامي':'Flip to front');
    }
    buttons.onclick=event=>{
      if(flip&&event.target.closest('[data-print-flip]')){
        shown=shown==='front'?'back':'front';stage.showFace(shown,true);sideLabel();return;
      }
      if(event.target.closest('[data-print-stl]')){
        engine.downloadPrintSTL(points,scope.designFile);return;
      }
      const side=event.target.closest('[data-turn]')?.dataset.turn;
      if(side==='front'){shown='front';stage.showFace(null,false);sideLabel();}else if(side)stage.nudge(side==='left'?-.35:.35);
    };
  }
  draw().catch(()=>{if(!controller.signal.aborted)surface.textContent=locale==='ar'?'تعذرت المعاينة. يمكنك تنزيل الملف الأصلي.':'Preview unavailable. You can download the source model.';});
  return ()=>{controller.abort();observer?.disconnect();buttons.onclick=null;stage?.dispose();};
}
