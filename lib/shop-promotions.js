import {shopItems,shopGroups} from './shop-catalogue.js';
import {catalogueCollections} from './catalogue-print.js';
import {validSku,validPair} from './shop-product.js';
import {shopSetupCharges,giftBoxEstimate} from './shop-bag.js';

// This module runs both in the browser and on the Worker. Only the Worker resolves
// catalogue versions, identities, usage limits and the price saved with an enquiry.
const positive=(n,max=100000000)=>Number.isSafeInteger(n)&&n>0&&n<=max;
const optional=(n,max)=>n===0||positive(n,max);
const percent=n=>positive(n,10000);
const minute=60000, day=1440*minute, doha=180*minute;
const methods=['spend','volume','bundle','fixed','percent','delivery'];
const groups=['all','member','first','invited','referrer','affiliate'];
const targets=['all','collection','sku'];
const list=(a,min,max,check)=>Array.isArray(a)&&a.length>=min&&a.length<=max&&new Set(a).size===a.length&&a.every(check);
export function cleanOffer(value) {
  const v=value||{}, {method,audience,placement,target}=v;
  if(!methods.includes(method)||!groups.includes(audience)||!validPair(v.name,80)||
    !['ticker','popup','both','quiet'].includes(placement)||!targets.includes(target))return null;
  const keys=target==='all'?[]:v.keys;
  if(!list(keys,target==='all'?0:1,100,k=>typeof k==='string'&&k===k.toLowerCase()&&
    (target==='sku'?validSku(k):Object.hasOwn(shopGroups,k))))return null;
  const {from,until,days,start,end,limit,cap,minimum,code}=v;
  if(![from,until].every(n=>optional(n,7258118400000)&&n%minute===0)||(until&&from>=until)||
     !list(days,1,7,n=>optional(n,6))||!((start===null&&end===null)||(optional(start,1439)&&optional(end,1439)&&start!==end))||
     !optional(limit,1000000)||!optional(cap)||!optional(minimum)||typeof code!=='string'||(code&&!/^[A-Z0-9_-]{3,24}$/.test(code))||
     typeof v.once!=='boolean'||(v.once&&['all','affiliate'].includes(audience)))return null;
  const maxOrder=v.maxOrder??0,referralGoal=v.referralGoal??1,referralEvent=v.referralEvent??'approved';
  if(!optional(maxOrder)||!positive(referralGoal,100)||!['approved','registered'].includes(referralEvent))return null;
  const base={name:v.name.map(s=>s.trim()),method,audience,placement:code?'quiet':placement,target,keys,
    ...(audience==='referrer'?{referralEvent,referralGoal}:{}),
    from,until,days:[...days].sort((a,b)=>a-b),start,end,limit,cap,minimum,code,once:v.once||audience==='first',
    setup:v.setup===true&&!['bundle','volume'].includes(method)};
  if(method==='delivery'){
    // The selected-product reward covers a single piece. Never fall through
    // to the legacy whole-bag offer when a selection or a rate is invalid.
    if(target==='sku'){
      if(audience!=='first'||cap||minimum||v.delivery!==0||!Array.isArray(v.zones)||v.zones.length!==2)return null;
      const [near,far]=v.zones;
      if(![near,far].every(z=>positive(z?.km,999)&&positive(z?.fee))||near.km>=far.km||near.fee>far.fee)return null;
      return {...base,setup:true,delivery:0,maxOrder,zones:v.zones.map(({km,fee})=>({km,fee}))};
    }
    if(target!=='all'||audience!=='first'||!positive(v.delivery)||cap||minimum)return null;
    return {...base,setup:true,delivery:v.delivery,maxOrder};
  }
  if(method==='percent'||method==='fixed')return (method==='percent'?percent(v.value):positive(v.value))?{...base,value:v.value}:null;
  if(method==='bundle'){
    if(!percent(v.value)||!positive(v.buy,9999)||!positive(v.get,9999)||typeof v.mix!=='boolean'||typeof v.repeat!=='boolean')return null;
    return {...base,buy:v.buy,get:v.get,value:v.value,mix:v.mix,repeat:v.repeat};
  }
  if(!Array.isArray(v.tiers)||!v.tiers.length||v.tiers.length>12)return null;
  let at=0,bps=0;
  const tiers=[];
  for(const step of v.tiers){
    if(!positive(step?.at,method==='volume'?10000:100000000)||!percent(step.bps)||step.at<=at||step.bps<=bps)return null;
    at=step.at;bps=step.bps;tiers.push({at,bps});
  }
  return {...base,tiers};
}

