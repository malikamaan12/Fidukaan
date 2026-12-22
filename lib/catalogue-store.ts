import {shopProductOpen} from './shop-availability';
import type {Availability} from './shop-availability-store';
import {CatalogueError} from './catalogue-error';
import {assignedPath,defaultCategoryPath,readTaxonomy,storedCategoryPath,taxonomyQuery,type CategoryPath,type Taxonomy,type TaxonomyRow} from './catalogue-categories';
export {CatalogueError} from './catalogue-error';
import {currentShopDescription,isShopItem,shopImage,shopItems} from './shop-catalogue';
import {normalizeNecklaceOptions, type NecklaceOptions} from './necklace-custom';
import {chainStyles} from './necklace-options';
import {catalogueChainCounts,parseStockEdits,parseThresholdEdits,recordStockDrops,stockWrites,thresholdWrite,type ThresholdEdit} from './chain-inventory';
import {normalizeNecklaceRates} from './necklace-pricing';
import {baseProduct,cataloguePhotoPrefix,photoKey,validPair,validRate,validSku} from './shop-product';
import {bundledCatalogueImage,normalizePrintDetails,normalizeMerchandising} from './catalogue-print.js';

type Template = keyof typeof shopItems;
export type Product = CategoryPath & {
  printDetails?:NonNullable<ReturnType<typeof normalizePrintDetails>>;
  merchandising?:NonNullable<ReturnType<typeof normalizeMerchandising>>;
  sku:string; template:string; group:string; name:string[]; description:string[];
  necklaceOptions?:NecklaceOptions;
  chainAlertThresholds?:Record<string,number>;
  necklaceRatesMinor?:Record<string,Record<string,number>>;
  unit:number; salePrice:number|null; clearance:boolean; setup:number; active:boolean; image:string; gallery:string[]; featured:boolean; revision:number; quoteRevision:number;
};
type Row = {
  print_details?:string|null; merchandising?:string|null; gallery_json?:string|null;
  sku_key:string; revision:number; sku:string; template:Template; name_en:string; name_ar:string;
  description_en:string; description_ar:string; unit_minor:number; sale_price_minor:number|null; clearance:number; setup_minor:number; active:number; image_key:string|null;
  category_path?:string|null;
  chain_thresholds?:string|null; chain_counts?:string|null; necklace_options?:string|null; necklace_rates_minor?:string|null; featured:number; quote_revision:number|null; extra_images?:string;
};
export type Edit = {product:unknown; expectedRevision:unknown; row?:number};
type Pending = {product:Product; prior:Product|undefined; row?:number; stockEdits:NonNullable<ReturnType<typeof parseStockEdits>['edits']>;thresholdEdits:ThresholdEdit[]};
const headRows = (admin:boolean) => `
  SELECT v.*, ${admin?`(SELECT json_group_object(s.combination_key,s.low_threshold) FROM shop_chain_stock s
    WHERE s.sku_key=v.sku_key AND s.state>=0 AND s.low_threshold IS NOT NULL) AS chain_thresholds,`:""} (SELECT json_group_object(s.combination_key,s.quantity) FROM shop_chain_stock s WHERE s.sku_key=v.sku_key AND s.state>=0) AS chain_counts,
  (SELECT json_group_array(image_key) FROM (
    SELECT g.image_key FROM shop_product_gallery g
    WHERE g.sku_key=v.sku_key AND g.revision=v.revision ORDER BY g.position
  )) AS extra_images
  FROM shop_product_versions v
  JOIN (SELECT sku_key,MAX(revision) AS revision FROM shop_product_versions GROUP BY sku_key) h
  USING (sku_key,revision) ORDER BY sku_key`;
