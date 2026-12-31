import {paymentOptions,tapConfigured} from './payment-settings';
import {reject,stringField,type Input} from './partner-data';

type Config=Cloudflare.Env;
type Attempt={method:string;attempt:string;merchant:string;charge:string|null;started_at:number;captured_at:number|null;total:number};
type Charge={id:string;status:string;currency:string;amount:number;live_mode:boolean;merchant?:{id:string};
  merchant_id?:string;reference?:{order:string;transaction:string};transaction?:{url:string}};
type Purchase={id:string;kind:'order'|'quote';amount:number;email:string;name:string};

const missing=()=>reject('gateway_unavailable',503);
const pending=()=>reject('payment_pending',409);
const mismatch=()=>reject('payment_mismatch',409);

export async function reviewTransfer(db:D1Database,actor:string,d:Input){
  const attempt=stringField(d.attempt,'attempt',36);
  const record=await db.prepare("SELECT * FROM dukaan_checkout WHERE attempt=? AND method IN ('iban','fawran','qr') AND captured_at IS NULL")
    .bind(attempt).first<{submitted_ref:string;purchase:string;total:number;method:string}>();
  if(!record)return pending();
  const decline=d.decision==='reject',now=Date.now();
  if(!decline&&(d.decision!=='approve'||d.confirmed!==true||d.amount!==record.total))return reject('invalid_field');
  const write=decline?db.prepare('DELETE FROM dukaan_checkout WHERE attempt=? AND captured_at IS NULL').bind(attempt):
    db.prepare('UPDATE OR IGNORE dukaan_checkout SET captured_at=?,checked_by=?,charge=? WHERE attempt=? AND captured_at IS NULL')
      .bind(now,actor,'bank:'+record.submitted_ref,attempt);
  const [result]=await db.batch([write,db.prepare(`INSERT INTO vendor_events(id,subject,actor,action,detail,created_at)
    SELECT ?,?,?,?,?,? WHERE changes()=1`).bind(crypto.randomUUID(),record.purchase.slice(6),'staff:'+actor,
      decline?'transfer_rejected':'transfer_approved',record.method+' '+record.submitted_ref,now)]);
  if(!result.meta.changes)return reject('reference_used',409);
  return {purchase:record.purchase,approved:!decline};
}

async function tap(config:Config,charge:string|null,body?:unknown){
  let response:Response;
  try{
    response=await fetch('https://api.tap.company/v2/charges/'+(charge||''),{
      method:charge?'GET':'POST',redirect:'manual',signal:AbortSignal.timeout(10000),
      headers:{Authorization:'Bearer '+config.TAP_SECRET_KEY,'Content-Type':'application/json',Accept:'application/json'},
      ...(body?{body:JSON.stringify(body)}:{})
    });
  }catch{return missing();}
  if(!response.ok)return missing();
  return response.json<Charge>().catch(missing);
}

