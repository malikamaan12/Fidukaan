import {CatalogueError,catalogueWithTaxonomy,prepareEdits,type Product} from './catalogue-store';
import {chainStyles} from './necklace-options';
import {chainMetals,chainSurfaces,chainCombinationLength,standardChainLengths} from './necklace-combinations';
import {PartnerError,emailOf,profileFields,roleOf,type AccountRow} from './partner-data';
import {asciiDigits,stockNumber,type CsvIssue,type CsvRecord} from './admin-csv';

export type ImportChange={field:string;before:string|number|null;after:string|number|null};
export type PreviewRow={row:number;label:string[];action:'new'|'updated'|'unchanged'|'invalid';changes:ImportChange[]};
type StockGuard={sku:string;key:string;quantity:number|null;threshold:number|null;state:number|null};
export type ImportGuards={products:{sku:string;revision:number}[];stocks:StockGuard[];partners:{email:string;id:string|null;revision:number|null}[]};
type Contact={id:string|null;email:string;name:string;role:string;company:string;phone:string;website:string;locale:string;commission:number;status:string;revision:number|null};
export type ImportPlan={rows:PreviewRow[];issues:CsvIssue[];guards:ImportGuards;pending:ReturnType<typeof prepareEdits>;contacts:Contact[]};
const normalize=(value:string)=>value.trim().toLocaleLowerCase('en');
const emptyPlan=():ImportPlan=>({rows:[],issues:[],guards:{products:[],stocks:[],partners:[]},pending:[],contacts:[]});
const lookup=(value:string,choices:Record<string,string[]>)=>{
  const text=normalize(value);if(Object.hasOwn(choices,text))return text;
  const matches=Object.entries(choices).filter(([,labels])=>labels.some(label=>normalize(label)===text));
  return matches.length===1?matches[0][0]:null;
};
function duplicate(plan:ImportPlan,seen:Map<string,number>,key:string,row:number,field:string){
  const previous=seen.get(key);
  if(previous!==undefined){plan.issues.push({row:previous,code:'duplicate_row',field},{row,code:'duplicate_row',field});return true;}
  seen.set(key,row);return false;
}
export async function inventoryImportPlan(db:D1Database,records:CsvRecord[]):Promise<ImportPlan>{
  const plan=emptyPlan(),{products,taxonomy}=await catalogueWithTaxonomy(db,true),seen=new Map<string,number>();
  const edits=new Map<string,{product:Product&Record<string,unknown>;prior:Product;row:number;changed:boolean}>();
  const stock=await db.prepare('SELECT sku_key,combination_key,quantity,low_threshold,state FROM shop_chain_stock').all<{
    sku_key:string;combination_key:string;quantity:number|null;low_threshold:number|null;state:number
  }>();
  const counts=new Map(stock.results.map(r=>[r.sku_key+'\n'+r.combination_key,r]));
  for(const {row,values:v} of records){
    const preview:PreviewRow={row,label:[v.product,v.product],action:'invalid',changes:[]};plan.rows.push(preview);
    const issue=(code:string,field?:string)=>plan.issues.push({row,code,field});
    if(v.shared&&!['no','none','n/a','لا'].includes(normalize(v.shared))){issue('shared_stock','shared');continue;}
    const match=products.get(normalize(v.product));
    const names=match?[match]:[...products.values()].filter(p=>p.name.some(name=>normalize(name)===normalize(v.product)));
    if(names.length!==1){issue(names.length?'ambiguous_product':'unknown_product','product');continue;}
    const prior=names[0],sku=prior.sku.toLowerCase();preview.label=prior.name.map(name=>name+' · '+prior.sku);
    if(prior.template!=='name-necklace'){issue('not_necklace','product');continue;}
    const choices:Record<string,string[]>={...chainStyles,...Object.fromEntries(Object.entries(prior.necklaceOptions?.chainStyle??{}).map(([key,option])=>[key,option.label]))};
    const style=lookup(v.style,choices),metal=lookup(v.metal,chainMetals),finish=lookup(v.finish,chainSurfaces);
    const length=chainCombinationLength(v.length.replace(/\s*(cm|سم)$/i,'')),quantity=stockNumber(v.quantity);
    const threshold=v.threshold?stockNumber(v.threshold):null;
    if(!style)issue('unknown_style','style');if(!metal)issue('unknown_metal','metal');if(!finish)issue('unknown_finish','finish');
    if(!length)issue('invalid_length','length');if(quantity===null)issue('invalid_quantity','quantity');
    if(v.threshold&&threshold===null)issue('invalid_quantity','threshold');
    if(!style||!metal||!finish||!length||quantity===null||(v.threshold&&threshold===null))continue;
    const key=[style,length,metal,finish].join('|'),identity=sku+'\n'+key;
    preview.label=preview.label.map(name=>name+' · '+choices[style][0]+' / '+length+' cm / '+metal+' / '+finish);
    if(duplicate(plan,seen,identity,row,'product'))continue;
    const existing=prior.necklaceOptions?.chainStyle?.[style]?.combinations;
    const combination=existing?.find(r=>r.length===length&&r.metal===metal&&r.finish===finish);
    if(existing&&!combination||!existing&&!standardChainLengths.includes(length)){
      issue('unknown_combination','length');continue;
    }
    if(!edits.has(sku)){
      edits.set(sku,{product:structuredClone(prior) as Product&Record<string,unknown>,prior,row,changed:false});
      plan.guards.products.push({sku,revision:prior.revision});
    }
    const edit=edits.get(sku)!,product=edit.product;
    const options=product.necklaceOptions??={};const styles=options.chainStyle??={};
    if(!styles[style])styles[style]={label:choices[style],profile:{pattern:style,width:100,length:100,thickness:100}};
    // Materialise the existing standard offers, keeping each style's current fee and all unlisted choices.
    styles[style].combinations??=standardChainLengths.flatMap(length=>Object.keys(chainMetals).flatMap(metal=>Object.keys(chainSurfaces).map(finish=>
      ({length,metal,finish,priceMinor:prior.necklaceRatesMinor?.chainStyle?.[style]??0,available:true}))));
    const current=counts.get(identity),before=current&&current.state>=0?current.quantity:null;
    const beforeThreshold=current&&current.state>=0?current.low_threshold:null;
    const afterThreshold=v.threshold?threshold:beforeThreshold;
    plan.guards.stocks.push({sku,key,quantity:current?.quantity??null,threshold:current?.low_threshold??null,state:current?.state??null});
    const stockEdits=(product.chainStockEdits??=[]) as {key:string;expected:number|null;quantity:number}[];
    stockEdits.push({key,expected:before,quantity});
    const thresholdEdits=(product.chainThresholdEdits??=[]) as {key:string;expected:number|null;threshold:number|null}[];
    if(v.threshold)thresholdEdits.push({key,expected:beforeThreshold,threshold});
    Object.assign(product,{chainStockVersion:1,chainAlertVersion:1,chainCombinationVersion:1,chainMediaVersion:1});
    preview.changes=[{field:'quantity',before,after:quantity},{field:'threshold',before:beforeThreshold,after:afterThreshold},
      {field:'availability',before:null,after:!prior.active||combination?.available===false?'paused':'available'}];
    preview.action=before===null?'new':before===quantity&&beforeThreshold===afterThreshold?'unchanged':'updated';
    edit.changed ||= preview.action!=='unchanged';
  }
  if(edits.size>10)plan.issues.push({row:0,code:'too_many_products'});
  if(!plan.issues.length){
    try{plan.pending=prepareEdits([...edits.values()].filter(e=>e.changed).map(e=>({product:e.product,expectedRevision:e.prior.revision,row:e.row})),products,taxonomy);}
    catch(error){if(error instanceof CatalogueError)plan.issues.push({row:error.row??0,code:'catalogue_validation',field:error.field});else throw error;}
  }
  return plan;
}

