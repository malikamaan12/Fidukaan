import {assignedPath,readTaxonomy,storedCategoryPath,taxonomyQuery,type CategoryPath,type Taxonomy,type TaxonomyRow} from './catalogue-categories';
import {readMoveId,snapshotPath,type PathInfo} from './catalogue-move-history';
import {CatalogueError} from './catalogue-error';
import {insertProductRevision} from './catalogue-store';
import {baseProduct,validSku} from './shop-product';

type Selection={sku:string;key:string;expectedRevision:number};
type Head={sku_key:string;sku:string;template:string;revision:number;category_path:string|null};
type Member={sku:string;key:string;revision:number;move:boolean;target:(string|null)[];from?:PathInfo;seed?:{names:string[];descriptions:string[];unit:number;setup:number}};
export class CatalogueMoveConflict extends CatalogueError {
  constructor(readonly skus:string[],code:'bulk_conflict'|'undo_conflict'='bulk_conflict'){super(code,409,'items');}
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

function planMove(items:Selection[],heads:Head[],destination:CategoryPath,taxonomy:Taxonomy):Member[] {
  const stored=new Map(heads.map(h=>[h.sku_key,h])),conflicts:string[]=[],plan:Member[]=[];
  for(const {sku,key,expectedRevision} of items){
    const head=stored.get(key),original=head?null:baseProduct(key);
    if(!head&&!original){conflicts.push(sku);continue;}
    const revision=head?.revision??0,path=storedCategoryPath(head?.template??key,head?.category_path);
    const move=path.categoryId!==destination.categoryId||path.subcategoryId!==destination.subcategoryId;
    // An old request can be replayed when its intended result is already in place.
    if(expectedRevision>revision||(move&&revision!==expectedRevision)){conflicts.push(sku);continue;}
    const entry:Member={sku:head?.sku??key,key,revision,move,target:[destination.categoryId,destination.subcategoryId]};
    if(move)entry.from=snapshotPath(taxonomy,path);
    if(original&&move)entry.seed={names:original.name,descriptions:original.description,
      unit:Math.round(original.unit*100),setup:Math.round(original.setup*100)};
    plan.push(entry);
  }
  if(conflicts.length)throw new CatalogueMoveConflict(conflicts);
  return plan;
}

const chosen = `WITH chosen AS MATERIALIZED (
  SELECT json_extract(value,'$.key') AS sku_key, json_extract(value,'$.revision') AS revision,
    json_extract(value,'$.move') AS moving, json_extract(value,'$.seed') AS seed,
    json_extract(value,'$.target') AS target, json_extract(value,'$.from') AS from_path
  FROM json_each(?1)
)`;

// Both directions create a classification-only revision from the latest product fields.
// In particular, merchandising changes keep the quote revision, gallery and stock identity.
const copyRows = insertProductRevision + `
  SELECT c.sku_key,c.revision+1,COALESCE(p.sku,c.sku_key),COALESCE(p.template,c.sku_key),
    COALESCE(p.name_en,json_extract(c.seed,'$.names[0]')),COALESCE(p.name_ar,json_extract(c.seed,'$.names[1]')),
    COALESCE(p.description_en,json_extract(c.seed,'$.descriptions[0]')),COALESCE(p.description_ar,json_extract(c.seed,'$.descriptions[1]')),
    COALESCE(p.unit_minor,json_extract(c.seed,'$.unit')),COALESCE(p.setup_minor,json_extract(c.seed,'$.setup')),
    COALESCE(p.active,1),p.image_key,?2,COALESCE(p.featured,0),COALESCE(p.quote_revision,p.revision,0),
    p.sale_price_minor,COALESCE(p.clearance,0),p.necklace_rates_minor,p.necklace_options,c.target,p.print_details,p.merchandising,p.gallery_json
  FROM chosen c LEFT JOIN shop_product_versions p ON p.sku_key=c.sku_key AND p.revision=c.revision
  WHERE c.moving=1 AND (SELECT ok FROM verified)`;

const copyForward = chosen + `, verified AS MATERIALIZED (
  SELECT NOT EXISTS(SELECT 1 FROM chosen c WHERE c.revision<>COALESCE((
    SELECT MAX(p.revision) FROM shop_product_versions p WHERE p.sku_key=c.sku_key),0))
    AND COALESCE((SELECT revision FROM shop_catalogue_taxonomy WHERE id=1),0)=?3 AS ok
) ` + copyRows;

const recordMove = `INSERT INTO shop_catalogue_moves(id,created_at,destination,moved_count,unchanged_count)
  SELECT ?1,?2,?3,?4,?5 WHERE changes()=?4`;
const recordItems = chosen + ` INSERT INTO shop_catalogue_move_items
    (move_id,sku_key,sku,name_en,name_ar,from_path,moved_revision)
  SELECT ?2,c.sku_key,p.sku,p.name_en,p.name_ar,c.from_path,p.revision
  FROM chosen c JOIN shop_product_versions p ON p.sku_key=c.sku_key AND p.revision=c.revision+1
  WHERE c.moving=1 AND changes()=1`;

// These statements immediately follow the journal item write in the same transaction.
// A replay or a rejected operation has written zero items, including for SKUs with galleries.
function copyGallery(revision:'moved_revision'|'undone_revision') {
  return `INSERT INTO shop_product_gallery (sku_key,revision,position,image_key)
    SELECT g.sku_key,i.${revision},g.position,g.image_key
    FROM shop_catalogue_move_items i JOIN shop_product_gallery g
      ON g.sku_key=i.sku_key AND g.revision=i.${revision}-1
    WHERE i.move_id=? AND changes()>0`;
}

function result(plan:Member[],destination:CategoryPath,moveId:string|null) {
  const moved=plan.filter(p=>p.move).length;
  return {moveId,moved,unchanged:plan.length-moved,products:plan.map(p=>({
    sku:p.sku,revision:p.revision+Number(p.move),...destination
  }))};
}

export async function moveCatalogueProducts(db:D1Database,input:Record<string,unknown>) {
  const items=readSelection(input.items);
  if(typeof input.categoryId!=='string'||!input.categoryId)throw new CatalogueError('invalid_category',400,'categoryId');
  const keys=JSON.stringify(items.map(s=>s.key));
  const headsQuery=db.prepare(selectedHeads).bind(keys);
  let previous:Member[]|undefined;
  // A concurrent taxonomy rename can be retried with its new bilingual labels.
  for(let attempt=0;attempt<2;attempt++){
    const [heads,tree]=await db.batch([headsQuery,db.prepare(taxonomyQuery)]);
    const taxonomy=readTaxonomy(tree.results[0] as TaxonomyRow|undefined);
    const destination=assignedPath({categoryId:input.categoryId,subcategoryId:input.subcategoryId??null},
      {categoryId:null,subcategoryId:null},taxonomy);
    const plan=planMove(items,heads.results as Head[],destination,taxonomy);
    const moved=plan.filter(p=>p.move).length;
    if(!moved)return result(plan,destination,null);
    if(previous){
      const changed=plan.filter((p,i)=>p.revision!==previous![i].revision);
      if(changed.length)throw new CatalogueMoveConflict(changed.map(p=>p.sku));
    }
    const moveId=crypto.randomUUID(),now=Date.now();
    const data=JSON.stringify(plan),dest=JSON.stringify(snapshotPath(taxonomy,destination));
    const [write]=await db.batch([
      db.prepare(copyForward).bind(data,now,taxonomy.revision),
      db.prepare(recordMove).bind(moveId,now,dest,moved,plan.length-moved),
      db.prepare(recordItems).bind(data,moveId),
      db.prepare(copyGallery('moved_revision')).bind(moveId)
    ]);
    if(write.meta.changes===moved)return result(plan,destination,moveId);
    previous=plan;
  }
  throw new CatalogueError('taxonomy_conflict',409,'revision');
}

// The first write of an undo checks the latest product versions inside the D1 transaction.
// Only classification changes count. A later bulk move and its matching undo cancel
// each other, so staff can unwind overlapping moves in reverse order.
const undoCandidates = `WITH batch AS MATERIALIZED (
    SELECT id,destination,moved_count FROM shop_catalogue_moves WHERE id=?1 AND undone_at IS NULL
  ), chosen AS MATERIALIZED (
    SELECT i.sku_key,i.sku,i.moved_revision,p.revision,p.category_path,b.destination,1 AS moving,NULL AS seed,
      json_array(json_extract(i.from_path,'$.categoryId'),json_extract(i.from_path,'$.subcategoryId')) AS target
    FROM batch b JOIN shop_catalogue_move_items i ON i.move_id=b.id
    LEFT JOIN shop_product_versions p ON p.sku_key=i.sku_key AND p.revision=(
      SELECT MAX(h.revision) FROM shop_product_versions h WHERE h.sku_key=i.sku_key)
  ), conflicts AS MATERIALIZED (
    SELECT c.sku FROM chosen c
    WHERE c.revision IS NULL
      OR json_extract(c.category_path,'$[0]') IS NOT json_extract(c.destination,'$.categoryId')
      OR json_extract(c.category_path,'$[1]') IS NOT json_extract(c.destination,'$.subcategoryId')
      OR EXISTS (
        SELECT 1 FROM shop_product_versions v
        JOIN shop_product_versions prev ON prev.sku_key=v.sku_key AND prev.revision=v.revision-1
        WHERE v.sku_key=c.sku_key AND v.revision>c.moved_revision
          AND (json_extract(v.category_path,'$[0]') IS NOT json_extract(prev.category_path,'$[0]')
            OR json_extract(v.category_path,'$[1]') IS NOT json_extract(prev.category_path,'$[1]'))
          AND NOT EXISTS (
            SELECT 1 FROM shop_catalogue_move_items j WHERE j.sku_key=c.sku_key AND j.undone_revision IS NOT NULL
              AND (j.moved_revision=v.revision OR j.undone_revision=v.revision)
          )
      )
  )`;
const restoreVersions = undoCandidates + `, verified AS MATERIALIZED (
    SELECT (SELECT COUNT(*) FROM chosen)=(SELECT moved_count FROM batch) AND NOT EXISTS(SELECT 1 FROM conflicts) AS ok
  ) ` + copyRows;
const markUndone = `UPDATE shop_catalogue_moves SET undone_at=MAX(created_at,?2)
  WHERE id=?1 AND undone_at IS NULL AND changes()=moved_count`;
const markRestoredItems = `UPDATE shop_catalogue_move_items SET undone_revision=(
    SELECT MAX(v.revision) FROM shop_product_versions v WHERE v.sku_key=shop_catalogue_move_items.sku_key)
  WHERE move_id=? AND undone_revision IS NULL AND changes()=1`;
const restoredProducts = `SELECT sku,undone_revision AS revision,json_extract(from_path,'$.categoryId') AS categoryId,
  json_extract(from_path,'$.subcategoryId') AS subcategoryId FROM shop_catalogue_move_items
  WHERE move_id=? AND undone_revision IS NOT NULL ORDER BY sku_key`;

export async function undoCatalogueMove(db:D1Database,rawId:unknown) {
  const id=readMoveId(rawId);
  const now=Date.now();
  const [write,,,,header,restored,conflicts]=await db.batch([
    db.prepare(restoreVersions).bind(id,now),
    db.prepare(markUndone).bind(id,now),
    db.prepare(markRestoredItems).bind(id),
    db.prepare(copyGallery('undone_revision')).bind(id),
    db.prepare('SELECT undone_at FROM shop_catalogue_moves WHERE id=?').bind(id),
    db.prepare(restoredProducts).bind(id),
    db.prepare(undoCandidates+' SELECT sku FROM conflicts ORDER BY sku').bind(id)
  ]);
  const receipt=header.results[0] as {undone_at:number|null}|undefined;
  if(!receipt)throw new CatalogueError('move_not_found',404,'moveId');
  if(conflicts.results.length)throw new CatalogueMoveConflict((conflicts.results as {sku:string}[]).map(row=>row.sku),'undo_conflict');
  if(receipt.undone_at===null)throw new CatalogueError('storage_unavailable',503);
  return {moveId:id,restored:write.meta.changes,alreadyUndone:write.meta.changes===0,undoneAt:receipt.undone_at,products:restored.results};
}
