import {qatarDateBounds} from './qatar-calendar';

export const workflowDefaults={priority:'normal',follow_up_on:'',assigned_to:'',next_action:'',is_test:0,revision:0,updated_at:null};
export async function readEnquiryWorkflow(db:D1Database,id:string){
  return await db.prepare('SELECT * FROM enquiry_workflow WHERE enquiry_id=?').bind(id).first()||{enquiry_id:id,...workflowDefaults};
}
export function workflowInput(value:Record<string,unknown>){
  const {priority,followUpOn,assignedTo,nextAction,isTest,expectedRevision}=value;
  if(typeof priority!=='string'||!['normal','high','urgent'].includes(priority)||typeof followUpOn!=='string'||
    typeof assignedTo!=='string'||assignedTo.length>120||typeof nextAction!=='string'||nextAction.length>500||
    typeof isTest!=='boolean'||!Number.isSafeInteger(expectedRevision)||(expectedRevision as number)<0)return null;
  try{if(followUpOn)qatarDateBounds(followUpOn,followUpOn,()=>new Error('date'));}catch{return null;}
  return {priority,followUpOn,assignedTo:assignedTo.trim(),nextAction:nextAction.trim(),isTest:isTest?1:0,expectedRevision:expectedRevision as number};
}
export async function saveEnquiryWorkflow(db:D1Database,id:string,raw:Record<string,unknown>){
  const data=workflowInput(raw);
  if(!data)return {status:400,error:'Check the priority, date and follow-up details.'};
  if(!await db.prepare('SELECT id FROM enquiries WHERE id=?').bind(id).first())return {status:404,error:'Enquiry not found.'};
  const {priority,followUpOn,assignedTo,nextAction,isTest,expectedRevision}=data,now=Date.now();
  // Compare and swap: another staff tab must not silently overwrite a follow-up.
  const result=expectedRevision===0?
    await db.prepare(`INSERT OR IGNORE INTO enquiry_workflow(enquiry_id,priority,follow_up_on,assigned_to,next_action,is_test,revision,updated_at)
      VALUES(?,?,?,?,?,?,1,?)`).bind(id,priority,followUpOn,assignedTo,nextAction,isTest,now).run():
    await db.prepare(`UPDATE enquiry_workflow SET priority=?,follow_up_on=?,assigned_to=?,next_action=?,is_test=?,revision=revision+1,updated_at=?
      WHERE enquiry_id=? AND revision=?`).bind(priority,followUpOn,assignedTo,nextAction,isTest,now,id,expectedRevision).run();
  if(!result.meta.changes)return {status:409,error:'Follow-up changed in another tab. Reload its saved details before editing.'};
  return {status:200,workflow:await readEnquiryWorkflow(db,id)};
}
