/* Each collection opens with its own material and a route into its designer. */
const collectionEditions = {
  awards: {
    image: 'shop-media/edition-14/award-crystal-diamond.webp',
    description: ['Celebrate achievement with a personal touch. Explore acrylic awards, crystal trophies, medals and presentation plaques. Add a recipient name, upload your company logo and choose the finish. Include the award title, event and date in your design notes; we confirm the artwork and presentation with your quote.', 'احتفِ بالإنجاز بلمسة شخصية. اكتشف دروع الأكريليك والجوائز الكريستالية والميداليات ولوحات التكريم. أضف اسم المكرَّم وارفع شعار شركتك واختر التشطيب. اكتب عنوان الجائزة والمناسبة والتاريخ في ملاحظات التصميم؛ نؤكّد التصميم والتغليف مع عرض السعر.'],
    alt: ['Illustrative faceted crystal recognition trophy with a black presentation base', 'تصوّر لجائزة تكريم كريستالية متعددة الأوجه على قاعدة سوداء'],
    studio: '#/shop/award-acrylic-arch/customise', link: ['Add a name and logo','أضف الاسم والشعار']
  },
  signage: {
    image: 'shop-media/edition-13/signage-acrylic-logo-sign.webp',
    description: ['Make your business easy to find. Explore acrylic logo signs, door nameplates, room signs, QR stands and desk displays. Add your company logo, choose the sign text and print position, or enter a destination link for a QR preview. We confirm the layout, dimensions and mounting details with your quote.', 'اجعل الوصول إلى شركتك سهلاً. اكتشف لافتات الأكريليك بالشعار ولوحات الأبواب والغرف وحوامل QR واللافتات المكتبية. أضف شعار الشركة واختر النص وموضع الطباعة، أو أدخل رابطاً مستهدفاً لمعاينة رمز QR. نؤكّد التصميم والأبعاد وتفاصيل التثبيت مع عرض السعر.'],
    alt: ['Illustrative clear acrylic company logo sign with four silver standoff mounts', 'تصوّر للافتة أكريليك شفافة بشعار شركة وأربع قواعد تثبيت فضية'],
    studio: '#/shop/signage-acrylic-qr-stand/customise', link: ['Customise a QR stand','خصّص حامل QR']
  },
  packaging: {
    image: 'shop-media/edition-12/packaging-rope-handle-bag.webp',
    description: ['Give every order your company signature. Explore gift boxes, paper bags, stickers, labels and thank-you cards, plus hang tags and printed tissue. Upload your logo, choose the print placement and order the quantity you need. We confirm materials, dimensions and artwork before production.', 'امنح كل طلب بصمة شركتك. اكتشف علب الهدايا والأكياس الورقية والملصقات وبطاقات الشكر، مع بطاقات التعليق وورق التغليف الرقيق المطبوع. ارفع شعارك واختر موضع الطباعة والكمية المطلوبة. نؤكّد الخامات والأبعاد والتصميم قبل الإنتاج.'],
    alt: ['Illustrative ivory paper bag with rope handles and a sample company logo', 'تصوّر لكيس ورقي عاجي بمقابض حبل وشعار شركة توضيحي'],
    studio: '#/shop/packaging-magnetic-gift-box/customise', link: ['Add your company logo','أضف شعار شركتك']
  },
  office: {
    image: 'shop-media/edition-11/office-desk-nameplate.webp',
    description: ['Make your workspace your own. Shop staff ID cards, lanyards, badges, visiting cards, pens, notebooks and desk accessories. Add names, job titles and your company logo, choose the format and print position, then request a quote for the quantity you need.', 'اجعل مساحة عملك تعبّر عنك. تسوّق بطاقات الموظفين وأشرطة التعليق والشارات وبطاقات الأعمال والأقلام والدفاتر وإكسسوارات المكتب. أضف الأسماء والمسمّيات الوظيفية وشعار شركتك، واختر المقاس وموضع الطباعة ثم اطلب عرض سعر للكمية المطلوبة.'],
    alt: ['Illustrative personalised acrylic desk nameplate on a dark wooden base', 'تصوّر للوحة اسم مكتبية من الأكريليك على قاعدة خشبية داكنة'],
    studio: '#/shop/office-staff-id-card/customise', link: ['Personalise office essentials','خصّص مستلزمات المكتب']
  },
  corporate: {
    image: 'shop-media/edition-10/corporate-executive-welcome-set.webp',
    description: ['Put your company at the heart of every gift. Explore welcome sets, notebooks, pens, bottles and desk essentials. Add your company name, upload a logo and choose its placement. Request quantities for your team, clients or event; we confirm the branding proof and delivery timing with your quote.', 'اجعل شركتك حاضرة في كل هدية. اكتشف أطقم الترحيب والدفاتر والأقلام والزجاجات ومستلزمات المكتب. أضف اسم الشركة وارفع شعارها واختر موضعه. حدّد الكميات لفريقك أو عملائك أو فعاليتك؛ نؤكّد معاينة الشعار وموعد التسليم مع عرض السعر.'],
    alt: ['Illustrative corporate welcome box with a notebook, pen, bottle and welcome card', 'تصوّر لصندوق ترحيب للشركات يضم دفتراً وقلماً وزجاجة وبطاقة ترحيب'],
    studio: '#/shop/corporate-executive-welcome-set/customise', link: ['Add your company logo','أضف شعار شركتك']
  },
  qatar: {
    image: 'shop-media/edition-05/doha-relief-art-frame.webp',
    description: ['A little of Qatar, made personal. Discover Doha skylines, souq arches, dhows and desert motifs across frames, keychains, magnets, bottles, cups, T-shirts and phone cases. Add a name, a message or your company logo for a keepsake to give or keep.', 'قطعة من قطر تحمل لمستك. اكتشف أفق الدوحة وأقواس السوق والمحامل وزخارف الصحراء على الإطارات والميداليات والمغناطيس والزجاجات والأكواب والتيشيرتات وأغطية الهواتف. أضف اسماً أو رسالة أو شعار شركتك لتذكار تهديه أو تحتفظ به.'],
    alt: ['Original Doha skyline artwork in a slim frame', 'عمل فني أصلي لأفق الدوحة داخل إطار أنيق'],
    studio: '#/shop/build-a-box', link: ['Build a Qatar gift box','كوّن صندوق هدايا قطرية']
  },
  uv: {
    image: 'shop-media/uv-collection.webp',
    description: ['Make it yours: frames, Qatar souvenirs, keychains, phone cases, bottles and cups. Explore colour, texture and foil for hard surfaces. Upload your artwork and choose the details; we confirm a proof before production.', 'اجعلها تعبّر عنك: إطارات وتذكارات قطرية وميداليات وأغطية هواتف وزجاجات وأكواب. استكشف الألوان والملمس والرقائق للأسطح الصلبة. ارفع تصميمك واختر التفاصيل؛ نؤكّد المعاينة قبل الإنتاج.'],
    alt: ['Colourful printed samples on acrylic, metal and a coaster', 'عيّنات ملوّنة مطبوعة على الأكريليك والمعدن وقاعدة كوب'],
    studio: '#/service/uv-printing', link: ['Explore UV printing','استكشف طباعة UV']
  },
  fabric: {
    image: 'shop-media/edition-09/oversized-art-tshirt.webp',
    description: ['Wear your ideas and bring them home. Personalise T-shirts, polos, hoodies, teamwear, caps, aprons, bags and home textiles. Choose your colour, fit and print placement, then add a name or upload your artwork. We confirm the garment, fabric and print proof before production.', 'ارتدِ أفكارك وأضفها إلى منزلك. خصّص التيشيرتات والبولو والهوديات وملابس الفرق والقبعات والمراييل والحقائب ومنسوجات المنزل. اختر اللون والمقاس وموضع الطباعة، ثم أضف اسماً أو ارفع تصميمك. نؤكّد القطعة والقماش ومعاينة الطباعة قبل الإنتاج.'],
    alt: ['Illustrative cotton T-shirt with an original printed landscape design', 'تصوّر لتيشيرت قطني بتصميم منظر طبيعي أصلي مطبوع'],
    studio: '#/shop/oversized-art-tshirt/customise', link: ['Print your artwork','اطبع تصميمك']
  },
  print: {
    image: 'shop-media/edition-02/modular-desk-trays.webp',
    alt: ['Modular sculptural desk tray set', 'طقم صوانٍ مكتبية منحوتة قابلة للترتيب'],
    description: ['Discover sculptural desk pieces, organisers, keepsakes and character designs. Choose your colours, dimensions and finish, or upload a model in the 3D builder.', 'اكتشف قطع المكتب الفنية والمنظّمات والتذكارات وتصاميم الشخصيات. اختر الألوان والأبعاد والتشطيب أو ارفع نموذجاً في المصمّم ثلاثي الأبعاد.'],
    studio: '#/service/3d-printing/model', link: ['Open the 3D builder','افتح المصمّم ثلاثي الأبعاد']
  },
  gifts: {
    image: 'shop-media/edition-08/workday-welcome-gift-box.webp',
    description: ['Thoughtful gifts for work, travel and life’s milestones. Discover welcome sets, travel accessories, engraved keepsakes and occasion boxes, including a Qatar coffee gift set. Add a name, your logo or a personal message, choose the presentation and request your quote.', 'هدايا مدروسة للعمل والسفر ومناسبات الحياة. اكتشف أطقم الترحيب وإكسسوارات السفر والتذكارات المحفورة وصناديق المناسبات، ومنها طقم قهوة بطابع قطري. أضف اسماً أو شعارك أو رسالة شخصية، واختر التغليف واطلب عرض السعر.'],
    alt: ['Illustrative welcome gift box with a notebook, pen, bottle and lanyard', 'تصوّر لصندوق ترحيب يضم دفتراً وقلماً وزجاجة وشريط بطاقة'],
    studio: '#/shop/build-a-box', link: ['Build your own gift box','كوّن صندوق هداياك']
  },
  jewellery: {
    coverSku: 'name-necklace',
    description: ['Jewellery with your own story: name necklaces, engraved bracelets, pendants, rings, earrings, cufflinks and anklets. Choose a metal tone and fit, add initials or a message, and send a reference for your design. Explore the name necklace studio for a 3D preview and try-on.', 'مجوهرات تروي حكايتك: قلائد أسماء وأساور محفورة وتعليقات وخواتم وأقراط وأزرار أكمام وخلاخل. اختر لون المعدن والمقاس وأضف أحرفاً أو رسالة وأرسل مرجعاً لتصميمك. استكشف استوديو قلادة الاسم للمعاينة ثلاثية الأبعاد والتجربة الافتراضية.'],
    studio: '#/jewellery', link: ['Design a name necklace','صمّم قلادة باسمك']
  },
  decor: {
    image: 'shop-media/edition-04/mechanical-dragon-bust.webp',
    alt: ['Sculptural mechanical dragon display bust', 'مجسّم فني لرأس تنين آلي للعرض'],
    description: ['Choose a sculptural piece for a shelf, wall or desk. Set the dimensions and finish to suit your space.', 'اختر قطعة فنيّة للرف أو الجدار أو المكتب. حدّد أبعادها وتشطيبها بما يلائم مساحتك.'],
    studio: '#/service/decor', link: ['Explore the decor studio','استكشف استوديو الديكور']
  }
};

