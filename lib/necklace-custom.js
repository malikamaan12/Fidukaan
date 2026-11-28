const groups=['latinFont','arabicFont','chainStyle'];
const patterns=['cable','curb','figaro','ball','paperclip'];
const isRecord=v=>v!==null && typeof v==='object' && !Array.isArray(v);
const inRange=(v,min,max)=>Number.isInteger(v) && v>=min && v<=max;
export const necklaceOptionLimit=24;
/** @typedef {{pattern:string,width:number,length:number,thickness:number}} ChainProfile */
/** @typedef {{label:string[],fontKey?:string,profile?:ChainProfile}} CustomOption */
/** @typedef {Record<string,Record<string,CustomOption>>} NecklaceOptions */

/** @returns {NecklaceOptions|null} */
export function normalizeNecklaceOptions(raw) {
  if(!isRecord(raw) || Object.keys(raw).some(group=>!groups.includes(group)))return null;
  /** @type {NecklaceOptions} */
  const out={};
  for(const group of groups) {
    if(!Object.hasOwn(raw,group))continue;
    const entries=raw[group];
    if(!isRecord(entries) || Object.keys(entries).length>necklaceOptionLimit)return null;
    for(const code of Object.keys(entries).sort()) {
      const v=entries[code];
      if(!/^custom-[0-9a-f]{32}$/.test(code) || !isRecord(v) || !Array.isArray(v.label) || v.label.length!==2 ||
        !v.label.every(s=>typeof s==='string' && s.trim().length>0 && s.trim().length<=64 && !/[\u0000-\u001f\u007f]/.test(s)))return null;
      const label=v.label.map(s=>s.trim());
      let option;
      if(group==='chainStyle') {
        const p=v.profile;
        if(!isRecord(p) || !patterns.includes(p.pattern) || !inRange(p.width,65,160) || !inRange(p.length,70,180) || !inRange(p.thickness,70,145))return null;
        option={label,profile:{pattern:p.pattern,width:p.width,length:p.length,thickness:p.thickness}};
      } else {
        if(typeof v.fontKey!=='string' || !/^[0-9a-f]{64}$/.test(v.fontKey))return null;
        option={label,fontKey:v.fontKey};
      }
      (out[group]??={})[code]=option;
    }
  }
  return out;
}

// Keep only custom assets used by this design in a bag or an issued quote.
// Built-in pricing is kept as saved by previous versions for matching receipt retries.
export function selectedNecklaceProduct(product,spec) {
  if(!product?.necklaceOptions)return product;
  const {necklaceOptions,necklaceRatesMinor,...result}=product,options={},rates={};
  for(const group of groups) {
    const code=spec?.[group],entry=necklaceOptions[group]?.[code];
    if(entry)options[group]={[code]:entry};
    const amounts=Object.entries(necklaceRatesMinor?.[group]||{}).filter(([k])=>!k.startsWith('custom-')||k===code);
    if(amounts.length)rates[group]=Object.fromEntries(amounts);
  }
  if(Object.keys(options).length)result.necklaceOptions=options;
  if(Object.keys(rates).length)result.necklaceRatesMinor=rates;
  return result;
}
