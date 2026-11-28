import {env} from 'cloudflare:workers';
import {isStudioAdmin} from '../../../../lib/admin-access';
import {necklaceChainAssetPublished} from '../../../../lib/catalogue-store';
import {ChainAssetError,chainModelLimit} from '../../../../lib/necklace-chain-file.js';
import {chainAssetKey,chainAssetPath,knownChainType,storeNecklaceChainAsset} from '../../../../lib/necklace-chain-storage';

const json=(body:unknown,status:number)=>Response.json(body,{status,headers:{'Cache-Control':'no-store'}});
const missing=()=>new Response(null,{status:404,headers:{'Cache-Control':'no-store'}});
const unavailable=()=>json({error:'storage_unavailable'},503);
async function discard(request:Request) {
  try{await request.body?.pipeTo(new WritableStream<Uint8Array>());}catch{}
}
async function uploadForm(request:Request) {
  const type=request.headers.get('Content-Type')||'',limit=chainModelLimit+32768;
  if(!/^multipart\/form-data\s*;/i.test(type)||!request.body){
    await discard(request);throw new ChainAssetError('invalid_field');
  }
  if(Number(request.headers.get('Content-Length'))>limit){
    await discard(request);throw new ChainAssetError('asset_too_large');
  }
  const reader=request.body.getReader(),chunks:ArrayBuffer[]=[];
  let n=0;
  try{
    for(;;){
      const {done,value}=await reader.read();if(done)break;
      n+=value.byteLength;
      if(n<=limit)chunks.push(value.slice().buffer);
      else chunks.length=0;
    }
  }finally{reader.releaseLock();}
  if(n>limit)throw new ChainAssetError('asset_too_large');
  try{return await new Response(new Blob(chunks),{headers:{'Content-Type':type}}).formData();}
  catch{throw new ChainAssetError('invalid_field');}
}
export async function POST(request:Request) {
  const origin=request.headers.get('origin');
  if(!await isStudioAdmin()||(origin&&origin!==new URL(request.url).origin)){
    await discard(request);return json({error:'not_authorized'},403);
  }
  if(!env.BUCKET)return unavailable();
  try{
    const form=await uploadForm(request),file=form.get('file'),kind=form.get('kind');
    if(form.getAll('file').length!==1||form.getAll('kind').length!==1||!(file instanceof File)||
      (kind!=='photo'&&kind!=='model'))throw new ChainAssetError('invalid_field');
    const key=await storeNecklaceChainAsset(env.BUCKET,file,kind);
    return json({key},200);
  }catch(error){
    if(error instanceof ChainAssetError)return json({error:error.code},error.code==='asset_too_large'?413:400);
    return unavailable();
  }
}
export async function GET(request:Request) {
  const params=new URL(request.url).searchParams,kind=params.get('kind'),id=params.get('id')||'';
  if((kind!=='photo'&&kind!=='model')||!chainAssetKey.test(id))return missing();
  if(!env.DB||!env.BUCKET)return unavailable();
  try{
    const published=await necklaceChainAssetPublished(env.DB,kind,id);
    if(!published&&!await isStudioAdmin())return missing();
    const object=await env.BUCKET.get(chainAssetPath(kind,id)),type=object?.httpMetadata?.contentType;
    if(!object||!knownChainType(kind,type))return missing();
    const headers={'Content-Type':type,'X-Content-Type-Options':'nosniff','ETag':'"'+id+'"',
      'Cache-Control':published?'public, max-age=31536000, immutable':'private, no-store'};
    if(request.headers.get('If-None-Match')===headers.ETag)return new Response(null,{status:304,headers});
    return new Response(object.body,{headers:{...headers,'Content-Length':String(object.size)}});
  }catch{return unavailable();}
}
