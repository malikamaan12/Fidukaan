import {readAvailability} from '../../../lib/shop-availability-store';
import {shopProductOpen} from '../../../lib/shop-availability';
import { env } from 'cloudflare:workers';
import { publicTaxonomy } from '../../../lib/catalogue-categories';
import { catalogueWithTaxonomy, customerProduct } from '../../../lib/catalogue-store';

export async function GET() {
  const headers={'Cache-Control':'no-store'};
  if(!env.DB)return Response.json({error:'storage_unavailable'},{status:503,headers});
  try {
    const [catalogue,policy]=await Promise.all([catalogueWithTaxonomy(env.DB),readAvailability(env.DB)]);
    const products=Array.from(catalogue.products.values()).filter(product=>product.active).map(product=>({
      ...customerProduct(product),comingSoon:!shopProductOpen(product,policy)
    }));
    return Response.json({products,availability:{enabled:policy.enabled,revision:policy.revision},taxonomy:publicTaxonomy(catalogue.taxonomy,products)},{headers});
  } catch {
    return Response.json({error:'storage_unavailable'},{status:503,headers});
  }
}
