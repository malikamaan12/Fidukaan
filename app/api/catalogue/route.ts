import { env } from 'cloudflare:workers';
import { publicTaxonomy } from '../../../lib/catalogue-categories';
import { catalogueWithTaxonomy, customerProduct } from '../../../lib/catalogue-store';

export async function GET() {
  const headers={'Cache-Control':'no-store'};
  if(!env.DB)return Response.json({error:'storage_unavailable'},{status:503,headers});
  try {
    const catalogue=await catalogueWithTaxonomy(env.DB);
    const products=Array.from(catalogue.products.values()).filter(product=>product.active).map(customerProduct);
    return Response.json({products,taxonomy:publicTaxonomy(catalogue.taxonomy,products)},{headers});
  } catch {
    return Response.json({error:'storage_unavailable'},{status:503,headers});
  }
}
