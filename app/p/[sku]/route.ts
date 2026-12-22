import {validSku} from '../../../lib/shop-product';
import {productPath,productSku} from '../../../lib/shop-urls';

// Printed QR codes and existing social posts use the original share URL.
export async function GET(request:Request,{params}:{params:Promise<{sku:string}>}) {
  const {sku}=await params,url=new URL(request.url);
  if(!validSku(sku))return new Response(null,{status:404});
  url.pathname=productPath(url.searchParams.get('lang')==='ar'?'ar':'en',productSku(sku));
  url.searchParams.delete('lang');
  return Response.redirect(url.href,301);
}
