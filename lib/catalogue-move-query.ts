import {CatalogueError} from './catalogue-error';
import type {PathInfo} from './catalogue-move-history';
import {qatarDateBounds} from './qatar-calendar';

export type MoveHistoryFilters = {
  skuQuery:string; category:string; from:string; to:string; status:''|'applied'|'undone';
  start:number|null; end:number|null;
};
export function historyOption(params:URLSearchParams,field:string) {
  const values=params.getAll(field);
  if(values.length>1)throw new CatalogueError('invalid_field',400,field);
  return values[0]??null;
}

export function moveHistoryFilters(params:URLSearchParams):MoveHistoryFilters {
  const fragment=(historyOption(params,'skuQuery')??'').trim();
  const category=historyOption(params,'category')??'';
  const from=historyOption(params,'from')??'',to=historyOption(params,'to')??'';
  const rawStatus=historyOption(params,'status')??'',status=rawStatus==='all'?'':rawStatus;
  if(fragment&&!/^[A-Za-z0-9_-]{1,64}$/.test(fragment))throw new CatalogueError('invalid_field',400,'skuQuery');
  if(category&&!/^[a-z0-9][a-z0-9_-]{0,79}$/.test(category))throw new CatalogueError('invalid_field',400,'category');
  if(status!==''&&status!=='applied'&&status!=='undone')throw new CatalogueError('invalid_field',400,'status');
  const bounds=qatarDateBounds(from||null,to||null,field=>new CatalogueError('invalid_field',400,field));
  return {skuQuery:fragment.toLowerCase(),category,from,to,status,...bounds};
}

type Binding=string|number;
function predicates(filters:MoveHistoryFilters,args:Binding[],undoTime='m.undone_at') {
  const bind=(value:Binding)=>{args.push(value);return '?'+args.length;};
  const moves:string[]=[],items:string[]=[];
  if(filters.start!==null)moves.push('m.created_at>='+bind(filters.start));
  if(filters.end!==null)moves.push('m.created_at<'+bind(filters.end));
  if(filters.status)moves.push(undoTime+(filters.status==='undone'?' IS NOT NULL':' IS NULL'));
  if(filters.skuQuery)items.push('instr(i.sku_key,'+bind(filters.skuQuery)+')>0');
  if(filters.category){
    const test=filters.category==='uncategorised'?' IS NULL':'='+bind(filters.category);
    items.push(`(json_extract(i.from_path,'$.categoryId')${test} OR json_extract(m.destination,'$.categoryId')${test})`);
  }
  return {moves,items,bind};
}

function prepare(db:D1Database,sql:string,args:Binding[]) {
  const statement=db.prepare(sql);
  return args.length?statement.bind(...args):statement;
}

type MoveRow={id:string;created_at:number;undone_at:number|null;moved_count:number;unchanged_count:number;matched:number;destination:string};
type ItemRow={sku_key:string;sku:string;name_en:string;name_ar:string;from_path:string;moved_revision:number};
const headerColumns='m.id,m.created_at,m.undone_at,m.moved_count,m.unchanged_count,m.destination';
const moveTable='shop_catalogue_moves',itemTable='shop_catalogue_move_items';
function headerInfo(row:MoveRow) {
  return {id:row.id,createdAt:row.created_at,undoneAt:row.undone_at,moved:row.moved_count,unchanged:row.unchanged_count,
    matched:row.matched,destination:JSON.parse(row.destination) as PathInfo};
}

// A match must come from one product, even when several SKUs in the same move had different parents.
function itemSource(conditions:string[]) {
  return `FROM ${itemTable} i WHERE ${['i.move_id=m.id',...conditions].join(' AND ')}`;
}
function matchCount(conditions:string[]) {
  return conditions.length?`(SELECT COUNT(*) ${itemSource(conditions)})`:'m.moved_count';
}

export async function moveHeaderPage(db:D1Database,filters:MoveHistoryFilters,before:{time:number;id:string}|null) {
  const args:Binding[]=[],{moves,items,bind}=predicates(filters,args);
  if(before)moves.push(`(m.created_at,m.id)<(${bind(before.time)},${bind(before.id)})`);
  if(items.length)moves.push(`EXISTS(SELECT 1 ${itemSource(items)})`);
  const where=moves.length?' WHERE '+moves.join(' AND '):'';
  const query=`SELECT ${headerColumns},${matchCount(items)} AS matched FROM ${moveTable} m${where}
    ORDER BY m.created_at DESC,m.id DESC LIMIT 11`;
  const {results}=await prepare(db,query,args).all<MoveRow>();
  return {moves:results.slice(0,10).map(headerInfo),more:results.length>10};
}

