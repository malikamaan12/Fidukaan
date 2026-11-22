/* The home routes share one document, including direct links to Services and Our approach. */
function studioDirectory() {
  const first=services[0], text=studioText, ar=lang==='ar';
  return `<section id="services" class="studio-directory studio-sheet" data-world-gallery>
    <div class="studio-shell">
      <div class="gallery-heading">
        <h2 class="studio-section-heading" data-rise>${text('Find your world.', 'اكتشف عالمك.')}</h2>
        <div class="gallery-controls" data-gallery-controls hidden>
          <button type="button" data-step="-1" aria-controls="world-on-view">${text('Previous','السابق')}</button>
          <span class="gallery-count" aria-hidden="true"><b data-gallery-position>${ar?'٠١':'01'}</b><i>/</i>${ar?'١٠':'10'}</span>
          <button type="button" data-step="1" aria-controls="world-on-view">${text('Next','التالي')}</button>
        </div>
      </div>
      <article class="gallery-card" id="world-on-view" data-gallery-card style="${studioBackdrop(first.id)}">
        <div class="gallery-copy">
          <span class="gallery-category" data-gallery-category>${worlds[first.id][ar?3:2]}</span>
          <h3 data-gallery-title>${title(first)}</h3>
          <p data-gallery-description>${description(first)}</p>
          <a class="studio-action gallery-open" data-gallery-open href="#/service/${first.id}">${text('Explore service','استكشف الخدمة')}</a>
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
      <nav class="world-index" aria-label="${text('All services','جميع الخدمات')}">
        ${services.map((s,i)=>`<a href="#/service/${s.id}" data-world="${s.id}"
          data-category="${esc(worlds[s.id][ar?3:2])}" data-description="${esc(description(s))}"
          style="${studioBackdrop(s.id)}" class="${i===0?'is-selected':''}">
          <i aria-hidden="true"></i><span>${title(s)}</span></a>`).join('')}
      </nav>
      <a class="studio-underlink pf-home-link" href="#/portfolio">${text('Explore the digital portfolio','استكشف معرض الأعمال الرقمية')}</a>
    </div>
  </section>`;
}

home = function studioHome() {
  const text = studioText;
  return `<main class="studio-home" lang="${lang}">
    <header class="studio-opening" data-home-stage>
      <div class="opening-pin">
        ${studioNavigation()}
        <h1 class="opening-title">${text('Digital experiences and objects made for you in Qatar.', 'تجارب رقمية وقطع نصنعها لك في قطر.')}</h1>
        ${studioScene('home', 'material-field.webp')}
        <div class="opening-signature" aria-hidden="true" inert>
          <span>${text('Dukaan Studio, Qatar','استوديو دكان، قطر')}</span>
          <strong>${text('Made for you.', 'صُنعت لك.')}</strong>
          <a class="signature-gallery" href="#/services">${text('Enter the service gallery','ادخل معرض الخدمات')}</a>
        </div>
        <div class="opening-foot"><span>${text('Doha, Qatar','الدوحة، قطر')}</span><a href="#/services">${text('Explore the service gallery', 'استكشف معرض الخدمات')}</a></div>
      </div>
    </header>
    <section id="approach" class="studio-approach studio-sheet">
      <canvas class="ink-ribbon" aria-hidden="true"></canvas>
      <div class="studio-shell approach-body">
        <span class="studio-label">${t().navWork}</span>
        <h2 class="studio-section-heading"><span data-line>${text('From a sketch', 'من رسم أولي')}</span><em data-line>${text('to a keepsake.', 'إلى قطعة باقية.')}</em></h2>
        <div class="approach-details"><p>${text('Show us the idea. Together we choose the material, build a preview and work out what it takes to make it.', 'شاركنا فكرتك. نختار معك الخامة، ونبني معاينة، ثم نحدد ما يلزم لتنفيذها.')}</p><a class="studio-underlink" href="#/contact">${t().start}</a></div>
      </div>
    </section>
    ${studioDirectory()}
    <section class="open-studios studio-sheet">
      <div class="studio-shell"><h2 class="studio-section-heading" data-rise>${text('Try the studios.', 'جرّب أدوات دكان.')}</h2>
        <div class="studio-tools-grid">
          <a class="studio-project-card" href="#/builder"><div><img src="products/gift-box.png" alt="${text('Illustrative personalised gift box','صندوق هدية توضيحي قابل للتخصيص')}" loading="lazy"></div><h3>${t().navCreate}</h3><p>${text('Place your artwork and preview the finish.', 'أضف تصميمك وعاين شكل الهدية.')}</p></a>
          <a class="studio-project-card" href="#/jewellery/camera"><div><img src="products/name-necklace.webp" alt="${text('Gold-tone Noor name necklace','قلادة بلون ذهبي تحمل اسم نور')}" loading="lazy"></div><h3>${text('Design a name necklace','صمّم قلادة باسمك')}</h3><p>${text('Try your English or Arabic name necklace on live with your camera, or use a photo.','جرّب قلادة باسمك العربي أو الإنجليزي مباشرة بالكاميرا أو على صورة.')}</p></a>
          <a class="studio-project-card" href="#/service/3d-printing/model"><div><img src="world-print.png" alt="" loading="lazy"></div><h3>${text('Design a 3D print','صمّم قطعة ثلاثية الأبعاد')}</h3><p>${text('Create a custom piece or upload your model.', 'صمّم قطعة مخصّصة أو ارفع نموذجك.')}</p></a>
        </div>
      </div>
    </section>
    <section class="studio-invitation"><div class="studio-shell"><img src="dukaan-brand.png" alt="Dukaan · دكان" loading="lazy"><div><h2 data-rise>${text('What will we make?', 'ماذا نصنع معاً؟')}</h2><a class="studio-action" href="#/contact">${t().start}</a></div></div></section>
    ${footer()}
  </main>`;
};
render();
