import {env} from 'cloudflare:workers';
import {publicationStatus} from '../../../lib/guide-publisher';

// Read-only counts and fixed status codes. No manuscript, subscriber data,
// credentials or endpoint capable of starting an AI job.
export async function GET(){
  if(!env.DB)return new Response(null,{status:503});
  return Response.json({...await publicationStatus(env.DB),writer:Boolean(env.AI)},{
    headers:{'Cache-Control':'no-store','X-Robots-Tag':'noindex'}
  });
}
