import {chainMetals,chainSurfaces,standardChainLengths,validChainStock} from './necklace-combinations';
import {chainStyles} from './necklace-options';
import type {ChainCombination} from './necklace-combinations';
import type {NecklaceOptions} from './necklace-custom';

type StockEdit={key:string;expected:number|null;quantity:number|null};
type InventoryProduct={sku:string;template:string;active:boolean;revision:number;necklaceOptions?:NecklaceOptions};
export type ChainRequirement={sku:string;key:string;quantity:number};
export type ChainShortage={sku:string;key:string;requested:number;available:number};

function stockRows(options:NecklaceOptions|undefined) {
  const rows=new Map<string,ChainCombination>();
  for(const [style,entry] of Object.entries(options?.chainStyle??{}))
    for(const row of entry.combinations??[])rows.set([style,row.length,row.metal,row.finish].join('|'),row);
  return rows;
}

// Catalogue versions describe the product. Current stock belongs to the inventory table.
export function catalogueChainCounts(options:NecklaceOptions|undefined,counts:Record<string,number>={}) {
  if(!options?.chainStyle)return options;
  const styles={...options.chainStyle};
  let changed=false;
  for(const [style,entry] of Object.entries(styles)){
    if(!entry.combinations)continue;
    const rows=entry.combinations.map(row=>{
      const stock=counts[[style,row.length,row.metal,row.finish].join('|')];
      if(stock===row.stock)return row;
      const {stock:previous,...definition}=row;
      return stock===undefined?definition:{...definition,stock};
    });
    if(rows.some((r,i)=>r!==entry.combinations![i])){styles[style]={...entry,combinations:rows};changed=true;}
  }
  return changed?{...options,chainStyle:styles}:options;
}

export function parseStockEdits(data:Record<string,unknown>,options:NecklaceOptions|undefined,prior:NecklaceOptions|undefined):
    {edits:StockEdit[],error?:undefined}|{error:'invalid_field'|'stock_conflict',edits?:undefined} {
  const input=data.chainStockEdits;
  if(input===undefined)return {edits:[]};
  const current=stockRows(prior),next=stockRows(options);
  if(data.chainStockVersion!==1 || !Array.isArray(input) || input.length>next.size)return {error:'invalid_field'};
  const seen=new Set<string>(),edits:StockEdit[]=[];
  for(const item of input){
    if(!item || typeof item!=='object' || !next.has(item.key) || seen.has(item.key) ||
      (item.quantity!==null && !validChainStock(item.quantity)) || (item.expected!==null && !validChainStock(item.expected)))return {error:'invalid_field'};
    seen.add(item.key);
    if(item.expected===item.quantity)continue;
    if((current.get(item.key)?.stock??null)!==item.expected)return {error:'stock_conflict'};
    edits.push({key:item.key,quantity:item.quantity,expected:item.expected});
  }
  return {edits};
}

function offeredRows(product:InventoryProduct|undefined){
  if(product?.template!=='name-necklace')return {};
  const options=product.necklaceOptions?.chainStyle??{};
  const states:Record<string,number>=Object.fromEntries([...stockRows(product.necklaceOptions)].map(([key,row])=>[key,Number(product.active && row.available)]));
  // A style returned to standard pricing offers its standard lengths without quantity tracking.
  for(const style of new Set([...Object.keys(chainStyles),...Object.keys(options)])){
    if(options[style]?.combinations)continue;
    for(const length of standardChainLengths)for(const metal of Object.keys(chainMetals))for(const finish of Object.keys(chainSurfaces))
      states[[style,length,metal,finish].join('|')]=product.active?2:0;
  }
  return states;
}

export type ThresholdEdit={key:string;expected:number|null;threshold:number|null};
export function parseThresholdEdits(data:Record<string,unknown>,options:NecklaceOptions|undefined,prior:NecklaceOptions|undefined,
    thresholds:Record<string,number>,stockEdits:StockEdit[]):
    {edits:ThresholdEdit[],error?:undefined}|{error:'invalid_field'|'threshold_conflict',edits?:undefined} {
  const input=data.chainThresholdEdits;
  if(input===undefined)return {edits:[]};
  const rows=stockRows(options),tracked=stockRows(prior),newStock=new Map(stockEdits.map(e=>[e.key,e.quantity]));
  if(data.chainAlertVersion!==1 || !Array.isArray(input) || input.length>rows.size)return {error:'invalid_field'};
  const seen=new Set<string>(),edits:ThresholdEdit[]=[];
  for(const entry of input){
    if(!entry || typeof entry!=='object' || !rows.has(entry.key) || seen.has(entry.key) ||
        !validChainStock(newStock.has(entry.key)?newStock.get(entry.key):tracked.get(entry.key)?.stock) ||
        (entry.threshold!==null && !validChainStock(entry.threshold)) || (entry.expected!==null && !validChainStock(entry.expected)))
      return {error:'invalid_field'};
    seen.add(entry.key);
    if((thresholds[entry.key]??null)!==entry.expected)return {error:'threshold_conflict'};
    if(entry.expected!==entry.threshold)edits.push({key:entry.key,expected:entry.expected,threshold:entry.threshold});
  }
  return {edits};
}

