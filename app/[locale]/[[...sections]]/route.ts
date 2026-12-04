import {env} from 'cloudflare:workers';
import {shopIndex} from '../../../lib/shop-index';
export async function GET(request:Request,{params}:{params:Promise<{locale:string;sections?:string[]}>}){
  const {locale,sections}=await params;
  return shopIndex(request,env.DB,locale,sections||[]);
}
