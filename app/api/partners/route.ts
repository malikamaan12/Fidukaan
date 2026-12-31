import {env} from 'cloudflare:workers';
import {chatGPTSignInPath,getChatGPTUser} from '../../chatgpt-auth';
import {partnerUser,setPartnerPassword,loginDetails} from '../../../lib/partner-password';
import {claimPartner,createPartner,editProfile,invitation,ownAccount} from '../../../lib/partner-data';
import {partnerDashboard} from '../../../lib/partner-ledger';
import {requestPayout} from '../../../lib/partner-payouts';
import {listPayoutNotices,readPayoutNotice} from '../../../lib/payout-notices';
import {notifyAfterPayout,payoutAdminEmail} from '../../../lib/payout-notice-delivery';
import {finishRejectedBody,partnerFailure,partnerInput,partnerJson} from '../../../lib/partner-http';

const signIn=()=>partnerJson({error:'sign_in',signInUrl:chatGPTSignInPath('/site/#/partners')},401);
export async function GET(request:Request){
  try{
    if(!env.DB)return partnerJson({error:'storage_unavailable'},503);
    const user=await partnerUser(env.DB,request,getChatGPTUser);
    if(!user)return signIn();
    const a=await ownAccount(env.DB,user),identity={name:user.displayName,email:user.email};
    const url=new URL(request.url);
    if(url.searchParams.get('view')==='notices')return a?partnerJson(await listPayoutNotices(env.DB,url,{partnerId:a.id})):partnerJson({error:'not_found'},404);
    if(!a){
      const invite=await invitation(env.DB,user);
      return partnerJson({identity,account:null,invitation:invite?{name:invite.name,role:invite.role}:null});
    }
    return partnerJson({identity,login:await loginDetails(env.DB,a.id),...await partnerDashboard(env.DB,a,url,false)});
  }catch(error){return partnerFailure(error);}
}
export async function POST(request:Request){
  try{
    if(!env.DB)return partnerJson({error:'storage_unavailable'},503);
    const user=await partnerUser(env.DB,request,getChatGPTUser);
    if(!user){await finishRejectedBody(request);return signIn();}
    const body=await partnerInput(request);
    if(body.action==='credentials'){
      if(body.id!==undefined||body.partnerId!==undefined)return partnerJson({error:'invalid_field'},400);
      const a=await ownAccount(env.DB,user);
      if(!a)return partnerJson({error:'not_authorized'},403);
      if(!user.username&&body.version!==0)return partnerJson({error:'login_changed'},409);
      return await setPartnerPassword(env.DB,request,a.id,body,false);
    }
    if(body.action==='requestPayout'||body.action==='readPayoutNotice'){
      if(body.id!==undefined || body.partnerId!==undefined)return partnerJson({error:'invalid_field',field:'id'},400);
      const account=await ownAccount(env.DB,user);
      if(!account)return partnerJson({error:'not_found'},404);
      if(body.action==='readPayoutNotice')return partnerJson(await readPayoutNotice(env.DB,body,{partnerId:account.id}));
      const result=await requestPayout(env.DB,account.id,body,payoutAdminEmail());
      await notifyAfterPayout(env.DB,request,result.id);
      return partnerJson({id:result.id,status:result.status},result.created?201:200);
    }
    if(body.action==='apply'){
      const result=await createPartner(env.DB,body,user);
      return partnerJson({id:result.id},result.created?201:200);
    }
    if(body.action==='claim')return partnerJson({id:await claimPartner(env.DB,user)});
    if(body.action==='profile')return partnerJson({id:await editProfile(env.DB,user,body)});
    return partnerJson({error:'not_authorized'},403);
  }catch(error){return partnerFailure(error);}
}
