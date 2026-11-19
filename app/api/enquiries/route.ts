import { env } from 'cloudflare:workers';
const fail=(error:string,status=400)=>Response.json({error},{status});
export async function POST(request:Request){
 try {
  if(Number(request.headers.get('content-length')||0)>11_000_000)return fail('File too large',413);
  const data=await request.formData();
  const val=(key:string,max:number)=>String(data.get(key)||'').trim().slice(0,max);
  const name=val('name',150),email=val('email',254),service=val('service',100),details=val('details',5000),language=val('language',2),design=val('design',10000);
  if(!name||!email||!service||!details||!/^\S+@\S+\.\S+$/.test(email))return fail('Please complete the required fields.');
  if(!env.DB||!env.BUCKET)return fail('Storage is not available',503);
  const file=data.get('file');let fileKey:string|null=null,fileName:string|null=null;
  if(file instanceof File && file.size){
   if(file.size>10_000_000)return fail('File too large',413);
   if(!/\.(stl|obj|glb|png|jpg|jpeg|webp|pdf)$/i.test(file.name))return fail('Unsupported file type');
   fileKey=`enquiries/${crypto.randomUUID()}`;fileName=file.name.slice(0,200);await env.BUCKET.put(fileKey,await file.arrayBuffer(),{httpMetadata:{contentType:'application/octet-stream'}});
  }
  const id=crypto.randomUUID();
  try {await env.DB.prepare('INSERT INTO enquiries (id,name,email,service,details,language,design,file_key,file_name,status,notes,created_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)').bind(id,name,email,service,details,language==='ar'?'ar':'en',design,fileKey,fileName,'new','',Date.now()).run();}
  catch(e){if(fileKey)await env.BUCKET.delete(fileKey);throw e}
  return Response.json({id},{status:201});
 }catch {return fail('Unable to save the enquiry. Please try again.',500)}
}
