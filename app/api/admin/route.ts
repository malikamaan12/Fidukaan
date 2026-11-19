import { env } from 'cloudflare:workers';
import { getChatGPTUser } from '../../chatgpt-auth';
const err=(message:string,status=400)=>Response.json({error:message},{status});
async function allowed(){const user=await getChatGPTUser();const admin=(env as unknown as {ADMIN_EMAIL?:string}).ADMIN_EMAIL;return !!(user&&admin&&user.email.toLowerCase()===admin.toLowerCase());}
export async function GET(request:Request){
 if(!await allowed())return err('Not authorized',403);if(!env.DB)return err('Storage unavailable',503);
 const u=new URL(request.url);const id=u.searchParams.get('id');const file=u.searchParams.get('file');
 if(file){const row=await env.DB.prepare('SELECT file_key,file_name FROM enquiries WHERE id=?').bind(file).first<{file_key:string,file_name:string}>();if(!row?.file_key||!env.BUCKET)return err('Not found',404);const object=await env.BUCKET.get(row.file_key);if(!object)return err('Not found',404);return new Response(object.body,{headers:{'Content-Type':'application/octet-stream','Content-Disposition':`attachment; filename="download"`,'X-Content-Type-Options':'nosniff'}});}
 if(id){const enquiry=await env.DB.prepare('SELECT * FROM enquiries WHERE id=?').bind(id).first();if(!enquiry)return err('Not found',404);const quotes=await env.DB.prepare('SELECT * FROM quotes WHERE enquiry_id=? ORDER BY created_at DESC').bind(id).all();return Response.json({enquiry,quotes:quotes.results});}
 const rows=await env.DB.prepare('SELECT id,name,email,service,status,created_at FROM enquiries ORDER BY created_at DESC LIMIT 500').all();return Response.json({enquiries:rows.results});
}
export async function POST(request:Request){
 if(!await allowed())return err('Not authorized',403);if(!env.DB)return err('Storage unavailable',503);
 try{const d=await request.json() as {action:string,id:string,status?:string,notes?:string,items?:{description:string,quantity:number,price:number}[],terms?:string};
 const exists=await env.DB.prepare('SELECT id FROM enquiries WHERE id=?').bind(d.id).first();if(!exists)return err('Enquiry not found',404);
 if(d.action==='update'){if(!['new','reviewing','quoted','accepted','declined'].includes(d.status||''))return err('Invalid status');await env.DB.prepare('UPDATE enquiries SET status=?,notes=? WHERE id=?').bind(d.status,String(d.notes||'').slice(0,5000),d.id).run();return Response.json({ok:true});}
 if(d.action==='quote'){if(!Array.isArray(d.items)||!d.items.length||d.items.length>50)return err('Add at least one quote item');const items=d.items.map(x=>({description:String(x.description||'').trim().slice(0,300),quantity:Number(x.quantity),price:Number(x.price)}));if(items.some(x=>!x.description||!Number.isFinite(x.quantity)||x.quantity<=0||x.quantity>100000||!Number.isFinite(x.price)||x.price<0||x.price>10000000))return err('Invalid quote item');const id=crypto.randomUUID();await env.DB.prepare('INSERT INTO quotes (id,enquiry_id,currency,items,terms,status,created_at) VALUES (?,?,?,?,?,?,?)').bind(id,d.id,'QAR',JSON.stringify(items),String(d.terms||'').slice(0,5000),'draft',Date.now()).run();return Response.json({id},{status:201});}
 return err('Invalid action');}catch{return err('Unable to save',500)}
}
