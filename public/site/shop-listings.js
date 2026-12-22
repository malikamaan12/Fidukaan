// A listing has its own SKU. Its template selects the physical designer and packing geometry.
let publicShopListings = null;
let shopAvailability = {revision:0,enabled:[]};
const collectionOpen = key => shopAvailability.enabled.includes(key);
const serviceOpen = id => ServiceQuotes.shopServiceOpen(id,shopAvailability);
const comingSoonLabel = () => studioText('Coming soon','قريبًا');
const availabilityBadge = () => `<small class="availability-badge">${comingSoonLabel()}</small>`;
const openCollectionsFirst = (a,b) => Number(collectionOpen(b))-Number(collectionOpen(a));
const shopActiveGroup = p => ServiceQuotes.catalogueCollections(p).find(collectionOpen) || ServiceQuotes.catalogueCollections(p)[0];
const listingsOpenFirst = (a,b) => Number(shopListing(a).comingSoon)-Number(shopListing(b).comingSoon);
let publicShopCategories = new Map();
let shopCatalogueRequest = null;
let shopCatalogueGeneration = 0;
let loadedShopGeneration = -1;
let shopBrowseVersion = '';
let shopCatalogueReadAt = 0;

function shopCatalogueReady() {
  return loadedShopGeneration === shopCatalogueGeneration;
}

function invalidateShopCatalogue() {
  ++shopCatalogueGeneration;
  shopCatalogueRequest = null;
}

function shopTaxonomyMap(nodes, includeChildren = false) {
  const result = new Map();
  for (const node of Array.isArray(nodes) ? nodes : []) {
    if (typeof node?.id !== 'string' || !node.id || result.has(node.id)) continue;
    if (!Array.isArray(node.name) || node.name.length !== 2 ||
        !node.name.every(label => typeof label === 'string' && label.trim())) continue;
    const item = {id: node.id, name: node.name.map(label => label.trim())};
    if (includeChildren) item.subcategories = shopTaxonomyMap(node.subcategories);
    result.set(item.id, item);
  }
  return result;
}

function shopClassification(listing) {
  const category = publicShopCategories.get(listing.categoryId);
  if (!category) return [];
  const subcategory = category.subcategories.get(listing.subcategoryId);
  return subcategory ? [category, subcategory] : [category];
}

async function ensureShopCatalogue(force = false, {revalidate = false} = {}) {
  if (force) invalidateShopCatalogue();
  if (shopCatalogueRequest) return shopCatalogueRequest;
  if (shopCatalogueReady() && !revalidate) return;
  const generation = shopCatalogueGeneration;
  const request = (async () => {
    let products, taxonomy, availability;
    try {
      const response = await fetch('/api/catalogue', {cache: 'no-store'});
      if (!response.ok) throw Error('catalogue');
      ({products, taxonomy, availability} = await response.json());
      if(!Array.isArray(availability?.enabled)||!Number.isSafeInteger(availability.revision))throw Error('catalogue');
    } catch (error) {
      if (generation !== shopCatalogueGeneration) return ensureShopCatalogue();
      throw error;
    }
    if (generation !== shopCatalogueGeneration) return ensureShopCatalogue();
    if (!Array.isArray(products)) throw Error('catalogue');
    const categories = shopTaxonomyMap(taxonomy?.categories, true);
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
      const category = categories.get(product.categoryId);
      const subcategory = category?.subcategories.get(product.subcategoryId);
      next.set(key, {...saved, comingSoon:product.comingSoon!==false, group: template.group, categoryId:category?.id??null, subcategoryId:subcategory?.id??null,
        regularUnit:product.regularUnit??saved.unit,
        salePrice:product.salePrice??null,clearance:product.clearance===true,featured:product.featured===true,merchandising:product.merchandising,gallery});
    }
    publicShopListings = next;
    shopAvailability = availability;
    publicShopCategories = categories;
    shopBrowseVersion = JSON.stringify([availability.revision, taxonomy?.categories ?? [], products.filter(p => p.active !== false)
      .map(p => [p.sku, p.revision, p.categoryId, p.subcategoryId])]);
    shopCatalogueReadAt = Date.now();
    loadedShopGeneration = generation;
  })();
  shopCatalogueRequest = request;
  try { await request; }
  finally { if (shopCatalogueRequest === request) shopCatalogueRequest = null; }
}

// A foreground check keeps the last complete catalogue usable while the network responds.
function watchShopBrowseCatalogue(changed) {
  const controller = new AbortController();
  const options = {signal: controller.signal};
  let version = shopBrowseVersion, timer, attempt = 0, retry = true;
  async function refresh(current) {
    try {
      await ensureShopCatalogue(false, {revalidate: true});
    } catch {
      if (!controller.signal.aborted && current === attempt && retry && navigator.onLine !== false) {
        retry = false;
        timer = setTimeout(() => refresh(current), 2500);
      }
      return;
    }
    if (controller.signal.aborted || current !== attempt || version === shopBrowseVersion) return;
    version = shopBrowseVersion;
    changed();
  }
  function schedule() {
    clearTimeout(timer);
    retry = true;
    const current = ++attempt;
    timer = setTimeout(() => refresh(current), 60);
  }
  const foreground = () => { if (!document.hidden) schedule(); };
  window.addEventListener('dukaan-catalogue-changed', schedule, options);
  window.addEventListener('storage', event => { if (event.key === 'dukaan-catalogue-update') schedule(); }, options);
  window.addEventListener('focus', foreground, options);
  window.addEventListener('online', foreground, options);
  window.addEventListener('pageshow', event => { if (event.persisted) foreground(); }, options);
  document.addEventListener('visibilitychange', foreground, options);
  if (Date.now() - shopCatalogueReadAt > 15000) schedule();
  return () => { controller.abort(); clearTimeout(timer); };
}

