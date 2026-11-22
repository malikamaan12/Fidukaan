/* The placement map uses the same face coordinates as the STL. Its controls work in either reading direction. */
function printLogoMessage(code){
  const messages={
    logoType:['Choose a PNG, JPG, WebP or SVG logo.','اختر شعاراً بصيغة PNG أو JPG أو WebP أو SVG.'],
    logoSize:['Choose a logo up to 5 MB.','اختر شعاراً بحجم لا يتجاوز ٥ م.ب.'],
    logoEmpty:['No outline was found. Try a transparent or contrasting background.','لم يظهر محيط للشعار. جرّب خلفية شفافة أو متباينة اللون.'],
    logoSvg:['Use a static SVG with embedded artwork, or export it as a transparent PNG.','استخدم ملف SVG ثابتاً يتضمّن الرسم، أو صدّره بصيغة PNG بخلفية شفافة.'],
    logoDetail:['This outline has too many small details. Upload a simpler version.','يتضمّن محيط الشعار تفاصيل دقيقة كثيرة. ارفع نسخة أبسط.'],
    logoImage:['This image could not be read. Try another logo file.','تعذّرت قراءة الصورة. جرّب ملف شعار آخر.']
  };
  return pmLabel(messages[code]||messages.logoImage);
}
function bindPrintLogoEditor(controls,{state,engine,applyLogo,commit,refresh}){
  const t=pmText,find=id=>controls.querySelector('#'+id);
  let dead=false,watching=null,drag=null,observer=null,observed=null,lastDraw=null;
  function panel(){return controls.querySelector('[data-print-logo]');}
  function busy(){return !!state.logoJob&&state.mode==='design'&&state.logoJob.kind===state.shape.kind;}
  function cancel(){
    state.logoJob=null;state.logoIssue='';drag=null;
  }
  function slider(key,label,min,max,step,value,unit){
    const id='pm-logo-'+key;
    return `<div class="pm-knob"><div><label for="${id}">${label}</label><output for="${id}">${pmNum(value)}${unit}</output></div>
      <input id="${id}" data-logo-key="${key}" type="range" min="${min}" max="${max}" step="${step}" value="${value}" ${key==='x'||key==='y'?'dir="ltr"':''}></div>`;
  }
  function render(){
    const p=panel();
    if(observed){observer?.disconnect();observed=null;lastDraw=null;}
    if(busy()&&watching!==state.logoJob)watch(state.logoJob);
    if(!p)return;
    const a=state.shape.logo,pending=busy();
    const uploadLabel=a?t('Replace logo','استبدال الشعار'):t('Upload logo','رفع شعار');
    const jobText=pending?t('Tracing your logo…','جارٍ استخراج محيط الشعار…'):state.logoIssue?printLogoMessage(state.logoIssue):'';
    p.innerHTML=`<div class="pm-logo-heading"><h2>${t('Your logo','شعارك')}</h2><div class="pm-logo-actions"><label class="pm-logo-upload">${uploadLabel}
      <input id="pm-logo-file" type="file" aria-label="${uploadLabel}" accept=".png,.jpg,.jpeg,.webp,.svg"></label>
      ${a?`<button type="button" id="pm-logo-remove">${t('Remove','إزالة')}</button>`:''}</div></div>
      ${a?`<div class="pm-logo-file"><bdi>${esc(a.name)}</bdi></div>`:`<p class="pm-logo-help">${t('PNG, JPG, WebP or SVG · Up to 5 MB. Use a transparent or plain contrasting background for a single-colour relief.','‏PNG أو JPG أو WebP أو SVG · حتى ٥ م.ب. استخدم خلفية شفافة أو سادة بلون متباين لبروز أو حفر أحادي اللون.')}</p>`}
      <p class="pm-logo-status" role="status">${jobText}${!pending&&state.logoIssue&&a?' '+t('Your previous logo is still on the model.','يظل شعارك السابق على النموذج.'):''}</p>
      ${a?`<div class="pm-logo-layout"><div class="pm-logo-map-head"><strong>${t('Logo placement','موضع الشعار')}</strong>
        <div><button type="button" class="pm-mobile-logo" id="pm-logo-preview">${t('View in 3D','عرض ثلاثي الأبعاد')}</button><button type="button" id="pm-logo-centre">${t('Centre','توسيط')}</button></div></div>
        <canvas id="pm-logo-map" tabindex="0" role="group" aria-label="${t('Logo placement on the front face','موضع الشعار على الوجه الأمامي')}" aria-describedby="pm-logo-instruction"></canvas>
        <small id="pm-logo-instruction">${t('Drag on this top view or use the arrow keys. Text adjusts around your logo.','اسحب على المسقط العلوي أو استخدم مفاتيح الأسهم. يتكيّف موضع النص حول الشعار.')}</small>
        ${slider('size',t('Logo size','حجم الشعار'),10,85,1,a.size,'%')}
        <div class="pm-logo-positions">${slider('x',t('Horizontal position','الموضع الأفقي'),0,100,1,a.x,'%')}${slider('y',t('Vertical position','الموضع الرأسي'),0,100,1,a.y,'%')}</div>
        ${pmSelect('pm-logo-style',t('Logo finish','تشطيب الشعار'),ServiceQuotes.printSurfaces,a.style)}
        ${slider('depth',t('Relief depth','عمق البروز أو الحفر'),.4,2,.1,a.depth,t(' mm',' مم'))}</div>`:''}`;
    if(a){
      const canvas=find('pm-logo-map');observed=canvas;observer??=new ResizeObserver(()=>draw(true));observer.observe(canvas);
      draw(true);
    }
  }
  function draw(force=false){
    const canvas=find('pm-logo-map'),s=state.shape,a=s.logo,api=engine();
    if(!a||!canvas||!api)return;
    const {logo}=ServiceQuotes.faceLayout(s),tag=t(' mm',' مم'),n=v=>pmNum(v*state.settings.scale/100);
    const values={size:n(logo.width)+' × '+n(logo.height)+tag,x:n(logo.leftMM)+tag+t(' from left',' من اليسار'),
      y:n(logo.topMM)+tag+t(' from top',' من الأعلى'),depth:n(a.depth)+tag};
    for(const key of ['size','x','y','depth']){
      const input=find('pm-logo-'+key);if(!input)continue;input.value=a[key];
      input.setAttribute('aria-valuetext',values[key]);input.previousElementSibling.querySelector('output').textContent=values[key];
    }
    const letters=state.loaded?.letterProfile;
    if(force||!lastDraw||s!==lastDraw.shape||letters!==lastDraw.letters){
      api.drawLogoPlacement(canvas,s,letters);lastDraw={shape:s,letters};
    }
  }
  function setLogo(logo,save){
    applyLogo(logo);if(save)commit();draw();
  }
  async function watch(job){
    watching=job;
    try{
      const artwork=await job.task;
      if(dead||state.logoJob!==job||state.shape.kind!==job.kind||state.mode!=='design')return;
      const previous=state.shape.logo;
      const next=previous?{...artwork,size:previous.size,x:previous.x,y:previous.y,style:previous.style,depth:previous.depth}:
        {...artwork,x:state.shape.text.trim()?12:50};
      state.logoJob=null;state.logoIssue='';setLogo(next,true);
    }catch(e){
      if(dead||state.logoJob!==job)return;
      state.logoJob=null;state.logoIssue=e.message||'logoImage';
    }
    if(!dead){render();refresh();}
  }
  function pick(file){
    if(!file)return;
    state.logoIssue='';
    const job={kind:state.shape.kind,task:import('./interactive/viewer.js').then(api=>api.readLogoArtwork(file))};
    state.logoJob=job;watch(job);render();refresh();
  }
  function onChange(event){
    const el=event.target;
    if(el.id==='pm-logo-file'){if(event.type==='change')pick(el.files[0]);return;}
    const key=el.dataset.logoKey||(el.id==='pm-logo-style'?'style':'');
    if(!key||!state.shape.logo)return;
    const value=key==='style'?el.value:Number(el.value);
    if(state.shape.logo[key]!==value)setLogo({...state.shape.logo,[key]:value},false);
    if(event.type==='change')commit();
  }
  function onClick(e){
    if(e.target.closest('#pm-logo-remove')){
      cancel();setLogo(null,true);render();find('pm-logo-file')?.focus({preventScroll:true});
    }else if(e.target.closest('#pm-logo-centre')&&state.shape.logo)setLogo({...state.shape.logo,x:50,y:50},true);
  }
  const clamp=n=>Math.max(0,Math.min(100,Math.round(n)));
  function point(canvas,e){
    const r=canvas.getBoundingClientRect(),frame=ServiceQuotes.placementFrame(state.shape,r.width,r.height);
    return {x:(e.clientX-r.left-frame.cx)/frame.scale,y:(frame.cy-e.clientY+r.top)/frame.scale};
  }
  function move(canvas,e){
    const position=point(canvas,e),layout=ServiceQuotes.faceLayout(state.shape),a=state.shape.logo,l=layout.logo;
    const x=clamp((position.x-drag.dx-layout.face.left-l.width/2)/l.travelX*100);
    const y=clamp((layout.face.top-l.height/2-position.y+drag.dy)/l.travelY*100);
    if(x!==a.x||y!==a.y)setLogo({...a,x,y},false);
  }
  function pointer(e){
    const canvas=e.target;if(canvas.id!=='pm-logo-map'||!state.shape.logo)return;
    if(e.type==='pointerdown'){
      if(e.button!==0||drag)return;
      const p=point(canvas,e),l=ServiceQuotes.faceLayout(state.shape).logo;
      const onLogo=Math.abs(p.x-l.x)<=l.width/2&&Math.abs(p.y-l.y)<=l.height/2;
      drag={id:e.pointerId,dx:onLogo?p.x-l.x:0,dy:onLogo?p.y-l.y:0};
      canvas.setPointerCapture(e.pointerId);canvas.focus({preventScroll:true});move(canvas,e);
    }else if(drag?.id===e.pointerId){
      if(e.type==='pointermove')move(canvas,e);
      else{
        if(e.type==='pointerup')move(canvas,e);drag=null;commit();
        if(canvas.hasPointerCapture(e.pointerId))canvas.releasePointerCapture(e.pointerId);
      }
    }
  }
  function keys(e){
    if(e.target.id!=='pm-logo-map'||!state.shape.logo)return;
    const step=e.shiftKey?10:1,d={ArrowLeft:[-step,0],ArrowRight:[step,0],ArrowUp:[0,-step],ArrowDown:[0,step]}[e.key];
    if(!d)return;e.preventDefault();
    const a=state.shape.logo;setLogo({...a,x:clamp(a.x+d[0]),y:clamp(a.y+d[1])},true);
  }
  controls.addEventListener('input',onChange);controls.addEventListener('change',onChange);controls.addEventListener('click',onClick);controls.addEventListener('keydown',keys);
  for(const event of ['pointerdown','pointermove','pointerup','pointercancel','lostpointercapture'])controls.addEventListener(event,pointer);
  return {render,draw,busy,cancel,dispose(){dead=true;observer?.disconnect();drag=null;}};
}
