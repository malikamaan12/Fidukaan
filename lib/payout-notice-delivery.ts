import {env} from 'cloudflare:workers';
import {studioMailSettings,type QuoteMailEnvironment} from './quote-mail';
import {dispatchPayoutNotifications} from './payout-mail';

const environment=env as QuoteMailEnvironment & {ADMIN_EMAIL?:string};
export const payoutMailSettings=(request:Request)=>studioMailSettings(request,environment);
export function payoutAdminEmail() {
  const email=environment.ADMIN_EMAIL?.trim()??'';
  return email.length<=254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/u.test(email)?email:'';
}
export async function processPayoutMail(db:D1Database,request:Request,requestId?:string) {
  const config=payoutMailSettings(request);
  if(!config)return {enabled:false,sent:0,failed:0,uncertain:0,more:false};
  const admin=payoutAdminEmail();
  if(admin){
    // An administrator may change before email is configured. A first send uses
    // the current recipient; a previously attempted envelope keeps its identity.
    const match=requestId?' AND request_id=?':'';
    await db.prepare("UPDATE payout_notifications SET recipient=? WHERE event='requested' AND mail_state='pending' AND attempts=0 AND mail_payload IS NULL AND recipient<>?"+match)
      .bind(admin,admin,...(requestId?[requestId]:[])).run();
  }
  return {enabled:true,...await dispatchPayoutNotifications(db,config,requestId,admin)};
}
export async function notifyAfterPayout(db:D1Database,request:Request,requestId:string) {
  try{await processPayoutMail(db,request,requestId);}
  catch{
    // The payout and inbox item already committed. The authenticated maintenance run can resume dispatch.
    console.warn('Payout notification delivery deferred to the next check.');
  }
}
