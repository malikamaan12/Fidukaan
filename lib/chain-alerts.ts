import {chainMetals,chainStockKey,chainStockLimit,chainSurfaces,validChainStock} from './necklace-combinations';
import {chainStyles} from './necklace-options';
import {validSku} from './shop-product';

export class InventoryError extends Error {
  constructor(readonly code:string,readonly status=400,readonly field?:string){super(code);}
}
type LabelPair=[string,string];
function labels(value:unknown,fallback:LabelPair):LabelPair {
  return Array.isArray(value) && typeof value[0]==='string' && typeof value[1]==='string'?[value[0],value[1]]:fallback;
}
export function chainAlertLabels(sku:string,key:string,en:string|null,ar:string|null,optionsJson:string|null) {
  const [style,length,metal,finish]=key.split('|');
  const standard=labels(chainStyles[style as keyof typeof chainStyles],[style,style]);
  const options=optionsJson?JSON.parse(optionsJson):null;
  const chain=labels(Array.isArray(options)?options:options?.chainStyle?.[style]?.label,standard);
  return {sku,key,product:[en||sku,ar||en||sku] as LabelPair,chain,length,metal,finish};
}

const perPage=24,noticesPerPage=12;
const stateSql=`CASE WHEN s.state<0 THEN 'archived' WHEN s.state=0 THEN 'paused' WHEN s.quantity=0 THEN 'sold_out'
  WHEN s.quantity<=s.low_threshold THEN 'low' ELSE 'healthy' END`;
const tracked='s.state>=0 AND s.quantity IS NOT NULL';
const head=`FROM shop_chain_stock s JOIN shop_product_versions v ON v.sku_key=s.sku_key AND
  v.revision=(SELECT MAX(revision) FROM shop_product_versions WHERE sku_key=s.sku_key)`;
const styleSql=(key:string)=>`substr(${key},1,instr(${key},'|')-1)`;
const labelSql=(key:string)=>`json_extract(v.necklace_options,'$.chainStyle."'||${styleSql(key)}||'".label')`;
// Older restock receipts and stock alerts can predate the movement ledger or outlive a removed tuple.
const pastTuples=`SELECT k.sku_key,k.combination_key,NULL AS quantity,NULL AS low_threshold,-1 AS state FROM (
    SELECT sku_key,combination_key FROM shop_chain_movements WHERE kind='tracking_ended' GROUP BY sku_key,combination_key
    UNION SELECT sku_key,combination_key FROM shop_chain_stock WHERE state<0 AND quantity IS NOT NULL
    UNION SELECT sku_key,combination_key FROM shop_chain_restocks GROUP BY sku_key,combination_key
    UNION SELECT sku_key,combination_key FROM shop_chain_alerts GROUP BY sku_key,combination_key
  ) k WHERE NOT EXISTS (SELECT 1 FROM shop_chain_stock s WHERE s.sku_key=k.sku_key AND s.combination_key=k.combination_key AND ${tracked})`;
const pastRevision=`COALESCE(
  (SELECT catalogue_revision FROM shop_chain_movements m WHERE m.sku_key=s.sku_key AND m.combination_key=s.combination_key ORDER BY m.id DESC LIMIT 1),
  (SELECT catalogue_revision FROM shop_chain_alerts a WHERE a.sku_key=s.sku_key AND a.combination_key=s.combination_key ORDER BY a.created_at DESC,a.id DESC LIMIT 1),
  (SELECT MAX(p.revision) FROM shop_product_versions p WHERE p.sku_key=s.sku_key AND
    json_type(p.necklace_options,'$.chainStyle."'||${styleSql('s.combination_key')}||'".label')='array'),
  (SELECT MAX(p.revision) FROM shop_product_versions p WHERE p.sku_key=s.sku_key))`;
const pastHead=`FROM (${pastTuples}) s JOIN shop_product_versions v ON v.sku_key=s.sku_key AND v.revision=${pastRevision}`;
type LabelsRow={sku:string;combination_key:string;name_en:string|null;name_ar:string|null;chain_label:string|null};
const display=(r:LabelsRow)=>chainAlertLabels(r.sku,r.combination_key,r.name_en,r.name_ar,r.chain_label);
type StockRow=LabelsRow & {quantity:number|null;low_threshold:number|null;stock_state:string};
type NoticeRow=LabelsRow & {id:string;kind:string;quantity:number;low_threshold:number|null;created_at:number;read_at:number|null;mail_state:string};

