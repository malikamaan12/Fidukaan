function uvWorkspaceBar(){
  const t=studioText;
  return `<div class="uv-command" aria-label="${t('Project tools','أدوات المشروع')}"><div><button type="button" id="uv-undo" disabled>↶ ${t('Undo','تراجع')}</button><button type="button" id="uv-redo" disabled>↷ ${t('Redo','إعادة')}</button></div><div><button type="button" id="uv-project" disabled>${t('Save editable project','حفظ مشروع قابل للتعديل')}</button><label class="uv-open">${t('Open project','فتح مشروع')}<input type="file" id="uv-open-project" accept=".zip,application/zip"></label></div><small id="uv-saved" role="status"></small></div>`;
}
function uvLayerName(layer,i){
  if(layer.type==='image')return layer.fileName;
  if(layer.type==='text')return layer.text||ServiceQuotes.uvLayerTypes.text[i];
  return ServiceQuotes.uvLayerTypes.qr[i];
}
function uvOptionsForSelection(plan,selected){
  const i=lang==='ar'?1:0,t=studioText;
  return [['base',t('Base artwork','الرسم الأساسي')],['letter',t('Main lettering','النص الرئيسي')],...(plan.layers||[]).map(l=>[String(l.id),uvLayerName(l,i)])].map(([k,s])=>`<option value="${k}" ${k===selected?'selected':''}>${esc(s)}</option>`).join('');
}
function uvLayerPanel(plan,selected){
  const t=studioText,Q=ServiceQuotes,l=plan.layers?.find(x=>String(x.id)===selected),layers=plan.layers||[],at=layers.indexOf(l);
  const choice=(k,n,options,v)=>`<label>${n}<select data-layer-key="${k}">${shopOption(options,v)}</select></label>`;
  const range=(k,n,min,max,v,suffix)=>`<label class="uv-range"><span>${n}<output data-layer-out="${k}">${shopNumber(v)}${suffix}</output></span><input data-layer-key="${k}" data-suffix="${suffix}" type="range" dir="ltr" step="${['x','y'].includes(k)?'.01':'1'}" min="${min}" max="${max}" value="${v}"></label>`;
  let edit='';
  if(l){
    const content=l.type==='text'?`<label>${t('Layer text','نص الطبقة')}<input data-layer-key="text" maxlength="80" dir="auto" value="${esc(l.text)}"></label><div class="uv-fields">${choice('font',t('Typeface','الخط'),Q.uvFonts,l.font)}${choice('ink',t('Text colour','لون النص'),Q.uvInks,l.ink)}</div>${l.ink==='custom'?`<label class="uv-hex">${t('Custom ink colour','لون الحبر المخصّص')}<input type="color" data-layer-key="inkHex" value="${esc(l.inkHex||'#263c8a')}"></label>`:''}`:
      l.type==='qr'?`<label>${t('QR destination','رابط الرمز')}<input type="text" inputmode="url" dir="ltr" data-layer-key="url" maxlength="512" placeholder="https://example.com" value="${esc(l.url)}"></label>`:
      `<p dir="auto">${esc(l.fileName)}</p><button type="button" data-layer-action="replace">${t('Replace image','استبدل الصورة')}</button>`;
    edit=`${content}<div class="uv-fields">${range('size',t('Layer size','حجم الطبقة'),5,100,l.size,'%')}${range('angle',t('Rotation','الدوران'),-180,180,l.angle,'°')}${range('x',t('Horizontal position','الموضع الأفقي'),0,100,l.x,'%')}${range('y',t('Vertical position','الموضع الرأسي'),0,100,l.y,'%')}</div><label class="uv-check"><input type="checkbox" data-layer-key="coat" ${l.coat?'checked':''}>${t('Include in selected finish coverage','تضمين الطبقة في تغطية التشطيب المحدّدة')}</label>
      <div class="uv-layer-tools"><button type="button" data-layer-action="lower" ${at===0?'disabled':''}>${t('Move backward','أرسل للخلف')}</button><button type="button" data-layer-action="raise" ${at===layers.length-1?'disabled':''}>${t('Move forward','قدّم للأمام')}</button><button type="button" data-layer-action="remove">${t('Remove layer','احذف الطبقة')}</button></div>`;
  }else if(selected==='letter'){
    edit=`${choice('baseFont',t('Lettering typeface','خط النص الرئيسي'),Q.uvFonts,plan.letterPose?.font||'sans')}${range('baseAngle',t('Lettering rotation','زاوية النص'),-180,180,plan.letterPose?.angle||0,'°')}<button type="button" data-layer-action="preset">${t('Use preset text position','استخدم موضع النص الجاهز')}</button>`;
  }
  return `<fieldset class="uv-composition"><legend>${t('Layout layers','طبقات التصميم')}</legend><label>${t('Selected layer','الطبقة المحددة')}<select data-select-layer>${uvOptionsForSelection(plan,selected)}</select></label>
    <div class="uv-layer-tools"><button type="button" data-layer-action="image" ${layers.length>=Q.uvLayerLimit?'disabled':''}>+ ${t('Image','صورة')}</button><button type="button" data-layer-action="text" ${layers.length>=Q.uvLayerLimit?'disabled':''}>+ ${t('Text','نص')}</button><button type="button" data-layer-action="qr" ${layers.some(l=>l.type==='qr')||layers.length>=Q.uvLayerLimit?'disabled':''}>+ ${t('QR code','رمز QR')}</button></div>
    <input type="file" id="uv-extra-file" accept="image/png,image/jpeg,image/webp" hidden><div class="uv-layer-settings">${edit}</div><button type="button" class="uv-place" data-layer-action="layout">${t('Place on flat layout','اضبط الموضع على المخطّط')}</button></fieldset>`;
}
function uvBoardControls(){
  const t=studioText;
  return `<div class="uv-board-tools" id="uv-board-tools" hidden><label>${t('Move layer','تحريك الطبقة')}<select data-select-layer></select></label><label class="uv-check"><input id="uv-guide" type="checkbox" checked>${t('Show guides','إظهار الأدلة')}</label><div class="uv-measure"><span id="uv-layer-size"></span><label>${t('Centre X (mm)','مركز X (مم)')}<input data-uv-mm="x" inputmode="decimal" dir="ltr"></label><label>${t('Centre Y (mm)','مركز Y (مم)')}<input data-uv-mm="y" inputmode="decimal" dir="ltr"></label><button type="button" id="uv-set-mm">${t('Place','تطبيق الموضع')}</button></div><p>${t('Drag a layer to move it or drag its corner to resize. Arrow keys move it by 1 mm.','اسحب الطبقة لتحريكها أو اسحب زاويتها لتحجيمها. تحرّك الأسهم الطبقة بمقدار ١ مم.')}</p></div>`;
}
function uvChosenBox(plan,selected){
  if(selected==='base')return plan.art==='none'?null:ServiceQuotes.uvPlacement(plan);
  if(selected==='letter')return plan.text?uvBaseTextBox(plan):null;
  const l=plan.layers?.find(v=>String(v.id)===selected);return l?ServiceQuotes.uvLayerBox(ServiceQuotes.uvArea(plan),l):null;
}
function uvBoard(canvas,plan,selected,guides){
  const c=canvas.getContext('2d'),area=ServiceQuotes.uvArea(plan),r=uvFlatRect(canvas.width,canvas.height,area);
  const box=uvChosenBox(plan,selected);
  c.save();c.translate(r.x,r.y);
  if(guides){
    c.lineWidth=1.5;c.strokeStyle='#236b8f';c.setLineDash([6,5]);c.strokeRect(2*r.k,2*r.k,r.width-4*r.k,r.height-4*r.k);
    c.beginPath();c.moveTo(r.width/2,0);c.lineTo(r.width/2,r.height);c.moveTo(0,r.height/2);c.lineTo(r.width,r.height/2);c.stroke();c.setLineDash([]);
  }
  let handle=null;
  if(box){
    c.translate(box.cx*r.k,box.cy*r.k);c.rotate(box.angle);const w=box.width*r.k,h=box.height*r.k;
    c.lineWidth=4;c.strokeStyle='#fff';c.strokeRect(-w/2,-h/2,w,h);c.lineWidth=2;c.strokeStyle='#0a45bf';c.strokeRect(-w/2,-h/2,w,h);
    c.fillStyle='#073fbb';c.fillRect(w/2-7,h/2-7,14,14);c.strokeStyle='white';c.strokeRect(w/2-7,h/2-7,14,14);
    handle={x:r.x+(box.cx+box.width*.5*Math.cos(box.angle)-box.height*.5*Math.sin(box.angle))*r.k,y:r.y+(box.cy+box.width*.5*Math.sin(box.angle)+box.height*.5*Math.cos(box.angle))*r.k};
  }
  c.restore();return {r,box,handle};
}
function uvLayerHit(box,x,y){if(!box)return false;const dx=x-box.cx,dy=y-box.cy,c=Math.cos(box.angle),s=Math.sin(box.angle);return Math.abs(dx*c+dy*s)<=box.width/2&&Math.abs(-dx*s+dy*c)<=box.height/2;}