// Refresh active necklace estimates when another tab saves the catalogue or a shopper returns.
function watchNecklaceCatalogue(changed,enabled=()=>true) {
  let dead=false,pending;
  function refresh() {
    if(dead || !enabled())return Promise.resolve();
    if(!pending)pending=ensureShopCatalogue(true).then(()=>{if(!dead && enabled())return changed();})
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
  return original?.template === template ? original : shopListings().find(p => p.template === template&&!p.comingSoon);
}

function shopPhotoAllowed(template, photo) {
  return typeof photo === 'string' && (photo === ServiceQuotes.shopImage(template) ||
    ServiceQuotes.bundledCatalogueImage(photo) ||
    /^\/api\/catalogue\/photo\?id=[a-f0-9]{64}$/.test(photo));
}

function shopListingImage(product) {
  return shopPhotoAllowed(product.template, product.image) ? product.image : ServiceQuotes.shopImage(product.template);
}

function shopPhotoAttrs(product, source, sizes) {
  const photo = ServiceQuotes.shopSamplePhoto(product.template, source, lang);
  return 'src="' + esc(source) + '"' + (photo ? ' srcset="' + esc(photo.srcset) + '" sizes="' + esc(sizes) + '"' : '');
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

// Count different inscriptions together only when they draw on the same listing and chain.
function shopChainStockRows(lines) {
  const groups=new Map(),rows=new Map();
  for(const line of lines){
    if(line.sku!=='name-necklace'||!line.spec)continue;
    const product=shopListing(shopLineSku(line));
    if(product?.template!=='name-necklace')continue;
    const available=ServiceQuotes.chainStockFor(line.spec,product.necklaceOptions);
    const tuple=ServiceQuotes.chainStockKey(line.spec);
    if(available==null||!tuple)continue;
    const key=product.sku.toLowerCase()+'/'+tuple;
    const group=groups.get(key)||{available,requested:0,designs:0};
    group.requested+=line.quantity||0;group.designs++;
    groups.set(key,group);rows.set(line.id,group);
  }
  return rows;
}
function shopChainStockCount(available) {
  const n=shopNumber(available);
  return available===0?studioText('Sold out · '+n+' available','نفد المخزون · المتاح '+n):studioText(n+' available','المتاح '+n);
}
function shopChainStockMessage(stock) {
  if(!stock)return '';
  const {available,requested,designs}=stock,n=shopNumber(available),q=shopNumber(requested);
  let text=shopChainStockCount(available);
  if(designs>1)text+=studioText(' · '+q+' selected across these designs',' · إجمالي الكمية المحدّدة لهذه التصاميم '+q);
  if(!available)return text+studioText('. Choose another chain or remove this item.','. اختر سلسلة أخرى أو احذف هذه القطعة.');
  if(requested>available)text+=designs>1?studioText('. Reduce the combined quantity to '+n+' or choose another chain.','. خفّض إجمالي الكمية إلى '+n+' أو اختر سلسلة أخرى.'):
    studioText('. Reduce the quantity to '+n+' or choose another chain.','. خفّض الكمية إلى '+n+' أو اختر سلسلة أخرى.');
  return text;
}
function shopChainStockExceeded(stock) {return !!stock&&stock.requested>stock.available;}
function shopChainStockBlocked(lines) {return [...shopChainStockRows(lines).values()].some(shopChainStockExceeded);}
function showShopChainStock(node,stock,text=shopChainStockMessage(stock)) {
  if(!node)return;
  node.hidden=!stock;
  if(stock){node.dataset.available=String(stock.available);node.dataset.over=String(shopChainStockExceeded(stock));}
  else{delete node.dataset.available;delete node.dataset.over;}
  if(node.textContent!==text)node.textContent=text;
}

function shopLineListingState(line) {
  const current = shopListing(shopLineSku(line));
  if (!current) return 'unavailable';
  if (current.comingSoon) return 'coming_soon';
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
  if(state==='coming_soon')return studioText('Coming soon. Remove this item to request a quote for the rest.','قريبًا. أزل هذه القطعة لطلب عرض سعر لبقية المنتجات.');
  if(state==='combination_unavailable')return studioText('Choose an available chain length and finish to continue.','اختر طولاً وتشطيباً متاحين للسلسلة للمتابعة.');
  if(state==='option_removed')return studioText('A selected font or chain is no longer offered. Edit the necklace to choose a replacement.','أحد الخطوط أو السلاسل المختارة لم يعد متوفراً. عدّل القلادة واختر بديلاً.');
  if (state === 'changed') return studioText('This item has updated details or prices.','تغيّرت تفاصيل هذه القطعة أو أسعارها.');
  if (state === 'replaced') return studioText('This product now uses a different base item. Remove this design and customise the updated product.','تغيّرت القطعة المستخدمة لهذا المنتج. احذف هذا التصميم وخصّص المنتج المحدّث.');
  if (state === 'unavailable') return studioText('This design is no longer available. Remove it to request your quote.','لم يعد هذا التصميم متاحاً. احذفه لمتابعة طلب عرض السعر.');
  return '';
}
