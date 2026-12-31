import {photoLimit,photoType} from './catalogue-gallery';
import {object,reject,uuid,revisionOf,type Input} from './partner-data';
import {salesWrite,type SalesAccess} from './vendor-sales';

const prefix='vendor/photos/';
export async function submitPhotos(db:D1Database,bucket:R2Bucket,x:SalesAccess,request:Request){
  if(x.kind!=='vendor'||x.account.status!=='active'||request.headers.get('origin')!==new URL(request.url).origin)
    return reject('not_authorized',403);
  const limit=12*1024*1024+65536;
  const size=Number(request.headers.get('content-length'));
  if(!(size>0&&size<=limit))return reject('photo_limit',413);
  const form=await request.formData();
  const raw=form.get('payload');
  if(typeof raw!=='string'||raw.length>32000)return reject('invalid_field');
  let d:Input;
  try{d=object(JSON.parse(raw),'payload');}catch{return reject('invalid_field');}
  if(d.action!=='product')return reject('invalid_field');
  const id=uuid(d.id,'id'),rev=revisionOf(d.expectedRevision);
  const prior=await db.prepare('SELECT photos FROM vendor_products WHERE id=? AND partner_id=? AND revision=?')
    .bind(id,x.account.id,rev).first<{photos:string}>();
  if(rev&&!prior)return reject('revision_conflict',409);
  const old:string[]=JSON.parse(prior?.photos||'[]');
  const removed=Array.isArray(d.remove)?d.remove:[];
  const photos=old.filter(k=>!removed.includes(k)),uploads=form.getAll('photos');
  if(photos.length+uploads.length>4)return reject('photo_limit',413);
  const files:{file:File;key:string;type:string}[]=[];
  let bytes=0;
  for(const file of uploads){
    if(typeof file==='string'||!file.size)return reject('invalid_photo');
    bytes+=file.size;
    if(file.size>photoLimit||bytes>12*1024*1024)return reject('photo_limit',413);
    const type=await photoType(file).catch(()=>reject('invalid_photo'));
    files.push({file,key:crypto.randomUUID(),type});
  }
  const keys=files.map(f=>f.key);
  try{
    for(const f of files)await bucket.put(prefix+f.key,f.file,{httpMetadata:{contentType:f.type}});
    await salesWrite(db,x,d,[...photos,...keys]);
  }catch(error){
    // An ambiguous database response must not remove images from a committed listing.
    if(keys.length){
      const saved=await db.prepare('SELECT photos FROM vendor_products WHERE id=?').bind(id).first<{photos:string}>();
      if(!saved?.photos.includes(keys[0]))await bucket.delete(keys.map(k=>prefix+k));
    }
    throw error;
  }
  const unused=old.filter(k=>!photos.includes(k));
  if(unused.length)await bucket.delete(unused.map(k=>prefix+k)).catch(()=>{});
  return {id};
}

export async function servePhoto(db:D1Database,bucket:R2Bucket,x:SalesAccess,key:string){
  const missing=()=>new Response(null,{status:404,headers:{'Cache-Control':'no-store'}});
  if(!/^[a-f0-9-]{36}$/.test(key))return missing();
  const found=await db.prepare(`SELECT 1 FROM vendor_products p JOIN partner_accounts a ON a.id=p.partner_id
    LEFT JOIN vendor_terms t ON t.partner_id=a.id
    WHERE EXISTS (SELECT 1 FROM json_each(p.photos) WHERE value=?) AND (
      ?='admin' OR p.partner_id=? OR (p.state='approved' AND p.brand_reviewed=1 AND a.status='active' AND a.user_id IS NOT NULL
        AND a.role IN ('vendor','supplier') AND coalesce(p.fee_bps,t.fee_bps) IS NOT NULL))`)
    .bind(key,x.kind,x.kind==='vendor'?x.account.id:'').first();
  if(!found)return missing();
  const photo=await bucket.get(prefix+key);
  if(!photo)return missing();
  return new Response(photo.body,{headers:{'Content-Type':photo.httpMetadata?.contentType||'application/octet-stream',
    'X-Content-Type-Options':'nosniff','Cache-Control':'private, no-store','Content-Security-Policy':"default-src 'none'"}});
}
