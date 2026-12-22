import {qatarDate} from './tide-catalogue';
import {qatarDateBounds} from './qatar-calendar';
import {visitReport} from './visit-report';

export async function shopActivityReport(db:D1Database,params:URLSearchParams,now=Date.now()){
  const through=params.get('to')||qatarDate(new Date(now));
  const from=params.get('from')||qatarDate(new Date(now-29*86400000));
  const includeTests=params.get('tests')==='include';
  if(params.has('tests')&&!['include','exclude'].includes(params.get('tests')!))return null;
  let bounds;
  try{bounds=qatarDateBounds(from,through,()=>new Error('date'));}catch{return null;}
  const {start,end}=bounds;
  if(start===null||end===null||end-start>366*86400000)return null;
  const testClause=includeTests?'':" AND NOT EXISTS (SELECT 1 FROM enquiry_workflow w WHERE w.enquiry_id=e.id AND w.is_test=1)";
  const {results}=await db.prepare(`SELECT day,language,metric,SUM(count) AS total FROM shop_activity WHERE day>=?1 AND day<=?2 GROUP BY day,language,metric
    UNION ALL SELECT date(e.created_at/1000,'unixepoch','+3 hours'),e.language,'enquiries',COUNT(*) FROM enquiries e
      WHERE e.created_at>=?3 AND e.created_at<?4 AND e.service IN ('storefront','gifts','decor','3d-printing','uv-printing')${testClause} GROUP BY 1,2
    UNION ALL SELECT date(a.approved_at/1000,'unixepoch','+3 hours'),e.language,'approved',COUNT(*)
      FROM (SELECT q.enquiry_id,MIN(d.responded_at) AS approved_at FROM quote_deliveries d JOIN quotes q ON q.id=d.quote_id
        WHERE d.status='accepted' GROUP BY q.enquiry_id) a JOIN enquiries e ON e.id=a.enquiry_id
      WHERE a.approved_at>=?3 AND a.approved_at<?4 AND e.service IN ('storefront','gifts','decor','3d-printing','uv-printing')${testClause} GROUP BY 1,2`)
    .bind(from,through,start,end).all<{day:string,language:string,metric:string,total:number}>();
  const totals=new Map<string,{language:string,metric:string,total:number}>();
  for(const row of results){const key=JSON.stringify([row.language,row.metric]),total=totals.get(key)||{language:row.language,metric:row.metric,total:0};total.total+=row.total;totals.set(key,total);}
  return {from,through,includeTests,rows:[...totals.values()],daily:results,journey:await visitReport(db,start,end,now)};
}
