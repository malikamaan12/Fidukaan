import {isShopItem,shopImage,shopItems} from './shop-catalogue.js';

import {normalizeNecklaceOptions} from './necklace-custom.js';
import {normalizeNecklaceRates} from './necklace-pricing.js';
import {bundledCatalogueImage,normalizePrintDetails} from './catalogue-print.js';

export const validSku = value => typeof value === 'string' && /^[A-Za-z0-9](?:[A-Za-z0-9_-]{0,62}[A-Za-z0-9])?$/.test(value);
export const validRate = value => typeof value === 'number' && Number.isFinite(value) && value >= 0 && value <= 1000000 && Math.abs(value * 100 - Math.round(value * 100)) < 0.000001;
export const validPair = (value,max) => Array.isArray(value) && value.length === 2 && value.every(text => typeof text === 'string' && text.trim().length > 0 && text.trim().length <= max);
export const cataloguePhotoPrefix = '/api/catalogue/photo?id=';
export const photoKey = image => typeof image === 'string' && image.startsWith(cataloguePhotoPrefix) && /^[a-f0-9]{64}$/.test(image.slice(cataloguePhotoPrefix.length)) ? image.slice(cataloguePhotoPrefix.length) : null;

export function baseProduct(template) {
  if (!isShopItem(template)) return null;
  const item = shopItems[template];
  return {sku:template,template,group:item.group,name:item.name,description:item.description,unit:item.unit,salePrice:null,clearance:false,setup:item.setup,active:item.listing!==false,image:shopImage(template),gallery:[shopImage(template)],featured:false,revision:0,quoteRevision:0};
}

// A basket carries the version that the shopper saw. The enquiry API rebuilds it from storage.
export function catalogueSnapshot(product,template) {
  if (!product || !isShopItem(template) || product.template !== template || !validSku(product.sku) ||
      !Number.isSafeInteger(product.revision) || product.revision < 1 || !validPair(product.name,120) ||
      !validPair(product.description,1000) || !validRate(product.unit) || !validRate(product.setup) ||
      (product.image !== shopImage(template) && !photoKey(product.image) && !bundledCatalogueImage(product.image))) return null;
  const printDetails=product.printDetails===undefined?undefined:normalizePrintDetails(product.printDetails);
  if(printDetails===null || template==='catalogue-print'&&!printDetails || printDetails&&template!=='catalogue-print')return null;
  if (product.regularUnit!=null && (!validRate(product.regularUnit) || product.regularUnit<product.unit)) return null;
  const options=product.necklaceOptions===undefined?{}:normalizeNecklaceOptions(product.necklaceOptions);
  if(!options || (product.necklaceOptions!==undefined && template!=='name-necklace'))return null;
  const rates=product.necklaceRatesMinor===undefined?{}:normalizeNecklaceRates(product.necklaceRatesMinor,options);
  if (!rates || (product.necklaceRatesMinor!==undefined && template!=='name-necklace')) return null;
  return {sku:product.sku,template,name:[...product.name],description:[...product.description],unit:product.unit,setup:product.setup,image:product.image,revision:product.revision,
    ...(printDetails?{printDetails}:{}),
    ...(Object.keys(options).length?{necklaceOptions:options}:{}),
    ...(Object.keys(rates).length?{necklaceRatesMinor:rates}:{}),
    ...(product.regularUnit>product.unit ? {regularUnit:product.regularUnit} : {})};
}
