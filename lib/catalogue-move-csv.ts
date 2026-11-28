import {csvCell} from './catalogue-import';
import {moveExportPage,moveExportSnapshot,type MoveHistoryFilters,type MoveReportSnapshot} from './catalogue-move-query';
import {qatarTimestamp} from './qatar-calendar';

type ExportRow=Awaited<ReturnType<typeof moveExportPage>>['rows'][number];
type Language=0|1;
const columns=[
  ['Move ID','Moved at (Doha)','Undo status','Undone at (Doha)','SKU','Product','Previous category','Previous subcategory','New category','New subcategory'],
  ['معرّف النقل','وقت النقل (الدوحة)','حالة التراجع','وقت التراجع (الدوحة)','رمز المنتج','المنتج','الفئة السابقة','الفئة الفرعية السابقة','الفئة الجديدة','الفئة الفرعية الجديدة']
];
const uncategorised=['Uncategorised','بلا فئة'];
const applied=['Applied','نُفّذ النقل'],undone=['Undone','تم التراجع'];

function localLabel(names:readonly string[]|null,language:Language,fallback:string) {
  return names?.[language]||names?.[1-language]||fallback;
}

function pathCells(path:ExportRow['from'],language:Language) {
  const category=path.categoryId===null?uncategorised[language]:localLabel(path.categoryName,language,path.categoryId);
  const subcategory=path.subcategoryId===null?'':localLabel(path.subcategoryName,language,path.subcategoryId);
  return [csvCell(category),csvCell(subcategory)];
}

function csvRows(rows:ExportRow[],language:Language) {
  return rows.map(row=>{
    const status=row.undoneAt===null?applied[language]:undone[language];
    return [csvCell(row.id),csvCell(qatarTimestamp(row.createdAt)),csvCell(status),csvCell(row.undoneAt===null?'':qatarTimestamp(row.undoneAt)),
      csvCell(row.sku,true),csvCell(localLabel(row.name,language,row.sku)),...pathCells(row.from,language),...pathCells(row.destination,language)].join(',')+'\r\n';
  }).join('');
}

export async function moveHistoryCsv(db:D1Database,filters:MoveHistoryFilters,lang:'en'|'ar',requested:MoveReportSnapshot|null=null):Promise<Response> {
  const snapshot=requested??await moveExportSnapshot(db);
  const first=await moveExportPage(db,filters,snapshot,null);
  const language=lang==='ar'?1:0;
  const initial='\uFEFF'+columns[language].map(name=>csvCell(name)).join(',')+'\r\n'+csvRows(first.rows,language);
  const headers={'Content-Type':'text/csv; charset=utf-8','Content-Language':lang,'Cache-Control':'private, no-store',
    'Content-Disposition':'attachment; filename="dukaan-category-move-history-'+lang+'.csv"','X-Content-Type-Options':'nosniff'};
  let after=first.next;
  if(after===null)return new Response(initial,{headers});

  const encoder=new TextEncoder();
  let cancelled=false;
  const body=new ReadableStream<Uint8Array>({
    start(controller){controller.enqueue(encoder.encode(initial));},
    async pull(controller){
      if(after===null){controller.close();return;}
      const page=await moveExportPage(db,filters,snapshot,after);
      if(cancelled)return;
      after=page.next;
      if(page.rows.length)controller.enqueue(encoder.encode(csvRows(page.rows,language)));
      if(after===null)controller.close();
    },
    cancel(){cancelled=true;}
  },{highWaterMark:0});
  return new Response(body,{headers});
}
