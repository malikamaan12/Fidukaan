import {env} from 'cloudflare:workers';
import {paymentOptions,paymentsEnabled} from './payment-settings';
import {checkout,reviewTransfer} from './dukaan-checkout';
import {ledgerBalance,reservedTotal} from './partner-payouts';
import {object,emailOf,integer,pageNumber,pageSize,reject,revisionOf,stringField,uuid,type AccountRow,type Input} from './partner-data';
import {partnerAmounts,partnerOffers,type RateRule} from './partner-pricing';
import {emailKey,type Member} from './shop-members';
import {currentCatalogue,sellingPrice} from './catalogue-store';
import {availabilityGuard,readAvailability} from './shop-availability-store';
import {shopProductOpen} from './shop-availability';

export type SalesAccess={kind:'admin';actor:string}|{kind:'vendor';account:AccountRow}|{kind:'shop';member:Member|null};
type DB=D1Database;
type Product={id:string;partner_id:string;sku:string;name_en:string;name_ar:string;price:number;state:string;stock:number;revision:number;fee:number|null};
type Order={id:string;partner_id:string;product_id:string|null;sku:string;title:string;quantity:number;unit:number;setup:number;
  earning:number;state:string;revision:number;email_key:string;source:string;request_key:string;email:string;customer:string;instructions:string;rule:string;lines:string|null;shipping:number;shipping_refunded:number};
