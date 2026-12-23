// Keep the original Workers hostname usable for authenticated tools and
// links in previously sent quotes. Only public storefront pages move.
const publicRoute=/^\/(?:(?:en|ar|p|products|shop|contact|guides)(?:\/|$)|(?:sitemap\.xml|llms\.txt)$|$)/;
export function storeRedirect(request){
  if(request.method!=='GET'&&request.method!=='HEAD')return null;
  const url=new URL(request.url);
  const oldStore=url.hostname==='fidukaan.fidukaan.workers.dev'&&publicRoute.test(url.pathname);
  if(!oldStore&&url.hostname!=='www.fidukaan.com'&&!(url.hostname==='fidukaan.com'&&url.protocol==='http:'))return null;
  url.protocol='https:';
  url.hostname='fidukaan.com';
  url.port='';
  return Response.redirect(url.href,301);
}
