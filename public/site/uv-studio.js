const uvSessions=new Map();
function uvPath(sku,id){
  const listing=shopListing(sku)||shopListingForTemplate(sku)||(sku==='acrylic-plaque'&&shopListings().find(p=>p.group==='uv'));
  const key=listing?.group==='uv'?listing.sku:!shopCatalogueReady()&&ServiceQuotes.isUV(sku)?sku:null;
  return key?'#/service/uv-printing/studio/'+encodeURIComponent(key)+(id?'/'+encodeURIComponent(id):''):'#/shop/collection/uv';
}
function uvSurfaceFeature(){
  const t=studioText;
  return `<section class="uv-feature"><div><h2>${t('Ink you can feel.','حبر يمكنك أن تلمسه.')}</h2><p>${t('See how the same artwork changes on clear acrylic, brushed metal and wood. Move the light across spot gloss and raised details in the print studio.','اكتشف كيف يتغيّر الرسم نفسه على الأكريليك الشفاف والمعدن المصقول والخشب. حرّك الضوء في الاستوديو لمعاينة اللمعان الموضعي والتفاصيل البارزة.')}</p><a class="shop-btn" href="${uvPath('acrylic-plaque')}">${t('Design a UV print','صمّم قطعة مطبوعة بتقنية UV')}</a> <a class="shop-inline" href="#/shop/collection/uv">${t('Shop UV products','تسوّق مطبوعات UV')}</a></div><img src="shop-media/uv-collection.webp" alt="${t('Illustrative print finishes on a plaque, card, coaster and tumbler','نماذج توضيحية لتشطيبات الطباعة على لوحة وبطاقة وقاعدة كوب وكوب سفر')}" loading="lazy"></section>`;
}
function uvSampleProducts(){
  const t=studioText;
  const preferred=['acrylic-plaque','travel-tumbler','transfer-decal'].map(shopListingForTemplate).filter(Boolean);
  const samples=[...new Set([...preferred,...shopListings().filter(p=>ServiceQuotes.catalogueCollections(p).includes('uv'))])].slice(0,3);
  if(!samples.length)return '';
  return `<section class="uv-samples shop-shell"><div class="shop-wrap"><h2>${t('Explore the print formats','استكشف أشكال الطباعة')}</h2><div class="shop-grid">${samples.map(p=>shopCard(p.sku)).join('')}</div><a class="shop-inline" href="#/shop/collection/uv">${t('View the full UV collection','اعرض مجموعة مطبوعات UV كاملة')} ↗</a></div></section>`;
}
function uvStudioPage(destination='bag'){
  const t=studioText,inBox=destination==='box';
  return `<main class="uv-page shop-shell" data-edition="uv" data-uv-studio ${inBox?'data-box-uv':''}>${studioNavigation(shopDestinationPath(destination),shopDestinationLabel(destination))}<div class="shop-wrap"><a class="shop-crumb" href="${inBox?boxPath:'#/shop/collection/uv'}">${inBox?shopDestinationLabel('box'):t('UV collection','مجموعة UV')}</a>
    <header class="uv-head"><h1>${t('UV print studio','استوديو طباعة UV')}</h1><p>${t('Choose a surface, place your artwork and move the light to inspect the finish.','اختر السطح وضع تصميمك وحرّك الضوء لمعاينة التشطيب.')}</p></header>${uvWorkspaceBar()}<nav class="uv-steps" aria-label="${t('Studio sections','أقسام الاستوديو')}">${[['#uv-canvas','Preview','المعاينة'],['#uv-product','Surface','السطح'],['#uv-layers','Layers','الطبقات'],['#uv-ink','Ink and finish','الحبر والتشطيب'],['.uv-preflight','Review and quote','المراجعة والتسعير']].map(([s,en,ar])=>`<button type="button" data-uv-jump="${s}">${t(en,ar)}</button>`).join('')}</nav><div class="uv-work"><section class="uv-stage"><div class="uv-stage-top"><h2 id="uv-title"></h2><span id="uv-method"></span></div>
    <canvas width="900" height="610" id="uv-canvas" tabindex="0" aria-label="${t('Live UV print preview. Drag or use arrow keys to rotate the product or move a layer in Edit layout.','معاينة طباعة UV مباشرة. اسحب أو استخدم الأسهم لتدوير القطعة أو تحريك الطبقة في محرّر المخطّط.')}"></canvas>
    <div class="uv-viewtabs" role="group" aria-label="${t('Proof view','نوع المعاينة')}">${[['object','Product','القطعة'],['macro','Close-up','تفاصيل'],['layout','Edit layout','تحرير المخطّط'],['flat','Flat artwork','الرسم المسطّح'],['white','White layer','الطبقة البيضاء'],['finish','Varnish layer','طبقة الورنيش']].map(([v,en,ar])=>`<button type="button" data-uv-view="${v}">${t(en,ar)}</button>`).join('')}</div>
    ${uvBoardControls()}<div id="uv-lighting" class="uv-stage-tools"><label>${t('Light angle','زاوية الضوء')}<input id="uv-light" type="range" min="-175" max="175" value="35"></label><label>${t('Rotate product','تدوير القطعة')}<input id="uv-turn" type="range" min="-180" max="180" value="0"></label></div><button type="button" class="uv-layer-save" id="uv-layer-save" hidden>${t('Download this print layer · 300 ppi PNG','نزّل طبقة الطباعة هذه · PNG بدقّة ٣٠٠ بكسل/بوصة')}</button><p class="uv-caption" id="uv-caption"></p></section>
    <section class="uv-editor" id="uv-editor" aria-busy="true"></section></div></div>${footer()}</main>`;
}
function mountUVStudio(host,slug,editId){
  const t=studioText,Q=ServiceQuotes,$=sel=>host.querySelector(sel);
  const destination=host.hasAttribute('data-box-uv')?'box':'bag',inBox=destination==='box',backPath=shopDestinationPath(destination);
  const product=slug?shopListing(slug):shopListingForTemplate('acrylic-plaque')||shopListings().find(p=>p.group==='uv');
  if(product?.group!=='uv'){
    $('.shop-wrap').innerHTML=`<h1>${t('Product unavailable','المنتج غير متاح')}</h1><a class="shop-btn" href="#/shop/collection/uv">${t('Shop UV products','تسوّق مطبوعات UV')}</a>`;
    return ()=>{};
  }
  const editor=$('#uv-editor'),canvas=$('#uv-canvas'),renderer=makeUVRenderer();
  const draftKey=sku=>(inBox?'box-design/':'design/')+sku;
  const requested=product.template,sessionKey=editId?destination+'/'+editId:draftKey(product.sku);
  let session,image={files:{},images:{}},plan,qty=1,mode='object',light=35,turn=0,loading=true,dead=false,generation=0,frame=0,validQuantity=true,busy=false;
  let drag,changed=false,issue='',stamp=null,selected='base',board=null,guides=true,uploadKey=null,scan='',lastEdit='',lastEditAt=0;
  let past=[],future=[],fontKey='',draftTimer,writeRevision=0,exporting=false;
  const snapshot=()=>({plan:structuredClone(plan),files:{...image.files},qty});
  const currentLayer=()=>plan.layers?.find(l=>String(l.id)===selected);
  const state=()=>({plan:structuredClone(plan),files:{...image.files},qty,stamp,note:session?.note||''});
  function history(key,force=false){
    const now=performance.now();if(force||lastEdit!==key||now-lastEditAt>850){past.push(snapshot());if(past.length>20)past.shift();}
    future=[];lastEdit=key;lastEditAt=now;
  }
  function updated(){changed=true;scan='';issue='';saveDraft();update();}
  function saveLabel(message){if(!dead)$('#uv-saved').textContent=message;}
  async function persistDraft(){
    clearTimeout(draftTimer);if(!plan||!session||!changed||editId)return;
    const next=state(),rev=++writeRevision;
    try{await shopRecord(sessionKey,()=>next);if(rev===writeRevision)saveLabel(t('Saved on this device','محفوظ على هذا الجهاز'));}
    catch{if(rev===writeRevision)saveLabel(t('Device storage unavailable. Save an editable project.','تخزين الجهاز غير متاح. نزّل نسخة قابلة للتعديل.'));}
  }
  async function restore(value){
    const token=++generation;loading=true;const files=value.files||{},images={};
    try{for(const ref of Q.uvOriginals(value.plan))if(files[ref.key])images[ref.key]=await uvDecode(files[ref.key]);
      if(dead||token!==generation)return;
      plan=structuredClone(value.plan);qty=value.qty;validQuantity=true;image={files:{...files},images};if(!['base','letter'].includes(selected)&&!currentLayer())selected='base';
      productControls();updated();
    }finally{if(!dead&&token===generation){loading=false;update();}}
  }
  async function undo(redo){
    const from=redo?future:past,to=redo?past:future;if(!from.length||loading||busy)return;
    to.push(snapshot());const value=from.pop();lastEdit='';await restore(value);
  }
  const label=(key,words,opts)=>`<label>${words}<select data-uv-key="${key}">${shopOption(opts,plan[key])}</select></label>`;
  const range=(key,words,min,max,suffix)=>`<label class="uv-range"><span>${words} <output data-for="${key}"></output></span><input type="range" data-uv-key="${key}" dir="ltr" step="${['x','y'].includes(key)?'.01':'1'}" min="${min}" max="${max}" value="${plan[key]}" data-suffix="${suffix}"></label>`;
  function saveDraft(){
    if(!plan||!session)return;
    Object.assign(session,state(),{mode,light,turn,selected,past,future});uvSessions.set(sessionKey,session);
    clearTimeout(draftTimer);
    if(!editId&&changed){saveLabel(t('Saving…','جارٍ الحفظ…'));draftTimer=setTimeout(persistDraft,120);}
    else if(editId&&changed)saveLabel(inBox?t('Save your changes to the gift box','احفظ التغييرات في صندوق الهدايا'):t('Edited · save changes to the bag','تغييرات بانتظار الحفظ في السلّة'));
  }
  function productControls(){
    const p=Q.shopItems[plan.sku],stock=Object.fromEntries(p.materials.map(k=>[k,Q.uvStocks[k]]));
    editor.innerHTML=`<label>${t('Product','المنتج')}<select id="uv-product" ${editId?'disabled':''}>${shopOption(Object.fromEntries(shopListings().filter(v=>v.group==='uv').map(v=>[v.sku,v.name])),product.sku)}</select></label>
      <div class="uv-fields">${label('material',t('Material','الخامة'),stock)}${label('side',t('Print side','وجه الطباعة'),['acrylic','glass'].includes(plan.material)?Q.uvSides:{front:Q.uvSides.front})}</div>
      <details class="uv-window"><summary>${t('Print window in millimetres','نافذة الطباعة بالمليمتر')}</summary><p>${t('Set a smaller print area centred on this product.','حدّد مساحة طباعة أصغر تتوسّط هذه القطعة.')}</p><div class="uv-fields">${[['w',t('Width (mm)','العرض (مم)')],['h',t('Height (mm)','الارتفاع (مم)')]].map(([k,n])=>`<label>${n}<input data-window="${k}" inputmode="decimal" dir="ltr" value="${Q.uvArea(plan)[k]}"></label>`).join('')}</div><div class="uv-layer-tools"><button type="button" id="uv-apply-window">${t('Apply size','تطبيق المقاس')}</button><button type="button" id="uv-reset-window">${t('Full print area','مساحة الطباعة الكاملة')}</button></div><small id="uv-window-note" role="status"></small></details>
      <fieldset><legend>${t('Artwork and lettering','الرسم والنص')}</legend><small>${studioAccess.privacy()}</small>${label('art',t('Artwork','الرسم'),Q.uvArt)}
      <label class="uv-upload">${t('Upload PNG, JPG or WebP · up to 10 MB','ارفع ملف PNG أو JPG أو WebP حتى ١٠ ميغابايت')}<span class="uv-pick">${t('Choose artwork','اختر ملف التصميم')}</span><input id="uv-file" type="file" accept="image/png,image/jpeg,image/webp"></label><small id="uv-file-name" dir="auto"></small>
      <label>${t('Personalised text','النص المخصّص')}<input data-uv-key="text" dir="auto" type="text" maxlength="80" value="${esc(plan.text)}" placeholder="${t('Your name or message','اسمك أو رسالتك')}"></label>
      <div class="uv-fields">${label('ink',t('Text colour','لون النص'),Q.uvInks)}${label('textRow',t('Text position','موضع النص'),{upper:['Top','أعلى'],centre:['Centre','وسط'],lower:['Bottom','أسفل']})}</div>
      <label class="uv-hex" id="uv-base-hex" hidden>${t('Custom ink colour','لون الحبر المخصّص')}<input type="color" data-uv-key="inkHex" value="${esc(plan.inkHex||'#263c8a')}"></label>
      <details data-uv-placement><summary>${t('Size and placement','المقاس والموضع')}</summary>${range('scale',t('Artwork size','حجم الرسم'),15,100,'%')}${range('x',t('Horizontal position','الموضع الأفقي'),0,100,'%')}${range('y',t('Vertical position','الموضع الرأسي'),0,100,'%')}${range('angle',t('Artwork rotation','زاوية الرسم'),-180,180,'°')}${range('textSize',t('Text size','حجم النص'),6,24,'%')}</details></fieldset>
      <div id="uv-layers">${uvLayerPanel(plan,selected)}</div><fieldset id="uv-ink"><legend>${t('Ink and finish','الحبر والتشطيب')}</legend><div class="uv-fields">${label('white',t('White ink','الحبر الأبيض'),Q.uvWhite)}${label('finish',t('Finish','التشطيب'),Q.uvFinishes)}</div>
      <div id="uv-coverage">${label('target',t('Apply finish to','موضع تطبيق التشطيب'),Q.uvTargets)}</div><div id="uv-relief">${label('relief',t('Texture depth','بروز الملمس'),Q.uvRelief)}</div></fieldset>
      <dl class="uv-facts" id="uv-facts"></dl><p id="uv-file-check" class="uv-caption"></p>
      <section class="uv-preflight"><h3>${t('Print checks','فحوص الطباعة')}</h3><ul id="uv-checks"></ul><button type="button" id="uv-scan" hidden>${t('Test QR on final artwork','اختبر الرمز في التصميم النهائي')}</button><p id="uv-scan-result" role="status"></p></section><div class="uv-cost"><label>${t('Quantity','الكمية')}<input id="uv-qty" type="text" inputmode="numeric" value="${qty}" maxlength="5"></label><div><small>${t('Sample total incl. setup','تقدير شامل التجهيز')}</small><strong id="uv-price"></strong></div></div>
      <div class="uv-actions"><button class="shop-btn" id="uv-add" type="button">${shopSaveLabel(destination,editId)}</button><button id="uv-quote" type="button" ${inBox||product.revision?'hidden':''}>${t('Request this quote','اطلب عرضاً لهذا التصميم')}</button><button id="uv-paper" type="button">${t('Actual-size PDF','ملف PDF بالحجم الفعلي')}</button><button id="uv-production" type="button">${t('Download production pack','نزّل حزمة الإنتاج')}</button><button id="uv-download" type="button">${t('Download proof PNG','تنزيل المعاينة بصيغة PNG')}</button></div><p id="uv-status" role="status"></p>`;
    editor.setAttribute('aria-busy','false');
  }
  function paint(){
    frame=0;if(dead||!plan)return;
    renderer.draw(canvas,plan,image,{mode:mode==='layout'?'flat':mode,light,turn});board=mode==='layout'?uvBoard(canvas,plan,selected,guides):null;canvas.dataset.view=mode;
  }
  function schedule(){if(!frame)frame=requestAnimationFrame(paint);}
  function update(){
    if(dead||!plan||!$('#uv-facts'))return;
    const p=Q.shopItems[plan.sku],area=Q.uvArea(plan),placement=Q.uvPlacement(plan);
    $('#uv-title').textContent=shopPair(product.name);$('#uv-method').textContent=shopPair(Q.uvMethods[p.method]);
    $('#uv-file-name').textContent=plan.art==='upload'&&image.files.base?image.files.base.name:'';
    $('#uv-base-hex').hidden=plan.ink!=='custom';$('#uv-coverage').hidden=plan.finish==='matte';$('#uv-relief').hidden=plan.finish!=='raised';
    for(const control of editor.querySelectorAll('input[type=range][data-uv-key]'))editor.querySelector('[data-for='+control.dataset.uvKey+']').textContent=shopNumber(plan[control.dataset.uvKey])+control.dataset.suffix;
    const rates=Q.shopLineRates(shopListingLine(product,{quantity:qty,uvPlan:plan}));
    const rows=[[t('Printable area','مساحة الطباعة'),shopNumber(area.w)+' × '+shopNumber(area.h)+t(' mm',' مم')],[t('Setup per design','تجهيز التصميم'),shopMoney(rates.setup)],[t('Per piece','للقطعة'),shopMoney(rates.unit)]];
    if(placement.ppi)rows.push([t('Resolution at this size','دقّة الصورة بهذا المقاس'),shopNumber(placement.ppi)+' PPI']);
    $('#uv-facts').innerHTML=rows.map(([k,v])=>`<div><dt>${k}</dt><dd><bdi>${v}</bdi></dd></div>`).join('');
    $('#uv-file-check').textContent=placement.ppi&&placement.ppi<150?t('Fine details may appear soft at this size. Try a larger image or reduce its printed width.','قد تبدو التفاصيل الدقيقة غير حادّة بهذا المقاس. جرّب صورة أكبر أو صغّر عرض الطباعة.'):'';
    $('#uv-price').textContent=validQuantity?shopMoney((Math.round(rates.setup*100)+qty*Math.round(rates.unit*100))/100):'—';
    const refs=Q.uvOriginals(plan),noArt=refs.some(ref=>!image.files[ref.key]||!image.images[ref.key]),valid=Q.validUV(plan,Q.uvAttachmentName(plan));
    const oversize=refs.reduce((sum,ref)=>sum+(image.files[ref.key]?.size||0),0)>10000000;
    const lqr=plan.layers?.find(l=>l.type==='qr'),hasQR=!!lqr;
    const help=oversize?t('Keep all original images within 10 MB per design.','يجب ألا يتجاوز مجموع الصور الأصلية ١٠ ميغابايت لكل تصميم.'):lqr&&!Q.qrUrl(lqr.url)?t('Enter a valid website address for the QR code.','أدخل رابط موقع صالحاً للرمز.'):!validQuantity?t('Enter a quantity between 1 and 10,000.','أدخل كمية من ١ إلى ١٠٬٠٠٠.'):noArt?t('Choose an image to preview.','اختر صورة للمعاينة.'):!valid?t('Add artwork or text that matches the selected finish coverage.','أضف رسماً أو نصاً يتوافق مع تغطية التشطيب المختارة.'):'';
    for(const id of ['uv-add','uv-quote','uv-download','uv-paper','uv-production','uv-project'])$('#'+id).disabled=loading||busy||exporting||!!help;
    $('#uv-status').textContent=issue||help;$('#uv-scan').hidden=!hasQR;$('#uv-scan').disabled=!!help||loading||busy;$('#uv-scan-result').textContent=scan;
    $('#uv-undo').disabled=!past.length||loading||busy;$('#uv-redo').disabled=!future.length||loading||busy;
    $('#uv-board-tools').hidden=mode!=='layout';const options=uvOptionsForSelection(plan,selected),picker=$('#uv-board-tools select');
    if(picker.innerHTML!==options)picker.innerHTML=options;picker.value=selected;
    const box=uvChosenBox(plan,selected),loc=host.querySelector('.uv-measure');loc.hidden=!box;
    if(box&&mode==='layout'){
      $('#uv-layer-size').textContent=t('Selected size','مقاس الطبقة')+' · '+shopNumber(box.width)+' × '+shopNumber(box.height)+t(' mm',' مم');
      if(!loc.contains(document.activeElement))for(const [axis,v] of [['x',box.cx],['y',box.cy]])loc.querySelector('[data-uv-mm='+axis+']').value=String(Number(v.toFixed(2)));
    }
    const checks=[shopNumber(area.w)+' × '+shopNumber(area.h)+t(' mm printable area',' مم مساحة قابلة للطباعة')];
    if(p.method==='round')checks.push(t('Unprinted wrap gap','الفاصل غير المطبوع في التصميم المحيطي')+' · '+shopNumber(Math.PI*p.size[0]-area.w)+t(' mm',' مم'));
    if(plan.side==='reverse')checks.push(t('Production layers are mirrored for the rear surface.','تُعكس طبقات الإنتاج للطباعة على الظهر.'));
    for(const r of refs){
      const b=r.key==='base'?placement:Q.uvLayerBox(area,plan.layers.find(l=>String(l.id)===r.key));
      if(b.ppi)checks.push(r.fileName+' · '+shopNumber(b.ppi)+' PPI'+(b.ppi<150?t(' · fine detail may soften',' · قد تبدو التفاصيل غير حادّة'):''));
      if(uvVisibleInk.get(image.images[r.key])===false)checks.push(r.fileName+t(' · no visible ink at preview size. Check the image’s transparency.',' · لا يظهر حبر بحجم المعاينة. تحقّق من شفافية الصورة.'));
    }
    if(hasQR)checks.push(t('Check the destination against the finished layout before printing.','افحص رابط الرمز على التصميم المكتمل قبل الطباعة.'));
    if(!refs.length&&!hasQR)checks.push(t('Artwork scales with the selected print area.','يتكيّف حجم الرسم مع مساحة الطباعة المحددة.'));
    $('#uv-checks').innerHTML=checks.map(s=>`<li dir="auto">${esc(s)}</li>`).join('');
    const fonts=JSON.stringify([plan.text,plan.letterPose?.font,...(plan.layers||[]).filter(l=>l.type==='text').map(l=>[l.text,l.font])]);
    if(fontKey!==fonts){fontKey=fonts;uvReadyFonts(plan).then(()=>{if(!dead){renderer.clear();schedule();}}).catch(()=>{});}
    $('#uv-layer-save').hidden=!['flat','white','finish'].includes(mode);$('#uv-layer-save').disabled=loading||busy||exporting||!!help;
    $('#uv-lighting').hidden=!['object','macro'].includes(mode);
    host.querySelectorAll('[data-uv-view]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.uvView===mode)));
    $('#uv-caption').textContent=mode==='layout'?t('The dashed inset is a 2 mm guide. Guides are excluded from downloads.','يمثّل الخط المتقطّع هامشاً إرشادياً قدره ٢ مم. تُنزّل الملفات من دون الأدلة.'):plan.side==='reverse'&&['flat','white','finish'].includes(mode)?t('Previewed from the front. The downloaded print layer is mirrored for back printing.','تظهر المعاينة من الأمام. تُعكس طبقة الطباعة في الملف المُنزّل للطباعة على الظهر.'):mode==='white'?t('White marks show the underbase. Dark areas receive no white ink.','المساحات البيضاء توضّح طبقة الحبر الأبيض، والداكنة تبقى دون حبر أبيض.'):mode==='finish'?t('White marks show varnish or texture coverage. The PNG preserves transparent areas.','تبيّن المساحات البيضاء تغطية الورنيش أو البروز. يحافظ ملف PNG على شفافية المناطق الأخرى.'):mode==='flat'&&p.method==='round'?t('Unwrapped artwork with space reserved for the seam.','الرسم مفروش مع ترك مساحة للفاصل.'):plan.side==='reverse'?t('Viewed from the front. Ink and texture are applied to the back of the clear surface.','تُعرض القطعة من الأمام ويُطبّق الحبر والملمس على ظهر السطح الشفاف.'):t('Digital finish preview. The studio confirms colour and texture on the selected stock.','معاينة رقمية للتشطيب. يؤكّد الاستوديو اللون والملمس على الخامة المختارة.');
    schedule();
  }
  function selectLayer(key,reveal=false){
    selected=key;if(!['base','letter'].includes(key)&&!currentLayer())selected='base';
    $('#uv-layers').innerHTML=uvLayerPanel(plan,selected);
    if(reveal){mode='layout';canvas.scrollIntoView({block:'center',behavior:'instant'});canvas.focus({preventScroll:true});}
    update();
  }
  function nextId(){let id=1;while(plan.layers?.some(l=>l.id===id))id++;return id;}
  function ensurePose(){
    if(!plan.letterPose){
      const b=uvBaseTextBox(plan),v=Q.uvSelectionPosition(b,b.cx,b.cy);
      plan.letterPose={...v,angle:0,font:'sans'};
    }
    return plan.letterPose;
  }
  function friendly(e){
    return e?.message==='size'?t('Keep all images within 10 MB and 40 megapixels per design.','يجب ألا يتجاوز مجموع الصور ١٠ ميغابايت و٤٠ ميغابكسل لكل تصميم.'):
      e?.message==='stale'||e?.message==='count'||e?.message==='bytes'?shopFailure(e):t('Could not complete this step. Your current design is saved on this device when storage is available.','تعذّر إتمام الخطوة. يُحفظ تصميمك على هذا الجهاز عند توفر مساحة التخزين.');
  }
  async function upload(file,key){
    if(!file)return;const token=++generation;loading=true;issue=t('Reading artwork…','جارٍ قراءة التصميم…');update();
    try{
      const decoded=await uvDecode(file);if(dead||token!==generation)return;
      const isNew=key==='new',id=isNew?String(nextId()):key,pixels=[decoded.naturalWidth,decoded.naturalHeight];
      if(isNew&&(plan.layers||[]).length>=Q.uvLayerLimit)throw Error('size');
      const others=Q.uvOriginals(plan).filter(r=>r.key!==id&&image.files[r.key]);
      if(others.reduce((n,r)=>n+image.files[r.key].size,file.size)>10000000||
         others.reduce((n,r)=>n+r.pixels[0]*r.pixels[1],pixels[0]*pixels[1])>40000000)throw Error('size');
      history('upload',true);
      image={files:{...image.files,[id]:file},images:{...image.images,[id]:decoded}};
      if(id==='base'){Object.assign(plan,{art:'upload',fileName:file.name,pixels});editor.querySelector('[data-uv-key=art]').value='upload';}
      else if(isNew){(plan.layers||=[]).push({type:'image',id:Number(id),x:68,y:35,size:35,angle:0,coat:true,fileName:file.name,pixels});}
      else Object.assign(plan.layers.find(l=>String(l.id)===id),{fileName:file.name,pixels});
      selectLayer(id);updated();
    }catch(e){if(!dead&&token===generation)issue=e.message==='size'?friendly(e):t('Choose a readable PNG, JPG or WebP image up to 10 MB.','اختر صورة PNG أو JPG أو WebP قابلة للقراءة حتى ١٠ ميغابايت.');}
    finally{if(!dead&&token===generation){loading=false;update();}}
  }
  async function openProject(file){
    if(!file)return;const token=++generation;loading=true;issue=t('Opening project…','جارٍ فتح المشروع…');update();
    try{
      const imported=await uvReadProject(file);if(dead||token!==generation)return;
      if(editId&&imported.plan.sku!==requested){issue=t('This bag item uses a different product. Open the project from the main UV studio.','يستخدم هذا البند منتجاً مختلفاً. افتح المشروع من استوديو UV الرئيسي.');return;}
      if(imported.plan.sku!==requested){
        const target=imported.listingSku?shopListing(imported.listingSku):shopListingForTemplate(imported.plan.sku);
        if(!target||target.template!==imported.plan.sku){issue=t('This project’s product is no longer available. Choose a product from the UV collection.','لم يعد منتج هذا المشروع متاحاً. اختر منتجاً من مجموعة UV.');return;}
        const k=draftKey(target.sku);const previous=uvSessions.get(k)||await shopRecord(k).catch(()=>null);
        if(dead||generation!==token)return;
        const before=previous?.plan?{plan:previous.plan,files:previous.files||(previous.file?{base:previous.file}:{}),qty:previous.qty||1}:{plan:Q.uvDefaults(imported.plan.sku),files:{},qty:1};
        uvSessions.set(k,{plan:imported.plan,qty:imported.qty,files:imported.files,past:[before],future:[],imported:true,selected:'base',mode:'layout'});
        location.hash=shopDesignPath(target.sku,null,destination);return;
      }
      history('open',true);plan=imported.plan;qty=imported.qty;image={files:imported.files,images:imported.images};selected='base';validQuantity=true;mode='layout';productControls();updated();
    }catch{if(!dead&&token===generation)issue=t('This project could not be opened. Choose a Dukaan editable project ZIP with its original images.','تعذّر فتح المشروع. اختر ملف ZIP لمشروع دكان القابل للتعديل ويحتوي على صوره الأصلية.');}
    finally{if(!dead&&token===generation){loading=false;$('#uv-open-project').value='';update();}}
  }
  function input(e){
    const el=e.target,key=el.dataset.uvKey,layerKey=el.dataset.layerKey;
    if(!plan)return;
    if(el.id==='uv-product'){if(e.type==='change')location.hash=shopDesignPath(el.value,null,destination);return;}
    if(el.type==='file'){
      if(e.type==='change'){
        if(el.id==='uv-open-project')openProject(el.files[0]);
        else {upload(el.files[0],el.id==='uv-file'?'base':uploadKey||'new');el.value='';}
      }return;
    }
    if(el.hasAttribute('data-select-layer')){if(e.type==='change')selectLayer(el.value);return;}
    if(el.id==='uv-guide'){guides=el.checked;schedule();return;}
    if(el.id==='uv-light'||el.id==='uv-turn'){light=Number($('#uv-light').value);turn=Number($('#uv-turn').value);schedule();return;}
    if(el.tagName==='SELECT'&&e.type==='input')return;
    if(el.id==='uv-qty'){
      validQuantity=!!shopCount(el.value);if(validQuantity&&qty!==shopCount(el.value)){history('quantity');qty=shopCount(el.value);}
      el.setAttribute('aria-invalid',String(!validQuantity));updated();return;
    }
    if(!key&&!layerKey)return;
    const val=el.type==='range'?Number(el.value):el.type==='checkbox'?el.checked:el.value;
    if(layerKey){
      const l=currentLayer();if(layerKey==='baseFont'||layerKey==='baseAngle'){
        const property=layerKey==='baseFont'?'font':'angle';if(plan.letterPose?.[property]===val)return;
        history(layerKey);ensurePose()[property]=val;
        if(property==='angle')$('#uv-layers [data-layer-out=baseAngle]').textContent=shopNumber(val)+'°';
      }
      else if(l&&l[layerKey]!==val){
        history('layer'+l.id+layerKey);l[layerKey]=val;
        if(el.type==='range')$('#uv-layers [data-layer-out='+layerKey+']').textContent=shopNumber(val)+el.dataset.suffix;
        if(layerKey==='ink'){if(val==='custom')l.inkHex||='#263c8a';else delete l.inkHex;selectLayer(selected);}
        if(layerKey==='text')$('#uv-layers [data-select-layer] option:checked').textContent=l.text||shopPair(Q.uvLayerTypes.text);
      }else return;
    }else{
      if(plan[key]===val)return;history(key);plan[key]=val;
      if(key==='material'){if(!['glass','acrylic'].includes(plan.material))plan.side='front';productControls();}
      if(key==='textRow')delete plan.letterPose;
      if(key==='ink'){if(val==='custom'){plan.inkHex||='#263c8a';$('#uv-base-hex input').value=plan.inkHex;}else delete plan.inkHex;}
      if(key==='art'&&plan.art!=='upload'){
        ++generation;loading=false;delete plan.fileName;delete plan.pixels;
        const files={...image.files},images={...image.images};delete files.base;delete images.base;image={files,images};
      }
    }
    updated();
  }
  function layerAction(action){
    const l=currentLayer(),layers=plan.layers||[],at=layers.indexOf(l);
    if(action==='image'||action==='replace'){uploadKey=action==='image'?'new':selected;$('#uv-extra-file').click();return;}
    if(action==='layout'){selectLayer(selected,true);return;}
    if(['text','qr'].includes(action)){
      if(layers.length>=Q.uvLayerLimit||(action==='qr'&&layers.some(l=>l.type==='qr')))return;
      history(action,true);const newLayer={id:nextId(),type:action,x:action==='qr'?80:50,y:action==='qr'?74:24,size:action==='qr'?34:50,angle:0,coat:action!=='qr'};
      if(action==='qr')newLayer.url='';else Object.assign(newLayer,{text:t('Your text','نصّك'),font:'sans',ink:'ink'});
      (plan.layers||=[]).push(newLayer);selectLayer(String(newLayer.id));mode='layout';updated();
      const field=$('#uv-layers [data-layer-key="'+(action==='qr'?'url':'text')+'"]');field?.focus({preventScroll:true});field?.select();return;
    }
    if(action==='preset'){history(action,true);delete plan.letterPose;selectLayer('letter');updated();return;}
    if(!l)return;
    if(action==='remove'){
      history(action,true);layers.splice(at,1);const files={...image.files},images={...image.images};delete files[selected];delete images[selected];image={files,images};
      if(!layers.length)delete plan.layers;selectLayer('base');updated();return;
    }
    const newAt=action==='raise'?at+1:at-1;if(newAt<0||newAt>=layers.length)return;
    history(action,true);[layers[at],layers[newAt]]=[layers[newAt],layers[at]];selectLayer(selected);updated();
  }
  async function exportFile(action){
    if(exporting)return;const design=structuredClone(plan),source=image,locale=lang,num=qty;exporting=true;issue=t('Preparing download…','جارٍ تجهيز الملف…');update();
    try{await uvReadyFonts(design);
      const out=action==='poster'?await uvProofPoster(design,source,locale,light,turn,product):action==='layer'?{blob:await uvExportLayer(design,source,mode),name:'dukaan-'+product.sku+'-'+mode+'-300ppi.png'}:
        await uvDeliveryFile(action,design,source,num,locale,product);
      if(!dead){uvDownload(out.blob,out.name);issue='';}
    }catch(e){if(!dead)issue=friendly(e);}finally{exporting=false;if(!dead)update();}
  }
  async function sendDesign(bag){
    busy=true;update();const snap=state(),locale=lang;
    try{
      const original=await uvAttachment(snap.plan,snap.files);if(dead)return;
      if(bag||product.revision){await saveShopLine(shopListingLine(product,{quantity:snap.qty,note:session.note||'',uvPlan:snap.plan,file:original}),editId,stamp,destination);if(!dead){if(inBox)boxReviewOnReturn=true;location.hash=backPath;}}
      else{pendingFile=original;draft={kind:'uv',serviceCode:'uv-printing',uvPlan:snap.plan,quantity:snap.qty,filename:original?.name||''};location.hash='#/contact/uv-printing';}
    }catch(e){if(!dead&&locale===lang)issue=friendly(e);}finally{busy=false;if(!dead)update();}
  }
  let scanSerial=0;
  async function scanCode(){
    const key=JSON.stringify(plan),serial=++scanSerial;scan=t('Reading the printed code…','جارٍ قراءة الرمز المطبوع…');update();
    let ok=false;try{ok=await uvScanLayout(structuredClone(plan),image);}catch{}
    if(dead||serial!==scanSerial||JSON.stringify(plan)!==key)return;
    scan=ok?t('Digital scan passed. Check the actual-size proof on your phone.','نجح المسح الرقمي. افحص المعاينة بالحجم الفعلي بهاتفك.'):t('Could not read the finished code. Enlarge it or move overlapping layers.','تعذّرت قراءة الرمز. كبّره أو أبعد الطبقات المتداخلة.');update();
  }
  host.addEventListener('input',input);host.addEventListener('change',input);
  host.addEventListener('click',e=>{
    const b=e.target.closest('button');if(!b||!plan||b.disabled)return;
    if(b.dataset.uvJump){$(b.dataset.uvJump)?.scrollIntoView({block:'center',behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'});return;}
    if(b.dataset.uvView){mode=b.dataset.uvView;update();return;}
    if(busy||loading)return;
    if(b.id==='uv-apply-window'||b.id==='uv-reset-window'){
      const max=Q.uvArea(plan.sku),values={};let valid=true;
      for(const k of ['w','h']){const raw=shopDigits($('[data-window='+k+']').value).replace('٫','.');
        values[k]=b.id==='uv-reset-window'?max[k]:(/^\d+(?:\.\d)?$/.test(raw)?Number(raw):NaN);
        if(!(values[k]>=1&&values[k]<=max[k]))valid=false;
      }
      if(!valid){$('#uv-window-note').textContent=t('Choose a size from 1 mm up to ','اختر مقاساً يبدأ من ١ مم وحتى ')+shopNumber(max.w)+' × '+shopNumber(max.h)+t(' mm.',' مم.');return;}
      history('window',true);if(values.w===max.w&&values.h===max.h)delete plan.window;else plan.window=values;
      for(const k of ['w','h'])$('[data-window='+k+']').value=values[k];
      $('#uv-window-note').textContent=t('Print size applied.','طُبّق مقاس الطباعة.');updated();return;
    }
    if(b.id==='uv-set-mm'){
      const point=['x','y'].map(k=>{const v=shopDigits($('[data-uv-mm='+k+']').value).replace('٫','.');return /^-?\d+(?:\.\d+)?$/.test(v)?Number(v):NaN;});
      if(point.every(Number.isFinite)){history('mm',true);move(...point);canvas.focus({preventScroll:true});reflect();updated();}
      else{issue=t('Enter both centre coordinates in millimetres.','أدخل إحداثيات المركز بالمليمتر.');update();}return;
    }
    if(b.dataset.layerAction){layerAction(b.dataset.layerAction);return;}
    const actions={'uv-undo':()=>undo(false),'uv-redo':()=>undo(true),'uv-add':()=>sendDesign(true),'uv-quote':()=>sendDesign(false),'uv-scan':scanCode,
      'uv-project':()=>exportFile('project'),'uv-paper':()=>exportFile('paper'),'uv-production':()=>exportFile('pack'),'uv-download':()=>exportFile('poster'),'uv-layer-save':()=>exportFile('layer')};
    actions[b.id]?.();
  });
  function move(cx,cy){
    const b=uvChosenBox(plan,selected);if(!b)return;
    const target=selected==='base'?plan:selected==='letter'?ensurePose():currentLayer();
    Object.assign(target,Q.uvSelectionPosition(b,cx,cy));
  }
  function reflect(){
    if(selected==='base'||selected==='letter'){
      for(const key of ['x','y','scale','textSize']){const el=editor.querySelector('[data-uv-key='+key+']');if(el)el.value=plan[key];}
    }else{
      const l=currentLayer();for(const key of ['x','y','size']){const el=editor.querySelector('[data-layer-key='+key+']');if(el&&l){el.value=l[key];editor.querySelector('[data-layer-out='+key+']').textContent=shopNumber(l[key])+el.dataset.suffix;}}
    }
  }
  function point(e){const r=canvas.getBoundingClientRect();return {x:(e.clientX-r.left)*canvas.width/r.width,y:(e.clientY-r.top)*canvas.height/r.height};}
  canvas.onpointerdown=e=>{
    if(!plan||loading||busy||e.button!==0)return;
    if(mode==='object'||mode==='macro'){drag={kind:'turn',x:e.clientX,turn,light};canvas.setPointerCapture(e.pointerId);return;}
    if(mode!=='layout'||!board)return;
    const p=point(e),{r,handle}=board,x=(p.x-r.x)/r.k,y=(p.y-r.y)/r.k;
    const resize=handle&&Math.hypot(p.x-handle.x,p.y-handle.y)<Math.max(16,canvas.width/canvas.clientWidth*12);
    if(!resize){
      const all=[...(plan.layers||[]).map(l=>String(l.id)).reverse(),'letter','base'],hit=all.find(k=>uvLayerHit(uvChosenBox(plan,k),x,y));
      if(hit&&hit!==selected)selectLayer(hit);
    }
    const b=uvChosenBox(plan,selected);if(!b||(!resize&&!uvLayerHit(b,x,y)))return;
    drag={kind:resize?'resize':'move',startX:x,startY:y,b,size:selected==='base'?plan.scale:selected==='letter'?plan.textSize:currentLayer().size,touched:false};
    canvas.setPointerCapture(e.pointerId);e.preventDefault();
  };
  canvas.onpointermove=e=>{
    if(!drag)return;
    if(drag.kind==='turn'){const dx=e.clientX-drag.x;turn=Math.round(((drag.turn+dx*.6+540)%360)-180);light=Math.round(Math.max(-175,Math.min(175,drag.light+dx*.45)));$('#uv-turn').value=turn;$('#uv-light').value=light;schedule();return;}
    const p=point(e),r=board.r,x=(p.x-r.x)/r.k,y=(p.y-r.y)/r.k,d=drag,b=d.b;
    if(!d.touched){history('pointer',true);d.touched=true;}
    if(d.kind==='move')move(b.cx+x-d.startX,b.cy+y-d.startY);
    else{const raw=Math.round(d.size*Math.hypot(x-b.cx,y-b.cy)/Math.max(.01,Math.hypot(d.startX-b.cx,d.startY-b.cy)));
      if(selected==='base')plan.scale=Math.max(15,Math.min(100,raw));else if(selected==='letter')plan.textSize=Math.max(6,Math.min(24,raw));else currentLayer().size=Math.max(5,Math.min(100,raw));}
    reflect();updated();
  };
  canvas.onpointerup=canvas.onpointercancel=()=>{drag=null;};
  host.onkeydown=e=>{
    if((e.ctrlKey||e.metaKey)&&['z','y'].includes(e.key.toLowerCase())&&!e.target.matches('input,textarea,select')){
      e.preventDefault();undo(e.shiftKey||e.key.toLowerCase()==='y');return;
    }
    if(e.target!==canvas||!plan||!e.key.startsWith('Arrow'))return;
    if(mode==='layout'){const b=uvChosenBox(plan,selected);if(!b)return;e.preventDefault();history('nudge'+selected);
      const n=e.shiftKey?5:1;move(b.cx+(e.key==='ArrowRight'?n:e.key==='ArrowLeft'?-n:0),b.cy+(e.key==='ArrowDown'?n:e.key==='ArrowUp'?-n:0));reflect();updated();}
    else if(['ArrowLeft','ArrowRight'].includes(e.key)){e.preventDefault();turn=Math.round(((turn+(e.key==='ArrowRight'?12:-12)+540)%360)-180);$('#uv-turn').value=turn;schedule();}
  };
  window.addEventListener('pagehide',persistDraft);
  (async()=>{
    try{
      let stored=uvSessions.get(sessionKey);
      if(editId){const l=(await getShopBag(destination)).lines.find(l=>l.id===editId&&l.sku===requested&&shopLineSku(l)===product.sku&&l.uvPlan);if(!l)throw Error('stale');
        if(!stored||stored.stamp!==l.stamp)stored={plan:l.uvPlan,file:l.file,qty:l.quantity,stamp:l.stamp,note:l.note};}
      else if(!stored){try{stored=await shopRecord(sessionKey);}catch{}}
      if(dead)return;
      if(stored?.plan?.sku!==requested)stored=null;
      session=stored||{};plan=session.plan?structuredClone(session.plan):Q.uvDefaults(requested);
      qty=shopCount(session.qty)||1;stamp=session.stamp;selected=session.selected||'base';mode=session.mode||'object';light=session.light??35;turn=session.turn??0;
      past=session.past||[];future=session.future||[];$('#uv-light').value=light;$('#uv-turn').value=turn;
      if(session.files){image={files:{...session.files},images:{}};for(const ref of Q.uvOriginals(plan))if(image.files[ref.key])try{image.images[ref.key]=await uvDecode(image.files[ref.key]);}catch{}}
      else if(session.file)image=await uvSources(plan,session.file);
      if(dead)return;loading=false;productControls();update();
      if(session.imported){delete session.imported;changed=true;saveDraft();}else if(stored&&!editId)saveLabel(t('Restored on this device','استُعيد المشروع من هذا الجهاز'));
    }catch(e){if(!dead)editor.innerHTML=`<p>${esc(shopFailure(e))}</p><a href="${backPath}">${shopDestinationLabel(destination)}</a>`;}
  })();
  return ()=>{if(plan&&session){Object.assign(session,state(),{past,future,selected,mode,light,turn});uvSessions.set(sessionKey,session);if(changed)persistDraft();}dead=true;clearTimeout(draftTimer);cancelAnimationFrame(frame);++generation;window.removeEventListener('pagehide',persistDraft);renderer.clear();};
}
