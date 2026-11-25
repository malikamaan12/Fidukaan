import {giftBoxSizes} from './gift-box-fit.js';

export const giftBoxMessageLimit=280;
export const giftRecipientLimit=80;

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

export function readGiftDetails(value){
  if(!value||typeof value!=='object'||Array.isArray(value)||
    typeof value.packaging!=='string'||!Object.hasOwn(giftBoxPackaging,value.packaging)||
    typeof value.message!=='string'||value.message.length>giftBoxMessageLimit)return null;
  const recipient=value.recipient===undefined?'':value.recipient;
  if(typeof recipient!=='string'||recipient.length>giftRecipientLimit||/[\r\n\u0000-\u001f\u007f]/.test(recipient))return null;
  return {packaging:value.packaging,recipient:recipient.trim(),message:value.message.replace(/\r\n?/g,'\n').trim()};
}

// A packaging line represents one material at one physical size across the order.
export function packagingBreakdown(defaultMaterial,size='small',split){
  if(!split)return [{packaging:defaultMaterial,size,quantity:1}];
  const rows=new Map();
  for(const group of split.groups){
    const packaging=split.version===2?group.packaging:defaultMaterial,key=packaging+'-'+group.size;
    const row=rows.get(key)||{packaging,size:group.size,quantity:0};
    row.quantity+=group.repeat;rows.set(key,row);
  }
  return [...rows.values()];
}

export function giftBoxPrice(packaging,size='small'){
  return giftBoxPackaging[packaging].price+giftBoxSizes[size].extra[packaging];
}

