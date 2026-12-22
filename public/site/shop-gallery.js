let shopGallerySelection = null;
let shadowChoice='falcon',shadowRoom='home';
const lampUses=[
  ['home','Home','المنزل','Single wall light','إضاءة لحائط واحد'],
  ['venue','Reception','الاستقبال','Matched lights for a larger space','مجموعة متناسقة لمساحة أوسع'],
  ['custom','Custom','تصميم خاص','A name, logo or your own artwork','اسم أو شعار أو رسم خاص']
];
try{
  const [design,space]=JSON.parse(sessionStorage.getItem('dukaan-shadow')||'[]');
  if(['falcon','skyline','palm','moon'].includes(design))shadowChoice=design;
  if(lampUses.some(row=>row[0]===space))shadowRoom=space;
}catch{}
function shadowOptions(p){
  if(p.sku!==ServiceQuotes.shadowSku||p.comingSoon)return '';
  const ar=lang==='ar',t=studioText;
  const choices=(items,current,key)=>items.map(([id,en,arabic])=>`<button type="button" data-shadow-${key}="${id}" aria-pressed="${current===id}">${ar?arabic:en}</button>`).join('');
  return `<div class="shadow-pick">
    <fieldset><legend>${t('Shadow design','تصميم الظل')}</legend>${choices(ServiceQuotes.shadowDesigns,shadowChoice,'design')}</fieldset>
    <p data-shadow-copy aria-live="polite"></p>
    <fieldset><legend>${t('Where will it go?','أين ستضعه؟')}</legend>${choices(lampUses,shadowRoom,'use')}</fieldset>
    <p data-shadow-room></p><small>${t('Concept previews. We confirm the pattern, lighting and mounting with your quote.','تصاميم توضيحية. نؤكد النقش والإضاءة والتثبيت مع عرض السعر.')}</small></div>`;
}
function lampRequest(p){
  if(p?.sku!==ServiceQuotes.shadowSku)return '';
  const d=ServiceQuotes.shadowDesigns.find(r=>r[0]===shadowChoice),r=lampUses.find(x=>x[0]===shadowRoom);
  return [studioText(d[1],d[2]),studioText(r[1],r[2]),studioText(r[3],r[4])].join(' · ');
}

// Each diagram is calculated from the saved dimensions and colour choices.
function printGuide(product){
  const d=product.printDetails;if(!d||product.comingSoon||!ServiceQuotes.catalogueCollections(product).includes('print'))return null;
  const t=studioText,[w,depth,h]=d.size,scale=Math.min(600/(w+depth),402/(h+.4*(w+depth)));
  const project=(x,y,z)=>[500+scale*(x-y-(w-depth)/2),428+scale*(.4*(x+y-(w+depth)/2)-z+h/2)];
  const a=project(0,0,0),b=project(w,0,0),c=project(w,depth,0),e=project(0,depth,0);
  const top=p=>[p[0],p[1]-scale*h],face=(points,colour)=>`<polygon points="${points.join(' ')}" stroke="#344aae" stroke-width="2" fill="${colour}"/>`;
  const text=(x,y,s,size=35)=>`<text x="${x}" y="${y}" text-anchor="middle" font-size="${size}" font-family="Arial,sans-serif" fill="#161b34">${esc(s)}</text>`;
  const colours=d.colours.slice(0,8);
  const swatches=colours.map((v,i)=>`<circle cx="${500+(i-(colours.length-1)/2)*94}" cy="828" r="34" stroke="#15182d" stroke-opacity=".18" fill="${/^#[a-f0-9]{6}$/i.test(v.hex)?v.hex:'#eee'}"/>`).join('');
  const heading=t('Standard size','المقاس القياسي'),units=t('mm','مم'),values=d.size.map(shopNumber).join(' × ')+' '+units;
  const svg=`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1000 1000" width="1000" height="1000">
    <rect width="1000" height="1000" fill="#f7f8fc"/>${text(500,94,heading,48)}${text(500,165,values,42)}
    ${face([b,c,top(c),top(b)],'#a6b9f6')}${face([c,e,top(e),top(c)],'#d4dffd')}${face([a,b,c,e].map(top),'#eef1ff')}
    ${text((e[0]+c[0])/2-36,(e[1]+c[1])/2+51,shopNumber(w))}${text((b[0]+c[0])/2+36,(b[1]+c[1])/2+51,shopNumber(depth))}
    ${text(b[0]+66,b[1]-scale*h/2+9,shopNumber(h))}${swatches}
    ${text(500,931,t('Approximate colours','الألوان تقريبية'))}</svg>`;
  return {src:'data:image/svg+xml;charset=utf-8,'+encodeURIComponent(svg),guide:true,alt:heading+' · '+values+' · '+d.colours.map(v=>shopPair(v.label)).join(', ')};
}
function printExtras(p){return [...ServiceQuotes.printPhotos(p,lang),printGuide(p)].filter(Boolean);}
const shopGalleryImageSizes = '(max-width: 760px) 100vw, (max-width: 1280px) 53vw, 700px';

