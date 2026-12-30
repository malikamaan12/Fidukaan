import {env} from 'cloudflare:workers';
import {canManageInventory} from '../../../../lib/admin-access';
import {InventoryError,inventoryAction,inventoryCounts,inventoryPage,restockWorksheet} from '../../../../lib/chain-alerts';
import {chainInventoryReport} from '../../../../lib/chain-report';
import {chainHistoryCsv} from '../../../../lib/chain-history-csv';
import {chainHistoryPage} from '../../../../lib/chain-history-read';
import {chainAlertEmailReady} from '../../../../lib/chain-alert-mail';

const json=(body:unknown,status=200)=>Response.json(body,{status,headers:{'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff'}});
function failure(error:unknown){
  return error instanceof InventoryError?json({error:error.code,field:error.field},error.status):json({error:'storage_unavailable'},503);
}
export async function GET(request:Request){
  if(!await canManageInventory())return json({error:'not_authorized'},403);
  if(!env.DB)return json({error:'storage_unavailable'},503);
  try{
    const params=new URL(request.url).searchParams;
    if(params.get('view')==='restock')return json(await restockWorksheet(env.DB));
    if(params.get('view')==='report')return await chainInventoryReport(env.DB,params);
    if(params.get('view')==='history'){
      const formats=params.getAll('format');
      if(formats.length===1 && formats[0]==='csv')return await chainHistoryCsv(env.DB,params);
      if(formats.length && (formats.length!==1 || formats[0]!=='json'))throw new InventoryError('invalid_field',400,'format');
      return json(await chainHistoryPage(env.DB,params));
    }
    if(params.get('view')==='summary')return json({counts:await inventoryCounts(env.DB)});
    return json({...await inventoryPage(env.DB,params),emailReady:chainAlertEmailReady(request)});
  }catch(error){return failure(error);}
}
async function readAction(request:Request):Promise<Record<string,unknown>>{
  if(request.headers.get('content-type')?.split(';')[0].trim()!=='application/json' || !request.body)
    throw new InventoryError('invalid_field',400,'payload');
  const reader=request.body.getReader(),decoder=new TextDecoder(),limit=4096;
  let bytes=0,raw='';
  try{
    for(;;){
      const part=await reader.read();
      if(part.done)break;
      bytes+=part.value.byteLength;
      if(bytes>limit){await reader.cancel();throw new InventoryError('invalid_field',413,'payload');}
      raw+=decoder.decode(part.value,{stream:true});
    }
    const body=JSON.parse(raw+decoder.decode());
    if(body && typeof body==='object' && !Array.isArray(body))return body;
  }catch(error){if(error instanceof InventoryError)throw error;}finally{reader.releaseLock();}
  throw new InventoryError('invalid_field',400,'payload');
}
export async function POST(request:Request){
  const origin=request.headers.get('origin');
  if(!await canManageInventory() || (origin && origin!==new URL(request.url).origin))return json({error:'not_authorized'},403);
  if(!env.DB)return json({error:'storage_unavailable'},503);
  try{return json(await inventoryAction(env.DB,await readAction(request)));}
  catch(error){return failure(error);}
}

