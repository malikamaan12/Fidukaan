let shopGallerySelection = null;
const shopGalleryImageSizes = '(max-width: 760px) 100vw, (max-width: 1280px) 53vw, 700px';

function shopPhotoPosition(index, total) {
  const n = shopNumber(index + 1), count = shopNumber(total);
  return studioText('Photo ' + n + ' of ' + count, 'الصورة ' + n + ' من ' + count);
}

function shopProductGallery(product) {
  const t = studioText, photos = product.gallery, name = shopPair(product.name);
  const selected = shopGallerySelection?.sku === product.sku ? Math.max(0, photos.indexOf(shopGallerySelection.src)) : 0;
  const example = ServiceQuotes.shopSamplePhoto(product.template, photos[selected], lang);
  const photoAlt = example?.alt || name;
  const position = shopPhotoPosition(selected, photos.length);
  const enlarge = t('Enlarge photo', 'تكبير الصورة');
  const photosLabel = t('Product photos', 'صور المنتج');
  const thumbnail = (src, index) => {
    const label = shopPhotoPosition(index, photos.length);
    return `<button type="button" class="shop-gallery-thumb" data-shop-gallery-thumb="${index}" aria-label="${esc(label)}" aria-pressed="${index === selected}" tabindex="${index === selected ? 0 : -1}">
      <img ${shopPhotoAttrs(product, src, '80px')} alt="" width="80" height="64" loading="lazy"></button>`;
  };
  return `<div class="shop-gallery" data-shop-gallery data-index="${selected}" role="group" aria-label="${photosLabel}">
    <button type="button" class="shop-gallery-open" data-shop-gallery-open aria-haspopup="dialog" aria-label="${esc(enlarge + ' · ' + photoAlt + ' · ' + position)}">
      <img class="shop-detail-image" ${shopPhotoAttrs(product, photos[selected], shopGalleryImageSizes)} alt="${esc(photoAlt)}" width="${example?.width || 920}" height="${example?.height || 690}" fetchpriority="high">
      <span class="shop-gallery-zoom" aria-hidden="true"><i></i>${enlarge}</span>
    </button>
    <small class="shop-photo-caption" data-shop-sample-caption${example ? '' : ' hidden'}>${t('AI-generated sample design','تصميم توضيحي مولّد بالذكاء الاصطناعي')}</small>
    ${photos.length > 1 ? `<div class="shop-gallery-strip">
      <div class="shop-gallery-thumbs" role="group" aria-label="${t('Choose a photo','اختر صورة')}">${photos.map(thumbnail).join('')}</div>
      <span class="shop-gallery-counter" data-shop-gallery-current aria-live="polite" aria-atomic="true">${position}</span></div>` : ''}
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
  const photos = product.gallery, name = shopPair(product.name);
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
    const alt = example?.alt || name;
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
    caption.hidden = !example;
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
    shopGallerySelection = location.hash === route ? {sku: product.sku, src: photos[selected]} : null;
    if (dialog.open) dialog.close();
  };
}
