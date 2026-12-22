let shopGallerySelection = null;
const shopGalleryImageSizes = '(max-width: 760px) 100vw, (max-width: 1280px) 53vw, 700px';

function shopPhotoPosition(index, total) {
  const n = shopNumber(index + 1), count = shopNumber(total);
  return studioText('Photo ' + n + ' of ' + count, 'الصورة ' + n + ' من ' + count);
}

function shopGalleryPhotos(product) {
  const media = ServiceQuotes.printMedia(product, lang);
  return media ? [...new Set([...product.gallery, media.image])] : product.gallery;
}

function shopProductGallery(product) {
  const t = studioText, photos = shopGalleryPhotos(product), name = shopPair(product.name);
  const selected = shopGallerySelection?.sku === product.sku ? Math.max(0, photos.indexOf(shopGallerySelection.src)) : 0;
  const example = ServiceQuotes.shopSamplePhoto(product.template, photos[selected], lang);
  const media = ServiceQuotes.printMedia(product, lang);
  const scene = media && photos[selected] === media.image;
  const photoAlt = scene ? media.alt : example?.alt || name;
  const position = shopPhotoPosition(selected, photos.length);
  const enlarge = t('Enlarge photo', 'تكبير الصورة');
  const photosLabel = t('Product photos', 'صور المنتج');
  const thumbnail = (src, index) => {
    const label = shopPhotoPosition(index, photos.length) + (media?.image === src ? ' · '+media.alt : '');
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
  const photos = shopGalleryPhotos(product), name = shopPair(product.name);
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
    const scene = media?.image === src;
    const alt = scene ? media.alt : example?.alt || name;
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
    caption.hidden = !example && !scene && media?.sku !== 'falcon-wall-projection-lamp';
    opener.setAttribute('aria-label', studioText('Enlarge photo', 'تكبير الصورة') + ' · ' + alt + ' · ' + label);
    for (const text of labels) text.textContent = label;
    thumbs.forEach((thumb, i) => {
      thumb.setAttribute('aria-pressed', String(i === selected));
      thumb.tabIndex = i === selected ? 0 : -1;
    });
  }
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
      video.poster = media.image;
      video.setAttribute('aria-label',media.alt);
      video.onerror = fallback;
      video.src = media.film;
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
        dispose = mountObject(screen, media.sku, t, fallback);
        status.textContent = t('Illustrative model · Drag to turn, pinch to zoom','نموذج توضيحي · اسحب للتدوير وقرّب بإصبعين');
      }).catch(fallback);
    }
  }
  host.addEventListener('click',open);
  return () => { host.removeEventListener('click',open); dismiss?.(); };
}
