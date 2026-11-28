import {necklaceDefaults,chainStyles} from './necklace-options.js';

export const chainCombinationLimit=120;
export const chainStockLimit=1000000;
export const validChainStock=value=>Number.isSafeInteger(value) && value>=0 && value<=chainStockLimit;
export const chainMetals={gold:['Yellow gold','ذهبي أصفر'],silver:['Silver','فضي'],rose:['Rose gold','ذهبي وردي']};
export const chainMovementNames={
  opening:['Opening balance','الرصيد الافتتاحي'],
  quote_approved:['Quote approved','تمت الموافقة على عرض السعر'],
  restock:['Stock received','توريد مخزون'],
  correction:['Stock correction','تصحيح المخزون'],
  tracking_ended:['Tracking ended','انتهت متابعة المخزون']
};
export const chainSurfaces={polished:['Polished','لامع مصقول'],satin:['Satin','ساتان مطفأ']};
export const standardChainLengths=['40','45','50'];
/** @typedef {{length:string,metal:string,finish:string,priceMinor:number,available:boolean,stock?:number}} ChainCombination */

export function chainCombinationLength(value) {
  if(typeof value!=='string' && typeof value!=='number')return null;
  const raw=String(value).trim().replace(/[٠-٩]/g,c=>String(c.charCodeAt(0)-1632))
    .replace(/[۰-۹]/g,c=>String(c.charCodeAt(0)-1776)).replace(/[٫،,]/g,'.');
  if(raw.length>12 || !/^\d{1,3}(?:\.\d0*)?$/.test(raw))return null;
  const n=Number(raw);
  return n>=20 && n<=120?String(n):null;
}

/** @returns {ChainCombination[]|null} */
export function normalizeChainCombinations(input) {
  if(!Array.isArray(input) || input.length>chainCombinationLimit)return null;
  const rows=[],seen=new Set();
  for(const source of input){
    if(!source || typeof source!=='object' || Array.isArray(source))return null;
    const {metal,finish,priceMinor,available=true}=source,length=chainCombinationLength(source.length);
    if(!length || typeof metal!=='string' || !Object.hasOwn(chainMetals,metal) || typeof finish!=='string' || !Object.hasOwn(chainSurfaces,finish) ||
        typeof available!=='boolean' || !Number.isSafeInteger(priceMinor) || priceMinor<0 || priceMinor>100000000)return null;
    if(source.stock!==undefined && !validChainStock(source.stock))return null;
    const key=length+'|'+metal+'|'+finish;
    if(seen.has(key))return null;
    seen.add(key);rows.push({length,metal,finish,priceMinor,available,...(source.stock!==undefined?{stock:source.stock}:{})});
  }
  return rows.sort((a,b)=>Number(a.length)-Number(b.length) || a.metal.localeCompare(b.metal,'en') || a.finish.localeCompare(b.finish,'en'));
}

export function usesChainCombinations(options) {
  return Object.values(options?.chainStyle??{}).some(style=>Array.isArray(style.combinations));
}

// null keeps the standard chain pricing. An empty list means the style is sold out.
export function availableChainCombinations(options,style=necklaceDefaults.chainStyle) {
  return options?.chainStyle?.[style||necklaceDefaults.chainStyle]?.combinations?.filter(row=>row.available)??null;
}

export function selectedChainCombination(spec,options) {
  const rows=availableChainCombinations(options,spec?.chainStyle);
  return rows?.find(row=>row.length===String(spec?.chainLength) && row.metal===(spec?.metalColour??spec?.metal) && row.finish===spec?.finish)??null;
}

export function chainStockKey(spec) {
  if(!spec)return null;
  const style=spec.chainStyle??necklaceDefaults.chainStyle,length=chainCombinationLength(spec.chainLength);
  const metal=spec.metalColour??spec.metal,finish=spec.finish;
  if(typeof style!=='string' || (!Object.hasOwn(chainStyles,style)&&!/^custom-[0-9a-f]{32}$/.test(style)) ||
      !length || !Object.hasOwn(chainMetals,metal) || !Object.hasOwn(chainSurfaces,finish))return null;
  return [style,length,metal,finish].join('|');
}

export function chainStockFor(spec,options) {
  return selectedChainCombination(spec,options)?.stock??null;
}

export function chainLengthLabels(value) {
  const n=Number(value);
  return [n+' cm',n.toLocaleString('ar-QA-u-nu-arab')+' سم'];
}