export async function partnerImportPlan(db:D1Database,records:CsvRecord[]):Promise<ImportPlan>{
  const plan=emptyPlan(),seen=new Map<string,number>();
  const emails=records.map(r=>normalize(r.values.email));
  const accounts=await db.prepare('SELECT * FROM partner_accounts WHERE email_key IN (SELECT value FROM json_each(?))').bind(JSON.stringify(emails)).all<AccountRow>();
  const existing=new Map(accounts.results.map(a=>[normalize(a.email),a]));
  for(const {row,values:v} of records){
    const preview:PreviewRow={row,label:[v.name+' · '+v.email,v.name+' · '+v.email],action:'invalid',changes:[]};plan.rows.push(preview);
    try{
      const email=emailOf(v.email).toLowerCase(),role=roleOf(v.role.toLowerCase()),old=existing.get(email);
      if(duplicate(plan,seen,email,row,'email'))continue;
      const locale=v.locale?lookup(v.locale,{en:['English','الإنجليزية'],ar:['Arabic','العربية']}):old?.locale??'en';
      if(!locale)throw new PartnerError('invalid_field',400,'locale');
      const profile=profileFields({name:v.name,company:v.company||old?.company||'',phone:v.phone||old?.phone||'',website:v.website||old?.website||'',locale});
      let commission=old?.default_bps??0;
      if(v.commission){
        const value=asciiDigits(v.commission).replace(/[%٪]$/,'').trim();
        if(!/^\d+(?:\.\d{1,2})?$/.test(value)||Number(value)>100)throw new PartnerError('invalid_field',400,'commission');
        commission=Math.round(Number(value)*100);
      }
      const contact:Contact={id:old?.id??null,email,role,...profile,commission,status:old?.status??'pending',revision:old?.revision??null};
      const fields=['name','company','phone','website','locale','role'] as const;
      preview.changes=fields.filter(field=>contact[field]!==old?.[field]).map(field=>({field,before:old?.[field]??null,after:contact[field]}));
      if(commission!==(old?.default_bps??0))preview.changes.push({field:'commission',before:(old?.default_bps??0)/100,after:commission/100});
      preview.action=old?preview.changes.length?'updated':'unchanged':'new';
      if(!old)preview.changes.push({field:'status',before:null,after:'pending'});
      plan.guards.partners.push({email,id:old?.id??null,revision:old?.revision??null});
      if(preview.action!=='unchanged')plan.contacts.push(contact);
    }catch(error){
      if(error instanceof PartnerError)plan.issues.push({row,code:'invalid_contact',field:error.field});else throw error;
    }
  }
  return plan;
}

