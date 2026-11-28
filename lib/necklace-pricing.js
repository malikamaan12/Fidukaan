import {latinFonts,arabicFonts,chainStyles,necklaceDefaults} from './necklace-options.js';

import {availableChainCombinations,selectedChainCombination,chainMetals,chainSurfaces,chainLengthLabels} from './necklace-combinations.js';

export const necklaceChoices={latinFont:latinFonts,arabicFont:arabicFonts,chainStyle:chainStyles};
export const necklaceChoiceLabels={
  latinFont:['English lettering','الخط الإنجليزي'],
  arabicFont:['Arabic lettering','الخط العربي'],
  chainStyle:['Chain style','نوع السلسلة']
};

export function necklaceChoicesFor(customOptions) {
  if(!customOptions || !Object.keys(customOptions).length)return necklaceChoices;
  const choices={...necklaceChoices};
  for(const [group,options] of Object.entries(customOptions)) {
    if(Object.hasOwn(choices,group))choices[group]={...necklaceChoices[group],
      ...Object.fromEntries(Object.entries(options).map(([key,value])=>[key,value.label]))};
  }
  return choices;
}

// A sparse, canonical map of option prices in dirhams. Missing entries are included in the base price.
/** @param {unknown} value
 * @param {import('./necklace-custom.js').NecklaceOptions} [customOptions]
 * @returns {Record<string,Record<string,number>> | null} */
export function normalizeNecklaceRates(value,customOptions=undefined) {
  const record=v=>v!==null && typeof v==='object' && !Array.isArray(v);
  if (!record(value) || Object.keys(value).some(k=>!Object.hasOwn(necklaceChoices,k))) return null;
  const rates={};
  for (const [group,choices] of Object.entries(necklaceChoicesFor(customOptions))) {
    if (!Object.hasOwn(value,group)) continue;
    const entries=value[group];
    if (!record(entries) || Object.keys(entries).some(k=>!Object.hasOwn(choices,k))) return null;
    for (const code of Object.keys(choices)) {
      if (!Object.hasOwn(entries,code)) continue;
      const amount=entries[code];
      if (!Number.isSafeInteger(amount) || amount<0 || amount>100000000) return null;
      if (amount) (rates[group]??={})[code]=amount;
    }
  }
  return rates;
}

// Script membership alone also includes digits and marks. Only letters on the pendant incur a lettering fee.
const latinLetter=/(?=\p{L})\p{Script=Latin}/u, arabicLetter=/(?=\p{L})\p{Script=Arabic}/u;
export function necklaceFees(spec,rates={},customOptions=undefined) {
  const name=spec.inscription||'',fees=[];
  for (const [group,choices] of Object.entries(necklaceChoicesFor(customOptions))) {
    if (group==='latinFont' && !latinLetter.test(name) || group==='arabicFont' && !arabicLetter.test(name)) continue;
    const code=spec[group]??necklaceDefaults[group], minor=rates?.[group]?.[code]??0;
    if(group==='chainStyle' && availableChainCombinations(customOptions,code)!==null){
      const row=selectedChainCombination(spec,customOptions);
      if(row && choices[code]){
        const parts=[choices[code],chainLengthLabels(row.length),chainMetals[row.metal],chainSurfaces[row.finish]];
        fees.push({group,code,minor:row.priceMinor,labels:{en:['Chain',...parts.map(p=>p[0])].join(' · '),ar:['السلسلة',...parts.map(p=>p[1])].join(' · ')}});
      }
      continue;
    }
    if (!minor || !Object.hasOwn(choices,code)) continue;
    const label=necklaceChoiceLabels[group],choice=choices[code];
    fees.push({group,code,minor,labels:{en:label[0]+' · '+choice[0],ar:label[1]+' · '+choice[1]}});
  }
  return fees;
}