// An export pins its labels to a catalogue version so a rename midway through the download cannot split a report.
export async function chainHistoryLabels(db:D1Database,sku:string,key:string,revision:number|null){
  const selectRevision=revision!==null?'?3':`CASE WHEN EXISTS (SELECT 1 FROM shop_chain_stock live
      WHERE live.sku_key=s.sku_key AND live.combination_key=s.combination_key AND live.state>=0 AND live.quantity IS NOT NULL)
    THEN (SELECT MAX(v.revision) FROM shop_product_versions v WHERE v.sku_key=s.sku_key) ELSE ${pastRevision} END`;
  const row=await db.prepare(`WITH s(sku_key,combination_key) AS (VALUES (?1,?2))
    SELECT v.sku,v.revision,s.combination_key,v.name_en,v.name_ar,${labelSql('s.combination_key')} AS chain_label
    FROM s JOIN shop_product_versions v ON v.sku_key=s.sku_key AND v.revision=${selectRevision}`)
    .bind(sku,key,...(revision===null?[]:[revision])).first<LabelsRow & {revision:number}>();
  if(!row && revision!==null && revision!==0)throw new InventoryError('invalid_field',400,'revision');
  return {...(row?display(row):chainAlertLabels(sku,key,null,null,null)),revision:row?.revision??0};
}

