/* Shared navigation and scene markup for Dukaan's public service worlds. */
function studioText(english, arabic) {
  return lang === 'ar' ? arabic : english;
}

function studioNavigation() {
  const labels = t();
  return `<nav class="studio-nav" aria-label="${studioText('Main navigation', 'التنقل الرئيسي')}">
    <a class="studio-wordmark" href="#/" aria-label="${studioText('Dukaan home', 'صفحة دكان الرئيسية')}">
      <span lang="en">Dukaan</span><span lang="ar">دكان</span>
    </a>
    <div class="studio-nav-actions">
      <button type="button" class="studio-lang" id="language" lang="${lang === 'ar' ? 'en' : 'ar'}">${studioText('العربية','English')}</button>
      <a class="studio-project" href="#/contact">${labels.navContact}</a>
      <details class="studio-menu">
        <summary><i aria-hidden="true"></i><span>${studioText('Menu','القائمة')}</span></summary>
        <div class="studio-menu-links">
          <a href="#/">${studioText('Home','الرئيسية')}</a>
          <a href="#/services">${labels.navServices}</a>
          <a href="#/approach">${labels.navWork}</a>
          <a href="#/builder">${labels.navCreate}</a>
          <a href="#/contact">${labels.navContact}</a>
          <a href="#/admin">${studioText('Team workspace','مساحة الفريق')}</a>
        </div>
      </details>
    </div>
  </nav>`;
}

function studioScene(kind, poster) {
  const home = kind === 'home';
  const hint = home
    ? studioText('Drag a piece. Scroll to assemble.', 'اسحب قطعة، ومرّر لتجميع الشكل.')
    : studioText('Drag to rotate. Scroll to see the layers.', 'اسحب للتدوير، ومرّر لاستكشاف الطبقات.');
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
  const tool = service.id === 'gifts'
    ? `<a class="specimen-link" href="#/builder">${t().build}</a>`
    : service.id === '3d-printing'
      ? `<button class="specimen-link" type="button" id="view-model-link">${studioText('Preview your model','عاين نموذجك')}</button>`
      : '';
  return `<header class="service-stage" data-service-stage>
    <div class="service-sticky">
      ${studioNavigation()}
      <div class="specimen-layout">
        <div class="specimen-copy">
          <a class="specimen-back" href="#/services">${t().back}</a>
          <div class="specimen-category">${world[arabic ? 3 : 2]}</div>
          <h1>${title(service)}</h1>
          <p>${description(service)}</p>
          <div class="specimen-actions"><a class="studio-action" href="#/contact/${service.id}">${t().navContact}</a>${tool}</div>
        </div>
        ${studioScene(service.id, world[1])}
      </div>
    </div>
  </header>`;
}