const active="a.status='active' AND a.user_id IS NOT NULL AND a.role IN ('vendor','supplier')";
const products=' FROM vendor_products p JOIN partner_accounts a ON a.id=p.partner_id LEFT JOIN vendor_terms t ON t.partner_id=a.id';
const published=active+" AND p.state='approved' AND p.brand_reviewed=1 AND coalesce(p.fee_bps,t.fee_bps) IS NOT NULL";
const orderStates=['pending','approved','paid','preparing','shipped','completed','cancelled'];
const actor=(x:SalesAccess)=>x.kind==='admin'?'staff:'+x.actor:x.kind==='vendor'?'vendor:'+x.account.id:'shop';
const fee=(v:unknown)=>integer(v,'feeBps',10000);
function paragraph(value:unknown,key:string,max=1000,required=true){
  const text=typeof value==='string'?value.replace(/\r\n?/g,'\n').trim():value;
  stringField(typeof text==='string'?text.replace(/\n/g,' '):text,key,max,required);
  return typeof text==='string'?text:'';
}
const conflict=()=>reject('revision_conflict',409);
const forbidden=()=>reject('not_authorized',403);
function vendor(x:SalesAccess){
  if(x.kind!=='vendor'||x.account.status!=='active')return forbidden();
  return x.account;
}
function audit(db:DB,x:SalesAccess,subject:string,action:string,detail='',id=crypto.randomUUID()){
  return db.prepare('INSERT INTO vendor_events(id,subject,actor,action,detail,created_at) SELECT ?,?,?,?,?,? WHERE changes()=1')
    .bind(id,subject,actor(x),action,detail,Date.now());
}
async function write(db:DB,statement:D1PreparedStatement,event:D1PreparedStatement){
  const [result]=await db.batch([statement,event]);
  if(!result.meta.changes)conflict();
}
const vendorGuard=`EXISTS (SELECT 1 FROM partner_accounts a WHERE a.id=? AND a.revision=? AND ${active})`;
const productFields='p.id,p.sku,p.name_en,p.name_ar,p.description_en,p.description_ar,p.price,p.stock,p.revision,p.photos';
export async function salesRead(db:DB,x:SalesAccess,url:URL){
  const params=url.searchParams,view=params.get('view')||'products',page=pageNumber(url,'page');
  const q=(params.get('q')||'').trim().toLowerCase(),status=params.get('status')||'';
  if(q.length>200||status.length>24)return reject('invalid_field');
  const admin=x.kind==='admin',shop=x.kind==='shop',owner=x.kind==='vendor'?x.account.id:'';
  const member=x.kind==='shop'?x.member:null;
  const scope=x.kind==='vendor'?{role:x.account.role,status:x.account.status}:shop?{signedIn:!!member,...(member?{methods:await paymentOptions(db,env)}:{})}:{paymentsReady:await paymentsEnabled(db,env)};
  if(view==='catalogue'){
    const a=vendor(x);
    const [offers,catalogue,policy]=await Promise.all([partnerOffers(db,a,false),currentCatalogue(db),readAvailability(db)]);
    const rows=offers.filter(o=>{
      const item=catalogue.get(o.sku.toLowerCase());
      return item&&shopProductOpen(item,policy)&&!item.printDetails?.quoteOnly&&o.retailMinor>0&&
        [o.sku,...o.name].join(' ').toLowerCase().includes(q);
    });
    return {...scope,code:a.code,total:rows.length,page,pageSize,items:rows.slice(page*pageSize,(page+1)*pageSize)};
  }
  let fields='',from='',sort='';
  const where:string[]=[],args:string[]=[];
  if(view==='products'){
    const seller=shop?"'DUKAAN'":"a.name";
    fields=(shop?productFields.replace('p.sku',"'DK-'||upper(substr(p.id,1,8)) sku"):productFields)+','+seller+' seller';
    from=products;sort='p.updated_at DESC,p.id';
    if(shop)where.push(published);
    else {
      fields+=',p.partner_id,p.state,p.review,p.fee_bps,coalesce(p.fee_bps,t.fee_bps) fee,t.fee_bps default_fee';
      if(!admin){where.push('p.partner_id=?');args.push(owner);}
      if(status==='empty')where.push("p.stock=0 AND p.state='approved'");
      else if(status){where.push('p.state=?');args.push(status);}
    }
    if(params.has('bundle')){
      where.push(published,"p.stock>0 AND a.id IN (SELECT p.partner_id"+products+" WHERE p.id=? AND "+published+")");
      args.push(params.get('bundle')||'');
    }
    if(q){where.push("instr(lower(p.name_en||' '||p.name_ar||' '||"+(shop?"'DK-'||substr(p.id,1,8)":"p.sku||' '||a.name")+"),?)>0");args.push(q);}
  }else if(view==='terms'&&admin){
    fields='a.id,a.name,a.company,a.role,a.status,t.fee_bps,coalesce(t.revision,0) revision';
    from=' FROM partner_accounts a LEFT JOIN vendor_terms t ON t.partner_id=a.id';
    sort='a.name,a.id';where.push("a.role IN ('vendor','supplier')");
    if(q){where.push("instr(lower(a.name||' '||a.company||' '||a.code),?)>0");args.push(q);}
  }else if(view==='contacts'&&!shop){
    fields='c.id,c.name,c.email,a.name seller';sort='c.created_at DESC,c.id';
    from=' FROM vendor_contacts c JOIN partner_accounts a ON a.id=c.partner_id';
    if(!admin){where.push('c.partner_id=?');args.push(owner);}
    if(q){where.push("instr(lower(c.name||' '||c.email||' '||a.name),?)>0");args.push(q);}
  }else if(view==='payments'&&admin){
    fields="c.purchase,c.attempt,c.total,c.method,c.submitted_ref,c.started_at,c.captured_at,c.checked_by";
    from=" FROM dukaan_checkout c";sort="(c.captured_at IS NULL) DESC,c.started_at DESC";
    where.push("c.method!='tap'");
    if(q){where.push("instr(lower(c.purchase||' '||c.submitted_ref),?)>0");args.push(q);}
  }else if(view==='orders'){
    fields='o.id,o.sku,o.title,o.quantity,o.unit,o.setup,o.source,o.state,o.created_at,o.revision,o.instructions,a.name seller,o.product_id,o.earning,o.rule,o.lines,o.shipping,o.shipping_refunded';
    fields+=',c.method,c.captured_at';
    from=" FROM vendor_orders o JOIN partner_accounts a ON a.id=o.partner_id LEFT JOIN dukaan_checkout c ON c.purchase='order-'||o.id";sort='o.created_at DESC,o.id';
    if(shop){
      if(!member)return reject('sign_in',401);
      fields+=",EXISTS(SELECT 1 FROM vendor_events e WHERE e.subject=o.id AND e.action='transfer_rejected') transfer_rejected";
      where.push("o.email_key=? AND (o.source='shop' OR o.state NOT IN ('pending','cancelled'))");args.push(member.key);
    }else{
      fields+=',o.customer,o.email';
      if(admin)fields+=',o.payment_ref,c.submitted_ref,c.attempt';
      else {where.push('o.partner_id=?');args.push(owner);}
    }
    if(status){where.push('o.state=?');args.push(status);}
    if(q){
      const internal=admin?"||' '||o.customer||' '||o.email||' '||a.name||' '||o.sku":
        shop?'':"||' '||o.sku||' '||CASE WHEN o.source='shop' THEN '' ELSE o.customer||' '||o.email END";
      where.push("instr(lower(o.id||' '||o.title||' '||coalesce((SELECT group_concat(json_extract(value,'$.name')) FROM json_each(o.lines)),'')"+internal+"),?)>0");args.push(q);
    }
  }else if(view==='events'&&admin){
    fields='action,detail,actor,created_at';from=' FROM vendor_events';sort='created_at DESC,rowid DESC';
    where.push('subject=?');args.push(uuid(params.get('id'),'id'));
  }else return forbidden();
  from+=where.length?' WHERE '+where.join(' AND '):'';
  // Counts span all pages but never cross a vendor's account boundary.
  const queues=view==='products'&&!shop?[db.prepare(`SELECT
    (SELECT count(*) FROM vendor_products WHERE state='pending' AND (?1=1 OR partner_id=?2)) listings,
    (SELECT count(*) FROM vendor_products WHERE state='approved' AND stock=0 AND (?1=1 OR partner_id=?2)) depleted,
    (SELECT count(*) FROM vendor_orders WHERE state='pending' AND (?1=1 OR partner_id=?2)) pending,
    (SELECT count(*) FROM vendor_orders WHERE state='paid' AND (?1=1 OR partner_id=?2)) paid`)
    .bind(admin?1:0,owner)]:[];
  const [rows,count,counts]=await db.batch([
    db.prepare('SELECT '+fields+from+' ORDER BY '+sort+' LIMIT ? OFFSET ?').bind(...args,pageSize,page*pageSize),
    db.prepare('SELECT count(*) total'+from).bind(...args),...queues
  ]);
  return {...scope,counts:counts?.results[0],items:view==='orders'?rows.results.map(o=>orderView(o as Order,x.kind)):rows.results,total:(count.results[0] as {total:number}).total,page,pageSize};
}

