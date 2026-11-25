function uvProofMarkup(scope,locale){
  const ar=locale==='ar',t=(en,a)=>ar?a:en,i=ar?1:0;
  const options=(scope.lines||[]).map((l,index)=>l.uvPlan?`<option value="${index}">${(index+1).toLocaleString(ar?'ar-QA-u-nu-arab':'en-GB')}. ${esc(shopLineProduct(l).name[i])}</option>`:'').join('');
  return `<section class="uv-proof" data-design-preview="uv"><div class="uv-proof-tools">${options?`<label>${t('Print design','تصميم الطباعة')}<select data-proof-line>${options}</select></label>`:''}<label>${t('Inspect','نوع المعاينة')}<select data-proof-mode>${[['object','Product','القطعة'],['macro','Close-up','تفاصيل'],['flat','Flat artwork','الرسم المسطّح'],['white','White ink','الحبر الأبيض'],['finish','Varnish','الورنيش']].map(([k,en,a])=>`<option value="${k}">${t(en,a)}</option>`).join('')}</select></label></div>
  <canvas width="760" height="510" data-uv-proof aria-label="${t('Preview of the submitted print','معاينة تصميم الطباعة المرسل')}"></canvas><div class="uv-proof-tools"><label>${t('Light angle','زاوية الضوء')}<input data-proof-light type="range" min="-175" max="175" value="35"></label><label>${t('Rotate','تدوير')}<input data-proof-turn type="range" min="-180" max="180" value="0"></label></div><button type="button" data-proof-layer hidden>${t('Download print layer · 300 ppi PNG','نزّل طبقة الطباعة · PNG بدقّة ٣٠٠ بكسل/بوصة')}</button><div class="uv-proof-actions"><button type="button" data-proof-export="paper">${t('Actual-size PDF','ملف PDF بالحجم الفعلي')}</button><button type="button" data-proof-export="pack">${t('Download production pack','نزّل حزمة الإنتاج')}</button><button type="button" data-proof-export="project">${t('Download editable project','نزّل المشروع القابل للتعديل')}</button><button type="button" data-proof-scan hidden>${t('Test QR code','اختبر رمز QR')}</button></div><label hidden>${t('Original image','الصورة الأصلية')}<select data-original-select></select></label><button type="button" data-proof-original hidden>${t('Download original artwork','نزّل ملف التصميم الأصلي')}</button><p role="status"></p></section>`;
}
function mountUVProof(host,scope,locale,loadArtwork){
  const ar=locale==='ar',t=(en,a)=>ar?a:en,Q=ServiceQuotes,$=s=>host.querySelector(s),renderer=makeUVRenderer(),canvas=$('[data-uv-proof]'),line=$('[data-proof-line]'),note=$('[role=status]'),button=$('[data-proof-original]'),orig=$('[data-original-select]');
  let plan,source,quantity,product,version=0,dead=false,frame=0,ready=false,working=false;
  function draw(){
    $('[data-proof-layer]').hidden=!ready||!['flat','white','finish'].includes($('[data-proof-mode]').value);
    if(dead||!ready)return;cancelAnimationFrame(frame);
    frame=requestAnimationFrame(()=>{renderer.draw(canvas,plan,source,{mode:$('[data-proof-mode]').value,light:Number($('[data-proof-light]').value),turn:Number($('[data-proof-turn]').value)});host.dataset.renderer='uv';});
  }
  function available(on){for(const el of host.querySelectorAll('[data-proof-export],[data-proof-layer],[data-proof-scan]'))el.disabled=!on;}
  async function select(){
    const current=++version;cancelAnimationFrame(frame);delete host.dataset.renderer;source=null;ready=false;working=false;button.hidden=true;canvas.hidden=true;orig.parentElement.hidden=true;available(false);note.textContent='';$('[data-proof-layer]').hidden=true;
    const idx=line?Number(line.value):undefined;plan=line?scope.lines[idx].uvPlan:scope.uvPlan;quantity=(line?scope.lines[idx].quantity:scope.quantity)||1;
    product=line?scope.lines[idx].product:scope.product;
    const refs=Q.uvOriginals(plan);$('[data-proof-scan]').hidden=!plan.layers?.some(l=>l.type==='qr');
    try{
      note.textContent=t('Loading design…','جارٍ تحميل التصميم…');
      const [assets]=await Promise.all([refs.length?Promise.resolve(loadArtwork(idx)).then(f=>uvSources(plan,f)):Promise.resolve({files:{},images:{}}),uvReadyFonts(plan)]);
      if(dead||current!==version)return;source=assets;ready=true;
      orig.replaceChildren(...refs.map(ref=>new Option(ref.fileName,ref.key)));orig.parentElement.hidden=refs.length<2;button.hidden=!refs.length;
      canvas.hidden=false;note.textContent='';available(true);draw();
    }catch{if(!dead&&current===version)note.textContent=t('The original artwork could not be loaded. Reopen the design to try again.','تعذّر تحميل التصميم الأصلي. افتح المعاينة مجدداً للمحاولة.');}
  }
  if(line)line.onchange=select;
  for(const el of host.querySelectorAll('[data-proof-mode],[data-proof-turn],[data-proof-light]'))el.oninput=el.onchange=draw;
  button.onclick=()=>{const file=source?.files[orig.value];if(file)uvDownload(file,file.name);};
  async function run(action){
    if(!ready||working)return;working=true;const current=version;available(false);note.textContent=t('Preparing…','جارٍ التجهيز…');
    try{
      if(action==='scan'){const ok=await uvScanLayout(plan,source);if(!dead&&current===version)note.textContent=ok?t('Digital scan passed.','نجح المسح الرقمي.'):t('Could not read the code in this layout.','تعذّرت قراءة الرمز في هذا التصميم.');return;}
      const mode=$('[data-proof-mode]').value;
      const out=action==='layer'?{blob:await uvExportLayer(plan,source,mode),name:'dukaan-'+(product?.sku||plan.sku)+'-'+mode+'-300ppi.png'}:await uvDeliveryFile(action,plan,source,quantity,locale,product);
      if(!dead&&current===version){uvDownload(out.blob,out.name);note.textContent='';}
    }catch{if(!dead&&current===version)note.textContent=t('Could not prepare this file. Please try again.','تعذّر تجهيز الملف. حاول مجدداً.');}
    finally{if(!dead&&current===version){working=false;available(true);}}
  }
  $('[data-proof-layer]').onclick=()=>run('layer');$('[data-proof-scan]').onclick=()=>run('scan');
  for(const b of host.querySelectorAll('[data-proof-export]'))b.onclick=()=>run(b.dataset.proofExport);
  select();return ()=>{dead=true;++version;cancelAnimationFrame(frame);renderer.clear();};
}
