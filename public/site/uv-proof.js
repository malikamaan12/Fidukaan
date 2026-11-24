function uvProofMarkup(scope,locale){
  const ar=locale==='ar',t=(en,a)=>ar?a:en,i=ar?1:0;
  const options=(scope.lines||[]).map((l,index)=>l.uvPlan?`<option value="${index}">${(index+1).toLocaleString(ar?'ar-QA-u-nu-arab':'en-GB')}. ${esc(ServiceQuotes.shopItems[l.sku].name[i])}</option>`:'').join('');
  return `<section class="uv-proof" data-design-preview="uv"><div class="uv-proof-tools">${options?`<label>${t('Print design','تصميم الطباعة')}<select data-proof-line>${options}</select></label>`:''}<label>${t('Inspect','نوع المعاينة')}<select data-proof-mode>${[['object','Product','القطعة'],['macro','Close-up','تفاصيل'],['flat','Flat artwork','الرسم المسطّح'],['white','White ink','الحبر الأبيض'],['finish','Varnish','الورنيش']].map(([k,en,a])=>`<option value="${k}">${t(en,a)}</option>`).join('')}</select></label></div>
  <canvas width="760" height="510" data-uv-proof aria-label="${t('Preview of the submitted print','معاينة تصميم الطباعة المرسل')}"></canvas><div class="uv-proof-tools"><label>${t('Light angle','زاوية الضوء')}<input data-proof-light type="range" min="-175" max="175" value="35"></label><label>${t('Rotate','تدوير')}<input data-proof-turn type="range" min="-180" max="180" value="0"></label></div><button type="button" data-proof-layer hidden>${t('Download print layer · 300 ppi PNG','نزّل طبقة الطباعة · PNG بدقّة ٣٠٠ بكسل/بوصة')}</button><button type="button" data-proof-original hidden>${t('Download original artwork','نزّل ملف التصميم الأصلي')}</button><p role="status"></p></section>`;
}
function mountUVProof(host,scope,locale,loadArtwork){
  const ar=locale==='ar',t=(en,a)=>ar?a:en,$=s=>host.querySelector(s),renderer=makeUVRenderer(),canvas=$('[data-uv-proof]'),line=$('[data-proof-line]'),note=$('[role=status]'),button=$('[data-proof-original]');
  let plan,image,blob,version=0,dead=false,frame=0;
  function draw(){$('[data-proof-layer]').hidden=!['flat','white','finish'].includes($('[data-proof-mode]').value)||!plan||(plan.art==='upload'&&!image);if(dead||!plan||(plan.art==='upload'&&!image))return;cancelAnimationFrame(frame);frame=requestAnimationFrame(()=>{renderer.draw(canvas,plan,image,{mode:$('[data-proof-mode]').value,light:Number($('[data-proof-light]').value),turn:Number($('[data-proof-turn]').value)});host.dataset.renderer='uv';});}
  async function select(){
    const current=++version;cancelAnimationFrame(frame);delete host.dataset.renderer;image=blob=null;button.hidden=true;canvas.hidden=true;note.textContent='';$('[data-proof-layer]').hidden=true;
    const idx=line?Number(line.value):undefined;plan=line?scope.lines[idx].uvPlan:scope.uvPlan;
    try{if(plan.art==='upload'){note.textContent=t('Loading artwork…','جارٍ تحميل التصميم…');const file=await loadArtwork(idx),decoded=await uvReadImage(file);if(dead||current!==version)return;image=decoded;blob=file;button.hidden=false;}
      canvas.hidden=false;note.textContent='';draw();
    }catch{if(!dead&&current===version)note.textContent=t('The original artwork could not be loaded. Reopen the design to try again.','تعذّر تحميل التصميم الأصلي. افتح المعاينة مجدداً للمحاولة.');}
  }
  if(line)line.onchange=select;
  for(const el of host.querySelectorAll('[data-proof-mode],[data-proof-turn],[data-proof-light]')){el.oninput=el.onchange=draw;}
  $('[data-proof-layer]').onclick=async()=>{const id=version,p=plan,m=$('[data-proof-mode]').value;try{const f=await uvExportLayer(p,image,m);if(!dead&&id===version)uvDownload(f,'dukaan-'+p.sku+'-'+m+'-300ppi.png');}catch{if(!dead)note.textContent=t('Could not prepare this layer. Try again.','تعذّر تجهيز هذه الطبقة. حاول مجدداً.');}};
  button.onclick=()=>{if(blob)uvDownload(blob,plan.fileName);};select();
  document.fonts?.load('500 32px "UV Arabic"','دكان').then(()=>{if(!dead){renderer.clear();draw();}});
  return ()=>{dead=true;++version;cancelAnimationFrame(frame);renderer.clear();};
}
