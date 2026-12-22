import {shopServiceOpen} from '../../../lib/shop-availability';
import {availabilityGuard,readAvailability,unavailableResponse} from '../../../lib/shop-availability-store';
import { CatalogueError, newerCatalogueVersions, resolveShopSubmission, type CatalogueGuard } from '../../../lib/catalogue-store';
import { selectedNecklaceProduct } from '../../../lib/necklace-custom';
import {chainQuoteDesigns} from '../../../lib/chain-quote-demand';
import {stockShortageQuery,stockShortageResponse,firstStockShortage} from '../../../lib/chain-inventory';
import { catalogueSnapshot } from '../../../lib/shop-product';
import { shopBagLimit } from '../../../lib/shop-bag';
import { saveShopEnquiry, artworkHash, enquiryId } from '../../../lib/shop-intake';
import { uvMatchesOriginals } from '../../../lib/uv-assets';
import { uvAttachmentName, uvArchiveName } from '../../../lib/uv-layout';
import { env } from 'cloudflare:workers';
import { qatarDate } from '../../../lib/tide-catalogue';
import { hasService, isProduction, intakeDesign, attachmentName } from '../../../lib/service-quotes';
import { directRequestPayload } from '../../../lib/direct-request';
import { tokenHash } from '../../../lib/quote-mail';
const fail=(error:string,status=400)=>Response.json({error},{status});
const necklaceChanged=(language:string)=>Response.json({reason:'necklace_price_changed',
  error:language==='ar'?'تغيّر سعر القلادة أو توفّرها. راجع التقدير المحدّث قبل إرسال الطلب.':'Necklace pricing or availability changed. Review the updated estimate before submitting.'},{status:409});
