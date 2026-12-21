/* The home routes share one document, including direct links to Services and Our approach. */
function homeStudioPhotos(){
  return {
    gifts:{image:'edition-07/flower-name-pendant',name:['Floral name pendant','قلادة اسم بنقش زهري'],alt:['Gold-tone pendant with a floral engraving and the personalised name Noor.','قلادة بلون ذهبي بنقش زهري واسم نور.']},
    decor:{image:'edition-03/orbit-lattice-led-shell',name:['Sculptural light','إضاءة بتصميم منحوت'],alt:['Ivory sculptural lantern with warm light on a stone tabletop.','فانوس عاجي بتصميم منحوت وإضاءة دافئة على طاولة حجرية.']},
    'uv-printing':{image:'edition-05/botanical-photo-uv-frame',name:['Personalised photo frame','إطار صور مخصّص'],alt:['Floral photo frame displaying an illustrative family portrait.','إطار مزخرف بالزهور يعرض صورة عائلية توضيحية.']},
    '3d-printing':{image:'edition-03/hoodie-name-pen-cup',name:['Hoodie pen holder','حامل أقلام بتصميم هودي'],alt:['Cobalt hoodie-shaped pen holder with pencils on a wooden desk.','حامل أقلام أزرق بشكل هودي على مكتب خشبي.']}
  };
}
function homeProductPhoto(image,alt,sizes){
  return `<img src="shop-media/${image}.webp" srcset="shop-media/${image}-480.webp 480w, shop-media/${image}.webp 1000w" sizes="${sizes}" width="1000" height="1000" alt="${esc(studioPair(alt))}" loading="lazy" decoding="async" draggable="false">`;
}
function studioDirectory() {
  const first=services[0], text=studioText, ar=lang==='ar';
  const photos=homeStudioPhotos(), photo=photos[first.id];
  const total=services.length.toLocaleString(ar?'ar-QA-u-nu-arab':'en',{minimumIntegerDigits:2});
  return `<section id="services" class="studio-directory studio-sheet" data-world-gallery>
    <div class="studio-shell">
      <div class="gallery-heading">
        <h2 class="studio-section-heading" data-rise>${text('The making studios.', 'استوديوهات التصميم.')}</h2>
        <div class="gallery-controls" data-gallery-controls hidden>
          <button type="button" data-step="-1" aria-controls="world-on-view">${text('Previous','السابق')}</button>
          <span class="gallery-count" aria-hidden="true"><b data-gallery-position>${ar?'٠١':'01'}</b><i>/</i>${total}</span>
          <button type="button" data-step="1" aria-controls="world-on-view">${text('Next','التالي')}</button>
        </div>
      </div>
      <article class="gallery-card" id="world-on-view" data-gallery-card style="${studioBackdrop(first.id)}">
        <div class="gallery-copy">
          <span class="gallery-category" data-gallery-category>${worlds[first.id][ar?3:2]}</span>
          <h3 data-gallery-title>${title(first)}</h3>
          <p data-gallery-description>${description(first)}</p>
          <a class="studio-action gallery-open" data-gallery-open href="#/service/${first.id}">${text('Open studio','افتح الاستوديو')}</a>
        </div>
        <div class="gallery-object gallery-photo" data-explorer-photo data-scene="${first.id}">
          <div class="studio-surface" data-surface role="group" aria-label="${text('Product gallery','معرض المنتجات')}">
            ${homeProductPhoto(photo.image,photo.alt,'(max-width: 750px) 92vw, 52vw')}
          </div>
          <div class="gallery-photo-caption"><span data-gallery-photo-name>${studioPair(photo.name)}</span><span class="gallery-gesture" data-gallery-gesture hidden>${text('Swipe to browse','اسحب للتصفّح')}</span></div>
        </div>
      </article>
      <span class="gallery-status" role="status" data-gallery-status></span>
      <nav class="world-index" aria-label="${text('All product studios','جميع استوديوهات التصميم')}">
        ${services.map((s,i)=>`<a href="#/service/${s.id}" data-world="${s.id}"
          data-category="${esc(worlds[s.id][ar?3:2])}" data-description="${esc(description(s))}"
          data-photo="shop-media/${photos[s.id].image}.webp" data-photo-small="shop-media/${photos[s.id].image}-480.webp"
          data-photo-alt="${esc(studioPair(photos[s.id].alt))}" data-photo-name="${esc(studioPair(photos[s.id].name))}"
          style="${studioBackdrop(s.id)}" class="${i===0?'is-selected':''}" ${i===0?'aria-current="true"':''}>
          <i aria-hidden="true"></i><span>${title(s)}</span></a>`).join('')}
      </nav>
    </div>
  </section>`;
}

