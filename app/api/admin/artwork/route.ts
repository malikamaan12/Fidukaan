import {env} from 'cloudflare:workers';
import {getStaffIdentity} from '../../../../lib/admin-access';
import {isStudioAdmin} from '../../../../lib/admin-access';
import {artworkReview,eraseEnquiryArtwork} from '../../../../lib/enquiry-artwork';
import {uuid} from '../../../../lib/partner-data';
import {finishRejectedBody,partnerFailure,partnerInput,partnerJson} from '../../../../lib/partner-http';

export async function GET(request:Request){
  try{
    if(!await isStudioAdmin())return partnerJson({error:'not_authorized'},403);
    if(!env.DB)return partnerJson({error:'storage_unavailable'},503);
    const id=uuid(new URL(request.url).searchParams.get('id'),'id');
    return partnerJson(await artworkReview(env.DB,id));
  }catch(error){return partnerFailure(error);}
}
export async function POST(request:Request){
  try{
    const user=await getStaffIdentity();
    if(!user||!await isStudioAdmin()){await finishRejectedBody(request);return partnerJson({error:'not_authorized'},403);}
    const body=await partnerInput(request),id=uuid(body.id,'id');
    if(!env.BUCKET||!env.DB)return partnerJson({error:'storage_unavailable'},503);
    return partnerJson(await eraseEnquiryArtwork(env.DB,env.BUCKET,id,body,user.userId));
  }catch(error){return partnerFailure(error);}
}
