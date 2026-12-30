import { env } from 'cloudflare:workers';
import {getStaffIdentity} from '../../../lib/admin-access';
import { ownerEmail } from '../../../lib/admin-access';
import { teamRequest } from '../../../lib/studio-team';

export async function GET(request:Request) {
  return teamRequest(request, env.DB, ownerEmail(), await getStaffIdentity());
}
export const POST = GET;