export function inventoryCounts(db:D1Database){
  return db.prepare(`SELECT COUNT(*) AS "all",COUNT(CASE WHEN s.state=1 AND (s.quantity=0 OR s.quantity<=s.low_threshold) THEN 1 END) AS attention,
    COUNT(CASE WHEN s.state=1 AND s.quantity>0 AND s.quantity<=s.low_threshold THEN 1 END) AS low,
    COUNT(CASE WHEN s.state=1 AND s.quantity=0 THEN 1 END) AS sold_out,
    COUNT(CASE WHEN s.state=1 AND s.quantity>0 AND (s.low_threshold IS NULL OR s.quantity>s.low_threshold) THEN 1 END) AS healthy,
    COUNT(CASE WHEN s.state=0 THEN 1 END) AS paused,(SELECT COUNT(*) FROM (${pastTuples})) AS archived,(SELECT COUNT(*) FROM shop_chain_alerts WHERE read_at IS NULL) AS unread
    FROM shop_chain_stock s WHERE ${tracked}`).first();
}
export async function restockWorksheet(db:D1Database){
  const rows=await db.prepare(`SELECT v.sku,s.combination_key,s.quantity,s.low_threshold,v.name_en,v.name_ar,
    ${labelSql('s.combination_key')} AS chain_label,${stateSql} AS stock_state ${head}
    WHERE s.state=1 AND s.quantity IS NOT NULL AND (s.quantity=0 OR s.quantity<=s.low_threshold)
    ORDER BY s.quantity,s.sku_key,s.combination_key LIMIT 5001`).all<StockRow>();
  if(rows.results.length>5000)throw new InventoryError('export_too_large',400);
  return {rows:rows.results.map(r=>({...display(r),quantity:r.quantity,threshold:r.low_threshold,state:r.stock_state}))};
}
function requestedPage(params:URLSearchParams,key:string) {
  const raw=params.get(key);
  if(raw===null)return 0;
  if(!/^\d{1,9}$/.test(raw))throw new InventoryError('invalid_field',400,key);
  return Number(raw);
}
export function validateTuple(sku:unknown,key:unknown) {
  if(typeof sku!=='string' || !validSku(sku))throw new InventoryError('invalid_field',400,'sku');
  if(typeof key!=='string' || key.length>80)throw new InventoryError('invalid_field',400,'key');
  const [chainStyle,chainLength,metal,finish]=key.split('|');
  if(chainStockKey({chainStyle,chainLength,metal,finish})!==key)throw new InventoryError('invalid_field',400,'key');
  return {sku:sku.toLowerCase(),key};
}
function codesForSearch(options:Record<string,string[]>,term:string){
  return Object.entries(options).filter(([,names])=>names.some(name=>name.toLowerCase().includes(term))).map(([code])=>code);
}
export async function inventoryPage(db:D1Database,params:URLSearchParams){
  const filter=params.get('state')??'all',search=(params.get('q')??'').trim().toLowerCase();
  const pageIn=requestedPage(params,'page'),noticePageIn=requestedPage(params,'noticePage');
  if(!['all','attention','low','sold_out','healthy','paused','archived'].includes(filter))throw new InventoryError('invalid_field',400,'state');
  if(search.length>120)throw new InventoryError('invalid_field',400,'q');
  const tuple=params.has('sku') || params.has('key')?validateTuple(params.get('sku'),params.get('key')):null;
  const archived=filter==='archived' || (filter==='all' && tuple!==null &&
    !await db.prepare('SELECT 1 FROM shop_chain_stock s WHERE s.sku_key=? AND s.combination_key=? AND '+tracked).bind(tuple.sku,tuple.key).first());
  const from=archived?pastHead:head,conditions=[archived?'s.state<0':tracked],args:string[]=[];
  if(filter==='attention')conditions.push("("+stateSql+") IN ('low','sold_out')");
  else if(filter!=='all' && filter!=='archived'){conditions.push('('+stateSql+')=?');args.push(filter);}
  if(tuple){conditions.push('s.sku_key=? AND s.combination_key=?');args.push(tuple.sku,tuple.key);}
  if(search){
    const styles=codesForSearch(chainStyles,search),metal=codesForSearch(chainMetals,search),finish=codesForSearch(chainSurfaces,search);
    const ascii=search.replace(/[٠-٩]/g,c=>String(c.charCodeAt(0)-1632)).replace(/[۰-۹]/g,c=>String(c.charCodeAt(0)-1776)).replace(/٫/g,'.');
    conditions.push(`(instr(lower(s.sku_key||' '||s.combination_key||' '||v.name_en||' '||v.name_ar||' '||COALESCE(${labelSql('s.combination_key')},'')),?)>0
      OR ${styleSql('s.combination_key')} IN (SELECT value FROM json_each(?))
      OR EXISTS(SELECT 1 FROM json_each(?) WHERE instr(s.combination_key,'|'||value||'|')>0)
      OR EXISTS(SELECT 1 FROM json_each(?) WHERE substr(s.combination_key,-length(value)-1)='|'||value))`);
    args.push(ascii,JSON.stringify(styles),JSON.stringify(metal),JSON.stringify(finish));
  }
  const where=' WHERE '+conditions.join(' AND ');
  const [counts,total,noticeTotal]=await Promise.all([inventoryCounts(db),
    db.prepare('SELECT COUNT(*) '+from+where).bind(...args).first<number>('COUNT(*)'),
    db.prepare('SELECT COUNT(*) FROM shop_chain_alerts').first<number>('COUNT(*)')]);
  const page=Math.min(pageIn,Math.max(0,Math.ceil((total??0)/perPage)-1));
  const noticePage=Math.min(noticePageIn,Math.max(0,Math.ceil((noticeTotal??0)/noticesPerPage)-1));
  const [rows,notices]=await Promise.all([
    db.prepare(`SELECT v.sku,s.combination_key,s.quantity,s.low_threshold,v.name_en,v.name_ar,${labelSql('s.combination_key')} AS chain_label,
      ${stateSql} AS stock_state ${from}${where} ORDER BY CASE WHEN s.state=0 THEN 3 WHEN s.quantity=0 THEN 0
      WHEN s.quantity<=s.low_threshold THEN 1 ELSE 2 END,s.sku_key,s.combination_key LIMIT ? OFFSET ?`)
      .bind(...args,perPage,page*perPage).all<StockRow>(),
    db.prepare(`SELECT n.id,n.kind,n.quantity,n.low_threshold,n.created_at,n.read_at,n.mail_state,coalesce(v.sku,n.sku_key) AS sku,
      n.combination_key,v.name_en,v.name_ar,${labelSql('n.combination_key')} AS chain_label FROM shop_chain_alerts n
      LEFT JOIN shop_product_versions v ON v.sku_key=n.sku_key AND v.revision=n.catalogue_revision
      ORDER BY n.created_at DESC,n.id DESC LIMIT ? OFFSET ?`).bind(noticesPerPage,noticePage*noticesPerPage).all<NoticeRow>()
  ]);
  return {counts,page,total:total??0,pageSize:perPage,noticePage,noticeTotal:noticeTotal??0,noticePageSize:noticesPerPage,
    rows:rows.results.map(r=>({...display(r),quantity:r.quantity,threshold:r.low_threshold,state:r.stock_state})),
    notices:notices.results.map(r=>({...display(r),id:r.id,kind:r.kind,quantity:r.quantity,threshold:r.low_threshold,
      createdAt:r.created_at,readAt:r.read_at,mailState:r.mail_state}))};
}

