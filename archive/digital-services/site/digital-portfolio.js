const digitalSampleState = new Map();
const portfolioLabel = () => studioText('Digital portfolio','معرض الأعمال الرقمية');
const projectText = pair => studioText(...pair);
const projectPath = (id,project) => '#/portfolio/' + id + '/' + project.slug;
const projectEnquiryPath = (id,project) => '#/contact/' + id + '/' + project.slug;

function portfolioState(id,project) {
  const key = projectPath(id,project);
  if (!digitalSampleState.has(key)) {
    const initial = {index:0,time:0};
    if (project.slug==='courtyard-house') initial.stay = newCourtyardStay();
    digitalSampleState.set(key,initial);
  }
  return digitalSampleState.get(key);
}

function digitalReference(id, project) {
  return {kind:'portfolio',serviceCode:id,referenceCode:project.slug,reference:projectText(project.name)};
}

function digitalReferenceSummary(id, project) {
  return `<div class="draft-summary" id="draft-summary"><strong>${studioText('Portfolio reference','المشروع المرجعي')}</strong>
    <p>${projectText(digitalCategories[id])} · ${projectText(project.name)}</p>
    <a class="textlink" href="${projectPath(id,project)}">${studioText('Revisit the example','اعرض المثال مجدداً')}</a></div>`;
}

function digitalCover(id, project, eager = false) {
  const tr = studioText, lines = project.coverLines;
  const photo = project.cover ? `<img src="portfolio/${project.cover}.webp" ${eager?'fetchpriority="high"':'loading="lazy"'} alt="">` : '';
  let artwork;
  switch (id) {
    case 'websites':
      artwork = `<span class="pf-cover-mast">${projectText(project.name)}</span><span class="pf-cover-imprint">${projectText(project.imprint)}</span>`;
      break;
    case 'social':
      artwork = `<span class="pf-cover-coffee">${projectText(lines[0])}<i>${projectText(lines[1])}</i></span>`;
      break;
    case 'video':
      artwork = `<span class="pf-film-name">${projectText(project.name)}</span><span class="pf-film-time">${tr('0:09','٠:٠٩')}</span>`;
      break;
    case 'seo':
      artwork = `<span class="pf-search-type">${projectText(lines[0])}<i>${projectText(lines[1])}</i></span>
        <span class="pf-query-line"><i></i>${projectText(project.states[0].query)}</span>`;
      break;
    case 'software':
      artwork = `<span class="pf-ticket"><span>${projectText(project.recordLabel)}</span><b>${projectText(lines[0])}<em>${projectText(lines[1])}</em></b><small>${projectText(project.recordStatus)}</small></span>`;
      break;
    case 'ai':
      artwork = project.slug==='catalogue-studio'
        ? `<span class="pf-catalogue-sheet"><small>${tr('Material notes','ملاحظات الخامة')}</small><b>${tr('Linen','كتّان')}</b><span>${projectText(project.states[0].query)}</span></span>`
        : '<span class="pf-dialogue"><span lang="ar" dir="rtl">مرحباً<span aria-hidden="true">.</span></span><i lang="en" dir="ltr">Hello.</i></span>';
      break;
  }
  return `<div class="pf-cover pf-cover-${id} pf-cover-${project.slug}" aria-hidden="true">${photo}${artwork}</div>`;
}

function digitalServiceFeature(id) {
  return `<section class="pf-service-feature pf-tone-${id}" aria-labelledby="service-project-title">
    <div class="studio-shell"><div class="pf-service-heading"><div><p class="pf-kicker">${projectText(digitalCategories[id])}</p>
    <h2 id="service-project-title">${studioText('Concept projects','مشاريع تجريبية')}</h2></div>
    <a class="pf-text-link" href="#/portfolio">${portfolioLabel()}</a></div>
    <div class="pf-service-pair">${digitalProjects[id].map(project=>digitalCard(id,project)).join('')}</div></div></section>`;
}

function digitalCard(id, project) {
  const label = 'project-' + project.slug;
  return `<article class="pf-card"><a href="${projectPath(id,project)}" aria-labelledby="${label}">
    ${digitalCover(id,project)}<span class="pf-card-category">${projectText(digitalCategories[id])}</span>
    <h3 id="${label}">${projectText(project.name)}</h3><p>${projectText(project.summary)}</p>
  </a></article>`;
}

