import {env} from 'cloudflare:workers';
import {isStudioAdmin} from '../../../../lib/admin-access';
import {necklaceFontPublished} from '../../../../lib/catalogue-store';
import {fontFileLimit,FontUploadError} from '../../../../lib/necklace-font-file';
import {fontKeyPattern,fontObjectPath,storeNecklaceFont} from '../../../../lib/necklace-font-storage';

const json=(body:unknown,status:number)=>Response.json(body,{status,headers:{'Cache-Control':'no-store'}});
const missing=()=>new Response(null,{status:404,headers:{'Cache-Control':'no-store'}});
const unavailable=()=>json({error:'storage_unavailable'},503);

async function discardBody(request:Request) {
  try{await request.body?.pipeTo(new WritableStream<Uint8Array>());}catch{}
}

// Enforce the limit while reading too, including for streamed uploads without Content-Length.
async function uploadForm(request:Request) {
  const limit=fontFileLimit+32*1024,type=request.headers.get('content-type')||'';
  if(!/^multipart\/form-data\s*;/i.test(type) || !request.body){
    await discardBody(request);throw new FontUploadError('invalid_field');
  }
  if(Number(request.headers.get('content-length'))>limit){
    await discardBody(request);throw new FontUploadError('font_too_large');
  }
  const reader=request.body.getReader(),parts:ArrayBuffer[]=[];
  let size=0;
  try {
    for(;;){
      const {done,value}=await reader.read();
      if(done)break;
      size+=value.byteLength;
      if(size<=limit)parts.push(value.slice().buffer);
      else parts.length=0;
    }
  } finally {reader.releaseLock();}
  if(size>limit)throw new FontUploadError('font_too_large');
  try{return await new Response(new Blob(parts),{headers:{'Content-Type':type}}).formData();}
  catch{throw new FontUploadError('invalid_field');}
}

export async function POST(request:Request) {
  const origin=request.headers.get('origin');
  if(!await isStudioAdmin() || (origin && origin!==new URL(request.url).origin)){
    await discardBody(request);
    return json({error:'not_authorized'},403);
  }
  if(!env.BUCKET)return unavailable();
  try {
    const form=await uploadForm(request),file=form.get('file'),group=form.get('group');
    if(form.getAll('file').length!==1 || form.getAll('group').length!==1 || !(file instanceof File) ||
      (group!=='latinFont'&&group!=='arabicFont'))throw new FontUploadError('invalid_field');
    if(file.size>fontFileLimit)throw new FontUploadError('font_too_large');
    const fontKey=await storeNecklaceFont(env.BUCKET,file,group);
    return json({fontKey},200);
  } catch(error) {
    if(error instanceof FontUploadError)return json({error:error.code},error.code==='font_too_large'?413:400);
    return unavailable();
  }
}

export async function GET(request:Request) {
  const id=new URL(request.url).searchParams.get('id')||'';
  if(!fontKeyPattern.test(id))return missing();
  if(!env.DB||!env.BUCKET)return unavailable();
  try{
    const published=await necklaceFontPublished(env.DB,id);
    if(!published && !await isStudioAdmin())return missing();
    const object=await env.BUCKET.get(fontObjectPath(id));
    if(!object?.httpMetadata?.contentType)return missing();
    const headers={
      'Content-Type':object.httpMetadata.contentType,'X-Content-Type-Options':'nosniff',
      'Cache-Control':published?'public, max-age=31536000, immutable':'private, no-store',
      'ETag':'"'+id+'"'
    };
    if(request.headers.get('if-none-match')===headers.ETag)return new Response(null,{status:304,headers});
    return new Response(object.body,{headers:{...headers,'Content-Length':String(object.size)}});
  }catch{return unavailable();}
}
