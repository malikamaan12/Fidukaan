import {approvalKey} from './approval-pin';

const MiB=1024*1024;
const partSize=8*MiB;
const maxModel=256*MiB;
const contentType='model/gltf-binary';
const encoder=new TextEncoder();

export function glbHeader(bytes:Uint8Array,size:number){
 if(bytes.byteLength<12)return false;
 const header=new DataView(bytes.buffer,bytes.byteOffset,12);
 return header.getUint32(0,true)===0x46546c67&&header.getUint32(4,true)===2&&header.getUint32(8,true)===size;
}

type Ticket={file:string,uploadId:string,size:number,expires:number,signature:string};
function payload({file,uploadId,size,expires}:Omit<Ticket,'signature'>){
 return encoder.encode(JSON.stringify(['approval-model',file,uploadId,size,expires]));
}

function validSize(size:number){
 return Number.isSafeInteger(size)&&size>partSize&&size<=maxModel&&size%4===0;
}

// An upload ticket ties a single private object and its exact size to the
// upload initiated here. Each request also requires current staff access.
export async function modelUpload(req:Request,db:D1Database,bucket:R2Bucket,
 input:Record<string,any>,fail:(reason:string,status?:number)=>never){
 if(input.action==='beginModel'){
  const size=input.size;
  if(!validSize(size))return fail('modelSize');
  const file=crypto.randomUUID()+'.glb';
  const key=await approvalKey(db);
  const {uploadId}=await bucket.createMultipartUpload('proofs/'+file,{httpMetadata:{contentType}});
  const ticket={file,uploadId,size,expires:Date.now()+2*60*60*1000};
  const signature=await crypto.subtle.sign('HMAC',key,payload(ticket));
  return {ticket:{...ticket,signature:btoa(String.fromCharCode(...new Uint8Array(signature)))},partSize};
 }
 const t:Ticket=input.ticket;
 if(!t||typeof t.file!=='string'||!/^[a-f0-9-]{36}\.glb$/.test(t.file)||
    typeof t.uploadId!=='string'||!t.uploadId||t.uploadId.length>2048||
    !validSize(t.size)||!Number.isSafeInteger(t.expires)||t.expires<=Date.now()||
    typeof t.signature!=='string'||!/^[a-zA-Z0-9+/]{43}=$/.test(t.signature))return fail('file');
 const signature=Uint8Array.from(atob(t.signature),c=>c.charCodeAt(0));
 if(!await crypto.subtle.verify('HMAC',await approvalKey(db),signature,payload(t)))return fail('denied',403);
 const upload=bucket.resumeMultipartUpload('proofs/'+t.file,t.uploadId);
 const count=Math.ceil(t.size/partSize);
 if(input.action==='abortModel'){
  await upload.abort();
  return {ok:true};
 }
 if(input.action==='finishModel'){
  const tags:unknown[]=input.tags;
  if(!Array.isArray(tags)||tags.length!==count||tags.some(v=>typeof v!=='string'||!v||v.length>256))return fail('file');
  await upload.complete(tags.map((etag,index)=>({partNumber:index+1,etag:String(etag)})));
  return {file:t.file};
 }
 const part=input.part;
 if(input.action!=='modelPart'||req.headers.get('content-type')!==contentType||
    !Number.isSafeInteger(part)||part<1||part>count)return fail('file');
 const expected=Math.min(partSize,t.size-(part-1)*partSize);
 if(Number(req.headers.get('content-length'))!==expected)return fail('file');
 const bytes=new Uint8Array(await req.arrayBuffer());
 if(bytes.length!==expected||(part===1&&!glbHeader(bytes,t.size)))return fail('file');
 const {etag}=await upload.uploadPart(part,bytes);
 return {etag};
}
