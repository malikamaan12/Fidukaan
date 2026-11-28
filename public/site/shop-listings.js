// A listing has its own SKU. Its template selects the physical designer and packing geometry.
let publicShopListings = null;
let shopCatalogueRequest = null;
let shopCatalogueGeneration = 0;
let loadedShopGeneration = -1;

function shopCatalogueReady() {
  return loadedShopGeneration === shopCatalogueGeneration;
}

function invalidateShopCatalogue() {
  ++shopCatalogueGeneration;
  shopCatalogueRequest = null;
}

async function ensureShopCatalogue(force = false) {
  if (force) invalidateShopCatalogue();
  if (shopCatalogueRequest) return shopCatalogueRequest;
  if (shopCatalogueReady()) return;
  const generation = shopCatalogueGeneration;
  const request = (async () => {
    let products;
    try {
      const response = await fetch('/api/catalogue', {cache: 'no-store'});
      if (!response.ok) throw Error('catalogue');
      ({products} = await response.json());
    } catch (error) {
      if (generation !== shopCatalogueGeneration) return ensureShopCatalogue();
      throw error;
    }
    if (generation !== shopCatalogueGeneration) return ensureShopCatalogue();
    if (!Array.isArray(products)) throw Error('catalogue');
    const next = new Map();
    for (const product of products) {
      if (product.active === false) continue;
      if (!ServiceQuotes.isShopItem(product.template)) throw Error('catalogue');
      const template = ServiceQuotes.shopItems[product.template];
      const revision = product.quoteRevision ?? product.revision;
      const saved = revision === 0 && product.sku === product.template ?
        {...template, sku: product.sku, template: product.template, image: ServiceQuotes.shopImage(product.template), revision: 0} :
        ServiceQuotes.catalogueSnapshot({...product, revision}, product.template);
      if (!saved) throw Error('catalogue');
      const key = product.sku.toLowerCase();
      if (next.has(key)) throw Error('catalogue');
      const cover = shopListingImage(saved);
      const gallery = [cover];
      if (Array.isArray(product.gallery)) {
        for (const photo of product.gallery) {
          if (gallery.length === 4) break;
          if (shopPhotoAllowed(product.template, photo) && !gallery.includes(photo)) gallery.push(photo);
        }
      }
      next.set(key, {...saved, group: template.group, regularUnit:product.regularUnit??saved.unit,
        salePrice:product.salePrice??null,clearance:product.clearance===true,featured:product.featured===true,gallery});
    }
    publicShopListings = next;
    loadedShopGeneration = generation;
  })();
  shopCatalogueRequest = request;
  try { await request; }
  finally { if (shopCatalogueRequest === request) shopCatalogueRequest = null; }
}

// Refresh active necklace estimates when another tab saves the catalogue or a shopper returns.
function watchNecklaceCatalogue(changed,enabled=()=>true) {
  let dead=false,pending;
  function refresh() {
    if(dead || !enabled())return Promise.resolve();
    if(!pending)pending=ensureShopCatalogue(true).then(()=>{if(!dead && enabled())changed();})
      .finally(()=>{pending=null;});
    return pending;
  }
  const background=()=>{if(!document.hidden)refresh().catch(()=>{});};
  const storage=event=>{if(event.key==='dukaan-catalogue-update')background();};
  window.addEventListener('dukaan-catalogue-changed',background);
  window.addEventListener('storage',storage);window.addEventListener('focus',background);
  document.addEventListener('visibilitychange',background);
  const timer=setInterval(background,60000);
  return {refresh,dispose(){dead=true;clearInterval(timer);window.removeEventListener('dukaan-catalogue-changed',background);
    window.removeEventListener('storage',storage);window.removeEventListener('focus',background);
    document.removeEventListener('visibilitychange',background);}};
}

function shopListings() {
  return publicShopListings ? Array.from(publicShopListings.values()) : [];
}

function shopListing(sku) {
  return typeof sku === 'string' ? publicShopListings?.get(sku.toLowerCase()) : undefined;
}

function shopListingForTemplate(template) {
  const original = shopListing(template);
  return original?.template === template ? original : shopListings().find(p => p.template === template);
}

function shopPhotoAllowed(template, photo) {
  return typeof photo === 'string' && (photo === ServiceQuotes.shopImage(template) ||
    /^\/api\/catalogue\/photo\?id=[a-f0-9]{64}$/.test(photo));
}

function shopListingImage(product) {
  return shopPhotoAllowed(product.template, product.image) ? product.image : ServiceQuotes.shopImage(product.template);
}

function shopListingSnapshot(product) {
  return ServiceQuotes.catalogueSnapshot(product, product.template);
}

function shopListingLine(product, details) {
  return {...details, sku: product.template, ...(product.revision ? {product: shopListingSnapshot(product)} : {})};
}

function shopLineSku(line) {
  return line.product?.sku || line.sku;
}

function shopLineProduct(line) {
  return line.product || {...ServiceQuotes.shopItems[line.sku], sku: line.sku, template: line.sku, revision: 0};
}

function necklaceSelectionIssue(spec,options) {
  if(!spec)return ServiceQuotes.usesChainCombinations(options)?'combination_unavailable':'';
  const removed=Object.entries(ServiceQuotes.necklaceChoices).some(([group,builtins])=>{
    const code=spec?.[group];
    return code && !Object.hasOwn(builtins,code) && !Object.hasOwn(options?.[group]??{},code);
  });
  if(removed)return 'option_removed';
  const rows=ServiceQuotes.availableChainCombinations(options,spec.chainStyle);
  if(rows && !ServiceQuotes.selectedChainCombination(spec,options))return 'combination_unavailable';
  if(!rows && spec.chainLength && !ServiceQuotes.standardChainLengths.includes(String(spec.chainLength)))return 'combination_unavailable';
  return '';
}
const necklaceHasMissingChoice=(spec,options)=>Boolean(necklaceSelectionIssue(spec,options));

function shopLineListingState(line) {
  const current = shopListing(shopLineSku(line));
  if (!current) return 'unavailable';
  if (current.template !== line.sku) return 'replaced';
  if(line.sku==='name-necklace'){
    const issue=necklaceSelectionIssue(line.spec,current.necklaceOptions);
    if(issue)return issue;
  }
  return current.revision === (line.product?.revision || 0) ? 'current' : 'changed';
}

function shopPricedNecklace(line) {
  if(line.sku!=='name-necklace' || !line.spec || shopLineListingState(line)!=='changed')return line;
  const current=shopListing(shopLineSku(line));
  return {...line,product:ServiceQuotes.selectedNecklaceProduct(current,line.spec)};
}

function shopCatalogueNotice(state) {
  if(state==='combination_unavailable')return studioText('Choose an available chain length and finish to continue.','اختر طولاً وتشطيباً متاحين للسلسلة للمتابعة.');
  if(state==='option_removed')return studioText('A selected font or chain is no longer offered. Edit the necklace to choose a replacement.','أحد الخطوط أو السلاسل المختارة لم يعد متوفراً. عدّل القلادة واختر بديلاً.');
  if (state === 'changed') return studioText('This item has updated details or prices.','تغيّرت تفاصيل هذه القطعة أو أسعارها.');
  if (state === 'replaced') return studioText('This product now uses a different base item. Remove this design and customise the updated product.','تغيّرت القطعة المستخدمة لهذا المنتج. احذف هذا التصميم وخصّص المنتج المحدّث.');
  if (state === 'unavailable') return studioText('This design is no longer available. Remove it to request your quote.','لم يعد هذا التصميم متاحاً. احذفه لمتابعة طلب عرض السعر.');
  return '';
}