function shopPhotoPosition(index, total) {
  const n = shopNumber(index + 1), count = shopNumber(total);
  return studioText('Photo ' + n + ' of ' + count, 'الصورة ' + n + ' من ' + count);
}

function shopGalleryPhotos(product, extras=printExtras(product)) {
  return [...new Set([...product.gallery, ...extras.map(item=>item.src)])];
}

function shopProductGallery(product) {
  const t = studioText, extras=printExtras(product), photos = shopGalleryPhotos(product,extras), name = shopPair(product.name);
  const choice=product.sku===ServiceQuotes.shadowSku?extras.find(e=>e.design===shadowChoice&&shadowChoice!=='falcon'):null;
  const selected = shopGallerySelection?.sku === product.sku ? Math.max(0, photos.indexOf(shopGallerySelection.src)) : choice?photos.indexOf(choice.src):0;
  const example = ServiceQuotes.shopSamplePhoto(product.template, photos[selected], lang);
  const media = ServiceQuotes.printMedia(product, lang);
  const scene = media && photos[selected] === media.image;
  const photoAlt = extras.find(e=>e.src===photos[selected])?.alt || name;
  const position = shopPhotoPosition(selected, photos.length);
  const enlarge = t('Enlarge photo', 'تكبير الصورة');
  const photosLabel = t('Product photos', 'صور المنتج');
  const thumbnail = (src, index) => {
    const label = shopPhotoPosition(index, photos.length) + ' · '+(extras.find(e=>e.src===src)?.alt||name);
    return `<button type="button" class="shop-gallery-thumb" data-shop-gallery-thumb="${index}" aria-label="${esc(label)}" aria-pressed="${index === selected}" tabindex="${index === selected ? 0 : -1}">
      <img ${shopPhotoAttrs(product, src, '80px')} alt="" width="80" height="64" loading="lazy"></button>`;
  };
  return `<div class="shop-gallery${media ? ' with-print-media' : ''}" data-shop-gallery data-index="${selected}" role="group" aria-label="${photosLabel}">
    <button type="button" class="shop-gallery-open" data-shop-gallery-open aria-haspopup="dialog" aria-label="${esc(enlarge + ' · ' + photoAlt + ' · ' + position)}">
      <img class="shop-detail-image" ${shopPhotoAttrs(product, photos[selected], shopGalleryImageSizes)} alt="${esc(photoAlt)}" width="${example?.width || 920}" height="${example?.height || 690}" fetchpriority="high">
      <span class="shop-gallery-zoom" aria-hidden="true"><i></i>${enlarge}</span>
    </button>
    <small class="shop-photo-caption" data-shop-sample-caption${example || scene || media?.sku === 'falcon-wall-projection-lamp' ? '' : ' hidden'}>${t('AI-generated sample design','تصميم توضيحي مولّد بالذكاء الاصطناعي')}</small>
    ${photos.length > 1 ? `<div class="shop-gallery-strip">
      <div class="shop-gallery-thumbs" role="group" aria-label="${t('Choose a photo','اختر صورة')}">${photos.map(thumbnail).join('')}</div>
      <span class="shop-gallery-counter" data-shop-gallery-current aria-live="polite" aria-atomic="true">${position}</span></div>` : ''}
    ${ServiceQuotes.printMediaButtons(product, lang)}
    <dialog class="shop-gallery-dialog" data-shop-gallery-dialog aria-labelledby="shop-gallery-title">
      <div class="shop-gallery-viewer">
        <header><h2 id="shop-gallery-title">${esc(name)}</h2>
          <button type="button" class="shop-gallery-control" data-shop-gallery-close aria-label="${t('Close enlarged photo','إغلاق الصورة المكبّرة')}" autofocus><span aria-hidden="true">×</span></button></header>
        <div class="shop-gallery-canvas" data-shop-gallery-stage><img data-shop-gallery-full alt="${esc(name)}" width="1200" height="900"></div>
        ${photos.length > 1 ? `<div class="shop-gallery-controls">
          <button type="button" class="shop-gallery-control" data-shop-gallery-prev aria-label="${t('Previous photo','الصورة السابقة')}"><span aria-hidden="true">${t('←','→')}</span></button>
          <span data-shop-gallery-index role="status" aria-atomic="true">${position}</span>
          <button type="button" class="shop-gallery-control" data-shop-gallery-next aria-label="${t('Next photo','الصورة التالية')}"><span aria-hidden="true">${t('→','←')}</span></button></div>` : ''}
      </div>
    </dialog></div>`;
}

