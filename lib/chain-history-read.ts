import {InventoryError,validateTuple} from './chain-alerts';
import {chainMovementNames} from './necklace-combinations';

type Kind=keyof typeof chainMovementNames;
export type ChainHistoryEntry={id:string;kind:Kind;change:number|null;balance:number|null;occurredAt:number;quoteId:string|null;enquiryId:string|null};
type Filters={from:string|null;to:string|null;kind:'all'|Kind;start:number|null;end:number|null};
type Stream='m'|'r'|'a';
type Tuple={sku:string;key:string};
type Position={stream:'m';id:string}|{stream:'r'|'a';id:string;time:number};
type Row={stream:Stream;event_id:string;kind:Kind;change:number|null;balance:number|null;occurred_at:number;
  quote_id:string|null;enquiry_id:string|null;requirements:string|null};
type Evidence={stock:number;first_kind:Kind|null;historical:number};

export function inventoryQueryOption(params:URLSearchParams,field:string) {
  const values=params.getAll(field);
  if(values.length>1)throw new InventoryError('invalid_field',400,field);
  return values[0]??null;
}

const day=24*60*60*1000;
const qatarZone=new Intl.DateTimeFormat('en-US',{timeZone:'Asia/Qatar',timeZoneName:'longOffset'});
function offsetAt(time:number) {
  const name=qatarZone.formatToParts(time).find(part=>part.type==='timeZoneName')!.value;
  if(name==='GMT')return 0;
  const [hours,minutes=0,seconds=0]=name.slice(4).split(':').map(Number);
  return (name[3]==='-'?-1:1)*(hours*3600+minutes*60+seconds)*1000;
}

// UTC midnight represents the requested calendar date. Find its first actual instant in Doha,
// including dates on which the historical offset changed at the edge of the day.
function qatarDayStart(midnight:number) {
  let low=midnight-day,high=midnight+day;
  const offset=offsetAt(low);
  if(offset===offsetAt(high))return midnight-offset;
  while(high-low>1){
    const middle=low+Math.floor((high-low)/2);
    if(middle+offsetAt(middle)>=midnight)high=middle;else low=middle;
  }
  return high;
}

function calendarDate(value:string|null,field:string) {
  if(value===null)return null;
  if(!/^(?!0000)\d{4}-\d{2}-\d{2}$/.test(value))throw new InventoryError('invalid_field',400,field);
  const time=Date.parse(value+'T00:00:00.000Z');
  if(!Number.isFinite(time)||new Date(time).toISOString().slice(0,10)!==value)throw new InventoryError('invalid_field',400,field);
  return time;
}

function dateBounds(from:string|null,to:string|null) {
  const first=calendarDate(from,'from'),last=calendarDate(to,'to');
  if(first!==null&&last!==null&&last<first)throw new InventoryError('invalid_field',400,'to');
  return {start:first===null?null:qatarDayStart(first),end:last===null?null:qatarDayStart(last+day)};
}

export function chainReportDateBounds(from:string,to:string) {
  return dateBounds(from||null,to||null);
}

function readFilters(params:URLSearchParams):Filters {
  const from=inventoryQueryOption(params,'from'),to=inventoryQueryOption(params,'to'),kind=inventoryQueryOption(params,'kind')??'all';
  const bounds=dateBounds(from,to);
  if(kind!=='all'&&!Object.hasOwn(chainMovementNames,kind))throw new InventoryError('invalid_field',400,'kind');
  return {from,to,kind:kind as Filters['kind'],...bounds};
}

