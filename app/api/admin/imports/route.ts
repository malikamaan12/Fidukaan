import {env} from 'cloudflare:workers';
import {isStudioAdmin} from '../../../../lib/admin-access';
import {CsvImportError,importKind,readImportRequest,templateCsv} from '../../../../lib/admin-csv';
import {csvImport} from '../../../../lib/admin-csv-import';

const headers={'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer'};
const json=(body:unknown,status=200)=>Response.json(body,{status,headers});
function failure(error:unknown){return error instanceof CsvImportError?
  json({error:error.code,issues:error.issues},error.status):json({error:'storage_unavailable'},503);}
export async function GET(request:Request){
  if(!await isStudioAdmin())return json({error:'not_authorized'},403);
  try{
    const kind=importKind(new URL(request.url).searchParams.get('kind'));
    return new Response(templateCsv(kind),{headers:{...headers,'Content-Type':'text/csv; charset=utf-8',
      'Content-Disposition':`attachment; filename="${kind==='inventory'?'chain-stock':'partner-contacts'}.csv"`}});
  }catch(error){return failure(error);}
}
export async function POST(request:Request){
  const origin=request.headers.get('origin');
  if(!await isStudioAdmin()||(origin&&origin!==new URL(request.url).origin)){
    try{await request.body?.cancel();}catch{}
    return json({error:'not_authorized'},403);
  }
  if(!env.DB)return json({error:'storage_unavailable'},503);
  try{return json(await csvImport(env.DB,await readImportRequest(request)));}catch(error){return failure(error);}
}
