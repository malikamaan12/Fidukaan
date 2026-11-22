function bindPrintQrEditor(controls,{state,engine,face,writeFace,commit,refresh,modelReady}){
  const t=pmText,find=id=>controls.querySelector('#pm-qr-'+id);
  let dead=false,observer=null,drag=null,lastMap=null,shownProof=null;
  const proofs={},jobs={},failures={};
  function onTag(){return state.mode==='design'&&state.shape.kind==='keytag';}
  const scanKey=side=>ServiceQuotes.qrScanKey(state.shape,side,state.settings.scale,state.settings.material,state.settings.layer);
  const raw=side=>state.qrDrafts[side]??face(side).qr?.url??'';
  function dirty(side){return raw(side).trim()!==(face(side).qr?.url||'');}
  function issue(){
    if(!onTag())return '';
    for(const side of ['front','back']){
      if(dirty(side))return pmSideName(side)+' · '+t('Apply or discard the edited link.','طبّق تعديل الرابط أو تراجع عنه.');
      if(face(side).qr&&state.qrScans[side]!==scanKey(side))return pmSideName(side)+' · '+t('Test the QR code before requesting a quote.','افحص رمز QR قبل طلب عرض السعر.');
    }
    return '';
  }
  function checked(){
    const result={};
    if(onTag())for(const side of ['front','back'])if(face(side).qr&&scanKey(side)===state.qrScans[side])result[side]=state.qrScans[side];
    return result;
  }
  function clearDrafts(){state.qrDrafts={};drag=null;}
  function render(){
    observer?.disconnect();lastMap=null;shownProof=null;
    const panel=controls.querySelector('[data-print-qr]');if(!panel)return;
    const side=state.side,q=face().qr;
    const knob=(key,label,min,max)=>'<div class="pm-knob"><div><label for="pm-qr-'+key+'">'+label+'</label><output for="pm-qr-'+key+'"></output></div><input id="pm-qr-'+key+'" data-qr-knob="'+key+'" dir="ltr" type="range" min="'+min+'" max="'+max+'" step="1" value="'+q[key]+'"></div>';
    panel.innerHTML='<div class="pm-logo-heading"><h2>'+t('QR code','رمز QR')+'</h2>'+(q?'<div class="pm-logo-actions"><button type="button" id="pm-qr-remove">'+t('Remove QR code','إزالة الرمز')+'</button></div>':'')+'</div>'+
      '<label class="pm-field pm-qr-link">'+t('Destination link','الرابط المستهدف')+'<input id="pm-qr-link" type="text" inputmode="url" dir="ltr" autocomplete="off" autocapitalize="off" spellcheck="false" maxlength="512" placeholder="https://example.com" aria-describedby="pm-qr-error" value="'+esc(raw(side))+'"></label>'+
      '<div class="pm-qr-actions"><button type="button" id="pm-qr-apply">'+(q?t('Update link','تحديث الرابط'):t('Create QR code','إنشاء رمز QR'))+'</button><button type="button" class="pm-qr-plain" id="pm-qr-discard" hidden>'+t('Discard edit','التراجع عن التعديل')+'</button></div>'+
      '<p id="pm-qr-error" role="status"></p>'+
      (q?'<div class="pm-logo-layout"><strong>'+t('QR placement','موضع الرمز')+'</strong><canvas tabindex="0" dir="ltr" id="pm-qr-map" role="group" aria-label="'+t('QR placement on the selected face','موضع الرمز على الوجه المحدّد')+'" aria-describedby="pm-qr-instructions"></canvas>'+
      '<small id="pm-qr-instructions">'+t('Drag the code or use the arrow keys. The white margin stays clear of your logo and text.','اسحب الرمز أو استخدم مفاتيح الأسهم. يبقى الهامش الأبيض خالياً من الشعار والنص.')+'</small>'+
      knob('size',t('QR size with margin','مقاس الرمز مع الهامش'),15,100)+knob('x',t('Horizontal position','الموضع الأفقي'),0,100)+knob('y',t('Vertical position','الموضع الرأسي'),0,100)+
      '<div class="pm-qr-test"><button type="button" id="pm-qr-scan">'+t('Test scan','فحص قابلية المسح')+'</button><p id="pm-qr-result" role="status"></p><canvas id="pm-qr-proof" aria-label="'+t('Scannable preview of the printed QR pattern','معاينة قابلة للمسح لنمط الرمز المطبوع')+'" hidden></canvas><bdi id="pm-qr-decoded" dir="ltr" hidden></bdi><small>'+t('Preview uses black on white. Check a printed sample for final contrast.','تعرض المعاينة الرمز بالأسود على الأبيض. تحقّق من التباين النهائي على عيّنة مطبوعة.')+'</small></div></div>':'');
    const map=find('map');if(map){observer??=new ResizeObserver(()=>draw(true));observer.observe(map);}
    draw(true);
  }
  function draw(force=false){
    const link=find('link');if(!link)return;
    const side=state.side,s=face(),q=s.qr,edited=dirty(side),api=engine(),ready=modelReady();
    find('discard').hidden=!edited;find('apply').disabled=!edited||!raw(side).trim();
    if(!q)return;
    const key=scanKey(side),pass=state.qrScans[side]===key,working=jobs[side]?.key===key;
    const reason=failures[side]?.key===key?failures[side].reason:'';
    const box=ServiceQuotes.faceLayout(s).qr,mm=t(' mm',' مم'),n=v=>pmNum(v*state.settings.scale/100);
    const values={size:n(box.width)+mm,x:n(box.leftMM)+mm+t(' from left',' من اليسار'),y:n(box.topMM)+mm+t(' from top',' من الأعلى')};
    for(const k of ['size','x','y']){
      const input=find(k);input.value=q[k];input.setAttribute('aria-valuetext',values[k]);input.previousElementSibling.querySelector('output').textContent=values[k];
    }
    const letters=side==='front'?state.loaded?.letterProfile:state.loaded?.backLetterProfile;
    if(api&&(force||!lastMap||lastMap.face!==state.shape||side!==lastMap.side||letters!==lastMap.letters)){
      api.drawLogoPlacement(find('map'),s,letters,'qr');lastMap={face:state.shape,side,letters};
    }
    const status=find('result');
    status.dataset.status=edited?'pending':working?'testing':pass?'passed':reason?'failed':'pending';
    const words=edited?t('Apply the edited link to test it.','طبّق تعديل الرابط لفحصه.'):working?t('Reading the printed pattern…','جارٍ قراءة النمط المطبوع…'):pass?t('Scan passed. The decoded link matches.','نجح الفحص. الرابط المقروء مطابق.'):reason==='small'?t('Too small for the selected material. Enlarge the code or shorten the link, then retest.','الرمز صغير جداً للخامة المختارة. كبّر الرمز أو اختصر الرابط ثم أعد الفحص.'):reason?t('Could not read this pattern. Enlarge the code or shorten the link, then retest.','تعذّرت قراءة النمط. كبّر الرمز أو اختصر الرابط ثم أعد الفحص.'):t('Ready to test this face.','هذا الوجه جاهز للفحص.');
    if(status.textContent!==words)status.textContent=words;
    find('scan').disabled=!ready||working||edited;
    const decoded=find('decoded');decoded.hidden=!pass||edited;decoded.textContent=pass&&!edited?q.url:'';
    const canvas=find('proof');canvas.hidden=!pass||edited||!ready;
    if(!canvas.hidden&&api&&(shownProof!==key||force)){
      const pixels=proofs[side]?.key===key?proofs[side].pixels:api.qrRaster(state.loaded.vertices,api.qrPanel(state.shape,side),state.settings.scale);
      canvas.width=canvas.height=pixels.width;canvas.getContext('2d').putImageData(new ImageData(pixels.data,pixels.width,pixels.width),0,0);shownProof=key;
    }
  }
  function edit(next,save=false){
    writeFace({qr:next});if(save)commit();draw();
  }
  async function scan(){
    const side=state.side,key=scanKey(side);
    if(!key||dirty(side)||!modelReady()||jobs[side]?.key===key)return;
    const job={key},shape=state.shape,points=state.loaded.vertices,{scale,material}=state.settings;
    jobs[side]=job;delete failures[side];draw();
    let result;
    try{result=await engine().scanQrFace(points,shape,side,scale,material);}catch{result={reason:'unreadable'};}
    if(dead||jobs[side]!==job)return;
    delete jobs[side];
    if(!onTag()||scanKey(side)!==key||dirty(side)){refresh();return;}
    if(result.url===face(side).qr.url){state.qrScans[side]=key;proofs[side]={key,pixels:result.pixels};}
    else{delete state.qrScans[side];failures[side]={key,reason:result.reason};}
    rememberPrintMaker();refresh();
  }
  controls.addEventListener('input',e=>{
    if(e.target===find('link')){
      state.qrDrafts[state.side]=e.target.value;e.target.removeAttribute('aria-invalid');find('error').textContent='';rememberPrintMaker();refresh();
    }else if(e.target.dataset.qrKnob)edit({...face().qr,[e.target.dataset.qrKnob]:Number(e.target.value)});
  });
  controls.addEventListener('change',e=>{if(e.target.dataset.qrKnob)commit();});
  controls.addEventListener('click',e=>{
    const button=e.target.closest('button');if(!button)return;
    const id=button.id,side=state.side;
    if(id==='pm-qr-apply'){
      const url=ServiceQuotes.qrUrl(raw(side));
      if(!url){find('error').textContent=t('Enter an http or https web link of up to 512 characters.','أدخل رابط ويب يبدأ بـ http أو https ولا يتجاوز ٥١٢ حرفاً.');find('link').setAttribute('aria-invalid','true');find('link').focus();return;}
      const q=face().qr||{size:96,x:100,y:50};delete state.qrDrafts[side];
      writeFace({qr:{...q,url}});commit();render();find('map')?.focus({preventScroll:true});
    }else if(id==='pm-qr-remove'){delete state.qrDrafts[side];delete state.qrScans[side];delete jobs[side];writeFace({qr:null});commit();render();find('link')?.focus({preventScroll:true});}
    else if(id==='pm-qr-discard'){delete state.qrDrafts[side];rememberPrintMaker();render();refresh();find('link')?.focus({preventScroll:true});}
    else if(id==='pm-qr-scan')scan();
  });
  const bounded=n=>Math.max(0,Math.min(100,Math.round(n)));
  function pointer(e){
    const map=e.target;if(map.id!=='pm-qr-map'||!face().qr)return;
    if(e.type==='pointercancel'||e.type==='lostpointercapture'){if(drag?.id===e.pointerId){drag=null;commit();}return;}
    const r=map.getBoundingClientRect(),frame=ServiceQuotes.placementFrame(face(),r.width,r.height),{qr,fullFace}=ServiceQuotes.faceLayout(face());
    const x=(e.clientX-r.left-frame.cx)/frame.scale,y=(frame.cy-e.clientY+r.top)/frame.scale;
    if(e.type==='pointerdown'){
      if(e.button!==0||drag)return;
      const hit=Math.abs(x-qr.x)<=qr.width/2&&Math.abs(y-qr.y)<=qr.width/2;
      drag={id:e.pointerId,dx:hit?x-qr.x:0,dy:hit?y-qr.y:0};map.setPointerCapture(e.pointerId);map.focus({preventScroll:true});
    }
    if(drag?.id!==e.pointerId)return;
    const q=face().qr;
    const nx=qr.travelX?bounded((x-drag.dx-fullFace.left-qr.width/2)/qr.travelX*100):q.x;
    const ny=qr.travelY?bounded((fullFace.top-qr.width/2-y+drag.dy)/qr.travelY*100):q.y;
    if(q.x!==nx||q.y!==ny)edit({...q,x:nx,y:ny});
    if(e.type==='pointerup'){drag=null;commit();if(map.hasPointerCapture(e.pointerId))map.releasePointerCapture(e.pointerId);}
  }
  for(const event of ['pointerdown','pointermove','pointerup','pointercancel','lostpointercapture'])controls.addEventListener(event,pointer);
  controls.addEventListener('keydown',e=>{
    if(e.target.id==='pm-qr-link'&&e.key==='Enter'){e.preventDefault();find('apply').click();return;}
    if(e.target.id!=='pm-qr-map')return;
    const step=e.shiftKey?10:1,d={ArrowLeft:[-step,0],ArrowRight:[step,0],ArrowUp:[0,-step],ArrowDown:[0,step]}[e.key];
    if(d){e.preventDefault();const q=face().qr;edit({...q,x:bounded(q.x+d[0]),y:bounded(q.y+d[1])},true);}
  });
  return {render,draw,issue,checked,hasUnappliedLink:()=>onTag()&&['front','back'].some(dirty),clearDrafts,dispose(){dead=true;observer?.disconnect();drag=null;}};
}

