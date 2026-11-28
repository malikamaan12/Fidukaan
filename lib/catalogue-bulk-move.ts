import {assignedPath,readTaxonomy,storedCategoryPath,taxonomyQuery,type CategoryPath,type TaxonomyRow} from './catalogue-categories';
import {CatalogueError} from './catalogue-error';
import {insertProductRevision} from './catalogue-store';
import {baseProduct,validSku} from './shop-product';

type Selection={sku:string;key:string;expectedRevision:number};
type Head={sku_key:string;sku:string;template:string;revision:number;category_path:string|null};
type Member={sku:string;key:string;revision:number;move:boolean;seed?:{names:string[];descriptions:string[];unit:number;setup:number}};
export class CatalogueMoveConflict extends CatalogueError {
  constructor(readonly skus:string[]){super('bulk_conflict',409,'items');}
}

function readSelection(value:unknown):Selection[] {
  if(!Array.isArray(value)||!value.length)throw new CatalogueError('invalid_field',400,'items');
  const seen=new Set<string>();
  return value.map((item,index)=>{
    if(!item||typeof item!=='object'||typeof item.sku!=='string'||!validSku(item.sku))
      throw new CatalogueError('invalid_sku',400,'sku',index+1);
    const {sku,expectedRevision}=item,key=sku.toLowerCase();
    if(seen.has(key))throw new CatalogueError('duplicate_row',400,'sku',index+1);
    if(!Number.isSafeInteger(expectedRevision)||expectedRevision<0)throw new CatalogueError('invalid_field',400,'revision',index+1);
    seen.add(key);
    return {sku,key,expectedRevision};
  });
}

// Read only the metadata needed for the chosen SKUs. Revision zero is a built-in listing
// which has not yet acquired a stored catalogue version.
const selectedHeads=`SELECT p.sku_key,p.sku,p.template,p.revision,p.category_path FROM json_each(?) s
  JOIN shop_product_versions p ON p.sku_key=s.value AND p.revision=(
    SELECT MAX(v.revision) FROM shop_product_versions v WHERE v.sku_key=s.value)`;

function planMove(items:Selection[],heads:Head[],destination:CategoryPath):Member[] {
  const stored=new Map(heads.map(h=>[h.sku_key,h])),conflicts:string[]=[],plan:Member[]=[];
  for(const {sku,key,expectedRevision} of items){
    const head=stored.get(key),original=head?null:baseProduct(key);
    if(!head&&!original){conflicts.push(sku);continue;}
    const revision=head?.revision??0,path=storedCategoryPath(head?.template??key,head?.category_path);
    const move=path.categoryId!==destination.categoryId||path.subcategoryId!==destination.subcategoryId;
    // An old request can be replayed when its intended result is already in place.
    if(expectedRevision>revision||(move&&revision!==expectedRevision)){conflicts.push(sku);continue;}
    const entry:Member={sku:head?.sku??key,key,revision,move};
    if(original&&move)entry.seed={names:original.name,descriptions:original.description,
      unit:Math.round(original.unit*100),setup:Math.round(original.setup*100)};
    plan.push(entry);
  }
  if(conflicts.length)throw new CatalogueMoveConflict(conflicts);
  return plan;
}

const chosen=`WITH chosen AS MATERIALIZED (
    SELECT json_extract(value,'$.key') AS sku_key,json_extract(value,'$.revision') AS revision,
      json_extract(value,'$.move') AS moving,json_extract(value,'$.seed') AS seed FROM json_each(?1)
  )`;
// Check every selected head, including those already at the destination, before inserting
// anything. Copy persisted fields verbatim; a merchandising move only advances the display revision.
const copyVersions=chosen+`, verified AS MATERIALIZED (
    SELECT NOT EXISTS(SELECT 1 FROM chosen c WHERE c.revision<>COALESCE((
      SELECT MAX(p.revision) FROM shop_product_versions p WHERE p.sku_key=c.sku_key),0)) AS ok
  ) `+insertProductRevision+`
  SELECT c.sku_key,c.revision+1,COALESCE(p.sku,c.sku_key),COALESCE(p.template,c.sku_key),
    COALESCE(p.name_en,json_extract(c.seed,'$.names[0]')),COALESCE(p.name_ar,json_extract(c.seed,'$.names[1]')),
    COALESCE(p.description_en,json_extract(c.seed,'$.descriptions[0]')),COALESCE(p.description_ar,json_extract(c.seed,'$.descriptions[1]')),
    COALESCE(p.unit_minor,json_extract(c.seed,'$.unit')),COALESCE(p.setup_minor,json_extract(c.seed,'$.setup')),
    COALESCE(p.active,1),p.image_key,?2,COALESCE(p.featured,0),COALESCE(p.quote_revision,p.revision,0),
    p.sale_price_minor,COALESCE(p.clearance,0),p.necklace_rates_minor,p.necklace_options,?3
  FROM chosen c LEFT JOIN shop_product_versions p ON p.sku_key=c.sku_key AND p.revision=c.revision
  WHERE c.moving=1 AND (SELECT ok FROM verified)`;

// Within the same D1 batch, changes() belongs to the preceding guarded insert. On a
// conflict neither statement writes, including when another editor already created a gallery.
const copyGallery=chosen+` INSERT INTO shop_product_gallery (sku_key,revision,position,image_key)
  SELECT g.sku_key,g.revision+1,g.position,g.image_key FROM chosen c
  JOIN shop_product_gallery g ON g.sku_key=c.sku_key AND g.revision=c.revision
  WHERE c.moving=1 AND changes()>0`;

function result(plan:Member[],destination:CategoryPath) {
  const moved=plan.filter(p=>p.move).length;
  return {moved,unchanged:plan.length-moved,products:plan.map(p=>({
    sku:p.sku,revision:p.revision+Number(p.move),...destination
  }))};
}

export async function moveCatalogueProducts(db:D1Database,input:Record<string,unknown>) {
  const items=readSelection(input.items);
  if(typeof input.categoryId!=='string'||!input.categoryId)throw new CatalogueError('invalid_category',400,'categoryId');
  const keys=JSON.stringify(items.map(s=>s.key)),headsQuery=db.prepare(selectedHeads).bind(keys);
  const [heads,tree]=await db.batch([headsQuery,db.prepare(taxonomyQuery)]);
  const destination=assignedPath({categoryId:input.categoryId,subcategoryId:input.subcategoryId??null},
    {categoryId:null,subcategoryId:null},readTaxonomy(tree.results[0] as TaxonomyRow|undefined));
  const plan=planMove(items,heads.results as Head[],destination);
  if(!plan.some(p=>p.move))return result(plan,destination);
  const changes=JSON.stringify(plan.map(({key,revision,move,seed})=>({key,revision,move,seed})));
  const path=JSON.stringify([destination.categoryId,destination.subcategoryId]);
  const [write]=await db.batch([db.prepare(copyVersions).bind(changes,Date.now(),path),db.prepare(copyGallery).bind(changes)]);
  if(write.meta.changes>0)return result(plan,destination);
  // Another write won after the first read. Distinguish a successful replay from a conflict
  // and identify the changed SKUs for the staff member's review.
  const latest=planMove(items,(await headsQuery.all<Head>()).results,destination);
  if(!latest.some(p=>p.move))return result(latest,destination);
  throw new CatalogueMoveConflict(latest.filter((p,i)=>p.revision!==plan[i].revision).map(p=>p.sku));
}

