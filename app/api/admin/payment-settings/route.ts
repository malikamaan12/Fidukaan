import {env} from 'cloudflare:workers';
import {getStaffIdentity,isStudioAdmin} from '../../../../lib/admin-access';
import {partnerJson,partnerFailure} from '../../../../lib/partner-http';
import {settings,saveSettings,qrLimit} from '../../../../lib/payment-settings';

export async function GET(){
  try{
    if(!await isStudioAdmin())return partnerJson({error:'not_authorized'},403);
    if(!env.DB)return partnerJson({error:'storage_unavailable'},503);
    return partnerJson(await settings(env.DB,env));
  }catch(error){return partnerFailure(error);}
}

export async function POST(request:Request){
  try{
    const user=await getStaffIdentity();
    if(!user||!await isStudioAdmin()||request.headers.get('origin')!==new URL(request.url).origin)
      return partnerJson({error:'not_authorized'},403);
    if(!env.DB)return partnerJson({error:'storage_unavailable'},503);
    if(!request.headers.get('content-type')?.startsWith('multipart/form-data;'))return partnerJson({error:'invalid_field'},400);
    const size=Number(request.headers.get('content-length'));
    if(!(size>0&&size<=qrLimit+16384))return partnerJson({error:'photo_limit',field:'qr'},413);
    const form=await request.formData().catch(()=>null);
    const raw=form?.get('settings'),file=form?.get('qr')??undefined;
    if(typeof raw!=='string'||raw.length>5000||typeof file==='string'||form!.getAll('qr').length>1)
      return partnerJson({error:'invalid_field'},400);
    let body:unknown;
    try{body=JSON.parse(raw);}catch{return partnerJson({error:'invalid_field'},400);}
    return partnerJson(await saveSettings(env.DB,env,user.userId,body,file));
  }catch(error){return partnerFailure(error);}
}