function encode(tuple:Tuple,filters:Filters,position:Position,version=2) {
  const scope=version===1?[]:[filters.from,filters.to,filters.kind];
  const values=[version,tuple.sku,tuple.key,...scope,position.stream,position.id,...(position.stream==='m'?[]:[position.time])];
  return btoa(JSON.stringify(values)).replace(/=/g,'').replace(/\+/g,'-').replace(/\//g,'_');
}

function readCursor(tuple:Tuple,filters:Filters,raw:string|null):Position|null {
  if(raw===null)return null;
  const invalid=()=>new InventoryError('invalid_field',400,'before');
  if(!/^[a-zA-Z0-9_-]{1,512}$/.test(raw))throw invalid();
  let values:unknown;
  try {values=JSON.parse(atob(raw.replace(/-/g,'+').replace(/_/g,'/')));}catch{throw invalid();}
  if(!Array.isArray(values)||values[1]!==tuple.sku||values[2]!==tuple.key)throw invalid();
  const version=values[0];
  if(version===1){if(filters.from!==null||filters.to!==null||filters.kind!=='all')throw invalid();}
  else if(version!==2||values[3]!==filters.from||values[4]!==filters.to||values[5]!==filters.kind)throw invalid();
  const tail=values.slice(version===1?3:6),[stream,id,time]=tail;
  if(typeof id!=='string')throw invalid();
  let position:Position;
  if(stream==='m'&&tail.length===2&&/^[1-9]\d{0,18}$/.test(id)&&(id.length<19||id<='9223372036854775807'))position={stream,id};
  else if((stream==='a'||stream==='r')&&tail.length===3&&/^[a-zA-Z0-9_-]{1,128}$/.test(id)&&Number.isSafeInteger(time)&&
    Math.abs(time)<=8640000000000000&&(version===2||time>=0))position={stream,id,time};
  else throw invalid();
  if(encode(tuple,filters,position,version)!==raw)throw invalid();
  return position;
}

const historicalAlert="(a.source GLOB 'quote/?*' OR a.source GLOB 'catalogue/?*')";
const receiptFilter=`r.sku_key=?1 AND r.combination_key=?2 AND NOT EXISTS (SELECT 1 FROM shop_chain_movements m
  WHERE m.sku_key=r.sku_key AND m.combination_key=r.combination_key AND m.source='restock/'||r.request_id)`;
const alertFilter=`a.sku_key=?1 AND a.combination_key=?2 AND ${historicalAlert} AND NOT EXISTS (SELECT 1 FROM shop_chain_movements m
  WHERE m.sku_key=a.sku_key AND m.combination_key=a.combination_key AND m.source=a.source)`;
const evidence=`SELECT EXISTS(SELECT 1 FROM shop_chain_stock WHERE sku_key=?1 AND combination_key=?2 AND quantity IS NOT NULL) AS stock,
  (SELECT kind FROM shop_chain_movements WHERE sku_key=?1 AND combination_key=?2 ORDER BY id LIMIT 1) AS first_kind,
  (EXISTS(SELECT 1 FROM shop_chain_restocks r WHERE ${receiptFilter}) OR EXISTS(SELECT 1 FROM shop_chain_alerts a WHERE ${alertFilter})) AS historical`;

function olderCut(stream:'r'|'a',idColumn:string,before:Position|null) {
  if(!before||before.stream==='m')return '';
  if(before.stream===stream)return `AND (${stream}.created_at,${stream}.${idColumn}) < (?3,?4)`;
  // At the same millisecond restock receipts precede alerts. Both streams use descending IDs within a tie.
  return `AND ${stream}.created_at ${stream==='a'?'<=':'<'} ?3`;
}

function historyQuery(tuple:Tuple,filters:Filters,before:Position|null,pageSize:number) {
  const args:(string|number)[]=[tuple.sku,tuple.key];
  if(before?.stream==='m')args.push(before.id);
  else if(before)args.push(before.time,before.id);
  function bind(value:string|number){
    args.push(value);
    return '?'+args.length;
  }
  const start=filters.start===null?null:bind(filters.start),end=filters.end===null?null:bind(filters.end);
  const dateCut=(table:string)=>(start?`AND ${table}.created_at>=${start} `:'')+(end?`AND ${table}.created_at<${end}`:'');
  const {kind}=filters;
  const ledgerKind=kind==='all'?'':`AND m.kind=${bind(kind)}`;
  const receiptKind=kind==='all'||kind==='restock'?'':'AND 0';
  const alertKind=kind==='quote_approved'?"AND a.source GLOB 'quote/?*'":kind==='correction'?"AND a.source GLOB 'catalogue/?*'":kind==='all'?'':'AND 0';
  const ledgerCut=before?(before.stream==='m'?'AND m.id<CAST(?3 AS INTEGER)':'AND 0'):'';
  const query=`WITH recent AS (
    SELECT 'm' AS stream,CAST(m.id AS TEXT) AS event_id,m.id AS seq,0 AS tie,m.kind,m.change,m.balance,m.created_at AS occurred_at,m.quote_id
    FROM shop_chain_movements m WHERE m.sku_key=?1 AND m.combination_key=?2 ${ledgerCut} ${ledgerKind} ${dateCut('m')}
    ORDER BY m.id DESC LIMIT ${pageSize+1}
  ), room AS (SELECT ${pageSize+1}-COUNT(*) AS slots FROM recent), receipts AS (
    SELECT 'r' AS stream,r.request_id AS event_id,0 AS seq,1 AS tie,'restock' AS kind,r.added AS change,r.result_quantity AS balance,r.created_at AS occurred_at,NULL AS quote_id
    FROM shop_chain_restocks r WHERE ${receiptFilter} ${receiptKind} ${dateCut('r')} ${olderCut('r','request_id',before)}
    ORDER BY r.created_at DESC,r.request_id DESC LIMIT (SELECT slots FROM room)
  ), alerts AS (
    SELECT 'a' AS stream,a.id AS event_id,0 AS seq,0 AS tie,
      CASE WHEN a.source GLOB 'quote/?*' THEN 'quote_approved' ELSE 'correction' END AS kind,NULL AS change,a.quantity AS balance,a.created_at AS occurred_at,
      CASE WHEN a.source GLOB 'quote/?*' THEN substr(a.source,7) END AS quote_id
    FROM shop_chain_alerts a WHERE ${alertFilter} ${alertKind} ${dateCut('a')} ${olderCut('a','id',before)}
    ORDER BY a.created_at DESC,a.id DESC LIMIT (SELECT slots FROM room)
  ), page AS (
    SELECT * FROM recent UNION ALL SELECT * FROM receipts UNION ALL SELECT * FROM alerts
    ORDER BY seq DESC,occurred_at DESC,tie DESC,event_id DESC LIMIT ${pageSize+1}
  ) SELECT p.stream,p.event_id,p.kind,p.change,p.balance,p.occurred_at,p.quote_id,q.enquiry_id,
    CASE WHEN p.stream='a' AND p.kind='quote_approved' THEN q.chain_requirements END AS requirements
    FROM page p LEFT JOIN quotes q ON q.id=p.quote_id ORDER BY p.seq DESC,p.occurred_at DESC,p.tie DESC,p.event_id DESC`;
  return {query,args};
}

// An original alert establishes the remaining balance. Only the accepted quote's saved physical
// requirements can establish the number sold; monetary rows and subsequent balances cannot.
function historicalSale(raw:string|null,tuple:Tuple) {
  if(!raw)return null;
  let rows:unknown;
  try{rows=JSON.parse(raw);}catch{return null;}
  if(!Array.isArray(rows))return null;
  let total=0;
  for(const row of rows){
    if(row?.sku!==tuple.sku||row.key!==tuple.key)continue;
    if(!Number.isSafeInteger(row.quantity)||row.quantity<=0)return null;
    total+=row.quantity;
    if(!Number.isSafeInteger(total))return null;
  }
  return total?-total:null;
}

export async function chainHistoryPage(db:D1Database,params:URLSearchParams,pageSize=20) {
  if(!Number.isSafeInteger(pageSize)||pageSize<1||pageSize>500)throw new RangeError('History page size must be between 1 and 500');
  const tuple=validateTuple(inventoryQueryOption(params,'sku'),inventoryQueryOption(params,'key'));
  const filters=readFilters(params),before=readCursor(tuple,filters,inventoryQueryOption(params,'before'));
  const {query,args}=historyQuery(tuple,filters,before,pageSize);
  const [meta,page]=await db.batch([
    db.prepare(evidence).bind(tuple.sku,tuple.key),
    db.prepare(query).bind(...args)
  ]);
  const {stock,first_kind,historical}=meta.results[0] as Evidence;
  if(!stock&&!first_kind&&!historical)throw new InventoryError('not_found',404);
  const rows=page.results as Row[],shown=rows.slice(0,pageSize);
  const entries:ChainHistoryEntry[]=shown.map(r=>({id:r.stream+':'+r.event_id,kind:r.kind,
    change:r.stream==='a'&&r.kind==='quote_approved'?historicalSale(r.requirements,tuple):r.change,balance:r.balance,
    occurredAt:r.occurred_at,quoteId:r.quote_id,enquiryId:r.enquiry_id}));
  const last=shown[shown.length-1];
  const nextBefore=rows.length>pageSize?encode(tuple,filters,last.stream==='m'?{stream:'m',id:last.event_id}:{stream:last.stream,id:last.event_id,time:last.occurred_at}):null;
  return {...tuple,entries,nextBefore,legacyPartial:!!historical||first_kind!=='opening'};
}
