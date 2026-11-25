import {readGiftSplit,boxSizeCounts,splitBoxCount} from './gift-box-split.js';
import {giftPackingPlan,readGiftPacking} from './gift-packing.js';
import {giftBoxSizes,giftBoxDimensionsLabel} from './gift-box-fit.js';

import {giftBoxPackaging,readGiftDetails} from './gift-box-options.js';
export {giftBoxPackaging,giftBoxMessageLimit,giftRecipientLimit,giftBoxPrice,packagingBreakdown} from './gift-box-options.js';

export function readGiftBox(value,lines){
  const details=readGiftDetails(value);
  if(!details)return null;
  const {packaging,message,recipient}=details;
  const box={packaging,message,...(recipient?{recipient}:{})};
  if(Object.hasOwn(value,'size')){
    if(typeof value.size!=='string'||!Object.hasOwn(giftBoxSizes,value.size))return null;
    box.size=value.size;
  }
  if(Object.hasOwn(value,'layout')){
    const layout=readGiftPacking(value.layout,lines,box.message);
    if(!layout)return null;
    box.layout=layout;
  }
  if(Object.hasOwn(value,'split')){
    if(!box.size||value.split?.version===2&&(box.message||box.recipient))return null;
    const plan=giftPackingPlan(lines,box.message,box.layout);
    const split=readGiftSplit(value.split,plan);
    if(!split)return null;
    box.split=split;
  }
  return box;
}

export function giftBoxRows(box,locale){
  const ar=locale==='ar',pack=giftBoxPackaging[box.packaging];
  const number=n=>n.toLocaleString(ar?'ar-QA-u-nu-arab':'en-GB');
  if(box.split?.version===2){
    const rows=[[ar?'عدد صناديق الهدايا':'Gift boxes in this quote',number(splitBoxCount(box.split))]];
    let first=1;
    for(const group of box.split.groups){
      const last=first+group.repeat-1;
      const label=(ar?(first===last?'الصندوق ':'الصناديق '):(first===last?'Box ':'Boxes '))+number(first)+(last===first?'':'–'+number(last));
      rows.push([label,giftBoxPackaging[group.packaging].name[ar?1:0]+' · '+giftBoxSizes[group.size].name[ar?1:0]+' · '+giftBoxDimensionsLabel(group.size,locale)]);
      if(group.recipient)rows.push([label+(ar?' · اسم المستلم':' · Recipient'),group.recipient]);
      if(group.message)rows.push([label+(ar?' · رسالة بطاقة الهدية':' · Gift card message'),group.message]);
      first=last+1;
    }
    return rows;
  }
  const splitRows=box.split?[[ar?'عدد صناديق الهدايا':'Gift boxes in this quote',number(splitBoxCount(box.split))],
    ...Object.entries(boxSizeCounts(box.split)).map(([size,qty])=>[giftBoxSizes[size].name[ar?1:0]+' · '+giftBoxDimensionsLabel(size,locale),number(qty)+(ar?' × صندوق':' × box')])]:[];
  return [
    [ar?'تغليف صندوق الهدايا':'Gift box packaging',pack.name[ar?1:0]],
    ...splitRows,
    ...(box.size&&!box.split?[[ar?'مقاس الصندوق من الداخل':'Box size and inside dimensions',giftBoxSizes[box.size].name[ar?1:0]+' · '+giftBoxDimensionsLabel(box.size,locale)]]:[]),
    ...(box.recipient?[[ar?'اسم المستلم':'Recipient',box.recipient]]:[]),
    ...(box.message?[[ar?'رسالة بطاقة الهدية':'Gift card message',box.message]]:[])
  ];
}
