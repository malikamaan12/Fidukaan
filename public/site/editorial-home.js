/* The home routes share one document, including direct links to Services and Our approach. */
const studioIndexPhotos = {
  '3d-printing': 'world-print.png', 'uv-printing': 'world-uv.png',
  gifts: 'products/gift-box.png', decor: 'products/acrylic.png',
  seo: 'world-digital.png', social: 'world-uv.png', websites: 'world-digital.png',
  software: 'studio-atmosphere.png', ai: 'studio-atmosphere.png', video: 'world-video.png'
};

function studioDirectory() {
  const first = services[0];
  return `<section id="services" class="studio-directory studio-sheet">
    <div class="studio-shell">
      <h2 class="studio-section-heading" data-rise>${studioText('Find your world.', 'اكتشف عالمك.')}</h2>
      <div class="directory-body">
        <div class="directory-preview" aria-hidden="true">
          <div class="directory-images">${services.map((s, i) => `<img src="${studioIndexPhotos[s.id]}" data-preview="${s.id}" class="${i === 0 ? 'is-current' : ''}" alt="" loading="lazy" decoding="async">`).join('')}</div>
          <div class="directory-caption"><strong data-preview-title>${title(first)}</strong><span data-preview-tag>${tags(first)[0]}</span></div>
        </div>
        <div class="directory-list">${services.map(s => `<a href="#/service/${s.id}" data-world="${s.id}" data-tag="${tags(s)[0]}"><span>${title(s)}</span><i aria-hidden="true">+</i></a>`).join('')}</div>
      </div>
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
        <div class="opening-signature" aria-hidden="true">
          <span>${text('Dukaan Studio, Qatar','استوديو دكان، قطر')}</span>
          <strong>${text('Made for you.', 'صُنعت لك.')}</strong>
        </div>
        <div class="opening-foot"><span>${text('Doha, Qatar','الدوحة، قطر')}</span><a href="#/services">${text('Explore services', 'استكشف الخدمات')}</a></div>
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
        <div class="studio-pair">
          <a class="studio-project-card" href="#/builder"><div><img src="products/gift-box.png" alt="${text('Illustrative personalised gift box','صندوق هدية توضيحي قابل للتخصيص')}" loading="lazy"></div><h3>${t().navCreate}</h3><p>${text('Place your artwork and preview the finish.', 'أضف تصميمك وعاين شكل الهدية.')}</p></a>
          <a class="studio-project-card" href="#/service/3d-printing/model"><div><img src="world-print.png" alt="" loading="lazy"></div><h3>${text('Preview a 3D print','عاين طباعة ثلاثية الأبعاد')}</h3><p>${text('Rotate your model and choose a material.', 'أدر نموذجك واختر الخامة.')}</p></a>
        </div>
      </div>
    </section>
    <section class="studio-invitation"><div class="studio-shell"><img src="dukaan-brand.png" alt="Dukaan · دكان" loading="lazy"><div><h2 data-rise>${text('What will we make?', 'ماذا نصنع معاً؟')}</h2><a class="studio-action" href="#/contact">${t().start}</a></div></div></section>
    ${footer()}
  </main>`;
};
render();