async function productChange(db:DB,x:SalesAccess,d:Input,photos?:string[]){
  const a=vendor(x),id=uuid(d.id,'id'),now=Date.now(),rev=revisionOf(d.expectedRevision);
  const tail=[id,a.id,rev,a.id,a.revision];
  const guard=` WHERE id=? AND partner_id=? AND revision=? AND ${vendorGuard}`;
  if(d.action==='stock'){
    const stock=integer(d.stock,'stock',1_000_000);
    await write(db,db.prepare('UPDATE vendor_products SET stock=?,revision=revision+1,updated_at=?'+guard)
      .bind(stock,now,...tail),audit(db,x,id,'stock',String(stock)));
  }else if(d.action==='archive'){
    await write(db,db.prepare("UPDATE vendor_products SET state='archived',revision=revision+1,updated_at=?"+guard)
      .bind(now,...tail),audit(db,x,id,'archived'));
  }else{
    const sku=stringField(d.sku,'sku',60).toUpperCase(),price=integer(d.price,'price',100_000_000);
    if(!/^[A-Z0-9][A-Z0-9_.-]*$/.test(sku)||!price)return reject('invalid_field');
    const fields=[sku,stringField(d.nameEn,'nameEn',120),stringField(d.nameAr,'nameAr',120),
      paragraph(d.descriptionEn,'descriptionEn',1000),paragraph(d.descriptionAr,'descriptionAr',1000),price];
    const statement=rev?db.prepare(`UPDATE OR IGNORE vendor_products SET sku=?,name_en=?,name_ar=?,description_en=?,description_ar=?,
      price=?,photos=coalesce(?,photos),brand_reviewed=0,state='pending',review='',updated_at=?,revision=revision+1`+guard).bind(...fields,photos?JSON.stringify(photos):null,now,...tail):
      db.prepare(`INSERT OR IGNORE INTO vendor_products(id,partner_id,sku,name_en,name_ar,description_en,description_ar,price,stock,state,review,revision,updated_at,photos)
        SELECT ?,?,?,?,?,?,?,?,?,'pending','',1,?,? WHERE ${vendorGuard}`)
        .bind(id,a.id,...fields,integer(d.stock,'stock',1_000_000),now,JSON.stringify(photos||[]),a.id,a.revision);
    await write(db,statement,audit(db,x,id,'submitted',sku));
  }
  return {id};
}

