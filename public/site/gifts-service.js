/* The gift collection and both studios share their product and metal options. */
const atelierGifts = {
  'gift-box': {
    description:['Personalise the lid for a welcome gift or a celebration.','أضف لمستك إلى الغطاء لهدية ترحيب أو مناسبة خاصة.'],
    lettering:['For you','لك']
  },
  keychain: {
    description:['Fit initials, a short name or a logo onto the round face.','زيّن الوجه الدائري بحرف أو اسم قصير أو شعار.'],
    lettering:['N','ن']
  },
  acrylic: {
    description:['Add a dedication to a piece for a desk or an award presentation.','أضف إهداءً إلى لوحة تُعرض على المكتب أو تُقدّم للتكريم.'],
    lettering:['Thank you','شكراً']
  }
};

const atelierQuestions = [
  ['Which files can I use for a gift logo?','Choose a PNG, JPG or WebP up to 10 MB in the gift designer. A PNG with a transparent background lets the product colour show around your logo.',
    'ما الملفات التي يمكنني استخدامها لشعار الهدية؟','اختر ملف PNG أو JPG أو WebP بحجم يصل إلى ١٠ ميغابايت في مصمّم الهدايا. تُظهر خلفية PNG الشفافة لون القطعة حول شعارك.'],
  ['How do I check the fit of a name necklace?','Enter your neck circumference in the designer, then compare chain lengths and pendant sizes. You can rotate the 3D model, use a photo or try it on with your front camera. The fit is an estimate.',
    'كيف أتحقق من مقاس قلادة الاسم؟','أدخل محيط رقبتك في المصمّم ثم قارن أطوال القلادة ومقاسات التعليقة. يمكنك تدوير النموذج ثلاثي الأبعاد أو استخدام صورة أو تجربة الكاميرا الأمامية. المقاس في المعاينة تقريبي.'],
  ['Is my camera footage saved with the quote?','Camera images and try-on photos stay on your device. Your necklace enquiry includes your name, lettering, chain style, metal colour, finish, selected sizes and any neck measurement you enter.',
    'هل تُحفظ صور الكاميرا مع طلب عرض السعر؟','تبقى صور الكاميرا وصور التجربة على جهازك. يتضمن طلب القلادة الاسم والخط ونوع السلسلة ولون المعدن والتشطيب والمقاسات المختارة ومحيط الرقبة إذا أدخلته.'],
  ['Can I request a group order or a different item?','Yes. Use the project brief for team gifts, event quantities or a piece outside the sample collection. Include the approximate quantity, occasion and any target date. We’ll confirm availability and timing with your quote.',
    'هل يمكنني طلب كمية لمجموعة أو قطعة مختلفة؟','نعم. استخدم نموذج تفاصيل الطلب لهدايا الفريق أو المناسبات أو لقطعة من خارج المجموعة التوضيحية. اذكر الكمية التقريبية والمناسبة وأي تاريخ مستهدف، وسنؤكد التوفر والموعد مع عرض السعر.']
];

