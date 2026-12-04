import {env} from 'cloudflare:workers';
import {isStudioAdmin} from '../../../lib/admin-access';
import {quoteMailSettings,type QuoteMailEnvironment} from '../../../lib/quote-mail';
import {sendQuote} from '../../../lib/quote-delivery';

const json=(value:unknown,status=200)=>Response.json(value,{status,headers:{'Cache-Control':'no-store','Referrer-Policy':'no-referrer'}});
export async function GET(request:Request){
  if(!await isStudioAdmin())return json({error:'Not authorized'},403);
  return json({ready:!!quoteMailSettings(request,env as QuoteMailEnvironment)});
}
export async function POST(request:Request){
  if(!await isStudioAdmin())return json({error:'Not authorized'},403);
  const origin=request.headers.get('origin');
  if(origin&&origin!==new URL(request.url).origin)return json({error:'Invalid origin'},403);
  const settings=quoteMailSettings(request,env as QuoteMailEnvironment);
  if(!settings||!env.DB)return json({code:'email_setup'},503);
  try{
    const body=await request.json() as {action?:'send'|'retry'|'check';quoteId?:string;enquiryId?:string;attempt?:number};
    const action=body.action??'send';
    if(!['send','retry','check'].includes(action)||typeof body.enquiryId!=='string'||typeof body.quoteId!=='string'||
      (action!=='send'&&(!Number.isSafeInteger(body.attempt)||(body.attempt??0)<1)))return json({code:'invalid_input'},400);
    const result=await sendQuote(env.DB,settings,body.enquiryId,body.quoteId,action,body.attempt);
    return json({status:result.code,code:result.code},result.http);
  }catch{return json({code:'unavailable'},500);}
}
