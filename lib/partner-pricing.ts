import { accountById, integer, reject, revisionOf, type Input, type AccountRow } from './partner-data';
import { currentCatalogue,sellingPrice } from './catalogue-store';
import { baseProduct, validSku } from './shop-product';
import type { normalizeBag } from './service-quotes';

export type RateRule={kind:'percent'|'net';value:number};
type RateRow=RateRule & {sku_key:string};
export function partnerAmounts(retailMinor:number,rule:RateRule) {
  const profitMinor=rule.kind==='percent'?Math.floor((retailMinor*rule.value+5000)/10000):Math.max(0,retailMinor-rule.value);
  return {netMinor:retailMinor-profitMinor,profitMinor,marginBps:retailMinor?Math.round(profitMinor*10000/retailMinor):0};
}
export async function partnerOffers(db:D1Database,account:AccountRow,staff:boolean){
  if(!staff && account.status!=='active')return [];
  const [catalogue,rates]=await Promise.all([currentCatalogue(db),db.prepare('SELECT sku_key,kind,value FROM partner_rates WHERE partner_id=?').bind(account.id).all<RateRow>()]);
  const overrides=new Map(rates.results.map(r=>[r.sku_key,{kind:r.kind,value:r.value}]));
  return [...catalogue.entries()].filter(([,p])=>staff||p.active).map(([key,p])=>{
    const override=overrides.get(key);
    const rule:RateRule=override??{kind:'percent',value:account.default_bps};
    const retailMinor=Math.round(sellingPrice(p)*100);
    return {sku:p.sku,name:p.name,group:p.group,image:p.image,retailMinor,setupMinor:Math.round(p.setup*100),...partnerAmounts(retailMinor,rule),
      rule,overridden:!!override,active:p.active};
  });
}
export async function editOffer(db:D1Database,id:string,d:Input) {
  if(typeof d.sku!=='string' || !validSku(d.sku))return reject('invalid_field',400,'sku');
  const key=d.sku.toLowerCase(),kind=d.kind;
  if(kind!=='percent' && kind!=='net' && kind!=='inherit')return reject('invalid_field',400,'kind');
  const product=(await currentCatalogue(db)).get(key);
  if(!product)return reject('unavailable_sku',409,'sku');
  const value=kind==='inherit'?0:integer(d.value,'value',kind==='percent'?10000:Math.round(sellingPrice(product)*100));
  const revision=revisionOf(d.expectedRevision);
  const results=await db.batch([
    db.prepare('UPDATE partner_accounts SET revision=revision+1,updated_at=? WHERE id=? AND revision=? AND COALESCE((SELECT MAX(revision) FROM shop_product_versions WHERE sku_key=?),0)=?')
      .bind(Date.now(),id,revision,key,product.revision),
    kind==='inherit'?db.prepare('DELETE FROM partner_rates WHERE partner_id=? AND sku_key=? AND changes()=1').bind(id,key):
      db.prepare('INSERT INTO partner_rates (partner_id,sku_key,kind,value) SELECT ?,?,?,? WHERE changes()=1 ON CONFLICT(partner_id,sku_key) DO UPDATE SET kind=excluded.kind,value=excluded.value')
        .bind(id,key,kind,value)
  ]);
  if(!results[0].meta.changes){await accountById(db,id);return reject('revision_conflict',409);}
}

export type ReferralLine={sku:string;name:string[];quantity:number;retailMinor:number;netMinor:number;profitMinor:number;marginBps:number;rule:RateRule};
type Bag=NonNullable<ReturnType<typeof normalizeBag>>;
export const codeText=(raw:string)=>raw.trim().toUpperCase();
export const validPartnerCode=(code:string)=>/^DUK-[0-9A-F]{10}$/.test(code);
export async function capturePartnerTerms(db:D1Database,code:string,lines:Bag) {
  if(!code)return null;
  if(!validPartnerCode(code))return reject('partner_code',400,'partnerCode');
  const keys=lines.map(line=>(line.product?.sku||line.sku).toLowerCase());
  const {results}=await db.prepare(`SELECT a.id,a.revision,a.default_bps,r.sku_key,r.kind,r.value
    FROM partner_accounts a LEFT JOIN partner_rates r ON r.partner_id=a.id AND r.sku_key IN (SELECT value FROM json_each(?))
    WHERE a.code=? AND a.status='active' AND a.user_id IS NOT NULL`).bind(JSON.stringify(keys),code)
    .all<{id:string;revision:number;default_bps:number;sku_key:string|null;kind:RateRule['kind']|null;value:number|null}>();
  const account=results[0];
  if(!account)return reject('partner_code',400,'partnerCode');
  const overrides=new Map<string,RateRule>();
  for(const r of results)if(r.sku_key && r.kind && r.value!==null)overrides.set(r.sku_key,{kind:r.kind,value:r.value});
  const terms:ReferralLine[]=lines.map((line,i)=>{
    // The enquiry intake has already resolved the SKU revision and replaced all client-authored prices.
    const product=line.product??baseProduct(line.sku)!;
    const rule:RateRule=overrides.get(keys[i])??{kind:'percent',value:account.default_bps};
    const retailMinor=Math.round(product.unit*100);
    return {sku:product.sku,name:product.name,quantity:line.quantity,retailMinor,...partnerAmounts(retailMinor,rule),rule};
  });
  return {id:account.id,revision:account.revision,code,terms,estimate:terms.reduce((s,l)=>s+l.quantity*l.profitMinor,0)};
}