// Qatar stays at UTC+3. An overnight window belongs to its starting weekday.
export function offerHours(o,now) {
  if(o.until&&now>=o.until)return {active:false,next:0};
  if(o.days.length===7&&o.start===null){
    return now<o.from?{active:false,next:o.from}:{active:true,next:o.until};
  }
  const today=Math.floor((now+doha)/day)*day-doha;
  const start=o.start===null?0:o.start*minute;
  const end=o.end===null?day:(o.end+(o.end<o.start?1440:0))*minute;
  let active=false,next=0;
  const offset=Math.max(0,Math.floor(((o.from||now)-today)/day));
  for(let i=offset-1;i<=offset+7;i++){
    const date=today+i*day;
    if(!o.days.includes(new Date(date+doha).getUTCDay()))continue;
    const left=Math.max(date+start,o.from),right=Math.min(date+end,o.until||Infinity);
    if(left>=right||right<=now)continue;
    if(left<=now){
      active=true;next=right;
      // Consecutive full days are one uninterrupted window for shoppers.
      if(o.start===null){
        while((!o.until||next<o.until)&&o.days.includes(new Date(next+doha).getUTCDay())){
          next=Math.min(next+day,o.until||Infinity);
        }
      }
    }
    else next=left;
    break;
  }
  return {active,next};
}
export function offerState(o,now=Date.now()){
  if(o.state!=='live')return o.state;
  if(o.until&&now>=o.until)return 'ended';
  if(o.limit&&o.uses>=o.limit)return 'full';
  const {active,next}=offerHours(o,now);
  return active?'live':next?'scheduled':'ended';
}
export function offerMatches(o,product){
  return !product.comingSoon&&!product.printDetails?.quoteOnly&&(o.target==='all'||(o.target==='sku'?
    o.keys.includes(product.sku.toLowerCase()):catalogueCollections(product).some(k=>o.keys.includes(k))));
}
export function offerRows(lines,charges=shopSetupCharges(lines)){
  return lines.map(({sku,product,quantity},i)=>({
    product:{...(product||shopItems[sku]),sku:product?.sku||sku,group:shopItems[sku].group},
    quantity,unit:Math.round(charges[i].unit*100),setup:Math.round(charges[i].setup*100)
  }));
}
export function offerPacking(lines,box){
  return box?Math.round(giftBoxEstimate(lines,box.packaging,box.size,box.split).packing*100):0;
}
const amount=row=>row.quantity*row.unit;
const tier=(tiers,value)=>tiers.filter(t=>t.at<=value).at(-1)?.bps||0;
// Split before multiplying to stay exact even at the shop's maximum bag size.
const reduceBy=(value,bps)=>Math.floor(value/10000)*bps+Math.round((value%10000)*bps/10000);
function reward(o,rows,subtotal){
  const eligible=rows.filter(row=>offerMatches(o,row.product));
  if(!eligible.length)return {saving:0};
  const base=eligible.reduce((sum,row)=>sum+amount(row)+(o.setup?row.setup:0),0);
  if(!base)return {saving:0};
  if(base<o.minimum)return {saving:0,goal:{at:o.minimum,value:base}};
  let saving=0,goal;
  if(o.method==='delivery'&&(!o.maxOrder||subtotal<=o.maxOrder)){
    if(o.target==='sku'){
      const gift=eligible.reduce((best,row)=>row.unit+row.setup>best.unit+best.setup?row:best);
      return {saving:gift.unit+gift.setup,giftSku:gift.product.sku};
    }
    saving=subtotal;
  }
  if(o.method==='fixed')saving=o.value;
  if(o.method==='percent')saving=reduceBy(base,o.value);
  if(o.method==='spend'){
    const bps=tier(o.tiers,base),next=o.tiers.find(t=>t.at>base);
    saving=reduceBy(base,bps);
    if(next)goal={...next,value:base};
  }
  if(o.method==='volume'||o.method==='bundle'){
    const pools=new Map();
    for(const row of eligible){
      const key=o.mix?'*':row.product.sku.toLowerCase();
      if(!pools.has(key))pools.set(key,[]);
      pools.get(key).push(row);
    }
    for(const pool of pools.values()){
      const count=pool.reduce((s,row)=>s+row.quantity,0);
      let next;
      if(o.method==='volume'){
        saving+=reduceBy(pool.reduce((s,row)=>s+amount(row),0),tier(o.tiers,count));
        next=o.tiers.find(t=>t.at>count);
      }else{
        const set=o.buy+o.get,earned=Math.floor(count/set);
        let left=(o.repeat?earned:Math.min(1,earned))*o.get,discounted=0;
        for(const row of [...pool].sort((a,b)=>a.unit-b.unit)){
          const units=Math.min(left,row.quantity);
          discounted+=units*row.unit;left-=units;
        }
        saving+=reduceBy(discounted,o.value);
        if(!earned||o.repeat)next={at:set*(earned+1),bps:o.value};
      }
      if(next&&(!goal||next.at-count<goal.at-goal.value)){
        const row=pool.find(r=>r.quantity+next.at-count<=10000);
        if(row)goal={...next,value:count,index:rows.indexOf(row)};
      }
    }
  }
  saving=Math.min(saving,subtotal,o.method==='delivery'?subtotal:base,o.cap||Infinity);
  if(o.cap&&saving>=o.cap)goal=undefined;
  return {saving,goal};
}