async function review(db:DB,x:SalesAccess,d:Input){
  if(x.kind!=='admin')return forbidden();
  const id=uuid(d.id,'id'),revision=revisionOf(d.expectedRevision);
  if(d.action==='terms'){
    const rate=fee(d.feeBps);
    await write(db,revision?db.prepare('UPDATE vendor_terms SET fee_bps=?,revision=revision+1 WHERE partner_id=? AND revision=?').bind(rate,id,revision):
      db.prepare("INSERT OR IGNORE INTO vendor_terms SELECT id,?,1 FROM partner_accounts WHERE id=? AND role IN ('vendor','supplier')").bind(rate,id),
      audit(db,x,id,'terms',String(rate)));
  }else{
    const state=String(d.state),note=paragraph(d.review,'review',300,false);
    if(!['approved','rejected','suspended'].includes(state)||(!note&&state!=='approved'))return reject('invalid_field');
    const rate=d.feeBps===null?null:fee(d.feeBps);
    if(state==='approved'&&d.brandReviewed!==true)return reject('brand_review');
    if(state==='approved'&&rate===null&&!await db.prepare('SELECT 1 FROM vendor_products p JOIN vendor_terms t ON t.partner_id=p.partner_id WHERE p.id=?').bind(id).first())
      return reject('missing_rate',409);
    await write(db,db.prepare(`UPDATE vendor_products SET state=?,brand_reviewed=?,review=?,fee_bps=?,revision=revision+1,updated_at=?
      WHERE id=? AND revision=? AND state!='archived' AND (?!='approved' OR (
        coalesce(?,(SELECT fee_bps FROM vendor_terms WHERE partner_id=vendor_products.partner_id)) IS NOT NULL
        AND EXISTS(SELECT 1 FROM partner_accounts a WHERE a.id=vendor_products.partner_id AND ${active})))`)
      .bind(state,state==='approved'?1:0,note,rate,Date.now(),id,revision,state,rate),audit(db,x,id,state,(rate??'default')+' '+note));
  }
  return {id};
}

type Line={sku:string;name:string[];productId:string|null;quantity:number;unit:number;setup:number;rule:RateRule;
  earning:number;refunded:number;setupRefunded:number;restocked:number;reversed:number};