function digitalGallery(filter) {
  const tr = studioText, feature = digitalProjects.websites[0], ids = Object.keys(digitalProjects);
  const shown = filter==='all' ? ids : [filter];
  const filters = [['all',tr('All projects','كل المشاريع')],...ids.map(id=>[id,projectText(digitalCategories[id])])];
  return `<main class="pf-page" data-portfolio="gallery">
    <header class="pf-mast">${studioNavigation()}
      <div class="studio-shell pf-opening"><div class="pf-intro">
        <a class="pf-breadcrumb" href="#/services">${t().back}</a>
        <h1>${tr('Digital','معرض الأعمال')} <em>${tr('portfolio.','الرقمية.')}</em></h1>
        <p>${tr('Explore 12 studio concepts for Qatar. Choose a guesthouse room, follow a camera kit on loan, or watch a fragrance film.','استكشف ١٢ مشروعاً تجريبياً من دكان لقطر. اختر غرفة في بيت ضيافة، وتتبّع إعارة حقيبة تصوير، أو شاهد فيلماً قصيراً عن عطر.')}</p>
        <a class="pf-button" href="#/portfolio/all" data-work-browse>${tr('Browse projects','تصفّح المشاريع')}</a>
      </div><a class="pf-feature" href="${projectPath('websites',feature)}" aria-label="${tr('Explore Courtyard House','استكشف مشروع بيت الفناء')}">
        ${digitalCover('websites',feature,true)}
        <span class="pf-feature-caption"><span>${tr('Featured concept','المشروع المختار')}</span><strong>${projectText(feature.name)}</strong></span>
      </a></div>
    </header>
    <section class="pf-index" id="portfolio-projects" tabindex="-1">
      <div class="studio-shell"><div class="pf-index-heading"><h2>${tr('The projects','المشاريع')}</h2>
        <p>${tr('Filter by service to find a starting point for your brief.','اختر الخدمة لتجد مثالاً يساعدك على صياغة فكرة مشروعك.')}</p></div>
        <nav class="pf-filter" aria-label="${tr('Filter projects by service','تصفية المشاريع حسب الخدمة')}">
          ${filters.map(([key,label])=>`<a href="#/portfolio/${key}" ${filter===key?'aria-current="page"':''}>${label}</a>`).join('')}
        </nav>
        <div class="pf-grid">${shown.flatMap(id=>digitalProjects[id].map(project=>digitalCard(id,project))).join('')}</div>
      </div>
    </section>${footer()}</main>`;
}

function digitalSampleArt(id, p, index) {
  const state = p.states[index], tr = studioText;
  const title = projectText(state.title), body = projectText(state.body);
  switch (id) {
    case 'websites':
      if (p.slug==='courtyard-house') return courtyardArt(p,index,portfolioState(id,p).stay);
      return `<div class="pf-object"><img src="portfolio/${state.image}.webp" alt="${projectText(state.alt)}" width="960" height="480">
        <div class="pf-object-copy"><h3>${title}</h3><p>${body}</p><dl><div><dt>${tr('Material','الخامة')}</dt><dd>${projectText(state.material)}</dd></div>
        <div><dt>${tr('Size','المقاس')}</dt><dd>${projectText(state.size)}</dd></div></dl></div></div>`;
    case 'social':
      return `<div class="pf-post-demo pf-post-${index}"><img src="portfolio/${p.cover}.webp" width="1040" height="693" alt="${projectText(p.alt)}">
        <div class="pf-post-copy"><small>${projectText(p.name)}</small><h3>${title}</h3></div></div><p class="pf-sample-note">${body}</p>`;
    case 'seo':
      return `<div class="pf-result-demo"><span class="pf-interface-label">${tr('Illustrative search result','مثال لنتيجة بحث')}</span>
        <div class="pf-input-example"><i aria-hidden="true"></i><b>${projectText(state.query)}</b></div>
        <div class="pf-result"><small dir="ltr">${p.domain} / ${state.path}</small><h3>${title}</h3><p>${body}</p></div></div>`;
    case 'software':
      return `<div class="pf-board-demo"><span class="pf-interface-label">${projectText(p.recordLabel)}</span>
        <strong class="pf-board-name">${projectText(p.recordName)}</strong>
        <div class="pf-board-lane"><span>${projectText(state.tab)}</span><span>${projectText(state.owner)}</span></div>
        <div class="pf-task"><h3>${title}</h3><p>${body}</p></div></div>`;
    case 'ai':
      return `<div class="pf-assist-demo"><span class="pf-interface-label">${projectText(p.inputLabel)}</span>
        <p class="pf-question">${projectText(state.query)}</p><div class="pf-answer">
          <span>${projectText(p.draftLabel)}</span><h3>${title}</h3><p>${body}</p></div></div>`;
    case 'video':
      return `<div class="pf-movie"><video controls playsinline preload="metadata" width="960" height="480"
        poster="portfolio/${p.stills}-${index+1}.webp" aria-label="${projectText(p.name)} · ${tr('Nine-second silent film','فيلم صامت من تسع ثوانٍ')}">
        <track kind="captions" srclang="${lang}" label="${tr('English','العربية')}" src="portfolio/${p.slug}-${lang}.vtt">
        </video><a class="pf-video-file" href="portfolio/${p.slug}.mp4">${tr('Open the film file','افتح ملف الفيلم')}</a></div>
        <p class="pf-sample-note" data-shot-description>${body}</p>`;
  }
}

