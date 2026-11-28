import {chainStockKey, chainLengthLabels, chainMetals, chainSurfaces} from './necklace-combinations.js';
import {chainStyles, necklaceDefaults} from './necklace-options.js';
import {suggestedQuote} from './service-quotes.js';

// Refs identify designs in the immutable enquiry, independently of editable billing rows.
export function chainQuoteDesigns(brief) {
  const designs=[];
  function add(ref,spec,product,quantity) {
    if(spec?.item!=='name-necklace')return;
    const key=chainStockKey(spec);
    if(!key)return;
    const style=spec.chainStyle||necklaceDefaults.chainStyle;
    const styleLabel=product?.necklaceOptions?.chainStyle?.[style]?.label??chainStyles[style];
    const labels=[styleLabel,chainLengthLabels(spec.chainLength),chainMetals[spec.metalColour],chainSurfaces[spec.finish]];
    designs.push({ref,sku:(product?.sku||'name-necklace').toLowerCase(),key,name:spec.inscription||'',
      labels: [0,1].map(i=>labels.map(label=>label?.[i]).filter(Boolean).join(' · ')),quantity});
  }
  if(brief?.service==='gifts')add('necklace',brief.scope,brief.necklaceProduct,brief.scope.quantity);
  if(brief?.service==='storefront')brief.scope.lines.forEach((line,index)=>{
    if(line.sku==='name-necklace')add('line-'+(index+1),line.spec,line.product,line.quantity);
  });
  return designs;
}

// Production setup is the first row. Every other standard necklace charge applies once per piece.
// A bag uses setup/piece pairs. A gift box puts its piece rows before grouped setup and packaging.
export function chainQuoteTemplateRefs(brief,items) {
  const refs=items.map(()=>null);
  for(const design of chainQuoteDesigns(brief)) {
    if(design.ref==='necklace')refs.fill(design.ref,1);
    else {
      const index=Number(design.ref.slice(5))-1;
      const piece=brief.scope.giftBox?index:2*index+1;
      if(piece<refs.length)refs[piece]=design.ref;
    }
  }
  return refs;
}

function readItems(value) {
  if(typeof value==='string'){try{value=JSON.parse(value);}catch{return null;}}
  return Array.isArray(value)&&value.length>0&&value.every(item=>item&&typeof item==='object')?value:null;
}

function bindUnits(designs,counts,items,refs) {
  if(!Array.isArray(counts)||counts.length!==designs.length)return null;
  const units=[];
  for(const design of designs) {
    const row=counts.find(entry=>entry?.ref===design.ref);
    if(!row || !Number.isSafeInteger(row.quantity)||row.quantity<0||row.quantity>100000)return null;
    units.push({...design,quantity:row.quantity});
  }
  const quantityByRef=new Map(units.map(unit=>[unit.ref,unit.quantity]));
  if(refs.some((ref,i)=>ref!==null && (!quantityByRef.has(ref)||items[i].quantity!==quantityByRef.get(ref))))return null;
  return {units,refs};
}

// Pre-tracking quotes have editable descriptions only. Recognise complete standard templates and
// require all the billable components for a particular design to agree on an integral piece count.
// A manually assembled or ambiguous old offer needs an explicitly quantified revision.
function legacyBinding(brief,designs,items) {
  const template=suggestedQuote(brief)?.items??[];
  if(!template.length||items.length!==template.length)return null;
  const templateRefs=chainQuoteTemplateRefs(brief,template),used=new Set(),refs=[];
  for(const item of items) {
    const matches=[];
    for(const [index,row] of template.entries()) {
      if(!used.has(index)&&Object.values(row.labels).includes(item.description))matches.push(index);
    }
    if(!matches.length || matches.some(index=>templateRefs[index]!==templateRefs[matches[0]]))return null;
    used.add(matches[0]);refs.push(templateRefs[matches[0]]);
  }
  const counts=designs.map(({ref})=>({ref,quantity:items[refs.indexOf(ref)]?.quantity}));
  return bindUnits(designs,counts,items,refs);
}

/** Returns null when staff need to clarify the quantities on a historical offer. */
export function chainQuoteBinding(brief,input) {
  const designs=chainQuoteDesigns(brief);
  if(!designs.length)return {units:[],refs:[]};
  const items=readItems(input);
  if(!items)return null;
  const stored=items.filter(item=>Object.hasOwn(item,'necklaceUnits'));
  if(!stored.length)return items.some(item=>Object.hasOwn(item,'necklaceRef'))?null:legacyBinding(brief,designs,items);
  if(stored.length!==1)return null;
  return bindUnits(designs,stored[0].necklaceUnits,items,items.map(item=>item.necklaceRef??null));
}

export function chainQuoteQuantities(brief,items) {
  return chainQuoteBinding(brief,items)?.units??null;
}

function aggregate(units) {
  const found=new Map();
  for(const {sku,key,quantity} of units){
    if(!quantity)continue;
    const id=sku+'/'+key,row=found.get(id);
    if(row)row.quantity+=quantity;else found.set(id,{sku,key,quantity});
  }
  return [...found.values()].sort((a,b)=>a.sku.localeCompare(b.sku,'en')||a.key.localeCompare(b.key,'en'));
}

export function chainQuoteRequirements(brief,items) {
  const units=chainQuoteQuantities(brief,items);
  return units&&aggregate(units);
}

// Only trusted enquiry designs provide SKUs and stock keys. Staff specify final physical counts
// for those designs; each linked billable row must agree. Freely named custom charges stay independent.
export function prepareChainQuote(brief,items,counts) {
  const designs=chainQuoteDesigns(brief);
  const clean=items.map(({description,price,quantity})=>({description,quantity,price}));
  if(!designs.length)return counts===undefined || Array.isArray(counts)&&!counts.length?{items:clean,requirements:[]}:null;
  const binding=counts===undefined?legacyBinding(brief,designs,clean):bindUnits(designs,counts,clean,items.map(item=>item.necklaceRef??null));
  // Older clients may offer untracked necklaces on entirely custom billing rows. SQL NULL keeps
  // their historical behaviour and lets the approval transaction require a revision if tracking starts.
  if(!binding)return counts===undefined?{items:clean,requirements:null}:null;
  // Keeping the design-level quantities next to this immutable quote preserves individual names
  // even when multiple lines share one SKU and stock key in the aggregated inventory requirements.
  const physical=binding.units.map(({ref,quantity})=>({ref,quantity}));
  return {items:clean.map((item,i)=>({...item,...(binding.refs[i]?{necklaceRef:binding.refs[i]}:{}),...(i===0?{necklaceUnits:physical}:{})})),requirements:aggregate(binding.units)};
}
