import {latinFonts,arabicFonts,chainStyles,necklaceDefaults} from './necklace-options.js';

export const necklaceChoices={latinFont:latinFonts,arabicFont:arabicFonts,chainStyle:chainStyles};
export const necklaceChoiceLabels={
  latinFont:['English lettering','الخط الإنجليزي'],
  arabicFont:['Arabic lettering','الخط العربي'],
  chainStyle:['Chain style','نوع السلسلة']
};

// A sparse, canonical map of option prices in dirhams. Missing entries are included in the base price.
/** @returns {Record<string,Record<string,number>> | null} */
export function normalizeNecklaceRates(value) {
  const record=v=>v!==null && typeof v==='object' && !Array.isArray(v);
  if (!record(value) || Object.keys(value).some(k=>!Object.hasOwn(necklaceChoices,k))) return null;
  const rates={};
  for (const [group,choices] of Object.entries(necklaceChoices)) {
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
export function necklaceFees(spec,rates={}) {
  const name=spec.inscription||'',fees=[];
  for (const [group,choices] of Object.entries(necklaceChoices)) {
    if (group==='latinFont' && !latinLetter.test(name) || group==='arabicFont' && !arabicLetter.test(name)) continue;
    const code=spec[group]??necklaceDefaults[group], minor=rates?.[group]?.[code]??0;
    if (!minor || !Object.hasOwn(choices,code)) continue;
    const label=necklaceChoiceLabels[group],choice=choices[code];
    fees.push({group,code,minor,labels:{en:label[0]+' · '+choice[0],ar:label[1]+' · '+choice[1]}});
  }
  return fees;
}