// Choose a single campaign on current catalogue prices. Delivery is never part
// of a percentage threshold. Only the whole-order reward includes box packing.
export function priceOffers(offers,rows,packing=0,affiliate=false){
  const subtotal=rows.reduce((sum,row)=>sum+amount(row)+row.setup,packing);
  let winning=null;
  const goals=[];
  for(const o of offers){
    if(o.locked||(o.audience==='affiliate'&&!affiliate))continue;
    const {saving,goal,giftSku}=reward(o,rows,subtotal);
    if(goal)goals.push({...goal,offer:o});
    if(saving&&(!winning||winning.saving<saving||(winning.saving===saving&&((winning.delivery||0)>(o.delivery||0)||
      ((winning.delivery||0)===(o.delivery||0)&&o.id<winning.id))))){
      winning={id:o.id,revision:o.revision,name:o.name,method:o.method,audience:o.audience,
        ...(giftSku?{giftSku,zones:o.zones}:{}),
        saving,subtotal,delivery:o.delivery||0,total:subtotal-saving+(o.delivery||0)};
    }
  }
  return {subtotal,promotion:winning,total:winning?.total??subtotal,goals};
}
export function promotionStamp(p){
  return p?[p.id,p.revision,p.subtotal,p.saving,p.delivery].join('.'):'';
}
export const savedOffer=brief=>brief?.service==='storefront'?brief.scope.promotion:null;
export function offerLine(p){
  return {quantity:1,price:-p.saving/100,labels:{en:'Discount · '+p.name[0],ar:'خصم · '+p.name[1]},promotion:true};
}
// Store integer metres so 5.001 km does not round into the first band.
// A null result requires an explicit staff quote beyond the covered area.
export function giftDelivery(p,metres){
  if(!optional(metres,1000000))return undefined;
  return p.zones.find(z=>metres<=z.km*1000)?.fee??null;
}
/** @param {number|null} [metres] Distance entered by staff for a selected gift. */
export function validOfferQuote(items,p,delivery,metres=null){
  const credits=items.filter(row=>row.price<0);
  if(!p)return !credits.length;
  const row=credits[0];
  if(credits.length!==1||row.quantity!==1||row.necklaceRef||Math.round(-row.price*100)!==p.saving||
    !Object.values(offerLine(p).labels).includes(row.description))return false;
  const original=items.reduce((sum,item)=>sum+Math.round(item.quantity*Math.round(item.price*100)),0)-Math.round(row.price*100);
  if(p.giftSku){
    const fee=giftDelivery(p,metres);
    return original===p.subtotal&&positive(delivery,1000000000)&&(fee===null||delivery===fee);
  }
  return original>=p.saving && (p.method!=='delivery'||(original===p.saving&&delivery===p.delivery));
}
