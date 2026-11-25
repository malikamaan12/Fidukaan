import {env} from 'cloudflare:workers';
import {chatGPTSignInPath,getChatGPTUser} from '../../chatgpt-auth';
import {claimPartner,createPartner,editProfile,invitation,ownAccount} from '../../../lib/partner-data';
import {partnerDashboard} from '../../../lib/partner-ledger';
import {finishRejectedBody,partnerFailure,partnerInput,partnerJson} from '../../../lib/partner-http';

const signIn=()=>partnerJson({error:'sign_in',signInUrl:chatGPTSignInPath('/site/#/partners')},401);
export async function GET(request:Request){
  try{
    const user=await getChatGPTUser();
    if(!user)return signIn();
    if(!env.DB)return partnerJson({error:'storage_unavailable'},503);
    const a=await ownAccount(env.DB,user),identity={name:user.displayName,email:user.email};
    if(!a){
      const invite=await invitation(env.DB,user);
      return partnerJson({identity,account:null,invitation:invite?{name:invite.name,role:invite.role}:null});
    }
    return partnerJson({identity,...await partnerDashboard(env.DB,a,new URL(request.url),false)});
  }catch(error){return partnerFailure(error);}
}
export async function POST(request:Request){
  try{
    const user=await getChatGPTUser();
    if(!user){await finishRejectedBody(request);return signIn();}
    const body=await partnerInput(request);
    if(!env.DB)return partnerJson({error:'storage_unavailable'},503);
    if(body.action==='apply'){
      const result=await createPartner(env.DB,body,user);
      return partnerJson({id:result.id},result.created?201:200);
    }
    if(body.action==='claim')return partnerJson({id:await claimPartner(env.DB,user)});
    if(body.action==='profile')return partnerJson({id:await editProfile(env.DB,user,body)});
    return partnerJson({error:'not_authorized'},403);
  }catch(error){return partnerFailure(error);}
}
