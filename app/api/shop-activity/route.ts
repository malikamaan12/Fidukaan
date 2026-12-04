import {env} from 'cloudflare:workers';
import {isStudioAdmin} from '../../../lib/admin-access';
import {qatarDate} from '../../../lib/tide-catalogue';

const metrics=new Set(['design','bag','lcp_under_2500','lcp_2500_4000','lcp_over_4000']);
const headers={'Cache-Control':'private, no-store'};
export async function POST(r:Request){
  if(!env.DB)return new Response(null,{status:503});
  if(!r.headers.get('content-type')?.startsWith('application/json')||Number(r.headers.get('content-length')||0)>160)return new Response(null,{status:400});
  const origin=r.headers.get('origin');
  if(origin&&origin!==new URL(r.url).origin)return new Response(null,{status:403});
  const body=await r.text();
  if(body.length>160)return new Response(null,{status:400});
  let event;
  try{event=JSON.parse(body);}catch{return new Response(null,{status:400});}
  if(!event||!['en','ar'].includes(event.language)||!metrics.has(event.metric)||Object.keys(event).length!==2)return new Response(null,{status:400});
  await env.DB.prepare('INSERT INTO shop_activity(day,language,metric,count) VALUES(?,?,?,1) ON CONFLICT(day,language,metric) DO UPDATE SET count=count+1')
    .bind(qatarDate(),event.language,event.metric).run();
  return new Response(null,{status:204,headers});
}
export async function GET(){
  if(!await isStudioAdmin())return new Response(null,{status:403,headers});
  if(!env.DB)return new Response(null,{status:503,headers});
  const from=qatarDate(new Date(Date.now()-29*86400000)),start=Date.parse(from+'T00:00:00+03:00');
  const {results}=await env.DB.prepare(`SELECT language,metric,SUM(count) AS total FROM shop_activity WHERE day>=? GROUP BY language,metric
    UNION ALL SELECT language,'enquiries',COUNT(*) FROM enquiries WHERE created_at>=? AND service IN ('storefront','gifts','decor','3d-printing','uv-printing') GROUP BY language
    UNION ALL SELECT q.language,'approved',COUNT(DISTINCT q.enquiry_id) FROM quote_deliveries d JOIN quotes q ON q.id=d.quote_id JOIN enquiries e ON e.id=q.enquiry_id
      WHERE d.status='accepted' AND d.responded_at>=? AND e.service IN ('storefront','gifts','decor','3d-printing','uv-printing') GROUP BY q.language`).bind(from,start,start).all();
  return Response.json({from,through:qatarDate(),rows:results},{headers});
}
