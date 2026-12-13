import {CatalogueError,writeEdits} from './catalogue-store';
import {CsvImportError,digest,importKind,readImportCsv,type ImportKind} from './admin-csv';
import {inventoryImportPlan,partnerImportPlan,partnerImportWrites,type ImportGuards,type ImportPlan} from './admin-csv-plans';

function summary(plan:ImportPlan){
  return {count:plan.rows.length,created:plan.rows.filter(r=>r.action==='new').length,
    updated:plan.rows.filter(r=>r.action==='updated').length,unchanged:plan.rows.filter(r=>r.action==='unchanged').length};
}
function receiptWrite(db:D1Database,id:string,kind:ImportKind,hash:string,result:unknown,guards:ImportGuards){
  // A failed guard aborts the entire D1 batch. Receipt and business changes always commit together.
  return db.prepare(`INSERT INTO admin_csv_imports(id,kind,request_hash,result,created_at,guard)
    VALUES(?,?,?,?,?,CASE WHEN
      NOT EXISTS(SELECT 1 FROM json_each(?) e WHERE COALESCE((SELECT MAX(revision) FROM shop_product_versions
        WHERE sku_key=json_extract(e.value,'$.sku')),0) IS NOT json_extract(e.value,'$.revision'))
      AND NOT EXISTS(SELECT 1 FROM json_each(?) e LEFT JOIN shop_chain_stock s
        ON s.sku_key=json_extract(e.value,'$.sku') AND s.combination_key=json_extract(e.value,'$.key')
        WHERE s.quantity IS NOT json_extract(e.value,'$.quantity') OR s.low_threshold IS NOT json_extract(e.value,'$.threshold')
          OR s.state IS NOT json_extract(e.value,'$.state'))
      AND NOT EXISTS(SELECT 1 FROM json_each(?) e LEFT JOIN partner_accounts p ON p.email_key=json_extract(e.value,'$.email')
        WHERE p.id IS NOT json_extract(e.value,'$.id') OR p.revision IS NOT json_extract(e.value,'$.revision'))
      THEN 1 ELSE 0 END)`)
    .bind(id,kind,hash,JSON.stringify(result),Date.now(),JSON.stringify(guards.products),JSON.stringify(guards.stocks),JSON.stringify(guards.partners));
}
async function receipt(db:D1Database,id:string,kind:ImportKind,hash:string){
  const saved=await db.prepare('SELECT kind,request_hash,result FROM admin_csv_imports WHERE id=?').bind(id).first<{kind:string;request_hash:string;result:string}>();
  if(!saved)return null;
  if(saved.kind!==kind||saved.request_hash!==hash)throw new CsvImportError('request_conflict',409);
  return {...JSON.parse(saved.result),replayed:true};
}
export async function csvImport(db:D1Database,body:Record<string,unknown>){
  const kind=importKind(body.kind),commit=body.action==='import';
  if(!commit&&body.action!=='preview'||typeof body.csv!=='string')throw new CsvImportError('invalid_request');
  const records=readImportCsv(body.csv,kind);
  const sourceHash=await digest(kind+'\n'+body.csv);
  const requestId=typeof body.requestId==='string'?body.requestId.toLowerCase():'';
  const fingerprint=typeof body.fingerprint==='string'?body.fingerprint:'';
  const requestHash=await digest(sourceHash+'\n'+fingerprint);
  if(commit){
    if(!/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(requestId)||!/^[a-f0-9]{64}$/.test(fingerprint))throw new CsvImportError('invalid_request');
    const saved=await receipt(db,requestId,kind,requestHash);if(saved)return saved;
  }
  const plan=kind==='inventory'?await inventoryImportPlan(db,records):await partnerImportPlan(db,records);
  const currentFingerprint=await digest(JSON.stringify({sourceHash,guards:plan.guards}));
  const invalidRows=new Set(plan.issues.map(issue=>issue.row));
  for(const row of plan.rows)if(invalidRows.has(row.row))row.action='invalid';
  const result={kind,...summary(plan)};
  if(!commit)return {...result,rows:plan.rows,issues:plan.issues,canImport:!plan.issues.length,fingerprint:plan.issues.length?null:currentFingerprint};
  if(plan.issues.length)throw new CsvImportError('validation_failed',400,plan.issues);
  if(currentFingerprint!==fingerprint)throw new CsvImportError('import_conflict',409);
  const guard=receiptWrite(db,requestId,kind,requestHash,result,plan.guards);
  try{
    if(kind==='inventory')await writeEdits(db,plan.pending,[guard]);
    else await db.batch([guard,...partnerImportWrites(db,plan.contacts,Date.now())]);
  }catch(error){
    // A second request may have finished the same import while this one was waiting for D1.
    const saved=await receipt(db,requestId,kind,requestHash);if(saved)return saved;
    if(error instanceof CatalogueError||String(error).includes('admin_csv_import_guard')||String(error).includes('UNIQUE constraint failed'))
      throw new CsvImportError('import_conflict',409);
    throw error;
  }
  return {...result,replayed:false};
}
