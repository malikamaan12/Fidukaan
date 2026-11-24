import {readGiftPacking} from './gift-packing.js';
import {giftBoxSizes,giftBoxDimensionsLabel} from './gift-box-fit.js';

export const giftBoxMessageLimit=280;

export const giftBoxPackaging={
  kraft:{
    name:['Kraft wrap','علبة كرافت'],
    description:['Natural kraft board, ivory ribbon and cream tissue.','ورق كرافت طبيعي وشريط عاجي وورق تغليف كريمي.'],
    price:12
  },
  cobalt:{
    name:['Cobalt magnetic box','صندوق أزرق مغناطيسي'],
    description:['A rigid blue box with pink tissue and a lime ribbon.','صندوق أزرق صلب مع ورق وردي وشريط أخضر ليموني.'],
    price:28
  },
  wood:{
    name:['Wooden keepsake box','صندوق تذكاري خشبي'],
    description:['Natural wood with a sliding lid and cream tissue.','خشب طبيعي بغطاء منزلق وورق تغليف كريمي.'],
    price:45
  }
};

export function giftBoxPrice(packaging,size='small'){
  return giftBoxPackaging[packaging].price+giftBoxSizes[size].extra[packaging];
}

export function readGiftBox(value,lines){
  if(!value||typeof value!=='object'||Array.isArray(value)||
    typeof value.packaging!=='string'||!Object.hasOwn(giftBoxPackaging,value.packaging)||
    typeof value.message!=='string'||value.message.length>giftBoxMessageLimit)return null;
  const box={packaging:value.packaging,message:value.message.replace(/\r\n?/g,'\n').trim()};
  if(Object.hasOwn(value,'size')){
    if(typeof value.size!=='string'||!Object.hasOwn(giftBoxSizes,value.size))return null;
    box.size=value.size;
  }
  if(Object.hasOwn(value,'layout')){
    const layout=readGiftPacking(value.layout,lines,box.message);
    if(!layout)return null;
    return {...box,layout};
  }
  return box;
}

export function giftBoxRows(box,locale){
  const ar=locale==='ar',pack=giftBoxPackaging[box.packaging];
  return [
    [ar?'تغليف صندوق الهدايا':'Gift box packaging',pack.name[ar?1:0]],
    ...(box.size?[[ar?'مقاس الصندوق من الداخل':'Box size and inside dimensions',giftBoxSizes[box.size].name[ar?1:0]+' · '+giftBoxDimensionsLabel(box.size,locale)]]:[]),
    ...(box.message?[[ar?'رسالة بطاقة الهدية':'Gift card message',box.message]]:[])
  ];
}