export function partnerImportWrites(db:D1Database,contacts:Contact[],now:number){
  const rows=contacts.map(c=>({...c,id:c.id??crypto.randomUUID(),code:'DUK-'+crypto.randomUUID().replace(/-/g,'').slice(0,10).toUpperCase(),now}));
  if(!rows.length)return [];
  // Contact-only updates preserve ownership, account status, referral code, payout settings and all ledger entries.
  return [db.prepare(`INSERT INTO partner_accounts
    (id,user_id,email,email_key,name,role,company,phone,website,locale,payout_method,payout_contact,status,code,default_bps,revision,created_at,updated_at)
    SELECT json_extract(value,'$.id'),NULL,json_extract(value,'$.email'),json_extract(value,'$.email'),json_extract(value,'$.name'),
      json_extract(value,'$.role'),json_extract(value,'$.company'),json_extract(value,'$.phone'),json_extract(value,'$.website'),
      json_extract(value,'$.locale'),'contact','',json_extract(value,'$.status'),json_extract(value,'$.code'),json_extract(value,'$.commission'),1,?,?
    FROM json_each(?) WHERE 1
    ON CONFLICT(email_key) DO UPDATE SET name=excluded.name,role=excluded.role,company=excluded.company,phone=excluded.phone,
      website=excluded.website,locale=excluded.locale,default_bps=excluded.default_bps,revision=partner_accounts.revision+1,updated_at=excluded.updated_at`)
    .bind(now,now,JSON.stringify(rows))];
}
