import {chainAlertLabels,InventoryError} from './chain-alerts';
import {chainReportDateBounds,type ChainHistoryEntry} from './chain-history-read';
import {tokenHash} from './quote-mail';

export type ChainReportFilters={sku:string;from:string;to:string;kind:string};
type ChainLabels=ReturnType<typeof chainAlertLabels>;
type ClosingState='known'|'untracked'|'unknown';
type Section='summary'|'movements';
export type ChainReportSummaryRow=ChainLabels & {
  added:number|null;deducted:number|null;closing:number|null;closingState:ClosingState;movementCount:number;partial:boolean;
};
export type ChainReportMovementRow=ChainLabels & ChainHistoryEntry;
type ReportPage<S extends Section,R>={snapshot:string;section:S;page:number;pageSize:number;total:number;rows:R[]};
type DatabaseRow={
  total:number;sku_key:string|null;sku:string|null;combination_key:string;name_en:string|null;name_ar:string|null;chain_label:string|null;
  stream:string;event_id:string;kind:ChainHistoryEntry['kind'];change:number|null;balance:number|null;created_at:number;quote_id:string|null;enquiry_id:string|null;
  added:number|null;deducted:number|null;closing:number|null;closing_state:ClosingState;movement_count:number;partial:number;
};

type Scope=(alias:string)=>string;
const tupleJoin='USING (sku_key,combination_key)';
const eventOrder='seq DESC,created_at DESC,tie DESC,event_id DESC';
const period='(?2 IS NULL OR created_at>=?2) AND (?3 IS NULL OR created_at<?3) AND (?4 IS NULL OR kind=?4)';

// Catalogue versions, movements, receipts and stock-alert evidence are append-only. Every
// supported change to a stock count/state also commits a movement or a new catalogue version.
// Threshold and email/read-status changes are independent of the report.
function fingerprintQuery(scope:Scope) {
  return `SELECT
    (SELECT CAST(MAX(m.id) AS TEXT) FROM shop_chain_movements m WHERE ${scope('m')}) AS movement,
    (SELECT CAST(MAX(r.rowid) AS TEXT) FROM shop_chain_restocks r WHERE ${scope('r')}) AS receipt,
    (SELECT CAST(MAX(a.rowid) AS TEXT) FROM shop_chain_alerts a WHERE ${scope('a')}
      AND (a.source GLOB 'quote/?*' OR a.source GLOB 'catalogue/?*')) AS alert,
    (SELECT CAST(MAX(v.rowid) AS TEXT) FROM shop_product_versions v WHERE ${scope('v')}) AS catalogue,
    (SELECT CAST(MAX(q.rowid) AS TEXT) FROM quotes q WHERE q.id IN (
      SELECT m.quote_id FROM shop_chain_movements m WHERE ${scope('m')} AND m.quote_id IS NOT NULL
      UNION ALL SELECT substr(a.source,7) FROM shop_chain_alerts a WHERE ${scope('a')} AND a.source GLOB 'quote/?*')) AS quotes,
    COUNT(*) AS stock_rows,CAST(MAX(s.rowid) AS TEXT) AS last_stock_row,
    TOTAL(s.quantity) AS stock_quantity,TOTAL(s.state) AS stock_states,
    TOTAL((COALESCE(s.quantity,-1)*3+s.state)*CAST(s.rowid AS REAL)) AS stock_distribution
    FROM shop_chain_stock s WHERE ${scope('s')}`;
}

