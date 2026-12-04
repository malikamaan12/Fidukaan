/* Dukaan's custom print studio. The editable design stays in this browser until its enquiry is sent. */
const pmText=(en,ar)=>lang==='ar'?ar:en;
const pmLabel=pair=>pair[lang==='ar'?1:0];
const pmNum=(v,places=2)=>new Intl.NumberFormat(lang==='ar'?'ar-QA-u-nu-arab':'en-GB',{maximumFractionDigits:places}).format(v);
const pmMoney=value=>new Intl.NumberFormat(lang==='ar'?'ar-QA-u-nu-arab':'en-QA',{style:'currency',currency:'QAR'}).format(value);
const pmShapes=()=>ServiceQuotes.printShapes;
const newPrintState=()=>({mode:'design',shape:null,upload:null,loaded:null,key:'',settings:null,view:'solid',slice:50,tab:'design',side:'front',poseFace:null,past:[],future:[],logoJobs:{},logoIssues:{},qrScans:{},qrDrafts:{}});
let pmState=newPrintState();
const pmDefaults={material:'pla',finish:'raw',colour:'terracotta',layer:.2,infill:15,support:'auto',axis:'z',scale:100,units:'mm',quantity:1,plateGap:4,item:'prototype',designNote:''};
function initPrintMaker(){
  if(pmState.shape)return;
  let saved={};try{saved=JSON.parse(localStorage.getItem('dukaan-print-maker-v1')||'{}')||{};}catch{}
  pmState.shape=ServiceQuotes.restorePrintShape(saved.shape)||ServiceQuotes.defaultShape('organiser');
  pmState.side=pmState.shape.kind==='keytag'&&saved.side==='back'?'back':'front';
  for(const side of ['front','back']){
    if(typeof saved.qrScans?.[side]==='string'&&/^qr1-[a-f0-9]{8}$/.test(saved.qrScans[side]))pmState.qrScans[side]=saved.qrScans[side];
    if(pmState.shape.kind==='keytag'&&typeof saved.qrDrafts?.[side]==='string')pmState.qrDrafts[side]=saved.qrDrafts[side].slice(0,512);
  }
  pmState.poseFace=pmState.side==='back'?'back':null;
  const q={...pmDefaults},s=saved.settings||{};
  const fields=ServiceQuotes.fieldsFor('3d-printing');
  for(const [key,options] of Object.entries({material:ServiceQuotes.printProfiles,finish:{raw:1,sanded:1,painted:1},colour:fields.previewColour.options,axis:ServiceQuotes.printAxes,support:ServiceQuotes.printSupports,item:fields.item.options}))
    if(Object.hasOwn(options,s[key]))q[key]=s[key];
  if(ServiceQuotes.printProfiles[q.material].layers.includes(s.layer))q.layer=s.layer;
  q.infill=q.material==='resin'?100:[15,30,60,100].includes(s.infill)?s.infill:15;
  if(Number.isInteger(s.quantity)&&s.quantity>=1&&s.quantity<=100000)q.quantity=s.quantity;
  if(Number.isFinite(s.scale)&&s.scale>=1&&s.scale<=500)q.scale=s.scale;
  if(ServiceQuotes.printGaps.includes(s.plateGap))q.plateGap=s.plateGap;
  if(typeof s.designNote==='string')q.designNote=s.designNote.slice(0,1200);
  pmState.settings=q;
}
function rememberPrintMaker(){
  if(pmState.shop){pmState.saveDraft?.();return;}
  if(pmState.mode==='design'&&!pmState.shop)try{localStorage.setItem('dukaan-print-maker-v1',JSON.stringify({shape:pmState.shape,side:pmState.side,settings:pmState.settings,qrScans:pmState.qrScans,qrDrafts:pmState.qrDrafts}));}catch{}
}
function printStudioPage(shop){
  initPrintMaker();
  const t=pmText,button=(key,en,ar)=>`<button type="button" data-pm-tab="${key}">${t(en,ar)}</button>`;
  return `<main class="print-maker" data-print-maker data-edition="print">${shop?shop.navigation():studioNavigation('#/service/3d-printing',t('3D printing service','خدمة الطباعة ثلاثية الأبعاد'))}
    <div class="pm-shell"><header class="pm-intro">${shop?shop.back():''}<h1>${shop?esc(shopPair(shop.product.name)):t('3D print builder','مصمّم الطباعة ثلاثية الأبعاد')}</h1><p>${shop?t('Adjust the dimensions, material and finish of this print.','اضبط أبعاد هذه القطعة وخامتها وتشطيبها.'):t('Shape a desk accessory or upload your own model. See the size, material and sample price as you work.','صمّم قطعة لمكتبك أو ارفع نموذجك الخاص. عاين المقاس والخامة والسعر التقديري أثناء العمل.')}</p></header>
    ${workspaceNavigation([['model-canvas','3D preview','المعاينة ثلاثية الأبعاد'],['pm-edit-panels','Edit print','تعديل القطعة'],['pm-order','Price and quote','السعر وعرض السعر']])}
    <div class="pm-workspace"><div class="pm-left"><section class="pm-stage-card"><div class="pm-view-head"><div class="pm-title-side"><strong id="pm-model-name" dir="auto"></strong><span id="pm-shown-side" hidden></span></div>
    <div class="pm-segments" role="group" aria-label="${t('Model display','عرض النموذج')}">${[['solid','Solid','مجسّم'],['wire','Wireframe','شبكة'],['section','Section','مقطع']].map(([k,en,ar])=>`<button type="button" data-pm-mode="${k}" aria-pressed="false">${t(en,ar)}</button>`).join('')}</div></div>
    <div class="pm-viewport" id="model-canvas" data-lenis-prevent tabindex="0" role="group" aria-label="${t('3D model. Drag to orbit, scroll to zoom or use the left and right arrow keys.','نموذج ثلاثي الأبعاد. اسحب للتدوير ومرّر للتكبير أو استخدم سهمي اليمين واليسار.')}"></div>
    <div class="pm-view-tools"><span id="pm-view-hint">${t('Drag to orbit · Scroll to zoom','اسحب للتدوير · مرّر للتكبير')}</span><div><button type="button" class="pm-flip" id="pm-flip" hidden></button><button type="button" class="pm-mobile-logo" id="pm-edit-logo" hidden>${t('Edit logo','تعديل الشعار')}</button>${[['home','Fit','احتواء'],['top','Top','علوي'],['front','Front','أمامي']].map(([key,en,ar])=>`<button type="button" data-pm-camera="${key}">${t(en,ar)}</button>`).join('')}</div></div>
    <label class="pm-section" hidden>${t('Section height','ارتفاع المقطع')} <output id="pm-cut-height"></output><input type="range" id="pm-cut" min="1" max="99" value="${pmState.slice}"></label></section>
    <dl class="pm-readings"><div><dt>${t('Part size · W × D × H','الأبعاد · عرض × عمق × ارتفاع')}</dt><dd id="pm-dims">—</dd></div><div><dt>${t('Material / piece','الخامة لكل قطعة')}</dt><dd id="pm-mass">—</dd></div><div><dt>${t('Print time / piece','وقت طباعة القطعة')}</dt><dd id="pm-time">—</dd></div></dl>${printProjectControls()}</div>
    <section class="pm-editor" id="pm-edit-panels"><div class="pm-editor-tabs" role="group" aria-label="${t('Builder panels','أقسام المصمّم')}">${button('design','Design','التصميم')}${button('settings','Print settings','إعدادات الطباعة')}${button('checks','Model checks','فحص النموذج')}${button('plate','Build plate','منصّة الطباعة')}</div>
    <div id="pm-controls"></div>
    <div class="pm-order" id="pm-order"><div class="pm-price"><div><span>${t('Sample estimate','التكلفة التقديرية')}</span><strong id="pm-total">—</strong></div><label>${t('Quantity','الكمية')}<input id="model-quantity" type="text" inputmode="numeric" maxlength="6" value="${esc(pmState.settings.quantity)}"></label></div>
    <details class="pm-breakdown"><summary>${t('Price breakdown','تفصيل السعر')}</summary><div id="pm-price-lines"></div></details>
    <section class="pm-paper" id="pm-paper" hidden><div><h2>${t('Paper proof','معاينة ورقية')}</h2><p id="pm-paper-help"></p></div>
    <button type="button" id="pm-paper-download" aria-describedby="pm-paper-help pm-paper-status" disabled>${t('Download actual-size PDF','تنزيل PDF بالحجم الفعلي')}</button><p id="pm-paper-status" role="status"></p></section>
    <button type="button" id="model-next" class="pm-primary" disabled>${shop?shop.action():t('Review and request a quote','مراجعة التصميم وطلب عرض سعر')}</button><button type="button" id="pm-download" class="pm-download" disabled>${t('Download print STL','تنزيل نموذج STL للطباعة')}</button>
    ${shop?'<p class="shop-editor-status" data-shop-issue role="status"></p>':''}<p id="model-message" role="status"></p></div></section></div>
    <div class="pm-help"><span>${t('Need help turning an idea into a model?','هل تحتاج إلى مساعدة لتحويل فكرتك إلى نموذج؟')}</span> <a id="pm-idea" href="#/contact/3d-printing">${t('Send a design brief','أرسل وصف فكرتك')}</a></div></div>${footer()}</main>`;
}
const pmKnobLabels={
  width:['Width','العرض'],depth:['Depth','العمق'],wall:['Base thickness','سماكة القاعدة'],flutes:['Flutes','عدد التموجات'],twist:['Twist','الالتواء'],relief:['Lettering depth','عمق الحروف'],hole:['Ring hole diameter','قطر فتحة الحلقة']
};
function pmChoices(options,selected){return Object.entries(options).map(([value,pair])=>`<option value="${esc(value)}" ${String(selected)===value?'selected':''}>${esc(pmLabel(pair))}</option>`).join('');}
function pmSelect(id,label,options,value){return `<label class="pm-field">${label}<select id="${id}">${pmChoices(options,value)}</select></label>`;}
function pmSideName(side){return side==='back'?pmText('Back side','الوجه الخلفي'):pmText('Front side','الوجه الأمامي');}
function pmFace(side=pmState.side){return ServiceQuotes.printFace(pmState.shape,side);}
function pmArtworkKind(face){
  const text=!!face.text?.trim();
  const artwork=face.logo?(text?pmText('Text and logo','نص وشعار'):pmText('Logo','شعار')):(text?pmText('Text','نص'):pmText('Plain','سادة'));
  return face.qr?(text||face.logo?artwork+' + QR':'QR'):artwork;
}
function pmSideFinish(face){
  if(face.logo&&(face.text.trim()||face.qr)&&face.logo.style!==face.lettering)return 'mixed';
  return face.logo?.style||face.lettering;
}
function pmDesignControls(){
  const t=pmText,s=pmState.shape,upload=pmState.mode==='upload';
  const sources=pmState.shop?'':`<div class="pm-source" role="group" aria-label="${t('Model source','مصدر النموذج')}"><button type="button" data-pm-source="design" aria-pressed="${!upload}">${t('Create a design','إنشاء تصميم')}</button><button type="button" data-pm-source="upload" aria-pressed="${upload}">${t('Upload a model','رفع نموذج')}</button></div>`;
  if(upload)return sources+`<div id="pm-drop" class="pm-drop"><label>${t('Choose a model or drop it here','اختر نموذجاً أو اسحبه إلى هنا')}<span class="pm-browse">${t('Browse files','تصفّح الملفات')}</span><input id="model-file" type="file" accept=".stl,.obj,.glb"></label><small>${t('STL, OBJ or self-contained GLB · Up to 10 MB','‏STL أو OBJ أو GLB مضمّن بالكامل · حتى ١٠ م.ب.')}</small><small>${studioAccess.privacy()}</small></div>
    <p class="pm-file" dir="auto" id="pm-file-name">${esc(pmState.upload?.name||'')}</p><p class="pm-note">${t('Files stay on this device until you send an enquiry. Set the file units and size in Print settings.','يبقى الملف على جهازك حتى إرسال الاستفسار. حدّد وحدة الملف وحجمه في إعدادات الطباعة.')}</p>`;
  const face=pmFace(),isTag=s.kind==='keytag';
  const knob=([key,[min,max]])=>{
    const current=key==='relief'?face.relief:s[key];
    const label=s.kind==='organiser'&&key==='width'?t('Diameter','القطر'):s.kind==='organiser'&&key==='depth'?t('Height','الارتفاع'):s.kind==='organiser'&&key==='wall'?t('Wall thickness','سماكة الجدار'):pmLabel(pmKnobLabels[key]);
    const suffix=key==='flutes'?'':key==='twist'?'°':t(' mm',' مم');
    const metric=key!=='flutes'&&key!=='twist';
    const value=metric?`<span class="pm-number"><input id="pm-exact-${key}" data-mm="${key}" inputmode="decimal" aria-label="${label} (${t('mm','مم')})" maxlength="6" value="${pmNum(current)}"><small>${suffix.trim()}</small></span>`:`<output for="pm-d-${key}">${pmNum(current)}${suffix}</output>`;
    return `<div class="pm-knob"><div><label for="pm-d-${key}">${label}</label>${value}</div><input id="pm-d-${key}" data-shape-key="${key}" data-suffix="${suffix}" type="range" min="${min}" max="${max}" step="${metric ? 0.1 : 1}" value="${current}"></div>`;
  };
  const knobs=Object.entries(ServiceQuotes.printLimits[s.kind]);
  const regular=knobs.filter(([key])=>!isTag||key!=='relief').map(knob).join('');
  const lettering=s.kind==='organiser'?'':`<label class="pm-field">${t('Your text · English or Arabic','النص · بالعربية أو الإنجليزية')}<input id="pm-lettering" data-shape-key="text" dir="auto" maxlength="48" value="${esc(face.text)}"></label>${pmSelect('pm-letter-style',t('Lettering style','شكل الحروف'),ServiceQuotes.printSurfaces,face.lettering)}`;
  const logoPanel='<section class="pm-logo-panel" data-print-logo></section>';
  const sideControls=isTag?`<div class="pm-tag-art">
    <h2>${t('Design side','وجه التصميم')}</h2><div class="pm-tag-sides" role="group" aria-label="${t('Choose the side to edit','اختر الوجه للتعديل')}">
      ${['front','back'].map(side=>`<button type="button" data-pm-side="${side}" aria-pressed="${side===pmState.side}" aria-label="${pmSideName(side)}"><strong>${pmSideName(side)}</strong><small>${pmArtworkKind(pmFace(side))}</small></button>`).join('')}
    </div>${pmSelect('pm-side-finish',t('Finish for this side','تشطيب هذا الوجه'),{...ServiceQuotes.printSurfaces,mixed:['Mixed','مختلط']},pmSideFinish(face))}
    <p class="pm-face-error" role="status" hidden></p>
    <div class="pm-knobs pm-tag-text">${lettering}${knob(knobs.find(([key])=>key==='relief'))}</div>${logoPanel}<section class="pm-logo-panel pm-qr-panel" data-print-qr></section></div>
    <h2 class="pm-tag-dimensions">${t('Tag dimensions','أبعاد الميدالية')}</h2>`:(s.kind==='organiser'?'':logoPanel);
  return sources+`<div class="pm-shapes" ${pmState.shop?'hidden':''} role="group" aria-label="${t('Choose a shape','اختر الشكل')}">${Object.entries(pmShapes()).map(([id,pair])=>`<button data-shape="${id}" type="button" aria-pressed="${id===s.kind}"><i class="pm-glyph pm-glyph-${id}" aria-hidden="true"></i><span>${pmLabel(pair)}</span></button>`).join('')}</div>
    ${sideControls}<div class="pm-knobs">${isTag?'':lettering}${regular}</div><div class="pm-history"><button type="button" id="pm-undo">${t('Undo','تراجع')}</button><button type="button" id="pm-redo">${t('Redo','إعادة')}</button><small>${t('Design saved on this device','يُحفظ التصميم على هذا الجهاز')}</small></div>`;
}
function pmSettingsControls(){
  const t=pmText,q=pmState.settings,f=ServiceQuotes.fieldsFor('3d-printing'),p=ServiceQuotes.printProfiles[q.material];
  const relevant=(options,keys)=>Object.fromEntries(keys.map(k=>[k,options[k]]));
  const numbered=(values,suffix)=>Object.fromEntries(values.map(v=>[v,[String(v)+suffix[0],new Intl.NumberFormat('ar-QA-u-nu-arab',{maximumFractionDigits:3}).format(v)+suffix[1]]]));
  const pick=(key,label,opts)=>pmSelect('model-'+key,label,opts,q[key]);
  const units=pmState.mode==='upload'&&!/\.glb$/i.test(pmState.upload?.name||'');
  return `<div class="pm-fields">${pick('material',t('Material','الخامة'),relevant(f.material.options,['pla','petg','resin']))}${pick('finish',t('Finish','التشطيب'),relevant(f.finish.options,['raw','sanded','painted']))}
    ${pick('colour',t('Print colour','لون الطباعة'),f.previewColour.options)}${pick('layer',t('Layer height','سماكة الطبقة'),numbered(p.layers,[' mm',' مم']))}
    ${q.material==='resin'?'':pick('infill',t('Infill density','كثافة الحشو'),numbered([15,30,60,100],['%','٪']))}${pick('support',t('Supports','الدعامات'),ServiceQuotes.printSupports)}
    ${pick('axis',t('Build orientation','اتجاه الطباعة'),ServiceQuotes.printAxes)}${units?pick('units',t('File units','وحدة الملف'),relevant(ServiceQuotes.printUnits,['mm','cm','in'])):''}
    <label class="pm-field">${t('Scale (%)','المقياس (٪)')}<input id="model-scale" type="text" inputmode="decimal" value="${q.scale}" maxlength="10"></label>
    ${pick('item',pmLabel(f.item.label),f.item.options)}<label class="pm-field pm-full">${t('Production notes (optional)','ملاحظات الإنتاج (اختياري)')}<textarea id="model-description" maxlength="1200" dir="auto">${esc(q.designNote)}</textarea></label></div>
    <p class="pm-note">${q.material==='resin'?t('Resin uses a solid model for this estimate. The team can review hollowing and drainage.','يُحسب تقدير الراتنج لنموذج مصمت. يمكن للفريق مراجعة التجويف وفتحات التصريف.'):t('FDM uses deposited filament. Smaller layer heights add detail and print time.','تستخدم طباعة FDM خيوطاً منصهرة. تمنح الطبقات الأرق تفاصيل أدق وتزيد وقت الطباعة.')}</p>`;
}
function mountPrintBuilder(host,shop){
  const state=pmState,q=state.settings,t=pmText,$=s=>host.querySelector(s),controls=$('#pm-controls');
  if(shop)state.saveDraft=shop.saveDraft;
  let engine,stage,prepared,plan,items=[],generation=0,abort,dead=false,queued=0,fitted='',error='',validScale=true,validQuantity=true;
  let committed=JSON.stringify(state.shape),geometricKey='';
  const enDigits=value=>String(value).trim().replace(/[٠-٩]/g,c=>String(c.charCodeAt(0)-0x660)).replace(/[۰-۹]/g,c=>String(c.charCodeAt(0)-0x6f0)).replace(/[٫,]/g,'.');
  const modelKey=()=>state.mode==='design'?JSON.stringify(state.shape):state.upload;
  const mm=()=>t(' mm',' مم');
  function writeFace(patch,side=state.side){
    const back=state.shape.kind==='keytag'&&side==='back';
    const base=back?{text:'',lettering:'raised',relief:1,...state.shape.back}:state.shape;
    const next={...base,...patch};
    if(!next.logo)delete next.logo;
    if(!next.qr)delete next.qr;
    state.shape=back?{...state.shape,back:next}:next;
    rememberPrintMaker();schedule();
  }
  const logoEditor=bindPrintLogoEditor(controls,{state,engine:()=>engine,commit,refresh,face:pmFace,applyLogo(logo,side){writeFace({logo},side);}});
  const qrEditor=bindPrintQrEditor(controls,{state,engine:()=>engine,face:pmFace,writeFace,commit,refresh,
    modelReady:()=>!!(engine&&state.loaded&&state.key===modelKey()&&validScale&&!controls.querySelector('[data-mm][aria-invalid=true]')&&!logoEditor.busy())});
  let projectAction=0,projectLoading=false,projectController;
  const plate=bindPrintPlate(host,q,()=>engine,value=>{
    q.scale=value;validScale=true;rememberPrintMaker();refresh();
  });
  let paperJob=null,paperNotice=null;
  const paperTag=()=>state.mode==='design'&&state.shape.kind==='keytag';
  function currentPaper(snapshot){
    return !dead&&paperTag()&&state.shape===snapshot.shape&&state.loaded===snapshot.model&&
      q.scale===snapshot.scale&&q.colour===snapshot.colour&&lang===snapshot.locale&&!qrEditor.hasUnappliedLink();
  }
  function paperControls(ready){
    const box=$('#pm-paper'),button=$('#pm-paper-download');box.hidden=!paperTag();
    if(paperJob&&(!ready||!currentPaper(paperJob)))paperJob=null;
    if(paperNotice&&(!ready||!currentPaper(paperNotice.snapshot)))paperNotice=null;
    const pending=qrEditor.hasUnappliedLink();
    button.disabled=!paperTag()||!ready||pending||!!paperJob;
    button.setAttribute('aria-busy',String(!!paperJob));
    if(!box.hidden)$('#pm-paper-help').textContent=state.shape.qr||state.shape.back?.qr?t('Print both faces on A4 at 100%. Scan each QR code with your phone.','اطبع الوجهين على ورق A4 بالحجم الفعلي (١٠٠٪)، ثم امسح كل رمز بكاميرا هاتفك.'):t('Print both faces on A4 at 100% to check your artwork and measurements.','اطبع الوجهين على ورق A4 بالحجم الفعلي (١٠٠٪) لمراجعة التصميم والقياسات.');
    const status=$('#pm-paper-status');status.dataset.result=paperNotice?.result||'';
    status.textContent=pending?t('Apply or discard the edited link to download this design.','طبّق تعديل الرابط أو تراجع عنه لتنزيل هذا التصميم.'):paperJob?t('Preparing PDF…','جارٍ إعداد ملف PDF…'):paperNotice?.text||'';
  }
  async function exportPaper(){
    if($('#pm-paper-download').disabled||state.key!==modelKey()||!paperTag()||qrEditor.hasUnappliedLink())return;
    const snapshot={shape:state.shape,model:state.loaded,scale:q.scale,colour:q.colour,locale:lang};
    paperJob=snapshot;paperNotice=null;paperControls(true);
    try{
      const blob=await engine.keytagPaperProof(snapshot.shape,snapshot.model,snapshot);
      if(paperJob!==snapshot||!currentPaper(snapshot))return;
      engine.downloadPrintBlob(blob,'dukaan-key-tag-actual-size-'+snapshot.locale+'.pdf');
      paperNotice={snapshot,result:'ready',text:t('Your PDF is ready.','ملف PDF جاهز.')};
    }catch{
      if(paperJob===snapshot&&currentPaper(snapshot))paperNotice={snapshot,text:t('Could not create the PDF. Try the download again.','تعذّر إنشاء ملف PDF. أعد محاولة التنزيل.')};
    }finally{if(paperJob===snapshot){paperJob=null;if(!dead)refresh();}}
  }
  function notify(message){$('#model-message').textContent=message;}
  function historyButtons(){if($('#pm-undo')){$('#pm-undo').disabled=!state.past.length;$('#pm-redo').disabled=!state.future.length;}}
  function commit(side=state.side){const next=JSON.stringify(state.shape);if(next!==committed){state.past.push({shape:committed,side});if(state.past.length>36)state.past.shift();state.future=[];committed=next;}historyButtons();rememberPrintMaker();}
  function showPanel(){
    host.querySelectorAll('[data-pm-tab]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.pmTab===state.tab)));
    controls.innerHTML=state.tab==='design'?pmDesignControls():state.tab==='settings'?pmSettingsControls():state.tab==='plate'?printPlateControls():'<div id="pm-checks"></div>';
    if($('#model-scale'))$('#model-scale').setAttribute('aria-invalid',String(!validScale));
    logoEditor.render();qrEditor.render();historyButtons();checks();
  }
  function selectSide(side,animate){
    if(state.mode!=='design'||state.shape.kind!=='keytag')return;
    const changed=state.side!==side;if(changed)logoEditor.endDrag();
    state.side=side;state.poseFace=side;
    if(state.view==='section')state.view='solid';
    if(changed)showPanel();
    rememberPrintMaker();stage?.showFace(side,animate);refresh();
  }
  function faceStatus(){
    const tag=state.mode==='design'&&state.shape.kind==='keytag',flip=$('#pm-flip'),badge=$('#pm-shown-side');
    flip.hidden=!tag;badge.hidden=!tag;
    const faceView=tag&&(state.poseFace!==null||q.axis==='z');
    $('[data-pm-camera=front]').textContent=faceView?t('Edge view','عرض الحافة'):t('Front','أمامي');
    $('[data-pm-camera=top]').textContent=faceView?t('Face-on','عرض مباشر'):t('Top','علوي');
    if(!tag)return;
    badge.textContent=state.poseFace===null&&q.axis!=='z'?t('Build orientation','اتجاه الطباعة'):pmSideName(state.side);
    flip.textContent=state.side==='front'?t('Flip to back','اقلب للوجه الخلفي'):t('Flip to front','اقلب للوجه الأمامي');
    controls.querySelectorAll('[data-pm-side]').forEach(button=>{button.querySelector('small').textContent=pmArtworkKind(pmFace(button.dataset.pmSide));});
    const finish=$('#pm-side-finish');
    if(finish){
      const value=pmSideFinish(pmFace()),mixed=finish.querySelector('[value=mixed]');
      mixed.hidden=value!=='mixed';mixed.disabled=true;finish.value=value;
    }
    const issue=controls.querySelector('.pm-face-error');
    if(issue){issue.hidden=!error;issue.textContent=error;}
  }
  function checks(){
    const box=$('#pm-checks');if(!box)return;
    if(!plan){box.innerHTML='<p class="pm-note">'+t('Choose a design or add a model to inspect its mesh.','اختر تصميماً أو أضف نموذجاً لفحص شبكته.')+'</p>';return;}
    const m=ServiceQuotes.printMetrics(plan,q.material),mesh=plan.mesh,bed=ServiceQuotes.printProfiles[q.material].bed;
    const rows=[[t('Sample build volume','مساحة الطباعة النموذجية'),bed.map(v=>pmNum(v)).join(' × ')+mm()],
      [t('Triangles','المثلثات'),pmNum(mesh.triangles)],[t('Open edges','الحواف المفتوحة'),pmNum(mesh.boundary)],
      [t('Non-manifold edges','الحواف غير المنتظمة'),pmNum(mesh.nonManifold)],[t('Inconsistent edge directions','حواف متضاربة الاتجاه'),pmNum(mesh.winding)],
      [t('Degenerate faces','أوجه منعدمة المساحة'),pmNum(mesh.degenerate)],[t('Layer count','عدد الطبقات'),pmNum(m.layers)]];
    if(m.closed)rows.push([t('Enclosed volume','الحجم المحصور'),pmNum(plan.mesh.volume*(ServiceQuotes.unitMM[plan.units]*plan.scale/100)**3/1000)+t(' cm³',' سم³')]);
    const status=!m.closed?t('Mesh needs team review','الشبكة بحاجة لمراجعة الفريق'):!m.fits?t('Too large for this sample machine','يتجاوز الحجم مساحة الطابعة النموذجية'):t('Closed mesh · Fits sample machine','شبكة مغلقة · ضمن مساحة الطابعة النموذجية');
    box.innerHTML=`<h2>${status}</h2><dl class="pm-check-rows">${rows.map(([k,v])=>`<div><dt>${k}</dt><dd><bdi>${v}</bdi></dd></div>`).join('')}</dl><p class="pm-note">${t('The studio checks wall strength, support placement and tolerances before confirming a quote.','يراجع الاستوديو متانة الجدران ومواضع الدعامات وسماحات الأبعاد قبل تأكيد السعر.')}</p>`;
  }
  function style(){
    host.querySelectorAll('[data-pm-mode]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.pmMode===state.view)));
    const cutting=state.view==='section';$('.pm-section').hidden=!cutting;
    host.querySelectorAll('[data-pm-camera]').forEach(b=>b.disabled=cutting);
    $('#pm-view-hint').textContent=cutting?t('Horizontal cross-section','مقطع أفقي'):t('Drag to orbit · Scroll to zoom','اسحب للتدوير · مرّر للتكبير');
    stage?.style({mode:state.view,slice:state.slice/100,colour:q.colour,finish:q.finish});
  }
  function refresh(){
    shop?.saveDraft();
    const loaded=state.loaded,invalidSize=controls.querySelector('[data-mm][aria-invalid=true]');
    const ready=!!(engine&&stage&&loaded&&state.key===modelKey()&&validScale&&!invalidSize&&!logoEditor.busy());
    $('#pm-model-name').textContent=state.mode==='design'?pmLabel(pmShapes()[state.shape.kind]):state.upload?.name||t('Your model','نموذجك');
    plan=null;items=[];
    let m;
    if(ready){
      plan={units:q.units,scale:q.scale,axis:q.axis,layer:q.layer,infill:q.infill,support:q.support,plateGap:q.plateGap,mesh:loaded.mesh};
      if(state.mode==='design')plan.shape=ServiceQuotes.validShape(state.shape);
      const scans=qrEditor.checked();if(Object.keys(scans).length)plan.qrScans=scans;
      m=ServiceQuotes.printMetrics(plan,q.material);
      const gkey=[q.units,q.scale,q.axis,q.material].join('/');
      if(geometricKey!==gkey||prepared?.source!==loaded){
        const points=engine.preparePrintVertices(loaded.vertices,q.axis,ServiceQuotes.unitMM[q.units]*q.scale/100,m.turned);
        prepared={source:loaded,points};geometricKey=gkey;
        const fit=state.mode==='upload'?state.upload:state.shape.kind;
        stage.model(points,m.dims,ServiceQuotes.printProfiles[q.material].bed,fit!==fitted,loaded.vertices,plan.shape,q.axis,state.poseFace,m.turned);fitted=fit;
      }
      if(validQuantity)items=ServiceQuotes.suggestedQuote({service:'3d-printing',scope:{...q,printPlan:plan}}).items;
    }else if(prepared&&(state.mode==='upload'||error)){
      stage?.model(new Float32Array(),[1,1,1],[220,220,250],true);prepared=null;fitted='';
    }
    const dims=m?.dims.map(n=>pmNum(n,3)).join(' × ');
    $('#pm-dims').textContent=dims?dims+mm():'—';$('#pm-mass').textContent=m?.grams!=null?pmNum(m.grams)+t(' g',' غ'):'—';
    $('#pm-time').textContent=m?.minutes!=null?pmNum(m.minutes)+t(' min',' د'):'—';
    $('#pm-cut-height').textContent=m?pmNum(m.dims[2]*state.slice/100)+mm():'—';
    const review=m&&(!m.closed||!m.fits);
    $('#pm-total').textContent=items.length?pmMoney(items.reduce((n,it)=>n+it.price*it.quantity,0)):review?t('Team review','مراجعة الفريق'):'—';
    $('#pm-price-lines').innerHTML=items.length?items.map(it=>`<div><span>${esc(it.labels[lang])} × ${pmNum(it.quantity)}</span><strong>${pmMoney(it.price*it.quantity)}</strong></div>`).join('')+`<p>${t('Sample QAR rates. The team confirms production and delivery in the quote.','أسعار نموذجية بالريال القطري. يؤكّد الفريق تكلفة الإنتاج والتوصيل في عرض السعر.')}</p>`:`<p>${t('A sample price is available for closed models that fit the selected machine.','يتوفر سعر تقديري للنماذج المغلقة التي تقع ضمن مساحة الطابعة المختارة.')}</p>`;
    plate.render(plan,prepared,validQuantity);
    $('#pm-project-save').disabled=!ready||!validQuantity||qrEditor.hasUnappliedLink()||projectLoading;
    paperControls(ready);
    const qrIssue=qrEditor.issue();
    $('#model-next').disabled=!ready||!validQuantity||!!qrIssue;$('#pm-download').disabled=!ready;
    $('#pm-edit-logo').hidden=state.mode!=='design'||!pmFace().logo;faceStatus();
    notify(error||(logoEditor.busy()?t('Tracing your logo…','جارٍ استخراج محيط الشعار…'):invalidSize?invalidSize.dataset.error:!validScale?t('Enter a scale from 1 to 500%.','أدخل مقياساً بين ١ و٥٠٠٪.'):!validQuantity?t('Enter a whole quantity from 1 to 100,000.','أدخل عدداً صحيحاً من ١ إلى ١٠٠٬٠٠٠.'):qrIssue?qrIssue:review?(!m.closed?t('Mesh needs review. You can still send it to the studio.','تحتاج الشبكة إلى مراجعة. لا يزال بإمكانك إرسالها إلى الاستوديو.'):t('This size exceeds the sample build volume. Resize it or request team review.','يتجاوز المقاس مساحة الطباعة النموذجية. صغّر النموذج أو اطلب مراجعة الفريق.')):''));
    host.dataset.ready=String(ready);host.dataset.meshStatus=m?(m.closed?(m.fits?'fits':'oversize'):'review'):'empty';style();checks();logoEditor.draw();qrEditor.draw();
  }
  function message(code){
    const words={opposingCuts:['The two engravings meet inside the tag. Increase the base thickness, reduce a depth or move a logo.','يلتقي الحفر من الوجهين داخل الميدالية. زِد سماكة القاعدة أو خفّف عمق الحفر أو غيّر موضع الشعار.'],size:['Choose a file up to 10 MB.','اختر ملفاً لا يتجاوز ١٠ م.ب.'],type:['Choose an STL, OBJ or GLB model.','اختر نموذج STL أو OBJ أو GLB.'],embedded:['Export a self-contained GLB with embedded geometry.','صدّر ملف GLB مستقلاً يتضمن بيانات النموذج.'],complex:['The preview supports up to 200,000 triangles. Simplify the mesh and try again.','تدعم المعاينة حتى ٢٠٠٬٠٠٠ مثلث. بسّط الشبكة ثم أعد المحاولة.'],unsupported:['Export a static triangle mesh as STL, OBJ or uncompressed GLB.','صدّر شبكة مثلثات ثابتة بصيغة STL أو OBJ أو GLB غير مضغوط.'],lettering:['Enter visible lettering or clear the text field.','أدخل نصاً ظاهراً أو اترك حقل النص فارغاً.'],mesh:['This file has no readable triangle mesh. Choose another file.','تعذرت قراءة شبكة مثلثات في هذا الملف. اختر ملفاً آخر.']};
    return code?.startsWith('logo')?printLogoMessage(code):pmLabel(words[code]||words.mesh);
  }
  async function rebuild(){
    cancelAnimationFrame(queued);queued=0;
    const id=++generation,key=modelKey();abort?.abort();abort=new AbortController();error='';
    if(state.loaded&&state.key===key){if(engine)refresh();return;}
    state.loaded=null;state.key='';refresh();
    if(state.mode==='upload'&&!state.upload)return;
    notify(t('Preparing model…','جارٍ إعداد النموذج…'));
    try{
      engine=await import('./interactive/viewer.js');
      if(dead||id!==generation)return;
      if(!stage)stage=engine.printStage($('#model-canvas'));
      let data;
      if(state.mode==='design')data=await engine.buildDesign({...state.shape});
      else{
        if(!/\.(stl|obj|glb)$/i.test(state.upload.name))throw Error('type');
        if(!state.upload.size||state.upload.size>10000000)throw Error('size');
        data=await engine.inspectFile(state.upload,abort.signal);
      }
      if(dead||id!==generation)return;
      state.loaded=data;state.key=key;refresh();
    }catch(e){if(dead||id!==generation)return;error=message(e.message);refresh();}
  }
  function schedule(){paperControls(false);cancelAnimationFrame(queued);$('#model-next').disabled=true;$('#pm-download').disabled=true;queued=requestAnimationFrame(rebuild);}
  async function openProject(file){
    if(!file)return;
    const serial=++projectAction,original=modelKey(),settingsKey=JSON.stringify(q),side=state.side,notice=$('#pm-project-note');
    projectController?.abort();projectController=new AbortController();const signal=projectController.signal;
    projectLoading=true;$('#pm-project-save').disabled=true;notice.textContent=t('Opening project…','جارٍ فتح المشروع…');
    const stillHere=()=>!dead&&serial===projectAction&&original===modelKey()&&settingsKey===JSON.stringify(q)&&side===state.side;
    try{
      const api=await import('./interactive/viewer.js'),next=await api.readPrintProject(file);
      signal.throwIfAborted();
      if(shop&&(next.mode!=='design'||next.shape?.kind!==ServiceQuotes.shopItems[shop.sku].code)){notice.textContent=t('Choose a project for this product.','اختر مشروعاً لهذه القطعة.');return;}
      const model=next.mode==='design'?await api.buildDesign(next.shape):await api.inspectFile(next.file,signal);
      if(!stillHere()){if(!dead&&serial===projectAction)notice.textContent=t('The current design changed. Open the project again to load it.','تغيّر التصميم الحالي. أعد فتح ملف المشروع لتحميله.');return;}
      engine=api;if(!stage)stage=api.printStage($('#model-canvas'));
      ++generation;abort?.abort();cancelAnimationFrame(queued);queued=0;logoEditor.cancel();qrEditor.clearDrafts();
      state.mode=next.mode;state.side=next.side;state.poseFace=next.side==='back'?'back':null;
      if(next.shape)state.shape=next.shape;
      state.upload=next.file||null;state.qrScans={};state.qrDrafts={};state.logoIssues={};state.past=[];state.future=[];
      committed=JSON.stringify(state.shape);Object.assign(q,next.settings);validScale=true;validQuantity=!shop||!!shopCount(q.quantity);
      state.view='solid';state.tab='design';state.loaded=model;state.key=modelKey();geometricKey='';fitted='';error='';
      $('#model-quantity').value=q.quantity;$('#model-quantity').removeAttribute('aria-invalid');
      rememberPrintMaker();showPanel();notice.textContent=t('Project opened.','فُتح المشروع.');
    }catch{if(!dead&&serial===projectAction)notice.textContent=t('Could not open this project. Choose a Dukaan .dukaan3d file.','تعذّر فتح المشروع. اختر ملف دكان بامتداد ‎.dukaan3d.');}
    finally{if(!dead&&serial===projectAction){projectLoading=false;refresh();}}
  }
  function pickFile(file){
    if(!file)return;
    state.upload=file;q.units=/\.glb$/i.test(file.name)?'m':'mm';q.scale=100;q.axis='z';validScale=true;
    showPanel();rebuild();
  }
  function editShape(key,value){
    if(['text','lettering','relief'].includes(key)){writeFace({[key]:value});return;}
    state.shape={...state.shape,[key]:value};rememberPrintMaker();schedule();
  }
  host.addEventListener('click',event=>{
    const b=event.target.closest('button,a');if(!b)return;
    if(b.id==='pm-project-open'){$('#pm-project-file').click();return;}
    if(b.id==='pm-project-save'&&!b.disabled&&state.key===modelKey()){
      try{
        const file=engine.makePrintProject({mode:state.mode,shape:state.shape,side:state.side,settings:q,file:state.upload});
        const name=state.mode==='upload'?state.upload.name.replace(/\.[^.]+$/,''):state.shape.kind;
        engine.downloadPrintBlob(file,'dukaan-'+name+'.dukaan3d');$('#pm-project-note').textContent=t('Project file ready.','ملف المشروع جاهز.');
      }catch{$('#pm-project-note').textContent=t('The project could not be saved. Try again.','تعذّر حفظ المشروع. حاول مجدداً.');}
      return;
    }
    if(b.dataset.pmBase&&plan&&state.key===modelKey()){q.axis=b.dataset.pmBase;state.poseFace=null;rememberPrintMaker();refresh();return;}
    if((b.dataset.plateView||['pm-fit-bed','pm-set-length','pm-plate-download'].includes(b.id))&&state.key===modelKey()){plate.click(b);return;}
    if(b.id==='pm-paper-download'){exportPaper();return;}
    if(b.dataset.pmSide||b.id==='pm-flip'){
      const side=b.dataset.pmSide||(state.side==='front'?'back':'front');
      selectSide(side,true);if(b.dataset.pmSide)controls.querySelector('[data-pm-side='+side+']')?.focus({preventScroll:true});return;
    }
    if(b.dataset.pmTab){
      state.tab=b.dataset.pmTab;showPanel();
      if(state.tab==='design'&&state.mode==='design'&&state.shape.kind==='keytag'&&q.axis!=='z')selectSide(state.side,false);else refresh();
      return;
    }
    if(b.dataset.pmSource){
      if(shop)return;
      if(state.mode===b.dataset.pmSource)return;
      logoEditor.cancel();state.mode=b.dataset.pmSource;q.units=state.mode==='upload'&&/\.glb$/i.test(state.upload?.name||'')?'m':'mm';
      q.scale=100;q.axis='z';validScale=true;showPanel();rebuild();return;
    }
    if(b.dataset.shape){
      if(shop)return;
      if(state.shape.kind===b.dataset.shape)return;
      const previous=state.shape;qrEditor.clearDrafts();
      logoEditor.cancel();state.side='front';state.poseFace=null;state.shape=ServiceQuotes.defaultShape(b.dataset.shape);
      if(state.shape.kind!=='organiser'){
        state.shape.text=t('Dukaan','دكان');
        if(previous.logo)Object.assign(state.shape,{logo:previous.logo,text:previous.text,lettering:previous.lettering,relief:previous.relief});
      }
      commit();showPanel();schedule();return;
    }
    if(b.id==='pm-undo'||b.id==='pm-redo'){
      const undo=b.id==='pm-undo',from=undo?state.past:state.future,to=undo?state.future:state.past;
      if(!from.length)return;logoEditor.cancel();qrEditor.clearDrafts();
      const entry=from.pop();to.push({shape:JSON.stringify(state.shape),side:entry.side});committed=entry.shape;
      state.shape=JSON.parse(committed);state.side=state.shape.kind==='keytag'?entry.side:'front';state.poseFace=state.shape.kind==='keytag'?state.side:null;
      rememberPrintMaker();showPanel();schedule();return;
    }
    if(b.dataset.pmMode){state.view=b.dataset.pmMode;style();return;}
    if(b.id==='pm-logo-preview'||b.id==='pm-edit-logo'){
      const edit=b.id==='pm-edit-logo';if(edit&&state.tab!=='design'){state.tab='design';showPanel();}
      const target=$(edit?'#pm-logo-map':'#model-canvas');target?.scrollIntoView({block:'center'});target?.focus({preventScroll:true});return;
    }
    if(b.dataset.pmCamera){stage?.view(b.dataset.pmCamera);return;}
    if(b.id==='pm-idea'){draft=null;pendingFile=null;return;}
    if((b.id==='model-next'||b.id==='pm-download')&&plan&&state.loaded&&state.key===modelKey()){
      const name=state.mode==='design'?'dukaan-'+state.shape.kind+'.stl':state.upload.name;
      if(b.id==='pm-download'){
        engine.downloadPrintSTL(prepared.points,name);return;
      }
      if(b.disabled||qrEditor.issue())return;
      const sourceFile=state.mode==='design'?new File([engine.binarySTL(state.loaded.vertices)],name,{type:'application/octet-stream'}):state.upload;
      if(shop){
        // The bag keeps editable artwork on the device. Its quote payload contains the clean spec and the finished STL.
        const printPlan={...structuredClone(plan),shape:structuredClone(state.shape)};
        const spec={item:q.item,material:q.material,finish:q.finish,previewColour:q.colour,designNote:q.designNote,designFile:name,printPlan};
        shop.save(spec,q.quantity,sourceFile);return;
      }
      pendingFile=sourceFile;
      draft={kind:'print',serviceCode:'3d-printing',itemCode:q.item,designNote:q.designNote,filename:name,quantity:q.quantity,material:q.material,finish:q.finish,
        dimensions:ServiceQuotes.printMetrics(plan,q.material).dims.map(n=>Number(n.toFixed(3))).join(' × '),colourCode:q.colour,printPlan:structuredClone(plan)};
      location.hash='#/contact/3d-printing';
    }
  });
  function input(event){
    const el=event.target,key=el.dataset.shapeKey;
    if(el.dataset.mm){
      const id=el.dataset.mm,[min,max]=ServiceQuotes.printLimits[state.shape.kind][id],digits=enDigits(el.value),value=Number(digits);
      const valid=/^\d+(?:\.\d)?$/.test(digits)&&value>=min&&value<=max;
      el.setAttribute('aria-invalid',String(!valid));
      el.dataset.error=t('Enter a measurement from ','أدخل قياساً من ')+pmNum(min)+t(' to ',' إلى ')+pmNum(max)+mm()+'.';
      if(!valid){refresh();return;}
      $('#pm-d-'+id).value=value;editShape(id,value);if(event.type==='change')commit();return;
    }
    if(key){
      const value=key==='text'?el.value:Number(el.value);
      if(el.type==='range'){
        const exact=$('#pm-exact-'+key),output=el.closest('.pm-knob').querySelector('output');
        if(exact){exact.value=pmNum(value);exact.removeAttribute('aria-invalid');}
        if(output)output.textContent=pmNum(value)+el.dataset.suffix;
      }
      editShape(key,value);if(event.type==='change')commit();return;
    }
    if(el.id==='pm-side-finish'){
      const face=pmFace(),finish=el.value;
      if(finish==='mixed'||(face.lettering===finish&&(!face.logo||face.logo.style===finish)))return;
      const patch={lettering:finish};if(face.logo)patch.logo={...face.logo,style:finish};
      writeFace(patch);commit();$('#pm-letter-style').value=finish;
      if($('#pm-logo-style'))$('#pm-logo-style').value=finish;
      return;
    }
    if(el.id==='pm-letter-style'){editShape('lettering',el.value);commit();return;}
    if(el.id==='pm-project-file'){if(event.type==='change'){const file=el.files[0];el.value='';openProject(file);}return;}
    if(el.id==='pm-plate-select'){if(event.type==='change'){plate.select(el.value);refresh();}return;}
    if(el.id==='model-file'){if(event.type==='change')pickFile(el.files[0]);return;}
    if(el.id==='pm-cut'){state.slice=Number(el.value);refresh();return;}
    if(!el.id.startsWith('model-'))return;
    const prop=el.id.slice(6),value=el.value;
    if(prop==='quantity'||prop==='scale'){
      const digits=enDigits(value),n=Number(digits),quantity=prop==='quantity';
      const good=(quantity?/^\d+$/:/^\d+(?:\.\d{1,6})?$/).test(digits)&&n>=1&&n<=(quantity?(shop?10000:100000):500);
      if(quantity)validQuantity=good;else validScale=good;
      el.setAttribute('aria-invalid',String(!good));if(good)q[prop]=n;
    }else if(prop==='axis'){q.axis=value;state.poseFace=null;}
    else if(prop==='description')q.designNote=value;
    else if(prop==='material'){
      if(q.material===value)return;
      q.material=value;q.layer=ServiceQuotes.printProfiles[value].layers[1];q.infill=value==='resin'?100:15;showPanel();
    }else if(Object.hasOwn(q,prop))q[prop]=['layer','infill','plateGap'].includes(prop)?Number(value):value;
    rememberPrintMaker();refresh();
  }
  host.addEventListener('input',input);host.addEventListener('change',input);
  for(const ev of ['dragover','drop'])host.addEventListener(ev,e=>{if(e.target.closest('#pm-drop')){e.preventDefault();if(ev==='drop')pickFile(e.dataTransfer.files[0]);}});
  showPanel();
  import('./interactive/viewer.js').then(api=>{if(dead)return;engine=api;stage=api.printStage($('#model-canvas'));rebuild();}).catch(()=>{if(!dead)notify(t('The viewer could not start. Reload to try again.','تعذّر تشغيل العارض. أعد تحميل الصفحة للمحاولة مجدداً.'));});
  return ()=>{dead=true;projectController?.abort();plate.dispose();logoEditor.dispose();qrEditor.dispose();++generation;cancelAnimationFrame(queued);abort?.abort();if(committed!==JSON.stringify(state.shape))commit();stage?.dispose();};
}
