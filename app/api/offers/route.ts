import {env} from 'cloudflare:workers';
import {partnerJson,partnerInput,partnerFailure} from '../../../lib/partner-http';
import {offerFeed} from '../../../lib/offer-store';
import {memberCookie,signOutMember,startMember,verifyMember} from '../../../lib/shop-members';
import {validPartnerCode} from '../../../lib/partner-pricing';

export async function GET(request:Request){
  if(!env.DB)return partnerJson({error:'storage_unavailable'},503);
  try{return partnerJson(await offerFeed(env.DB,request));}
  catch(error){return partnerFailure(error);}
}
export async function POST(request:Request){
  if(!env.DB)return partnerJson({error:'storage_unavailable'},503);
  try{
    const data=await partnerInput(request);
    if(data.action==='apply'&&typeof data.code==='string'){
      const partner=typeof data.partnerCode==='string'&&validPartnerCode(data.partnerCode)?data.partnerCode:'';
      if(/^[A-Z0-9_-]{3,24}$/.test(data.code)||(!data.code&&partner))
        return partnerJson(await offerFeed(env.DB,request,data.code,partner));
    }
    if(data.action==='join')return partnerJson(await startMember(env.DB,request,data,env));
    const response=partnerJson({ok:true});
    if(data.action==='verify')response.headers.set('Set-Cookie',await verifyMember(env.DB,data));
    else if(data.action==='logout'){
      await signOutMember(env.DB,request);response.headers.set('Set-Cookie',memberCookie());
    }else return partnerJson({error:'action'},400);
    return response;
  }catch(error){return partnerFailure(error);}
}
