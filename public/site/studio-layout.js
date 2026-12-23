/* Shared navigation and scene markup for Dukaan's public service worlds. */
function studioText(english, arabic) {
  return lang === 'ar' ? arabic : english;
}

const studioPair = ([english,arabic]) => studioText(english,arabic);

// The same backdrops carry a model from the gallery into its service page.
const studioPalettes = {
  '3d-printing': ['#f4ad79','#dd7959'], 'uv-printing': ['#e9ace9','#bf76c4'],
  gifts: ['#f1b5c9','#d487b0'], decor: ['#dfc39c','#b49478'],
  seo: ['#c7df91','#8cba85'], social: ['#f4b2c2','#d789a6'],
  websites: ['#b3c5ff','#8299dc'], software: ['#99dbcc','#6da8b4'],
  ai: ['#c7aff3','#957ed0'], video: ['#ffb29b','#d17e77']
};

function studioBackdrop(id) {
  const [paper,shade]=studioPalettes[id];
  return `--world-paper:${paper};--world-shade:${shade}`;
}

function studioHomeLink(className) {
  return `<a class="${className}" href="#/" aria-label="${studioText('Dukaan home', 'صفحة دكان الرئيسية')}">
    <img class="dukaan-signature" src="brand/dukaan-header.svg?v=755fc97a2fc8" width="472" height="286" alt="">
  </a>`;
}

function studioNavigation(projectHref='#/contact',projectLabel=t().navContact,search='') {
  const labels = t();
  return `<nav class="studio-nav" aria-label="${studioText('Main navigation', 'التنقل الرئيسي')}">
    ${studioHomeLink('studio-wordmark')}${search}
    <div class="studio-nav-actions">${search?'':`<a class="shop-nav-link" href="#/shop">${studioText('Shop','المتجر')}</a>`}
      <button type="button" class="studio-lang" id="language" lang="${lang === 'ar' ? 'en' : 'ar'}">${studioText('العربية','English')}</button>
      <a class="studio-project" href="${projectHref}" aria-label="${projectLabel}">${projectHref==='#/shop/bag'?`<span class="bag-full-label">${projectLabel}</span><span class="bag-short-label">${studioText('Bag','السلّة')}</span><span data-shop-badge></span>`:projectLabel}</a>
      <details class="studio-menu">
        <summary><i aria-hidden="true"></i><span>${studioText('Menu','القائمة')}</span></summary>
        <div class="studio-menu-links">
          <a href="#/">${studioText('Home','الرئيسية')}</a>
          <a href="#/shop">${studioText('Shop all products','تصفّح كل المنتجات')}</a>
          ${collectionOpen('print')?`<a href="#/service/3d-printing/model">${studioText('3D print builder','مصمّم الطباعة ثلاثية الأبعاد')}</a>`:''}
          <a href="#/shop/build-a-box">${studioText('Build a gift box','كوّن صندوق هدايا')}${collectionOpen('gifts')?'':availabilityBadge()}</a>
          <a href="#/services">${labels.navServices}</a>
          <a href="#/shop/collection/decor">${studioText('Personalised decor','ديكور حسب الطلب')}${collectionOpen('decor')?'':availabilityBadge()}</a>
          <a href="#/shop/bag">${studioText('Quote bag','سلّة عرض السعر')}</a><a href="#/approach">${labels.navWork}</a>
          <a href="#/builder">${labels.navCreate}${collectionOpen('gifts')?'':availabilityBadge()}</a>
          <a href="#/jewellery">${studioText('Design a name necklace','صمّم قلادة باسمك')}${collectionOpen('jewellery')&&!shopListing('name-necklace')?.comingSoon?'':availabilityBadge()}</a>
          <a href="#/contact">${labels.navContact}</a>
          <a href="/en/guides" hreflang="en">${studioText('3D printing guides','أدلة الطباعة بالإنجليزية')}</a>
          <a href="#/partners">${studioText('Partner account','حساب الشريك')}</a>
          <a href="#/admin">${studioText('Team workspace','مساحة الفريق')}</a>
        </div>
      </details>
    </div>
  </nav>`;
}

function studioScene(kind, poster) {
  const home = kind === 'home';
  const hint = home
    ? studioText('Tap or flick a piece. Scroll to assemble.', 'المس القطع أو اسحبها لرميها. مرّر للتجميع.')
    : studioText('Drag to rotate.', 'اسحب لتدوير المجسم.');
  return `<div class="studio-scene ${home ? 'studio-field' : 'studio-specimen'}" data-scene="${kind}"
      role="group" aria-label="${home ? studioText('Interactive studio sculpture','مجسم دكان التفاعلي') : studioText('Interactive service model','نموذج الخدمة التفاعلي')}">
    <div class="studio-surface" data-surface>
      ${poster ? `<img class="studio-poster" src="${poster}" alt="" decoding="async">` : ''}
    </div>
    <div class="scene-tools">
      <span class="scene-instruction"><i aria-hidden="true"></i><span data-scene-hint>${hint}</span></span>
      <button type="button" class="scene-pause" data-motion-toggle hidden></button>
    </div>
  </div>`;
}

function studioServiceHero(service) {
  const world = worlds[service.id];
  const arabic = lang === 'ar';
  const tool = service.id==='uv-printing' ? `<a class="specimen-link" href="${uvPath('acrylic-plaque')}">${studioText('Design a UV print','صمّم قطعة مطبوعة بتقنية UV')}</a>`
    : service.id==='3d-printing' ? `<a class="specimen-link" id="view-model-link" href="#/service/3d-printing/model">${studioText('Open the 3D print builder','افتح مصمّم الطباعة ثلاثية الأبعاد')}</a>`
    : service.id==='decor' ? `<a class="specimen-link" href="#/shop/collection/decor">${studioText('Customise a decor piece','خصّص قطعة ديكور')}</a>` : '';
  return `<header class="service-stage" data-service-stage>
    <div class="service-sticky">
      ${studioNavigation()}
      <div class="specimen-layout">
        <div class="specimen-copy">
          <a class="specimen-back" href="#/services">${t().back}</a>
          <div class="specimen-category">${world[arabic ? 3 : 2]}</div>
          <h1>${title(service)}</h1>
          <p>${description(service)}</p>
          <div class="specimen-actions">${tool}<a class="service-quote-link" href="#/contact/${service.id}">${t().navContact} <span aria-hidden="true">↗</span></a></div>
          ${workspaceNavigation([['detail-explorer','Explore','استكشف'],['service-brief','Brief','تفاصيل الطلب'],['service-pricing','Pricing','الأسعار'],['service-faq','FAQ','الأسئلة الشائعة']])}
        </div>
        <div class="specimen-display" style="${studioBackdrop(service.id)}">
          ${studioScene(service.id, `objects/${service.id}.webp`)}
          <div class="layer-console" data-layer-console>
            <div class="layer-heading"><label for="specimen-layers">${studioText('Layer separation','تباعد الطبقات')}</label>
              <button type="button" class="layer-sync" data-layer-sync hidden>${studioText('Follow scroll','مزامنة مع التمرير')}</button>
              <output for="specimen-layers" data-layer-value>${studioText('Assembled','مُجمَّع')}</output></div>
            <input type="range" id="specimen-layers" data-model-layers min="0" max="100" value="0" step="1" disabled>
          </div>
        </div>
      </div>
    </div>
  </header>`;
}
