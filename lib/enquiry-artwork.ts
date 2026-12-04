import { attachmentName } from './production-quotes';
import { shopAttachment, shopBagLimit } from './shop-bag';
import { trackedServices } from './print-jobs';
import { reject, type Input } from './partner-data';

type Artwork = {service:string;design:string;file_key:string|null;file_name:string|null};
const unavailable=()=>new Response(null,{status:404,headers:{'Cache-Control':'private, no-store'}});
export function bagArtworkFiles(row:Artwork){
  if(!row.file_key||row.service!=='storefront')return [];
  try{
    const lines=JSON.parse(row.design).quoteScope?.lines;
    return Array.isArray(lines)?lines.slice(0,shopBagLimit).flatMap((line,index)=>{
      const name=attachmentName(shopAttachment(line));return name?[{index,name}]:[];
    }):[];
  }catch{return [];}
}

export async function downloadEnquiryArtwork(db:D1Database,bucket:R2Bucket|undefined,id:string,line:string|null) {
  const row=await db.prepare('SELECT service,design,file_key,file_name FROM enquiries WHERE id=?').bind(id).first<Artwork>();
  if(!row?.file_key||!bucket)return unavailable();
  let key=row.file_key,name=row.file_name;
  if(row.service==='storefront'){
    if(line===null||!/^\d{1,2}$/.test(line)||Number(line)>=shopBagLimit)return unavailable();
    const index=Number(line);
    try{name=shopAttachment(JSON.parse(row.design).quoteScope?.lines?.[index]);}catch{return unavailable();}
    key+='/'+index;
  }else if(line!==null)return unavailable();
  const safe=attachmentName(name).replace(/[\u202a-\u202e\u2066-\u2069]/g,'');
  if(!safe)return unavailable();
  const file=await bucket.get(key);
  if(!file)return unavailable();
  const encoded=encodeURIComponent(safe).replace(/['()*]/g,c=>'%'+c.charCodeAt(0).toString(16).toUpperCase());
  const fallback=safe.replace(/[^\x20-\x7e]|["\\]/g,'_');
  return new Response(file.body,{headers:{'Content-Type':'application/octet-stream','Cache-Control':'private, no-store',
    'X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer',
    'Content-Disposition':`attachment; filename="${fallback}"; filename*=UTF-8''${encoded}`}});
}

const tracked=trackedServices.map(service=>"'"+service+"'").join(',');
// Evaluate this guard again in the atomic claim. The preview never grants authority to remove a later job.
const disposition=`CASE
  WHEN EXISTS (SELECT 1 FROM quotes q LEFT JOIN quote_deliveries d ON d.quote_id=q.id WHERE q.enquiry_id=e.id AND (
    (q.status IN ('draft','issued') AND (d.id IS NULL OR d.status IN ('sending','uncertain','failed') OR (d.status='sent' AND d.expires_at>?1))) OR
    (q.status='accepted' AND (e.service IN (${tracked}) AND q.print_stage!='complete')))) THEN 'active'
  WHEN e.service NOT IN (${tracked}) AND EXISTS(SELECT 1 FROM quotes q WHERE q.enquiry_id=e.id AND q.status='accepted') THEN 'confirm_fulfilment'
  WHEN e.status='declined' OR e.status='expired' THEN 'closed'
  WHEN e.status='accepted' AND EXISTS(SELECT 1 FROM quotes q WHERE q.enquiry_id=e.id AND q.status='accepted')
    THEN CASE WHEN e.service IN (${tracked}) THEN 'completed' ELSE 'confirm_fulfilment' END
  WHEN e.status='quoted' AND EXISTS(SELECT 1 FROM quotes q JOIN quote_deliveries d ON d.quote_id=q.id WHERE q.enquiry_id=e.id
    AND (d.status='expired' OR (d.status='sent' AND d.expires_at<=?1))) THEN 'closed'
  ELSE 'active' END`;
function serverKey(key:string,bag:boolean) {
  const parts=key.split('/');
  return parts.length===2 && parts[0]===(bag?'shop':'enquiries') && /^[\da-f]{8}-[\da-f]{4}-[\da-f]{4}-[\da-f]{4}-[\da-f]{12}$/i.test(parts[1]);
}
type State={service:string;file_key:string|null;disposition:string;shared:number;requested_at:number|null;erased_at:number|null;actor_id:string|null};
export async function artworkReview(db:D1Database,id:string){
  const state=await db.prepare(`SELECT e.service,e.file_key,${disposition} AS disposition,r.requested_at,r.erased_at,r.actor_id,
    EXISTS(SELECT 1 FROM enquiries other WHERE other.id!=e.id AND other.file_key=e.file_key) AS shared
    FROM enquiries e LEFT JOIN enquiry_artwork_erasures r ON r.enquiry_id=e.id WHERE e.id=?2`).bind(Date.now(),id).first<State>();
  if(!state)return reject('not_found',404);
  return {id,state:state.erased_at?'erased':state.requested_at?'processing':!state.file_key?'none':
    state.shared||!serverKey(state.file_key,state.service==='storefront')?'storage_review':state.disposition,
    requestedAt:state.requested_at,erasedAt:state.erased_at,actor:state.actor_id};
}
type Claim={storage_key:string|null;bundle:number;erased_at:number|null};
export async function eraseEnquiryArtwork(db:D1Database,bucket:R2Bucket,id:string,body:Input,actor:string){
  if(body.confirmation!==id||body.eraseOriginals!==true)return reject('confirmation_required',400);
  const now=Date.now();
  const current=await db.prepare('SELECT service,file_key FROM enquiries WHERE id=?').bind(id).first<Pick<Artwork,'service'|'file_key'>>();
  if(!current)return reject('not_found',404);
  if(current.file_key&&!serverKey(current.file_key,current.service==='storefront'))return reject('storage_review',409);
  await db.batch([
    db.prepare(`INSERT OR IGNORE INTO enquiry_artwork_erasures (enquiry_id,storage_key,bundle,actor_id,requested_at)
      SELECT e.id,e.file_key,e.service='storefront',?3,?1 FROM enquiries e WHERE e.id=?2 AND e.file_key=?5
      AND ((${disposition}) IN ('closed','completed') OR ((${disposition})='confirm_fulfilment' AND ?4=1))
      AND NOT EXISTS (SELECT 1 FROM enquiries other WHERE other.id!=e.id AND other.file_key=e.file_key)`)
      .bind(now,id,actor,body.fulfilmentComplete===true?1:0,current.file_key),
    db.prepare('UPDATE enquiries SET file_key=NULL,file_name=NULL WHERE id=? AND file_key=(SELECT storage_key FROM enquiry_artwork_erasures WHERE enquiry_id=?)').bind(id,id)
  ]);
  const claim=await db.prepare('SELECT storage_key,bundle,erased_at FROM enquiry_artwork_erasures WHERE enquiry_id=?').bind(id).first<Claim>();
  if(!claim)return reject('artwork_in_use',409);
  if(!claim.erased_at&&claim.storage_key){
    // Both direct uploads and shop prefixes are generated by this service. Refuse an unexpected historic key for manual review.
    if(!serverKey(claim.storage_key,!!claim.bundle))return reject('storage_review',409);
    if(claim.bundle){
      const prefix=claim.storage_key+'/';
      for(;;){
        const page=await bucket.list({prefix,limit:250});
        if(page.objects.length)await bucket.delete(page.objects.map(object=>object.key));
        if(!page.truncated)break;
      }
    }else await bucket.delete(claim.storage_key);
    await db.prepare('UPDATE enquiry_artwork_erasures SET erased_at=?,storage_key=NULL WHERE enquiry_id=? AND erased_at IS NULL')
      .bind(Date.now(),id).run();
  }
  return artworkReview(db,id);
}
