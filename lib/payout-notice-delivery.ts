import {env} from 'cloudflare:workers';
import {studioMailSettings,type QuoteMailEnvironment} from './quote-mail';
import {dispatchPayoutNotifications} from './payout-mail';

const environment=env as QuoteMailEnvironment & {ADMIN_EMAIL?:string;PAYOUT_DELIVERY_ENABLED?:string};
export function payoutMailSettings(request:Request){
  if(environment.PAYOUT_DELIVERY_ENABLED==='false')return null;
  if(environment.PAYOUT_DELIVERY_ENABLED!=='true')return studioMailSettings(request,environment);
  // The studio and its Access-protected partner portal share the same mail queue.
  // Use the existing verified sender. No quote delivery settings are changed.
  const origin=new URL(request.url).origin;
  if(!['https://fidukaan.com','https://fidukaan.fidukaan.workers.dev'].includes(origin))return studioMailSettings(request,environment);
  return studioMailSettings(new Request('https://fidukaan.com/'),{
    RESEND_API_KEY:environment.RESEND_API_KEY,
    QUOTE_FROM_EMAIL:'info@fidukaan.com',QUOTE_CUSTOMER_BASE_URL:'https://fidukaan.com',
    QUOTE_DELIVERY_ENABLED:'true',QUOTE_BUSINESS_NAME:'DUKAAN'
  });
}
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