function makerPieces(){
  const tr=studioText;
  return [
    {sku:'acrylic-plaque',group:'uv',x:23,y:47},
    {sku:'desk-organiser',group:'print',x:47,y:52},
    {sku:'gift-box',x:79,y:64},
    {sku:'name-necklace',group:'jewellery',x:47,y:80},
    {group:'decor',x:70,y:24}
  ].map(({sku,group,x,y})=>{
    const product=sku&&shopCatalogueReady()&&shopListingForTemplate(sku);
    const label=sku==='gift-box'?tr('Build a gift box','كوّن صندوق هدايا'):product?studioPair(product.name):studioPair(ServiceQuotes.shopGroups[group]);
    const href=sku==='gift-box'?boxPath:product?shopDesignPath(product.sku):'#/shop/collection/'+group;
    return {key:sku||group,label,href,x,y};
  });
}

// Start with collection links. Live listings can upgrade them without moving the shopper's focus.
function refreshMakerProducts(root){
  const pieces=makerPieces(),selected=root.querySelector('[data-maker-selected]');
  for(const [i,pin] of root.querySelectorAll('[data-maker-pin]').entries()){
    const {label,href}=pieces[i];
    pin.setAttribute('href',href);pin.setAttribute('aria-label',label);pin.dataset.pieceLabel=label;
    if(pin.classList.contains('is-selected')){
      selected.setAttribute('href',href);selected.querySelector('bdi').textContent=label;
    }
  }
}

function makerOpening(){
  const tr=studioText,pieces=makerPieces();
  const covers={qatar:'shop-media/edition-05/qatar-skyline-magnet-480.webp',corporate:'shop-media/edition-10/corporate-executive-welcome-set-480.webp',office:'shop-media/edition-11/office-desk-nameplate-480.webp',packaging:'shop-media/edition-12/packaging-rope-handle-bag-480.webp',signage:'shop-media/edition-13/signage-acrylic-logo-sign-480.webp',awards:'shop-media/edition-14/award-crystal-diamond-480.webp',gifts:'shop-media/box-cobalt.webp',jewellery:'name-necklace',decor:'shop-media/edition-04/mechanical-dragon-bust-480.webp',uv:'shop-media/uv-collection.webp',fabric:'shop-media/edition-09/oversized-art-tshirt-480.webp',print:'shop-media/edition-02/modular-desk-trays-480.webp'};
  const first=pieces[0], number=n=>new Intl.NumberFormat(lang==='ar'?'ar-QA-u-nu-arab':'en').format(n);
  return `<header class="maker-opening" data-maker-opening>
    ${studioNavigation('#/shop/bag',tr('Quote bag','سلّة عرض السعر'))}
    <div class="studio-shell maker-hero">
      <div class="maker-intro">
        <h1><span class="maker-line" data-maker-line>${tr('Design your','صمّم هديتك')}</span> <em class="maker-line" data-maker-line>${tr('own gifts.','بنفسك.')}</em></h1>
        <p>${tr('Add a name, print your artwork or build a gift box. Personalise your pieces and request one quote in Qatar.','أضف اسماً أو اطبع رسماً من تصميمك أو كوّن صندوق هدايا. خصّص قطعك واطلب عرض سعر واحداً في قطر.')}</p>
        <div class="maker-actions">
          <a class="maker-primary" href="#/shop">${tr('Shop all products','تصفّح كل المنتجات')} <span class="maker-diagonal" aria-hidden="true">↗</span></a>
          <a class="maker-secondary" href="${boxPath}">${tr('Build a gift box','كوّن صندوق هدايا')}</a>
        </div>
      </div>
      <figure class="maker-feature" data-maker-feature aria-label="${tr('Shop the photo','تسوّق من الصورة')}">
        <div class="maker-print">
          <div class="maker-image" data-maker-image>
            <div class="maker-photo-layer">
              <img src="shop-media/storefront-collection.webp" width="1448" height="1086" fetchpriority="high" draggable="false" alt="${tr('A printed acrylic plaque, fluted pen holder, ribbon-wrapped gift box, name necklace and decorative arch.','لوحة أكريليك مطبوعة وحامل أقلام وصندوق هدايا بشريط وقلادة باسم وقوس للديكور.')}">
              ${pieces.map(({key,label,href,x,y},i)=>`<a class="maker-pin${i===0?' is-selected':''}" data-maker-pin data-piece-key="${key}" data-piece-label="${esc(label)}" style="--pin-x:${x}%;--pin-y:${y}%" href="${esc(href)}" aria-label="${esc(label)}"${i===0?' aria-current="true"':''}><b aria-hidden="true">+</b></a>`).join('')}
            </div>
            <button class="maker-motion" type="button" data-hero-motion hidden></button>
          </div>
          <figcaption class="maker-caption">
            <div class="maker-caption-copy"><span>${tr('Shop the photo','تسوّق من الصورة')}</span>
              <a data-maker-selected href="${esc(first.href)}"><bdi>${esc(first.label)}</bdi><i class="maker-diagonal" aria-hidden="true">↗</i></a></div>
            <div class="maker-steps" data-maker-steps hidden>
              <button type="button" data-maker-step="-1" aria-label="${tr('Previous piece','القطعة السابقة')}"><span aria-hidden="true">←</span></button>
              <span class="maker-position" aria-hidden="true"><bdi data-maker-position>${number(1)}</bdi> ${tr('of','من')} <bdi>${number(pieces.length)}</bdi></span>
              <button type="button" data-maker-step="1" aria-label="${tr('Next piece','القطعة التالية')}"><span aria-hidden="true">→</span></button>
            </div>
          </figcaption>
        </div>
        <span class="maker-sr" data-maker-announcement role="status"></span>
      </figure>
    </div>
  <section class="maker-collections" aria-labelledby="maker-collections-title"><div class="studio-shell">
    <h2 id="maker-collections-title">${tr('Shop by collection','تسوّق حسب المجموعة')}</h2>
    <nav class="maker-collection-links" aria-labelledby="maker-collections-title">
      ${Object.entries(covers).map(([group,cover])=>{
        const attrs=ServiceQuotes.isShopItem(cover)?shopPhotoAttrs({template:cover},ServiceQuotes.shopImage(cover),'112px'):'src="'+esc(cover)+'"';
        return `<a href="#/shop/collection/${group}"><span class="maker-collection-cover"><img ${attrs} width="112" height="112" alt="" loading="lazy"></span><strong>${studioPair(ServiceQuotes.shopGroups[group])}</strong><span class="maker-diagonal" aria-hidden="true">↗</span></a>`;
      }).join('')}
    </nav>
  </div></section></header>`;
}

