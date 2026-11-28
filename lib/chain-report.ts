import {InventoryError} from './chain-alerts';
import {inventoryQueryOption as option} from './chain-history-read';
import {chainReportPage,type ChainReportFilters,type ChainReportSummaryRow} from './chain-report-data';
import {csvCell} from './catalogue-import';
import {chainMetals,chainMovementNames,chainSurfaces} from './necklace-combinations';
import {validSku} from './shop-product';

const columns=[
  ['SKU','Product','Chain style','Length (cm)','Metal colour','Finish','Total pieces added','Total pieces deducted','Closing balance','History coverage'],
  ['رمز المنتج','المنتج','نوع السلسلة','الطول (سم)','لون المعدن','التشطيب','إجمالي القطع المضافة','إجمالي القطع المخصومة','الرصيد الختامي','تغطية السجل']
];
const reportPageSize=25,exportPageSize=250;
const privateHeaders={'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff'};

function reportFilters(params:URLSearchParams):ChainReportFilters {
  const sku=(option(params,'sku')??'').trim();
  if(sku&&!validSku(sku))throw new InventoryError('invalid_field',400,'sku');
  const raw=option(params,'kind')||'all';
  if(raw!=='all'&&!Object.hasOwn(chainMovementNames,raw))throw new InventoryError('invalid_field',400,'kind');
  return {sku:sku.toUpperCase(),from:option(params,'from')??'',to:option(params,'to')??'',kind:raw==='all'?'':raw};
}

function csvRows(rows:ChainReportSummaryRow[],language:0|1) {
  const unknown=csvCell(language?'غير معروف':'Unknown'),untracked=csvCell(language?'غير متابَع':'Untracked');
  return rows.map(row=>{
    const {sku,product,chain,length,metal,finish,added,deducted,closing,closingState,partial}=row;
    const metalLabel=chainMetals[metal as keyof typeof chainMetals]?.[language]??metal;
    const finishLabel=chainSurfaces[finish as keyof typeof chainSurfaces]?.[language]??finish;
    const coverage=partial?['Partial history','سجل جزئي']:['Complete','مكتمل'];
    return [csvCell(sku,true),csvCell(product[language]),csvCell(chain[language]),length,csvCell(metalLabel),csvCell(finishLabel),
      added??unknown,deducted??unknown,closingState==='untracked'?untracked:closing??unknown,csvCell(coverage[language])].join(',')+'\r\n';
  }).join('');
}

async function exportReport(db:D1Database,filters:ChainReportFilters,page:number,snapshot:string|null,lang:'en'|'ar',parts:boolean) {
  const i=lang==='ar'?1:0;
  let result=await chainReportPage(db,filters,'summary',page,exportPageSize,snapshot);
  const headers=new Headers({...privateHeaders,'Content-Type':'text/csv; charset=utf-8','Content-Language':lang,
    'Content-Disposition':'attachment; filename="dukaan-chain-stock-report-'+lang+'.csv"','X-Report-Snapshot':result.snapshot});
  const chunks:string[]=[];
  if(page===0)chunks.push('\uFEFF'+columns[i].map(name=>csvCell(name)).join(',')+'\r\n');
  chunks.push(csvRows(result.rows,i));
  // Assemble the direct attachment before returning 200. Both download paths reject a
  // changed snapshot before a user can save a mix of two inventory revisions.
  while((result.page+1)*exportPageSize<result.total){
    const next=result.page+1;
    if(parts){headers.set('X-Report-Next',String(next));break;}
    result=await chainReportPage(db,filters,'summary',next,exportPageSize,result.snapshot);
    chunks.push(csvRows(result.rows,i));
  }
  return new Response(new Blob(chunks),{headers});
}

export async function chainInventoryReport(db:D1Database,params:URLSearchParams) {
  const format=option(params,'format')??'json',section=option(params,'section')??'summary';
  if(format!=='json'&&format!=='csv')throw new InventoryError('invalid_field',400,'format');
  if(section!=='summary'&&section!=='movements')throw new InventoryError('invalid_field',400,'section');
  const rawPage=option(params,'page')??'0',snapshot=option(params,'snapshot');
  if(!/^(0|[1-9]\d{0,8})$/.test(rawPage))throw new InventoryError('invalid_field',400,'page');
  if(snapshot!==null&&!/^[0-9a-f]{64}$/.test(snapshot))throw new InventoryError('invalid_field',400,'snapshot');
  const filters=reportFilters(params),page=Number(rawPage);
  if(format==='csv'){
    const part=option(params,'part'),lang=option(params,'lang')??'en';
    if(part!==null&&part!=='1')throw new InventoryError('invalid_field',400,'part');
    if(lang!=='en'&&lang!=='ar')throw new InventoryError('invalid_field',400,'lang');
    if(page>0&&(!part||!snapshot))throw new InventoryError('invalid_field',400,!part?'page':'snapshot');
    return await exportReport(db,filters,page,snapshot,lang,part==='1');
  }
  const result=section==='summary'
    ?await chainReportPage(db,filters,'summary',page,reportPageSize,snapshot)
    :await chainReportPage(db,filters,'movements',page,reportPageSize,snapshot);
  return Response.json(result,{headers:privateHeaders});
}
