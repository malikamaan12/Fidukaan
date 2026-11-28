import {chainHistoryLabels,InventoryError} from './chain-alerts';
import {chainHistoryPage,type ChainHistoryEntry} from './chain-history-read';
import {chainMetals,chainMovementNames,chainSurfaces} from './necklace-combinations';
import {csvCell} from './catalogue-import';

const columns=[
  ['SKU','Product','Chain style','Length (cm)','Metal colour','Finish','Date and time (Qatar)','Movement type','Pieces added','Pieces deducted','Balance after','Quote reference'],
  ['رمز المنتج','المنتج','نوع السلسلة','الطول (سم)','لون المعدن','التشطيب','التاريخ والوقت (قطر)','نوع الحركة','القطع المضافة','القطع المخصومة','الرصيد بعد الحركة','مرجع عرض السعر']
];
const exportPageSize=250;
const qatarClock=new Intl.DateTimeFormat('en-GB',{timeZone:'Asia/Qatar',calendar:'gregory',numberingSystem:'latn',
  year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',second:'2-digit',hourCycle:'h23'});

function qatarTimestamp(ms:number){
  const parts=Object.fromEntries(qatarClock.formatToParts(ms).map(({type,value})=>[type,value]));
  return `${parts.year.padStart(4,'0')}-${parts.month}-${parts.day} ${parts.hour}:${parts.minute}:${parts.second}`;
}
function option(params:URLSearchParams,field:string){
  const values=params.getAll(field);
  if(values.length>1)throw new InventoryError('invalid_field',400,field);
  return values[0]??null;
}

function movementLine(entry:ChainHistoryEntry,languageIndex:0|1,prefix:string) {
  const {change,balance,kind}=entry,unknown=languageIndex?'غير معروف':'Unknown';
  const missingAmount=kind==='opening'||kind==='tracking_ended'?'':csvCell(unknown);
  const added=change===null?missingAmount:Math.max(0,change);
  const deducted=change===null?missingAmount:Math.max(0,-change);
  const after=balance??csvCell(kind==='tracking_ended'?(languageIndex?'غير متابَع':'Untracked'):unknown);
  return [prefix,qatarTimestamp(entry.occurredAt),csvCell(chainMovementNames[kind][languageIndex]),added,deducted,after,
    csvCell(entry.quoteId??'')].join(',')+'\r\n';
}

export async function chainHistoryCsv(db:D1Database,params:URLSearchParams) {
  const lang=option(params,'lang')??'en',part=option(params,'part'),revisionText=option(params,'revision');
  if(lang!=='en' && lang!=='ar')throw new InventoryError('invalid_field',400,'lang');
  if(part!==null && part!=='1')throw new InventoryError('invalid_field',400,'part');
  const continuing=option(params,'before')!==null;
  if(continuing && !part)throw new InventoryError('invalid_field',400,'before');
  if((revisionText!==null)!==continuing || (revisionText!==null && (!/^(?:0|[1-9]\d{0,15})$/.test(revisionText) || !Number.isSafeInteger(Number(revisionText)))))
    throw new InventoryError('invalid_field',400,'revision');

  const first=await chainHistoryPage(db,params,exportPageSize);
  const info=await chainHistoryLabels(db,first.sku,first.key,revisionText===null?null:Number(revisionText));
  const i=lang==='ar'?1:0;
  const metal=chainMetals[info.metal as keyof typeof chainMetals][i],finish=chainSurfaces[info.finish as keyof typeof chainSurfaces][i];
  const prefix=[csvCell(info.sku,true),csvCell(info.product[i]),csvCell(info.chain[i]),info.length,csvCell(metal),csvCell(finish)].join(',');
  const lines=(entries:ChainHistoryEntry[])=>entries.map(entry=>movementLine(entry,i,prefix)).join('');
  const header='\uFEFF'+columns[i].map(label=>csvCell(label)).join(',')+'\r\n';
  const body=(continuing?'':header)+lines(first.entries);
  const filename='dukaan-stock-history-'+first.sku+'-'+first.key.replace(/\|/g,'-')+'-'+lang+'.csv';
  const headers=new Headers({'Content-Type':'text/csv; charset=utf-8','Content-Disposition':'attachment; filename="'+filename+'"',
    'Content-Language':lang,'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff','X-History-Revision':String(info.revision)});
  // The dashboard downloads bounded pieces and creates the file only after all of them succeed.
  // A normal download URL streams the same records in the same order.
  if(part || !first.nextBefore){
    if(part && first.nextBefore)headers.set('X-History-Next',first.nextBefore);
    return new Response(body,{headers});
  }
  const encoder=new TextEncoder(),nextParams=new URLSearchParams(params);
  let before:string|null=first.nextBefore;
  const stream=new ReadableStream<Uint8Array>({
    start(controller){controller.enqueue(encoder.encode(body));},
    async pull(controller){
      if(!before){controller.close();return;}
      nextParams.set('before',before);
      const page=await chainHistoryPage(db,nextParams,exportPageSize);
      before=page.nextBefore;
      controller.enqueue(encoder.encode(lines(page.entries)));
      if(!before)controller.close();
    }
  });
  return new Response(stream,{headers});
}