function digitalCase(id, p) {
  const tr = studioText, index = portfolioState(id,p).index;
  return `<main class="pf-page pf-case pf-tone-${id} pf-case-${p.slug}" data-portfolio="${id}" data-project="${p.slug}">
    <header class="pf-case-header">${studioNavigation(projectEnquiryPath(id,p),tr('Enquire','استفسر'))}
      <div class="studio-shell"><a class="pf-breadcrumb" href="#/portfolio/${id}">${portfolioLabel()}</a>
        <div class="pf-case-opening"><div><p class="pf-kicker">${tr('Concept project','مشروع تجريبي')} · ${projectText(digitalCategories[id])}</p>
          <h1>${projectText(p.name)}</h1><p class="pf-deck">${projectText(p.summary)}</p>
          <a class="pf-button" href="${projectEnquiryPath(id,p)}">${tr('Discuss a similar project','استفسر عن مشروع مشابه')}</a>
        </div><section class="pf-demo" aria-labelledby="project-sample"><h2 id="project-sample">${projectText(p.sample)}</h2>
          <div class="pf-switch" role="group" aria-label="${projectText(p.sample)}">
            ${p.states.map((state,n)=>`<button type="button" data-sample="${n}" aria-controls="portfolio-sample-preview" aria-pressed="${n===index}">${projectText(state.tab)}</button>`).join('')}
          </div><div class="pf-demo-art" id="portfolio-sample-preview" data-sample-art>${digitalSampleArt(id,p,index)}</div>
          <span class="gift-sr" role="status" data-sample-status></span>
        </section></div></div>
    </header>
    <section class="pf-story"><div class="studio-shell pf-story-grid">
      <div><h2>${tr('The brief','فكرة المشروع')}</h2><p>${projectText(p.brief)}</p></div>
      <div><h2>${tr('The approach','طريقة التنفيذ')}</h2><p>${projectText(p.approach)}</p></div>
      <div><h2>${tr('Project deliverables','مخرجات المشروع')}</h2><ul>${p.deliverables.map(item=>`<li>${projectText(item)}</li>`).join('')}</ul></div>
    </div></section>
    <nav class="pf-case-links studio-shell" aria-label="${tr('More about this work','المزيد عن هذا العمل')}">
      <a class="pf-text-link" href="#/service/${id}">${tr('Explore the service','استكشف الخدمة')}</a>
      ${digitalProjects[id].filter(other=>other!==p).map(other=>`<a class="pf-text-link" href="${projectPath(id,other)}">${tr('Also in this service','من أعمال هذه الخدمة')} · ${projectText(other.name)}</a>`).join('')}
      <a class="pf-text-link" href="#/portfolio/all">${tr('All projects','كل المشاريع')}</a></nav>${footer()}</main>`;
}

function digitalPortfolioPage(service, slug) {
  const project = digitalProjectFor(service,slug);
  if (project) return digitalCase(service,project);
  if (!slug && (!service || service==='all' || Object.hasOwn(digitalProjects,service))) return digitalGallery(service || 'all');
  return `<main class="pf-page" data-portfolio="missing"><header class="pf-mast">${studioNavigation()}
    <div class="studio-shell pf-not-found"><h1>${studioText('Project unavailable','المشروع غير متاح')}</h1>
    <a class="pf-button" href="#/portfolio/all">${studioText('Browse all projects','تصفّح كل المشاريع')}</a></div></header>${footer()}</main>`;
}

