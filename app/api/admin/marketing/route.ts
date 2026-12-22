import {env} from 'cloudflare:workers';
import {isStudioAdmin} from '../../../../lib/admin-access';
import {partnerJson,partnerInput,partnerFailure,finishRejectedBody} from '../../../../lib/partner-http';
import {editMail,mailDesk} from '../../../../lib/marketing';

export async function GET(request:Request){
  if(!await isStudioAdmin())return partnerJson({error:'not_authorized'},403);
  if(!env.DB)return partnerJson({error:'storage_unavailable'},503);
  try{return partnerJson(await mailDesk(env.DB,new URL(request.url).searchParams,env));}
  catch(error){return partnerFailure(error);}
}
export async function POST(request:Request){
  if(!await isStudioAdmin()){
    await finishRejectedBody(request);return partnerJson({error:'not_authorized'},403);
  }
  if(!env.DB)return partnerJson({error:'storage_unavailable'},503);
  try{return partnerJson(await editMail(env.DB,await partnerInput(request),env));}
  catch(error){return partnerFailure(error);}
}