function templateProduct(key:string):Product|null {
  const product=baseProduct(key);
  return product?{...product,...defaultCategoryPath(key)} as Product:null;
}
export const templateProducts = () => Object.keys(shopItems).map(key=>templateProduct(key)!);
export const sellingPrice = (p:Product) => p.salePrice ?? p.unit;
function publicNecklaceOptions(options:NecklaceOptions|undefined) {
  const styles=options?.chainStyle;
  if(!styles || !Object.values(styles).some(style=>style.combinations?.some(row=>!row.available)))return options;
  return {...options,chainStyle:Object.fromEntries(Object.entries(styles).map(([code,style])=>
    [code,style.combinations?{...style,combinations:style.combinations.filter(row=>row.available)}:style]))};
}
export const customerProduct = (p:Product) => {
  const options=publicNecklaceOptions(p.necklaceOptions);
  const {chainAlertThresholds:privateThresholds,...publicFields}=p;
  const visible=options===p.necklaceOptions?publicFields:{...publicFields,necklaceOptions:options};
  return p.salePrice===null?visible:{...visible,regularUnit:p.unit,unit:sellingPrice(p)};
};
function storedProduct(row:Row, current=false):Product {
  const path=(key:string|null)=>key?cataloguePhotoPrefix+key:shopImage(row.template);
  const extra:(string|null)[]=JSON.parse(row.extra_images||'[]');
  const gallery:string[]=row.gallery_json?JSON.parse(row.gallery_json):[path(row.image_key),...extra.map(path)];
  const image=gallery[0];
  const saved=[row.description_en,row.description_ar];
  // Rename the original listing without rewriting quote snapshots or later studio edits.
  const name=[row.name_en,row.name_ar];
  if(current&&row.sku==='falcon-wall-projection-lamp'){
    if(name[0]==='Falcon wall projection lamp')name[0]='Luma Wall Projection Lamp';
    if(name[1]==='مصباح الصقر للإسقاط الجداري')name[1]='مصباح لوما للإسقاط الجداري';
  }
  return {sku:row.sku,template:row.template,group:shopItems[row.template].group,...storedCategoryPath(row.template,row.category_path),
    name,description:current?currentShopDescription(row.sku,row.template,saved):saved,
    unit:row.unit_minor/100,salePrice:row.sale_price_minor==null?null:row.sale_price_minor/100,clearance:!!row.clearance,
    setup:row.setup_minor/100,active:!!row.active,
    ...(row.print_details?{printDetails:JSON.parse(row.print_details)}:{}),
    merchandising:normalizeMerchandising(row.merchandising?JSON.parse(row.merchandising):null)!,
    ...(row.chain_thresholds?{chainAlertThresholds:JSON.parse(row.chain_thresholds)}:{}),
    ...(row.necklace_options?{necklaceOptions:catalogueChainCounts(JSON.parse(row.necklace_options),JSON.parse(row.chain_counts||'{}'))}:{}),
    ...(row.necklace_rates_minor?{necklaceRatesMinor:JSON.parse(row.necklace_rates_minor)}:{}),
    image,gallery,featured:!!row.featured,revision:row.revision,quoteRevision:row.quote_revision??row.revision};
}
function productMap(rows:Row[]) {
  const list = new Map(templateProducts().map(p=>[p.sku,p]));
  for (const row of rows) list.set(row.sku_key,storedProduct(row,true));
  return list;
}
export async function currentCatalogue(db:D1Database,admin=false) {
  const {results}=await db.prepare(headRows(admin)).all<Row>();
  return productMap(results);
}
export async function catalogueWithTaxonomy(db:D1Database,admin=false) {
  const [heads,tree]=await db.batch([db.prepare(headRows(admin)),db.prepare(taxonomyQuery)]);
  return {products:productMap(heads.results as Row[]),taxonomy:readTaxonomy(tree.results[0] as TaxonomyRow|undefined)};
}

export async function activeProduct(db:D1Database,sku:string) {
  const key=sku.toLowerCase();
  const row=await db.prepare('SELECT * FROM shop_product_versions WHERE sku_key=? ORDER BY revision DESC LIMIT 1').bind(key).first<Row>();
  const product=row ? storedProduct(row,true) : templateProduct(key);
  return product?.active ? product : null;
}

export async function currentChainCounts(db:D1Database,product:Product){
  if(!product.necklaceOptions?.chainStyle)return product;
  const {results}=await db.prepare('SELECT combination_key,quantity,low_threshold FROM shop_chain_stock WHERE sku_key=? AND state>=0')
    .bind(product.sku.toLowerCase()).all<{combination_key:string;quantity:number;low_threshold:number|null}>();
  const counts=Object.fromEntries(results.map(row=>[row.combination_key,row.quantity]));
  const chainAlertThresholds=Object.fromEntries(results.filter(r=>r.low_threshold!==null).map(r=>[r.combination_key,r.low_threshold!]));
  return {...product,chainAlertThresholds,necklaceOptions:catalogueChainCounts(product.necklaceOptions,counts)};
}