function orderLines(o:Order):Line[]{
  return o.lines?JSON.parse(o.lines):[{sku:o.sku,name:JSON.parse(o.title),productId:o.product_id,quantity:o.quantity,
    unit:o.unit,setup:o.setup,rule:JSON.parse(o.rule),earning:o.earning,refunded:0,setupRefunded:0,restocked:0,reversed:0}];
}
function orderView(o:Order,role:SalesAccess['kind']){
  const lines=orderLines(o);
  if(role==='admin')return {...o,lines};
  if(role==='vendor')return {...o,lines,...(o.source==='shop'?{email:undefined,customer:undefined,instructions:undefined}:{})};
  const {rule,earning,product_id,sku,source,...safe}=o;
  return {...safe,seller:'DUKAAN',instructions:source==='shop'?o.instructions:undefined,
    lines:lines.map(({name,unit,setup,quantity,refunded,setupRefunded})=>({name,unit,setup,quantity,refunded,setupRefunded}))};
}
async function place(db:DB,x:SalesAccess,d:Input){
  if(x.kind==='admin')return forbidden();
  const shop=x.kind==='shop',member=shop?x.member:null;
  if(shop&&!member)return reject('sign_in',401);
  const account=x.kind==='vendor'?vendor(x):null;
  const key=uuid(d.requestKey,'requestKey');
  if(d.consent!==true)return reject('invalid_field');
  const prior=await db.prepare('SELECT id,partner_id,source,email_key FROM vendor_orders WHERE request_key=?').bind(key).first<Order>();
  if(prior){
    if(shop?prior.source!=='shop'||prior.email_key!==member?.key:prior.source==='shop'||prior.partner_id!==account?.id)return forbidden();
    return {id:prior.id};
  }
  const customer=stringField(d.customer,'customer',120),email=member?.email||emailOf(d.email);
  const instructions=paragraph(d.instructions,'instructions');
  const buyer=member?.key||emailKey(email);
  const requested=d.lines===undefined?[d]:d.lines;
  if(!Array.isArray(requested)||!requested.length||requested.length>12)return reject('invalid_field');
  const items=requested.map(v=>object(v,'lines')),own=items[0].productId!=null;
  if(items.some(v=>(v.productId!=null)!==own))return reject('mixed_order');
  const id=crypto.randomUUID(),now=Date.now(),source=shop?'shop':own?'seller':'resale';
  const lines:Line[]=[],guards:string[]=[],checks:(string|number)[]=[];
  const seen=new Set<string>();
  let owner=account?.id||'';
  function append(v:Input,sku:string,name:string[],productId:string|null,unit:number,setup:number,rule:RateRule){
    const quantity=integer(v.quantity,'quantity',10000);
    if(!quantity||seen.has(sku))return reject('invalid_field');
    seen.add(sku);
    const amounts=partnerAmounts(unit,rule);
    const earning=quantity*(productId?amounts.netMinor:amounts.profitMinor);
    if(unit!==v.unit||setup!==v.setup||(!shop&&earning!==v.earning))return conflict();
    lines.push({sku,name,productId,quantity,unit,setup,rule,earning,refunded:0,setupRefunded:0,restocked:0,reversed:0});
  }
  if(own){
    const ids=items.map(v=>uuid(v.productId,'productId'));
    const records=await db.prepare('SELECT p.*,coalesce(p.fee_bps,t.fee_bps) fee'+products+
      ' WHERE p.id IN (SELECT value FROM json_each(?)) AND '+published).bind(JSON.stringify(ids)).all<Product>();
    for(const [i,v] of items.entries()){
      const p=records.results.find(r=>r.id===ids[i]);
      if(!p||p.fee===null)return reject('unavailable',409);
      owner||=p.partner_id;
      if(p.partner_id!==owner)return shop?reject('mixed_order'):forbidden();
      append(v,p.sku,[p.name_en,p.name_ar],p.id,p.price,0,{kind:'percent',value:p.fee});
      guards.push('EXISTS (SELECT 1'+products+' WHERE p.id=? AND p.revision=? AND p.stock>=? AND coalesce(p.fee_bps,t.fee_bps)=? AND '+published+')');
      checks.push(p.id,revisionOf(v.expectedRevision),lines[i].quantity,p.fee);
    }
  }else{
    if(!account)return forbidden();
    const [catalogue,policy,offers]=await Promise.all([currentCatalogue(db),readAvailability(db),partnerOffers(db,account,false)]);
    guards.push(vendorGuard,availabilityGuard);checks.push(owner,account.revision,policy.revision);
    for(const v of items){
      const code=stringField(v.sku,'sku',120).toLowerCase(),p=catalogue.get(code),offer=offers.find(o=>o.sku.toLowerCase()===code);
      if(!p||!offer||!shopProductOpen(p,policy)||p.printDetails?.quoteOnly||offer.retailMinor<=0)return reject('unavailable',409);
      append(v,p.sku,p.name,null,Math.round(sellingPrice(p)*100),Math.round(p.setup*100),offer.rule);
      guards.push('coalesce((SELECT max(revision) FROM shop_product_versions WHERE sku_key=?),0)=?');
      checks.push(code,p.revision);
    }
  }
  const first=lines[0],earning=lines.reduce((n,l)=>n+l.earning,0);
  const operations=[db.prepare(`INSERT OR IGNORE INTO vendor_orders
    (id,request_key,source,partner_id,product_id,sku,title,quantity,unit,setup,rule,earning,customer,email,email_key,instructions,
     state,revision,created_at,updated_at,lines) SELECT ?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,'pending',1,?,?,? WHERE ${guards.join(' AND ')}`)
    .bind(id,key,source,owner,first.productId,lines.map(l=>l.sku).join(', '),JSON.stringify(first.name),first.quantity,first.unit,
      first.setup,JSON.stringify(first.rule),earning,customer,email,buyer,instructions,now,now,JSON.stringify(lines),...checks),
    audit(db,x,id,'pending',lines.map(l=>l.sku).join(', '))];
  for(const line of lines)if(line.productId)operations.push(db.prepare(`UPDATE vendor_products SET stock=stock-?,revision=revision+1,updated_at=?
    WHERE id=? AND EXISTS(SELECT 1 FROM vendor_orders WHERE id=?)`).bind(line.quantity,now,line.productId,id));
  if(account)operations.push(db.prepare(`INSERT OR IGNORE INTO vendor_contacts(id,partner_id,name,email,email_key,created_at)
    SELECT ?,?,?,?,?,? WHERE EXISTS(SELECT 1 FROM vendor_orders WHERE id=?)`).bind(crypto.randomUUID(),owner,customer,email,buyer,now,id));
  const [result]=await db.batch(operations);
  if(!result.meta.changes)return conflict();
  return {id};
}

