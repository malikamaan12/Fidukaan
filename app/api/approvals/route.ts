import {env} from 'cloudflare:workers';
import {canManageApprovals} from '../../../lib/admin-access';
import {approvalRequest} from '../../../lib/order-approvals';
export const POST=(request:Request)=>{
 const {DB,BUCKET}=env;
 if(!DB||!BUCKET)return Response.json({error:'unavailable'},{status:503});
 return approvalRequest(request,{DB,BUCKET},canManageApprovals);
};