function mountShopGallery(root, product) {
  const extras=printExtras(product),photos = shopGalleryPhotos(product,extras), name = shopPair(product.name);
  const releaseMedia = mountPrintMedia(root);
  const media = ServiceQuotes.printMedia(product, lang);
  const dialog = root.querySelector('dialog'), opener = root.querySelector('[data-shop-gallery-open]');
  const main = opener.querySelector('img'), full = dialog.querySelector('[data-shop-gallery-full]');
  const stage = dialog.querySelector('[data-shop-gallery-stage]');
  const caption = root.querySelector('[data-shop-sample-caption]');
  const thumbs = Array.from(root.querySelectorAll('[data-shop-gallery-thumb]'));
  const labels = root.querySelectorAll('[data-shop-gallery-current],[data-shop-gallery-index]');
  const direction = lang === 'ar' ? -1 : 1, route = location.hash;
  let selected = Number(root.dataset.index), touchStart = null, mounted = true;

  function select(index) {
    selected = (index + photos.length) % photos.length;
    root.dataset.index = String(selected);
    const src = photos[selected], label = shopPhotoPosition(selected, photos.length);
    const example = ServiceQuotes.shopSamplePhoto(product.template, src, lang);
    const extra=extras.find(x=>x.src===src),alt=extra?.alt||name;
    function show(img, enlarged) {
      if (example) {
        if (enlarged) img.removeAttribute('sizes');
        else img.sizes = shopGalleryImageSizes;
        img.srcset = enlarged ? example.full : example.srcset;
      } else {
        img.removeAttribute('sizes');
        img.removeAttribute('srcset');
      }
      if (img.getAttribute('src') !== src) img.src = src;
      img.alt = alt;
    }
    main.width = example?.width || 920;
    main.height = example?.height || 690;
    show(main, false);
    if (dialog.open) show(full, true);
    caption.hidden = !example && !extra && media?.sku !== ServiceQuotes.shadowSku;
    caption.textContent=extra?.guide?studioText('Size guide · Colours may vary','دليل المقاسات · قد تختلف الألوان'):
      extra?.render?studioText('Illustrative 3D model','نموذج ثلاثي الأبعاد توضيحي'):
      studioText('AI-generated sample design','تصميم توضيحي مولّد بالذكاء الاصطناعي');
    if(picker){
      if(!index||!selected||extra?.design)shadowChoice=extra?.design||'falcon';
      reflectLamp();
    }
    opener.setAttribute('aria-label', studioText('Enlarge photo', 'تكبير الصورة') + ' · ' + alt + ' · ' + label);
    for (const text of labels) text.textContent = label;
    thumbs.forEach((thumb, i) => {
      thumb.setAttribute('aria-pressed', String(i === selected));
      thumb.tabIndex = i === selected ? 0 : -1;
    });
  }
  const picker=root.closest('.shop-detail')?.querySelector('.shadow-pick');
  function reflectLamp(){
    const idx=lang==='ar'?4:3;
    try{sessionStorage.setItem('dukaan-shadow',JSON.stringify([shadowChoice,shadowRoom]));}catch{}
    picker.querySelector('[data-shadow-copy]').textContent=ServiceQuotes.shadowDesigns.find(d=>d[0]===shadowChoice)[idx];
    picker.querySelector('[data-shadow-room]').textContent=lampUses.find(d=>d[0]===shadowRoom)[idx];
    for(const b of picker.querySelectorAll('button'))b.setAttribute('aria-pressed',String(b.dataset.shadowDesign===shadowChoice||b.dataset.shadowUse===shadowRoom));
  }
  if(picker)picker.onclick=event=>{
    const option=event.target.closest('button');if(!option)return;
    if(option.dataset.shadowUse){shadowRoom=option.dataset.shadowUse;reflectLamp();}
    else{
      const id=option.dataset.shadowDesign;
      select(id==='falcon'?0:photos.indexOf(extras.find(x=>x.design===id).src));
      if(opener.getBoundingClientRect().bottom<Math.min(280,innerHeight*.45))root.scrollIntoView({block:'start',behavior:'instant'});
    }
  };
  select(selected);
  opener.onclick = () => {
    dialog.showModal();
    select(selected);
  };
  dialog.querySelector('[data-shop-gallery-close]').onclick = () => dialog.close();
  dialog.onclick = event => { if (event.target === dialog) dialog.close(); };
  dialog.onclose = () => {
    touchStart = null;
    if (mounted && opener.isConnected) opener.focus({preventScroll: true});
  };
  if (photos.length > 1) {
    thumbs.forEach((thumb, index) => { thumb.onclick = () => select(index); });
    dialog.querySelector('[data-shop-gallery-prev]').onclick = () => select(selected - 1);
    dialog.querySelector('[data-shop-gallery-next]').onclick = () => select(selected + 1);
    root.onkeydown = event => {
      const thumb = event.target.closest('[data-shop-gallery-thumb]');
      if ((!thumb && !dialog.open) || event.altKey || event.ctrlKey || event.metaKey) return;
      let index;
      switch (event.key) {
        case 'ArrowRight': index = selected + direction; break;
        case 'ArrowLeft': index = selected - direction; break;
        case 'Home': index = 0; break;
        case 'End': index = photos.length - 1; break;
        default: return;
      }
      event.preventDefault();
      select(index);
      if (thumb) thumbs[selected].focus({preventScroll: true});
    };
    stage.ontouchstart = event => {
      const touch = event.touches[0];
      touchStart = event.touches.length === 1 ? {x: touch.clientX, y: touch.clientY} : null;
    };
    stage.ontouchcancel = () => { touchStart = null; };
    stage.ontouchend = event => {
      const start = touchStart;
      touchStart = null;
      if (!start || event.touches.length || !event.changedTouches.length) return;
      const touch = event.changedTouches[0], dx = touch.clientX - start.x, dy = touch.clientY - start.y;
      if (Math.abs(dx) > 45 && Math.abs(dx) > Math.abs(dy) * 1.35) select(selected + (dx < 0 ? direction : -direction));
    };
    opener.ontouchstart=stage.ontouchstart;
    opener.ontouchend=stage.ontouchend;
    opener.ontouchcancel=stage.ontouchcancel;
  }
  return () => {
    mounted = false;
    releaseMedia();
    shopGallerySelection = location.hash === route ? {sku: product.sku, src: photos[selected]} : null;
    if (dialog.open) dialog.close();
  };
}