function shopPageTitle(slug,item) {
  const tr=studioText;
  if(slug==='bag')return tr('Your quote bag','سلّة عرض السعر');
  if(slug==='build-a-box')return tr('Build a gift box','كوّن صندوق هدايا');
  if(slug==='collection' && Object.hasOwn(collectionEditions,item))return shopPair(ServiceQuotes.shopGroups[item]);
  const product=shopListing(slug);
  if(product)return item==='customise'?tr('Personalise ','خصّص ')+shopPair(product.name):shopPair(product.name);
  return tr('Shop personalised products','متجر المنتجات المخصّصة');
}

function shopBreadcrumbs(links) {
  const tr=studioText;
  return `<nav class="piece-crumbs" aria-label="${tr('Breadcrumb','مسار التنقّل')}">
    ${links.map(([href,label])=>`<a class="shop-crumb" href="${esc(href)}">${esc(label)}</a>`).join('<i aria-hidden="true">/</i>')}
  </nav>`;
}

function relatedPieces(listing) {
  const tr=studioText,collection=shopActiveGroup(listing),more=shopFeatured().filter(sku=>sku!==listing.sku && !shopListing(sku).comingSoon && ServiceQuotes.catalogueCollections(shopListing(sku)).includes(collection)).slice(0,3);
  if(!more.length)return '';
  return `<section class="piece-related" aria-labelledby="related-title"><header>
    <h2 id="related-title">${tr('More from this collection','قطع أخرى من المجموعة')}</h2>
    <a href="#/shop/collection/${collection}">${tr('View collection','عرض المجموعة')}</a></header>
    <div class="shop-grid">${more.map(shopCard).join('')}</div></section>`;
}

