import {env} from 'cloudflare:workers';
import {getChatGPTUser} from '../../chatgpt-auth';
import {getStaffIdentity,isStudioAdmin} from '../../../lib/admin-access';
import {partnerUser} from '../../../lib/partner-password';
import {ownAccount,reject} from '../../../lib/partner-data';
import {partnerInput,partnerJson,partnerFailure} from '../../../lib/partner-http';
import {servePhoto,submitPhotos} from '../../../lib/vendor-photos';
import {currentMember} from '../../../lib/shop-members';
import {salesRead,salesWrite,type SalesAccess} from '../../../lib/vendor-sales';

async function access(request:Request,db:D1Database):Promise<SalesAccess>{
  const scope=new URL(request.url).searchParams.get('scope');
  if(scope==='shop')return {kind:'shop',member:await currentMember(db,request)};
  if(scope==='admin'){
    const staff=await getStaffIdentity();
    if(!staff||!await isStudioAdmin())return reject('not_authorized',403);
    return {kind:'admin',actor:staff.userId};
  }
  const user=await partnerUser(db,request,getChatGPTUser);
  if(!user)return reject('sign_in',401);
  if(scope==='vendor'){
    const a=await ownAccount(db,user);
    if(a&&['vendor','supplier'].includes(a.role))return {kind:'vendor',account:a};
  }
  return reject('not_authorized',403);
}
export async function GET(request:Request){
  try{
    if(!env.DB)return partnerJson({error:'storage_unavailable'},503);
    const photo=new URL(request.url).searchParams.get('photo');
    if(photo&&!env.BUCKET)return partnerJson({error:"storage_unavailable"},503);
    if(photo&&env.BUCKET)return await servePhoto(env.DB,env.BUCKET,await access(request,env.DB),photo);
    return partnerJson(await salesRead(env.DB,await access(request,env.DB),new URL(request.url)));
  }catch(error){return partnerFailure(error);}
}
export async function POST(request:Request){
  try{
    if(!env.DB)return partnerJson({error:'storage_unavailable'},503);
    if(request.headers.get('content-type')?.startsWith('multipart/form-data')&&!env.BUCKET)return partnerJson({error:"storage_unavailable"},503);
    if(env.BUCKET&&request.headers.get('content-type')?.startsWith('multipart/form-data'))
      return partnerJson(await submitPhotos(env.DB,env.BUCKET,await access(request,env.DB),request));
    const d=await partnerInput(request);
    return partnerJson(await salesWrite(env.DB,await access(request,env.DB),d));
  }catch(error){return partnerFailure(error);}
}