const reserved = new Set(['bag','collection','build-a-box']);
export function prepareEdits(edits:Edit[],current:Map<string,Product>,taxonomy:Taxonomy):Pending[] {
  const seen = new Set<string>();
  return edits.map(({product,expectedRevision,row})=>{
    const fail=(code:string,field:string,status=400):never=>{throw new CatalogueError(code,status,field,row);};
    if(!product || typeof product!=='object' || Array.isArray(product))return fail('invalid_field','product');
    const data = product as Record<string,unknown>;
    const {sku,template,name,description,unit,setup,active} = data;
    if(typeof sku!=='string' || !validSku(sku))return fail('invalid_sku','sku');
    const key=sku.toLowerCase(),prior=current.get(key);
    if(reserved.has(key))return fail('reserved_sku','sku');
    if(seen.has(key))return fail('duplicate_row','sku');
    seen.add(key);
    if(expectedRevision!==null && (typeof expectedRevision!=='number' || !Number.isSafeInteger(expectedRevision) || expectedRevision<0))return fail('invalid_field','revision');
    if(expectedRevision===null && prior)return fail('duplicate_sku','sku',409);
    if(expectedRevision!==null && prior?.revision!==expectedRevision)return fail('revision_conflict','revision',409);
    if(typeof template!=='string' || !isShopItem(template))return fail('invalid_template','template');
    if(isShopItem(key) && key!==template)return fail('template_locked','template');
    const pair=(value:unknown,max:number,field:string)=>{
      if(!validPair(value,max))return fail('invalid_field',field);
      return (value as string[]).map(s=>s.trim());
    };
    const names=pair(name,120,'name'),descriptions=pair(description,1000,'description');
    if(typeof unit!=='number' || !validRate(unit))return fail('invalid_field','unit');
    // Older forms and CSVs omit these fields when editing an existing listing.
    const salePrice=data.salePrice===undefined ? prior?.salePrice??null : data.salePrice;
    if(salePrice!==null && (typeof salePrice!=='number' || !validRate(salePrice) || Math.round(salePrice*100)>=Math.round(unit*100)))return fail('invalid_field','salePrice');
    const clearance=data.clearance===undefined ? prior?.clearance??false : data.clearance;
    if(typeof clearance!=='boolean' || (clearance && salePrice===null))return fail('invalid_field','clearance');
    if(typeof setup!=='number' || !validRate(setup))return fail('invalid_field','setup');
    if(typeof active!=='boolean')return fail('invalid_field','active');
    const featured=data.featured===undefined?(prior?.featured??false):data.featured;
    if(typeof featured!=='boolean')return fail('invalid_field','featured');
    const rawOptions=data.necklaceOptions,rawRates=data.necklaceRatesMinor;
    if(template!=='name-necklace' && (rawOptions!==undefined || rawRates!==undefined))return fail('invalid_field','necklaceOptions');
    const options=rawOptions===undefined?(template===prior?.template?prior?.necklaceOptions:undefined):normalizeNecklaceOptions(rawOptions);
    if(options===null)return fail('invalid_field','necklaceOptions');
    // Older option editors submit just the label/profile when changing a chain price or dimensions.
    if(rawOptions!==undefined && data.chainMediaVersion!==1 && prior?.necklaceOptions?.chainStyle){
      for(const [code,next] of Object.entries(options?.chainStyle??{})){
        const old=prior.necklaceOptions.chainStyle[code];
        if(!old || next.photoKey || next.modelKey)continue;
        if(old.photoKey)Object.assign(next,{photoKey:old.photoKey,photoFit:old.photoFit});
        if(old.modelKey)Object.assign(next,{modelKey:old.modelKey,modelMode:old.modelMode,modelTurn:old.modelTurn});
      }
    }
    if(rawOptions!==undefined && options && data.chainCombinationVersion!==1){
      for(const [code,old] of Object.entries(prior?.necklaceOptions?.chainStyle??{})){
        if(!old.combinations)continue;
        const next=options.chainStyle?.[code];
        if(next){next.combinations??=old.combinations;continue;}
        if(Object.hasOwn(chainStyles,code)){
          const restored={label:chainStyles[code as keyof typeof chainStyles],profile:{pattern:code,width:100,length:100,thickness:100},combinations:old.combinations};
          (options.chainStyle??={})[code]=data.chainMediaVersion===1?restored:old;
        }
      }
    }
    const inventory=parseStockEdits(data,options,prior?.necklaceOptions);
    if(inventory.error)return fail(inventory.error,'necklaceOptions',inventory.error==='stock_conflict'?409:400);
    const thresholds=parseThresholdEdits(data,options,prior?.necklaceOptions,prior?.chainAlertThresholds??{},inventory.edits);
    if(thresholds.error)return fail(thresholds.error,'chainThresholdEdits',thresholds.error==='threshold_conflict'?409:400);
    const priorRates=template===prior?.template?prior?.necklaceRatesMinor:undefined;
    let rates=rawRates===undefined?priorRates:normalizeNecklaceRates(rawRates,options);
    if(rates && options && priorRates && rawRates!==undefined && rawOptions===undefined) {
      // Older catalogue editors expose only the built-in price fields.
      const incoming=rawRates as Record<string,Record<string,number>>;
      for(const [group,entries] of Object.entries(priorRates))for(const [code,amount] of Object.entries(entries))
        if(options[group]?.[code] && !Object.hasOwn(incoming[group]??{},code))(rates[group]??={})[code]=amount;
      rates=normalizeNecklaceRates(rates,options);
    }
    if(rates && rawRates===undefined && rawOptions!==undefined) {
      rates=Object.fromEntries(Object.entries(rates).map(([group,entries])=>[group,Object.fromEntries(
        Object.entries(entries).filter(([code])=>!code.startsWith('custom-')||options?.[group]?.[code]))]));
      rates=normalizeNecklaceRates(rates,options);
    }
    if(rates===null)return fail('invalid_field','necklaceRatesMinor');
    const fallback=shopImage(template);
    const gallery=prior?prior.gallery.map(src=>photoKey(src)||bundledCatalogueImage(src)?src:fallback):[fallback];
    const printDetails=template==='catalogue-print'?normalizePrintDetails(data.printDetails===undefined?prior?.printDetails:data.printDetails):undefined;
    if(printDetails===null || template!=='catalogue-print'&&data.printDetails!=null)return fail('invalid_field','printDetails');
    const merchandising=normalizeMerchandising(data.merchandising===undefined?prior?.merchandising:data.merchandising);
    if(!merchandising)return fail('invalid_field','merchandising');
    const path=assignedPath(data,prior??defaultCategoryPath(template),taxonomy,row);
    const next:Product={sku:prior?.sku||sku,template,group:shopItems[template as Template].group,categoryId:path.categoryId,subcategoryId:path.subcategoryId,
      name:names,description:descriptions,unit:Math.round(unit*100)/100,salePrice:salePrice===null?null:Math.round(salePrice*100)/100,
      ...(printDetails?{printDetails}:{}),merchandising,
      ...(options&&Object.keys(options).length?{necklaceOptions:catalogueChainCounts(options)}:{}),
      ...(rates&&Object.keys(rates).length?{necklaceRatesMinor:rates}:{}),
      clearance,setup:Math.round(setup*100)/100,active,
      image:gallery[0],gallery,featured,revision:(prior?.revision||0)+1,quoteRevision:prior?.quoteRevision??0};
    return {product:next,prior,row,stockEdits:inventory.edits,thresholdEdits:thresholds.edits};
  });
}

