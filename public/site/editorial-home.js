/* The home routes share one document, including direct links to Services and Our approach. */
function studioDirectory() {
  const first=services[0], text=studioText, ar=lang==='ar';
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
        <div class="gallery-object" data-explorer-model data-scene="${first.id}">
          <div class="gallery-contour" aria-hidden="true"></div>
          <div class="studio-surface" data-surface role="group" aria-label="${text('Service models','نماذج الخدمات')}">
            <img class="studio-poster" src="objects/${first.id}.webp" alt="" draggable="false" loading="lazy">
          </div>
          <span class="gallery-gesture" data-gallery-gesture hidden>${text('Swipe to browse','اسحب لتصفّح الخدمات')}</span>
          <button type="button" class="gallery-pause" data-gallery-pause hidden></button>
        </div>
      </article>
      <span class="gallery-status" role="status" data-gallery-status></span>
      <nav class="world-index" aria-label="${text('All product studios','جميع استوديوهات التصميم')}">
        ${services.map((s,i)=>`<a href="#/service/${s.id}" data-world="${s.id}"
          data-category="${esc(worlds[s.id][ar?3:2])}" data-description="${esc(description(s))}"
          style="${studioBackdrop(s.id)}" class="${i===0?'is-selected':''}">
          <i aria-hidden="true"></i><span>${title(s)}</span></a>`).join('')}
      </nav>
    </div>
  </section>`;
}

function makerOpening(){
  const tr=studioText;
  const pieces=[
    {sku:'acrylic-plaque',x:23,y:47},
    {sku:'desk-organiser',x:47,y:52},
    {sku:'gift-box',x:79,y:64},
    {sku:'name-necklace',x:47,y:80},
    {group:'decor',x:70,y:24}
  ];
  const groups=['gifts','jewellery','decor','uv','print'];
  return `<header class="maker-opening">
    ${studioNavigation('#/shop/bag',tr('Quote bag','سلّة عرض السعر'))}
    <div class="studio-shell maker-hero">
      <div class="maker-intro">
        <h1>${tr('Design your','صمّم هديتك')} <em>${tr('own gifts.','بنفسك.')}</em></h1>
        <p>${tr('Put a name on a necklace, print your artwork on acrylic or design a piece for your home. Personalise it online and request a quote in Qatar.','أضف اسماً إلى قلادة، أو اطبع رسمك على الأكريليك، أو صمّم قطعة لمنزلك. خصّص قطعتك هنا واطلب عرض سعر في قطر.')}</p>
        <div class="maker-actions">
          <a class="maker-primary" href="#/shop">${tr('Shop all products','تصفّح كل المنتجات')} <span aria-hidden="true">↗</span></a>
          <a class="maker-secondary" href="${boxPath}">${tr('Build a gift box','كوّن صندوق هدايا')}</a>
        </div>
      </div>
      <figure class="maker-feature">
        <div class="maker-image">
          <img src="shop-media/storefront-collection.webp" width="1448" height="1086" fetchpriority="high" alt="${tr('A printed acrylic plaque, fluted pen holder, gift box, name necklace and decorative arch.','لوحة أكريليك مطبوعة وحامل أقلام وصندوق هدايا وقلادة باسم وقوس للديكور.')}">
          ${pieces.map(({sku,group,x,y})=>{
            const product=sku&&shopListingForTemplate(sku);
            if(sku&&sku!=='gift-box'&&!product)return '';
            const label=sku==='gift-box'?tr('Build a gift box','كوّن صندوق هدايا'):product?studioPair(product.name):tr('Browse decor','تصفّح الديكور');
            const href=sku==='gift-box'?boxPath:product?shopDesignPath(product.sku):'#/shop/collection/'+group;
            return `<a class="maker-pin" style="--pin-x:${x}%;--pin-y:${y}%" href="${href}" aria-label="${esc(label)}"><b aria-hidden="true">+</b><span aria-hidden="true">${esc(label)}</span></a>`;
          }).join('')}
        </div>
        <figcaption>${tr('Select a piece in the photo to explore it.','اختر قطعة من الصورة لاستكشافها.')}</figcaption>
      </figure>
    </div>
    <nav class="studio-shell maker-collections" aria-label="${tr('Shop by collection','تسوّق حسب المجموعة')}">
      ${groups.map(group=>`<a href="#/shop/collection/${group}">${studioPair(ServiceQuotes.shopGroups[group])}<span aria-hidden="true">↗</span></a>`).join('')}
    </nav>
  </header>`;
}

home = function studioHome(){
  const tr=studioText;
  return `<main class="studio-home" lang="${lang}">
    ${makerOpening()}
    ${studioDirectory()}
    <section id="approach" class="studio-approach studio-sheet">
      <canvas class="ink-ribbon" aria-hidden="true"></canvas>
      <div class="studio-shell approach-body">
        <span class="studio-label">${t().navWork}</span>
        <h2 class="studio-section-heading"><span data-line>${tr('From your design','من تصميمك')}</span><em data-line>${tr('to a keepsake.','إلى قطعة تذكارية.')}</em></h2>
        <div class="approach-details"><p>${tr('Choose a piece and personalise it with your name or artwork. Preview the material and finish, save your designs to one bag and send them to us for a single quote.','اختر قطعتك وأضف اسمك أو تصميمك. عاين الخامة والتشطيب، ثم اجمع تصاميمك في سلّة واحدة وأرسلها إلينا لتحصل على عرض سعر واحد.')}</p><a class="studio-underlink" href="#/shop/bag">${tr('Open your quote bag','افتح سلّة عرض السعر')}</a></div>
      </div>
    </section>
    <section class="studio-opening maker-material" data-home-stage aria-label="${tr('Interactive material studio','استوديو الخامات التفاعلي')}">
      <div class="opening-pin">
        <h2 class="opening-title">${tr('Explore materials in 3D.','استكشف الخامات بأبعادها الثلاثة.')}</h2>
        ${studioScene('home','material-field.webp')}
        <div class="opening-signature" aria-hidden="true" inert>
          <strong>${tr('Made for you.','صُنعت لك.')}</strong>
          <a class="signature-gallery" href="#/shop">${tr('Choose your piece','اختر قطعتك')}</a>
        </div>
        <div class="opening-foot"><span>${tr('Dukaan · Qatar','دكان · قطر')}</span><a href="#/services">${tr('Explore the product studios','استكشف استوديوهات التصميم')}</a></div>
      </div>
    </section>
    <section class="studio-invitation"><div class="studio-shell"><img src="dukaan-brand.png" alt="Dukaan · دكان" loading="lazy"><div><h2 data-rise>${tr('Have a piece in mind?','هل لديك فكرة لقطعة خاصة؟')}</h2><a class="studio-action" href="#/contact">${tr('Request a custom piece','اطلب قطعة حسب رغبتك')}</a></div></div></section>
    ${footer()}
  </main>`;
};
render();
