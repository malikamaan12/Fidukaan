// Rebuild the submitted product from its specification. Try-on photos and camera frames stay in the designer.
function previewableDesign(brief) {
  const s=brief?.scope;
  if(brief?.service==='3d-printing')return !!s?.printPlan && !!s.designFile;
  return brief?.service==='gifts' && (s.item==='name-necklace' || (['gift-box','keychain','acrylic'].includes(s.item) && s.colour));
}
function designPreview(brief,locale) {
  if (!previewableDesign(brief)) return '';
  const s=brief.scope,ar=locale==='ar';
  if(brief.service==='3d-printing'){
    const flip=s.printPlan.shape?.kind==='keytag'?`<button type="button" data-print-flip>${ar?'اقلب للوجه الخلفي':'Flip to back'}</button>`:'';
    return `<div class="production-preview" data-design-preview="print"><div class="gift-surface" role="group" tabindex="0" aria-label="${ar?'معاينة نموذج الطباعة، اسحب للتدوير':'Print model preview, drag to rotate'}"><span class="proof-lettering" dir="auto">${esc(s.designFile)}</span></div><div class="proof-controls" data-view-controls hidden>
      ${flip}<button type="button" data-turn="left">${ar?'تدوير لليسار':'Rotate left'}</button><button type="button" data-turn="front">${ar?'إعادة ضبط':'Reset view'}</button><button type="button" data-turn="right">${ar?'تدوير لليمين':'Rotate right'}</button><button type="button" data-print-stl>${ar?'تنزيل STL بالمليمتر':'Download STL in mm'}</button></div></div>`;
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
function mountDesignPreview(host,s,locale,loadArtwork) {
  if(host.dataset.designPreview==='print')return mountPrintProof(host,s,locale,loadArtwork);
  let dead=false,viewer,url;
  delete host.dataset.renderer;delete host.dataset.modelName;
  host.querySelector('[data-view-controls]').hidden=true;
  host.querySelector('.proof-lettering').textContent=s.inscription||s.message||s.designFile||ServiceQuotes.fieldsFor('gifts',s).item.options[s.item][locale==='ar'?1:0];
  async function show() {
    if (s.item==='name-necklace') {
      const {mountJewelleryStudio}=await import('./interactive/jewellery.js');
      if (dead) return;
      viewer=mountJewelleryStudio(host,{name:s.inscription,view:'pendant',metal:s.metalColour,finish:s.finish,
        chainLength:s.chainLength,pendantSize:s.pendantSize,neckCm:s.neckCircumference},s.inscription);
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
  show().catch(()=>{ /* Keep the submitted lettering or file name visible when the preview is unavailable. */ });
  return ()=>{if(dead) return;dead=true;viewer?.dispose();if(url) URL.revokeObjectURL(url);};
}

function mountPrintProof(host,scope,locale,loadFile){
  const controller=new AbortController(),surface=host.querySelector('.gift-surface'),buttons=host.querySelector('[data-view-controls]');
  let stage;
  async function draw(){
    const [engine,blob]=await Promise.all([import('./interactive/viewer.js'),loadFile()]);
    if(!blob||controller.signal.aborted)return;
    const source=await engine.inspectFile(new File([blob],scope.designFile),controller.signal);
    if(controller.signal.aborted)return;
    const plan={...scope.printPlan,mesh:source.mesh},metrics=ServiceQuotes.printMetrics(plan,scope.material);
    const points=engine.preparePrintVertices(source.vertices,plan.axis,ServiceQuotes.unitMM[plan.units]*plan.scale/100);
    stage=engine.printStage(surface);stage.model(points,metrics.dims,ServiceQuotes.printProfiles[scope.material].bed,true,source.vertices,plan.shape,plan.axis);
    stage.style({colour:scope.previewColour||'terracotta',finish:scope.finish});
    host.dataset.renderer=surface.dataset.renderer;buttons.hidden=false;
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
  return ()=>{controller.abort();buttons.onclick=null;stage?.dispose();};
}
