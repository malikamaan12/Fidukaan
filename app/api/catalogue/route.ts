import { env } from 'cloudflare:workers';
import { currentCatalogue, customerProduct } from '../../../lib/catalogue-store';

export async function GET() {
  const headers={'Cache-Control':'no-store'};
  if(!env.DB)return Response.json({error:'storage_unavailable'},{status:503,headers});
  try {
    const products=Array.from((await currentCatalogue(env.DB)).values()).filter(product=>product.active).map(customerProduct);
    return Response.json({products},{headers});
  } catch {
    return Response.json({error:'storage_unavailable'},{status:503,headers});
  }
}