// Legacy threshold events only record a balance. Recover a sale amount exclusively from the
// accepted quote's saved physical units, rejecting invalid or unsafe quantities for this tuple.
function eventSources(scope:Scope) {
  return `old_alerts AS (
    SELECT a.*,CASE WHEN a.source GLOB 'quote/?*' THEN substr(a.source,7) END AS quote_id
    FROM shop_chain_alerts a WHERE ${scope('a')} AND (a.source GLOB 'quote/?*' OR a.source GLOB 'catalogue/?*')
      AND NOT EXISTS (SELECT 1 FROM shop_chain_movements m WHERE m.sku_key=a.sku_key
        AND m.combination_key=a.combination_key AND m.source=a.source)
  ), old_units AS (
    SELECT a.id,a.sku_key,a.combination_key,CASE WHEN j.type='object' THEN j.value END AS item
    FROM old_alerts a JOIN quotes q ON q.id=a.quote_id
    JOIN json_each(CASE WHEN json_valid(q.chain_requirements) THEN
      CASE WHEN json_type(q.chain_requirements)='array' THEN q.chain_requirements END END) j
  ), old_sales AS (
    SELECT id,CASE WHEN MIN(CASE WHEN json_type(item,'$.quantity') IN ('integer','real')
        AND json_extract(item,'$.quantity') BETWEEN 1 AND 9007199254740991
        AND CAST(json_extract(item,'$.quantity') AS INTEGER)=json_extract(item,'$.quantity') THEN 1 ELSE 0 END)=1
      AND TOTAL(json_extract(item,'$.quantity'))<=9007199254740991 THEN -CAST(TOTAL(json_extract(item,'$.quantity')) AS INTEGER) END AS change
    FROM old_units WHERE json_extract(item,'$.sku')=sku_key AND json_extract(item,'$.key')=combination_key GROUP BY id
  ), events AS (
    SELECT m.sku_key,m.combination_key,'m' AS stream,m.id AS seq,0 AS tie,CAST(m.id AS TEXT) AS event_id,
      m.kind,m.change,m.balance,m.created_at,m.quote_id,m.catalogue_revision
    FROM shop_chain_movements m WHERE ${scope('m')}
    UNION ALL
    SELECT r.sku_key,r.combination_key,'r',0,1,r.request_id,'restock',r.added,r.result_quantity,r.created_at,NULL,NULL
    FROM shop_chain_restocks r WHERE ${scope('r')} AND NOT EXISTS (
      SELECT 1 FROM shop_chain_movements m WHERE m.sku_key=r.sku_key AND m.combination_key=r.combination_key
        AND m.source='restock/'||r.request_id)
    UNION ALL
    SELECT a.sku_key,a.combination_key,'a',0,0,a.id,CASE WHEN a.quote_id IS NULL THEN 'correction' ELSE 'quote_approved' END,
      s.change,a.quantity,a.created_at,a.quote_id,a.catalogue_revision
    FROM old_alerts a LEFT JOIN old_sales s ON s.id=a.id
  )`;
}