function giftsServicePage() {
  const tr=studioText, ar=lang==='ar', state=serviceBriefState.gifts||{choices:[],notes:'',timeline:'exploring'};
  const card=(code,product)=>`<a class="atelier-product" href="#/builder/${code}">
    <div class="atelier-product-image"><img src="products/catalogue-${code}.webp" width="600" height="600" loading="lazy" alt="">
      <span aria-hidden="true" class="atelier-print atelier-print-${code}">${tr(...product.lettering)}</span></div>
    <h3>${giftLabel('product',code)}</h3><p>${tr(...product.description)}</p>
    <span class="atelier-link">${tr('Customise this gift','خصّص هذه الهدية')}</span></a>`;
  const sample=tr('Noor','نور'), name=jewelleryState.name;
  return `<main class="atelier" data-gifts-service data-edition="gifts">
    <header class="atelier-hero" data-service-stage>
      ${studioNavigation('#/service/gifts/brief',tr('Enquire','استفسر'),true)}
      <div class="atelier-shell atelier-hero-grid">
        <div class="atelier-hero-copy">
          <a class="atelier-back specimen-back" href="#/services">${t().back}</a>
          <h1>${tr('Custom gifts','هدايا مخصّصة')} <em>${tr('& jewellery','ومجوهرات')}</em></h1>
          <p>${tr('Personalise a gift with your artwork, turn an English or Arabic name into a necklace, or put together an order for your team in Qatar.','زيّن هدية بتصميمك، أو حوّل اسماً عربياً أو إنجليزياً إلى قلادة، أو جهّز مجموعة هدايا لفريقك في قطر.')}</p>
          <div class="atelier-hero-actions">
            <a class="atelier-button atelier-primary" href="#/shop/build-a-box">${tr('Build a gift box','كوّن صندوق هدايا')}</a>
            <a class="atelier-button atelier-quiet" href="#/service/gifts/collection">${tr('Explore the gifts','استكشف الهدايا')}</a>
            <a class="atelier-button atelier-quiet" href="#/service/gifts/necklace">${tr('Design a necklace','صمّم قلادة')}</a>
          </div>
          <a class="atelier-brief-link" href="#/service/gifts/brief">${tr('Corporate and bespoke enquiries','طلبات الشركات والقطع الخاصة')}</a>
        </div>
        <div class="atelier-art" data-atelier-art data-mode="photo" style="${studioBackdrop('gifts')}">
          <div class="atelier-still"><img class="atelier-hero-photo" src="products/gift-atelier.webp" width="1200" height="960" fetchpriority="high" alt="${tr('A gold-tone Noor name necklace in a rose gift box beside a personalised keyring.','قلادة باسم نور بلون ذهبي في صندوق وردي وبجانبها ميدالية مفاتيح مخصّصة.')}"></div>
          <div class="atelier-object" id="atelier-object" hidden>
            ${studioScene('gifts','objects/gifts.webp')}
            <div class="layer-console" data-layer-console>
              <div class="layer-heading"><label for="specimen-layers">${tr('Layer separation','تباعد الطبقات')}</label>
                <button type="button" class="layer-sync" data-layer-sync hidden>${tr('Follow scroll','مزامنة مع التمرير')}</button><output for="specimen-layers" data-layer-value>${tr('Assembled','مُجمَّع')}</output></div>
              <input type="range" id="specimen-layers" data-model-layers min="0" max="100" value="0" step="1" disabled>
            </div>
          </div>
          <button type="button" class="atelier-art-toggle" data-atelier-toggle aria-expanded="false" aria-controls="atelier-object">${tr('View 3D gift sample','استكشف نموذج هدية ثلاثي الأبعاد')}</button>
        </div>
      </div>
    </header>
    <div class="atelier-shell atelier-contents">${workspaceNavigation([['gifts-collection','Gift collection','مجموعة الهدايا'],['gifts-necklace','Name necklace','قلادة باسمك'],['gifts-brief','Bespoke enquiry','طلب خاص'],['gifts-faq','FAQ','الأسئلة الشائعة']])}</div>
    <section class="atelier-collection" id="gifts-collection" tabindex="-1" aria-labelledby="gifts-collection-title">
      <div class="atelier-shell">
        <div class="atelier-section-head"><h2 id="gifts-collection-title" data-rise>${tr('Gift collection','مجموعة الهدايا')}</h2>
          <p>${tr('Open a sample in 3D and add your message or logo. Rotate it to compare matte or gloss UV printing, gold foil and engraving.','افتح قطعة توضيحية بالأبعاد الثلاثة وأضف رسالتك أو شعارك. أدرها وقارن بين طباعة UV المطفأة واللامعة والرقائق الذهبية والحفر.')}</p></div>
        <div class="atelier-catalogue">${Object.entries(atelierGifts).map(([k,v])=>card(k,v)).join('')}</div>
      </div>
    </section>
    <section class="atelier-neck" id="gifts-necklace" tabindex="-1" aria-labelledby="gifts-neck-title">
      <div class="atelier-shell atelier-neck-grid">
        <div class="atelier-neck-stage" data-atelier-neck-stage data-metal="${jewelleryState.metal}">
          <div class="gift-surface" tabindex="0" role="group" aria-label="${tr('Rotate the pendant using the arrow keys or by dragging','اسحب التعليقة أو استخدم مفاتيح الأسهم لتدويرها')}">
            <span class="atelier-lettering" data-atelier-lettering dir="auto">${esc(name.trim()||sample)}</span>
          </div>
          <div class="atelier-neck-tools" data-view-controls hidden><button type="button" data-turn="left">${tr('Rotate left','تدوير لليسار')}</button><button type="button" data-turn="front">${tr('Front view','الواجهة الأمامية')}</button><button type="button" data-turn="right">${tr('Rotate right','تدوير لليمين')}</button></div>
        </div>
        <div class="atelier-neck-editor"><h2 id="gifts-neck-title" data-rise>${tr('Name necklaces','قلائد الأسماء')}</h2>
          <p>${tr('See your name take shape in metal. Choose your lettering and chain style in the necklace designer.','شاهد حروف اسمك تتشكّل بالمعدن. اختر الخطّ ونوع السلسلة في مصمّم القلادة.')}</p>
          <label class="atelier-field" for="atelier-name">${tr('Name on the pendant','الاسم على التعليقة')}
            <input id="atelier-name" data-atelier-name dir="auto" type="text" maxlength="60" autocomplete="off" spellcheck="false" placeholder="${sample}" value="${esc(name)}"></label>
          <fieldset class="atelier-metals"><legend>${tr('Metal colour','لون المعدن')}</legend>
            <div>${Object.entries(jewelleryOptions.metal).map(([code,labels])=>`<label><input type="radio" name="atelier-metal" value="${code}" ${code===jewelleryState.metal?'checked':''}><span><i data-tone="${code}" aria-hidden="true"></i>${tr(...labels)}</span></label>`).join('')}</div>
          </fieldset>
          <a class="atelier-button atelier-dark" href="#/jewellery" data-atelier-design>${tr('Open necklace designer','افتح مصمّم القلادة')}</a>
          <div class="atelier-try-links"><a class="atelier-link" href="#/jewellery/camera">${tr('Try on with camera','جرّبها بالكاميرا')}</a><a class="atelier-link" href="#/jewellery/photo">${tr('Try on a photo','جرّبها على صورة')}</a></div>
        </div>
      </div>
    </section>
    <section class="atelier-brief" id="gifts-brief" tabindex="-1" aria-labelledby="gifts-brief-title">
      <div class="atelier-shell atelier-brief-grid">
        <div class="atelier-pricing"><h2 id="gifts-brief-title" data-rise>${tr('Pricing & group orders','الأسعار وطلبات المجموعات')}</h2>
          <p>${tr('We quote each project in Qatari riyals. For an event, a team or a bespoke piece, tell us what you have in mind.','نُعدّ عرضاً لكل طلب بالريال القطري. أخبرنا بما تحتاجه لمناسبة أو لفريق أو لقطعة تُصنع خصيصاً لك.')}</p>
          <dl><div><dt>${tr('Printed gifts','الهدايا المطبوعة')}</dt><dd>${tr('Product, artwork, print finish and packaging.','القطعة والتصميم وتشطيب الطباعة والتغليف.')}</dd></div>
          <div><dt>${tr('Name necklaces','قلائد الأسماء')}</dt><dd>${tr('Material, finish, chain length and pendant size.','الخامة والتشطيب وطول السلسلة ومقاس التعليقة.')}</dd></div>
          <div><dt>${tr('Group orders','طلبات المجموعات')}</dt><dd>${tr('Quantity, individual names and the date you need them.','الكمية والأسماء المختلفة والتاريخ المطلوب.')}</dd></div></dl>
        </div>
        <form id="detail-form" class="atelier-brief-form">
          <h3>${tr('Your project brief','تفاصيل طلبك')}</h3>
          <fieldset class="atelier-interest"><legend>${tr('What is the project for?','ما نوع الطلب؟')}</legend><div>
            ${worlds.gifts[ar?9:8].map((label,i)=>`<button type="button" data-choice="${i}" aria-pressed="${state.choices.includes(i)}">${label}</button>`).join('')}
          </div></fieldset>
          <label class="atelier-field" for="detail-notes">${tr('What would you like to make?','ماذا تودّ أن نصنع؟')}
            <textarea id="detail-notes" rows="3" maxlength="1200" placeholder="${tr('Occasion, artwork, packaging or a custom idea','المناسبة أو التصميم أو التغليف أو فكرة خاصة')}">${esc(state.notes)}</textarea></label>
          <div class="atelier-brief-pair">
            <label class="atelier-field" for="detail-quantity">${tr('Estimated quantity','الكمية التقريبية')}<input type="text" id="detail-quantity" inputmode="numeric" maxlength="16" placeholder="${tr('Optional','اختياري')}" value="${esc(state.quantity||'')}"></label>
            <label class="atelier-field" for="detail-timeline">${tr('Timeline','الإطار الزمني')}<select id="detail-timeline">${Object.entries(detailTimeline[lang]).map(([v,l])=>`<option value="${v}" ${v===state.timeline?'selected':''}>${l}</option>`).join('')}</select></label>
          </div>
          <label class="atelier-field" for="detail-date" data-atelier-date ${state.timeline==='scheduled'?'':'hidden'}>${tr('Target date (optional)','التاريخ المستهدف (اختياري)')}<input id="detail-date" type="date" value="${esc(state.targetDate||'')}"></label>
          <button class="atelier-button atelier-dark" type="submit">${tr('Review enquiry','راجع الاستفسار')}</button>
          <p class="atelier-form-hint">${tr('Add your contact details and any artwork on the next step.','أضف بيانات التواصل وأي ملف تصميم في الخطوة التالية.')}</p>
        </form>
      </div>
    </section>
    <section class="atelier-faq" id="gifts-faq" tabindex="-1" aria-labelledby="gifts-faq-title"><div class="atelier-shell atelier-faq-grid">
      <h2 id="gifts-faq-title" data-rise>${tr('Frequently asked questions','الأسئلة الشائعة')}</h2>
      <div>${atelierQuestions.map(q=>`<details><summary>${q[ar?2:0]}<span aria-hidden="true"></span></summary><p>${q[ar?3:1]}</p></details>`).join('')}</div>
    </div></section>
    ${footer()}
  </main>`;
}

