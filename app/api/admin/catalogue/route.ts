import {readAvailability,saveAvailability} from '../../../../lib/shop-availability-store';
import { env } from 'cloudflare:workers';
import { notifyAfterChainStock } from '../../../../lib/chain-alert-mail';
import { isStudioAdmin } from '../../../../lib/admin-access';
import { moveCatalogueProducts,undoCatalogueMove,CatalogueMoveConflict } from '../../../../lib/catalogue-bulk-move';
import { readMoveHistory } from '../../../../lib/catalogue-move-history';
import { saveCategory } from '../../../../lib/catalogue-categories';
import { CatalogueError,catalogueWithTaxonomy,currentCatalogue,currentChainCounts,photoPublication,prepareEdits,templateProducts,writeEdits } from '../../../../lib/catalogue-store';
import { readCatalogueCsv,exportCatalogueCsv } from '../../../../lib/catalogue-import';
import { verifyNecklaceFonts } from '../../../../lib/necklace-font-storage';
import { changedNecklaceAssets } from '../../../../lib/necklace-custom.js';
import { verifyNecklaceChainAssets } from '../../../../lib/necklace-chain-storage';
import { photoLimit,prepareGallery } from '../../../../lib/catalogue-gallery';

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
  if(error instanceof CatalogueMoveConflict)return json({error:error.code,skus:error.skus},error.status);
  if(error instanceof CatalogueError)return json({error:error.code,field:error.field,row:error.row},error.status);
  return json({error:'storage_unavailable'},503);
}
export async function GET(request:Request) {
  if(!await isStudioAdmin())return denied();
  if(!env.DB)return json({error:'storage_unavailable'},503);
  try {
    const url=new URL(request.url);
    if(url.searchParams.get('view')==='moveHistory')return await readMoveHistory(env.DB,url);
    const {products,taxonomy}=await catalogueWithTaxonomy(env.DB,true);
    return json({products:Array.from(products.values()),templates:templateProducts(),taxonomy,availability:await readAvailability(env.DB)});
  } catch(error){return failure(error);}
}
const csvLimit=1024*1024;
async function boundedBody(request:Request,limit:number) {
  const length=request.headers.get('content-length');
  if(length!==null && Number(length)>limit){
    await discardUpload(request);
    throw new CatalogueError('file_too_large',413);
  }
  if(length!==null || !request.body)return request;
  // Some clients stream uploads without Content-Length. Keep the same limit and finish reading on overflow.
  const reader=request.body.getReader(),parts:ArrayBuffer[]=[];
  let bytes=0;
  try{
    for(;;){
      const chunk=await reader.read();
      if(chunk.done)break;
      bytes+=chunk.value.byteLength;
      if(bytes<=limit)parts.push(chunk.value.slice().buffer);
      else parts.length=0;
    }
  }finally{reader.releaseLock();}
  if(bytes>limit)throw new CatalogueError('file_too_large',413);
  return new Response(new Blob(parts),{headers:{'Content-Type':request.headers.get('content-type')||''}});
}
async function readRequest(request:Request) {
  const contentType=request.headers.get('content-type')||'';
  const multipart=contentType.startsWith('multipart/form-data');
  if(!multipart && !contentType.startsWith('application/json')){
    await discardUpload(request);
    throw new CatalogueError('invalid_field',400,'payload');
  }
  const catalogueLimit=2*1024*1024;
  const body=await boundedBody(request,(multipart?4*photoLimit:0)+catalogueLimit);
  try {
    if(!multipart)return {payload:await body.json(),photo:null,csv:null,files:[] as File[]};
    const form=await body.formData(),payload=form.get('payload');
    if(typeof payload!=='string' || payload.length>catalogueLimit || form.getAll('payload').length!==1)throw new Error();
    const photo=form.get('photo'),csv=form.get('csv'),files=form.getAll('galleryPhoto');
    if(form.getAll('photo').length>1 || form.getAll('csv').length>1 || (photo!==null&&!(photo instanceof File)) ||
        (csv!==null&&!(csv instanceof File)) || !files.every(v=>v instanceof File))throw new Error();
    return {payload:JSON.parse(payload),photo,csv,files:files as File[]};
  } catch {throw new CatalogueError('invalid_field',400,'payload');}
}