// Creation is customer-initiated. Verification always reads the stored charge from Tap.
// Never use a payment reference, redirect query or status supplied by the browser.
export async function checkout(db:D1Database,config:Config,p:Purchase,create:boolean,lang='en',submission?:Input):Promise<{url?:string;captured?:string;submitted?:boolean}>{
  const merchant=config.TAP_MERCHANT_ID,origin=config.TAP_RETURN_ORIGIN;

  if(!Number.isSafeInteger(p.amount)||p.amount<=0)return mismatch();
  const key=p.kind+'-'+p.id;
  const method=create?submission?.method||'tap':'tap';
  const options=create?await paymentOptions(db,config):null;
  const transfer=method!=='tap';
  if(options&&(typeof method!=='string'||!['tap','fawran','iban','qr'].includes(method)||!options[method as keyof typeof options]))return missing();
  if(options&&submission?.settingsRevision!==undefined&&submission.settingsRevision!==options.revision)
    return reject('settings_changed',409);
  const ref=transfer?stringField(submission?.reference,'reference',90).normalize('NFKC').toUpperCase().replace(/\s/g,''):'';
  if(transfer&&!/^[A-Z0-9._/-]{4,90}$/.test(ref))return reject('invalid_reference');
  if(options){
    // An order can't be cancelled between the reservation and the remote request.
    const active=p.kind==='order'?"SELECT 1 FROM vendor_orders WHERE id=? AND state='approved'":
      "SELECT 1 FROM quotes q JOIN quote_deliveries d ON d.quote_id=q.id WHERE q.id=? AND q.status='accepted' AND d.status='accepted'";
    const saved=await db.prepare(`INSERT OR IGNORE INTO dukaan_checkout(purchase,attempt,total,merchant,started_at,method,submitted_ref)
      SELECT ?,?,?,?,?,?,? WHERE EXISTS(${active})
      AND coalesce((SELECT revision FROM payment_settings WHERE id=1),0)=?`)
      .bind(key,crypto.randomUUID(),p.amount,transfer?'DUKAAN':merchant!,Date.now(),method,ref||null,p.id,options.revision).run();
    if(transfer){
      if(!saved.meta.changes)return pending();
      return {submitted:true};
    }
  }
  const a=await db.prepare('SELECT * FROM dukaan_checkout WHERE purchase=?').bind(key).first<Attempt>();
  if(!a)return pending();
  if(a.total!==p.amount)return mismatch();
  if(a.method!=='tap'){
    if(!a.captured_at||!a.charge)return pending();
    return {captured:a.charge};
  }
  if(!tapConfigured(config)||!merchant||!origin)return missing();
  if(a.merchant!==merchant)return mismatch();
  if(a.captured_at&&a.charge)return {captured:a.charge};
  if(!a.charge&&!create)return pending();
  // Keep ambiguous creates inside Tap's 24-hour idempotency window.
  if(!a.charge&&Date.now()-a.started_at>23*3600000)return missing();
  const charge=await tap(config,a.charge,a.charge?undefined:{
    amount:p.amount/100,currency:'QAR',customer_initiated:true,threeDSecure:true,save_card:false,
    description:'DUKAAN',merchant:{id:merchant},source:{id:'src_all'},
    reference:{order:key,transaction:a.attempt,idempotent:a.attempt},
    customer:{first_name:p.name,email:p.email},receipt:{email:false,sms:false},
    redirect:{url:origin+(p.kind==='quote'?'/site/quote.html?lang=':'/site/?lang=')+(lang==='ar'?'ar':'en')+
      (p.kind==='quote'?'':'#/shop/dukaan/orders')}
  });
  if(!charge||!/^chg_[A-Za-z0-9_-]+$/.test(charge.id)||charge.live_mode!==true||
    (charge.merchant?.id||charge.merchant_id)!==merchant||charge.currency!=='QAR'||charge.amount!==p.amount/100||
    charge.reference?.order!==key||charge.reference?.transaction!==a.attempt||(a.charge&&a.charge!==charge.id))return mismatch();
  if(!a.charge){
    const saved=await db.prepare('UPDATE OR IGNORE dukaan_checkout SET charge=? WHERE purchase=? AND attempt=? AND (charge IS NULL OR charge=?)')
      .bind(charge.id,key,a.attempt,charge.id).run();
    if(!saved.meta.changes)return mismatch();
  }
  if(charge.status==='CAPTURED'){
    if(!a.charge)return checkout(db,config,p,false,lang);
    const recorded=await db.prepare('UPDATE dukaan_checkout SET captured_at=coalesce(captured_at,?) WHERE purchase=? AND attempt=? AND charge=?')
      .bind(Date.now(),key,a.attempt,charge.id).run();
    if(!recorded.meta.changes)return mismatch();
    return {captured:charge.id};
  }
  if(['CANCELLED','DECLINED','FAILED','VOID','TIMEDOUT','ABANDONED','RESTRICTED'].includes(charge.status)){
    await db.prepare('DELETE FROM dukaan_checkout WHERE purchase=? AND attempt=? AND captured_at IS NULL').bind(key,a.attempt).run();
    return reject('payment_failed',409);
  }
  if(!create||charge.status!=='INITIATED'||!charge.transaction?.url)return pending();
  const url=new URL(charge.transaction.url);
  if(url.protocol!=='https:'||!url.hostname.endsWith('.tap.company')||url.username||url.password||url.port)return mismatch();
  return {url:url.href};
}

export async function quotePayment(db:D1Database,config:Config,id:string,create=false,lang='en',submission?:Input){
  const q=await db.prepare(`SELECT q.currency,q.delivery_minor,q.items,e.email,e.name FROM quotes q
    JOIN enquiries e ON e.id=q.enquiry_id JOIN quote_deliveries d ON d.quote_id=q.id
    WHERE q.id=? AND q.status='accepted' AND d.status='accepted'`).bind(id)
    .first<{name:string;email:string;currency:string;delivery_minor:number;items:string}>();
  if(!q||q.currency!=='QAR')return mismatch();
  const lines=JSON.parse(q.items) as {quantity:number;price:number}[];
  const amount=q.delivery_minor+lines.reduce((s,l)=>s+Math.round(l.quantity*Math.round(l.price*100)),0);
  return checkout(db,config,{kind:'quote',id,amount,name:q.name,email:q.email},create,lang,submission);
}