function bindGiftsService(root) {
  const originalTitle=document.title, description=document.querySelector('meta[name="description"]'), originalDescription=description.content;
  document.title=studioText('Custom gifts & jewellery in Qatar | Dukaan','هدايا مخصّصة ومجوهرات في قطر | دكان');
  description.content=root.querySelector('.atelier-hero-copy>p').textContent;
  const art=root.querySelector('[data-atelier-art]'), toggle=art.querySelector('[data-atelier-toggle]'), object=art.querySelector('#atelier-object');
  const still=art.querySelector('.atelier-still');
  toggle.onclick=()=>{
    const open=object.hidden;
    object.hidden=!open; still.hidden=open; art.dataset.mode=open?'model':'photo';
    toggle.setAttribute('aria-expanded',String(open));
    toggle.textContent=open?studioText('Show photograph','عرض الصورة'):studioText('View 3D gift sample','استكشف نموذج هدية ثلاثي الأبعاد');
  };

  const stage=root.querySelector('[data-atelier-neck-stage]'), field=root.querySelector('[data-atelier-name]'), controls=stage.querySelector('[data-view-controls]');
  const sample=studioText('Noor','نور'), proof={...jewelleryState,necklaceOptions:shopListing('name-necklace')?.necklaceOptions,view:'pendant',pose:null};
  ServiceQuotes.registerNecklaceFonts(proof.necklaceOptions);
  let viewer,disposed=false;
  const anchor=document.getElementById('gifts-'+location.hash.split('/')[3]);
  if (anchor && root.contains(anchor)) requestAnimationFrame(()=>{if (!disposed) anchor.scrollIntoView({behavior:'instant'});});
  function update() {
    stage.dataset.metal=proof.metal;
    const lettering=stage.querySelector('[data-atelier-lettering]');
    lettering.style.fontFamily=ServiceQuotes.necklaceFontFamily(proof.latinFont,proof.arabicFont,proof.necklaceOptions);
    lettering.textContent=/\p{Letter}/u.test(proof.name)?proof.name.trim():sample;
    viewer?.update();
  }
  field.oninput=()=>{jewelleryState.name=proof.name=field.value;update();};
  root.querySelector('.atelier-metals').onchange=e=>{
    if (e.target.checked) {jewelleryState.metal=proof.metal=e.target.value;update();}
  };
  root.querySelector('[data-atelier-design]').onclick=()=>{jewelleryState.view='pendant';};
  const observer=new IntersectionObserver(async entries=>{
    if (!entries.some(e=>e.isIntersecting)) return;
    observer.disconnect();
    try {
      const studio=await import('./interactive/jewellery.js');
      if (disposed) return;
      viewer=studio.mountJewelleryStudio(stage,proof,sample);
      controls.hidden=false;update();
    } catch {
      if (disposed) return;
      stage.dataset.renderer='lettering';
      const surface=stage.querySelector('.gift-surface');surface.removeAttribute('tabindex');surface.setAttribute('aria-label',studioText('Pendant lettering','كتابة التعليقة'));
    }
  },{rootMargin:'220px'});
  observer.observe(stage);
  return ()=>{
    disposed=true;observer.disconnect();viewer?.dispose();
    document.title=originalTitle;description.content=originalDescription;
  };
}
