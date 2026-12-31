import {paymentOptions} from '../../../lib/payment-settings';
import {quotePayment} from '../../../lib/dukaan-checkout';
import {partnerFailure} from '../../../lib/partner-http';
import {decideQuote,legacyWithdrawal,quoteInventory,quoteStockIssue} from '../../../lib/quote-decisions';
import {shopAttachment,shopBagLimit} from '../../../lib/shop-bag';
import { publicJob, trackingKey } from '../../../lib/print-production';
import { env } from 'cloudflare:workers';
import { tokenHash } from '../../../lib/quote-mail';
import { isFreshOffer } from '../../../lib/quote-validity';
import { savedTideBrief, catalogueItemLabels } from '../../../lib/tide-catalogue';
import { suggestedQuote, isProduction, tracksProduction } from '../../../lib/service-quotes';

const json=(data:unknown,status=200)=>Response.json(data,{status,headers:{'Cache-Control':'no-store','Referrer-Policy':'no-referrer','X-Content-Type-Options':'nosniff'}});
const decisions={approve:'accepted',decline:'declined','request-changes':'changes_requested'} as const;
type Action=keyof typeof decisions|'view'|'design-file'|'checkout';
type QuoteRow={
  print_stage:string; print_ready_date:string; print_updated_at:number; print_revision:number; token_hash:string;
  delivery_id:string; delivery_status:string; expires_at:number; responded_at:number|null; change_request:string|null;
  chain_requirements:string|null;
  id:string; enquiry_id:string; revision_of:string|null; previous_request:string|null; items:string; terms:string;
  currency:string; language:string; valid_until:string; delivery_minor:number; created_at:number; status:string;
  parent_status:string|null; parent_delivery:string|null; parent_expiry:number|null;
  name:string; service:string; design:string; enquiry_status:string; response_source:string|null; decision_pending:number; file_key:string|null; file_name:string|null
};