const studioSocialProfiles = [
  ['Facebook', 'فيسبوك', 'https://www.facebook.com/fidukaan/'],
  ['Instagram', 'إنستغرام', 'https://www.instagram.com/fidukaan/'],
  ['TikTok', 'تيك توك', 'https://www.tiktok.com/@fidukaan'],
  ['Snapchat', 'سناب شات', 'https://www.snapchat.com/@fidukaan'],
  ['Threads', 'ثريدز', 'https://www.threads.com/@fidukaan'],
  ['YouTube', 'يوتيوب', 'https://www.youtube.com/@fidukaan'],
  ['Pinterest', 'بنترست', 'https://www.pinterest.com/fidukaan/'],
  ['X', 'إكس', 'https://x.com/fidukaan']
];

function studioSocialIcon(name){
  return `<svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" focusable="false"><use href="brand/social-icons.svg#${name.toLowerCase()}"></use></svg>`;
}

function studioSocialLinks(){
  const tr=studioText;
  return `<nav class="footer-social" aria-label="${tr('Dukaan on social media','دكان على مواقع التواصل الاجتماعي')}">
    <strong>${tr('Follow','تابعنا على')} <bdi lang="en" dir="ltr">@fidukaan</bdi></strong>
    <div class="footer-social-icons">${studioSocialProfiles.map(([name,arabic,href])=>{
      const platform=tr(name,arabic);
      return `<a href="${href}" target="_blank" rel="noopener noreferrer" title="${platform}"
        aria-label="${tr('Dukaan on '+name+' (opens in a new tab)','دكان على '+arabic+' (يفتح في علامة تبويب جديدة)')}">
        ${studioSocialIcon(name)}
      </a>`;
    }).join('')}</div>
  </nav>`;
}

// Start with the original Short. Only load third-party feeds on request.
const studioShort = {
  file:'/site/first-print.mp4',
  post:'https://youtube.com/shorts/E7FnvxwLHb8'
};
const studioPublicFeeds = {
  Facebook: (href,width,height)=>`https://www.facebook.com/plugins/page.php?href=${encodeURIComponent(href)}&tabs=timeline&width=${width}&height=${height}&adapt_container_width=true&show_facepile=false&locale=${lang==='ar'?'ar_AR':'en_US'}`,
  Instagram: href=>href+'embed/',
  TikTok: href=>href.replace('/@','/embed/@')
};

