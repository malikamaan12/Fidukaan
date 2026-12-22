// Keep SKU keys stable in bags, quotes and media while public names change.
const lampKey='falcon-wall-projection-lamp',lampSlug='luma-wall-projection-lamp';
export function productSlug(sku){
  const key=sku.toLowerCase();
  return key===lampKey?lampSlug:key;
}
export function productPath(locale,sku){
  return '/'+locale+'/products/'+encodeURIComponent(productSlug(sku));
}
export function productSku(slug){
  return slug.toLowerCase()===lampSlug?lampKey:slug.toLowerCase();
}
export function publicPath(locale,route){
  if(!['en','ar'].includes(locale))return null;
  if(route==='#/'||route==='#')return '/'+locale;
  if(route==='#/help')return '/'+locale+'/contact';
  if(/^#\/shop(?:\/collection\/[a-z-]+)?$/.test(route))return '/'+locale+route.slice(1);
  const match=route.match(/^#\/shop\/([a-z0-9_-]+)$/i);
  if(match&&!['bag','build-a-box','collection'].includes(match[1]))return productPath(locale,match[1]);
  return null;
}
