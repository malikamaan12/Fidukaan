function marketSearch(group) {
  const t=studioText;
  const label=group?t('Search this collection','ابحث في هذه المجموعة'):t('Search the shop','ابحث في المتجر');
  return `<form class="market-search" role="search" aria-label="${label}">
    <label class="shop-offer-sr" for="shop-search">${label}</label>
    <input type="search" id="shop-search" name="q" dir="auto" value="${esc(shopSearch)}" placeholder="${group?label:t('Search gifts, materials or products','ابحث عن هدية أو خامة أو منتج')}">
    <button type="submit" aria-label="${t('Show search results','اعرض نتائج البحث')}"><i class="market-search-icon" aria-hidden="true"></i></button>
  </form>`;
}

function marketCategoryLinks(group) {
  const t=studioText, products=shopFeatured().map(shopListing);
  const short={'':t('All','الكل'),qatar:t('Qatar','قطر'),corporate:t('Corporate','للشركات'),office:t('Office','المكتب'),packaging:t('Packaging','التغليف'),signage:t('Signage','اللافتات'),awards:t('Awards','الجوائز'),uv:t('UV prints','طباعة UV'),fabric:t('Fabric','أقمشة'),print:t('3D prints','طباعة 3D'),gifts:t('Gifts','هدايا'),jewellery:t('Jewellery','مجوهرات'),decor:t('Decor','ديكور')};
  const available=[],soon=[];
  for(const key of ['',...shopGroupOrder.slice().sort(openCollectionsFirst)]){
    const closed=key&&!collectionOpen(key);
    const label=key?shopPair(ServiceQuotes.shopGroups[key]):t('All products','كل المنتجات');
    if(closed){
      soon.push(`<a href="#/shop/collection/${key}">${esc(label)}</a>`);
      continue;
    }
    const piece=key&&(products.find(p=>ServiceQuotes.catalogueCollections(p)[0]===key)||products.find(p=>ServiceQuotes.catalogueCollections(p).includes(key)));
    const cover=piece?`<img ${shopPhotoAttrs(piece,shopListingImage(piece),'44px')} width="44" height="44" alt="">`:'<i class="market-grid-icon" aria-hidden="true"></i>';
    available.push(`<a href="#/shop${key?'/collection/'+key:''}" aria-label="${esc(label)}"${key===(group||'')?' aria-current="page"':''}><span class="market-category-picture">${cover}</span><span class="market-category-label">${esc(label)}</span><span class="market-category-short">${short[key]}</span></a>`);
  }
  return `<div class="market-active">${available.join('')}</div>${soon.length?`<details class="market-soon"><summary>${comingSoonLabel()}</summary><div>${soon.join('')}</div></details>`:''}`;
}

function marketFeatureCards() {
  const t=studioText, products=shopFeatured().map(shopListing);
  const picks=products.filter(p=>!p.comingSoon).slice(0,2);
  return picks.map(product=>{
    const rate=ServiceQuotes.shopListingSample(product,lang);
    const price=rate?`<span class="market-feature-price"><bdi>${shopMoney(shopLineTotalMinor(rate,1)/100)}</bdi> ${t('incl. setup','شامل التجهيز')}</span>`:'';
    return `<a class="edition-piece market-feature" data-market-tilt data-edition="${product.group}" href="#/shop/${encodeURIComponent(product.sku)}">
      <div class="market-feature-face"><div class="market-feature-copy"><small>${shopPair(product.printDetails?.process||ServiceQuotes.shopGroups[product.group])}</small>
        <strong><bdi>${esc(shopPair(product.name))}</bdi></strong>${price}</div>
        <span class="market-feature-picture"><img ${shopPhotoAttrs(product,shopListingImage(product),'(max-width:650px) 90px, 175px')} alt="" width="300" height="220" decoding="async"></span></div>
    </a>`;
  }).join('');
}

function marketQuickContent(product) {
  const t=studioText, name=shopPair(product.name), src=shopListingImage(product);
  const sample=ServiceQuotes.shopSamplePhoto(product.template,src,lang);
  return `<div class="market-preview-inner">
    <button type="button" class="market-preview-close" data-preview-close aria-label="${t('Close quick view','إغلاق المعاينة السريعة')}" autofocus>×</button>
    <figure><img ${shopPhotoAttrs(product,src,'(max-width:650px) 90vw, 470px')} alt="${esc(sample?.alt||name)}" width="${sample?.width||640}" height="${sample?.height||480}">
      ${sample?`<figcaption>${t('AI-generated sample design','تصميم توضيحي مولّد بالذكاء الاصطناعي')}</figcaption>`:''}</figure>
    <div class="market-preview-copy"><small>${shopPair(product.printDetails?.process||ServiceQuotes.shopGroups[product.group])}</small><h2 id="market-preview-title">${esc(name)}</h2>
      <p>${esc(ServiceQuotes.shopCardDescription(product,lang))}</p><div class="market-preview-price">${shopOfferLabel(product)}${shopListingPrices(product)}</div>
      <div data-deal-sku="${esc(product.sku)}">${DukaanOffers.hint(product)}</div>
      ${ServiceQuotes.printMediaButtons(product,lang)}
      <div class="market-preview-actions"><a class="market-primary" href="${shopDesignPath(product.sku)}">${product.printDetails?.quoteOnly?t('Request a quote','اطلب عرض سعر'):t('Personalise this item','خصّص هذه القطعة')}</a>
      <a class="market-text-link" href="#/shop/${encodeURIComponent(product.sku)}">${t('Full product details','تفاصيل المنتج كاملة')}</a></div>
    </div></div>`;
}

