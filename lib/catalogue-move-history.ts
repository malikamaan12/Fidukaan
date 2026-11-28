import {moveHistoryCsv} from './catalogue-move-csv';
import {historyOption,moveHeaderPage,moveHistoryFilters,moveItemPage,type MoveHistoryFilters} from './catalogue-move-query';
import type {CategoryPath,Taxonomy} from './catalogue-categories';
import {CatalogueError} from './catalogue-error';
import {validSku} from './shop-product';

type Names=[string,string];
export type PathInfo=CategoryPath & {categoryName:Names|null;subcategoryName:Names|null};

export function snapshotPath(taxonomy:Taxonomy,path:CategoryPath):PathInfo {
  const category=taxonomy.categories.find(c=>c.id===path.categoryId);
  const subcategory=category?.subcategories.find(s=>s.id===path.subcategoryId);
  return {categoryId:path.categoryId,subcategoryId:path.subcategoryId,
    categoryName:category?[...category.name]:null,subcategoryName:subcategory?[...subcategory.name]:null};
}

const uuid=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;
const invalid=(field:string)=>new CatalogueError('invalid_field',400,field);

export function readMoveId(raw:unknown):string {
  if(typeof raw!=='string'||!uuid.test(raw))throw invalid('id');
  return raw.toLowerCase();
}

// Unfiltered version-one cursors still work for staff with an open history tab.
// Filtered tokens include the complete normalized query, so they cannot skip rows in another result.
function cursorScope(filters:MoveHistoryFilters):(string|number)[] {
  const fields=[filters.skuQuery,filters.category,filters.from,filters.to,filters.status];
  return fields.some(Boolean)?[2,...fields]:[1];
}
function cursor(parts:(string|number)[]) {
  return btoa(JSON.stringify(parts)).replace(/=/g,'').replace(/\+/g,'-').replace(/\//g,'_');
}
function position(raw:string,field:'after'|'before',scope:(string|number)[]):[unknown,unknown] {
  if(!/^[a-zA-Z0-9_-]{1,720}$/.test(raw))throw invalid(field);
  let values:unknown;
  try{values=JSON.parse(atob(raw.replace(/-/g,'+').replace(/_/g,'/')));}catch{throw invalid(field);}
  if(!Array.isArray(values)||values.length!==scope.length+2||scope.some((v,i)=>values[i]!==v)||
    values.some(v=>typeof v!=='string'&&(typeof v!=='number'||!Number.isSafeInteger(v))))throw invalid(field);
  try{if(cursor(values)!==raw)throw invalid(field);}catch{throw invalid(field);}
  return [values[scope.length],values[scope.length+1]];
}

async function listMoves(db:D1Database,filters:MoveHistoryFilters,before:string|null) {
  const scope=cursorScope(filters);
  let cut:{time:number;id:string}|null=null;
  if(before!==null){
    const [time,id]=position(before,'before',scope);
    if(typeof time!=='number'||time<0||typeof id!=='string'||!uuid.test(id)||id!==id.toLowerCase())throw invalid('before');
    cut={time,id};
  }
  const {moves,more}=await moveHeaderPage(db,filters,cut);
  const last=moves[moves.length-1];
  return {moves,nextBefore:more?cursor([...scope,last.createdAt,last.id]):null};
}

async function moveDetail(db:D1Database,filters:MoveHistoryFilters,id:string,after:string|null) {
  const scope=cursorScope(filters);
  let cut:string|null=null;
  if(after!==null){
    const [parent,key]=position(after,'after',scope);
    if(parent!==id||typeof key!=='string'||!validSku(key)||key!==key.toLowerCase())throw invalid('after');
    cut=key;
  }
  const {move,items,more}=await moveItemPage(db,filters,id,cut);
  const last=items[items.length-1];
  return {move,items,nextAfter:more?cursor([...scope,id,last.sku.toLowerCase()]):null};
}

export async function readMoveHistory(db:D1Database,url:URL) {
  const params=url.searchParams,filters=moveHistoryFilters(params);
  const id=historyOption(params,'id'),before=historyOption(params,'before'),after=historyOption(params,'after');
  const sku=historyOption(params,'sku'),format=historyOption(params,'format')??'json',lang=historyOption(params,'lang');
  if(format==='csv'){
    if(id!==null||before!==null||after!==null||sku!==null)throw invalid('format');
    if(lang!==null&&lang!=='en'&&lang!=='ar')throw invalid('lang');
    return moveHistoryCsv(db,filters,lang??'en');
  }
  if(format!=='json')throw invalid('format');
  const json=(value:unknown)=>Response.json(value,{headers:{'Cache-Control':'private, no-store'}});
  if(id!==null){
    const moveId=readMoveId(id);
    if(before!==null)throw invalid('before');
    if(sku!==null){
      if(after!==null)throw invalid('after');
      if(!validSku(sku)||['skuQuery','category','from','to','status'].some(key=>params.has(key)))throw invalid('sku');
      const included=await db.prepare(`SELECT EXISTS (SELECT 1 FROM shop_catalogue_move_items i
        WHERE i.move_id=m.id AND i.sku_key=?) AS included FROM shop_catalogue_moves m WHERE m.id=?`)
        .bind(sku.toLowerCase(),moveId).first<number>('included');
      if(included===null)throw new CatalogueError('not_found',404,'id');
      return json({moveId,included:included===1});
    }
    return json(await moveDetail(db,filters,moveId,after));
  }
  if(sku!==null)throw invalid('id');
  if(after!==null)throw invalid('after');
  return json(await listMoves(db,filters,before));
}
