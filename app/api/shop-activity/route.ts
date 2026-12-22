import {env} from 'cloudflare:workers';
import {isStudioAdmin} from '../../../lib/admin-access';
import {qatarDate} from '../../../lib/tide-catalogue';
import {shopActivityReport} from '../../../lib/activity-report';
import {recordVisit} from '../../../lib/visit-report';

const metrics=new Set(['pageview','design','bag','lcp_under_2500','lcp_2500_4000','lcp_over_4000']);
const headers={'Cache-Control':'private, no-store'};
export async function POST(r:Request){
  if(!env.DB)return new Response(null,{status:503});
  if(!r.headers.get('content-type')?.startsWith('application/json')||Number(r.headers.get('content-length')||0)>420)return new Response(null,{status:400});
  const origin=r.headers.get('origin');
  if(origin&&origin!==new URL(r.url).origin)return new Response(null,{status:403});
  const body=await r.text();
  if(body.length>420)return new Response(null,{status:400});
  let event;
  try{event=JSON.parse(body);}catch{return new Response(null,{status:400});}
  if(event?.stage)return new Response(null,{status:await recordVisit(env.DB,event)?204:400,headers});
  if(!event||!['en','ar'].includes(event.language)||!metrics.has(event.metric)||Object.keys(event).length!==2)return new Response(null,{status:400});
  await env.DB.prepare('INSERT INTO shop_activity(day,language,metric,count) VALUES(?,?,?,1) ON CONFLICT(day,language,metric) DO UPDATE SET count=count+1')
    .bind(qatarDate(),event.language,event.metric).run();
  return new Response(null,{status:204,headers});
}
export async function GET(request:Request){
  if(!await isStudioAdmin())return new Response(null,{status:403,headers});
  if(!env.DB)return new Response(null,{status:503,headers});
  const report=await shopActivityReport(env.DB,new URL(request.url).searchParams);
  return Response.json(report||{error:'Choose a valid date range of at most 366 days.'},{headers,status:report?200:400});
}