function mountMarketPreview(host) {
  const releaseMedia=mountPrintMedia(host);
  const dialog=host.querySelector('.market-preview');
  let selected='', trigger=null, previous='';
  function refresh() {
    if(!selected)return;
    const listing=shopListing(selected);
    if(!listing||listing.comingSoon){if(dialog.open)dialog.close();return;}
    const html=marketQuickContent(listing);
    if(previous===html)return;
    const hadFocus=dialog.contains(document.activeElement);
    previous=html;
    dialog.innerHTML=html;
    if(hadFocus)dialog.querySelector('[data-preview-close]').focus({preventScroll:true});
  }
  function open(event) {
    const button=event.target.closest('[data-market-quick]');
    if(!button||shopListing(button.dataset.marketQuick)?.comingSoon!==false)return;
    trigger=button;selected=button.dataset.marketQuick;
    refresh();dialog.showModal();
  }
  host.addEventListener('click',open);
  dialog.onclick=event=>{if(event.target===dialog||event.target.closest('[data-preview-close]'))dialog.close();};
  dialog.onclose=()=>{
    selected='';
    const fallback=host.querySelector('.market-results-title');
    (trigger?.isConnected?trigger:fallback)?.focus({preventScroll:true});
    trigger=null;
  };
  return {refresh,dispose(){
    releaseMedia();
    host.removeEventListener('click',open);dialog.onclose=null;
    if(dialog.open)dialog.close();
  }};
}

// A single frame updates the hovered surface and the hero depth as the catalogue scrolls.
function mountMarketDepth(host) {
  const banner=host.querySelector('[data-market-banner]');
  const reduced=matchMedia('(prefers-reduced-motion:reduce)'),fine=matchMedia('(hover:hover) and (pointer:fine)');
  const controller=new AbortController(), options={passive:true,signal:controller.signal};
  let active=null, x=0, y=0, frame=0;
  const props=['--market-pitch','--market-yaw','--market-x','--market-y','--market-light'];
  function reset() {
    if(active){for(const prop of props)active.style.removeProperty(prop);}
    active=null;
  }
  function paint() {
    frame=0;
    if(reduced.matches || document.documentElement.classList.contains('motion-paused')){
      reset();banner?.style.removeProperty('--market-scroll');return;
    }
    if(banner){
      const rect=banner.getBoundingClientRect();
      const offset=Math.min(1,Math.max(0,(110-rect.top)/Math.max(1,rect.height)));
      banner.style.setProperty('--market-scroll',(offset*21).toFixed(1)+'px');
    }
    if(!active?.isConnected){reset();return;}
    const rect=active.getBoundingClientRect();
    const unit=v=>Math.max(-1,Math.min(1,v));
    const dx=unit((x-rect.left)/Math.max(rect.width,1)*2-1),dy=unit((y-rect.top)/Math.max(rect.height,1)*2-1);
    active.style.setProperty('--market-pitch',(-dy*4).toFixed(2)+'deg');
    active.style.setProperty('--market-yaw',(dx*5).toFixed(2)+'deg');
    active.style.setProperty('--market-x',(dx*10).toFixed(1)+'px');
    active.style.setProperty('--market-y',(dy*6).toFixed(1)+'px');
    active.style.setProperty('--market-light',(50+dx*30).toFixed(1)+'%');
  }
  function requestPaint(){if(!frame)frame=requestAnimationFrame(paint);}
  host.addEventListener('pointermove',event=>{
    if(!fine.matches||reduced.matches||event.pointerType==='touch')return;
    const target=event.target.closest('[data-market-tilt],[data-market-banner]');
    if(target!==active){reset();active=target;}
    if(active){x=event.clientX;y=event.clientY;requestPaint();}
  },options);
  host.addEventListener('pointerout',event=>{
    if(active&&!active.contains(event.relatedTarget))reset();
  },options);
  host.addEventListener('pointercancel',reset,options);
  if(banner)window.addEventListener('scroll',requestPaint,options);
  window.addEventListener('blur',reset,options);
  reduced.addEventListener('change',requestPaint,options);
  requestPaint();
  return ()=>{controller.abort();cancelAnimationFrame(frame);reset();};
}