// Calculate cumulative reversals, so splitting a refund cannot change the final rounding.
function reversed(line:Line){
  const gross=BigInt(line.unit)*BigInt(line.quantity);
  return Number((BigInt(line.refunded)*BigInt(line.earning)+gross/BigInt(2))/gross);
}
async function refund(db:DB,x:SalesAccess,d:Input){
  if(x.kind!=='admin')return forbidden();
  const id=uuid(d.id,'id'),revision=revisionOf(d.expectedRevision);
  const ref=stringField(d.reference,'reference',90).toUpperCase(),reason=stringField(d.reason,'reason',280);
  if(d.confirmed!==true)return reject('invalid_field');
  const order=await db.prepare('SELECT * FROM vendor_orders WHERE id=?').bind(id).first<Order>();
  if(!order||order.revision!==revision||!['paid','preparing','shipped','completed'].includes(order.state))return conflict();
  const lines=orderLines(order);
  const shipping=integer(d.shipping,'shipping',order.shipping-order.shipping_refunded);
  if(!Array.isArray(d.lines)||d.lines.length!==lines.length)return reject('invalid_field');
  let amount=shipping;
  const restocks:{product:string;units:number}[]=[],changes=[];
  for(const [i,l] of lines.entries()){
    const row=object(d.lines[i],'lines');
    const merchandise=integer(row.amount,'amount',l.unit*l.quantity-l.refunded);
    const setup=integer(row.setup,'setup',l.setup-l.setupRefunded);
    l.refunded+=merchandise;l.setupRefunded+=setup;
    const units=integer(row.restock,'restock',l.productId?Math.floor(l.refunded/l.unit)-l.restocked:0);
    if(units&&l.productId)restocks.push({product:l.productId,units});
    l.restocked+=units;l.reversed=reversed(l);
    amount+=merchandise+setup;
    changes.push({sku:l.sku,merchandise,setup,units});
  }
  if(!amount)return reject('invalid_field');
  const target=lines.reduce((n,l)=>n+l.earning-l.reversed,0);
  const entry=await db.prepare(`SELECT l.id,l.amount_minor+coalesce((SELECT SUM(amount_minor) FROM partner_entries WHERE adjusts_entry_id=l.id),0) balance
    FROM partner_entries l WHERE l.partner_id=? AND l.request_key=? AND l.kind='earning'`)
    .bind(order.partner_id,'order:'+id).first<{id:string;balance:number}>();
  if(!entry)return conflict();
  // Respect any earlier downward correction on a legacy order.
  const debit=Math.max(0,entry.balance-target);
  const full=lines.every(l=>l.refunded===l.unit*l.quantity&&l.setupRefunded===l.setup)
    &&shipping+order.shipping_refunded===order.shipping;
  const now=Date.now(),eventId=crypto.randomUUID();
  const succeeded='EXISTS(SELECT 1 FROM vendor_events WHERE id=?)';
  const ops=[db.prepare(`INSERT OR IGNORE INTO vendor_refunds(reference,order_id,amount,reversed,shipping,lines,reason,actor,created_at)
    SELECT ?,?,?,?,?,?,?,?,? WHERE EXISTS(SELECT 1 FROM vendor_orders WHERE id=? AND revision=?)
    AND (SELECT (held=0 OR balance-?>=held) FROM
      (SELECT ${ledgerBalance} balance,${reservedTotal} held FROM partner_entries WHERE partner_id=?))`)
    .bind(ref,id,amount,debit,shipping,JSON.stringify(changes),reason,x.actor,now,id,revision,debit,order.partner_id,order.partner_id),
    audit(db,x,id,full?'refunded':'refund',ref+' · QAR '+(amount/100).toFixed(2)+' · '+reason,eventId),
    db.prepare(`UPDATE vendor_orders SET lines=?,shipping_refunded=shipping_refunded+?,state=?,revision=revision+1,updated_at=?
      WHERE id=? AND ${succeeded}`).bind(JSON.stringify(lines),shipping,full?'refunded':order.state,now,id,eventId)];
  if(debit)ops.push(db.prepare(`INSERT INTO partner_entries(id,partner_id,kind,amount_minor,reference,request_key,created_at,
    adjusts_entry_id,adjustment_after_minor,adjustment_reason,actor_id) SELECT ?,?,'adjustment',?,?,?,?,?,?,?,? WHERE ${succeeded}`)
    .bind(crypto.randomUUID(),order.partner_id,-debit,id,'refund:'+eventId,now,entry.id,target,reason,x.actor,eventId));
  for(const r of restocks)ops.push(db.prepare(`UPDATE vendor_products SET stock=stock+?,revision=revision+1,updated_at=?
    WHERE id=? AND ${succeeded}`).bind(r.units,now,r.product,eventId));
  const [result]=await db.batch(ops);
  if(!result.meta.changes){
    const holds=await db.prepare(`SELECT ${ledgerBalance} balance,${reservedTotal} held FROM partner_entries WHERE partner_id=?`)
      .bind(order.partner_id,order.partner_id).first<{balance:number;held:number}>();
    if(holds&&holds.held>0&&holds.balance-debit<holds.held)return reject('payout_hold',409);
    return conflict();
  }
  return {id,amount,reversed:debit,full};
}

