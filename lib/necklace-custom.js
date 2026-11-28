import {chainStyles,necklaceDefaults} from './necklace-options.js';
import {normalizeChainCombinations,selectedChainCombination} from './necklace-combinations.js';

const groups=['latinFont','arabicFont','chainStyle'];
const patterns=['cable','curb','figaro','ball','paperclip'];
const isRecord=v=>v!==null && typeof v==='object' && !Array.isArray(v);
const inRange=(v,min,max)=>Number.isInteger(v) && v>=min && v<=max;
const assetKey=v=>typeof v==='string' && /^[0-9a-f]{64}$/.test(v);
export const necklaceOptionLimit=24;
/** @typedef {{pattern:string,width:number,length:number,thickness:number}} ChainProfile */
/** @typedef {{x:number,y:number,width:number}} ChainPhotoFit */
/** @typedef {{label:string[],fontKey?:string,profile?:ChainProfile,photoKey?:string,photoFit?:ChainPhotoFit,modelKey?:string,modelMode?:string,modelTurn?:number,combinations?:import('./necklace-combinations.js').ChainCombination[]}} CustomOption */
/** @typedef {Record<string,Record<string,CustomOption>>} NecklaceOptions */

function chainOption(v,label) {
  const p=v.profile;
  if(!isRecord(p) || !patterns.includes(p.pattern) || !inRange(p.width,65,160) || !inRange(p.length,70,180) || !inRange(p.thickness,70,145))return null;
  /** @type {CustomOption} */
  const option={label,profile:{pattern:p.pattern,width:p.width,length:p.length,thickness:p.thickness}};
  if(v.combinations!==undefined){
    const combinations=normalizeChainCombinations(v.combinations);
    if(combinations===null)return null;
    option.combinations=combinations;
  }
  if(v.photoKey!==undefined || v.photoFit!==undefined) {
    const fit=v.photoFit===undefined?{x:50,y:65,width:28}:v.photoFit;
    if(!assetKey(v.photoKey) || !isRecord(fit) || !inRange(fit.x,0,100) || !inRange(fit.y,0,100) || !inRange(fit.width,5,75))return null;
    option.photoKey=v.photoKey;
    option.photoFit={x:fit.x,y:fit.y,width:fit.width};
  }
  if(v.modelKey!==undefined || v.modelMode!==undefined || v.modelTurn!==undefined) {
    const mode=v.modelMode===undefined?'whole':v.modelMode,turn=v.modelTurn===undefined?0:v.modelTurn;
    if(!assetKey(v.modelKey) || !['whole','repeat'].includes(mode) || ![0,90,180,270].includes(turn))return null;
    Object.assign(option,{modelKey:v.modelKey,modelMode:mode,modelTurn:turn});
  }
  return option;
}

/** @returns {NecklaceOptions|null} */
export function normalizeNecklaceOptions(raw) {
  if(!isRecord(raw) || Object.keys(raw).some(group=>!groups.includes(group)))return null;
  /** @type {NecklaceOptions} */
  const out={};
  for(const group of groups) {
    if(!Object.hasOwn(raw,group))continue;
    const entries=raw[group];
    if(!isRecord(entries) || Object.keys(entries).filter(k=>group!=='chainStyle'||!Object.hasOwn(chainStyles,k)).length>necklaceOptionLimit)return null;
    for(const code of Object.keys(entries).sort()) {
      const v=entries[code];
      const builtin=group==='chainStyle' && Object.hasOwn(chainStyles,code);
      if((!builtin && !/^custom-[0-9a-f]{32}$/.test(code)) || !isRecord(v) || !Array.isArray(v.label) || v.label.length!==2 ||
        !v.label.every(s=>typeof s==='string' && s.trim().length>0 && s.trim().length<=64 && !/[\u0000-\u001f\u007f]/.test(s)))return null;
      const label=v.label.map(s=>s.trim());
      let option;
      if(group==='chainStyle') {
        option=chainOption(v,label);
        if(!option)return null;
      } else {
        if(typeof v.fontKey!=='string' || !/^[0-9a-f]{64}$/.test(v.fontKey))return null;
        option={label,fontKey:v.fontKey};
      }
      (out[group]??={})[code]=option;
    }
  }
  return out;
}

// Existing object keys refer to immutable, already validated uploads.
export function changedNecklaceAssets(options,previous) {
  const references={};
  for(const [group,entries] of Object.entries(options??{}))for(const [code,option] of Object.entries(entries)){
    const before=previous?.[group]?.[code];
    for(const key of group==='chainStyle'?['photoKey','modelKey']:['fontKey']){
      if(option[key] && option[key]!==before?.[key]){
        const choices=(references[group]??={});
        (choices[code]??={})[key]=option[key];
      }
    }
  }
  return references;
}

// Keep only custom assets used by this design in a bag or an issued quote.
// Built-in pricing is kept as saved by previous versions for matching receipt retries.
export function selectedNecklaceProduct(product,spec) {
  if(!product?.necklaceOptions)return product;
  const {necklaceOptions,necklaceRatesMinor,...result}=product,options={},rates={};
  for(const group of groups) {
    const code=spec?.[group]??(group==='chainStyle' && necklaceOptions.chainStyle?.[necklaceDefaults.chainStyle]?.combinations?necklaceDefaults.chainStyle:undefined);
    const entry=necklaceOptions[group]?.[code];
    if(entry){
      if(group==='chainStyle' && entry.combinations){
        const row=selectedChainCombination(spec,necklaceOptions);
        // Availability changes independently of the quoted design and its receipt fingerprint.
        const selected=row?{length:row.length,metal:row.metal,finish:row.finish,priceMinor:row.priceMinor,available:row.available}:null;
        options[group]={[code]:{...entry,combinations:selected?[selected]:[]}};
      }else options[group]={[code]:entry};
    }
    const amounts=Object.entries(necklaceRatesMinor?.[group]||{}).filter(([k])=>!k.startsWith('custom-')||k===code);
    if(amounts.length)rates[group]=Object.fromEntries(amounts);
  }
  if(Object.keys(options).length)result.necklaceOptions=options;
  if(Object.keys(rates).length)result.necklaceRatesMinor=rates;
  return result;
}
