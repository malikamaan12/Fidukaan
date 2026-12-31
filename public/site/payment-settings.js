const PaymentSettings=(()=>{
  const t=(en,ar)=>studioText(en,ar);
  const endpoint='/api/admin/payment-settings';
  const title=()=>t('Payment settings','إعدادات الدفع');
  const icons={
    tap:'M3 5h18v14H3z M3 10h18 M7 15h4',
    fawran:'M14 2L4 14h7l-1 8 10-13h-7z',
    iban:'M2 8l10-5 10 5v1H2z M5 12v6m5-6v6m4-6v6m5-6v6M2 21h20',
    qr:'M3 3h6v6H3z M15 3h6v6h-6z M3 15h6v6H3z M14 14h3v3h4m0-3v-1m-7 5v3m5 0h2'
  };
  const keys=Object.keys(icons);
  const names=()=>({tap:t('Tap Payments','الدفع عبر Tap'),fawran:t('Fawran','فوراً'),iban:t('IBAN transfer','تحويل عبر الآيبان'),qr:t('QR payment','الدفع برمز QR')});
  function page(){
    return `<main class="team-page vs-page">${studioNavigation('#/admin',t('Team workspace','مساحة الفريق'))}
      <section class="vs pay-settings" data-pay-settings>${teamNavigation('market')}
      <header><h1>${title()}</h1><a href="#/admin/market">${t('Marketplace','سوق البائعين')}</a></header>
      <p>${t('Choose how customers pay DUKAAN on approved orders and accepted quotes.','اختر طرق الدفع لدكان للطلبات المعتمدة وعروض الأسعار المقبولة.')}</p>
      <div data-settings-content aria-busy="true"><p role="status">${t('Loading payment settings…','جارٍ تحميل إعدادات الدفع…')}</p></div>
      </section>${footer()}</main>`;
  }
  function errorText(code){
    const errors={
      missing_beneficiary:['Enter the beneficiary name before enabling bank or QR payments.','أدخل اسم المستفيد قبل تفعيل التحويلات أو الدفع بالرمز.'],
      invalid_fawran:['Enter an 8-digit Qatar mobile number or registered Fawran alias.','أدخل رقم هاتف قطريًا من ٨ أرقام أو الاسم المستعار المسجل في فوراً.'],
      invalid_iban:['Check the Qatar IBAN. It must start with QA and contain 29 characters.','تحقق من الآيبان القطري. يجب أن يبدأ بـ QA ويتكون من ٢٩ حرفًا ورقمًا.'],
      tap_unavailable:['Tap needs merchant credentials on the server.','يتطلب Tap بيانات حساب التاجر على الخادم.'],
      missing_qr:['Upload a payment code before enabling QR payments.','ارفع رمز الدفع قبل تفعيل الدفع برمز QR.'],
      invalid_photo:['Choose a valid PNG, JPEG or WebP image.','اختر صورة صالحة بصيغة PNG أو JPEG أو WebP.'],
      photo_limit:['Choose an image no larger than 1 MB.','اختر صورة لا يتجاوز حجمها ١ ميغابايت.'],
      revision_conflict:['Another admin saved changes. Reload settings before editing again.','حفظ مسؤول آخر تغييرات. أعد تحميل الإعدادات قبل تعديلها.'],
      not_authorized:['Sign in as an administrator to manage payment settings.','سجّل الدخول كمسؤول لإدارة إعدادات الدفع.'],
      invalid_field:['Check your entries and try again.','راجع البيانات وحاول مرة أخرى.']
    };
    return errors[code]?t(...errors[code]):t('Payment settings are unavailable. Please try again.','إعدادات الدفع غير متاحة. حاول مرة أخرى.');
  }
  function layout(s){
    const hint={
      tap:s.tapReady?t('Hosted online checkout','دفع إلكتروني عبر Tap'):errorText('tap_unavailable'),
      fawran:t('Mobile number or alias','رقم الهاتف أو الاسم المستعار'),
      iban:t('Bank transfer','تحويل بنكي'),
      qr:t('Scan a payment code','مسح رمز الدفع')
    };
    const entry=(key,label,max,dir='ltr')=>`<label>${label}<input dir="${dir}" name="${key}" value="${esc(s[key])}" maxlength="${max}" spellcheck="false"></label>`;
    return `<form data-payment-form autocomplete="off">
      <div class="ps-grid">
        <article>
          <div class="ps-heading"><h2>${t('Payment methods','طرق الدفع')}</h2><span data-enabled-count></span></div>
          ${keys.map(k=>`<label class="ps-option">
            <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${icons[k]}"/></svg>
            <span>${names()[k]}<small>${hint[k]}</small></span>
            <input type="checkbox" role="switch" aria-label="${names()[k]}" name="enable_${k}" ${s.enabled[k]?'checked':''} ${k==='tap'&&!s.tapReady?'disabled':''}>
          </label>`).join('')}
          <p>${t('Turning a method off stops new payments. You can still review submitted references.','إيقاف الطريقة يمنع الدفعات الجديدة. يمكنك مراجعة المراجع المرسلة سابقاً.')}</p>
        </article>
        <article class="ps-details">
          <h2>${t('Receiving account','حساب الاستلام')}</h2>
          ${entry('beneficiary',t('Beneficiary name','اسم المستفيد'),140,'auto')}
          ${entry('fawran',t('Fawran number or alias','رقم فوراً أو الاسم المستعار'),40)}
          ${entry('iban',t('Qatar IBAN','الآيبان القطري'),48)}
          <p>${t('Use DUKAAN’s registered details. Customers see only the details for enabled methods.','استخدم بيانات دكان المسجلة. تظهر للعملاء بيانات طرق الدفع المفعّلة فقط.')}</p>
        </article>
        <article class="ps-code">
          <div>
            <h2>${t('Payment QR code','رمز QR للدفع')}</h2>
            <p id="ps-qr-hint">${t('Use the code issued by your bank. Scan the preview to verify the recipient before saving. PNG, JPEG or WebP up to 1 MB.','استخدم الرمز الصادر عن البنك. امسح المعاينة للتحقق من المستفيد قبل الحفظ. PNG أو JPEG أو WebP حتى ١ ميغابايت.')}</p>
            <label>${t('Upload or replace image','رفع الصورة أو استبدالها')}<input name="qr" type="file" accept="image/png,image/jpeg,image/webp" aria-describedby="ps-qr-hint"></label>
            <input type="hidden" name="removeQr" value="0">
            <button type="button" data-clear-qr>${t('Remove image','إزالة الصورة')}</button>
          </div>
          <div class="ps-preview" data-preview></div>
        </article>
      </div>
      <div class="ps-actions">
        <div><span data-last-save></span><p tabindex="-1" role="status" data-feedback></p></div>
        <button type="button" data-discard>${t('Discard changes','تجاهل التغييرات')}</button>
        <button type="submit" class="vs-primary">${t('Save settings','حفظ الإعدادات')}</button>
      </div></form>`;
  }
  function mount(){
    const content=document.querySelector('[data-settings-content]');
    const controller=new AbortController();
    let current,previewUrl,busy=false;
    const clearUrl=()=>{if(previewUrl)URL.revokeObjectURL(previewUrl);previewUrl=null;};
    async function request(body){
      const response=await fetch(endpoint,{cache:'no-store',signal:controller.signal,...(body?{method:'POST',body}:{})});
      const data=await response.json();
      if(!response.ok)throw data;
      return data;
    }
    async function load(){
      content.setAttribute('aria-busy','true');
      try{render(await request());}
      catch(e){
        if(controller.signal.aborted)return;
        content.innerHTML=`<p role="alert">${errorText(e.error)}</p>${e.error==='not_authorized'?'':`<button type="button">${t('Try again','حاول مرة أخرى')}</button>`}`;
        if(e.error==='not_authorized')content.append(adminSignIn('#/admin/market/settings'));
        const retry=content.querySelector('button');if(retry)retry.onclick=load;
      }finally{content.setAttribute('aria-busy','false');}
    }
    function render(s,notice=''){
      current=s;clearUrl();
      content.innerHTML=layout(s);
      const form=content.querySelector('form'),fields=form.elements;
      const feedback=form.querySelector('[data-feedback]'),last=form.querySelector('[data-last-save]');
      const remove=form.querySelector('[data-clear-qr]'),preview=form.querySelector('[data-preview]');
      const submit=form.querySelector('[type=submit]'),discard=form.querySelector('[data-discard]');
      const enabled=()=>Object.fromEntries(keys.map(k=>[k,fields['enable_'+k].checked]));
      function update(){
        const count=Object.values(enabled()).filter(Boolean).length;
        form.querySelector('[data-enabled-count]').textContent=count?
          t(count+' of 4 on',count.toLocaleString('ar-QA-u-nu-arab')+' من ٤ مفعّلة'):t('All off','جميعها متوقفة');
        const dirty=enquiryDrafts.changed(form);
        last.textContent=dirty?t('Unsaved changes','تغييرات غير محفوظة'):s.updatedAt?
          t('Last saved ','آخر حفظ ')+new Intl.DateTimeFormat(lang==='ar'?'ar-QA':'en-GB',{dateStyle:'medium',timeStyle:'short',timeZone:'Asia/Qatar'}).format(s.updatedAt):'';
        submit.disabled=busy||!dirty;
        discard.disabled=busy||!dirty;
      }
      function message(text,error=false){
        feedback.textContent=text;
        feedback.classList.toggle('ps-error',error);
      }
      function image(src){
        preview.replaceChildren();
        remove.hidden=!src;
        if(!src){preview.textContent=t('No image','لا توجد صورة');return;}
        const img=document.createElement('img');
        img.alt=t('DUKAAN payment QR preview','معاينة رمز دفع دكان');
        img.onerror=()=>{if(img.isConnected)message(errorText('invalid_photo'),true);};
        img.src=src;preview.append(img);
      }
      function fail(code,field){
        const text=errorText(code);
        message(text,true);
        const target=fields.namedItem(field);
        if(target){
          const note=document.createElement('span');
          note.id='ps-inline-error';note.className='ps-error';note.textContent=text;
          form.querySelector('#ps-inline-error')?.remove();
          target.closest('label').after(note);
          target.setAttribute('aria-invalid','true');
          target.setAttribute('aria-describedby',field==='qr'?'ps-qr-hint ps-inline-error':'ps-inline-error');
          target.focus();
        }else feedback.focus();
      }
      feedback.id='ps-feedback';
      form.oninput=()=>{
        form.querySelector('#ps-inline-error')?.remove();
        for(const el of form.querySelectorAll('[aria-invalid]')){
          el.removeAttribute('aria-invalid');el.removeAttribute('aria-describedby');
          if(el===fields.qr)el.setAttribute('aria-describedby','ps-qr-hint');
        }
        message('');update();
      };
      fields.qr.onchange=()=>{
        clearUrl();
        const file=fields.qr.files[0];
        if(!file){image(fields.removeQr.value==='1'?'':s.qr);update();return;}
        if(file.size>1048576||!['image/png','image/jpeg','image/webp'].includes(file.type)){
          fields.qr.value='';image(fields.removeQr.value==='1'?'':s.qr);update();
          return fail(file.size>1048576?'photo_limit':'invalid_photo','qr');
        }
        fields.removeQr.value='0';
        previewUrl=URL.createObjectURL(file);image(previewUrl);update();
      };
      remove.onclick=()=>{
        clearUrl();fields.qr.value='';fields.removeQr.value=s.qr?'1':'0';fields.enable_qr.checked=false;
        image('');update();message(t('QR payment switched off. Save to apply.','تم إيقاف الدفع بالرمز. احفظ لتطبيق التغيير.'));fields.qr.focus();
      };
      discard.onclick=()=>{if(!busy)render(current,t('Changes discarded.','تم تجاهل التغييرات.'));};
      form.onsubmit=async event=>{
        event.preventDefault();
        if(busy)return;
        const changes={revision:s.revision,beneficiary:fields.beneficiary.value,fawran:fields.fawran.value,
          iban:fields.iban.value,enabled:enabled(),removeQr:fields.removeQr.value==='1'};
        if(!Object.values(changes.enabled).some(Boolean)&&Object.values(s.enabled).some(Boolean)&&
          !confirm(t('Turn off every payment method? Customers won’t be able to start a payment.','إيقاف جميع طرق الدفع؟ لن يتمكن العملاء من بدء دفعة.')))return;
        const body=new FormData();body.set('settings',JSON.stringify(changes));
        const file=fields.qr.files[0];
        if(file){
          try{await preview.querySelector('img').decode();}catch{return fail('invalid_photo','qr');}
          body.set('qr',file);
        }
        busy=true;form.inert=true;update();message(t('Saving…','جارٍ الحفظ…'));
        try{
          const saved=await request(body);
          busy=false;
          render(saved,t('Payment settings saved.','تم حفظ إعدادات الدفع.'));
        }catch(e){
          busy=false;form.inert=false;update();
          if(controller.signal.aborted)return;
          if(e.error==='revision_conflict'){
            discard.textContent=t('Reload settings','إعادة تحميل الإعدادات');discard.onclick=load;
          }
          fail(e.error,e.field);
        }
      };
      image(s.qr);enquiryDrafts.remember(form);update();
      if(notice){message(notice);feedback.focus();}
    }
    load();
    return ()=>{controller.abort();clearUrl();};
  }
  return {page,mount};
})();
