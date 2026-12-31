import {env} from 'cloudflare:workers';
import {loginDetails,setPartnerPassword} from '../../../../lib/partner-password';
import {isStudioAdmin} from '../../../../lib/admin-access';
import {accountById,createPartner,editTerms,listPartners,partnerDirectory,uuid} from '../../../../lib/partner-data';
import {editOffer} from '../../../../lib/partner-pricing';
import {adjustEarning,confirmSale,partnerDashboard} from '../../../../lib/partner-ledger';
import {getStaffIdentity} from '../../../../lib/admin-access';
import {payRequest,payoutQueue,recordPayout,reviewPayout} from '../../../../lib/partner-payouts';
import {listPayoutNotices,readPayoutNotice} from '../../../../lib/payout-notices';
import {notifyAfterPayout} from '../../../../lib/payout-notice-delivery';
import {listPayoutEmails,retryPayoutEmail} from '../../../../lib/payout-email-admin';
import {finishRejectedBody,partnerFailure,partnerInput,partnerJson} from '../../../../lib/partner-http';

const denied=()=>partnerJson({error:'not_authorized'},403);
export async function GET(request:Request){
  try{
    if(!await isStudioAdmin())return denied();
    if(!env.DB)return partnerJson({error:'storage_unavailable'},503);
    const url=new URL(request.url),id=url.searchParams.get('id');
    if(url.searchParams.get('view')==='directory')return partnerJson(await partnerDirectory(env.DB,url));
    if(url.searchParams.get('view')==='payoutEmails')return partnerJson(await listPayoutEmails(env.DB,request));
    if(url.searchParams.get('view')==='notices')return partnerJson(await listPayoutNotices(env.DB,url,{admin:true}));
    if(url.searchParams.get('view')==='payouts')return partnerJson(await payoutQueue(env.DB,url));
    if(id===null)return partnerJson(await listPartners(env.DB,url));
    const account=await accountById(env.DB,uuid(id,'id'));
    return partnerJson({login:await loginDetails(env.DB,account.id),...await partnerDashboard(env.DB,account,url,true)});
  }catch(error){return partnerFailure(error);}
}
export async function POST(request:Request){
  try{
    if(!await isStudioAdmin()){await finishRejectedBody(request);return denied();}
    const body=await partnerInput(request);
    if(!env.DB)return partnerJson({error:'storage_unavailable'},503);
    if(body.action==='readPayoutNotice')return partnerJson(await readPayoutNotice(env.DB,body,{admin:true}));
    if(body.action==='retryPayoutEmail')return partnerJson(await retryPayoutEmail(env.DB,request,body));
    if(body.action==='invite'){
      const result=await createPartner(env.DB,body,null);
      return partnerJson({id:result.id},201);
    }
    const id=uuid(body.id,'id');
    if(body.action==='credentials')return await setPartnerPassword(env.DB,request,id,body,true);
    if(body.action==='adjustEarning'){
      const user=await getStaffIdentity();
      if(!user)return denied();
      const result=await adjustEarning(env.DB,id,body,user.userId);
      return partnerJson({id:result.id},result.created?201:200);
    }
    if(body.action==='approvePayout'||body.action==='declinePayout'||body.action==='payPayout'){
      const result=body.action==='payPayout'?await payRequest(env.DB,id,body):
        await reviewPayout(env.DB,id,body,body.action==='approvePayout'?'approved':'declined');
      await notifyAfterPayout(env.DB,request,result.id);
      return partnerJson({id:result.id,status:result.status,...(result.entryId?{entryId:result.entryId}:{})},result.created?201:200);
    }
    if(body.action==='terms')await editTerms(env.DB,id,body);
    else if(body.action==='offer')await editOffer(env.DB,id,body);
    else if(body.action==='confirm'||body.action==='payout'){
      const result=body.action==='confirm'?await confirmSale(env.DB,id,body):await recordPayout(env.DB,id,body);
      return partnerJson({id:result.id},result.created?201:200);
    }else return partnerJson({error:'invalid_field',field:'action'},400);
    return partnerJson({id});
  }catch(error){return partnerFailure(error);}
}
