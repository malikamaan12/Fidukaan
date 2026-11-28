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
  const builtInChains=['cable','curb','figaro','ball'];
  const photoDefaults={x:50,y:65,width:28};
  const photoControls={
    x:{label:['Pendant centre from left','مركز التعليقة من اليسار'],min:0,max:100},
    y:{label:['Pendant top from image top','موضع أعلى التعليقة من أعلى الصورة'],min:0,max:100},
    width:{label:['Pendant width in photo','عرض التعليقة في الصورة'],min:5,max:75}
  };
  const assetTypes={
    photo:{bytes:5*1024*1024,accept:'image/jpeg,image/png,image/webp,.jpg,.jpeg,.png,.webp'},
    model:{bytes:8*1024*1024,accept:'.glb,.stl,model/gltf-binary,model/stl'}
  };
  const modelModes={whole:['Complete chain','سلسلة كاملة'],repeat:['Repeating segment','جزء يتكرّر']};
  const comboPageSize=6;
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
  const builtIn=(group,code)=>group==='chainStyle'&&builtInChains.includes(code);
  const originalChain=code=>({label:[...(ServiceQuotes.chainStyles?.[code]||patterns[code])],profile:{...defaults,pattern:code}});
  const optionFor=(draft,group,code)=>currentOptions(draft,group)[code]||(builtIn(group,code)?originalChain(code):null);
  const slot=(key='')=>({original:key,key,previous:null,file:null,state:'',error:'',controller:null});
  const priceKey=(group,code)=>group+'-'+code;
  const charge=(draft,group,code)=>String(draft.feeInputs?.[priceKey(group,code)]??(draft.necklaceRatesMinor?.[group]?.[code]??0)/100);
  const asciiDigits=raw=>String(raw??'').trim().replace(/[٠-٩]/g,d=>String(d.charCodeAt(0)-1632)).replace(/[۰-۹]/g,d=>String(d.charCodeAt(0)-1776));
  function minor(raw) {
    const value=asciiDigits(raw).replace(/[٫،,]/g,'.').replace(/^\./,'0.');
    if(!/^\d+(?:\.\d{1,2})?$/.test(value))return null;
    const [whole,part='']=value.split('.');
    const amount=Number(whole)*100+Number(part.padEnd(2,'0'));
    return Number.isSafeInteger(amount)&&amount<=100000000?amount:null;
  }
  function stockQuantity(raw) {
    const value=asciiDigits(raw).replace(/٬/g,',');
    if(!value)return null;
    if(!/^(?:\d+|\d{1,3}(?:,\d{3})+)$/.test(value))return NaN;
    const units=Number(value.replace(/,/g,''));
    return Number.isSafeInteger(units)&&units<=1000000?units:NaN;
  }
  const combinationKey=(chainStyle,row)=>ServiceQuotes.chainStockKey({chainStyle,chainLength:row.length,metalColour:row.metal,finish:row.finish});
  const lowStock=(stock,threshold)=>stock>0&&Number.isInteger(threshold)&&stock<=threshold;
  function optionId() {
    const bytes=crypto.getRandomValues(new Uint8Array(16));
    return 'custom-'+Array.from(bytes,b=>b.toString(16).padStart(2,'0')).join('');
  }
  function session(draft) {
    if(!sessions.has(draft))sessions.set(draft,{id:'neck-admin-'+optionId().slice(7),group:'latinFont',edit:null,files:new Map(),standardDraftRows:new Map(),update:null,detach:null});
    return sessions.get(draft);
  }
  function selectOptions(options,current,t) {
    return Object.entries(options).map(([key,label])=>`<option value="${escape(key)}" ${current===key?'selected':''}>${escape(t(...label))}</option>`).join('');
  }
  function signature(e) {
    return JSON.stringify([e.names,e.price,e.profile,e.assets?.photo.key,e.assets?.photo.key?e.fit:null,
      e.assets?.model.key,e.assets?.model.key?[e.mode,e.turn]:null,e.comboEnabled,e.comboRows]);
  }
  function changed(e) {return !!e&&(!!e.file||!!e.assets?.photo.file||!!e.assets?.model.file||e.initial!==signature(e));}
  function stopUploads(e) {e.controller?.abort();e.assets?.photo.controller?.abort();e.assets?.model.controller?.abort();}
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
      <p class="cat-help">${t('Add fonts and customise chain styles for this necklace. Save the product to publish your changes.','أضف خطوطاً وخصّص أنماط السلاسل لهذه القلادة. احفظ المنتج لنشر تعديلاتك.')}</p>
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
    const stockNumber=new Intl.NumberFormat(regional,{useGrouping:false});
    const find=selector=>el.querySelector(selector);
    const groupSelect=find('[data-neck-admin-group]'),newButton=find('[data-neck-admin-add]');
    const list=find('[data-neck-admin-list]'),host=find('[data-neck-admin-editor]'),status=find('[data-neck-admin-status]');
    let alive=true,canvasFrame=0,canvasSequence=0,fontSequence=0,localFace=null,previewSource=null,previewReady=false,previewError=false;
    let photoView=null,photoKey='',photoSettings='',photoSeq=0,photoState='',modelVersion=0,modelSignature='',modelState='';
    const active=()=>alive&&el.isConnected;

    function say(message,error=false) {
      status.setAttribute('role',error?'alert':'status');status.classList.toggle('cat-error',error);status.textContent=message;
    }
    function newEdit(code=null) {
      const existing=code?optionFor(draft,s.group,code):null;
      if(s.edit||code&&!existing||!code&&entries(draft,s.group).length>=24)return;
      const e={group:s.group,code:code||optionId(),existing:!!existing,builtIn:builtIn(s.group,code),names:[...(existing?.label||['',''])],
        price:existing?charge(draft,s.group,code):'0',profile:{...defaults,...existing?.profile},
        originalKey:existing?.fontKey||'',file:null,uploadedKey:'',uploadState:'',uploadError:'',controller:null,
        sample:s.group==='arabicFont'?'نور':'Noor',metal:'gold'};
      if(s.group==='chainStyle'){
        e.assets={photo:slot(existing?.photoKey),model:slot(existing?.modelKey)};
        e.fit={...photoDefaults,...existing?.photoFit};e.mode=existing?.modelMode||'whole';
        e.turn=existing?.modelTurn||0;e.photoName=null;
        e.originalFit={...e.fit};e.originalMode=e.mode;e.originalTurn=e.turn;
        e.comboEnabled=Array.isArray(existing?.combinations);
        e.comboRows=e.comboEnabled?existing.combinations.map(r=>{
          const threshold=r.stock==null?null:draft.chainAlertThresholds?.[combinationKey(e.code,r)];
          return {length:r.length,metal:r.metal,finish:r.finish,price:String(r.priceMinor/100),available:r.available!==false,
            stock:r.stock==null?'':stockNumber.format(r.stock),threshold:threshold==null?'':stockNumber.format(threshold)};
        }):
          (s.standardDraftRows.get(e.code)||[]).map(row=>({...row}));
        e.comboPage=0;
      }
      e.initial=signature(e);s.edit=e;say('');render();
      find('[data-neck-admin-name="'+lang+'"]')?.focus();
    }
    function cancel() {
      const e=s.edit;if(!e)return;
      stopUploads(e);s.edit=null;say('');render();focusRow(e.code);
    }
    function focusRow(code) {
      const row=[...list.querySelectorAll('[data-neck-admin-edit]')].find(b=>b.dataset.neckAdminEdit===code);
      (row||newButton).focus();
    }
    function drawList() {
      const custom=entries(draft,s.group),rows=s.group==='chainStyle'?[...builtInChains.map(code=>[code,optionFor(draft,s.group,code)]),...custom]:custom;
      groupSelect.value=s.group;groupSelect.disabled=!!s.edit;newButton.disabled=!!s.edit||custom.length>=24;
      newButton.textContent=s.group==='chainStyle'?t('Add chain style','إضافة نمط سلسلة'):t('Add font','إضافة خط');
      if(!rows.length){list.innerHTML=`<p class="cat-help neck-admin-empty">${s.group==='chainStyle'?t('No custom chain styles yet.','لا توجد أنماط سلاسل مخصّصة بعد.'):t('No custom fonts of this type yet.','لا توجد خطوط مخصّصة من هذا النوع بعد.')}</p>`;return;}
      list.innerHTML=`<ul role="list" class="neck-admin-list">${rows.map(([code,def])=>{
        const price=minor(charge(draft,s.group,code)),labels=Array.isArray(def?.label)?def.label:['',''];
        const names=lang==='ar'?[['ar',labels[1]],['en',labels[0]]]:[['en',labels[0]],['ar',labels[1]]];
        const media=[def.photoKey?t('Photo','صورة'):'',def.modelKey?t('3D model','نموذج ثلاثي الأبعاد'):''].filter(Boolean);
        const stocked=Array.isArray(def.combinations)?def.combinations.filter(r=>r.available!==false&&r.stock!==0):null;
        const shown=stocked?stocked.length?t('From ','ابتداءً من ')+money.format(Math.min(...stocked.map(r=>r.priceMinor))/100):t('Unavailable','غير متاح'):
          price==null?'—':money.format(price/100);
        if(stocked)media.push(t('Available combinations','التركيبات المتاحة')+' · '+number.format(stocked.length)+' / '+number.format(def.combinations.length));
        return `<li><div class="neck-admin-names">${names.map(([l,v])=>`<bdi lang="${l}" dir="${l==='ar'?'rtl':'ltr'}">${escape(v)}</bdi>`).join('')}${media.length?`<small class="neck-admin-attached">${media.join(' · ')}</small>`:''}</div>
          <span class="neck-admin-price"><bdi>${escape(shown)}</bdi></span>
          <button type="button" class="cat-text-link" data-neck-admin-edit="${code}" aria-label="${escape(t('Edit ','تعديل ')+(lang==='ar'?labels[1]:labels[0]))}" ${s.edit?'disabled':''}>${t('Edit','تعديل')}</button></li>`;
      }).join('')}</ul>${custom.length>=24?`<p class="cat-help">${t('All 24 custom option slots in this group are in use.','استُخدمت الخيارات المخصّصة الـ٢٤ المتاحة لهذه المجموعة.')}</p>`:''}`;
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

    function chainAttachment(e,kind) {
      const photo=kind==='photo',asset=e.assets[kind],id=s.id+'-'+kind;
      const title=photo?t('Reference photo','صورة السلسلة'):t('3D chain model','نموذج السلسلة ثلاثي الأبعاد');
      const help=photo?t('Use a front-facing photo with space for the pendant. JPEG, PNG or WebP, up to 5 MiB and 20 megapixels.',
        'استخدم صورة أمامية مع مساحة للتعليقة. صور JPEG أو PNG أو WebP حتى ٥ ميبيبايت و٢٠ ميغابكسل.'):
        t('Upload a static, self-contained GLB or STL, up to 8 MiB and 80,000 triangles. Lay a whole chain flat with the pendant opening at the bottom, or use a short straight link segment to repeat.',
          'ارفع ملف GLB أو STL ثابتاً ومكتفياً بذاته، حتى ٨ ميبيبايت و٨٠ ألف مثلث. ضع السلسلة الكاملة بشكل مسطّح وفتحة التعليقة في الأسفل، أو استخدم جزءاً مستقيماً قصيراً لتكراره.');
      return `<fieldset class="neck-admin-asset" data-neck-admin-attachment="${kind}"><legend>${title}</legend>
        <p id="${id}-help" class="cat-help">${help}</p><div class="neck-admin-asset-tools">
        <label class="cat-field"><span class="cat-file-picker"><span data-neck-admin-file-label="${kind}">${photo?t('Choose photo','اختيار صورة'):t('Choose model','اختيار نموذج')}</span>
          <input type="file" data-neck-admin-asset="${kind}" accept="${assetTypes[kind].accept}" aria-describedby="${id}-help"></span></label>
        <button type="button" class="cat-text-link" data-neck-admin-asset-discard="${kind}" hidden>${t('Discard upload','إلغاء الرفع')}</button>
        <button type="button" class="cat-text-link" data-neck-admin-asset-remove="${kind}" hidden>${photo?t('Remove photo','إزالة الصورة'):t('Remove model','إزالة النموذج')}</button>
        <button type="button" class="cat-text-link" data-neck-admin-asset-restore="${kind}" hidden>${photo?t('Restore saved photo','استعادة الصورة المحفوظة'):t('Restore saved model','استعادة النموذج المحفوظ')}</button>
        <button type="button" class="cat-text-link" data-neck-admin-asset-retry="${kind}" hidden>${t('Retry upload','إعادة محاولة الرفع')}</button></div>
        <p class="neck-admin-asset-status" data-neck-admin-asset-status="${kind}" role="status"></p>
        ${photo?`<div class="neck-admin-reference" data-neck-admin-asset-controls="photo" ${asset.key?'':'hidden'}>
          <label class="cat-field">${t('Name on pendant','الاسم على التعليقة')}<input type="text" data-neck-admin-photo-name maxlength="80" dir="auto" value="${escape(e.photoName??t('Noor','نور'))}" autocomplete="off"></label>
          <div class="neck-admin-sliders">${Object.entries(photoControls).map(([key,def])=>`<label><span>${t(...def.label)} <bdi data-neck-admin-fit-value="${key}">${number.format(e.fit[key])}${t('%','٪')}</bdi></span>
            <input type="range" dir="ltr" data-neck-admin-photo-fit="${key}" min="${def.min}" max="${def.max}" step="1" value="${Number(e.fit[key])}" aria-valuetext="${number.format(e.fit[key])}${t('%','٪')}"></label>`).join('')}</div>
          <div class="neck-admin-ref-image" data-neck-admin-photo-preview></div></div>`:
        `<div data-neck-admin-asset-controls="model" class="neck-admin-model" ${asset.key?'':'hidden'}>
          <div class="neck-admin-grid"><label class="cat-field">${t('Use uploaded model as','استخدام النموذج المرفوع كـ')}<select data-neck-admin-model-mode>${selectOptions(modelModes,e.mode,t)}</select></label>
          <label class="cat-field">${t('Model alignment','محاذاة النموذج')}<select data-neck-admin-model-turn>${[0,90,180,270].map(angle=>`<option value="${angle}" ${e.turn===angle?'selected':''}>${number.format(angle)}°</option>`).join('')}</select></label></div>
          <div class="neck-admin-swatch"><canvas width="640" height="256" role="img" aria-label="${t('Uploaded model preview','معاينة النموذج المرفوع')}" data-neck-admin-model-preview></canvas></div></div>`}
        <p class="neck-admin-asset-status" data-neck-admin-render-status="${kind}" role="status"></p>
        <button type="button" class="cat-text-link" data-neck-admin-render-retry="${kind}" hidden>${t('Retry preview','إعادة تحميل المعاينة')}</button></fieldset>`;
    }

    function chainFields(e) {
      return `<div class="neck-admin-chain"><div class="neck-admin-grid"><label class="cat-field">${t('Link pattern','نمط الحلقات')}
        <select data-neck-admin-pattern>${selectOptions(patterns,e.profile.pattern,t)}</select></label>
        <label class="cat-field">${t('Preview metal','لون المعدن للمعاينة')}<select data-neck-admin-metal>${selectOptions(metals,e.metal,t)}</select></label></div>
        <div class="neck-admin-sliders">${Object.entries(dimensions).map(([key,def])=>`<label><span>${t(...def.label)} <bdi data-neck-admin-value="${key}">${number.format(e.profile[key])}${t('%','٪')}</bdi></span>
          <input type="range" data-neck-admin-dimension="${key}" min="${def.min}" max="${def.max}" step="1" value="${Number(e.profile[key])}" aria-valuetext="${number.format(e.profile[key])}${t('%','٪')}"></label>`).join('')}</div>
        <p class="neck-admin-preview-label">${t('Link pattern preview','معاينة نمط الحلقات')}</p>
        <div class="neck-admin-swatch"><canvas width="640" height="184" role="img" aria-label="${t('Link pattern preview','معاينة نمط الحلقات')}" data-neck-admin-chain-preview></canvas>
        <p class="cat-help" data-neck-admin-chain-status role="status"></p></div>
        <button type="button" class="cat-text-link" data-neck-admin-chain-retry hidden>${t('Retry preview','إعادة تحميل المعاينة')}</button>
        ${chainAttachment(e,'photo')}${chainAttachment(e,'model')}
        ${e.builtIn?`<button type="button" class="cat-text-link" data-neck-admin-chain-default>${t('Restore original chain design','استعادة تصميم السلسلة الأصلي')}</button>`:''}</div>`;
    }

    function feeField(e) {
      const label=e.group==='chainStyle'?t('Standard chain fee','رسم السلسلة عند التسعير العادي'):t('Extra price per necklace','السعر الإضافي لكل قلادة');
      return `<label class="cat-field neck-admin-fee">${label}
        <span class="cat-price-input"><input data-neck-admin-fee inputmode="decimal" dir="ltr" value="${escape(e.price)}"><span>${t('QAR','ر.ق.')}</span></span></label>`;
    }

    function stockFields(e) {
      return `<fieldset class="neck-admin-stock" data-neck-admin-stock><legend>${t('Chain pricing and availability','أسعار السلسلة وتوافرها')}</legend>
        <div class="neck-admin-grid"><label class="cat-field">${t('Pricing method','طريقة التسعير')}<select data-neck-admin-combo-mode>
          <option value="standard" ${e.comboEnabled?'':'selected'}>${t('Standard pricing','التسعير العادي')}</option>
          <option value="combinations" ${e.comboEnabled?'selected':''}>${t('Price by combination','سعر لكل تركيبة')}</option></select></label>
          ${feeField(e)}</div>
        <p class="cat-help" data-neck-admin-combo-help></p>
        <div data-neck-admin-combo-panel ${e.comboEnabled?'':'hidden'}>
          <p class="cat-help neck-admin-stock-guidance" id="${s.id}-quantity-help">${t('Leave the stock quantity blank to leave it untracked. Zero marks the combination as sold out. You can turn off ordering and keep its count.',
            'اترك كمية المخزون فارغة لعدم تتبّعها. الصفر يعني نفاد مخزون التركيبة. يمكنك إيقاف الطلب مع الاحتفاظ بالكمية.')}</p>
          <p class="cat-help neck-admin-stock-guidance" id="${s.id}-threshold-help">${t('A quantity from 1 to the threshold appears as low on the stock list when you save. The team receives an alert when stock drops into that range or reaches zero. A blank or zero threshold gives sell-out alerts only.',
            'عند الحفظ تظهر الكمية من ١ إلى الحدّ المحدّد كمخزون منخفض في قائمة المخزون. يتلقّى الفريق تنبيهاً عندما تنخفض الكمية إلى هذا النطاق أو تنفد. اترك الحدّ فارغاً أو أدخل صفراً لتلقّي تنبيهات النفاد فقط.')}</p>
          <p class="neck-admin-stock-count" data-neck-admin-combo-count role="status"></p>
          <p id="${s.id}-stock-error" class="neck-admin-stock-error" role="alert" data-neck-admin-combo-error></p>
          <div class="neck-admin-stock-rows" data-neck-admin-combo-list></div>
          <nav class="neck-admin-stock-pages" data-neck-admin-combo-pages aria-label="${t('Combination pages','صفحات التركيبات')}" hidden>
            <button type="button" class="cat-text-link" data-neck-admin-combo-page="prev">${t('Previous','السابق')}</button>
            <span data-neck-admin-combo-position></span>
            <button type="button" class="cat-text-link" data-neck-admin-combo-page="next">${t('Next','التالي')}</button></nav>
          <button type="button" class="cat-button" data-neck-admin-combo-add>${t('Add combination','إضافة تركيبة')}</button>
        </div></fieldset>`;
    }

    function comboRow(row,index) {
      const n=number.format(index+1),stock=stockQuantity(row.stock),tracked=Number.isInteger(stock);
      return `<fieldset class="neck-admin-stock-row" data-neck-admin-combo-row="${index}"><legend>${t('Combination ','التركيبة ')}${n}</legend>
        <div class="neck-admin-stock-fields"><label class="cat-field">${t('Length','الطول')}<span class="cat-price-input">
          <input data-neck-admin-combo-length inputmode="decimal" dir="ltr" autocomplete="off" value="${escape(row.length)}"><span>${t('cm','سم')}</span></span></label>
          <label class="cat-field">${t('Metal colour','لون المعدن')}<select data-neck-admin-combo-metal>${selectOptions(metals,row.metal,t)}</select></label>
          <label class="cat-field">${t('Surface finish','التشطيب')}<select data-neck-admin-combo-finish>${selectOptions(ServiceQuotes.necklaceFinishes,row.finish,t)}</select></label>
          <label class="cat-field">${t('Combination price','سعر التركيبة')}<span class="cat-price-input">
          <input data-neck-admin-combo-price inputmode="decimal" dir="ltr" autocomplete="off" value="${escape(row.price)}"><span>${t('QAR','ر.ق.')}</span></span></label>
          <label class="cat-field">${t('Stock quantity','كمية المخزون')}
            <input data-neck-admin-combo-stock inputmode="numeric" dir="ltr" autocomplete="off" value="${escape(row.stock??'')}" placeholder="${t('Untracked','غير متتبّع')}" aria-describedby="${s.id}-quantity-help"></label>
          <label class="cat-field">${t('Low-stock threshold','حدّ تنبيه انخفاض المخزون')}
            <input data-neck-admin-combo-threshold inputmode="numeric" dir="ltr" autocomplete="off" value="${tracked?escape(row.threshold):''}" placeholder="${t('Off','متوقف')}" aria-describedby="${s.id}-threshold-help" ${tracked?'':'disabled'}></label></div>
        <div class="neck-admin-stock-actions"><label class="cat-publish"><input type="checkbox" data-neck-admin-combo-available ${row.available?'checked':''}><span>${t('Enable ordering','السماح بالطلب')}</span></label>
          <span class="neck-admin-sold-out" data-neck-admin-combo-stock-state role="status" ${stock===0?'':'hidden'}>${t('Sold out','نفد المخزون')}</span>
          <span class="neck-admin-low-stock" data-neck-admin-combo-low role="status" ${lowStock(stock,stockQuantity(row.threshold))?'':'hidden'}>${t('Low stock','المخزون منخفض')}</span>
          <button type="button" class="cat-text-link" data-neck-admin-combo-remove="${index}" aria-label="${t('Remove combination ','إزالة التركيبة ')}${n}">${t('Remove','إزالة')}</button></div></fieldset>`;
    }

    function stockSummary(e) {
      const all=e.comboRows.length,available=e.comboRows.filter(r=>{const units=stockQuantity(r.stock);return r.available&&(units===null||units>0);}).length;
      const summary=find('[data-neck-admin-combo-count]');
      summary.dataset.empty=String(!available);
      const text=!available?t('Saving without an available combination makes this chain unavailable to customers.','حفظ المنتج دون تركيبة متاحة يجعل هذه السلسلة غير متاحة للعملاء.'):
        t('Available to order','متاحة للطلب')+' · '+number.format(available)+' / '+number.format(all);
      if(summary.textContent!==text)summary.textContent=text;
    }

    function drawStock(e) {
      const rows=e.comboRows,panel=find('[data-neck-admin-combo-panel]');
      panel.hidden=!e.comboEnabled;
      clearStockError();
      const help=find('[data-neck-admin-combo-help]');
      if(!e.comboEnabled){
        help.textContent=rows.length?
          t('Saving with standard pricing removes the combination prices for this style. You can switch back to review them before saving.',
            'يؤدي حفظ المنتج بالتسعير العادي إلى إزالة أسعار التركيبات لهذا النمط. يمكنك الرجوع إليها ومراجعتها قبل الحفظ.'):
          t('The standard chain fee applies alongside the usual length, metal colour and finish charges.',
            'يُحتسب رسم السلسلة العادي مع الرسوم المعتادة للطول ولون المعدن والتشطيب.');
        return;
      }
      help.textContent=t('Each row sets one price per necklace for length, metal colour and surface finish together. Material, pendant, lettering and setup charges still apply. The standard chain fee is stored for standard pricing.',
        'يحدّد كل صف سعراً واحداً لكل قلادة يجمع الطول ولون المعدن والتشطيب. تُحسب أيضاً رسوم الخامة والتعليقة والخط والتجهيز. يُحفظ رسم السلسلة العادي للتسعير العادي.');
      const pages=Math.max(1,Math.ceil(rows.length/comboPageSize));
      e.comboPage=Math.min(Math.max(e.comboPage,0),pages-1);
      const first=e.comboPage*comboPageSize;
      find('[data-neck-admin-combo-list]').innerHTML=rows.slice(first,first+comboPageSize).map((row,i)=>comboRow(row,first+i)).join('');
      stockSummary(e);
      const add=find('[data-neck-admin-combo-add]');
      add.disabled=rows.length>=ServiceQuotes.chainCombinationLimit;
      add.textContent=add.disabled?t('Combination limit reached','بلغت الحد الأقصى للتركيبات'):t('Add combination','إضافة تركيبة');
      find('[data-neck-admin-combo-pages]').hidden=pages<2;
      find('[data-neck-admin-combo-page=prev]').disabled=e.comboPage===0;
      find('[data-neck-admin-combo-page=next]').disabled=e.comboPage+1>=pages;
      find('[data-neck-admin-combo-position]').textContent=t('Page ','الصفحة ')+number.format(e.comboPage+1)+' / '+number.format(pages);
    }

    function clearStockError() {
      const message=find('[data-neck-admin-combo-error]');
      if(!message||!message.textContent)return;
      message.textContent='';
      for(const field of host.querySelectorAll('[data-neck-admin-combo-row] [aria-invalid=true]')){
        field.removeAttribute('aria-invalid');
        if(field.hasAttribute('data-neck-admin-combo-stock'))field.setAttribute('aria-describedby',s.id+'-quantity-help');
        else if(field.hasAttribute('data-neck-admin-combo-threshold'))field.setAttribute('aria-describedby',s.id+'-threshold-help');
        else field.removeAttribute('aria-describedby');
      }
    }
    function stockProblem(e,index,field,message) {
      e.comboPage=Math.floor(index/comboPageSize);
      drawStock(e);
      const input=find('[data-neck-admin-combo-row="'+index+'"] [data-neck-admin-combo-'+field+']');
      find('[data-neck-admin-combo-error]').textContent=t('Combination ','التركيبة ')+number.format(index+1)+' — '+message;
      if(input){
        input.setAttribute('aria-invalid','true');
        const help=field==='stock'?'quantity':field==='threshold'?'threshold':null;
        input.setAttribute('aria-describedby',s.id+'-stock-error'+(help?' '+s.id+'-'+help+'-help':''));
        input.focus();
      }
      return null;
    }
    function prepareCombinations(e) {
      const combinations=[],thresholds={},seen=new Map();
      if(e.comboRows.length>ServiceQuotes.chainCombinationLimit){
        return stockProblem(e,ServiceQuotes.chainCombinationLimit,'length',t('Use up to 120 combinations per chain.','يمكن إضافة ١٢٠ تركيبة لكل سلسلة كحد أقصى.'));
      }
      for(const [index,row] of e.comboRows.entries()){
        const length=ServiceQuotes.chainCombinationLength(row.length),priceMinor=minor(row.price),stock=stockQuantity(row.stock);
        if(length==null)return stockProblem(e,index,'length',t('Enter a length from 20 to 120 cm, with up to one decimal place.','أدخل طولاً من ٢٠ إلى ١٢٠ سم، بمنزلة عشرية واحدة كحد أقصى.'));
        if(!Object.hasOwn(metals,row.metal))return stockProblem(e,index,'metal',t('Select a metal colour.','اختر لون المعدن.'));
        if(!Object.hasOwn(ServiceQuotes.necklaceFinishes,row.finish))return stockProblem(e,index,'finish',t('Select a surface finish.','اختر تشطيب السطح.'));
        if(priceMinor===null)return stockProblem(e,index,'price',t('Enter QAR 0 to 1,000,000 with up to two decimal places.','أدخل مبلغاً بين ٠ ومليون ر.ق. وبمنزلتين عشريتين كحد أقصى.'));
        if(Number.isNaN(stock))return stockProblem(e,index,'stock',t('Enter a whole number from 0 to 1,000,000, or leave the quantity blank.','أدخل عدداً صحيحاً من ٠ إلى مليون، أو اترك الكمية فارغة.'));
        const threshold=stock===null?null:stockQuantity(row.threshold);
        if(Number.isNaN(threshold))return stockProblem(e,index,'threshold',t('Enter a whole number from 0 to 1,000,000, or leave the threshold blank.','أدخل عدداً صحيحاً من ٠ إلى مليون، أو اترك حدّ التنبيه فارغاً.'));
        const key=combinationKey(e.code,{...row,length});
        if(seen.has(key)){
          const other=number.format(seen.get(key)+1);
          return stockProblem(e,index,'length',t('The length, metal colour and finish already match combination '+other+'.','يتطابق الطول ولون المعدن والتشطيب مع التركيبة '+other+'.'));
        }
        seen.set(key,index);
        if(threshold!==null)thresholds[key]=threshold;
        combinations.push({length,metal:row.metal,finish:row.finish,priceMinor,available:row.available===true,...(stock===null?{}:{stock})});
      }
      return {combinations,thresholds};
    }

    function focusStock(index) {
      (find('[data-neck-admin-combo-row="'+index+'"] [data-neck-admin-combo-length]')||find('[data-neck-admin-combo-add]'))?.focus();
    }
    function stockClick(e,button) {
      if(!e.comboEnabled)return;
      if(button.hasAttribute('data-neck-admin-combo-add')){
        if(e.comboRows.length>=ServiceQuotes.chainCombinationLimit)return;
        const index=e.comboRows.length;
        e.comboRows.push({length:'',metal:'gold',finish:'polished',price:'',available:true,stock:'',threshold:''});
        e.comboPage=Math.floor(index/comboPageSize);drawStock(e);focusStock(index);
      }else if(button.hasAttribute('data-neck-admin-combo-remove')){
        const index=Number(button.dataset.neckAdminComboRemove);
        if(!Number.isInteger(index)||index<0||index>=e.comboRows.length)return;
        e.comboRows.splice(index,1);drawStock(e);focusStock(Math.min(index,e.comboRows.length-1));
      }else if(button.hasAttribute('data-neck-admin-combo-page')){
        e.comboPage+=button.dataset.neckAdminComboPage==='next'?1:-1;
        drawStock(e);focusStock(e.comboPage*comboPageSize);
      }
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
          ${e.group==='chainStyle'?'':feeField(e)}</div>
        ${e.group==='chainStyle'?stockFields(e)+chainFields(e):fontFields(e)}
        <div class="neck-admin-actions"><button type="button" class="cat-button cat-primary" data-neck-admin-apply>${e.existing?t('Apply changes','تطبيق التعديلات'):t('Add option','إضافة الخيار')}</button>
        <button type="button" class="cat-button" data-neck-admin-cancel>${t('Cancel','إلغاء')}</button>
        ${e.existing&&!e.builtIn?`<button type="button" class="cat-text-link neck-admin-remove" data-neck-admin-remove>${t('Remove option','إزالة الخيار')}</button>`:''}</div></section>`;
      if(e.group==='chainStyle'){drawStock(e);drawChain();updateAssets();}else updateFont();
    }
    function render() {drawList();drawEditor();}

    function assetError(kind,code) {
      if(code==='not_authorized')return t('Sign in with a staff account to upload this file.','سجّل الدخول بحساب فريق مخوّل لرفع الملف.');
      if(code==='storage_unavailable')return t('The file could not be stored. Retry the upload.','تعذّر حفظ الملف. أعد محاولة الرفع.');
      if(code==='asset_too_large')return kind==='photo'?t('Choose a photo of 5 MiB or less.','اختر صورة بحجم ٥ ميبيبايت أو أقل.'):
        t('Choose a model of 8 MiB or less.','اختر نموذجاً بحجم ٨ ميبيبايت أو أقل.');
      if(code==='model_too_complex')return t('Simplify the mesh and scene, up to 80,000 triangles.','بسّط المجسّم والمشهد إلى ٨٠ ألف مثلث كحد أقصى.');
      if(code==='unsupported_model')return t('Export a static, self-contained triangle mesh as GLB or STL.','صدّر مجسّماً مثلثياً ثابتاً ومكتفياً بذاته بصيغة GLB أو STL.');
      if(code==='invalid_photo'||kind==='photo'&&code==='invalid_field')return t('Choose a valid JPEG, PNG or WebP image of up to 20 megapixels.','اختر صورة JPEG أو PNG أو WebP صالحة بدقّة لا تتجاوز ٢٠ ميغابكسل.');
      if(code==='invalid_model'||kind==='model'&&code==='invalid_field')return t('Choose a readable GLB or STL triangle mesh.','اختر مجسّماً مثلثياً بصيغة GLB أو STL يمكن قراءته.');
      return t('The upload could not be confirmed. Try again.','تعذّر تأكيد الرفع. حاول مجدداً.');
    }
    function attachmentSettings(e,kind) {
      return kind==='photo'?{fit:{...e.fit}}:{mode:e.mode,turn:e.turn};
    }
    async function uploadAsset(e,kind,file) {
      const a=e.assets[kind];
      if(!a.file||a.state==='ready')a.previous={key:a.key,...attachmentSettings(e,kind)};
      a.controller?.abort();
      const controller=new AbortController();a.controller=controller;
      a.file=file;a.key='';a.state='uploading';a.error='';s.update?.();
      try {
        if(!file.size)throw Error(kind==='photo'?'invalid_photo':'invalid_model');
        if(file.size>assetTypes[kind].bytes)throw Error('asset_too_large');
        const body=new FormData();body.set('kind',kind);body.set('file',file);
        const response=await fetch('/api/catalogue/chain-asset',{method:'POST',body,cache:'no-store',credentials:'same-origin',signal:controller.signal});
        const result=await response.json().catch(()=>null);
        if(!response.ok)throw Error(response.status===401||response.status===403?'not_authorized':result?.error||'upload_failed');
        if(typeof result?.key!=='string'||!fontPattern.test(result.key))throw Error('upload_failed');
        if(a.controller!==controller||s.edit!==e)return;
        a.key=result.key;a.state='ready';
      } catch(error) {
        if(a.controller!==controller||s.edit!==e||controller.signal.aborted)return;
        a.error=error.message;a.state='error';
      } finally {
        if(a.controller===controller&&s.edit===e){a.controller=null;s.update?.();}
      }
    }
    function alterAsset(e,kind,action) {
      const a=e.assets[kind],saved=optionFor(draft,e.group,e.code);
      const previous=action==='discard'?a.previous:action==='restore'?{key:a.original,fit:saved?.photoFit||photoDefaults,mode:saved?.modelMode||'whole',turn:saved?.modelTurn||0}:null;
      a.controller?.abort();a.controller=null;a.key=previous?.key||'';a.previous=null;a.file=null;a.state='';a.error='';
      if(previous&&kind==='photo')e.fit={...previous.fit};
      if(previous&&kind==='model'){e.mode=previous.mode;e.turn=previous.turn;}
    }
    function resetDesign(e) {
      if(!e.builtIn)return;
      for(const kind of ['photo','model'])alterAsset(e,kind,'remove');
      e.profile={...originalChain(e.code).profile};e.fit={...photoDefaults};e.mode='whole';e.turn=0;
      drawEditor();find('[data-neck-admin-pattern]')?.focus();
      say(t('Original chain design restored in this draft.','استُعيد تصميم السلسلة الأصلي في هذه المسودة.'));
    }
    function previewStatus(kind,state) {
      const label=find('[data-neck-admin-render-status="'+kind+'"]');
      if(!label)return;
      const photo=kind==='photo';
      const sharedFeedback=photo&&!!find('[data-neck-admin-photo-preview] .chain-photo-message');
      label.textContent=sharedFeedback?'':state==='loading'?(photo?t('Loading the reference photo…','جارٍ تحميل صورة السلسلة…'):t('Rendering the uploaded model…','جارٍ عرض النموذج المرفوع…')):
        state==='error'?(photo?t('The reference photo could not be displayed.','تعذّر عرض صورة السلسلة.'):t('The uploaded 3D model could not be displayed.','تعذّر عرض النموذج المرفوع ثلاثي الأبعاد.')):'';
      label.classList.toggle('neck-admin-error',state==='error');
      find('[data-neck-admin-render-retry="'+kind+'"]').hidden=state!=='error'||sharedFeedback;
      if(photo)photoState=state;else modelState=state;
      syncApply();
    }
    function unresolvedAsset(e) {
      return ['photo','model'].find(kind=>{
        const a=e.assets[kind];
        const settingsChanged=kind==='photo'?JSON.stringify(e.fit)!==JSON.stringify(e.originalFit):e.mode!==e.originalMode||e.turn!==e.originalTurn;
        const needsPreview=!!a.file||!!a.key&&(a.key!==a.original||settingsChanged);
        return needsPreview&&(!a.key||(kind==='photo'?photoState:modelState)!=='ready');
      });
    }
    function syncApply() {
      const e=s.edit,button=find('[data-neck-admin-apply]');
      if(button&&e?.group==='chainStyle')button.disabled=!!unresolvedAsset(e);
    }
    function disposePhoto() {
      photoSeq++;photoView?.dispose();photoView=null;photoKey='';photoSettings='';photoState='';
    }
    function drawReference(e,force=false) {
      const key=e.assets.photo.key,box=find('[data-neck-admin-photo-preview]');
      if(!box)return;
      if(!key){
        if(photoKey||photoView)disposePhoto();previewStatus('photo','');return;
      }
      const sample=t('Noor','نور'),name=e.photoName??sample;
      const settings=JSON.stringify([key,e.fit.x,e.fit.y,e.fit.width,name,e.metal,lang]);
      if(!force&&photoKey===key&&photoSettings===settings)return;
      const options={photoKey:key,photoFit:{...e.fit},name,sampleName:sample,metal:e.metal,finish:'polished',
        latinFont:ServiceQuotes.necklaceDefaults?.latinFont||'allura',arabicFont:ServiceQuotes.necklaceDefaults?.arabicFont||'ruqaa',
        necklaceOptions:draft.necklaceOptions||{},pendantSize:32,locale:lang,alt:t('Chain reference photo','صورة السلسلة')};
      if(!force&&photoKey===key&&photoView){
        photoSettings=settings;
        try{photoView.update(options);}catch{previewStatus('photo','error');}
        return;
      }
      disposePhoto();const seq=photoSeq;photoKey=key;photoSettings=settings;previewStatus('photo','loading');
      function receive(value) {
        if(!active()||seq!==photoSeq||s.edit!==e||e.assets.photo.key!==key)return;
        const state=typeof value==='string'?value:box.dataset.chainPhoto;
        if(['loading','ready','error'].includes(state))previewStatus('photo',state);
      }
      try {
        photoView=window.DukaanChainPhoto.create(box,{...options,onStatus:receive});
        receive(box.dataset.chainPhoto);
      }catch{if(active()&&seq===photoSeq)previewStatus('photo','error');}
    }
    async function drawModel(e,force=false) {
      const canvas=find('[data-neck-admin-model-preview]'),key=e.assets.model.key;
      if(!canvas)return;
      const identity=key?JSON.stringify([key,e.mode,e.turn,e.metal]):'';
      if(!force&&identity===modelSignature)return;
      const version=++modelVersion;modelSignature=identity;
      delete canvas.dataset.ready;delete canvas.dataset.chainPreview;delete canvas.dataset.modelKey;
      const ctx=canvas.getContext('2d');
      ctx?.clearRect(0,0,canvas.width,canvas.height);
      if(!key){previewStatus('model','');return;}
      canvas.dataset.chainPreview='loading';previewStatus('model','loading');
      const current=()=>active()&&version===modelVersion&&s.edit===e&&e.assets.model.key===key;
      const option={label:[...e.names],profile:{...e.profile},modelKey:key,modelMode:e.mode,modelTurn:e.turn};
      try {
        const engine=await getSwatch();if(!current())return;
        const buffer=document.createElement('canvas');buffer.width=canvas.width;buffer.height=canvas.height;
        const rendered=await engine.renderUploadedChainSwatch(buffer,option,e.metal);
        if(!current())return;
        if(!rendered||!ctx)throw Error('model preview');
        ctx.drawImage(buffer,0,0);canvas.dataset.ready='true';canvas.dataset.modelKey=key;
        canvas.dataset.chainPreview=buffer.dataset.chainPreview||'uploaded';previewStatus('model','ready');
      }catch{if(current()){canvas.dataset.chainPreview='error';previewStatus('model','error');}}
    }
    function updateAssets() {
      const e=s.edit;if(!active()||e?.group!=='chainStyle')return;
      for(const kind of ['photo','model']){
        const a=e.assets[kind],photo=kind==='photo';
        const field=attribute=>find('[data-neck-admin-'+attribute+'="'+kind+'"]');
        field('attachment').dataset.uploadState=a.state||(a.key?'existing':'empty');
        field('file-label').textContent=photo?(a.key?t('Replace photo','استبدال الصورة'):t('Choose photo','اختيار صورة')):(a.key?t('Replace model','استبدال النموذج'):t('Choose model','اختيار نموذج'));
        const message=field('asset-status');
        message.classList.toggle('neck-admin-error',a.state==='error');
        message.textContent=a.state==='error'?assetError(kind,a.error):a.state==='uploading'?t('Checking and uploading ','جارٍ التحقق من الملف ورفعه ')+a.file.name:
          a.state==='ready'?a.file.name:'';
        field('asset-controls').hidden=!a.key;
        field('asset-discard').hidden=!a.file;
        field('asset-remove').hidden=!a.key;
        field('asset-restore').hidden=!!a.file||!a.original||a.key===a.original;
        field('asset-retry').hidden=a.state!=='error'||['invalid_field','asset_too_large','invalid_photo','invalid_model','unsupported_model','model_too_complex'].includes(a.error);
      }
      for(const key of Object.keys(photoControls)){
        const range=find('[data-neck-admin-photo-fit="'+key+'"]'),text=number.format(e.fit[key])+t('%','٪');
        range.value=String(e.fit[key]);range.setAttribute('aria-valuetext',text);find('[data-neck-admin-fit-value="'+key+'"]').textContent=text;
      }
      find('[data-neck-admin-model-mode]').value=e.mode;find('[data-neck-admin-model-turn]').value=String(e.turn);
      drawReference(e);drawModel(e);syncApply();
    }

    function clearFont() {
      fontSequence++;
      if(localFace&&document.fonts)document.fonts.delete(localFace);
      localFace=null;previewSource=null;previewReady=false;previewError=false;
    }
    function clearPreview() {
      cancelAnimationFrame(canvasFrame);canvasFrame=0;canvasSequence++;clearFont();
      disposePhoto();modelVersion++;modelState='';modelSignature='';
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
    function updateDraft(group,code,definition,priceMinor,thresholds={}) {
      const options={...draft.necklaceOptions},groupOptions={...options[group]};
      const rates={...draft.necklaceRatesMinor},groupRates={...rates[group]};
      const fees={...draft.feeInputs},key=priceKey(group,code);
      if(definition)groupOptions[code]=definition;else delete groupOptions[code];
      if(definition||builtIn(group,code))fees[key]=String(priceMinor/100);else delete fees[key];
      if((definition||builtIn(group,code))&&priceMinor)groupRates[code]=priceMinor;else delete groupRates[code];
      if(Object.keys(groupOptions).length)options[group]=groupOptions;else delete options[group];
      if(Object.keys(groupRates).length)rates[group]=groupRates;else delete rates[group];
      draft.necklaceOptions=options;draft.necklaceRatesMinor=rates;draft.feeInputs=fees;
      if(group==='chainStyle'){
        const otherStyles=Object.entries(draft.chainAlertThresholds??{}).filter(([key])=>!key.startsWith(code+'|'));
        draft.chainAlertThresholds={...Object.fromEntries(otherStyles),...thresholds};
      }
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
      let thresholds;
      if(e.group==='chainStyle') {
        if(e.comboEnabled){
          const prepared=prepareCombinations(e);
          if(prepared===null)return;
          definition.combinations=prepared.combinations;
          thresholds=prepared.thresholds;
        }
        if(!Object.hasOwn(patterns,e.profile.pattern)||Object.entries(dimensions).some(([k,v])=>!Number.isInteger(e.profile[k])||e.profile[k]<v.min||e.profile[k]>v.max))return;
        const pending=unresolvedAsset(e);
        if(pending){
          invalid(find('[data-neck-admin-asset="'+pending+'"]'),t('Finish or discard the upload and check the preview before applying.','أكمل الرفع أو ألغِه وتحقّق من المعاينة قبل تطبيق التعديلات.'));return;
        }
        definition.profile={...e.profile};
        if(e.assets.photo.key){definition.photoKey=e.assets.photo.key;definition.photoFit={...e.fit};}
        if(e.assets.model.key){definition.modelKey=e.assets.model.key;definition.modelMode=e.mode;definition.modelTurn=e.turn;}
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
      if(e.group==='chainStyle'){
        if(!e.comboEnabled&&e.comboRows.length)s.standardDraftRows.set(e.code,e.comboRows.map(row=>({...row})));
        else s.standardDraftRows.delete(e.code);
      }
      const standard=e.builtIn?originalChain(e.code):null;
      const usesStandard=standard&&!definition.photoKey&&!definition.modelKey&&!Object.hasOwn(definition,'combinations')&&
        standard.label.every((value,i)=>value===definition.label[i])&&Object.keys(standard.profile).every(key=>standard.profile[key]===definition.profile[key]);
      updateDraft(e.group,e.code,usesStandard?null:definition,price,thresholds);
      s.edit=null;render();say(e.existing?t('Option updated in the product draft.','حُدّث الخيار في مسودة المنتج.'):t('Option added to the product draft.','أُضيف الخيار إلى مسودة المنتج.'));
      focusRow(e.code);onChange?.();
    }
    function remove() {
      const e=s.edit;if(!e?.existing||e.builtIn)return;
      s.standardDraftRows.delete(e.code);
      stopUploads(e);updateDraft(e.group,e.code,null,0);s.edit=null;render();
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
      if(e.group==='chainStyle'&&input.hasAttribute('data-neck-admin-combo-mode')){
        if(event.type==='change'&&['standard','combinations'].includes(input.value)){
          e.comboEnabled=input.value==='combinations';say('');drawStock(e);
        }
        return;
      }
      const rowElement=input.closest('[data-neck-admin-combo-row]');
      if(rowElement&&e.comboEnabled){
        const row=e.comboRows[Number(rowElement.dataset.neckAdminComboRow)];
        if(!row)return;
        clearStockError();
        if(input.hasAttribute('data-neck-admin-combo-length'))row.length=input.value;
        else if(input.hasAttribute('data-neck-admin-combo-metal'))row.metal=input.value;
        else if(input.hasAttribute('data-neck-admin-combo-finish'))row.finish=input.value;
        else if(input.hasAttribute('data-neck-admin-combo-price'))row.price=input.value;
        else if(input.hasAttribute('data-neck-admin-combo-stock')||input.hasAttribute('data-neck-admin-combo-threshold')){
          const thresholdInput=rowElement.querySelector('[data-neck-admin-combo-threshold]');
          if(input===thresholdInput)row.threshold=input.value;
          else {
            row.stock=input.value;
            thresholdInput.disabled=!Number.isInteger(stockQuantity(row.stock));
            thresholdInput.value=thresholdInput.disabled?'':row.threshold??'';
            stockSummary(e);
          }
          const stock=stockQuantity(row.stock);
          rowElement.querySelector('[data-neck-admin-combo-stock-state]').hidden=stock!==0;
          rowElement.querySelector('[data-neck-admin-combo-low]').hidden=!lowStock(stock,stockQuantity(row.threshold));
        }
        else if(input.hasAttribute('data-neck-admin-combo-available')){row.available=input.checked;stockSummary(e);}
        return;
      }
      if(input.hasAttribute('aria-invalid')){input.removeAttribute('aria-invalid');say('');}
      const loc=input.dataset.neckAdminName;
      if(loc==='en'||loc==='ar')e.names[loc==='ar'?1:0]=input.value;
      else if(input.hasAttribute('data-neck-admin-fee'))e.price=input.value;
      else if(input.hasAttribute('data-neck-admin-sample')){e.sample=input.value;fontDisplay(e);}
      else if(input.hasAttribute('data-neck-admin-file')&&event.type==='change'){
        const file=input.files?.[0];input.value='';if(file)upload(e,file);
      }else if(e.assets&&Object.hasOwn(assetTypes,input.dataset.neckAdminAsset)&&event.type==='change'){
        const file=input.files?.[0];input.value='';if(file)uploadAsset(e,input.dataset.neckAdminAsset,file);
      }else if(e.assets&&input.hasAttribute('data-neck-admin-photo-name')){
        e.photoName=input.value;drawReference(e);
      }else if(e.assets&&Object.hasOwn(photoControls,input.dataset.neckAdminPhotoFit)){
        const key=input.dataset.neckAdminPhotoFit,def=photoControls[key],value=input.valueAsNumber;
        if(Number.isInteger(value)&&value>=def.min&&value<=def.max){
          e.fit[key]=value;const text=number.format(value)+t('%','٪');
          find('[data-neck-admin-fit-value="'+key+'"]').textContent=text;input.setAttribute('aria-valuetext',text);drawReference(e);syncApply();
        }
      }else if(e.assets&&input.hasAttribute('data-neck-admin-model-mode')&&Object.hasOwn(modelModes,input.value)){
        e.mode=input.value;drawModel(e);syncApply();
      }else if(e.assets&&input.hasAttribute('data-neck-admin-model-turn')&&['0','90','180','270'].includes(input.value)){
        e.turn=Number(input.value);drawModel(e);syncApply();
      }else if(input.hasAttribute('data-neck-admin-pattern')&&Object.hasOwn(patterns,input.value)){
        e.profile.pattern=input.value;drawChain();drawModel(e);
      }else if(input.hasAttribute('data-neck-admin-metal')&&Object.hasOwn(metals,input.value)){
        e.metal=input.value;drawChain();drawReference(e);drawModel(e);
      }else if(Object.hasOwn(dimensions,input.dataset.neckAdminDimension)){
        const key=input.dataset.neckAdminDimension,def=dimensions[key],value=input.valueAsNumber;
        if(Number.isInteger(value)&&value>=def.min&&value<=def.max){
          e.profile[key]=value;const text=number.format(value)+t('%','٪');
          find('[data-neck-admin-value="'+key+'"]').textContent=text;input.setAttribute('aria-valuetext',text);drawChain();drawModel(e);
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
        const code=button.dataset.neckAdminEdit;if(idPattern.test(code)||builtIn(s.group,code))newEdit(code);
      }else if(button.hasAttribute('data-neck-admin-apply'))apply();
      else if(button.hasAttribute('data-neck-admin-cancel'))cancel();
      else if(button.hasAttribute('data-neck-admin-remove'))remove();
      else if(button.hasAttribute('data-neck-admin-upload-retry')&&s.edit?.file)upload(s.edit,s.edit.file);
      else if(button.hasAttribute('data-neck-admin-reset-file')&&s.edit)resetFile(s.edit);
      else if(button.hasAttribute('data-neck-admin-preview-retry')){clearFont();updateFont();}
      else if(button.hasAttribute('data-neck-admin-chain-retry'))drawChain();
      else if(s.edit?.group==='chainStyle'&&button.closest('[data-neck-admin-stock]'))stockClick(s.edit,button);
      else if(s.edit?.assets){
        const e=s.edit;
        if(button.hasAttribute('data-neck-admin-chain-default'))resetDesign(e);
        else if(button.hasAttribute('data-neck-admin-render-retry')){
          if(button.dataset.neckAdminRenderRetry==='photo')drawReference(e,true);
          else if(button.dataset.neckAdminRenderRetry==='model')drawModel(e,true);
        }else if(Object.hasOwn(assetTypes,button.dataset.neckAdminAssetRetry)){
          const kind=button.dataset.neckAdminAssetRetry;if(e.assets[kind].file)uploadAsset(e,kind,e.assets[kind].file);
        }else {
          const action=['remove','restore','discard'].find(a=>button.hasAttribute('data-neck-admin-asset-'+a));
          const kind=action&&button.getAttribute('data-neck-admin-asset-'+action);
          if(Object.hasOwn(assetTypes,kind)){alterAsset(e,kind,action);updateAssets();find('[data-neck-admin-asset="'+kind+'"]').focus();}
        }
      }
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
    s.update=()=>{if(s.edit?.group==='chainStyle')updateAssets();else updateFont();};s.detach=cleanup;
    el.addEventListener('input',fields);el.addEventListener('change',fields);el.addEventListener('click',click);el.addEventListener('keydown',keydown);
    render();return cleanup;
  }
  window.necklaceAdminMarkup=necklaceAdminMarkup;
  window.mountNecklaceAdmin=mountNecklaceAdmin;
})();
