/* Each collection opens with its own material and a route into its designer. */
const collectionEditions = {
  uv: {
    image: 'shop-media/uv-collection.webp',
    description: ['Print your artwork on acrylic, glass, metal or wood. Compare white ink, colour and varnish in the UV studio.', 'اطبع تصميمك على الأكريليك أو الزجاج أو المعدن أو الخشب. قارن بين الحبر الأبيض والألوان والورنيش في استوديو طباعة UV.'],
    alt: ['Colourful printed samples on acrylic, metal and a coaster', 'عيّنات ملوّنة مطبوعة على الأكريليك والمعدن وقاعدة كوب'],
    studio: '#/service/uv-printing', link: ['Explore UV printing','استكشف طباعة UV']
  },
  print: {
    image: 'shop-media/desk-organiser.webp',
    description: ['Shape a desk organiser, engrave a nameplate or put a design on both sides of a key tag. Check the dimensions in 3D.', 'صمّم منظّم مكتب أو احفر اسماً على لوحة أو زيّن وجهَي ميدالية مفاتيح. عاين الأبعاد ثلاثية الأبعاد قبل الطلب.'],
    alt: ['A terracotta fluted pen holder on a gridded print bed', 'حامل أقلام طينيّ اللون ذو أخاديد على منصّة طباعة مدرّجة'],
    studio: '#/service/3d-printing/model', link: ['Open the 3D builder','افتح المصمّم ثلاثي الأبعاد']
  },
  gifts: {
    image: 'products/gift-atelier.webp',
    description: ['Add a message or a logo to a gift. Preview the lettering and finish, or collect several pieces in a box.', 'أضف رسالة أو شعاراً إلى هديتك. عاين الكتابة والتشطيب أو اجمع عدّة قطع في صندوق.'],
    alt: ['Personalised gifts with pink ribbon on burgundy velvet', 'هدايا مخصّصة بشريط وردي على مخمل عنّابي'],
    studio: '#/builder', link: ['Open the gift studio','افتح استوديو الهدايا']
  },
  jewellery: {
    image: 'products/name-necklace.webp',
    description: ['Design your name in English, Arabic or both. Compare lettering and chains in 3D, then try the necklace on.', 'صمّم اسمك بالعربية أو الإنجليزية أو باللغتين معاً. قارن الخطوط والسلاسل في المعاينة ثلاثية الأبعاد ثم جرّب القلادة.'],
    alt: ['Gold name pendant with its chain on midnight blue', 'تعليقة اسم ذهبية مع سلسلتها على خلفية زرقاء داكنة'],
    studio: '#/jewellery', link: ['Design a name necklace','صمّم قلادة باسمك']
  },
  decor: {
    image: 'shop-media/wall-piece.webp',
    description: ['Choose a sculptural piece for a shelf, wall or desk. Set the dimensions and finish to suit your space.', 'اختر قطعة فنيّة للرف أو الجدار أو المكتب. حدّد أبعادها وتشطيبها بما يلائم مساحتك.'],
    alt: ['An oak sculptural loop against warm plaster', 'قطعة منحوتة من خشب البلّوط أمام جدار بلون دافئ'],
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
  const tr=studioText, more=shopFeatured().filter(sku=>sku!==listing.sku && shopListing(sku).group===listing.group).slice(0,3);
  if(!more.length)return '';
  return `<section class="piece-related" aria-labelledby="related-title"><header>
    <h2 id="related-title">${tr('More from this collection','قطع أخرى من المجموعة')}</h2>
    <a href="#/shop/collection/${listing.group}">${tr('View collection','عرض المجموعة')} <span aria-hidden="true">↗</span></a></header>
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
  const tr=studioText, edition=collectionEditions[group];
  const browse=label=>`<button class="shop-btn edition-browse" type="button" data-shop-browse>${label}<span aria-hidden="true">↓</span></button>`;
  if(edition) {
    const name=shopPair(ServiceQuotes.shopGroups[group]);
    return `${shopBreadcrumbs([['#/shop',tr('All products','كل المنتجات')]])}
      <header class="collection-cover shop-collection-head" data-edition="${group}">
        <div class="collection-copy"><h1>${esc(name)}</h1><p>${studioPair(edition.description)}</p>
          <div class="edition-actions">${browse(tr('Browse pieces','تصفّح القطع'))}
            <a class="edition-link" href="${edition.studio}">${studioPair(edition.link)} <span aria-hidden="true">↗</span></a></div></div>
        <figure class="collection-photo" data-collection-photo><img src="${edition.image}" alt="${studioPair(edition.alt)}" width="900" height="650" fetchpriority="high"></figure>
      </header>`;
  }
  // Two live pieces give the shop a different entry from the shoppable home photograph.
  const available=shopFeatured().map(shopListing),features=[];
  for(const group of ['print','jewellery','decor','gifts','uv']){
    const product=available.find(item=>item.group===group);
    if(product)features.push(product);
    if(features.length===2)break;
  }
  return `<header class="shop-hero shop-cover shop-edition">
    <div class="shop-edition-copy"><h1>${tr('The Dukaan','متجر')} <em>${tr('shop','دكان')}</em></h1>
      <p>${tr('Personalise gifts, prints and decor in Qatar. Collect your designs in one bag and request a single quote.','خصّص هدايا ومطبوعات وقطع ديكور في قطر. اجمع تصاميمك في سلّة واحدة واطلب لها عرض سعر واحداً.')}</p>
      <div class="edition-actions">${browse(tr('Browse the collections','تصفّح المجموعات'))}
        <a class="edition-link" href="${boxPath}">${tr('Build a gift box','كوّن صندوق هدايا')} <span aria-hidden="true">↗</span></a></div></div>
    <div class="shop-edition-pieces">${features.length?features.map(product=>`
      <a class="edition-piece" href="#/shop/${encodeURIComponent(product.sku)}" data-edition="${product.group}">
        <img src="${esc(shopListingImage(product))}" alt="" width="520" height="460" decoding="async">
        <span><bdi>${esc(shopPair(product.name))}</bdi><i aria-hidden="true">↗</i></span>
      </a>`).join(''):'<img src="shop-media/storefront-collection.webp" alt="" width="800" height="600">'}</div>
  </header>`;
}
