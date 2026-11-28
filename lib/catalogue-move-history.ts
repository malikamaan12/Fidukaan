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

function option(params:URLSearchParams,field:string) {
  const values=params.getAll(field);
  if(values.length>1)throw invalid(field);
  return values[0]??null;
}

// Each token carries the immutable sort key and detail tokens also carry their parent move.
function cursor(parts:(string|number)[]) {
  return btoa(JSON.stringify(parts)).replace(/=/g,'').replace(/\+/g,'-').replace(/\//g,'_');
}

function cursorParts(raw:string,field:'after'|'before'):unknown[] {
  if(!/^[a-zA-Z0-9_-]{1,256}$/.test(raw))throw invalid(field);
  let parts:unknown;
  try {parts=JSON.parse(atob(raw.replace(/-/g,'+').replace(/_/g,'/')));}catch{throw invalid(field);}
  if(!Array.isArray(parts)||parts.length!==3||parts[0]!==1||
    parts.some(v=>typeof v==='number'?!Number.isSafeInteger(v):typeof v!=='string'||!/^[a-z0-9_-]{1,64}$/.test(v))
    ||cursor(parts)!==raw)throw invalid(field);
  return parts;
}

type MoveRow={id:string;created_at:number;undone_at:number|null;moved_count:number;unchanged_count:number;destination:string};
type ItemRow={sku_key:string;sku:string;name_en:string;name_ar:string;from_path:string;moved_revision:number};
const moveSelect='SELECT id,created_at,undone_at,moved_count,unchanged_count,destination FROM shop_catalogue_moves';

function moveInfo(row:MoveRow) {
  return {id:row.id,createdAt:row.created_at,undoneAt:row.undone_at,moved:row.moved_count,unchanged:row.unchanged_count,
    destination:JSON.parse(row.destination) as PathInfo};
}

async function listMoves(db:D1Database,before:string|null) {
  const args:(string|number)[]=[];
  if(before!==null){
    const [,time,id]=cursorParts(before,'before');
    if(typeof time!=='number'||!Number.isSafeInteger(time)||time<0||typeof id!=='string'||!uuid.test(id)||id!==id.toLowerCase())throw invalid('before');
    args.push(time,id);
  }
  const limit=10;
  const query=db.prepare(moveSelect+(args.length?' WHERE (created_at,id)<(?,?)':'')+' ORDER BY created_at DESC,id DESC LIMIT '+(limit+1));
  const {results}=await (args.length?query.bind(...args):query).all<MoveRow>();
  const page=results.slice(0,limit),last=page[page.length-1];
  return {moves:page.map(moveInfo),nextBefore:results.length>limit?cursor([1,last.created_at,last.id]):null};
}

async function moveDetail(db:D1Database,id:string,after:string|null) {
  const args=[id];
  if(after!==null){
    const [,moveId,key]=cursorParts(after,'after');
    if(moveId!==id||typeof key!=='string'||!validSku(key)||key!==key.toLowerCase())throw invalid('after');
    args.push(key);
  }
  const limit=25;
  const [header,data]=await db.batch([
    db.prepare(moveSelect+' WHERE id=?').bind(id),
    db.prepare('SELECT sku_key,sku,name_en,name_ar,from_path,moved_revision FROM shop_catalogue_move_items WHERE move_id=?'+
      (after!==null?' AND sku_key>?':'')+' ORDER BY sku_key LIMIT '+(limit+1)).bind(...args)
  ]);
  const move=header.results[0] as MoveRow|undefined;
  if(!move)throw new CatalogueError('not_found',404,'id');
  const rows=data.results as ItemRow[],page=rows.slice(0,limit),last=page[page.length-1];
  const items=page.map(r=>({sku:r.sku,name:[r.name_en,r.name_ar] as Names,from:JSON.parse(r.from_path) as PathInfo,movedRevision:r.moved_revision}));
  return {move:moveInfo(move),items,nextAfter:rows.length>limit?cursor([1,id,last.sku_key]):null};
}

export async function readMoveHistory(db:D1Database,url:URL) {
  const id=option(url.searchParams,'id'),before=option(url.searchParams,'before'),after=option(url.searchParams,'after');
  const sku=option(url.searchParams,'sku');
  if(id!==null){
    const moveId=readMoveId(id);
    if(before!==null)throw invalid('before');
    if(sku!==null){
      if(after!==null)throw invalid('after');
      if(!validSku(sku))throw invalid('sku');
      const included=await db.prepare(`SELECT EXISTS (SELECT 1 FROM shop_catalogue_move_items i
        WHERE i.move_id=m.id AND i.sku_key=?) AS included FROM shop_catalogue_moves m WHERE m.id=?`)
        .bind(sku.toLowerCase(),moveId).first<number>('included');
      if(included===null)throw new CatalogueError('not_found',404,'id');
      return {moveId,included:included===1};
    }
    return moveDetail(db,moveId,after);
  }
  if(sku!==null)throw invalid('id');
  if(after!==null)throw invalid('after');
  return listMoves(db,before);
}