// Only an edit to what the customer is buying requires a new basket review.
function sameQuoteDetails(p:Product,prior:Product) {
  return JSON.stringify(p.printDetails??null)===JSON.stringify(prior.printDetails??null) && p.template===prior.template && p.active===prior.active && p.unit===prior.unit && p.salePrice===prior.salePrice && p.setup===prior.setup &&
    JSON.stringify(publicNecklaceOptions(p.necklaceOptions)??{})===JSON.stringify(publicNecklaceOptions(catalogueChainCounts(prior.necklaceOptions))??{}) &&
    JSON.stringify(p.necklaceRatesMinor??{})===JSON.stringify(prior.necklaceRatesMinor??{}) && p.image===prior.image && p.name.every((v,i)=>v===prior.name[i]) && p.description.every((v,i)=>v===prior.description[i]);
}
export async function necklaceChainAssetPublished(db:D1Database,kind:string,id:string) {
  return !!await db.prepare('SELECT 1 FROM shop_necklace_chain_assets WHERE kind=? AND asset_key=?').bind(kind,id).first();
}

export async function necklaceFontPublished(db:D1Database,id:string) {
  return !!await db.prepare('SELECT 1 FROM shop_necklace_fonts WHERE font_key=?').bind(id).first();
}
export async function photoPublication(db:D1Database,key:string) {
  const row=await db.prepare(`SELECT MAX(active) AS published FROM (
    SELECT active FROM shop_product_versions WHERE image_key=?
    UNION ALL SELECT v.active FROM shop_product_gallery g
    JOIN shop_product_versions v USING(sku_key,revision) WHERE g.image_key=?
  )`).bind(key,key).first<{published:number|null}>();
  return row?.published??null;
}
export const insertProductRevision='INSERT INTO shop_product_versions (sku_key,revision,sku,template,name_en,name_ar,description_en,description_ar,unit_minor,setup_minor,active,image_key,updated_at,featured,quote_revision,sale_price_minor,clearance,necklace_rates_minor,necklace_options,category_path,print_details,merchandising,gallery_json)';
export async function writeEdits(db:D1Database,pending:Pending[],before:D1PreparedStatement[]=[]) {
  const now=Date.now(),galleryRows:{sku:string;revision:number;position:number;image:string|null}[]=[];
  const versions=pending.map(({product:p,prior})=>{
    p.quoteRevision=prior && sameQuoteDetails(p,prior)?prior.quoteRevision:p.revision;
    const key=p.sku.toLowerCase();
    p.gallery.slice(1).forEach((image,index)=>galleryRows.push({sku:key,revision:p.revision,position:index+1,image:photoKey(image)}));
    return [key,p.revision,p.sku,p.template,...p.name,...p.description,Math.round(p.unit*100),Math.round(p.setup*100),
      Number(p.active),photoKey(p.image),now,Number(p.featured),p.quoteRevision,p.salePrice===null?null:Math.round(p.salePrice*100),Number(p.clearance),p.necklaceRatesMinor?JSON.stringify(p.necklaceRatesMinor):null,p.necklaceOptions?JSON.stringify(p.necklaceOptions):null,JSON.stringify([p.categoryId,p.subcategoryId]),p.printDetails?JSON.stringify(p.printDetails):null,JSON.stringify(p.merchandising??{}),JSON.stringify(p.gallery)];
  });
  const writes:D1PreparedStatement[]=[...before];
  // Four complete versions fit within D1's 100-parameter limit.
  for(let start=0;start<versions.length;start+=4){
    const group=versions.slice(start,start+4);
    const values=group.map(version=>'('+version.map(()=>'?').join(',')+')').join(',');
    writes.push(db.prepare(insertProductRevision+' VALUES '+values).bind(...group.flat()));
  }
  const publicFonts=new Set<string>();
  for(const {product} of pending)if(product.active && product.necklaceOptions)
    for(const group of ['latinFont','arabicFont'])for(const font of Object.values(product.necklaceOptions[group]??{}))
      if(font.fontKey)publicFonts.add(font.fontKey);
  if(publicFonts.size)writes.push(db.prepare('INSERT OR IGNORE INTO shop_necklace_fonts (font_key) SELECT value FROM json_each(?)').bind(JSON.stringify([...publicFonts])));
  const chainAssets=new Map<string,string[]>();
  for(const {product} of pending)if(product.active)for(const option of Object.values(product.necklaceOptions?.chainStyle??{})){
    if(option.photoKey)chainAssets.set('photo/'+option.photoKey,['photo',option.photoKey]);
    if(option.modelKey)chainAssets.set('model/'+option.modelKey,['model',option.modelKey]);
  }
  if(chainAssets.size)writes.push(db.prepare(`INSERT OR IGNORE INTO shop_necklace_chain_assets (kind,asset_key)
    SELECT json_extract(value,'$[0]'),json_extract(value,'$[1]') FROM json_each(?)`).bind(JSON.stringify([...chainAssets.values()])));
  if(galleryRows.length)writes.push(db.prepare(`INSERT INTO shop_product_gallery (sku_key,revision,position,image_key)
    SELECT json_extract(value,'$.sku'), json_extract(value,'$.revision'), json_extract(value,'$.position'), json_extract(value,'$.image')
    FROM json_each(?)`).bind(JSON.stringify(galleryRows)));
  const alerts:{index:number;source:string}[]=[];
  for(const {product,prior,stockEdits,thresholdEdits} of pending){
    if(product.template!=='name-necklace' && prior?.template!=='name-necklace')continue;
    const sku=product.sku.toLowerCase();
    writes.push(...stockWrites(db,product,prior,stockEdits,now));
    if(thresholdEdits.length)writes.push(thresholdWrite(db,sku,thresholdEdits));
    const drops=stockEdits.flatMap(e=>e.expected!==null && e.quantity!==null && e.quantity<e.expected?
      [{sku,key:e.key,quantity:e.expected-e.quantity}]:[]);
    if(drops.length){
      const source='catalogue/'+sku+'/'+product.revision;
      alerts.push({index:writes.length,source});
      writes.push(recordStockDrops(db,JSON.stringify(drops),source,now));
    }
  }
  try {
    // Gallery membership, covers and listing revisions commit together, including a bulk import.
    const results=await db.batch(writes);
    return alerts.filter(a=>results[a.index].meta.changes>0).map(a=>a.source);
  } catch(error) {
    if(String(error).includes('chain_stock_state'))throw new CatalogueError('threshold_conflict',409,'chainThresholdEdits');
    if(String(error).includes('chain_stock_count_range'))throw new CatalogueError('stock_conflict',409,'necklaceOptions');
    const current=await currentCatalogue(db);
    for(const {product,prior,row} of pending) {
      if(current.get(product.sku.toLowerCase())?.revision!==prior?.revision) {
        throw new CatalogueError(prior?'revision_conflict':'duplicate_sku',409,prior?'revision':'sku',row);
      }
    }
    throw error;
  }
}
export type CatalogueGuard = {references:{key:string; revision:number}[]; stale:string[]; closed:string[]; policy:Availability};
export const catalogueChanged = (skus:string[],language:string) => Response.json({
  error:language==='ar'?'تغيّرت بيانات بعض المنتجات. راجع سلّتك قبل طلب عرض السعر.':'Some product details changed. Review your bag before requesting a quote.',
  field:'lines',reason:'catalogue_changed',skus:[...new Set(skus)]
},{status:409,headers:{'Cache-Control':'no-store'}});

