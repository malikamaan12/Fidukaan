import { env } from 'cloudflare:workers';
import { trackedPrint } from '../../../lib/print-production';

const json=(data:unknown,status=200)=>Response.json(data,{status,headers:{'Cache-Control':'no-store','Referrer-Policy':'no-referrer'}});
export async function POST(request:Request) {
  const origin=request.headers.get('origin');
  if(origin && origin!==new URL(request.url).origin)return json({error:'Invalid origin'},403);
  if(!env.DB)return json({error:'Unavailable'},503);
  try {
    const {reference,key}=await request.json() as {reference?:string;key?:string};
    if(typeof reference!=='string' || !/^[a-f0-9-]{36}$/.test(reference) || typeof key!=='string' || !/^[a-f0-9]{64}$/.test(key))return json({error:'Unavailable'},404);
    const tracking=await trackedPrint(env.DB,reference,key);
    return tracking?json(tracking):json({error:'Unavailable'},404);
  } catch {return json({error:'Could not read print status'},400);}
}
