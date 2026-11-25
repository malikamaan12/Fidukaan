import { env } from 'cloudflare:workers';
import { isStudioAdmin } from '../../../../lib/admin-access';
import { CatalogueError,currentCatalogue,prepareEdits,templateProducts,writeEdits } from '../../../../lib/catalogue-store';
import { readCatalogueCsv } from '../../../../lib/catalogue-import';
import { cataloguePhotoPrefix } from '../../../../lib/shop-product';
import { shopImage } from '../../../../lib/shop-catalogue';
import { artworkPixels } from '../../../../lib/uv-file';

const json=(value:unknown,status=200)=>Response.json(value,{status,headers:{'Cache-Control':'no-store'}});
const denied=()=>json({error:'not_authorized'},403);
async function discardUpload(request:Request) {
  // Drain without buffering or interpreting a rejected body. The next keep-alive request can then proceed.
  try{await request.body?.pipeTo(new WritableStream<Uint8Array>());}catch{}
}
async function rejectWrite(request:Request) {
  await discardUpload(request);
  return denied();
}
function failure(error:unknown) {
  if(error instanceof CatalogueError)return json({error:error.code,field:error.field,row:error.row},error.status);
  return json({error:'storage_unavailable'},503);
}
export async function GET() {
  if(!await isStudioAdmin())return denied();
  if(!env.DB)return json({error:'storage_unavailable'},503);
  try {
    return json({products:Array.from((await currentCatalogue(env.DB)).values()),templates:templateProducts()});
  } catch(error){return failure(error);}
}
const photoLimit=5*1024*1024, csvLimit=1024*1024;
async function photoData(file:File) {
  if(file.size>photoLimit)throw new CatalogueError('photo_too_large',413,'photo');
  const bytes=await file.arrayBuffer(), pixels=artworkPixels(bytes,file.name);
  if(!pixels || pixels[0]*pixels[1]>20000000)throw new CatalogueError('invalid_photo',400,'photo');
  const view=new DataView(bytes),n=bytes.byteLength;
  let type='';
  if(/\.png$/i.test(file.name)){
    // An IHDR on its own is not a displayable product photo.
    let idat=false;
    for(let i=8;i+12<=n;){
      const length=view.getUint32(i),tag=view.getUint32(i+4);
      if(length>n-i-12)break;
      if(tag===0x49444154 && length>0)idat=true;
      if(tag===0x49454e44 && length===0 && idat && i+12===n){type='image/png';break;}
      i+=length+12;
    }
  } else if(/\.jpe?g$/i.test(file.name) && view.getUint16(n-2)===0xffd9)type='image/jpeg';
  else if(/\.webp$/i.test(file.name) && view.getUint32(4,true)+8===n)type='image/webp';
  if(!type)throw new CatalogueError('invalid_photo',400,'photo');
  return {bytes,type};
}
async function readRequest(request:Request) {
  const contentType=request.headers.get('content-type')||'';
  if(Number(request.headers.get('content-length'))>photoLimit+65536){
    await discardUpload(request);
    throw new CatalogueError('file_too_large',413);
  }
  try {
    if(contentType.startsWith('application/json'))return {payload:await request.json(),photo:null,csv:null};
    if(contentType.startsWith('multipart/form-data')){
      const form=await request.formData(),payload=form.get('payload');
      if(typeof payload!=='string' || form.getAll('payload').length!==1)throw new Error();
      const photo=form.get('photo'),csv=form.get('csv');
      if(form.getAll('photo').length>1 || form.getAll('csv').length>1 || (photo!==null&&!(photo instanceof File)) || (csv!==null&&!(csv instanceof File)))throw new Error();
      return {payload:JSON.parse(payload),photo,csv};
    }
  } catch {throw new CatalogueError('invalid_field',400,'payload');}
  await discardUpload(request);
  throw new CatalogueError('invalid_field',400,'payload');
}

export async function POST(request:Request) {
  if(!await isStudioAdmin())return rejectWrite(request);
  if(!env.DB || !env.BUCKET)return json({error:'storage_unavailable'},503);
  const origin=request.headers.get('origin');
  if(origin && origin!==new URL(request.url).origin)return rejectWrite(request);
  try {
    const {payload,photo,csv}=await readRequest(request);
    if(!payload || typeof payload!=='object')throw new CatalogueError('invalid_field',400,'payload');
    if(payload.action==='import') {
      if(!(csv instanceof File) || photo || typeof payload.preview!=='boolean')throw new CatalogueError('invalid_csv',400,'csv');
      if(csv.size>csvLimit)throw new CatalogueError('file_too_large',413,'csv');
      let content:string;
      try{content=new TextDecoder('utf-8',{fatal:true}).decode(await csv.arrayBuffer());}catch{throw new CatalogueError('invalid_csv',400,'csv');}
      const rows=readCatalogueCsv(content),pending=prepareEdits(rows,await currentCatalogue(env.DB));
      if(!payload.preview)await writeEdits(env.DB,pending);
      const updated=pending.filter(record=>record.prior).length;
      return json({count:pending.length,updated,created:pending.length-updated});
    }
    if(payload.action!=='save' || csv || (payload.removePhoto!==undefined && typeof payload.removePhoto!=='boolean'))throw new CatalogueError('invalid_field',400,'payload');
    if(photo && payload.removePhoto)throw new CatalogueError('invalid_field',400,'photo');
    const pending=prepareEdits([{product:payload.product,expectedRevision:payload.expectedRevision}],await currentCatalogue(env.DB));
    const {product,prior}=pending[0];
    let imageKey:string|undefined;
    if(photo){
      const {bytes,type}=await photoData(photo);
      // Each save owns its object so discarding a losing concurrent edit cannot delete another listing's image.
      imageKey=(crypto.randomUUID()+crypto.randomUUID()).replace(/-/g,'');
      await env.BUCKET.put('catalogue/photos/'+imageKey,bytes,{httpMetadata:{contentType:type}});
      product.image=cataloguePhotoPrefix+imageKey;
    } else if(payload.removePhoto)product.image=shopImage(product.template);
    try {
      await writeEdits(env.DB,pending);
    } catch(error) {
      if(imageKey && !await env.DB.prepare('SELECT 1 FROM shop_product_versions WHERE image_key=? LIMIT 1').bind(imageKey).first())await env.BUCKET.delete('catalogue/photos/'+imageKey);
      throw error;
    }
    return json({product},prior?200:201);
  } catch(error){return failure(error);}
}