export async function POST(request:Request) {
  const origin=request.headers.get('origin');
  if (origin && origin!==new URL(request.url).origin) return json({error:'Invalid origin'},403);
  if (!env.DB) return json({error:'Unavailable'},503);
  try {
    const body=await request.json() as {token?:string,action?:Action,note?:unknown,line?:number};
    if (!/^[a-f0-9]{64}$/.test(body.token||'')) return json({error:'This link is invalid or unavailable.'},404);
    const action=body.action;
    if (action!=='view' && action!=='checkout' && action!=='design-file' && !(action && Object.hasOwn(decisions,action))) return json({error:'Invalid action'},400);
    const hash=await tokenHash(body.token!);
    const row=await env.DB.prepare(`SELECT d.id AS delivery_id,CASE WHEN ${legacyWithdrawal} THEN 'withdrawn' ELSE d.status END AS delivery_status,d.expires_at,d.responded_at,d.change_request,d.response_source,
      q.id,q.enquiry_id,q.revision_of,q.chain_requirements,q.print_stage,q.print_ready_date,q.print_updated_at,q.print_revision,d.token_hash,prior.change_request AS previous_request,
      parent.status AS parent_status,prior.status AS parent_delivery,prior.expires_at AS parent_expiry,q.items,q.terms,q.currency,q.language,
      q.valid_until,q.delivery_minor,q.created_at,q.status,e.status AS enquiry_status,e.name,e.service,e.design,e.file_key,e.file_name,
      EXISTS (SELECT 1 FROM quotes sibling JOIN quote_deliveries pending ON pending.quote_id=sibling.id
        WHERE sibling.enquiry_id=e.id AND sibling.id<>q.id AND pending.status IN ('sending','uncertain')) AS decision_pending
      FROM quote_deliveries d JOIN quotes q ON q.id=d.quote_id JOIN enquiries e ON e.id=q.enquiry_id
      LEFT JOIN quotes parent ON parent.id=q.revision_of LEFT JOIN quote_deliveries prior ON prior.quote_id=q.revision_of WHERE d.token_hash=?
      OR d.quote_id=(SELECT quote_id FROM quote_reminders WHERE token_hash=?)`).bind(hash,hash).first<QuoteRow>();
    if (!row) return json({error:'This link is invalid or unavailable.'},404);
    const expired=()=>json({code:'expired',language:row.language==='ar'?'ar':'en'},410);
    // Also honour closures saved by older versions before withdrawal updated the delivery row.
    if(row.delivery_status==='withdrawn'||row.status==='withdrawn'||(row.delivery_status==='sent'&&['declined','accepted'].includes(row.enquiry_status)))
      return json({code:'withdrawn',language:row.language==='ar'?'ar':'en'},410);
    if (row.expires_at<=Date.now() || row.delivery_status==='expired') return expired();
    if (!['sent','accepted','declined','changes_requested','superseded'].includes(row.delivery_status) ||
        !['issued','accepted','declined','changes_requested','superseded'].includes(row.status)) return json({error:'This quote is unavailable.'},409);
    const inventory=quoteInventory(row),serviceBrief=inventory.brief;
    const hasDesignFile=Boolean(serviceBrief && isProduction(row.service) && row.file_key && row.file_name);
    if (action==='design-file') {
      let path=row.file_key,filename=row.file_name;
      const line=body.line;
      if(row.service==='storefront'&&typeof line==='number'&&Number.isInteger(line)&&line>=0&&line<shopBagLimit){
        filename=serviceBrief && 'lines' in serviceBrief.scope ? shopAttachment(serviceBrief.scope.lines?.[line])||null : null;
        if(path)path+='/'+line;
      }else if(!hasDesignFile)return json({error:'Design file unavailable.'},404);
      if(!path||!filename||!env.BUCKET)return json({error:'Design file unavailable.'},404);
      const object=await env.BUCKET.get(path);
      if (!object) return json({error:'Design file unavailable.'},404);
      const name=encodeURIComponent(filename).replace(/['()*]/g,c=>'%'+c.charCodeAt(0).toString(16));
      return new Response(object.body,{headers:{'Content-Type':'application/octet-stream','Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer','Content-Disposition':"attachment; filename*=UTF-8''"+name}});
    }
    let items=inventory.items;
    const units=inventory.units;
    if(action==='checkout'){
      if(!body.note||typeof body.note!=='object'||Array.isArray(body.note))return json({error:'Invalid payment method'},400);
      try{return json(await quotePayment(env.DB,env,row.id,true,row.language,body.note as Record<string,unknown>));}
      catch(e){return partnerFailure(e);}
    }
    if (action!=='view') {
      if(row.delivery_status!=='sent')return json({code:'quote_closed'},409);
      const note=action==='request-changes' && typeof body.note==='string'?body.note.trim():null;
      if(action==='request-changes'&&(!note||note.length>2000))return json({error:'Enter a change request of up to 2,000 characters.'},400);
      const decision=decisions[action];
      const result=await decideQuote(env.DB,request,row,inventory,decision,'customer',note);
      if(result.http===410)return expired();
      if(!('now' in result))return json(result,result.http);
      row.delivery_status=decision;row.responded_at=result.now!;row.change_request=note;row.response_source='customer';
    }
    const catalogue=savedTideBrief(row.service,row.design),template=suggestedQuote(serviceBrief);
    if (template) items=items.map((item:{description:string})=>{
      const match=template.items.find((line:{labels:Record<string,string>})=>line && Object.values(line.labels).includes(item.description));
      return {...item,labels:match?.labels||null};
    });
    if (catalogue) items=items.map((item:{description:string})=>({...item,labels:catalogueItemLabels(item.description)}));
    const production=tracksProduction(row.service)&&row.delivery_status==='accepted'
      ? {...publicJob(row),key:await trackingKey(row.id,row.token_hash)} : null;
    const serverNow=Date.now();
    const payment=row.delivery_status==='accepted'?await env.DB.prepare('SELECT method,captured_at FROM dukaan_checkout WHERE purchase=?')
      .bind('quote-'+row.id).first():null;
    return json({quote:{...(row.delivery_status==='accepted'?{payment,methods:await paymentOptions(env.DB,env)}:{}),reference:row.id,revisionOf:row.revision_of,fresh:isFreshOffer(row.parent_status,row.parent_delivery,row.parent_expiry,serverNow),serverNow,changeRequest:row.change_request,previousChangeRequest:row.previous_request,
      ...(units?.length?{necklaceUnits:units}:{}),...(row.delivery_status==='sent' && row.decision_pending?{decisionPending:true}:{}),
      ...(row.delivery_status==='sent' && inventory.demand?{stockIssue:await quoteStockIssue(env.DB,inventory)}:{}),
      ...(production?{production}:{}),name:row.name,items,catalogue,serviceBrief,hasDesignFile,terms:row.terms,currency:row.currency,language:row.language,
      validUntil:row.valid_until,deliveryMinor:row.delivery_minor,createdAt:row.created_at,status:row.delivery_status,
      respondedAt:row.responded_at,respondedBy:row.response_source,expiresAt:row.expires_at}});
  } catch {
    return json({error:'Quote unavailable.'},500);
  }
}