function purchase(o:Order){
  const amount=orderLines(o).reduce((n,l)=>n+l.unit*l.quantity+l.setup,o.shipping);
  return {id:o.id,kind:'order' as const,amount,email:o.email,name:o.customer};
}
async function customerPayment(db:DB,x:SalesAccess,d:Input){
  if(x.kind!=='shop'||!x.member)return forbidden();
  const o=await db.prepare("SELECT * FROM vendor_orders WHERE id=? AND email_key=? AND state='approved'")
    .bind(uuid(d.id,'id'),x.member.key).first<Order>();
  if(!o)return conflict();
  return checkout(db,env,purchase(o),true,d.lang==='ar'?'ar':'en',d);
}
async function transition(db:DB,x:SalesAccess,d:Input){
  const id=uuid(d.id,'id'),state=String(d.state),revision=revisionOf(d.expectedRevision);
  const o=await db.prepare('SELECT * FROM vendor_orders WHERE id=?').bind(id).first<Order>();
  if(!o)return reject('not_found',404);
  if(x.kind!=='admin')return forbidden();
  if(state==='cancelled'){
    if(!['pending','approved'].includes(o.state))return conflict();
  }else if(!orderStates.includes(o.state)||state!==orderStates[orderStates.indexOf(o.state)+1]||o.state==='completed')return conflict();
  if(o.revision!==revision)return conflict();
  const now=Date.now(),eventId=crypto.randomUUID();
  if(state==='paid'&&('reference' in d||'confirmed' in d))return reject('invalid_field');
  const payment=state==='paid'?(await checkout(db,env,purchase(o),false)).captured:null;
  if(state==='paid'&&!payment)return reject('payment_pending',409);
  if(state==='shipped'&&d.branded!==true)return reject('brand_review');
  if(['preparing','shipped','completed'].includes(state)){
    const verified=await db.prepare(`SELECT 1 FROM dukaan_checkout WHERE purchase=? AND total=? AND captured_at IS NOT NULL
      AND charge=(SELECT payment_ref FROM vendor_orders WHERE id=?)`).bind('order-'+id,purchase(o).amount,id).first();
    if(!verified)return reject('payment_pending',409);
  }
  const shipping=state==='approved'?integer(d.shipping,'shipping',100_000_000):o.shipping;
  const note=state==='cancelled'?stringField(d.reason,'reason',280):'';
  const operations=[db.prepare(`UPDATE OR IGNORE vendor_orders SET state=?,shipping=?,payment_ref=coalesce(?,payment_ref),revision=revision+1,updated_at=?
    WHERE id=? AND state=? AND revision=? AND (?!='cancelled' OR NOT EXISTS (SELECT 1 FROM dukaan_checkout WHERE purchase=?))`)
    .bind(state,shipping,payment||null,now,id,o.state,revision,state,'order-'+id),
    audit(db,x,id,state,payment||note||(state==='approved'?'QAR '+(shipping/100).toFixed(2):''),eventId)];
  // Tie stock release and ledger writes to this exact successful transition.
  if(state==='cancelled')for(const l of orderLines(o))if(l.productId)operations.push(db.prepare(`UPDATE vendor_products SET stock=stock+?,revision=revision+1,updated_at=?
    WHERE id=? AND EXISTS(SELECT 1 FROM vendor_events WHERE id=?)`).bind(l.quantity,now,l.productId,eventId));
  if(payment){
    const lines=orderLines(o).map(l=>({sku:l.sku,name:l.name,quantity:l.quantity,unitMinor:l.unit,amountMinor:l.earning,profitMinor:l.earning/l.quantity}));
    operations.push(db.prepare(`INSERT INTO partner_entries(id,partner_id,kind,amount_minor,reference,request_key,lines,created_at)
      SELECT ?,?,'earning',?,?,?,?,? WHERE EXISTS(SELECT 1 FROM vendor_events WHERE id=?)`)
      .bind(crypto.randomUUID(),o.partner_id,o.earning,id,'order:'+id,JSON.stringify(lines),now,eventId));
  }
  const [result]=await db.batch(operations);
  if(!result.meta.changes)return conflict();
  return {id,state};
}

