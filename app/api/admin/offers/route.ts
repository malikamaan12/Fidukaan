import {env} from 'cloudflare:workers';
import {isStudioAdmin} from '../../../../lib/admin-access';
import {partnerJson,partnerInput,partnerFailure,finishRejectedBody} from '../../../../lib/partner-http';
import {editShopOffer,offerList} from '../../../../lib/offer-store';

export async function GET(){
  if(!await isStudioAdmin())return partnerJson({error:'not_authorized'},403);
  if(!env.DB)return partnerJson({error:'storage_unavailable'},503);
  try{return partnerJson({offers:await offerList(env.DB,true),now:Date.now()});}
  catch(error){return partnerFailure(error);}
}
export async function POST(request:Request){
  if(!await isStudioAdmin()){
    await finishRejectedBody(request);return partnerJson({error:'not_authorized'},403);
  }
  if(!env.DB)return partnerJson({error:'storage_unavailable'},503);
  try{return partnerJson(await editShopOffer(env.DB,await partnerInput(request)));}
  catch(error){return partnerFailure(error);}
}