function studioSocialSection(){
  const tr=studioText;
  const channels=[['YouTube','يوتيوب',studioShort.post],...studioSocialProfiles.filter(([name])=>Object.hasOwn(studioPublicFeeds,name))];
  return `<section class="studio-social" aria-labelledby="studio-social-title">
    <div class="studio-social-inner">
      <div class="studio-social-copy">
        <bdi dir="ltr" lang="en">@fidukaan</bdi>
        <h2 id="studio-social-title">${tr('Latest from <span>Dukaan.</span>','أحدث منشورات <span>دكان.</span>')}</h2>
        <p class="studio-short-copy">${tr('A name in lights, a miniature you or a tag for the charger everyone borrows. What should we print first?', 'مصباح باسمك، مجسّم يشبهك، أو اسمك على الشاحن اللي الكل يستعيره. وش نطبع أول؟')}</p>
        <div class="studio-social-choices" role="group" aria-label="${tr('Choose a social feed','اختر منصة التواصل')}">
          ${channels.map(([name,arabic],i)=>`<button type="button" data-feed="${name}" aria-controls="studio-feed" aria-pressed="${i===0}">
            ${studioSocialIcon(name)}<span>${tr(name,arabic)}</span>
          </button>`).join('')}
        </div>
        <a class="studio-social-profile" href="${channels[0][2]}" target="_blank" rel="noopener noreferrer"></a>
      </div>
      <div id="studio-feed" aria-live="polite"></div>
    </div>
  </section>`;
}

function bindStudioSocialSection(){
  const section=document.querySelector('.studio-social');
  if(!section)return;
  const buttons=section.querySelectorAll('[data-feed]');
  const panel=section.querySelector('#studio-feed');
  const profile=section.querySelector('.studio-social-profile');
  const caption=section.querySelector('.studio-short-copy');
  function showFeed(selected){
    const [name,arabic,href]=studioSocialProfiles.find(([key])=>key===selected.dataset.feed);
    buttons.forEach(button=>button.setAttribute('aria-pressed',String(button===selected)));
    const featured=name==='YouTube';
    caption.hidden=!featured;
    profile.href=featured?studioShort.post:href;
    profile.textContent=studioText('View on '+name+' ↗','شاهد على '+arabic+' ↖');
    if(featured){
      const video=document.createElement('video');
      video.controls=true;
      video.playsInline=true;
      video.preload='metadata';
      video.width=1080;
      video.height=1920;
      video.setAttribute('aria-label',studioText('Dukaan’s first print, 12 seconds. ','أول فيديو لدكان، ١٢ ثانية. ')+caption.textContent);
      video.src=studioShort.file;
      panel.replaceChildren(video);
      return;
    }
    const width=Math.max(180,Math.min(380,panel.clientWidth));
    const height=name==='Facebook'?width+410:450;
    const frame=document.createElement('iframe');
    frame.title=studioText('Dukaan posts on '+name,'منشورات دكان على '+arabic);
    frame.loading='lazy';
    frame.referrerPolicy='no-referrer';
    frame.width=width;
    frame.height=height;
    frame.src=studioPublicFeeds[name](href,width,height);
    panel.replaceChildren(frame);
  }
  buttons.forEach(button=>button.addEventListener('click',()=>{
    if(button.getAttribute('aria-pressed')!=='true')showFeed(button);
  }));
  showFeed(buttons[0]);
}

function makerFooter(){
  const tr=studioText;
  return `<footer class="footer maker-footer"><div class="wrap">
    <div class="footer-grid"><div>${studioHomeLink('brand')}<p>${t().footer}</p><a href="mailto:info@fidukaan.com" dir="ltr">info@fidukaan.com</a>${studioSocialLinks()}</div>
    <div><strong>${tr('Shop','تسوّق')}</strong><a href="/${lang}/shop">${tr('All products','كل المنتجات')}</a><a href="${boxPath}">${tr('Build a gift box','كوّن صندوق هدايا')}</a><a href="#/shop/bag">${tr('Your quote bag','سلّة عرض السعر')}</a></div>
    <div><strong>${tr('Dukaan studio','استوديو دكان')}</strong><a href="#/services">${tr('Making studios','استوديوهات التصميم')}</a><a href="#/help">${tr('Contact the studio','تواصل مع الاستوديو')}</a><a href="#/privacy">${tr('Your details and artwork','بياناتك وملفات التصميم')}</a><a href="#/partners">${tr('Partner account','حساب الشريك')}</a>
      <a href="brand/dukaan-brand-guidelines-${lang}.pdf" hreflang="${lang}" type="application/pdf">${tr('Brand guidelines (PDF)','دليل الهوية (PDF)')}</a></div></div>
    <div class="footer-bottom"><span>© ${tr('Dukaan','دكان')}</span><bdi lang="en" dir="ltr">fidukaan.com</bdi><span>${tr('Qatar','قطر')}</span></div>
  </div></footer>`;
}