function summaryListing(scope:Scope) {
  return `applicable_versions AS (
    SELECT v.sku_key,MAX(v.revision) AS revision FROM shop_product_versions v
    WHERE ${scope('v')} AND (?3 IS NULL OR v.updated_at<?3) GROUP BY v.sku_key
  ), configured AS (
    SELECT v.sku_key,style.key||'|'||json_extract(c.value,'$.length')||'|'||json_extract(c.value,'$.metal')
      ||'|'||json_extract(c.value,'$.finish') AS combination_key
    FROM applicable_versions h JOIN shop_product_versions v ON v.sku_key=h.sku_key AND v.revision=h.revision
    JOIN json_each(v.necklace_options,'$.chainStyle') style JOIN json_each(style.value,'$.combinations') c
    WHERE style.type='object' AND c.type='object'
  ), observed AS (
    SELECT e.*,ROW_NUMBER() OVER (PARTITION BY sku_key,combination_key ORDER BY ${eventOrder}) AS latest
    FROM events e WHERE ?3 IS NULL OR created_at<?3
  ), activity AS (
    SELECT sku_key,combination_key,COUNT(*) AS movement_count,
      CASE WHEN MAX(change IS NULL AND (kind='restock' OR (kind='correction' AND stream<>'a')))=0
        THEN SUM(CASE WHEN change>0 AND kind NOT IN ('opening','tracking_ended') THEN change ELSE 0 END) END AS added,
      CASE WHEN MAX(change IS NULL AND kind IN ('quote_approved','correction'))=0
        THEN SUM(CASE WHEN change<0 AND kind NOT IN ('opening','tracking_ended') THEN -change ELSE 0 END) END AS deducted
    FROM events WHERE ${period} GROUP BY sku_key,combination_key
  ), provenance AS (
    SELECT sku_key,combination_key,MIN(CASE WHEN stream='m' THEN seq END) AS first_id,
      MAX(stream<>'m') AS has_legacy FROM events GROUP BY sku_key,combination_key
  ), keys AS (
    SELECT sku_key,combination_key FROM configured
    UNION SELECT sku_key,combination_key FROM observed
    UNION SELECT s.sku_key,s.combination_key FROM shop_chain_stock s WHERE ${scope('s')} AND s.quantity IS NOT NULL
      AND (?3 IS NULL OR (EXISTS (SELECT 1 FROM applicable_versions v WHERE v.sku_key=s.sku_key)
        AND NOT EXISTS (SELECT 1 FROM provenance p WHERE p.sku_key=s.sku_key AND p.combination_key=s.combination_key)))
  ), facts AS (
    SELECT k.sku_key,k.combination_key,o.stream,o.kind,o.balance,o.created_at,o.catalogue_revision,
      s.quantity AS live_quantity,s.state AS live_state,COALESCE(a.movement_count,0) AS movement_count,
      CASE WHEN a.movement_count IS NULL THEN 0 ELSE a.added END AS added,
      CASE WHEN a.movement_count IS NULL THEN 0 ELSE a.deducted END AS deducted,
      CASE WHEN p.has_legacy=1 OR (p.first_id IS NOT NULL AND first.kind<>'opening') OR
        (p.first_id IS NULL AND (p.has_legacy IS NOT NULL OR s.quantity IS NOT NULL)) THEN 1 ELSE 0 END AS partial,
      CASE WHEN ?3 IS NULL AND s.state>=0 AND s.quantity IS NOT NULL THEN 'known'
        WHEN o.stream='m' THEN CASE WHEN o.kind='tracking_ended' THEN 'untracked'
                                      WHEN o.balance IS NOT NULL THEN 'known' ELSE 'unknown' END
        WHEN ?3 IS NULL THEN 'untracked'
        WHEN o.created_at=?3-1 AND o.balance IS NOT NULL AND NOT EXISTS (
          SELECT 1 FROM events concurrent WHERE concurrent.sku_key=k.sku_key AND concurrent.combination_key=k.combination_key
            AND concurrent.created_at=o.created_at AND concurrent.balance IS NOT o.balance) THEN 'known'
        WHEN o.stream IS NULL AND (first.kind='opening' AND COALESCE(p.has_legacy,0)=0 OR
          p.first_id IS NULL AND p.has_legacy IS NULL AND s.quantity IS NULL) THEN 'untracked'
        ELSE 'unknown' END AS closing_state
    FROM keys k
    LEFT JOIN observed o ON o.sku_key=k.sku_key AND o.combination_key=k.combination_key AND o.latest=1
    LEFT JOIN shop_chain_stock s ${tupleJoin} LEFT JOIN activity a ${tupleJoin} LEFT JOIN provenance p ${tupleJoin}
    LEFT JOIN shop_chain_movements first ON first.id=p.first_id
    WHERE ?4 IS NULL OR a.movement_count>0
  ), listing AS (
    SELECT *,CASE WHEN closing_state='known' THEN CASE WHEN ?3 IS NULL AND live_state>=0 AND live_quantity IS NOT NULL
      THEN live_quantity ELSE balance END END AS closing,
      CASE WHEN kind='tracking_ended' THEN catalogue_revision END AS preferred_revision,
      ?3-1 AS label_time,catalogue_revision AS fallback_revision
    FROM facts
  )`;
}

const movementsListing=`listing AS (
  SELECT e.*,e.catalogue_revision AS preferred_revision,e.created_at AS label_time,NULL AS fallback_revision
  FROM events e WHERE ${period}
)`;

