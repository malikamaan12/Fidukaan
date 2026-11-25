import { catalogueChanged, type CatalogueGuard } from './catalogue-store';
import { uvMatchesOriginals } from './uv-assets';
import {artworkPixels} from './uv-file';
import {sourceStlVertices,scanQrFace} from './print-qr-proof';
import {inspectTriangles} from './print-mesh';
import {shopAttachment,shopService,normalizeBag,giftPackingPlan,fitGiftBox,giftSplitFits} from './service-quotes';
import { tokenHash } from './quote-mail';


const fail=(status:number)=>Response.json({error:'Check the bag and its artwork.'},{status});
export async function artworkHash(bytes:ArrayBuffer){
  const hash=new Uint8Array(await crypto.subtle.digest('SHA-256',bytes));
  return Array.from(hash,b=>b.toString(16).padStart(2,'0')).join('');
}
export async function enquiryId(key:string,name:string,email:string,details:string,design:string,hashes:string[]){
  const digest=await tokenHash(JSON.stringify([key,name,email,details,design,hashes]));
  return [digest.slice(0,8),digest.slice(8,12),digest.slice(12,16),digest.slice(16,20),digest.slice(20,32)].join('-');
}
async function matchesShopFile(line:NonNullable<ReturnType<typeof normalizeBag>>[number],bytes:ArrayBuffer){
  if(line.uvPlan)return uvMatchesOriginals(bytes,line.uvPlan);
  if(shopService(line.sku)==='gifts')return !!artworkPixels(bytes,line.spec.designFile);
  const plan=line.spec.printPlan,points=sourceStlVertices(bytes);
  if(!plan||!points||points.length!==plan.mesh.triangles*9)return false;
  const mesh=inspectTriangles(points);
  const close=(a:number,b:number)=>Math.abs(a-b)<=Math.max(.00001,Math.abs(b)*1e-6);
  if(!mesh.size.every((n:number,i:number)=>close(n,plan.mesh.size[i]))||!close(mesh.area,plan.mesh.area)||!close(mesh.volume,plan.mesh.volume)||
    ['boundary','nonManifold','winding','degenerate'].some(k=>mesh[k as keyof typeof mesh]!==plan.mesh[k]))return false;
  for(const side of Object.keys(plan.qrScans||{})){
    if(!(await scanQrFace(points,plan.shape,side,plan.scale,line.spec.material)).url)return false;
  }
  return true;
}
export async function saveShopEnquiry(db:D1Database,bucket:R2Bucket,data:FormData,design:string,name:string,email:string,language:string,details:string,catalogue:CatalogueGuard){
  const key=String(data.get('requestKey')||'');
  if(!/^[a-f0-9-]{36}$/.test(key))return fail(400);
  const {lines:submittedLines,giftBox}=JSON.parse(design).quoteScope;
  const lines=normalizeBag(submittedLines);
  if(!lines)return fail(400);
  const originals:{index:number;file:File}[]=[];
  let total=0;
  for(const [index,line] of lines.entries()){
    const files=data.getAll('art-'+index),expected=shopAttachment(line);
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
    try{if(!await matchesShopFile(lines[index],bytes))return fail(400);}catch{return fail(400);}
    hashes.push(await artworkHash(bytes));
  }
  const id=await enquiryId(key,name,email,details,design,hashes);
  if(await db.prepare('SELECT id FROM enquiries WHERE id=?').bind(id).first())return Response.json({id});
  if(catalogue.stale.length)return catalogueChanged(catalogue.stale,language);
  if(giftBox){
    const plan=giftPackingPlan(lines,giftBox.message,giftBox.layout);
    const fits=giftBox.split?giftSplitFits(lines,plan,giftBox.split):fitGiftBox(lines,plan,giftBox.size||'small').outside?.length===0;
    if(!fits){
      const error=giftBox.split?(language==='ar'?'راجع مقاس كل صندوق ومحتوياته وبطاقة الهدية.':'Check the size, contents and gift card in each box.'):
        (language==='ar'?'اختر صندوقاً يتّسع لكل المحتويات.':'Choose a box that fits every item.');
      return Response.json({field:'giftBox',reason:'fit',error},{status:400});
    }
  }
  const prefix='shop/'+crypto.randomUUID(),written:string[]=[];
  let keep=false;
  try{
    for(const {index,file} of originals){const path=prefix+'/'+index;await bucket.put(path,await file.arrayBuffer());written.push(path);}
    // Read current revisions in the same statement as the insert, including edits made during artwork validation.
    const newer="SELECT DISTINCT v.sku FROM json_each(?) j JOIN shop_product_versions v ON v.sku_key=json_extract(j.value,'$.key') WHERE COALESCE(v.quote_revision,v.revision)>json_extract(j.value,'$.revision')";
    const guard=JSON.stringify(catalogue.references);
    const result=await db.prepare('INSERT OR IGNORE INTO enquiries (id,name,email,service,details,language,design,file_key,file_name,status,notes,created_at) SELECT ?,?,?,?,?,?,?,?,?,?,?,? WHERE NOT EXISTS ('+newer+')')
      .bind(id,name,email,'storefront',details,language,design,written.length?prefix:null,null,'new','',Date.now(),guard).run();
    keep=!!result.meta.changes;
    if(keep)return Response.json({id},{status:201});
    if(await db.prepare('SELECT id FROM enquiries WHERE id=?').bind(id).first())return Response.json({id});
    const changed=await db.prepare(newer).bind(guard).all<{sku:string}>();
    return catalogueChanged(changed.results.map(row=>row.sku),language);
  }finally{if(!keep&&written.length)await bucket.delete(written);}
}