export async function inventoryAction(db:D1Database,body:Record<string,unknown>){
  if(body.action==='read'){
    if(typeof body.id!=='string'||!/^[0-9a-f]{32}$/.test(body.id))throw new InventoryError('invalid_field',400,'id');
    const read=await db.prepare('UPDATE shop_chain_alerts SET read_at=COALESCE(read_at,?) WHERE id=?').bind(Date.now(),body.id).run();
    if(!read.meta.changes)throw new InventoryError('not_found',404);
    return {ok:true};
  }
  if(body.action!=='restock' && body.action!=='threshold')throw new InventoryError('invalid_field',400,'action');
  const {sku,key}=validateTuple(body.sku,body.key);
  const tuple='sku_key=? AND combination_key=? AND state>=0 AND quantity IS NOT NULL';
  const exists=()=>db.prepare('SELECT quantity FROM shop_chain_stock WHERE '+tuple).bind(sku,key).first();
  if(body.action==='threshold'){
    const {expected,threshold}=body;
    for(const [field,value] of [['expected',expected],['threshold',threshold]] as const)
      if(value!==null && !validChainStock(value))throw new InventoryError('invalid_field',400,field);
    const r=await db.prepare('UPDATE shop_chain_stock SET low_threshold=? WHERE '+tuple+' AND low_threshold IS ?')
      .bind(threshold,sku,key,expected).run();
    if(!r.meta.changes){
      if(!await exists())throw new InventoryError('not_found',404);
      throw new InventoryError('threshold_conflict',409);
    }
    return {ok:true,threshold};
  }
  const {add,requestId}=body;
  if(typeof add!=='number'||!validChainStock(add)||add===0)throw new InventoryError('invalid_field',400,'add');
  if(typeof requestId!=='string'||!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(requestId))
    throw new InventoryError('invalid_field',400,'requestId');
  const id=requestId.toLowerCase();
  // Tie the increment to the first successful receipt, even across retries or intervening sales.
  const results=await db.batch<{sku_key:string;combination_key:string;added:number;result_quantity:number}>([
    db.prepare(`INSERT INTO shop_chain_restocks (request_id,sku_key,combination_key,added,result_quantity,created_at)
      SELECT ?,sku_key,combination_key,?,quantity+?,? FROM shop_chain_stock WHERE ${tuple} AND quantity<=?
      ON CONFLICT(request_id) DO NOTHING`).bind(id,add,add,Date.now(),sku,key,chainStockLimit-add),
    db.prepare('UPDATE shop_chain_stock SET quantity=quantity+? WHERE '+tuple+' AND changes()=1').bind(add,sku,key),
    db.prepare(`INSERT INTO shop_chain_movements (sku_key,combination_key,kind,source,change,balance,created_at,catalogue_revision)
      SELECT r.sku_key,r.combination_key,'restock','restock/'||r.request_id,r.added,r.result_quantity,r.created_at,
        (SELECT MAX(revision) FROM shop_product_versions WHERE sku_key=r.sku_key)
      FROM shop_chain_restocks r WHERE changes()=1 AND r.request_id=?`).bind(id),
    db.prepare('SELECT sku_key,combination_key,added,result_quantity FROM shop_chain_restocks WHERE request_id=?').bind(id)
  ]);
  const receipt=results[results.length-1].results[0];
  if(!receipt){
    if(!await exists())throw new InventoryError('not_found',404);
    throw new InventoryError('stock_limit',409,'add');
  }
  if(receipt.sku_key!==sku || receipt.combination_key!==key || receipt.added!==add)throw new InventoryError('request_conflict',409,'requestId');
  return {ok:true,quantity:receipt.result_quantity};
}