export async function salesWrite(db:DB,x:SalesAccess,d:Input,photos?:string[]){
  switch(d.action){
    case 'product':case 'archive':case 'stock':return productChange(db,x,d,photos);
    case 'refund':return refund(db,x,d);
    case 'terms':case 'review':return review(db,x,d);
    case 'checkout':return customerPayment(db,x,d);
    case 'reviewTransfer':{
      if(x.kind!=='admin')return forbidden();
      const result=await reviewTransfer(db,x.actor,d);
      if(result.approved&&result.purchase.startsWith('order-')){
        const id=result.purchase.slice(6);
        const o=await db.prepare("SELECT revision FROM vendor_orders WHERE id=? AND state='approved'").bind(id).first<Order>();
        if(o)return transition(db,x,{id,expectedRevision:o.revision,state:'paid'});
      }
      return result;
    }
    case 'order':return place(db,x,d);
    case 'transition':return transition(db,x,d);
    case 'contact':{
      const a=vendor(x),id=crypto.randomUUID(),email=emailOf(d.email);
      if(d.consent!==true)return reject('invalid_field');
      await write(db,db.prepare(`INSERT OR IGNORE INTO vendor_contacts SELECT ?,?,?,?,?,? WHERE ${vendorGuard}`)
        .bind(id,a.id,stringField(d.customer,'customer',120),email,emailKey(email),Date.now(),a.id,a.revision),audit(db,x,id,'contact'));
      return {id};
    }
    default:return forbidden();
  }
}
