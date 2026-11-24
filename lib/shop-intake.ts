import { uvMatchesOriginals } from './uv-assets';
import { uvAttachmentName } from './uv-layout';
import { tokenHash } from './quote-mail';
import { normalizeBag } from './shop-catalogue';

const fail=(status:number)=>Response.json({error:'Check the bag and its artwork.'},{status});
export async function artworkHash(bytes:ArrayBuffer){
  const hash=new Uint8Array(await crypto.subtle.digest('SHA-256',bytes));
  return Array.from(hash,b=>b.toString(16).padStart(2,'0')).join('');
}
export async function enquiryId(key:string,name:string,email:string,details:string,design:string,hashes:string[]){
  const digest=await tokenHash(JSON.stringify([key,name,email,details,design,hashes]));
  return [digest.slice(0,8),digest.slice(8,12),digest.slice(12,16),digest.slice(16,20),digest.slice(20,32)].join('-');
}
export async function saveShopEnquiry(db:D1Database,bucket:R2Bucket,data:FormData,design:string,name:string,email:string,language:string,details:string){
  const key=String(data.get('requestKey')||'');
  if(!/^[a-f0-9-]{36}$/.test(key))return fail(400);
  const lines=normalizeBag(JSON.parse(design).quoteScope.lines);
  if(!lines)return fail(400);
  const originals:{index:number;file:File}[]=[];
  let total=0;
  for(const [index,line] of lines.entries()){
    const files=data.getAll('art-'+index),plan=line.uvPlan;
    const expected=uvAttachmentName(plan);
    if(expected){
      const file=files[0];
      if(files.length!==1||!(file instanceof File)||file.name!==expected||!file.size||file.size>10000000)return fail(400);
      total+=file.size;if(total>20000000)return fail(413);
      originals.push({index,file});
    }else if(files.length)return fail(400);
  }
  if([...data.keys()].some(k=>k.startsWith('art-')&&!originals.some(o=>k==='art-'+o.index)))return fail(400);
  const hashes:string[]=[];
  for(const {index,file} of originals){
    const bytes=await file.arrayBuffer();
    if(!uvMatchesOriginals(bytes,lines[index].uvPlan))return fail(400);
    hashes.push(await artworkHash(bytes));
  }
  const id=await enquiryId(key,name,email,details,design,hashes);
  if(await db.prepare('SELECT id FROM enquiries WHERE id=?').bind(id).first())return Response.json({id});
  const prefix='shop/'+crypto.randomUUID(),written:string[]=[];
  let keep=false;
  try{
    for(const {index,file} of originals){const path=prefix+'/'+index;await bucket.put(path,await file.arrayBuffer());written.push(path);}
    const result=await db.prepare('INSERT OR IGNORE INTO enquiries (id,name,email,service,details,language,design,file_key,file_name,status,notes,created_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)')
      .bind(id,name,email,'storefront',details,language,design,written.length?prefix:null,null,'new','',Date.now()).run();
    keep=!!result.meta.changes;return Response.json({id},{status:keep?201:200});
  }finally{if(!keep&&written.length)await bucket.delete(written);}
}