function bindCollectionPhoto(frame) {
  const fine=matchMedia('(hover:hover) and (pointer:fine) and (prefers-reduced-motion:no-preference)');
  const controller=new AbortController();
  const options={signal:controller.signal,passive:true};
  const reset=()=>{frame.style.removeProperty('--photo-x');frame.style.removeProperty('--photo-y');};
  frame.addEventListener('pointermove',event=>{
    if(!fine.matches || document.documentElement.classList.contains('motion-paused'))return;
    const r=frame.getBoundingClientRect();
    frame.style.setProperty('--photo-x',((event.clientX-r.left)/r.width*2-1)*4+'px');
    frame.style.setProperty('--photo-y',((event.clientY-r.top)/r.height*2-1)*4+'px');
  },options);
  frame.addEventListener('pointerleave',reset,options);
  return ()=>controller.abort();
}

function collectionOpening(group) {
  const tr=studioText;
  if(!group&&!collectionOpen('gifts')){
    if(collectionOpen('print'))return collectionOpening('print');
    const first=shopAvailability.enabled.find(key=>Object.hasOwn(collectionEditions,key));
    if(first)return collectionOpening(first);
    return `<header class="shop-collection-head"><h1>${tr('The Dukaan shop','متجر دكان')}</h1>${shopAvailability.enabled.length?'':availabilityBadge()}</header>`;
  }
  const edition=collectionEditions[group];
  const browse=label=>`<button class="edition-browse" type="button" data-shop-browse>${label}</button>`;
  if(edition) {
    const name=shopPair(ServiceQuotes.shopGroups[group]);
    const source=edition.coverSku?ServiceQuotes.shopImage(edition.coverSku):edition.image;
    const cover=edition.coverSku?ServiceQuotes.shopSamplePhoto(edition.coverSku,source,lang):null;
    const attrs=cover?shopPhotoAttrs({template:edition.coverSku},source,'(max-width:680px) 100vw, 55vw'):'src="'+esc(source)+'"';
    return `<header class="collection-cover shop-collection-head market-collection-cover" data-edition="${group}">
      <div class="collection-copy"><h1>${esc(name)}</h1><p>${studioPair(edition.description)}</p>
        <div class="edition-actions">${browse(tr('Browse pieces','تصفّح القطع'))}
          ${closedDestination(edition.studio)?'':`<a class="edition-link" href="${edition.studio}">${studioPair(edition.link)}</a>`}</div></div>
      <figure class="collection-photo" data-collection-photo><img ${attrs} alt="${esc(cover?cover.alt:studioPair(edition.alt))}" width="900" height="650" fetchpriority="high"></figure>
    </header>`;
  }
  return `<header class="shop-cover market-display">
    <div class="market-banner" data-market-banner>
      <div class="market-banner-copy">
        <h1>${tr('Gifts, made','هدايا من')} <em>${tr('personal.','تصميمك.')}</em></h1>
        <p>${tr('Choose your pieces and preview your gift box in 3D.','اختر قطعك وعاين صندوق هداياك بالأبعاد الثلاثة.')}</p>
      </div>
      <div class="market-banner-actions"><a class="market-primary" href="${boxPath}">${tr('Build a gift box','كوّن صندوق هدايا')}</a>
        ${browse(tr('Shop all products','تصفّح كل المنتجات'))}</div>
      <div class="market-stage" aria-hidden="true"><span class="market-orbit"></span><span class="market-shadow"></span>
        <img src="shop-media/marketplace/gift-box-studio-900.webp" srcset="shop-media/marketplace/gift-box-studio-480.webp 480w, shop-media/marketplace/gift-box-studio-900.webp 900w" sizes="(max-width:650px) 47vw, (max-width:1100px) 43vw, 535px" width="900" height="675" alt="" fetchpriority="high" draggable="false">
      </div>
    </div>
    <div class="market-features" data-market-features>${marketFeatureCards()}</div>
  </header>`;
}