// Open only on intent. The video element and GPU resources belong to this route.
function mountPrintMedia(host) {
  let dismiss;
  function open(event) {
    const button = event.target.closest('[data-print-mode]');
    if (!button || dismiss) return;
    const product = shopListing(button.dataset.printSku);
    const media = ServiceQuotes.printMedia(product, lang);
    if (!media) return;
    const t = studioText, film = button.dataset.printMode === 'film';
    window.dukaanJourney?.(film?'film':'object');
    if (film && !media.film) return;
    const dialog = document.createElement('dialog');
    dialog.className = 'print-theatre' + (film ? ' print-film' : '');
    dialog.setAttribute('data-lenis-prevent','');
    dialog.setAttribute('aria-labelledby','print-view-name');
    dialog.setAttribute('dir',lang === 'ar' ? 'rtl' : 'ltr');
    dialog.lang = lang;
    dialog.innerHTML = `<header><h2 id="print-view-name">${esc(shopPair(product.name))}</h2>
      <button type="button" data-close aria-label="${t('Close','إغلاق')}" autofocus>×</button></header>
      <div class="print-screen"><img src="${media.image}" alt="${esc(media.alt)}"></div>
      <footer><span role="status">${film ? t('AI-generated product video','فيديو توضيحي مولّد بالذكاء الاصطناعي') : t('Loading 3D view…','جارٍ تحميل المجسم…')}</span>
      ${host.matches('[data-shop-gallery]') ? '' : `<a href="#/shop/${media.sku}">${t('Product details','تفاصيل المنتج')}</a>`}</footer>`;
    const screen = dialog.querySelector('.print-screen'), status = dialog.querySelector('[role=status]');
    let dispose, closed = false;
    function close() {
      if (closed) return;
      closed = true;
      dispose?.();
      if (dialog.open) dialog.close();
      dialog.remove();
      dismiss = null;
      if (button.isConnected) button.focus({preventScroll:true});
    }
    dismiss = close;
    dialog.onclose = close;
    dialog.onclick = e => {
      if (e.target === dialog || e.target.closest('[data-close],a')) close();
    };
    document.body.append(dialog);
    dialog.showModal();
    const fallback = () => {
      if (closed) return;
      window.dukaanJourney?.('fallback');
      status.textContent = film ? t('The video could not load. Showing the scene instead.','تعذّر تحميل الفيديو. نعرض صورة توضيحية.') :
        t('3D is unavailable here. Showing the product in a room.','العرض ثلاثي الأبعاد غير متاح. نعرض صورة توضيحية للمنتج.');
      const still = new Image();
      still.alt = media.alt;
      still.src = media.image;
      screen.replaceChildren(still);
    };
    if (film) {
      const video = document.createElement('video');
      video.controls = true;
      video.playsInline = true;
      video.poster = media.poster;
      video.setAttribute('aria-label',media.alt);
      video.onerror = fallback;
      video.src = media.film;video.loop=true;video.muted=true;
      status.textContent=t('3D turntable · 1080p','دوران ثلاثي الأبعاد · 1080p');
      const change=document.createElement('button');
      change.type='button';change.className='switch-film';change.textContent=t('In use','أثناء الاستخدام');
      let room=false;
      change.onclick=()=>{
        room=!room;
        change.textContent=room?t('360° HD','360° HD'):t('In use','أثناء الاستخدام');
        status.textContent=room?t('AI-generated scene','مشهد توضيحي بالذكاء الاصطناعي'):t('3D turntable · 1080p','دوران ثلاثي الأبعاد · 1080p');
        video.poster=room?media.image:media.poster;video.src=room?media.scene:media.film;
        screen.replaceChildren(video);video.play().catch(()=>{});
      };
      status.after(change);
      screen.replaceChildren(video);
      video.play().catch(() => {}); // Native play remains available when autoplay is blocked.
      dispose = () => {
        video.onerror = null;
        video.pause();
        video.removeAttribute('src');
        video.load();
      };
    } else {
      import('./interactive/print-object.js').then(({mountObject}) => {
        if (closed) return;
        const gallery=button.closest('[data-shop-gallery]');
        dispose = mountObject(screen, media.sku, t, fallback,{
          selected:shadowChoice,designs:ServiceQuotes.shadowDesigns,
          choose:id=>{
            if(gallery){
              const picker=gallery.closest('.shop-detail')?.querySelector('.shadow-pick');
              const option=picker?.querySelector('[data-shadow-design="'+id+'"]');
              if(option){option.click();return;}
            }
            shadowChoice=id;
          }
        });
        status.textContent = t('Illustrative model · Drag to turn, pinch to zoom','نموذج توضيحي · اسحب للتدوير وقرّب بإصبعين');
      }).catch(fallback);
    }
  }
  host.addEventListener('click',open);
  return () => { host.removeEventListener('click',open); dismiss?.(); };
}