export function thresholdWrite(db:D1Database,sku:string,edits:ThresholdEdit[]) {
  // The state constraint aborts the whole catalogue save if a dashboard edit changed this threshold.
  return db.prepare(`UPDATE shop_chain_stock AS s SET low_threshold=json_extract(e.value,'$.threshold'),
    state=CASE WHEN s.low_threshold IS json_extract(e.value,'$.expected') THEN s.state ELSE -2 END
    FROM json_each(?) e WHERE s.sku_key=? AND s.combination_key=json_extract(e.value,'$.key') AND s.state>=0`)
    .bind(JSON.stringify(edits),sku);
}

export function stockWrites(db:D1Database,product:InventoryProduct,prior:InventoryProduct|undefined,edits:StockEdit[],now:number) {
  const offered=JSON.stringify(offeredRows(product)),offerChanged=offered!==JSON.stringify(offeredRows(prior));
  if(!edits.length && !offerChanged)return [];
  const sku=product.sku.toLowerCase(),source='catalogue/'+sku+'/'+product.revision,writes=[];
  if(offerChanged && prior){
    // Snapshot the previously tracked tuples before catalogue reconciliation retires or deletes them.
    writes.push(db.prepare(`INSERT INTO shop_chain_movements (sku_key,combination_key,kind,source,balance,created_at,catalogue_revision)
      SELECT sku_key,combination_key,'tracking_ended',?,NULL,?,? FROM shop_chain_stock
      WHERE sku_key=? AND state>=0 AND quantity IS NOT NULL AND combination_key NOT IN
        (SELECT key FROM json_each(?) WHERE value IN (0,1))`).bind(source,now,prior.revision,sku,offered));
  }
  if(edits.length){
    // The range constraint rolls back the whole catalogue batch if an approval changes an edited count.
    writes.push(db.prepare(`INSERT INTO shop_chain_stock (sku_key,combination_key,quantity,state)
      SELECT ?,json_extract(e.value,'$.key'),CASE WHEN (CASE WHEN s.state>=0 THEN s.quantity END) IS json_extract(e.value,'$.expected')
        THEN json_extract(e.value,'$.quantity') ELSE -1 END,1
      FROM json_each(?) e LEFT JOIN shop_chain_stock s ON s.sku_key=? AND s.combination_key=json_extract(e.value,'$.key') WHERE 1
      ON CONFLICT(sku_key,combination_key) DO UPDATE SET quantity=excluded.quantity,
        low_threshold=CASE WHEN shop_chain_stock.state>=0 THEN shop_chain_stock.low_threshold END,state=excluded.state`)
      .bind(sku,JSON.stringify(edits),sku));
    // The expected quantities above were compared in this transaction. A correction is the signed
    // difference; starting or ending tracking is a boundary, not a physical receipt or withdrawal.
    writes.push(db.prepare(`WITH edited AS (SELECT json_extract(value,'$.key') AS key,
      json_extract(value,'$.expected') AS previous,json_extract(value,'$.quantity') AS next FROM json_each(?))
      INSERT INTO shop_chain_movements (sku_key,combination_key,kind,source,change,balance,created_at,catalogue_revision)
      SELECT ?,key,CASE WHEN next IS NULL THEN 'tracking_ended' WHEN previous IS NULL THEN 'opening' ELSE 'correction' END,
        ?,next-previous,next,?,? FROM edited`).bind(JSON.stringify(edits),sku,source,now,product.revision));
  }
  // A withdrawn tracked option blocks outstanding approvals. Reintroducing it starts with the new stock policy.
  writes.push(db.prepare(`WITH offered AS (SELECT key,value FROM json_each(?)) DELETE FROM shop_chain_stock WHERE sku_key=? AND
      (quantity IS NULL OR combination_key IN (SELECT key FROM offered WHERE value=2)
       OR (state=-1 AND combination_key IN (SELECT key FROM offered)))`).bind(offered,sku));
  writes.push(db.prepare(`WITH offered AS (SELECT key,value FROM json_each(?))
    UPDATE shop_chain_stock SET state=CASE WHEN combination_key IN (SELECT key FROM offered WHERE value=1) THEN 1
      WHEN combination_key IN (SELECT key FROM offered) THEN 0 ELSE -1 END WHERE sku_key=?`).bind(offered,sku));
  return writes;
}