export async function POST(request:Request) {
  if(!await isStudioAdmin())return rejectWrite(request);
  if(!env.DB)return json({error:'storage_unavailable'},503);
  const origin=request.headers.get('origin');
  if(origin && origin!==new URL(request.url).origin)return rejectWrite(request);
  try {
    const {payload,photo,csv,files}=await readRequest(request);
    if(!payload || typeof payload!=='object')throw new CatalogueError('invalid_field',400,'payload');
    if(payload.action==='availability'){
      if(photo||csv||files.length)throw new CatalogueError('invalid_field',400,'payload');
      return json({availability:await saveAvailability(env.DB,payload)});
    }
    if(payload.action==='undoMove'){
      if(photo||csv||files.length)throw new CatalogueError('invalid_field',400,'payload');
      return json(await undoCatalogueMove(env.DB,payload.moveId));
    }
    if(payload.action==='moveProducts'){
      if(photo||csv||files.length)throw new CatalogueError('invalid_field',400,'payload');
      return json(await moveCatalogueProducts(env.DB,payload));
    }
    if(payload.action==='saveCategory'){
      if(photo||csv||files.length)throw new CatalogueError('invalid_field',400,'payload');
      return json(await saveCategory(env.DB,payload),payload.id===undefined?201:200);
    }
    if(!env.BUCKET)return json({error:'storage_unavailable'},503);
    if(payload.action==='export'){
      if(photo||csv||files.length)throw new CatalogueError('invalid_field',400,'payload');
      const csvText=exportCatalogueCsv(payload.skus,await currentCatalogue(env.DB));
      return new Response(csvText,{headers:{'Content-Type':'text/csv; charset=utf-8',
        'Cache-Control':'private, no-store','Content-Disposition':'attachment; filename="dukaan-catalogue.csv"','X-Content-Type-Options':'nosniff'}});
    }
    if(payload.action==='import') {
      if(!(csv instanceof File) || photo || files.length || typeof payload.preview!=='boolean')throw new CatalogueError('invalid_csv',400,'csv');
      if(csv.size>csvLimit)throw new CatalogueError('file_too_large',413,'csv');
      let content:string;
      try{content=new TextDecoder('utf-8',{fatal:true}).decode(await csv.arrayBuffer());}catch{throw new CatalogueError('invalid_csv',400,'csv');}
      const rows=readCatalogueCsv(content),{products,taxonomy}=await catalogueWithTaxonomy(env.DB);
      const pending=prepareEdits(rows,products,taxonomy);
      if(!payload.preview)await writeEdits(env.DB,pending);
      const updated=pending.filter(record=>record.prior).length;
      return json({count:pending.length,updated,created:pending.length-updated});
    }
    if(payload.action!=='save' || csv || (payload.removePhoto!==undefined && typeof payload.removePhoto!=='boolean'))throw new CatalogueError('invalid_field',400,'payload');
    const {products,taxonomy}=await catalogueWithTaxonomy(env.DB,true);
    const pending=prepareEdits([{product:payload.product,expectedRevision:payload.expectedRevision}],products,taxonomy);
    const {product,prior}=pending[0];
    if(product.necklaceOptions && JSON.stringify(product.necklaceOptions)!==JSON.stringify(prior?.necklaceOptions)){
      const added=changedNecklaceAssets(product.necklaceOptions,prior?.necklaceOptions);
      const [fonts,chains]=await Promise.all([verifyNecklaceFonts(env.BUCKET,added),verifyNecklaceChainAssets(env.BUCKET,added)]);
      if(!fonts)throw new CatalogueError('invalid_font',400,'necklaceOptions');
      if(!chains)throw new CatalogueError('invalid_chain_asset',400,'necklaceOptions');
    }
    const {gallery,uploads}=await prepareGallery(product,prior,payload.gallery,files,photo,payload.removePhoto===true);
    product.gallery=gallery;
    product.image=gallery[0];
    const attempted:string[]=[];
    let sources:string[];
    try {
      for(const {file,key,type} of uploads){
        attempted.push(key);
        await env.BUCKET.put('catalogue/photos/'+key,file,{httpMetadata:{contentType:type}});
      }
      sources=await writeEdits(env.DB,pending);
    } catch(error) {
      // New random keys belong to this operation. Check for an acknowledged DB commit before discarding them.
      const unused:string[]=[];
      for(const key of attempted)if(await photoPublication(env.DB,key)===null)unused.push('catalogue/photos/'+key);
      if(unused.length)await env.BUCKET.delete(unused);
      throw error;
    }
    for(const source of sources)await notifyAfterChainStock(env.DB,request,source);
    return json({product:await currentChainCounts(env.DB,product)},prior?200:201);
  } catch(error){return failure(error);}
}