function dataQuery(scope:Scope,section:Section) {
  const summary=section==='summary';
  const order=summary?'sku_key,combination_key':'created_at DESC,seq DESC,tie DESC,event_id DESC';
  const finalOrder=summary?'p.sku_key,p.combination_key':'p.created_at DESC,p.seq DESC,p.tie DESC,p.event_id DESC';
  const longestLabelPath=`'$.chainStyle."'||substr(p.combination_key,1,instr(p.combination_key,'|')-1)||'".label'`;
  return `WITH ${eventSources(scope)}, ${summary?summaryListing(scope):movementsListing},
    totals AS (SELECT COUNT(*) AS total FROM listing),
    page AS (SELECT * FROM listing ORDER BY ${order} LIMIT ?5 OFFSET ?6)
    SELECT t.total,p.*,v.sku,v.name_en,v.name_ar,
      COALESCE(json_extract(v.necklace_options,${longestLabelPath}),(
        SELECT json_extract(old.necklace_options,${longestLabelPath}) FROM shop_product_versions old
        WHERE old.sku_key=p.sku_key AND old.revision<v.revision AND json_type(old.necklace_options,${longestLabelPath})='array'
        ORDER BY old.revision DESC LIMIT 1)) AS chain_label
      ${summary?'':',q.enquiry_id'}
    FROM totals t LEFT JOIN page p ON 1
    LEFT JOIN shop_product_versions v ON v.sku_key=p.sku_key AND v.revision=COALESCE(p.preferred_revision,
      (SELECT MAX(d.revision) FROM shop_product_versions d WHERE d.sku_key=p.sku_key AND (p.label_time IS NULL OR d.updated_at<=p.label_time)),
      p.fallback_revision,(SELECT MIN(d.revision) FROM shop_product_versions d WHERE d.sku_key=p.sku_key))
    ${summary?'':'LEFT JOIN quotes q ON q.id=p.quote_id'} ORDER BY ${finalOrder}`;
}

export function chainReportPage(db:D1Database,filters:ChainReportFilters,section:'summary',page:number,pageSize:number,snapshot:string|null):Promise<ReportPage<'summary',ChainReportSummaryRow>>;
export function chainReportPage(db:D1Database,filters:ChainReportFilters,section:'movements',page:number,pageSize:number,snapshot:string|null):Promise<ReportPage<'movements',ChainReportMovementRow>>;
export async function chainReportPage(db:D1Database,filters:ChainReportFilters,section:Section,page:number,pageSize:number,snapshot:string|null) {
  if(!Number.isSafeInteger(page)||page<0||!Number.isSafeInteger(pageSize)||pageSize<1||pageSize>500||!Number.isSafeInteger(page*pageSize))
    throw new InventoryError('invalid_field',400,'page');
  const {start,end}=chainReportDateBounds(filters.from,filters.to);
  const sku=filters.sku.toLowerCase()||null,scope:Scope=sku?alias=>alias+'.sku_key=?1':()=>'?1 IS NULL';
  // D1 batches run in one transaction. The fingerprint and the rows therefore describe one
  // database state even if a catalogue edit or sale commits while this request is in flight.
  const [metadata,result]=await db.batch([
    db.prepare(fingerprintQuery(scope)).bind(sku),
    db.prepare(dataQuery(scope,section)).bind(sku,start,end,filters.kind||null,pageSize,page*pageSize)
  ]);
  const current=await tokenHash(JSON.stringify(['chain-report-1',sku,filters.from,filters.to,filters.kind,metadata.results[0]]));
  if(snapshot!==null&&snapshot!==current)throw new InventoryError('report_changed',409);
  const records=result.results as DatabaseRow[];
  const rows=records.filter(r=>r.sku_key!==null).map(r=>{
    const labels=chainAlertLabels(r.sku??r.sku_key!,r.combination_key,r.name_en,r.name_ar,r.chain_label);
    if(section==='summary')return {...labels,added:r.added,deducted:r.deducted,closing:r.closing,closingState:r.closing_state,
      movementCount:r.movement_count,partial:!!r.partial};
    return {...labels,id:r.stream+':'+r.event_id,kind:r.kind,change:r.change,balance:r.balance,occurredAt:r.created_at,
      quoteId:r.quote_id,enquiryId:r.enquiry_id};
  });
  return {snapshot:current,section,page,pageSize,total:records[0].total,rows};
}
