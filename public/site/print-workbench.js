function printPlateControls() {
  const t=pmText;
  return `<section class="pm-plate"><h2>${t('Plan the build plate','تخطيط منصّة الطباعة')}</h2>
    <p id="pm-plate-empty" class="pm-note">${t('Prepare a design or upload a model to plan its placement.','جهّز تصميماً أو ارفع نموذجاً لتخطيط توزيعه.')}</p>
    <div id="pm-plate-planner" hidden>
      <div class="pm-length"><label class="pm-field">${t('Longest side (mm)','أطول بُعد (مم)')}<input id="pm-target-length" type="text" inputmode="decimal" maxlength="12" dir="ltr"></label>
      <button type="button" id="pm-set-length">${t('Apply length','تطبيق الطول')}</button></div>
      <p class="pm-note" id="pm-size-result" role="status"></p>
      <button type="button" id="pm-fit-bed" hidden>${t('Scale down to fit the printer','تصغير النموذج ليلائم الطابعة')}</button>
      <details class="pm-bases" open><summary>${t('Compare orientations','مقارنة اتجاهات الطباعة')}</summary>
      <p class="pm-note">${t('Compare height and steep downward-facing surface above the bed. The suggested base uses those measurements and bed contact. The studio confirms supports.','قارِن الارتفاع ومساحة الأسطح الشديدة الميل نحو الأسفل فوق المنصّة. يُقترح اتجاه القاعدة وفق هذه القياسات والتلامس مع المنصّة، ويحدّد الفريق الدعامات.')}</p>
      <div class="pm-base-table"><table><thead><tr><th>${t('Base','القاعدة')}</th><th>${t('Height','الارتفاع')}</th><th>${t('Downward area','المساحة المتّجهة للأسفل')}</th></tr></thead><tbody>${Object.entries(ServiceQuotes.printAxes).map(([axis,label])=>`<tr><td><button type="button" data-pm-base="${axis}" aria-pressed="false">${esc(pmLabel(label))}</button></td><td data-pm-height="${axis}"></td><td data-pm-down="${axis}"></td></tr>`).join('')}</tbody></table></div>
      <p id="pm-base-advice" class="pm-note"></p></details>
      <div class="pm-plate-heading"><h3>${t('Copies on the plate','توزيع النسخ')}</h3><label class="pm-field">${t('Copy spacing','التباعد بين القطع')}<select id="model-plateGap">${ServiceQuotes.printGaps.map(gap=>`<option value="${gap}">${pmNum(gap)} ${t('mm','مم')}</option>`).join('')}</select></label></div>
      <p class="pm-note" id="pm-layout-unavailable" hidden></p>
      <div id="pm-plate-layout" hidden><div class="pm-plate-modes" role="group" aria-label="${t('Plate view','عرض المنصّة')}"><button type="button" data-plate-view="map" aria-pressed="true">${t('Top plan','المسقط العلوي')}</button><button type="button" data-plate-view="orbit" aria-pressed="false">${t('3D plate','المنصّة ثلاثية الأبعاد')}</button></div>
      <div class="pm-plate-image"><canvas id="pm-plate-map" role="img"></canvas></div><div id="pm-plate-orbit" class="pm-viewport" tabindex="0" role="group" data-lenis-prevent aria-label="${t('3D build plate. Drag to orbit or use the arrow keys.','منصّة الطباعة ثلاثية الأبعاد. اسحب للتدوير أو استخدم مفاتيح الأسهم.')}" hidden></div>
      <div class="pm-sheet-nav"><label class="pm-field">${t('Preview build','معاينة الدفعة')}<select id="pm-plate-select"></select></label><span id="pm-bed-size"></span></div>
      <dl class="pm-check-rows" id="pm-batch-readings"></dl>
      <button type="button" id="pm-plate-download">${t('Download this plate as STL','تنزيل هذه المنصّة بصيغة STL')}</button><p id="pm-plate-note" class="pm-note" role="status"></p></div>
    </div></section>`;
}
function printProjectControls() {
  const t=pmText;
  return `<details class="pm-project"><summary>${t('Editable project file','ملف المشروع القابل للتعديل')}</summary>
    <p>${t('Save a copy with the artwork, source model and print settings. Open it on another device to continue editing.','احفظ نسخة تشمل التصميم والنموذج الأصلي وإعدادات الطباعة، ثم افتحها على جهاز آخر لمتابعة التعديل.')}</p>
    <div><button type="button" id="pm-project-save" disabled>${t('Save project','حفظ المشروع')}</button><button type="button" id="pm-project-open">${t('Open project','فتح مشروع')}</button>
    <input type="file" id="pm-project-file" accept=".dukaan3d" hidden></div><p id="pm-project-note" class="pm-note" role="status"></p></details>`;
}
function bindPrintPlate(host, settings, engine, applyScale) {
  const $=selector=>host.querySelector(selector), t=pmText, mm=t(' mm',' مم'), mm2=t(' mm²',' مم²');
  let source, surfaces, current, last=false, displayedCanvas, drawn=null, resizeObserver, inputKey='';
  let view='map',stage,stageHost,stageSource,stageKey='';
  function closeStage(){stage?.dispose();stage=null;stageHost=null;stageSource=null;stageKey='';}
  function renderView(){
    if(!current?.layout)return;
    const {layout,points,faces,height}=current, orbit=$('#pm-plate-orbit');
    const available=faces*(last?layout.last:layout.first)<=engine().platePreviewLimit;
    if(!available)view='map';
    const active=view==='orbit', map=$('#pm-plate-map').parentElement;
    map.hidden=active;orbit.hidden=!active;
    for(const button of host.querySelectorAll('[data-plate-view]')){
      button.disabled=button.dataset.plateView==='orbit'&&!available;
      button.setAttribute('aria-pressed',String(button.dataset.plateView===view));
    }
    if(!active){closeStage();paint();return;}
    if(stageHost!==orbit){closeStage();stage=engine().printStage(orbit);stageHost=orbit;}
    const key=[layout.gap,layout.first,layout.last,layout.bed[0],last,settings.scale,settings.axis,settings.units].join('/');
    if(stageKey!==key||stageSource!==points){
      stage.model(engine().platePreview(points,layout,last),[layout.bed[0],layout.bed[1],height],layout.bed,true);
      stageSource=points;stageKey=key;
    }
    stage.style({mode:'solid',colour:settings.colour,finish:settings.finish});
  }
  function paint() {
    const canvas=$('#pm-plate-map');
    if(!current?.layout || !canvas || canvas.offsetWidth<1)return;
    if(displayedCanvas!==canvas){
      resizeObserver?.disconnect();displayedCanvas=canvas;drawn=null;
      if(globalThis.ResizeObserver){resizeObserver=new ResizeObserver(paint);resizeObserver.observe(canvas);}
    }
    const {layout,points}=current;
    const key=[canvas.clientWidth,layout.gap,layout.first,layout.last,layout.bed[0],last].join('/');
    if(drawn?.points===points && drawn.key===key)return;
    drawn={points,key};engine().drawPlate(canvas,points,layout,last);
  }
  function render(plan,prepared,quantityValid) {
    const panel=$('#pm-plate-planner');
    if(!panel){closeStage();resizeObserver?.disconnect();displayedCanvas=null;current=null;return;}
    const empty=$('#pm-plate-empty');panel.hidden=!plan;empty.hidden=!!plan;
    current=null;if(!plan){closeStage();return;}
    const bed=ServiceQuotes.printProfiles[settings.material].bed, unit=ServiceQuotes.unitMM[plan.units], factor=unit*plan.scale/100;
    if(source!==prepared.source){source=prepared.source;surfaces=engine().inspectBases(source.vertices,plan.mesh);}
    const m=ServiceQuotes.printMetrics(plan,settings.material), modelLength=Math.max(...plan.mesh.size)*unit;
    const maxScale=ServiceQuotes.fitScale(plan.mesh.size,unit,plan.axis,bed), length=$('#pm-target-length');
    const lengthKey=[modelLength,plan.scale].join('/');
    if(!length.value||inputKey!==lengthKey){length.value=Number((modelLength*plan.scale/100).toFixed(3));inputKey=lengthKey;$('#pm-size-result').textContent='';}
    const fit=$('#pm-fit-bed');fit.hidden=m.fits||maxScale===null;
    if(!m.fits&&maxScale===null)$('#pm-size-result').textContent=t('This model exceeds the bed at the minimum scale. Check file units or request studio review.','يتجاوز النموذج المنصّة عند أدنى مقياس. تحقّق من وحدة الملف أو اطلب مراجعة الاستوديو.');
    const bases=ServiceQuotes.compareBases(plan.mesh,factor,bed,surfaces);
    for(const option of bases.candidates){
      const button=$('[data-pm-base='+option.axis+']');
      button.setAttribute('aria-pressed',String(plan.axis===option.axis));
      $('[data-pm-height='+option.axis+']').textContent=pmNum(option.height)+mm+(option.fits?'':t(' · Oversize',' · كبير'));
      $('[data-pm-down='+option.axis+']').textContent=option.downward==null?'—':pmNum(option.downward,1)+mm2;
    }
    const best=bases.candidates.find(option=>option.axis===bases.suggested);
    $('#pm-base-advice').textContent=!best.fits?t('Resize the part to fit one of these orientations.','عدّل حجم القطعة لتلائم أحد هذه الاتجاهات.'):
      t('Suggested base · ','القاعدة المقترحة · ')+pmLabel(ServiceQuotes.printAxes[best.axis])+(best.contact==null?t(' · Surface comparison needs a closed mesh.',' · تتطلب مقارنة الأسطح شبكة مغلقة.'):t(' · Bed contact ',' · مساحة التلامس ')+pmNum(best.contact,1)+mm2);
    if(m.turned)$('#pm-base-advice').textContent+=' '+t('This part turns 90° on the bed to fit at the selected scale.','تُدار هذه القطعة ٩٠° على المنصّة لتلائمها بالمقياس المختار.');
    $('#model-plateGap').value=settings.plateGap;
    const layout=quantityValid&&m.closed?ServiceQuotes.planPlate(m.dims,bed,settings.quantity,settings.plateGap):null;
    current={layout,points:prepared.points,modelLength,maxScale,height:m.dims[2],faces:plan.mesh.triangles};
    $('#pm-plate-layout').hidden=!layout;$('#pm-layout-unavailable').hidden=!!layout;
    if(!layout){closeStage();$('#pm-layout-unavailable').textContent=!quantityValid?t('Enter a valid order quantity to arrange copies.','أدخل كمية صحيحة لتوزيع النسخ.'):t('A closed model that fits the bed is needed for a batch layout.','يتطلب توزيع الدفعة نموذجاً مغلقاً يتّسع على المنصّة.');return;}
    if(layout.builds===1)last=false;
    const select=$('#pm-plate-select'), choices=layout.builds>1?['first','last']:['first'];
    const selectKey=layout.builds+'/'+layout.first+'/'+layout.last;
    if(select.dataset.key!==selectKey){
      select.innerHTML=choices.map(key=>{const final=key==='last';return `<option value="${key}">${t('Build ','الدفعة ')+pmNum(final?layout.builds:1)+' · '+pmNum(final?layout.last:layout.first)+t(' pcs',' قطعة')}</option>`;}).join('');select.dataset.key=selectKey;
    }
    select.value=last?'last':'first';select.disabled=layout.builds===1;
    const count=last?layout.last:layout.first;
    $('#pm-bed-size').textContent=bed.slice(0,2).map(v=>pmNum(v)).join(' × ')+mm;
    $('#pm-plate-map').setAttribute('aria-label',t('Top view of the build plate, ','منظر علوي للمنصّة، ')+pmNum(count)+t(' pieces',' قطعة'));
    const readings=[[t('Order quantity','كمية الطلب'),pmNum(settings.quantity)],[t('Capacity per plate','سعة المنصّة'),pmNum(layout.capacity)],[t('Builds required','الدفعات المطلوبة'),pmNum(layout.builds)],[t('Estimated order material','خامة الطلب التقديرية'),pmNum(m.grams*settings.quantity,1)+t(' g',' غ')]];
    $('#pm-batch-readings').innerHTML=readings.map(([k,v])=>`<div><dt>${k}</dt><dd>${v}</dd></div>`).join('');
    const tooLarge=count*current.faces>engine().plateTriangleLimit;
    $('#pm-plate-download').disabled=tooLarge;
    $('#pm-plate-note').textContent=tooLarge?t('This plate exceeds the browser mesh export limit. Download the single part and use the layout in your slicer.','تتجاوز هذه المنصّة حدّ تصدير الشبكة في المتصفح. نزّل القطعة المفردة واستخدم التوزيع في برنامج التقطيع.'):
      t('The STL keeps these positions in millimetres. Allow extra room for brims, rafts and supports in your slicer.','يحفظ ملف STL هذه المواضع بالمليمتر. خصّص مساحة إضافية للحواف وقواعد التثبيت والدعامات في برنامج التقطيع.');
    if(count*current.faces>engine().platePreviewLimit)$('#pm-plate-note').textContent+=' '+t('This batch is shown in top plan because of its mesh detail.','تُعرض هذه الدفعة بالمسقط العلوي لكثرة تفاصيل الشبكة.');
    renderView();
  }
  function click(button) {
    if(!current)return;
    if(button.dataset.plateView){view=button.dataset.plateView;renderView();return;}
    if(button.id==='pm-fit-bed'&&current.maxScale){applyScale(current.maxScale);return;}
    if(button.id==='pm-set-length'){
      const input=$('#pm-target-length'),text=input.value.trim().replace(/[٠-٩]/g,c=>String(c.charCodeAt(0)-1632)).replace(/[۰-۹]/g,c=>String(c.charCodeAt(0)-1776)).replace(/[٫,]/g,'.');
      const scale=Math.round(Number(text)/current.modelLength*100000000)/1000000;
      if(!/^\d+(\.\d+)?$/.test(text)||!Number.isFinite(scale)||scale<1||scale>500){$('#pm-size-result').textContent=t('Enter a length within the supported 1–500% scale.','أدخل طولاً يقع ضمن نطاق المقياس من ١ إلى ٥٠٠٪.');return;}
      inputKey='';applyScale(scale);$('#pm-size-result').textContent=t('Proportions preserved.','طُبّق الطول مع الحفاظ على النسب.');return;
    }
    if(button.id==='pm-plate-download'&&current.layout&&!button.disabled){
      const index=last?current.layout.builds:1;
      try { engine().downloadPrintBlob(engine().plateSTL(current.points,current.layout,last),'dukaan-build-'+index+'-mm.stl'); }
      catch { $('#pm-plate-note').textContent=t('Could not export this plate. Try the single-part STL.','تعذّر تصدير المنصّة. جرّب تنزيل ملف القطعة المفردة.'); }
    }
  }
  return {render,click,select(value){last=value==='last';},dispose(){closeStage();resizeObserver?.disconnect();}};
}