const demandTable=`(SELECT json_extract(value,'$.sku') AS sku_key,json_extract(value,'$.key') AS combination_key,
  SUM(json_extract(value,'$.quantity')) AS requested FROM json_each(?) GROUP BY 1,2) AS needed`;
export const trackedChainQuery=`SELECT 1 FROM ${demandTable} JOIN shop_chain_stock USING(sku_key,combination_key)`;
export const stockShortageQuery=`SELECT s.sku_key AS sku,s.combination_key AS key,needed.requested,
  CASE WHEN s.state=1 THEN s.quantity ELSE 0 END AS available
  FROM ${demandTable} JOIN shop_chain_stock s USING(sku_key,combination_key)
  WHERE s.state<>1 OR s.quantity<needed.requested`;

export function firstStockShortage(db:D1Database,demand:string) {
  return db.prepare(stockShortageQuery+' ORDER BY sku,key LIMIT 1').bind(demand).first<ChainShortage>();
}

// In the approval batch, the enquiry update immediately preceding this statement must have succeeded.
export function deductApprovedStock(db:D1Database,demand:string) {
  return db.prepare(`UPDATE shop_chain_stock AS s SET quantity=s.quantity-needed.requested FROM ${demandTable}
    WHERE changes()=1 AND s.sku_key=needed.sku_key AND s.combination_key=needed.combination_key AND s.state=1`).bind(demand);
}

// Immediately follows the guarded stock debit. Rejected decisions and untracked tuples have no movement.
export function recordApprovedStock(db:D1Database,demand:string,quoteId:string,now:number) {
  return db.prepare(`INSERT INTO shop_chain_movements (sku_key,combination_key,kind,source,change,balance,created_at,quote_id,catalogue_revision)
    SELECT s.sku_key,s.combination_key,'quote_approved',?,-needed.requested,s.quantity,?,?,
      (SELECT MAX(revision) FROM shop_product_versions WHERE sku_key=s.sku_key)
    FROM ${demandTable} JOIN shop_chain_stock s USING(sku_key,combination_key)
    WHERE changes()>0 AND s.state=1 AND s.quantity IS NOT NULL AND needed.requested>0`)
    .bind('quote/'+quoteId,now,quoteId,demand);
}

// Run in the same batch as the stock change. Each source identifies one committed sale or correction.
export function recordStockDrops(db:D1Database,demand:string,source:string,now:number,afterApproval=false) {
  return db.prepare(`INSERT INTO shop_chain_alerts
    (id,source,sku_key,combination_key,kind,quantity,low_threshold,catalogue_revision,created_at)
    SELECT lower(hex(randomblob(16))),?,s.sku_key,s.combination_key,CASE WHEN s.quantity=0 THEN 'sold_out' ELSE 'low' END,
      s.quantity,s.low_threshold,(SELECT MAX(revision) FROM shop_product_versions WHERE sku_key=s.sku_key),?
    FROM ${demandTable} JOIN shop_chain_stock s USING(sku_key,combination_key)
    WHERE ${afterApproval?'changes()>0 AND ':''}s.state=1 AND needed.requested>0 AND
      (s.quantity=0 OR (s.quantity>0 AND s.quantity<=s.low_threshold AND s.quantity+needed.requested>s.low_threshold))
    ON CONFLICT(source,sku_key,combination_key) DO NOTHING`).bind(source,now,demand);
}

export function stockShortageResponse(row:ChainShortage,locale:string) {
  const ar=locale==='ar',n=new Intl.NumberFormat(ar?'ar-QA-u-nu-arab':'en-GB');
  const error=ar?'الكمية المتاحة من السلسلة المختارة '+n.format(row.available)+'، والكمية المطلوبة '+n.format(row.requested)+'.':
    'You requested '+n.format(row.requested)+' of this chain combination. The available quantity is '+n.format(row.available)+'.';
  return Response.json({code:'chain_stock',reason:'chain_stock',...row,error},{status:409,headers:{'Cache-Control':'no-store'}});
}
