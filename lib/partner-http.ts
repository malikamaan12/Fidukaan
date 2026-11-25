import { PartnerError,object, reject } from './partner-data';

export const partnerJson=(body:unknown,status=200)=>Response.json(body,{status,headers:{
  'Cache-Control':'private, no-store','Vary':'Cookie','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer'
}});
export function partnerFailure(error:unknown){
  return error instanceof PartnerError?partnerJson({error:error.code,field:error.field},error.status):partnerJson({error:'storage_unavailable'},503);
}
export async function finishRejectedBody(request:Request){
  try{await request.body?.pipeTo(new WritableStream<Uint8Array>());}catch{}
}
export async function partnerInput(request:Request) {
  const origin=request.headers.get('origin');
  if(origin && origin!==new URL(request.url).origin){await finishRejectedBody(request);return reject('not_authorized',403);}
  if(!request.headers.get('content-type')?.startsWith('application/json')){await finishRejectedBody(request);return reject('invalid_field',400,'payload');}
  const limit=32768;
  if(Number(request.headers.get('content-length'))>limit){await finishRejectedBody(request);return reject('invalid_field',413,'payload');}
  const reader=request.body?.getReader();
  if(!reader)return reject('invalid_field',400,'payload');
  const decoder=new TextDecoder(),chunks:string[]=[];
  let length=0;
  try{
    for(;;){
      const chunk=await reader.read();
      if(chunk.done)break;
      length+=chunk.value.byteLength;
      if(length<=limit)chunks.push(decoder.decode(chunk.value,{stream:true}));
    }
  }finally{reader.releaseLock();}
  if(length>limit)return reject('invalid_field',413,'payload');
  chunks.push(decoder.decode());
  let parsed:unknown;
  try{parsed=JSON.parse(chunks.join(''));}catch{return reject('invalid_field',400,'payload');}
  return object(parsed,'payload');
}