export async function moveItemPage(db:D1Database,filters:MoveHistoryFilters,id:string,after:string|null) {
  const args:Binding[]=[],{moves,items,bind}=predicates(filters,args);
  const equalId='m.id='+bind(id);
  const count=matchCount(items);
  const matched=moves.length?`CASE WHEN ${moves.join(' AND ')} THEN ${count} ELSE 0 END`:count;
  const header=prepare(db,`SELECT ${headerColumns},${matched} AS matched FROM ${moveTable} m WHERE ${equalId}`,args);
  const conditions=[equalId,...moves,...items];
  if(after!==null)conditions.push('i.sku_key>'+bind(after));
  const detail=prepare(db,`SELECT i.sku_key,i.sku,i.name_en,i.name_ar,i.from_path,i.moved_revision
    FROM ${moveTable} m JOIN ${itemTable} i ON i.move_id=m.id WHERE ${conditions.join(' AND ')}
    ORDER BY i.sku_key LIMIT 26`,args);
  const [summary,data]=await db.batch([header,detail]);
  const move=summary.results[0] as MoveRow|undefined;
  if(!move)throw new CatalogueError('not_found',404,'id');
  const rows=data.results as ItemRow[];
  return {move:headerInfo(move),items:rows.slice(0,25).map(row=>({sku:row.sku,name:[row.name_en,row.name_ar] as [string,string],
    from:JSON.parse(row.from_path) as PathInfo,movedRevision:row.moved_revision})),more:rows.length>25};
}

type ExportSnapshot={last_move:string;last_version:string};
export type MoveExportPosition={createdAt:number;id:string;skuKey:string};
type ExportDbRow=Pick<MoveRow,'id'|'created_at'|'undone_at'|'destination'> & Omit<ItemRow,'moved_revision'>;

// Move receipts and product revisions are append-only. An undo stores the restored revision on each
// receipt line. These two high-water marks freeze both membership and undo status across CSV pages.
export async function moveExportSnapshot(db:D1Database):Promise<ExportSnapshot> {
  const snapshot=await db.prepare(`SELECT
    CAST(COALESCE((SELECT MAX(rowid) FROM shop_catalogue_moves),0) AS TEXT) AS last_move,
    CAST(COALESCE((SELECT MAX(rowid) FROM shop_product_versions),0) AS TEXT) AS last_version`).first<ExportSnapshot>();
  if(!snapshot)throw new CatalogueError('storage_unavailable',503);
  return snapshot;
}

export async function moveExportPage(db:D1Database,filters:MoveHistoryFilters,snapshot:ExportSnapshot,after:MoveExportPosition|null) {
  const args:Binding[]=[snapshot.last_move,snapshot.last_version];
  const undoTime='(CASE WHEN restored.rowid>CAST(?2 AS INTEGER) THEN NULL ELSE m.undone_at END)';
  const {moves,items,bind}=predicates(filters,args,undoTime);
  const where=['m.rowid<=CAST(?1 AS INTEGER)',...moves,...items];
  if(after){
    const time=bind(after.createdAt),id=bind(after.id),sku=bind(after.skuKey);
    where.push(`((m.created_at,m.id)<(${time},${id}) OR (m.created_at=${time} AND m.id=${id} AND i.sku_key>${sku}))`);
  }
  const {results}=await prepare(db,`SELECT m.id,m.created_at,${undoTime} AS undone_at,m.destination,
      i.sku_key,i.sku,i.name_en,i.name_ar,i.from_path
    FROM ${moveTable} m JOIN ${itemTable} i ON i.move_id=m.id
    LEFT JOIN shop_product_versions restored ON restored.sku_key=i.sku_key AND restored.revision=i.undone_revision
    WHERE ${where.join(' AND ')} ORDER BY m.created_at DESC,m.id DESC,i.sku_key ASC LIMIT 201`,args).all<ExportDbRow>();
  const page=results.slice(0,200),last=page[page.length-1];
  return {rows:page.map(row=>({id:row.id,createdAt:row.created_at,undoneAt:row.undone_at,sku:row.sku,
    name:[row.name_en,row.name_ar] as [string,string],from:JSON.parse(row.from_path) as PathInfo,destination:JSON.parse(row.destination) as PathInfo})),
    next:results.length>200?{createdAt:last.created_at,id:last.id,skuKey:last.sku_key}:null};
}

