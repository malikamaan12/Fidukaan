const studioAccess=(()=>{
  const loaded=new Set();
  window.dukaanShopEvent=metric=>{
    if(navigator.globalPrivacyControl||navigator.doNotTrack==='1')return;
    if(metric==='design'||metric==='bag')window.dukaanJourney?.(metric);
    fetch('/api/shop-activity',{method:'POST',headers:{'Content-Type':'application/json'},keepalive:true,
      body:JSON.stringify({language:lang,metric})}).catch(()=>{});
  };
  let designRoute='';
  function designStart(){
    const route=location.hash;
    if(designRoute===route)return;
    designRoute=route;
    if(/^#\/(builder|jewellery)$|^#\/service\/(3d-printing\/model|uv-printing\/studio)(?:\/|$)|^#\/shop\/(?:build-a-box(?:\/design\/[^/]+)?|[^/]+\/(?:customise|studio))(?:\/|$)/.test(route))window.dukaanShopEvent('design');
  }
  window.addEventListener('load',designStart,{once:true});
  window.addEventListener('hashchange',designStart);
  if(typeof PerformanceObserver==='function'&&PerformanceObserver.supportedEntryTypes?.includes('largest-contentful-paint')&&!/^#\/(admin|partners)/.test(location.hash)){
    let last=0;
    const observer=new PerformanceObserver(list=>{for(const e of list.getEntries())last=e.startTime;});
    observer.observe({type:'largest-contentful-paint',buffered:true});
    const report=()=>{
      if(!last)return;
      observer.disconnect();
      window.dukaanShopEvent(last<=2500?'lcp_under_2500':last<=4000?'lcp_2500_4000':'lcp_over_4000');last=0;
      document.removeEventListener('visibilitychange',visibility);window.removeEventListener('pagehide',report);
    };
    const visibility=()=>{if(document.hidden)report();};
    document.addEventListener('visibilitychange',visibility);window.addEventListener('pagehide',report);
  }
  let loading,ready=false,focusTarget='';
  const questions=new Map();
  function asset(node){
    const script=node.tagName==='SCRIPT',url=script?node.src:node.href;
    if(loaded.has(url))return Promise.resolve();
    return new Promise((resolve,reject)=>{
      const el=document.createElement(script?'script':'link');
      el.onload=()=>{loaded.add(url);resolve();};
      el.onerror=()=>{el.remove();reject(new Error('asset'));};
      if(script){el.async=false;el.src=url;}else{el.rel='stylesheet';el.href=url;}
      document.head.append(el);
    });
  }
  function loadWorkspace(){
    if(!loading)loading=(async()=>{
      const nodes=document.querySelector('#staff-assets').content;
      await Promise.all([...nodes.querySelectorAll('link')].map(asset));
      for(const script of nodes.querySelectorAll('script'))await asset(script);
      ready=true;
    })().catch(error=>{loading=null;throw error;});
    return loading;
  }
  const privacy=(t=studioText)=>'<a href="/site/?lang='+lang+'#/privacy" target="_blank" rel="noopener">'+t('How we use your details and artwork','كيف نستخدم بياناتك وملفات التصميم')+'</a>';
  function heading(){
    const route=location.hash;
    if(route==='#/services'||route==='#/approach')return document.querySelector(route==='#/services'?'#services h2':'#approach h2');
    return document.querySelector('#app .market-results-title[aria-level="1"]')||document.querySelector('#app h1:not([hidden])')||document.querySelector('#app main:not([role="status"])');
  }
  function focusOn(element,scroll=false){
    if(!element)return false;
    if(!element.matches('button,a,summary,input,select,textarea'))element.tabIndex=-1;
    element.focus({preventScroll:!scroll});return document.activeElement===element;
  }
  function updateFocus(){
    const skip=document.querySelector('.skip-main');
    skip.textContent=studioText('Skip to main content','انتقل إلى المحتوى الرئيسي');
    if(focusTarget==='language'&&focusOn(document.getElementById('language')))focusTarget='';
    if(focusTarget==='page'&&focusOn(heading()))focusTarget='';
  }
  window.addEventListener('hashchange',()=>{focusTarget='page';requestAnimationFrame(updateFocus);});
  document.addEventListener('click',e=>{
    if(e.target.closest('#language')){focusTarget='language';requestAnimationFrame(updateFocus);}
    if(e.target.closest('.skip-main')){e.preventDefault();focusOn(heading(),true);}
  },true);
  new MutationObserver(()=>{if(typeof studioText==='function')updateFocus();}).observe(document.getElementById('app'),{childList:true});
  function page(kind,product=null){
    const t=studioText,help=kind==='help';
    const title=product?esc(shopPair(product.name)):help?t('Ask the studio','اسأل الاستوديو'):t('Your details and artwork','بياناتك وملفات التصميم');
    const submitText=product?t('Request a quote','اطلب عرض سعر'):t('Send question','أرسل سؤالك');
    const heading='<a href="#/shop">'+t('Back to the shop','العودة إلى المتجر')+'</a><h1>'+title+'</h1>';
    const section=(heading,copy)=>'<section><h2>'+heading+'</h2><p>'+copy+'</p></section>';
    const contents=help?'<div>'+heading+'<p>'+(product?t('Tell us the quantity and any details you have in mind. We’ll email you a quote.','أخبرنا بالكمية وأي تفاصيل تهمّك وسنرسل إليك عرض سعر عبر البريد الإلكتروني.'):t('Ask about pickup, delivery, timing, a change to your order or a return. Include your reference if you have one. We reply to the email you enter.','اسأل عن الاستلام أو التوصيل أو المواعيد أو تعديل طلب أو إرجاعه. أضف رقمك المرجعي إن توفر. سنردّ على بريدك الإلكتروني.'))+'</p>'+
      '<p>'+t('Or email us at','أو راسلنا على')+' <a href="mailto:info@fidukaan.com" dir="ltr">info@fidukaan.com</a></p></div>'+
      '<form id="studio-question" class="form"><label>'+L().name+'<input name="name" maxlength="150" required autocomplete="name" dir="auto"></label>'+
      '<label>'+L().email+'<input name="email" type="email" required maxlength="254" autocomplete="email" dir="ltr"></label>'+
      '<label>'+(product?t('Quantity and details','الكمية والتفاصيل'):t('Your question','سؤالك'))+'<textarea name="details" required maxlength="'+(product?4750:5000)+'" dir="auto"></textarea></label><button class="shop-btn" type="submit">'+submitText+'</button><p role="status"></p></form>':
      section(t('When you design','أثناء التصميم'),t('Your browser keeps your bag and saved designs on this device. Clearing site data removes local copies. Camera try-on uses your camera on this device. The studio does not receive the camera feed.','يحفظ المتصفح سلّتك وتصاميمك المحفوظة على هذا الجهاز. يؤدي مسح بيانات الموقع إلى حذف النسخ المحلية. تستخدم تجربة القلادة الكاميرا على جهازك ولا يتلقى الاستوديو بث الكاميرا.'))+
      section(t('When you send an enquiry','عند إرسال استفسار'),t('Dukaan stores your name, email, order notes, selected options and any original files you submit. The studio uses these to review your artwork, prepare the quote and make approved items. Your quote may contain a private approval link. Share it only with the person who should decide.','يحفظ دكان اسمك وبريدك وملاحظات الطلب والخيارات التي اخترتها والملفات الأصلية التي ترسلها. يستخدم الاستوديو هذه البيانات لمراجعة التصميم وإعداد عرض السعر وتنفيذ القطع المعتمدة. قد يتضمن العرض رابطاً خاصاً للاعتماد. شاركه مع الشخص المخوّل باتخاذ القرار فقط.'))+
      section(t('Questions or removal requests','الاستفسارات وطلبات الحذف'),t('Use the studio form with your enquiry reference to ask for a copy, correction or removal of artwork. We verify the request and check whether a quote or production job still needs the files. The studio confirms availability, pickup or delivery and timing for each order.','استخدم نموذج الاستوديو وأضف مرجع استفسارك لطلب نسخة أو تصحيح بياناتك أو حذف ملف تصميم. نتحقق من الطلب ومن حاجة عرض السعر أو عملية الإنتاج إلى الملفات. يؤكد الاستوديو توافر القطع وطريقة الاستلام أو التوصيل وموعد كل طلب.'))+
      section(t('Shop activity','نشاط المتجر'),t('We count page views, design starts, bag additions and load times by language. With your permission we use random browser and session IDs to measure product interest, source, device class, return visits and quote requests for up to 90 days. We exclude form details and full URLs. Browser privacy signals turn these measurements off.','نحصي المشاهدات والتصاميم والإضافات وزمن التحميل حسب اللغة. بإذنك نستخدم معرّفات عشوائية للمتصفح والجلسة لقياس الاهتمام بالمنتجات ومصدر الزيارة وفئة الجهاز والعودة وطلبات السعر لمدة ٩٠ يوماً. نستبعد بيانات النماذج والروابط الكاملة. توقف إشارات الخصوصية القياس.'))+
      '<button class="shop-btn light" type="button" data-visit-reset>'+t('Change measurement preferences','تعديل تفضيلات القياس')+'</button>'+
      section(t('Social posts','منشورات التواصل الاجتماعي'),t('The contact pages load public posts directly from Facebook. If you select Instagram or TikTok, your browser connects to that service. The feeds do not receive your form entries or files.','تعرض صفحات التواصل المنشورات العامة مباشرةً من فيسبوك. عند اختيار إنستغرام أو تيك توك، يتصل متصفّحك بالمنصة المختارة. لا نرسل بيانات النموذج أو ملفاتك إلى هذه المنصات.'))+
      section(t('Optional rewards','المكافآت الاختيارية'),t('When you register we keep your verified email, invitation and reward history. A secure cookie keeps you signed in for 30 days. We count approved referrals without showing your identity to the person who invited you. Partner and invite codes are kept for this browser tab. Signing up does not subscribe you to marketing.','عند التسجيل نحتفظ ببريدك الموثّق والدعوة وسجل المكافآت. يحفظ ملف تعريف ارتباط آمن دخولك لمدة ٣٠ يومًا. نعدّ الإحالات المعتمدة دون كشف هويتك لمن دعاك. تُحفظ رموز الدعوة والشركاء في علامة التبويب الحالية. لن يصلك تسويق بمجرد التسجيل.'))+
      section(t('Email preferences','تفضيلات البريد'),t('We keep your name and email preference with your verified account. Select the optional newsletter to receive news and offers via Resend. Use My account & newsletters in the footer to change your choice, or unsubscribe in any marketing email. Contact info@fidukaan.com for access or removal.','نحتفظ باسمك وتفضيلات البريد مع حسابك الموثق. اشترك اختياريًا لتلقّي الأخبار والعروض عبر Resend. عدّل تفضيلاتك في حسابي والنشرات البريدية أسفل الصفحة أو ألغِ الاشتراك من أي رسالة تسويقية. تواصل مع info@fidukaan.com للوصول إلى بياناتك أو حذفها.'))+
      '<a class="shop-btn" href="#/help">'+t('Contact the studio','تواصل مع الاستوديو')+'</a>';
    if(help)return '<main class="storefront-pages studio-contact">'+studioNavigation()+'<div class="studio-help">'+contents+'</div>'+studioSocialSection()+'</main>'+makerFooter();
    return studioNavigation()+'<main class="studio-help">'+heading+contents+'</main>'+makerFooter();
  }
  function bindQuestion(product=null){
    const form=document.getElementById('studio-question');if(!form)return;
    const key=product?.sku||'';
    if(!questions.has(key))questions.set(key,{draft:{},status:null,sending:false});
    const question=questions.get(key);
    for(const k of ['name','email','details'])form.elements[k].value=question.draft[k]||'';
    const member=DukaanOffers.customer();
    if(member){form.elements.name.value||=member.name||'';form.elements.email.value||=member.email;}
    const lamp=lampRequest(product);
    if(lamp){
      const selected=document.createElement('strong');selected.className='lamp-request';selected.textContent=lamp;
      form.prepend(selected);
      form.elements.details.placeholder=studioText('Quantity, wall size and any details','الكمية ومقاس الحائط والتفاصيل');
    }
    const update=()=>{
      const current=document.getElementById('studio-question');if(!current||current.dataset.question!==key)return;
      current.querySelector('button').disabled=question.sending;
      current.querySelector('[role=status]').textContent=question.status?.id?L().sent+' '+question.status.id:question.status?.error?L().error:'';
    };
    form.dataset.question=key;
    update();
    form.oninput=()=>{question.draft=Object.fromEntries(new FormData(form));question.status=null;update();};
    form.onsubmit=async event=>{
      event.preventDefault();if(question.sending||!form.reportValidity())return;
      const data=new FormData(form);
      if(product)data.set('details',studioText('Quote request for ','طلب عرض سعر لمنتج ')+shopPair(product.name)+' ['+product.sku+']\n'+(lamp?lamp+'\n':'')+data.get('details'));
      data.set('service','studio-question');data.set('language',lang);question.sending=true;update();
      try{
        const received=await enquiryAttempt(data,null,null);
        const response=await fetch('/api/enquiries',{method:'POST',body:data}),result=await response.json();
        if(!response.ok||!result.id)throw new Error();
        received();window.dukaanJourney?.(product?'quote':'contact');question.status=result;question.draft={};const current=document.getElementById('studio-question');
        if(current?.dataset.question===key)current.reset();
      }catch{question.status={error:true};}finally{question.sending=false;update();}
    };
  }
  return {get ready(){return ready;},loadWorkspace,privacy,page,bindQuestion};
})();