export const newerCatalogueVersions="SELECT DISTINCT v.sku FROM json_each(?) j JOIN shop_product_versions v ON v.sku_key=json_extract(j.value,'$.key') WHERE COALESCE(v.quote_revision,v.revision)>json_extract(j.value,'$.revision')";

type SubmittedLine = {sku?:unknown; product?:{sku?:unknown;revision?:unknown}|null};
// Resolve only identity/revision from the browser. All listing text, prices and photos come from storage.
export async function resolveShopSubmission(db:D1Database,lines:SubmittedLine[],policy:Availability):Promise<CatalogueGuard> {
  const references=lines.map(line=>{
    if(!line || !isShopItem(line.sku))throw new CatalogueError('invalid_field',400,'lines');
    const sku=line.product==null?line.sku:line.product.sku;
    const revision=line.product==null?0:line.product.revision;
    if(typeof sku!=='string' || !validSku(sku) || typeof revision!=='number' || !Number.isSafeInteger(revision) || revision<0)throw new CatalogueError('invalid_field',400,'lines');
    return {key:sku.toLowerCase(),revision};
  });
  // At most one head and one requested revision per line. Past versions are needed for exact receipt retries.
  const query='WITH requested AS (SELECT json_extract(value,\'$.key\') AS sku_key,json_extract(value,\'$.revision\') AS rev FROM json_each(?)), heads AS (SELECT sku_key,MAX(revision) AS rev FROM shop_product_versions WHERE sku_key IN (SELECT sku_key FROM requested) GROUP BY sku_key) SELECT v.* FROM shop_product_versions v JOIN (SELECT * FROM requested UNION SELECT * FROM heads) r ON v.sku_key=r.sku_key AND v.revision=r.rev';
  const {results}=await db.prepare(query).bind(JSON.stringify(references)).all<Row>();
  const history=new Map<string,Product>(),heads=new Map<string,Product>();
  for(const row of results){
    const p=storedProduct(row);
    history.set(row.sku_key+':'+row.revision,p);
    if((heads.get(row.sku_key)?.revision||0)<row.revision)heads.set(row.sku_key,p);
  }
  const stale:string[]=[],closed:string[]=[];
  for(const [i,{key,revision}] of references.entries()){
    const line=lines[i],original=templateProduct(key);
    const selected=revision===0?original:history.get(key+':'+revision);
    const current=heads.get(key)||original;
    if(!selected || selected.template!==line.sku)throw new CatalogueError('invalid_field',400,'lines');
    if(!selected.active || !current?.active || current.quoteRevision!==selected.quoteRevision)stale.push(selected.sku);
    else if(current.printDetails?.quoteOnly||!shopProductOpen(current,policy))closed.push(selected.sku);
    // Older shop clients can send the display revision. Canonicalise it to the same order and idempotency key.
    references[i].revision=selected.quoteRevision;
    if(selected.quoteRevision>0)line.product={...customerProduct(selected),revision:selected.quoteRevision};
    else delete line.product; // Preserve legacy enquiry fingerprints for untouched templates.
  }
  return {references,stale,closed,policy};
}
