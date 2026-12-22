import { capturePartnerTerms, codeText, validPartnerCode, partnerAmounts } from './partner-pricing';
import { PartnerError } from './partner-data';
import {chainQuoteDesigns} from './chain-quote-demand';
import {stockShortageQuery,stockShortageResponse,firstStockShortage} from './chain-inventory';
import {availabilityGuard,readAvailability,unavailableResponse} from './shop-availability-store';
import { catalogueChanged, newerCatalogueVersions, type CatalogueGuard } from './catalogue-store';
import { artworkHash,shopArtworkDigest } from './shop-bag';
import {artworkPixels} from './uv-file';
import {sourceStlVertices,scanQrFace} from './print-qr-proof';
import {inspectTriangles} from './print-mesh';
import {shopAttachment,shopService,normalizeBag,giftPackingPlan,fitGiftBox,giftSplitFits} from './service-quotes';
import { tokenHash } from './quote-mail';
import {priceSubmission,promotionReceipt,offerChanged} from './offer-store';


const fail=(status:number)=>Response.json({error:'Check the bag and its artwork.'},{status});
export {artworkHash};
export async function enquiryId(key:string,name:string,email:string,details:string,design:string,hashes:string[]){
  const digest=await tokenHash(JSON.stringify([key,name,email,details,design,hashes]));
  return [digest.slice(0,8),digest.slice(8,12),digest.slice(12,16),digest.slice(16,20),digest.slice(20,32)].join('-');
}
async function matchesShopFile(line:NonNullable<ReturnType<typeof normalizeBag>>[number],bytes:ArrayBuffer){
  if(shopService(line.sku)==='gifts'||line.sku==='catalogue-print')return !!artworkPixels(bytes,line.spec.designFile);
  const plan=line.spec.printPlan,points=sourceStlVertices(bytes);
  if(!plan||!points||points.length!==plan.mesh.triangles*9)return false;
  const mesh=inspectTriangles(points);
  const close=(a:number,b:number)=>Math.abs(a-b)<=Math.max(.00001,Math.abs(b)*1e-6);
  if(!mesh.size.every((n:number,i:number)=>close(n,plan.mesh.size[i]))||!close(mesh.area,plan.mesh.area)||!close(mesh.volume,plan.mesh.volume)||
    ['boundary','nonManifold','winding','degenerate'].some(k=>mesh[k as keyof typeof mesh]!==plan.mesh[k]))return false;
  for(const side of Object.keys(plan.qrScans||{})){
    if(!(await scanQrFace(points,plan.shape,side,plan.scale,line.spec.material)).url)return false;
  }
  return true;
}
function referralIssue(reason:'partner_code'|'partner_changed'|'partner_locked',language:string) {
  const text={
    partner_code:['Check the partner code, or clear it to continue.','تحقّق من رمز الشريك أو امسحه للمتابعة.'],
    partner_changed:['The partner account was updated. Submit again to check the code.','حُدّث حساب الشريك. أرسل الطلب مجدداً للتحقّق من الرمز.'],
    partner_locked:['This request already has a receipt with a different referral.','سُجّل هذا الطلب مسبقاً بإحالة مختلفة.']
  };
  return Response.json({field:'partnerCode',reason,error:text[reason][language==='ar'?1:0]},{status:reason==='partner_code'?400:409});
}
async function existingReceipt(db:D1Database,id:string,code:string,language:string) {
  const saved=await db.prepare('SELECT partner_code,design FROM enquiries WHERE id=?').bind(id).first<{partner_code:string|null;design:string}>();
  if(!saved)return null;
  return (saved.partner_code??'')===code?Response.json({id,...promotionReceipt(saved.design)}):referralIssue('partner_locked',language);
}
export async function saveShopEnquiry(db:D1Database,bucket:R2Bucket,data:FormData,design:string,name:string,email:string,language:string,details:string,catalogue:CatalogueGuard,request:Request){
  const key=String(data.get('requestKey')||'');
  if(!/^[a-f0-9-]{36}$/.test(key))return fail(400);
  const referral=data.get('partnerCode');
  if(data.getAll('partnerCode').length>1 || (referral!==null && typeof referral!=='string'))return referralIssue('partner_code',language);
  const code=codeText(referral||'');
  if(code && !validPartnerCode(code))return referralIssue('partner_code',language);
  const submission=JSON.parse(design),{lines:submittedLines,giftBox}=submission.quoteScope;
  // Keep the existing receipt key stable. The server derives production identity from the actual files.
  delete submission.quoteScope.setupPricing;
  delete submission.quoteScope.promotion;
  for(const line of submittedLines)delete line.artworkDigest;
  const receiptDesign=JSON.stringify(submission);
  const lines=normalizeBag(submittedLines);
  if(!lines)return fail(400);
  const originals:{index:number;file:File}[]=[];
  let total=0;
  for(const [index,line] of lines.entries()){
    const files=data.getAll('art-'+index),expected=shopAttachment(line);
    if(expected){
      const file=files[0];
      if(files.length!==1||!(file instanceof File)||file.name!==expected||!file.size||file.size>10000000)return fail(400);
      total+=file.size;if(total>20000000)return fail(413);
      originals.push({index,file});
    }else if(files.length)return fail(400);
  }
  if([...data.keys()].some(k=>k.startsWith('art-')&&!originals.some(o=>k==='art-'+o.index)))return fail(400);
  const hashes:string[]=[];
  for(const {index,file} of originals){
    const bytes=await file.arrayBuffer();
    const line=lines[index];
    try{
      if(!line.uvPlan&&!await matchesShopFile(line,bytes))return fail(400);
      const digest=await shopArtworkDigest(line,bytes);
      submittedLines[index].artworkDigest=digest;
      line.artworkDigest=digest;
      hashes.push(line.uvPlan?await artworkHash(bytes):digest);
    }catch{return fail(400);}
  }
  const id=await enquiryId(key,name,email,details,receiptDesign,hashes);
  const receipt=await existingReceipt(db,id,code,language);
  if(receipt)return receipt;
  submission.quoteScope.setupPricing='per-design';
  if(catalogue.closed.length || (giftBox&&!catalogue.policy.enabled.includes('gifts')))return unavailableResponse(language);
  if(catalogue.stale.length)return catalogueChanged(catalogue.stale,language);
  const requirements=chainQuoteDesigns({service:'storefront',scope:{lines}}).map(({sku,key,quantity})=>({sku,key,quantity}));
  const stock=requirements.length?JSON.stringify(requirements):null;
  if(giftBox){
    const plan=giftPackingPlan(lines,giftBox.message,giftBox.layout);
    const fits=giftBox.split?giftSplitFits(lines,plan,giftBox.split):fitGiftBox(lines,plan,giftBox.size||'small').outside?.length===0;
    if(!fits){
      const error=giftBox.split?(language==='ar'?'راجع مقاس كل صندوق ومحتوياته وبطاقة الهدية.':'Check the size, contents and gift card in each box.'):
        (language==='ar'?'اختر صندوقاً يتّسع لكل المحتويات.':'Choose a box that fits every item.');
      return Response.json({field:'giftBox',reason:'fit',error},{status:400});
    }
  }
  let partner;
  try{partner=await capturePartnerTerms(db,code,lines);}
  catch(error){if(error instanceof PartnerError&&error.code==='partner_code')return referralIssue('partner_code',language);throw error;}
  const pricing=await priceSubmission(db,request,data,email,lines,giftBox,!!partner);
  if(!pricing)return offerChanged(language);
  const {promotion,memberKey}=pricing;
  if(partner&&promotion){
    // A forecast only. The ledger still caps final settlement at the approved net subtotal.
    const net=promotion.subtotal-promotion.saving;
    partner.terms=partner.terms.map(line=>{
      const retailMinor=Math.floor(line.retailMinor*(net/promotion.subtotal));
      return {...line,retailMinor,...partnerAmounts(retailMinor,line.rule)};
    });
    partner.estimate=partner.terms.reduce((sum,row)=>sum+row.quantity*row.profitMinor,0);
  }
  if(promotion)submission.quoteScope.promotion=promotion;
  design=JSON.stringify(submission);
  const prefix='shop/'+crypto.randomUUID(),written:string[]=[];
  let keep=false,writing=false;
  try{
    for(const {index,file} of originals){const path=prefix+'/'+index;await bucket.put(path,await file.arrayBuffer());written.push(path);}
    // Read current revisions in the same statement as the insert, including edits made during artwork validation.
    const guard=JSON.stringify(catalogue.references);
    const termsGuard=partner?" AND EXISTS (SELECT 1 FROM partner_accounts WHERE id=? AND revision=? AND status='active' AND user_id IS NOT NULL)":"";
    const stockGuard=stock?' AND NOT EXISTS ('+stockShortageQuery+')':'';
    writing=true;
    const result=await db.prepare('INSERT OR IGNORE INTO enquiries (id,name,email,service,details,language,design,file_key,file_name,status,notes,created_at,partner_id,partner_code,partner_terms,partner_estimate_minor,offer_id,offer_saving,member_key,first_reward) SELECT ?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,? WHERE NOT EXISTS ('+newerCatalogueVersions+') AND '+availabilityGuard+termsGuard+stockGuard+pricing.guard)
      .bind(id,name,email,'storefront',details,language,design,written.length?prefix:null,null,'new','',Date.now(),
        partner?.id??null,partner?.code??null,partner?JSON.stringify(partner.terms):null,partner?.estimate??null,
        promotion?.id??null,promotion?.saving??null,memberKey,promotion?.audience==='first'?1:null,guard,catalogue.policy.revision,
        ...(partner?[partner.id,partner.revision]:[]),...(stock?[stock]:[]),...pricing.args).run();
    writing=false;keep=!!result.meta.changes;
    if(keep)return Response.json({id,...(promotion?{promotion}:{})},{status:201});
    const duplicate=await existingReceipt(db,id,code,language);
    if(duplicate)return duplicate;
    if((await readAvailability(db)).revision!==catalogue.policy.revision)return unavailableResponse(language,true);
    const shortage=stock?await firstStockShortage(db,stock):null;
    if(shortage)return stockShortageResponse(shortage,language);
    const changed=await db.prepare(newerCatalogueVersions).bind(guard).all<{sku:string}>();
    if(!changed.results.length && promotion)return offerChanged(language);
    if(!changed.results.length && partner)return referralIssue('partner_changed',language);
    return catalogueChanged(changed.results.map(row=>row.sku),language);
  }finally{
    if(!keep&&written.length){
      // The database may have committed while its acknowledgement was in transit.
      const owned=writing&&await db.prepare('SELECT id FROM enquiries WHERE id=? AND file_key=?').bind(id,prefix).first();
      if(!owned)await bucket.delete(written);
    }
  }
}
