import {isShopItem,shopImage,shopItems} from './shop-catalogue';
import {baseProduct,cataloguePhotoPrefix,photoKey,validPair,validRate,validSku} from './shop-product';

type Template = keyof typeof shopItems;
export type Product = {
  sku:string; template:string; group:string; name:string[]; description:string[];
  unit:number; setup:number; active:boolean; image:string; revision:number;
};
type Row = {
  sku_key:string; revision:number; sku:string; template:Template; name_en:string; name_ar:string;
  description_en:string; description_ar:string; unit_minor:number; setup_minor:number; active:number; image_key:string|null;
};
export class CatalogueError extends Error {
  constructor(readonly code:string, readonly status=400, readonly field?:string, readonly row?:number) {
    super(code);
  }
}
export type Edit = {product:unknown; expectedRevision:unknown; row?:number};
type Pending = {product:Product; prior:Product|undefined; row?:number};
const headRows = 'SELECT v.* FROM shop_product_versions v JOIN (SELECT sku_key,MAX(revision) AS revision FROM shop_product_versions GROUP BY sku_key) h USING (sku_key,revision) ORDER BY sku_key';
export const templateProducts = () => Object.keys(shopItems).map(key=>baseProduct(key) as Product);
function storedProduct(row:Row):Product {
  return {sku:row.sku,template:row.template,group:shopItems[row.template].group,
    name:[row.name_en,row.name_ar],description:[row.description_en,row.description_ar],
    unit:row.unit_minor/100,setup:row.setup_minor/100,active:!!row.active,
    image:row.image_key?cataloguePhotoPrefix+row.image_key:shopImage(row.template),revision:row.revision};
}
export async function currentCatalogue(db:D1Database) {
  const list = new Map(templateProducts().map(p=>[p.sku,p]));
  const {results} = await db.prepare(headRows).all<Row>();
  for (const row of results) list.set(row.sku_key,storedProduct(row));
  return list;
}

const reserved = new Set(['bag','collection','build-a-box']);
export function prepareEdits(edits:Edit[],current:Map<string,Product>):Pending[] {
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
    if(typeof setup!=='number' || !validRate(setup))return fail('invalid_field','setup');
    if(typeof active!=='boolean')return fail('invalid_field','active');
    const productImage=prior && photoKey(prior.image) ? prior.image : shopImage(template);
    const next:Product={sku:prior?.sku||sku,template,group:shopItems[template as Template].group,
      name:names,description:descriptions,unit:Math.round(unit*100)/100,setup:Math.round(setup*100)/100,active,
      image:productImage,revision:(prior?.revision||0)+1};
    return {product:next,prior,row};
  });
}

export async function writeEdits(db:D1Database,pending:Pending[]) {
  const insert=db.prepare('INSERT INTO shop_product_versions (sku_key,revision,sku,template,name_en,name_ar,description_en,description_ar,unit_minor,setup_minor,active,image_key,updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)');
  const now=Date.now();
  try {
    // The composite primary key makes competing edits conflict. D1 commits the batch as one transaction.
    await db.batch(pending.map(({product:p})=>insert.bind(p.sku.toLowerCase(),p.revision,p.sku,p.template,...p.name,...p.description,Math.round(p.unit*100),Math.round(p.setup*100),Number(p.active),photoKey(p.image),now)));
  } catch(error) {
    const current=await currentCatalogue(db);
    for(const {product,prior,row} of pending) {
      if(current.get(product.sku.toLowerCase())?.revision!==prior?.revision) {
        throw new CatalogueError(prior?'revision_conflict':'duplicate_sku',409,prior?'revision':'sku',row);
      }
    }
    throw error;
  }
}
export type CatalogueGuard = {references:{key:string; revision:number}[]; stale:string[]};
export const catalogueChanged = (skus:string[],language:string) => Response.json({
  error:language==='ar'?'تغيّرت بيانات بعض المنتجات. راجع سلّتك قبل طلب عرض السعر.':'Some product details changed. Review your bag before requesting a quote.',
  field:'lines',reason:'catalogue_changed',skus:[...new Set(skus)]
},{status:409,headers:{'Cache-Control':'no-store'}});

type SubmittedLine = {sku?:unknown; product?:{sku?:unknown;revision?:unknown}|null};
// Resolve only identity/revision from the browser. All listing text, prices and photos come from storage.
export async function resolveShopSubmission(db:D1Database,lines:SubmittedLine[]):Promise<CatalogueGuard> {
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
  const stale:string[]=[];
  for(const [i,{key,revision}] of references.entries()){
    const line=lines[i],original=baseProduct(key) as Product|null;
    const selected=revision===0?original:history.get(key+':'+revision);
    const current=heads.get(key)||original;
    if(!selected || selected.template!==line.sku)throw new CatalogueError('invalid_field',400,'lines');
    if(!selected.active || !current?.active || current.revision!==revision)stale.push(selected.sku);
    if(revision>0)line.product=selected;
    else delete line.product; // Preserve legacy enquiry fingerprints for untouched templates.
  }
  return {references,stale};
}
