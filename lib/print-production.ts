import { printStages, trackedServices } from './print-jobs.js';
import { tokenHash } from './quote-mail';

type JobRow = {
  print_stage:string; print_ready_date:string; print_updated_at:number; print_revision:number;
  responded_at:number|null;service?:string
};
const tracked=trackedServices.map(service=>"'"+service+"'").join(',');
const approved = "q.status='accepted' AND d.status='accepted' AND e.service IN ("+tracked+")";
const fromApproved = ' FROM quotes q JOIN quote_deliveries d ON d.quote_id=q.id JOIN enquiries e ON e.id=q.enquiry_id WHERE '+approved;
const jobFields='q.print_stage,q.print_ready_date,q.print_updated_at,q.print_revision,d.responded_at,e.service';
export function publicJob(row:JobRow) {
  return {...(row.service==='storefront'?{order:true}:{}),stage:row.print_stage,readyDate:row.print_ready_date,updatedAt:row.print_updated_at || row.responded_at};
}
export const trackingKey=(id:string,deliveryHash:string)=>tokenHash('dukaan/print-tracking/v1/'+id+'/'+deliveryHash);

export async function trackedPrint(db:D1Database,id:string,key:string) {
  const row=await db.prepare('SELECT '+jobFields+',q.language,d.token_hash'+fromApproved+' AND q.id=?')
    .bind(id).first<JobRow & {language:string;token_hash:string}>();
  if(!row || await trackingKey(id,row.token_hash)!==key)return null;
  return {reference:id,language:row.language,job:publicJob(row)};
}
export async function productionQueue(db:D1Database,stage:string,page:number) {
  const size=20;
  const records=await db.prepare('SELECT q.id,q.enquiry_id,e.name,'+jobFields+fromApproved+
    (stage?' AND q.print_stage=?':'')+
    " ORDER BY (q.print_stage='complete'), (q.print_ready_date=''), q.print_ready_date, d.responded_at, q.id LIMIT ? OFFSET ?")
    .bind(...(stage?[stage]:[]),size+1,page*size).all<JobRow & {id:string;enquiry_id:string;name:string}>();
  return {jobs:records.results.slice(0,size).map(row=>({reference:row.id,enquiry:row.enquiry_id,name:row.name,service:row.service,...publicJob(row)})),
    more:records.results.length>size};
}
export async function updatePrintJob(db:D1Database,enquiry:string,id:string,stage:string,readyDate:string,revision:number) {
  const keys=Object.keys(printStages), index=keys.indexOf(stage);
  const read=()=>db.prepare('SELECT '+jobFields+fromApproved+' AND q.id=? AND e.id=?').bind(id,enquiry).first<JobRow>();
  const current=await read();
  if(!current)return {status:404};
  const matches=(row:JobRow)=>row.print_stage===stage && row.print_ready_date===readyDate;
  if(matches(current))return {status:200,job:{...publicJob(current),revision:current.print_revision}};
  if(index<0 || current.print_revision!==revision || ![stage,keys[index-1]].includes(current.print_stage))return {status:409};
  const result=await db.prepare(`UPDATE quotes SET print_stage=?,print_ready_date=?,print_updated_at=?,print_revision=print_revision+1
    WHERE id=? AND enquiry_id=? AND print_revision=? AND print_stage=? AND id IN (SELECT q.id`+fromApproved+' AND q.id=?)')
    .bind(stage,readyDate,Date.now(),id,enquiry,revision,current.print_stage,id).run();
  const latest=await read();
  if(!latest || (!result.meta.changes && !matches(latest)))return {status:409};
  return {status:200,job:{...publicJob(latest),revision:latest.print_revision}};
}
