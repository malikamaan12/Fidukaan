(() => {
  const groups = {
    latinFont:['English fonts','الخطوط الإنجليزية'],
    arabicFont:['Arabic fonts','الخطوط العربية'],
    chainStyle:['Chain styles','أنماط السلاسل']
  };
  const patterns = {
    cable:['Cable','حلقات بيضاوية'],curb:['Curb','حلقات مسطّحة'],figaro:['Figaro','فيغارو'],
    ball:['Ball','كرات'],paperclip:['Paperclip','حلقات مستطيلة']
  };
  const dimensions = {
    width:{label:['Link width','عرض الحلقة'],min:65,max:160},
    length:{label:['Link length','طول الحلقة'],min:70,max:180},
    thickness:{label:['Link thickness','سماكة الحلقة'],min:70,max:145}
  };
  const metals={gold:['Yellow gold','ذهبي أصفر'],silver:['Silver','فضي'],rose:['Rose gold','ذهبي وردي']};
  const defaults={pattern:'cable',width:100,length:100,thickness:100};
  const fontFormats=['ttf','otf','woff','woff2'];
  const maxFontBytes=2*1024*1024;
  const idPattern=/^custom-[a-f0-9]{32}$/, fontPattern=/^[a-f0-9]{64}$/;
  const sessions=new WeakMap();
  let swatchModule;

  const escape=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const language=value=>String(value||document.documentElement.lang).startsWith('ar')?'ar':'en';
  const tr=(locale,en,ar)=>locale==='ar'?ar:en;
  const currentOptions=(draft,group)=>draft.necklaceOptions?.[group]||{};
  const entries=(draft,group)=>Object.entries(currentOptions(draft,group)).filter(([code])=>idPattern.test(code));
  const priceKey=(group,code)=>group+'-'+code;
  const charge=(draft,group,code)=>String(draft.feeInputs?.[priceKey(group,code)]??(draft.necklaceRatesMinor?.[group]?.[code]??0)/100);
  function minor(raw) {
    const value=String(raw).trim().replace(/[٠-٩]/g,d=>String(d.charCodeAt(0)-1632)).replace(/[۰-۹]/g,d=>String(d.charCodeAt(0)-1776)).replace(/٫/g,'.');
    if(!/^\d+(?:\.\d{1,2})?$/.test(value))return null;
    const [whole,part='']=value.split('.');
    const amount=Number(whole)*100+Number(part.padEnd(2,'0'));
    return Number.isSafeInteger(amount)&&amount<=100000000?amount:null;
  }
  function optionId() {
    const bytes=crypto.getRandomValues(new Uint8Array(16));
    return 'custom-'+Array.from(bytes,b=>b.toString(16).padStart(2,'0')).join('');
  }
  function session(draft) {
    if(!sessions.has(draft))sessions.set(draft,{id:'neck-admin-'+optionId().slice(7),group:'latinFont',edit:null,files:new Map(),update:null,detach:null});
    return sessions.get(draft);
  }
  function selectOptions(options,current,t) {
    return Object.entries(options).map(([key,label])=>`<option value="${escape(key)}" ${current===key?'selected':''}>${escape(t(...label))}</option>`).join('');
  }
  function signature(e) {return JSON.stringify([e.names,e.price,e.profile]);}
  function changed(e) {return !!e&&(!!e.file||e.initial!==signature(e));}
  function getSwatch() {
    if(!swatchModule)swatchModule=import('./interactive/jewellery.js').catch(error=>{swatchModule=null;throw error;});
    return swatchModule;
  }
  function fontHelp(t) {
    const formats=fontFormats.map(ext=>ext.toUpperCase()).join(' / ');
    return t('Choose a static outline font ('+formats+'), up to 2 MiB.',
      'اختر ملف خط ذي حدود ثابتة ('+formats+') بحجم لا يتجاوز ٢ ميبيبايت.');
  }
  const uploadErrors={
    font_too_large:['The font exceeds 2 MiB. Choose a smaller file.','حجم ملف الخط أكبر من ٢ ميبيبايت. اختر ملفاً أصغر.'],
    not_authorized:['Sign in with a staff account to upload a font.','سجّل الدخول بحساب فريق مخوّل لرفع خط.'],
    storage_unavailable:['The font could not be stored. Try the upload again.','تعذّر حفظ ملف الخط. أعد محاولة الرفع.']
  };
  function uploadError(code,group,t) {
    if(code==='font_script_mismatch')return group==='arabicFont'?
      t('Choose a font that includes Arabic letters.','اختر خطاً يحتوي على الحروف العربية.'):
      t('Choose a font that includes Latin letters.','اختر خطاً يحتوي على الحروف اللاتينية.');
    if(code==='invalid_font'||code==='invalid_field')return t('Choose a valid font file. ','اختر ملف خط صالحاً. ')+fontHelp(t);
    return Object.hasOwn(uploadErrors,code)?t(...uploadErrors[code]):t('Could not upload the font. Try again.','تعذّر رفع الخط. حاول مجدداً.');
  }

  function necklaceAdminMarkup(draft,locale) {
    if(!draft||(draft.template&&draft.template!=='name-necklace'))return '';
    const s=session(draft),t=(en,ar)=>tr(language(locale),en,ar);
    return `<fieldset class="neck-admin" data-neck-admin><legend>${t('Custom fonts and chains','خطوط وسلاسل مخصّصة')}</legend>
      <p class="cat-help">${t('Add options for this necklace. Save the product to publish your changes.','أضف خيارات لهذه القلادة. احفظ المنتج لنشر تعديلاتك.')}</p>
      <div class="neck-admin-tools"><label class="cat-field">${t('Option type','نوع الخيار')}<select data-neck-admin-group>${selectOptions(groups,s.group,t)}</select></label>
        <button type="button" class="cat-button" data-neck-admin-add>${t('Add option','إضافة خيار')}</button></div>
      <div data-neck-admin-list></div><div data-neck-admin-editor></div>
      <p class="cat-message neck-admin-status" role="status" aria-live="polite" data-neck-admin-status></p></fieldset>`;
  }

  function mountNecklaceAdmin(root,draft,{locale,onChange}={}) {
    const el=root?.matches('[data-neck-admin]')?root:root?.querySelector('[data-neck-admin]');
    if(!el){const noop=()=>{};noop.beforeSave=()=>true;noop.pending=()=>false;return noop;}
    const s=session(draft),lang=language(locale),t=(en,ar)=>tr(lang,en,ar);
    s.detach?.();
    const regional=lang==='ar'?'ar-QA-u-nu-arab':'en-QA';
    const money=new Intl.NumberFormat(regional,{style:'currency',currency:'QAR'});
    const number=new Intl.NumberFormat(regional);
    const find=selector=>el.querySelector(selector);
    const groupSelect=find('[data-neck-admin-group]'),newButton=find('[data-neck-admin-add]');
    const list=find('[data-neck-admin-list]'),host=find('[data-neck-admin-editor]'),status=find('[data-neck-admin-status]');
    let alive=true,canvasFrame=0,canvasSequence=0,fontSequence=0,localFace=null,previewSource=null,previewReady=false,previewError=false;
    const active=()=>alive&&el.isConnected;

    function say(message,error=false) {
      status.setAttribute('role',error?'alert':'status');status.classList.toggle('cat-error',error);status.textContent=message;
    }
    function newEdit(code=null) {
      const existing=code?currentOptions(draft,s.group)[code]:null;
      if(s.edit||code&&!existing||!code&&entries(draft,s.group).length>=24)return;
      const e={group:s.group,code:code||optionId(),existing:!!existing,names:[...(existing?.label||['',''])],
        price:existing?charge(draft,s.group,code):'0',profile:{...defaults,...existing?.profile},
        originalKey:existing?.fontKey||'',file:null,uploadedKey:'',uploadState:'',uploadError:'',controller:null,
        sample:s.group==='arabicFont'?'نور':'Noor',metal:'gold'};
      e.initial=signature(e);s.edit=e;say('');render();
      find('[data-neck-admin-name="'+lang+'"]')?.focus();
    }
    function cancel() {
      const e=s.edit;if(!e)return;
      e.controller?.abort();s.edit=null;say('');render();focusRow(e.code);
    }
    function focusRow(code) {
      const row=[...list.querySelectorAll('[data-neck-admin-edit]')].find(b=>b.dataset.neckAdminEdit===code);
      (row||newButton).focus();
    }
    function drawList() {
      const rows=entries(draft,s.group);groupSelect.value=s.group;groupSelect.disabled=!!s.edit;
      newButton.disabled=!!s.edit||rows.length>=24;
      newButton.textContent=s.group==='chainStyle'?t('Add chain style','إضافة نمط سلسلة'):t('Add font','إضافة خط');
      if(!rows.length){list.innerHTML=`<p class="cat-help neck-admin-empty">${s.group==='chainStyle'?t('No custom chain styles yet.','لا توجد أنماط سلاسل مخصّصة بعد.'):t('No custom fonts of this type yet.','لا توجد خطوط مخصّصة من هذا النوع بعد.')}</p>`;return;}
      list.innerHTML=`<ul role="list" class="neck-admin-list">${rows.map(([code,def])=>{
        const price=minor(charge(draft,s.group,code)),labels=Array.isArray(def?.label)?def.label:['',''];
        const names=lang==='ar'?[['ar',labels[1]],['en',labels[0]]]:[['en',labels[0]],['ar',labels[1]]];
        return `<li><div class="neck-admin-names">${names.map(([l,v])=>`<bdi lang="${l}" dir="${l==='ar'?'rtl':'ltr'}">${escape(v)}</bdi>`).join('')}</div>
          <span class="neck-admin-price"><bdi>${price==null?'—':escape(money.format(price/100))}</bdi></span>
          <button type="button" class="cat-text-link" data-neck-admin-edit="${code}" aria-label="${escape(t('Edit ','تعديل ')+(lang==='ar'?labels[1]:labels[0]))}" ${s.edit?'disabled':''}>${t('Edit','تعديل')}</button></li>`;
      }).join('')}</ul>${rows.length>=24?`<p class="cat-help">${t('All 24 option slots in this group are in use.','استُخدمت الخيارات الـ٢٤ المتاحة لهذه المجموعة.')}</p>`:''}`;
    }

    function fontFields(e) {
      const ar=e.group==='arabicFont';
      return `<div class="neck-admin-font">
        <label class="cat-field">${e.originalKey?t('Replace font file','استبدال ملف الخط'):t('Font file','ملف الخط')}
          <span class="cat-file-picker"><span aria-hidden="true">${t('Choose font file','اختيار ملف خط')}</span>
          <input type="file" data-neck-admin-file accept="${fontFormats.map(ext=>'.'+ext).join(',')}" aria-describedby="${s.id}-file-help"></span></label>
        <p id="${s.id}-file-help" class="cat-help">${fontHelp(t)}</p>
        <div class="neck-admin-file-state"><span data-neck-admin-file-status role="status"></span>
          <button type="button" class="cat-text-link" data-neck-admin-upload-retry hidden>${t('Retry upload','إعادة محاولة الرفع')}</button>
          <button type="button" class="cat-text-link" data-neck-admin-reset-file hidden>${e.originalKey?t('Keep existing file','الإبقاء على الملف الحالي'):t('Clear file','إزالة الملف')}</button></div>
        <label class="cat-field">${t('Preview name','اسم للمعاينة')}<input type="text" data-neck-admin-sample value="${escape(e.sample)}" maxlength="80" lang="${ar?'ar':'en'}" dir="${ar?'rtl':'ltr'}" autocomplete="off"></label>
        <div class="neck-admin-font-preview" data-neck-admin-font-preview><span data-neck-admin-preview-message role="status"></span>
          <bdi data-neck-admin-lettering lang="${ar?'ar':'en'}" dir="${ar?'rtl':'ltr'}" hidden></bdi>
          <button type="button" class="cat-text-link" data-neck-admin-preview-retry hidden>${t('Retry preview','إعادة تحميل المعاينة')}</button></div></div>`;
    }

    function chainFields(e) {
      return `<div class="neck-admin-chain"><div class="neck-admin-grid"><label class="cat-field">${t('Link pattern','نمط الحلقات')}
        <select data-neck-admin-pattern>${selectOptions(patterns,e.profile.pattern,t)}</select></label>
        <label class="cat-field">${t('Preview metal','لون المعدن للمعاينة')}<select data-neck-admin-metal>${selectOptions(metals,e.metal,t)}</select></label></div>
        <div class="neck-admin-sliders">${Object.entries(dimensions).map(([key,def])=>`<label><span>${t(...def.label)} <bdi data-neck-admin-value="${key}">${number.format(e.profile[key])}${t('%','٪')}</bdi></span>
          <input type="range" data-neck-admin-dimension="${key}" min="${def.min}" max="${def.max}" step="1" value="${Number(e.profile[key])}" aria-valuetext="${number.format(e.profile[key])}${t('%','٪')}"></label>`).join('')}</div>
        <div class="neck-admin-swatch"><canvas width="640" height="184" role="img" aria-label="${t('Chain preview','معاينة السلسلة')}" data-neck-admin-chain-preview></canvas>
        <p class="cat-help" data-neck-admin-chain-status role="status"></p></div>
        <button type="button" class="cat-text-link" data-neck-admin-chain-retry hidden>${t('Retry preview','إعادة تحميل المعاينة')}</button></div>`;
    }

    function drawEditor() {
      clearPreview();
      const e=s.edit;
      if(!e){host.replaceChildren();return;}
      const fields=lang==='ar'?['ar','en']:['en','ar'];
      host.innerHTML=`<section class="neck-admin-editor" aria-labelledby="${s.id}-title">
        <h4 id="${s.id}-title">${e.existing?t('Edit option','تعديل الخيار'):t('New option','خيار جديد')}</h4>
        <div class="neck-admin-grid">${fields.map(l=>`<label class="cat-field">${l==='ar'?t('Arabic option name','اسم الخيار بالعربية'):t('English option name','اسم الخيار بالإنجليزية')}
          <input type="text" data-neck-admin-name="${l}" value="${escape(e.names[l==='ar'?1:0])}" lang="${l}" dir="${l==='ar'?'rtl':'ltr'}" maxlength="64" autocomplete="off"></label>`).join('')}
          <label class="cat-field neck-admin-fee">${t('Extra price per necklace','السعر الإضافي لكل قلادة')}
          <span class="cat-price-input"><input data-neck-admin-fee inputmode="decimal" dir="ltr" value="${escape(e.price)}"><span>${t('QAR','ر.ق.')}</span></span></label></div>
        ${e.group==='chainStyle'?chainFields(e):fontFields(e)}
        <div class="neck-admin-actions"><button type="button" class="cat-button cat-primary" data-neck-admin-apply>${e.existing?t('Apply changes','تطبيق التعديلات'):t('Add option','إضافة الخيار')}</button>
        <button type="button" class="cat-button" data-neck-admin-cancel>${t('Cancel','إلغاء')}</button>
        ${e.existing?`<button type="button" class="cat-text-link neck-admin-remove" data-neck-admin-remove>${t('Remove option','إزالة الخيار')}</button>`:''}</div></section>`;
      if(e.group==='chainStyle')drawChain();else updateFont();
    }
    function render() {drawList();drawEditor();}

    function clearFont() {
      fontSequence++;
      if(localFace&&document.fonts)document.fonts.delete(localFace);
      localFace=null;previewSource=null;previewReady=false;previewError=false;
    }
    function clearPreview() {
      cancelAnimationFrame(canvasFrame);canvasFrame=0;canvasSequence++;clearFont();
    }
    function drawChain() {
      const e=s.edit,canvas=find('[data-neck-admin-chain-preview]');
      if(!canvas||!e)return;
      const version=++canvasSequence,info=find('[data-neck-admin-chain-status]');
      cancelAnimationFrame(canvasFrame);
      find('[data-neck-admin-chain-retry]').hidden=true;
      if(!canvas.dataset.ready)info.textContent=t('Rendering chain…','جارٍ عرض السلسلة…');
      canvasFrame=requestAnimationFrame(async()=>{
        try {
          const engine=await getSwatch();
          if(!active()||version!==canvasSequence||e!==s.edit||!canvas.isConnected)return;
          if(engine.renderNecklaceChainSwatch(canvas,e.profile,e.metal)===false)throw Error('swatch');
          canvas.dataset.ready='true';info.textContent='';
        } catch {
          if(!active()||version!==canvasSequence)return;
          canvas.getContext('2d')?.clearRect(0,0,canvas.width,canvas.height);
          delete canvas.dataset.ready;info.textContent=t('The chain preview could not be rendered.','تعذّر عرض معاينة السلسلة.');
          find('[data-neck-admin-chain-retry]').hidden=false;
        }
      });
    }
    function assetFor(e) {
      if(e.file)return e.uploadState==='ready'?e.file:null;
      return e.originalKey?(s.files.get(e.originalKey)||e.originalKey):null;
    }
    async function loadFace(e,source) {
      const version=++fontSequence;
      const current=()=>active()&&version===fontSequence&&e===s.edit;
      try {
        if(!document.fonts||typeof FontFace!=='function')throw Error('preview');
        let family;
        if(typeof source==='string'){
          const q=ServiceQuotes,options={[e.group]:{[e.code]:{label:e.names,fontKey:source}}};
          await q.registerNecklaceFonts(options);
          if(!current())return;
          family=q.necklaceFontFamily(e.group==='latinFont'?e.code:null,e.group==='arabicFont'?e.code:null,options);
          const defaults=q.necklaceFontFamily(null,null,{}).split(',').map(v=>v.trim());
          const ownFamily=family.split(',').map(v=>v.trim()).find(v=>!defaults.includes(v));
          if(!ownFamily)throw Error('missing face');
          const faces=await document.fonts.load('32px '+ownFamily,e.group==='arabicFont'?'نور':'Noor');
          if(!faces.length)throw Error('unloaded face');
        } else {
          family='DukaanPreview'+optionId().slice(7);
          const fileBytes=await source.arrayBuffer();
          if(!current())return;
          // The browser validates the file before registering it; labels never enter CSS or font URLs.
          const face=await new FontFace(family,fileBytes).load();
          if(!current())return;
          document.fonts.add(face);localFace=face;
        }
        if(!current())return;
        find('[data-neck-admin-lettering]').style.fontFamily=family;
        previewReady=true;
      } catch {
        if(!current())return;
        previewError=true;
      }
      if(current())fontDisplay(e);
    }
    function fontDisplay(e) {
      const message=find('[data-neck-admin-preview-message]'),sample=find('[data-neck-admin-lettering]');
      const source=assetFor(e);
      sample.hidden=!previewReady;
      sample.textContent=e.sample;
      message.textContent=previewError?t('This font could not be displayed in the browser.','تعذّر عرض هذا الخط في المتصفح.'):
        previewReady?'':source?t('Loading font preview…','جارٍ تحميل معاينة الخط…'):
        e.uploadState==='uploading'?t('Checking font…','جارٍ التحقق من الخط…'):t('Choose a font to preview the lettering.','اختر خطاً لمعاينة شكل الحروف.');
      find('[data-neck-admin-preview-retry]').hidden=!previewError;
      find('[data-neck-admin-apply]').disabled=e.uploadState==='uploading'||!!e.file&&e.uploadState!=='ready'||!!source&&!previewReady;
    }
    function updateFont() {
      const e=s.edit;if(!active()||!e||e.group==='chainStyle')return;
      const fileStatus=find('[data-neck-admin-file-status]');
      fileStatus.classList.toggle('neck-admin-error',e.uploadState==='error');
      const fileName=e.file?.name || '';
      fileStatus.textContent=e.uploadState==='error'?uploadError(e.uploadError,e.group,t):
        e.uploadState==='uploading'?t('Checking and uploading ','جارٍ التحقق من الملف ورفعه ')+fileName:
        e.uploadState==='ready'?fileName:e.originalKey?t('Using the existing font file.','ملف الخط الحالي مستخدم.'):'';
      find('[data-neck-admin-upload-retry]').hidden=e.uploadState!=='error'||['font_too_large','invalid_font','font_script_mismatch','invalid_field'].includes(e.uploadError);
      find('[data-neck-admin-reset-file]').hidden=!e.file;
      const source=assetFor(e);
      if(previewSource!==source){clearFont();previewSource=source;if(source)loadFace(e,source);}
      fontDisplay(e);
    }
    function resetFile(e) {
      e.controller?.abort();e.controller=null;e.file=null;e.uploadedKey='';e.uploadState='';e.uploadError='';
      updateFont();
    }
    async function upload(e,file) {
      e.controller?.abort();
      const controller=new AbortController();e.controller=controller;
      e.file=file;e.uploadedKey='';e.uploadError='';e.uploadState='uploading';s.update?.();
      try {
        if(file.size>maxFontBytes)throw Error('font_too_large');
        if(!file.size||!fontFormats.includes(file.name.split('.').pop().toLowerCase()))throw Error('invalid_font');
        const body=new FormData();body.set('group',e.group);body.set('file',file);
        const response=await fetch('/api/catalogue/font',{method:'POST',body,cache:'no-store',credentials:'same-origin',signal:controller.signal});
        const result=await response.json().catch(()=>null);
        if(!response.ok)throw Error(response.status===401||response.status===403?'not_authorized':result?.error||'upload_failed');
        if(typeof result?.fontKey!=='string'||!fontPattern.test(result.fontKey))throw Error('upload_failed');
        if(e.controller!==controller||s.edit!==e)return;
        e.uploadedKey=result.fontKey;e.uploadState='ready';
      } catch(error) {
        if(e.controller!==controller||s.edit!==e||controller.signal.aborted)return;
        e.uploadError=error.message;e.uploadState='error';
      } finally {
        if(e.controller===controller&&s.edit===e){e.controller=null;s.update?.();}
      }
    }
    function updateDraft(group,code,definition,priceMinor) {
      const options={...draft.necklaceOptions},groupOptions={...options[group]};
      const rates={...draft.necklaceRatesMinor},groupRates={...rates[group]};
      const fees={...draft.feeInputs},key=priceKey(group,code);
      if(definition) {
        groupOptions[code]=definition;fees[key]=String(priceMinor/100);
      } else {
        delete groupOptions[code];delete fees[key];
      }
      if(definition&&priceMinor)groupRates[code]=priceMinor;else delete groupRates[code];
      if(Object.keys(groupOptions).length)options[group]=groupOptions;else delete options[group];
      if(Object.keys(groupRates).length)rates[group]=groupRates;else delete rates[group];
      draft.necklaceOptions=options;draft.necklaceRatesMinor=rates;draft.feeInputs=fees;
      const used=new Set(['latinFont','arabicFont'].flatMap(g=>Object.values(options[g]||{}).map(d=>d.fontKey)));
      for(const key of s.files.keys())if(!used.has(key))s.files.delete(key);
    }
    function invalid(control,message) {
      control.setAttribute('aria-invalid','true');say(message,true);control.focus();return false;
    }
    function apply() {
      const e=s.edit;if(!e)return;
      for(const [index,loc] of ['en','ar'].entries()){
        if(!e.names[index].trim()||e.names[index].trim().length>64||/[\u0000-\u001f\u007f]/.test(e.names[index])){
          invalid(find('[data-neck-admin-name="'+loc+'"]'),t('Enter both option names, up to 64 characters each.','أدخل اسمي الخيار باللغتين، بحدّ أقصى ٦٤ حرفاً لكل اسم.'));return;
        }
      }
      const price=minor(e.price);
      if(price===null){invalid(find('[data-neck-admin-fee]'),t('Enter QAR 0 to 1,000,000 with up to two decimal places.','أدخل مبلغاً بين ٠ ومليون ر.ق. وبمنزلتين عشريتين كحد أقصى.'));return;}
      const definition={label:e.names.map(v=>v.trim())};
      if(e.group==='chainStyle') {
        if(!Object.hasOwn(patterns,e.profile.pattern)||Object.entries(dimensions).some(([k,v])=>!Number.isInteger(e.profile[k])||e.profile[k]<v.min||e.profile[k]>v.max))return;
        definition.profile={...e.profile};
      } else {
        const fontKey=e.file?e.uploadedKey:e.originalKey;
        if(!fontPattern.test(fontKey)||!previewReady){
          invalid(find('[data-neck-admin-file]'),e.uploadState==='error'?uploadError(e.uploadError,e.group,t):
            t('Choose a font and wait for its preview.','اختر خطاً وانتظر ظهور معاينته.'));return;
        }
        definition.fontKey=fontKey;
      }
      if(!e.existing&&entries(draft,e.group).length>=24){say(t('This group already has 24 custom options.','تضمّ هذه المجموعة ٢٤ خياراً مخصّصاً بالفعل.'),true);return;}
      if(e.existing&&!changed(e)){s.edit=null;render();focusRow(e.code);return;}
      if(e.file&&definition.fontKey)s.files.set(definition.fontKey,e.file);
      updateDraft(e.group,e.code,definition,price);
      s.edit=null;render();say(e.existing?t('Option updated in the product draft.','حُدّث الخيار في مسودة المنتج.'):t('Option added to the product draft.','أُضيف الخيار إلى مسودة المنتج.'));
      focusRow(e.code);onChange?.();
    }
    function remove() {
      const e=s.edit;if(!e?.existing)return;
      e.controller?.abort();updateDraft(e.group,e.code,null,0);s.edit=null;render();
      say(t('Option removed from the product draft.','أُزيل الخيار من مسودة المنتج.'));
      newButton.focus({preventScroll:true});onChange?.();
    }
    function fields(event) {
      event.stopPropagation();
      const input=event.target,e=s.edit;
      if(input===groupSelect){
        if(event.type==='change'&&!e&&Object.hasOwn(groups,input.value)){s.group=input.value;say('');render();}
        return;
      }
      if(!e||!host.contains(input))return;
      if(input.hasAttribute('aria-invalid')){input.removeAttribute('aria-invalid');say('');}
      const loc=input.dataset.neckAdminName;
      if(loc==='en'||loc==='ar')e.names[loc==='ar'?1:0]=input.value;
      else if(input.hasAttribute('data-neck-admin-fee'))e.price=input.value;
      else if(input.hasAttribute('data-neck-admin-sample')){e.sample=input.value;fontDisplay(e);}
      else if(input.hasAttribute('data-neck-admin-file')&&event.type==='change'){
        const file=input.files?.[0];input.value='';if(file)upload(e,file);
      }else if(input.hasAttribute('data-neck-admin-pattern')&&Object.hasOwn(patterns,input.value)){
        e.profile.pattern=input.value;drawChain();
      }else if(input.hasAttribute('data-neck-admin-metal')&&Object.hasOwn(metals,input.value)){
        e.metal=input.value;drawChain();
      }else if(Object.hasOwn(dimensions,input.dataset.neckAdminDimension)){
        const key=input.dataset.neckAdminDimension,def=dimensions[key],value=input.valueAsNumber;
        if(Number.isInteger(value)&&value>=def.min&&value<=def.max){
          e.profile[key]=value;const text=number.format(value)+t('%','٪');
          find('[data-neck-admin-value="'+key+'"]').textContent=text;input.setAttribute('aria-valuetext',text);drawChain();
        }
      }
    }
    function click(event) {
      const button=event.target.closest('button');
      if(!button||!el.contains(button))return;
      event.stopPropagation();
      if(button.matches(':disabled'))return;
      if(button===newButton)newEdit();
      else if(button.hasAttribute('data-neck-admin-edit')){
        const code=button.dataset.neckAdminEdit;if(idPattern.test(code))newEdit(code);
      }else if(button.hasAttribute('data-neck-admin-apply'))apply();
      else if(button.hasAttribute('data-neck-admin-cancel'))cancel();
      else if(button.hasAttribute('data-neck-admin-remove'))remove();
      else if(button.hasAttribute('data-neck-admin-upload-retry')&&s.edit?.file)upload(s.edit,s.edit.file);
      else if(button.hasAttribute('data-neck-admin-reset-file')&&s.edit)resetFile(s.edit);
      else if(button.hasAttribute('data-neck-admin-preview-retry')){clearFont();updateFont();}
      else if(button.hasAttribute('data-neck-admin-chain-retry'))drawChain();
    }
    function keydown(event) {
      if(event.key==='Enter'&&!event.isComposing&&event.target.matches('input:not([type=file])')){
        event.preventDefault();event.stopPropagation();find('[data-neck-admin-apply]:enabled')?.focus();
      }
    }
    function cleanup() {
      if(!alive)return;
      alive=false;clearPreview();
      el.removeEventListener('input',fields);el.removeEventListener('change',fields);el.removeEventListener('click',click);el.removeEventListener('keydown',keydown);
      if(s.detach===cleanup){s.update=null;s.detach=null;}
    }
    cleanup.pending=()=>changed(s.edit);
    cleanup.beforeSave=()=>{
      if(!changed(s.edit))return true;
      say(t('Apply or cancel your option changes before saving the product.','طبّق تعديلات الخيار أو ألغها قبل حفظ المنتج.'),true);
      (find('[data-neck-admin-apply]:enabled')||find('[data-neck-admin-cancel]'))?.focus();
      return false;
    };
    s.update=updateFont;s.detach=cleanup;
    el.addEventListener('input',fields);el.addEventListener('change',fields);el.addEventListener('click',click);el.addEventListener('keydown',keydown);
    render();return cleanup;
  }
  window.necklaceAdminMarkup=necklaceAdminMarkup;
  window.mountNecklaceAdmin=mountNecklaceAdmin;
})();
