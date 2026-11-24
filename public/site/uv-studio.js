const uvSessions=new Map();
const uvPath=(sku,id)=>'#/service/uv-printing/studio/'+sku+(id?'/'+id:'');
function uvSurfaceFeature(){
  const t=studioText;
  return `<section class="uv-feature"><div><h2>${t('Ink you can feel.','حبر يمكنك أن تلمسه.')}</h2><p>${t('See how the same artwork changes on clear acrylic, brushed metal and wood. Move the light across spot gloss and raised details in the print studio.','اكتشف كيف يتغيّر الرسم نفسه على الأكريليك الشفاف والمعدن المصقول والخشب. حرّك الضوء في الاستوديو لمعاينة اللمعان الموضعي والتفاصيل البارزة.')}</p><a class="shop-btn" href="${uvPath('acrylic-plaque')}">${t('Design a UV print','صمّم قطعة مطبوعة بتقنية UV')}</a> <a class="shop-inline" href="#/shop/collection/uv">${t('Shop UV products','تسوّق مطبوعات UV')}</a></div><img src="shop-media/uv-collection.webp" alt="${t('Illustrative print finishes on a plaque, card, coaster and tumbler','نماذج توضيحية لتشطيبات الطباعة على لوحة وبطاقة وقاعدة كوب وكوب سفر')}" loading="lazy"></section>`;
}
function uvSampleProducts(){
  const t=studioText;
  return `<section class="uv-samples shop-shell"><div class="shop-wrap"><h2>${t('Explore the print formats','استكشف أشكال الطباعة')}</h2><div class="shop-grid">${['acrylic-plaque','travel-tumbler','transfer-decal'].map(shopCard).join('')}</div><a class="shop-inline" href="#/shop/collection/uv">${t('View the full UV collection','اعرض مجموعة مطبوعات UV كاملة')} ↗</a></div></section>`;
}
function uvStudioPage(){
  const t=studioText;
  return `<main class="uv-page shop-shell" data-uv-studio>${studioNavigation('#/shop/bag',t('Quote bag','سلّة عرض السعر'))}<div class="shop-wrap"><a class="shop-crumb" href="#/shop/collection/uv">${t('UV collection','مجموعة UV')}</a>
    <header class="uv-head"><h1>${t('UV print studio','استوديو طباعة UV')}</h1><p>${t('Choose a surface, place your artwork and move the light to inspect the finish.','اختر السطح وضع تصميمك وحرّك الضوء لمعاينة التشطيب.')}</p></header><div class="uv-work"><section class="uv-stage"><div class="uv-stage-top"><h2 id="uv-title"></h2><span id="uv-method"></span></div>
    <canvas width="900" height="610" id="uv-canvas" tabindex="0" aria-label="${t('Live UV print preview. Drag or use arrow keys to change the view.','معاينة طباعة UV مباشرة. اسحب أو استخدم الأسهم لتغيير العرض.')}"></canvas>
    <div class="uv-viewtabs" role="group" aria-label="${t('Proof view','نوع المعاينة')}">${[['object','Product','القطعة'],['macro','Close-up','تفاصيل'],['flat','Flat artwork','الرسم المسطّح'],['white','White layer','الطبقة البيضاء'],['finish','Varnish layer','طبقة الورنيش']].map(([v,en,ar])=>`<button type="button" data-uv-view="${v}">${t(en,ar)}</button>`).join('')}</div>
    <div id="uv-lighting" class="uv-stage-tools"><label>${t('Light angle','زاوية الضوء')}<input id="uv-light" type="range" min="-175" max="175" value="35"></label><label>${t('Rotate product','تدوير القطعة')}<input id="uv-turn" type="range" min="-180" max="180" value="0"></label></div><button type="button" class="uv-layer-save" id="uv-layer-save" hidden>${t('Download this print layer · 300 ppi PNG','نزّل طبقة الطباعة هذه · PNG بدقّة ٣٠٠ بكسل/بوصة')}</button><p class="uv-caption" id="uv-caption"></p></section>
    <section class="uv-editor" id="uv-editor" aria-busy="true"></section></div></div>${footer()}</main>`;
}
function mountUVStudio(host,slug,editId){
  const t=studioText,Q=ServiceQuotes,$=sel=>host.querySelector(sel),editor=$('#uv-editor'),canvas=$('#uv-canvas'),renderer=makeUVRenderer();
  const requested=Q.isUV(slug)?slug:'acrylic-plaque',sessionKey=editId?'bag/'+editId:'design/'+requested;
  let session,image,plan,file,qty=1,mode='object',light=35,turn=0,loading=true,dead=false,generation=0,frame=0,validQuantity=true,busy=false;
  let drag,writeTimer,changed=false,issue='',stamp=null;
  const label=(key,words,opts)=>`<label>${words}<select data-uv-key="${key}">${shopOption(opts,plan[key])}</select></label>`;
  const range=(key,words,min,max,suffix)=>`<label class="uv-range"><span>${words} <output data-for="${key}"></output></span><input type="range" data-uv-key="${key}" min="${min}" max="${max}" value="${plan[key]}" data-suffix="${suffix}"></label>`;
  function saveDraft(){
    if(!plan||!session)return;
    Object.assign(session,{plan:{...plan},file,qty,stamp});uvSessions.set(sessionKey,session);
    clearTimeout(writeTimer);if(!editId&&changed)writeTimer=setTimeout(()=>shopRecord(sessionKey,()=>({plan:{...session.plan},file:session.file,qty:session.qty})).catch(()=>{}),300);
  }
  function productControls(){
    const p=Q.shopItems[plan.sku],stock=Object.fromEntries(p.materials.map(k=>[k,Q.uvStocks[k]]));
    editor.innerHTML=`<label>${t('Product','المنتج')}<select id="uv-product" ${editId?'disabled':''}>${shopOption(Object.fromEntries(Object.entries(Q.shopItems).filter(([,v])=>v.group==='uv').map(([k,v])=>[k,v.name])),plan.sku)}</select></label>
      <div class="uv-fields">${label('material',t('Material','الخامة'),stock)}${label('side',t('Print side','وجه الطباعة'),['acrylic','glass'].includes(plan.material)?Q.uvSides:{front:Q.uvSides.front})}</div>
      <fieldset><legend>${t('Artwork and lettering','الرسم والنص')}</legend>${label('art',t('Artwork','الرسم'),Q.uvArt)}
      <label class="uv-upload">${t('Upload PNG, JPG or WebP · up to 10 MB','ارفع ملف PNG أو JPG أو WebP حتى ١٠ ميغابايت')}<span class="uv-pick">${t('Choose artwork','اختر ملف التصميم')}</span><input id="uv-file" type="file" accept="image/png,image/jpeg,image/webp"></label><small id="uv-file-name" dir="auto"></small>
      <label>${t('Personalised text','النص المخصّص')}<input data-uv-key="text" dir="auto" type="text" maxlength="80" value="${esc(plan.text)}" placeholder="${t('Your name or message','اسمك أو رسالتك')}"></label>
      <div class="uv-fields">${label('ink',t('Text colour','لون النص'),Q.uvInks)}${label('textRow',t('Text position','موضع النص'),{upper:['Top','أعلى'],centre:['Centre','وسط'],lower:['Bottom','أسفل']})}</div>
      <details><summary>${t('Size and placement','المقاس والموضع')}</summary>${range('scale',t('Artwork size','حجم الرسم'),15,100,'%')}${range('x',t('Horizontal position','الموضع الأفقي'),0,100,'%')}${range('y',t('Vertical position','الموضع الرأسي'),0,100,'%')}${range('angle',t('Artwork rotation','زاوية الرسم'),-180,180,'°')}${range('textSize',t('Text size','حجم النص'),6,24,'%')}</details></fieldset>
      <fieldset><legend>${t('Ink and finish','الحبر والتشطيب')}</legend><div class="uv-fields">${label('white',t('White ink','الحبر الأبيض'),Q.uvWhite)}${label('finish',t('Finish','التشطيب'),Q.uvFinishes)}</div>
      <div id="uv-coverage">${label('target',t('Apply finish to','موضع تطبيق التشطيب'),Q.uvTargets)}</div><div id="uv-relief">${label('relief',t('Texture depth','بروز الملمس'),Q.uvRelief)}</div></fieldset>
      <dl class="uv-facts" id="uv-facts"></dl><p id="uv-file-check" class="uv-caption"></p>
      <div class="uv-cost"><label>${t('Quantity','الكمية')}<input id="uv-qty" type="text" inputmode="numeric" value="${qty}" maxlength="5"></label><div><small>${t('Sample total incl. setup','تقدير شامل التجهيز')}</small><strong id="uv-price"></strong></div></div>
      <div class="uv-actions"><button class="shop-btn" id="uv-add" type="button">${editId?t('Save changes to bag','حفظ التعديلات في السلّة'):t('Add design to bag','أضف التصميم إلى السلّة')}</button><button id="uv-quote" type="button">${t('Request this quote','اطلب عرضاً لهذا التصميم')}</button><button id="uv-download" type="button">${t('Download proof PNG','تنزيل المعاينة بصيغة PNG')}</button></div><p id="uv-status" role="status"></p>`;
    editor.setAttribute('aria-busy','false');
  }
  function paint(){
    frame=0;if(dead||!plan)return;
    renderer.draw(canvas,plan,image,{mode,light,turn});canvas.dataset.view=mode;
  }
  function schedule(){if(!frame)frame=requestAnimationFrame(paint);}
  function update(){
    if(dead||!plan||!$('#uv-facts'))return;
    const p=Q.shopItems[plan.sku],area=Q.uvArea(plan.sku),placement=Q.uvPlacement(plan);
    $('#uv-title').textContent=shopPair(p.name);$('#uv-method').textContent=shopPair(Q.uvMethods[p.method]);
    $('#uv-file-name').textContent=plan.art==='upload'&&file?file.name:'';
    $('#uv-coverage').hidden=plan.finish==='matte';$('#uv-relief').hidden=plan.finish!=='raised';
    for(const control of editor.querySelectorAll('input[type=range]'))editor.querySelector('[data-for='+control.dataset.uvKey+']').textContent=shopNumber(plan[control.dataset.uvKey])+control.dataset.suffix;
    const rows=[[t('Printable area','مساحة الطباعة'),shopNumber(area.w)+' × '+shopNumber(area.h)+t(' mm',' مم')],[t('Setup per design','تجهيز التصميم'),shopMoney(p.setup)],[t('Per piece','للقطعة'),shopMoney(Q.unitPrice(plan.sku,plan))]];
    if(placement.ppi)rows.push([t('Resolution at this size','دقّة الصورة بهذا المقاس'),shopNumber(placement.ppi)+' PPI']);
    $('#uv-facts').innerHTML=rows.map(([k,v])=>`<div><dt>${k}</dt><dd><bdi>${v}</bdi></dd></div>`).join('');
    $('#uv-file-check').textContent=placement.ppi&&placement.ppi<150?t('Fine details may appear soft at this size. Try a larger image or reduce its printed width.','قد تبدو التفاصيل الدقيقة غير حادّة بهذا المقاس. جرّب صورة أكبر أو صغّر عرض الطباعة.'):'';
    $('#uv-price').textContent=validQuantity?shopMoney(p.setup+qty*Q.unitPrice(plan.sku,plan)):'—';
    const noArt=plan.art==='upload'&&(!file||!image),valid=Q.validUV(plan,plan.art==='upload'?file?.name:'');
    const help=!validQuantity?t('Enter a quantity between 1 and 10,000.','أدخل كمية من ١ إلى ١٠٬٠٠٠.'):noArt?t('Choose an image to preview.','اختر صورة للمعاينة.'):!valid?t('Add artwork or text that matches the selected finish coverage.','أضف رسماً أو نصاً يتوافق مع تغطية التشطيب المختارة.'):'';
    for(const id of ['uv-add','uv-quote','uv-download'])$('#'+id).disabled=loading||busy||!!help;
    $('#uv-status').textContent=issue||help;
    $('#uv-layer-save').hidden=!['flat','white','finish'].includes(mode);$('#uv-layer-save').disabled=loading||busy||!!help;
    $('#uv-lighting').hidden=!['object','macro'].includes(mode);
    host.querySelectorAll('[data-uv-view]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.uvView===mode)));
    $('#uv-caption').textContent=plan.side==='reverse'&&['flat','white','finish'].includes(mode)?t('Previewed from the front. The downloaded print layer is mirrored for back printing.','تظهر المعاينة من الأمام. تُعكس طبقة الطباعة في الملف المُنزّل للطباعة على الظهر.'):mode==='white'?t('White marks show the underbase. Dark areas receive no white ink.','المساحات البيضاء توضّح طبقة الحبر الأبيض، والداكنة تبقى دون حبر أبيض.'):mode==='finish'?t('White marks show varnish or texture coverage. The PNG preserves transparent areas.','تبيّن المساحات البيضاء تغطية الورنيش أو البروز. يحافظ ملف PNG على شفافية المناطق الأخرى.'):mode==='flat'&&p.method==='round'?t('Unwrapped artwork with space reserved for the seam.','الرسم مفروش مع ترك مساحة للفاصل.'):plan.side==='reverse'?t('Viewed from the front. Ink and texture are applied to the back of the clear surface.','تُعرض القطعة من الأمام ويُطبّق الحبر والملمس على ظهر السطح الشفاف.'):t('Digital finish preview. The studio confirms colour and texture on the selected stock.','معاينة رقمية للتشطيب. يؤكّد الاستوديو اللون والملمس على الخامة المختارة.');
    schedule();
  }
  async function upload(selected){
    if(!selected)return;const token=++generation;
    issue=t('Reading artwork…','جارٍ قراءة التصميم…');loading=true;update();
    try{
      if(!/\.(png|jpe?g|webp)$/i.test(selected.name)||selected.name.length>200)throw Error();
      const decoded=await uvReadImage(selected);
      if(dead||token!==generation)return;
      image=decoded;file=selected;Object.assign(plan,{art:'upload',fileName:file.name,pixels:[image.naturalWidth,image.naturalHeight]});editor.querySelector('[data-uv-key=art]').value='upload';issue='';changed=true;saveDraft();
    }catch{if(!dead&&token===generation)issue=t('Choose a readable PNG, JPG or WebP up to 10 MB and 40 megapixels.','اختر صورة PNG أو JPG أو WebP قابلة للقراءة، حتى ١٠ ميغابايت و٤٠ ميغابكسل.');}
    finally{if(!dead&&token===generation){loading=false;update();}}
  }
  function input(e){
    const el=e.target,key=el.dataset.uvKey;
    if(!plan)return;
    if(el.id==='uv-product'){if(e.type==='change')location.hash=uvPath(el.value);return;}
    if(el.id==='uv-file'){if(e.type==='change')upload(el.files[0]);return;}
    if(el.id==='uv-light'||el.id==='uv-turn'){light=Number($('#uv-light').value);turn=Number($('#uv-turn').value);schedule();return;}
    issue='';
    if(el.id==='uv-qty'){validQuantity=!!shopCount(el.value);if(validQuantity)qty=shopCount(el.value);el.setAttribute('aria-invalid',String(!validQuantity));}
    if(key){
      if(el.tagName==='SELECT'&&e.type==='input')return;
      plan[key]=el.type==='range'?Number(el.value):el.value;
      if(key==='material'){if(!['glass','acrylic'].includes(plan.material))plan.side='front';productControls();}
      if(key==='art'&&plan.art!=='upload'){++generation;loading=false;delete plan.fileName;delete plan.pixels;}
      if(key==='art'&&plan.art==='upload'&&file&&image){plan.fileName=file.name;plan.pixels=[image.naturalWidth,image.naturalHeight];}
    }
    if(key||el.id==='uv-qty'){changed=true;saveDraft();update();}
  }
  function proof(){
    const out=uvCanvas(1360,1450),ctx=out.getContext('2d'),scene=uvCanvas(1260,785),ar=lang==='ar',align=ar?'right':'left',x=ar?1290:70;
    renderer.draw(scene,plan,image,{mode:'object',turn,light});ctx.fillStyle='#f5f3ed';ctx.fillRect(0,0,out.width,out.height);
    ctx.direction=ar?'rtl':'ltr';ctx.textAlign=align;ctx.fillStyle='#18254a';ctx.font='600 44px "UV Arabic", Arial';ctx.fillText('Dukaan · '+shopPair(Q.shopItems[plan.sku].name),x,75);ctx.drawImage(scene,50,110);
    const lines=[shopPair(Q.uvStocks[plan.material])+' · '+shopPair(Q.uvFinishes[plan.finish]),...Q.uvSpecRows(plan,lang).slice(1).map(([k,v])=>k+' · '+v)];
    ctx.font='500 25px "UV Arabic", Arial';lines.forEach((s,i)=>ctx.fillText(s,x,952+i*36,1220));
    ctx.font='500 23px "UV Arabic", Arial';ctx.fillText(t('Digital proof · studio sample review before production','معاينة رقمية · يراجع الاستوديو العيّنة قبل الإنتاج'),x,1410);
    out.toBlob(blob=>{if(blob&&!dead)uvDownload(blob,'dukaan-'+plan.sku+'-'+lang+'-proof.png');},'image/png');
  }
  host.addEventListener('input',input);host.addEventListener('change',input);
  host.addEventListener('click',async e=>{
    const btn=e.target.closest('button');if(!btn||!plan)return;
    if(btn.dataset.uvView){mode=btn.dataset.uvView;update();return;}
    if(btn.disabled||busy)return;
    if(btn.id==='uv-download'){proof();return;}
    if(btn.id==='uv-layer-save'){
      btn.disabled=true;try{const layer=await uvExportLayer(plan,image,mode);if(!dead)uvDownload(layer,'dukaan-'+plan.sku+'-'+mode+'-300ppi.png');}
      catch{issue=t('Could not prepare the print layer. Try again.','تعذّر تجهيز طبقة الطباعة. حاول مجدداً.');}finally{if(!dead)update();}return;
    }
    if(btn.id==='uv-quote'){
      pendingFile=plan.art==='upload'?file:null;draft={kind:'uv',serviceCode:'uv-printing',uvPlan:structuredClone(plan),quantity:qty,filename:pendingFile?.name||''};location.hash='#/contact/uv-printing';return;
    }
    if(btn.id==='uv-add'){
      busy=true;update();try{await saveShopLine({sku:plan.sku,quantity:qty,note:session.note||'',uvPlan:plan,file:plan.art==='upload'?file:null},editId,stamp);if(!dead)location.hash='#/shop/bag';}
      catch(e){issue=shopFailure(e);}finally{busy=false;if(!dead)update();}
    }
  });
  canvas.onpointerdown=e=>{if(['object','macro'].includes(mode)){drag={x:e.clientX,turn,light};canvas.setPointerCapture(e.pointerId);}};
  canvas.onpointermove=e=>{if(drag){const dx=e.clientX-drag.x;turn=Math.round(((drag.turn+dx*.6+540)%360)-180);light=Math.round(Math.max(-175,Math.min(175,drag.light+dx*.45)));$('#uv-turn').value=turn;$('#uv-light').value=light;schedule();}};
  canvas.onpointerup=canvas.onpointercancel=()=>{drag=null;};
  canvas.onkeydown=e=>{if(['ArrowLeft','ArrowRight'].includes(e.key)){e.preventDefault();turn=Math.round(((turn+(e.key==='ArrowRight'?12:-12)+540)%360)-180);$('#uv-turn').value=turn;schedule();}};
  (async()=>{
    try{
      let stored=uvSessions.get(sessionKey);
      if(editId){const line=(await getShopBag()).lines.find(l=>l.id===editId&&l.sku===requested&&l.uvPlan);if(!line)throw Error('stale');
        if(!stored||stored.stamp!==line.stamp)stored={plan:line.uvPlan,file:line.file,qty:line.quantity,stamp:line.stamp,note:line.note};}
      else if(!stored){try{stored=await shopRecord(sessionKey);}catch{}}
      if(dead)return;session=stored||{};plan=session.plan?.sku===requested?{...session.plan}:Q.uvDefaults(requested);file=session.file||null;qty=shopCount(session.qty)||1;stamp=session.stamp;
      if(file)try{image=await uvReadImage(file);}catch{file=null;image=null;}
      if(dead)return;loading=false;productControls();update();document.fonts?.load('500 32px "UV Arabic"','دكان').then(()=>{if(!dead){renderer.clear();schedule();}});
    }catch(e){if(!dead)editor.innerHTML=`<p>${esc(shopFailure(e))}</p><a href="#/shop/bag">${t('Open bag','فتح السلّة')}</a>`;}
  })();
  return ()=>{dead=true;cancelAnimationFrame(frame);++generation;renderer.clear();if(changed)saveDraft();};
}
