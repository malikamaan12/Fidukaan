import {moveHistoryCsv} from './catalogue-move-csv';
import {encodeMoveSnapshot,historyOption,moveExportSnapshot,moveHeaderPage,moveHistoryFilters,moveItemPage,readMoveSnapshot,
  type MoveHistoryFilters,type MoveReportSnapshot} from './catalogue-move-query';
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

const originalFilters=['skuQuery','category','from','to','status'] as const;
const directionFilters=['fromCategory','fromSubcategory','toCategory','toSubcategory'] as const;
const filterKeys=[...originalFilters,...directionFilters] as const;

function cursor(parts:(string|number)[]) {
  return btoa(JSON.stringify(parts)).replace(/=/g,'').replace(/\+/g,'-').replace(/\//g,'_');
}

function nextCursor(filters:MoveHistoryFilters,snapshot:string,first:string|number,second:string) {
  return cursor([3,...filterKeys.map(key=>filters[key]),snapshot,first,second]);
}

function position(raw:string,field:'after'|'before',filters:MoveHistoryFilters,snapshot:MoveReportSnapshot|null) {
  if(!/^[a-zA-Z0-9_-]{1,1536}$/.test(raw))throw invalid(field);
  let values:unknown;
  try{values=JSON.parse(atob(raw.replace(/-/g,'+').replace(/_/g,'/')));}catch{throw invalid(field);}
  if(!Array.isArray(values)||values.some(v=>typeof v!=='string'&&!Number.isSafeInteger(v)))throw invalid(field);
  try{if(cursor(values)!==raw)throw invalid(field);}catch{throw invalid(field);}

  // Earlier clients did not pin a snapshot. Only accept their tokens for the scope
  // they originally supported, then upgrade the continuation to a pinned token.
  const fields=filterKeys.map(key=>filters[key]);
  if(values[0]===3){
    if(values.length!==fields.length+4||fields.some((value,i)=>values[i+1]!==value))throw invalid(field);
    const encoded=values[fields.length+1];
    if(typeof encoded!=='string')throw invalid(field);
    let pinned:MoveReportSnapshot|null;
    try{pinned=readMoveSnapshot(encoded);}catch{throw invalid(field);}
    if(!pinned||encodeMoveSnapshot(pinned)!==encoded)throw invalid(field);
    if(snapshot&&encodeMoveSnapshot(snapshot)!==encoded)throw invalid('snapshot');
    snapshot=pinned;
  }else{
    if(directionFilters.some(key=>filters[key]))throw invalid(field);
    const old=originalFilters.map(key=>filters[key]);
    const scope=old.some(Boolean)?[2,...old]:[1];
    if(values.length!==scope.length+2||scope.some((value,i)=>values[i]!==value))throw invalid(field);
  }
  return {first:values[values.length-2],second:values[values.length-1],snapshot};
}

async function listMoves(db:D1Database,filters:MoveHistoryFilters,before:string|null,snapshot:MoveReportSnapshot|null) {
  let cut:{time:number;id:string}|null=null;
  if(before!==null){
    const {first:time,second:id,snapshot:pinned}=position(before,'before',filters,snapshot);
    if(typeof time!=='number'||time<0||typeof id!=='string'||!uuid.test(id)||id!==id.toLowerCase())throw invalid('before');
    cut={time,id};snapshot=pinned;
  }
  const result=await moveHeaderPage(db,filters,cut,snapshot);
  const {moves,more,totals}=result,last=moves[moves.length-1],encoded=encodeMoveSnapshot(result.snapshot);
  return {moves,nextBefore:more?nextCursor(filters,encoded,last.createdAt,last.id):null,totals,snapshot:encoded};
}

async function moveDetail(db:D1Database,filters:MoveHistoryFilters,id:string,after:string|null,snapshot:MoveReportSnapshot|null) {
  let cut:string|null=null;
  if(after!==null){
    const {first:parent,second:key,snapshot:pinned}=position(after,'after',filters,snapshot);
    if(parent!==id||typeof key!=='string'||!validSku(key)||key!==key.toLowerCase())throw invalid('after');
    cut=key;snapshot=pinned;
  }
  const current=snapshot??await moveExportSnapshot(db),encoded=encodeMoveSnapshot(current);
  const {move,items,more}=await moveItemPage(db,filters,id,cut,current);
  const last=items[items.length-1];
  return {move,items,nextAfter:more?nextCursor(filters,encoded,id,last.sku.toLowerCase()):null,snapshot:encoded};
}

export async function readMoveHistory(db:D1Database,url:URL) {
  const params=url.searchParams,filters=moveHistoryFilters(params);
  const id=historyOption(params,'id'),before=historyOption(params,'before'),after=historyOption(params,'after');
  const sku=historyOption(params,'sku'),format=historyOption(params,'format')??'json',lang=historyOption(params,'lang');
  const snapshot=historyOption(params,'snapshot');
  if(format==='csv'){
    if(id!==null||before!==null||after!==null||sku!==null)throw invalid('format');
    if(lang!==null&&lang!=='en'&&lang!=='ar')throw invalid('lang');
    return moveHistoryCsv(db,filters,lang??'en',readMoveSnapshot(snapshot));
  }
  if(format!=='json')throw invalid('format');
  const json=(value:unknown)=>Response.json(value,{headers:{'Cache-Control':'private, no-store'}});
  if(id!==null){
    const moveId=readMoveId(id);
    if(before!==null)throw invalid('before');
    if(sku!==null){
      if(after!==null)throw invalid('after');
      if(!validSku(sku)||snapshot!==null||filterKeys.some(key=>params.has(key)))throw invalid('sku');
      const included=await db.prepare(`SELECT EXISTS (SELECT 1 FROM shop_catalogue_move_items i
        WHERE i.move_id=m.id AND i.sku_key=?) AS included FROM shop_catalogue_moves m WHERE m.id=?`)
        .bind(sku.toLowerCase(),moveId).first<number>('included');
      if(included===null)throw new CatalogueError('not_found',404,'id');
      return json({moveId,included:included===1});
    }
    return json(await moveDetail(db,filters,moveId,after,readMoveSnapshot(snapshot)));
  }
  if(sku!==null)throw invalid('id');
  if(after!==null)throw invalid('after');
  return json(await listMoves(db,filters,before,readMoveSnapshot(snapshot)));
}