export async function POST(request:Request){
 let language='en';
 const msg=(en:string,ar:string)=>language==='ar'?ar:en;
 try {
  if(Number(request.headers.get('content-length')||0)>21_000_000)return fail('File too large',413);
  const data=await request.formData();
  const val=(key:string,max:number)=>String(data.get(key)||'').trim().slice(0,max);
  const name=val('name',150),email=val('email',254),service=val('service',100),details=val('details',5000);
  language=val('language',2)==='ar'?'ar':'en';
  const question=service==='studio-question';
  if(service!=='storefront'&&!question&&!isProduction(service)){
   const message=language==='ar'?'يستقبل دكان طلبات الهدايا والمجوهرات والديكور والطباعة.':'Dukaan takes enquiries for gifts, jewellery, decor and printing.';
   return fail(message,hasService(service)?410:400);
  }
  let design=String(data.get('design')||'').trim();
  if(!name||!/^\S+@\S+\.\S+$/.test(email)||question&&!details)return fail(msg('Please complete the required fields.','يرجى إكمال الحقول المطلوبة.'));
  if(!env.DB||!env.BUCKET)return fail(msg('Storage is temporarily unavailable.','خدمة الحفظ غير متاحة مؤقتاً.'),503);
  if(design.length>(service==='storefront'?432000:12000))return fail(msg('Project details are too long.','تفاصيل المشروع طويلة جداً.'));
  let selection;
  try {selection=design ? JSON.parse(design) : null;} catch {return fail(msg('Invalid project details.','تحقّق من تفاصيل المشروع.'));}
  const file=data.get('file');
  const fileName=file instanceof File && file.size?attachmentName(file.name):null;
  if (file instanceof File && file.size) {
   if(file.size>10_000_000)return fail(msg('File too large.','حجم الملف كبير جداً.'),413);
   const studioArchive=service==='uv-printing'&&fileName===uvArchiveName&&uvAttachmentName(selection?.quoteScope?.uvPlan)===fileName;
   if(question||!fileName || (!studioArchive&&!/\.(stl|obj|glb|png|jpg|jpeg|webp|pdf)$/i.test(fileName)))return fail(msg('Unsupported file type.','نوع الملف غير مدعوم.'));
  }
  const key=service==='storefront'?'':String(data.get('requestKey')||'').toLowerCase();
  if(key&&!/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(key))return fail(msg('Invalid enquiry reference.','مرجع الاستفسار غير صالح.'));
  const body=key && file instanceof File && file.size?await file.arrayBuffer():undefined;
  const fileDigest=body?await artworkHash(body):'';
  const fingerprint=key?await tokenHash(directRequestPayload(service,name,email,details,selection,fileName,fileDigest)):null;
  async function receipt(){
    if(!key)return null;
    const row=await env.DB!.prepare('SELECT id,direct_request_hash FROM enquiries WHERE direct_request_key=?')
      .bind(key).first<{id:string;direct_request_hash:string}>();
    if(!row)return null;
    return row.direct_request_hash===fingerprint?Response.json({id:row.id}):Response.json({
      reason:'request_changed',error:msg('This reference was used for another enquiry. Review your changes before sending.','استُخدم هذا المرجع لاستفسار آخر. راجع تعديلاتك قبل الإرسال.')
    },{status:409});
  }
  const previous=await receipt();
  if(previous)return previous;
  const policy=question?null:await readAvailability(env.DB);
  if(policy && service!=='storefront' && !shopServiceOpen(service,policy,selection?.quoteScope?.item))return unavailableResponse(language);
  let catalogue:CatalogueGuard|undefined;
  if(service==='storefront') {
    if(!env.DB||!env.BUCKET)return fail('Storage is not available',503);
    const lines=selection?.quoteScope?.lines;
    if(Array.isArray(lines) && lines.length>0 && lines.length<=shopBagLimit) {
      try{catalogue=await resolveShopSubmission(env.DB,lines,policy!);}
      catch(error){
        if(error instanceof CatalogueError)return Response.json({error:language==='ar'?'راجع المنتجات في سلّتك.':'Check the products in your bag.',field:'lines',reason:error.code},{status:error.status});
        throw error;
      }
    }
  }
  if(service==='storefront'&&!catalogue)return fail(msg('Check your bag.','راجع سلّتك.'));
  let necklaceGuard:CatalogueGuard|undefined,necklaceProduct:ReturnType<typeof catalogueSnapshot>=null;
  if(service==='gifts' && selection?.quoteScope?.item==='name-necklace') {
    if(!env.DB)return fail('Storage is not available',503);
    const revision=selection.necklaceRevision??0;
    const line={sku:'name-necklace',product:{sku:'name-necklace',revision}};
    try{necklaceGuard=await resolveShopSubmission(env.DB,[line],policy!);}
    catch(error){if(error instanceof CatalogueError)return necklaceChanged(language);throw error;}
    if(necklaceGuard.closed.length)return unavailableResponse(language);
    if(necklaceGuard.stale.length)return necklaceChanged(language);
    if(line.product)necklaceProduct=catalogueSnapshot(line.product,'name-necklace');
  }
  const result=question?{design:{kind:'question',serviceCode:service,quoteScope:{}}}:intakeDesign(service,selection,language,qatarDate(),fileName||'',necklaceProduct?.necklaceOptions);
  if(!result.design)return Response.json({error:msg(result.error||'Check the service brief.','راجع تفاصيل الطلب.'),field:result.field,reason:result.reason},{status:400});
  if(necklaceProduct)Object.assign(result.design,{necklaceProduct:selectedNecklaceProduct(necklaceProduct,result.design.quoteScope)});
  design=JSON.stringify(result.design);
  if(service==='storefront' && catalogue)return saveShopEnquiry(env.DB,env.BUCKET,data,design,name,email,language==='ar'?'ar':'en',details,catalogue,request);
  let qrFile:ArrayBuffer|undefined=body;
  if(service==='uv-printing'&&uvAttachmentName(selection?.quoteScope?.uvPlan)){
    if(!(file instanceof File))return fail(msg('Missing artwork.','أرفق ملف التصميم.'));
    qrFile??=await file.arrayBuffer();
    if(!uvMatchesOriginals(qrFile,selection.quoteScope.uvPlan))return fail(msg('Check the artwork file and dimensions.','تحقّق من ملف التصميم وأبعاده.'));
  }
  if(service==='3d-printing'){
   const plan=JSON.parse(design).quoteScope?.printPlan;
   if(plan?.qrScans){
    if(!(file instanceof File))return fail(msg('Missing key tag STL.','أرفق ملف STL للميدالية.'));
    const {scanQrFace,sourceStlVertices}=await import('../../../lib/print-qr-proof');
    qrFile??=await file.arrayBuffer();
    const points=sourceStlVertices(qrFile);
    const material=selection.quoteScope.material;
    for(const side of Object.keys(plan.qrScans)){
     if(!points||!(await scanQrFace(points,plan.shape,side,plan.scale,material)).url){
      return Response.json({field:'printPlan',reason:'qrScan',error:language==='ar'?'أعد فحص الرمز في مصمّم الميدالية.':'Retest the QR code in the key tag builder.'},{status:400});
     }
    }
   }
  }
  // Older UV clients may already hold a receipt issued before request keys were stored.
  const legacyUv=key&&service==='uv-printing'&&selection?.quoteScope?.uvPlan;
  const id=legacyUv?await enquiryId(key,name,email,details,design,qrFile?[fileDigest]:[]):crypto.randomUUID();
  if(legacyUv&&await env.DB.prepare('SELECT id FROM enquiries WHERE id=? AND direct_request_key IS NULL').bind(id).first())return Response.json({id});
  let fileKey:string|null=null;
  if(file instanceof File && file.size){
   fileKey=`enquiries/${crypto.randomUUID()}`;await env.BUCKET.put(fileKey,qrFile??await file.arrayBuffer(),{httpMetadata:{contentType:'application/octet-stream'}});
  }
  let inserted=false,writeResolved=false;
  try {
    const requirements=necklaceGuard?chainQuoteDesigns({service,scope:result.design.quoteScope,necklaceProduct}).map(({sku,key,quantity})=>({sku,key,quantity})):[];
    const stock=requirements.length?JSON.stringify(requirements):null;
    const guard=(policy?' WHERE '+availabilityGuard:'')+(necklaceGuard?' AND NOT EXISTS ('+newerCatalogueVersions+')':'')+(stock?' AND NOT EXISTS ('+stockShortageQuery+')':'');
    const saved=await env.DB.prepare('INSERT OR IGNORE INTO enquiries (id,name,email,service,details,language,design,file_key,file_name,status,notes,created_at,direct_request_key,direct_request_hash) SELECT ?,?,?,?,?,?,?,?,?,?,?,?,?,?'+guard)
      .bind(id,name,email,service,details,language,design,fileKey,fileName,'new','',Date.now(),key||null,fingerprint,...(policy?[policy.revision]:[]),...(necklaceGuard?[JSON.stringify(necklaceGuard.references)]:[]),...(stock?[stock]:[])).run();
    writeResolved=true;
    inserted=!!saved.meta.changes;
    if(!inserted){
      const original=await receipt();
      if(original)return original;
      if(policy&&(await readAvailability(env.DB)).revision!==policy.revision)return unavailableResponse(language,true);
    }
    if(!inserted && necklaceGuard){
      const shortage=stock?await firstStockShortage(env.DB,stock):null;
      return shortage?stockShortageResponse(shortage,language):necklaceChanged(language);
    }
  }
  finally{
    if(!inserted&&fileKey&&(writeResolved||!(await env.DB.prepare('SELECT id FROM enquiries WHERE file_key=?').bind(fileKey).first())))await env.BUCKET.delete(fileKey);
  }
  return Response.json({id},{status:inserted?201:200});
 }catch {return fail(msg('Unable to confirm receipt. Please retry.','تعذّر تأكيد استلام الاستفسار. يُرجى إعادة المحاولة.'),500)}
}