function homeFinishedPieces(){
  const tr=studioText;
  const pieces=[
    {sku:'doha-relief-art-frame',image:'edition-05/doha-relief-art-frame',name:['Doha, in detail.','الدوحة بكل تفاصيلها.'],label:['Qatar collection','مجموعة قطر'],alt:['Framed artwork of the Doha skyline at dusk.','لوحة مؤطّرة لأفق الدوحة عند الغسق.']},
    {sku:'name-sports-bottle',image:'edition-05/name-sports-bottle',name:['Your everyday favourite.','قطعتك اليومية المفضّلة.'],label:['Personalised drinkware','أكواب وزجاجات مخصّصة'],alt:['Reusable sports bottle with a personalised name.','زجاجة رياضية قابلة لإعادة الاستخدام باسم مخصّص.']},
    {sku:'corporate-executive-welcome-set',image:'edition-10/corporate-executive-welcome-set',name:['A thoughtful welcome.','ترحيب يترك أثراً.'],label:['Corporate gifting','هدايا الشركات'],alt:['Coordinated executive gift set with a notebook, pen and bottle.','طقم هدايا متناسق يضم دفتراً وقلماً وزجاجة.']}
  ];
  return `<section class="maker-finished studio-sheet" aria-labelledby="finished-title"><div class="studio-shell">
    <div class="finished-heading"><div><span class="studio-label">${tr('Made personal','بلمستك الخاصة')}</span><h2 id="finished-title">${tr('Small details. Meaningful gifts.','تفاصيل صغيرة. هدايا بمعنى.')}</h2></div><a class="studio-underlink" href="#/shop">${tr('Explore all products','استكشف جميع المنتجات')} ↗</a></div>
    <div class="finished-grid">${pieces.map(p=>`<a class="finished-piece" href="#/shop/${p.sku}">${homeProductPhoto(p.image,p.alt,'(max-width: 600px) 90vw, 30vw')}<span class="finished-label">${studioPair(p.label)}</span><h3>${studioPair(p.name)} <span aria-hidden="true">↗</span></h3></a>`).join('')}</div>
  </div></section>`;
}

home = function studioHome(){
  const tr=studioText;
  return `<main class="studio-home" lang="${lang}">
    ${makerOpening()}
    ${studioDirectory()}
    <section id="approach" class="studio-approach studio-sheet">
      <div class="studio-shell approach-body">
        <div class="approach-copy">
        <span class="studio-label">${t().navWork}</span>
        <h2 class="studio-section-heading"><span data-line>${tr('From your design','من تصميمك')}</span><em data-line>${tr('to a keepsake.','إلى قطعة تذكارية.')}</em></h2>
        <div class="approach-details"><p>${tr('Choose a piece and personalise it with your name or artwork. Preview the material and finish, save your designs to one bag and send them to us for a single quote.','اختر قطعتك وأضف اسمك أو تصميمك. عاين الخامة والتشطيب، ثم اجمع تصاميمك في سلّة واحدة وأرسلها إلينا لتحصل على عرض سعر واحد.')}</p><a class="studio-underlink" href="#/shop/bag">${tr('Open your quote bag','افتح سلّة عرض السعر')}</a></div>
        </div>
        <a class="approach-photo" href="#/shop/engraved-jewellery-keepsake-box">${homeProductPhoto('edition-08/engraved-jewellery-keepsake-box',['Wooden jewellery keepsake box engraved with the name Noor.','صندوق مجوهرات خشبي محفور باسم نور.'],'(max-width: 750px) 90vw, 40vw')}<span>${tr('A keepsake, with your name.','قطعة تذكارية تحمل اسمك.')} <i aria-hidden="true">↗</i></span></a>
      </div>
    </section>
    ${homeFinishedPieces()}
    <section class="studio-invitation"><div class="studio-shell">
      <h2 data-rise>${tr('Have a piece in mind?','هل لديك فكرة لقطعة خاصة؟')}</h2>
      <a class="studio-action" href="#/contact">${tr('Request a custom piece','اطلب قطعة حسب رغبتك')}</a>
    </div></section>
    ${makerFooter()}
  </main>`;
};
render();
