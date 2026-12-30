import { env } from 'cloudflare:workers';
import { getChatGPTUser } from '../../chatgpt-auth';
import { ownerEmail } from '../../../lib/admin-access';
import { teamRequest } from '../../../lib/studio-team';

export async function GET(request:Request) {
  return teamRequest(request, env.DB, ownerEmail(), await getChatGPTUser());
}
export const POST = GET;
