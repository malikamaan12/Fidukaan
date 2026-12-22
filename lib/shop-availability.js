import {catalogueCollections} from './catalogue-print.js';

// A template describes how to customise a piece. Only collections describe what is on sale.
export function shopProductOpen(product, policy) {
  return product.active !== false && !policy.paused.includes(product.sku.toLowerCase()) &&
    catalogueCollections(product).some(group => policy.enabled.includes(group));
}

export function shopServiceOpen(service, policy, item = '') {
  const key = service === 'gifts' && item === 'name-necklace' ? 'jewellery' :
    ({'3d-printing':'print', 'uv-printing':'uv', decor:'decor', gifts:'gifts'})[service];
  return !!key && policy.enabled.includes(key) &&
    (key !== 'jewellery' || !policy.paused?.includes('name-necklace'));
}