function bindDigitalPortfolio(root, filter) {
  const id = root.dataset.portfolio, project = digitalProjectFor(id,root.dataset.project);
  const controller = new AbortController(), {signal} = controller;
  const originalTitle = document.title, meta = document.querySelector('meta[name="description"]'), originalDescription = meta.content;
  document.title = (project ? projectText(project.name) + ' | ' : '') + portfolioLabel() + ' | ' + studioText('Dukaan','دكان');
  meta.content = project ? projectText(project.summary) : studioText('Explore Dukaan’s digital concept projects in Qatar.','تصفّح مشاريع دكان الرقمية التجريبية في قطر.');
  const menu = root.querySelector('.studio-menu');
  root.addEventListener('keydown',event=>{
    if (event.key==='Escape' && menu.open) {menu.open=false;menu.querySelector('summary').focus();}
  },{signal});
  document.addEventListener('pointerdown',event=>{if (menu.open && !menu.contains(event.target)) menu.open=false;},{signal});
  if (id==='gallery') {
    const index = root.querySelector('#portfolio-projects');
    const cover=root.querySelector('.pf-feature .pf-cover');
    if (matchMedia('(hover:hover) and (pointer:fine) and (prefers-reduced-motion:no-preference)').matches) {
      cover.addEventListener('pointermove',event=>{
        const rect=cover.getBoundingClientRect();
        cover.style.setProperty('--pf-look-x',((event.clientX-rect.left)/rect.width-.5)*11+'px');
        cover.style.setProperty('--pf-look-y',((event.clientY-rect.top)/rect.height-.5)*9+'px');
      },{passive:true,signal});
      cover.addEventListener('pointerleave',()=>{cover.style.removeProperty('--pf-look-x');cover.style.removeProperty('--pf-look-y');},{signal});
    }
    if (filter) requestAnimationFrame(()=>{
      if (signal.aborted) return;
      index.scrollIntoView({behavior:'instant',block:'start'});
      root.querySelector('.pf-filter [aria-current]')?.focus({preventScroll:true});
    });
    root.querySelector('[data-work-browse]').addEventListener('click',event=>{
      if (location.hash==='#/portfolio/all' && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey) {
        event.preventDefault(); index.scrollIntoView({behavior:'instant'}); index.focus({preventScroll:true});
      }
    },{signal});
  }
  if (project) {
    const state = portfolioState(id,project);
    const art = root.querySelector('[data-sample-art]'), buttons = [...root.querySelectorAll('[data-sample]')];
    const announce = text => { root.querySelector('[data-sample-status]').textContent = text; };
    const video = art.querySelector('video');
    function select(n) {
      state.index = n;
      for (const [i,button] of buttons.entries()) button.setAttribute('aria-pressed',String(i===n));
      if (video) art.querySelector('[data-shot-description]').textContent = projectText(project.states[n].body);
      else art.innerHTML = digitalSampleArt(id,project,n);
    }
    if (state.stay) bindCourtyard(art,state.stay,select,announce,signal);
    let pendingSeek = state.time;
    function seek(time) {
      pendingSeek=time;
      state.time=time;
      if (video.readyState>=1) {
        if (Math.abs(video.currentTime-time)>.015) video.currentTime=time;
        else pendingSeek=null;
      }
    }
    if (video) {
      const file=root.querySelector('.pf-video-file').href;
      let clipURL;
      // The complete nine-second clip can seek even on hosts that deliver the file
      // without HTTP byte ranges. The direct media link also supports ordinary playback.
      async function loadFilm() {
        try {
          const response=await fetch(file,{signal});
          if (!response.ok) throw new Error('Film unavailable');
          const clip=await response.blob();
          if (signal.aborted) return;
          clipURL=URL.createObjectURL(clip);
          video.src=clipURL;
        } catch {
          if (!signal.aborted) video.src=file;
        }
      }
      video.addEventListener('error',()=>{if (clipURL && video.src===clipURL) video.src=file;},{signal});
      video.addEventListener('loadedmetadata',()=>{if (pendingSeek!==null) seek(pendingSeek);},{signal});
      function syncShot() {
        if (pendingSeek!==null && Math.abs(video.currentTime-pendingSeek)>.08) return;
        pendingSeek=null;
        state.time=video.currentTime;
        const shot = Math.min(2,Math.floor((state.time+.001)/3));
        if (shot!==state.index) select(shot);
      }
      video.addEventListener('timeupdate',syncShot,{signal});
      video.addEventListener('seeked',syncShot,{signal});
      signal.addEventListener('abort',()=>{
        video.pause();video.removeAttribute('src');video.load();
        if (clipURL) URL.revokeObjectURL(clipURL);
      },{once:true});
      loadFilm();
    }
    buttons.forEach((button,n)=>button.addEventListener('click',()=>{
      select(n);
      announce(projectText(project.states[n].title)+' '+projectText(project.states[n].body));
      if (video) {
        seek(n*3);
        video.poster='portfolio/'+project.stills+'-'+(n+1)+'.webp';
      }
    },{signal}));
  }
  return ()=>{controller.abort();document.title=originalTitle;meta.content=originalDescription;};
}
