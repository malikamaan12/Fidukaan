// Rebuild the submitted product from its specification. Try-on photos and camera frames stay in the designer.
function previewableDesign(brief) {
  const s=brief?.scope;
  return brief?.service==='gifts' && (s.item==='name-necklace' || (['gift-box','keychain','acrylic'].includes(s.item) && s.colour));
}
function designPreview(brief,locale) {
  if (!previewableDesign(brief)) return '';
  const s=brief.scope,ar=locale==='ar',kind=s.item==='name-necklace'?'necklace':'gift';
  const wording=s.inscription||s.message||s.designFile||ServiceQuotes.fieldsFor('gifts',s).item.options[s.item][ar?1:0];
  return `<div class="production-preview" data-design-preview="${kind}"><div class="gift-surface" role="group" tabindex="0"
    aria-label="${ar?'معاينة تصميمك، استخدم مفاتيح الأسهم للتدوير':'Your design preview, use the arrow keys to rotate'}">
    <span class="proof-lettering" dir="auto">${esc(wording)}</span></div><div class="proof-controls" data-view-controls hidden>
      <button type="button" data-turn="left" aria-label="${ar?'تدوير لليسار':'Rotate left'}">↶</button>
      <button type="button" data-turn="front">${ar?'الواجهة الأمامية':'Front view'}</button>
      <button type="button" data-turn="right" aria-label="${ar?'تدوير لليمين':'Rotate right'}">↷</button></div></div>`;
}
function mountDesignPreview(host,s,locale,loadArtwork) {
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
