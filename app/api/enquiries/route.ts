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
const fail=(error:string,status=400)=>Response.json({error},{status});
const necklaceChanged=(language:string)=>Response.json({reason:'necklace_price_changed',
  error:language==='ar'?'تغيّر سعر القلادة أو توفّرها. راجع التقدير المحدّث قبل إرسال الطلب.':'Necklace pricing or availability changed. Review the updated estimate before submitting.'},{status:409});
export async function POST(request:Request){
 try {
  if(Number(request.headers.get('content-length')||0)>21_000_000)return fail('File too large',413);
  const data=await request.formData();
  const val=(key:string,max:number)=>String(data.get(key)||'').trim().slice(0,max);
  const name=val('name',150),email=val('email',254),service=val('service',100),details=val('details',5000),language=val('language',2);
  if(service!=='storefront'&&!isProduction(service)){
   const message=language==='ar'?'يستقبل دكان طلبات الهدايا والمجوهرات والديكور والطباعة.':'Dukaan takes enquiries for gifts, jewellery, decor and printing.';
   return fail(message,hasService(service)?410:400);
  }
  let design=String(data.get('design')||'').trim();
  if(design.length>(service==='storefront'?432000:12000))return fail('Project details are too long.');
  let selection;
  try {selection=design ? JSON.parse(design) : null;} catch {return fail('Invalid project details.');}
  const file=data.get('file');
  const fileName=file instanceof File && file.size?attachmentName(file.name):null;
  if (file instanceof File && file.size) {
   if(file.size>10_000_000)return fail('File too large',413);
   const studioArchive=service==='uv-printing'&&fileName===uvArchiveName&&uvAttachmentName(selection?.quoteScope?.uvPlan)===fileName;
   if(!fileName || (!studioArchive&&!/\.(stl|obj|glb|png|jpg|jpeg|webp|pdf)$/i.test(fileName)))return fail('Unsupported file type');
  }
  let catalogue:CatalogueGuard|undefined;
  if(service==='storefront') {
    if(!env.DB||!env.BUCKET)return fail('Storage is not available',503);
    const lines=selection?.quoteScope?.lines;
    if(Array.isArray(lines) && lines.length>0 && lines.length<=shopBagLimit) {
      try{catalogue=await resolveShopSubmission(env.DB,lines);}
      catch(error){
        if(error instanceof CatalogueError)return Response.json({error:language==='ar'?'راجع المنتجات في سلّتك.':'Check the products in your bag.',field:'lines',reason:error.code},{status:error.status});
        throw error;
      }
    }
  }
  let necklaceGuard:CatalogueGuard|undefined,necklaceProduct:ReturnType<typeof catalogueSnapshot>=null;
  if(service==='gifts' && selection?.quoteScope?.item==='name-necklace') {
    if(!env.DB)return fail('Storage is not available',503);
    const revision=selection.necklaceRevision??0;
    const line={sku:'name-necklace',product:{sku:'name-necklace',revision}};
    try{necklaceGuard=await resolveShopSubmission(env.DB,[line]);}
    catch(error){if(error instanceof CatalogueError)return necklaceChanged(language);throw error;}
    if(necklaceGuard.stale.length)return necklaceChanged(language);
    if(line.product)necklaceProduct=catalogueSnapshot(line.product,'name-necklace');
  }
  const result=intakeDesign(service,selection,language,qatarDate(),fileName||'',necklaceProduct?.necklaceOptions);
  if(!result.design)return Response.json({error:result.error,field:result.field,reason:result.reason},{status:400});
  if(necklaceProduct)Object.assign(result.design,{necklaceProduct:selectedNecklaceProduct(necklaceProduct,result.design.quoteScope)});
  design=JSON.stringify(result.design);
  if(!name||!email||!/^\S+@\S+\.\S+$/.test(email))return fail('Please complete the required fields.');
  if(!env.DB||!env.BUCKET)return fail('Storage is not available',503);
  if(service==='storefront' && catalogue)return saveShopEnquiry(env.DB,env.BUCKET,data,design,name,email,language==='ar'?'ar':'en',details,catalogue);
  let qrFile:ArrayBuffer|undefined;
  if(service==='uv-printing'&&uvAttachmentName(selection?.quoteScope?.uvPlan)){
    if(!(file instanceof File))return fail('Missing artwork.');
    qrFile=await file.arrayBuffer();
    if(!uvMatchesOriginals(qrFile,selection.quoteScope.uvPlan))return fail('Check the artwork file and dimensions.');
  }
  if(service==='3d-printing'){
   const plan=JSON.parse(design).quoteScope?.printPlan;
   if(plan?.qrScans){
    if(!(file instanceof File))return fail('Missing key tag STL.');
    const {scanQrFace,sourceStlVertices}=await import('../../../lib/print-qr-proof');
    qrFile=await file.arrayBuffer();
    const points=sourceStlVertices(qrFile);
    const material=selection.quoteScope.material;
    for(const side of Object.keys(plan.qrScans)){
     if(!points||!(await scanQrFace(points,plan.shape,side,plan.scale,material)).url){
      return Response.json({field:'printPlan',reason:'qrScan',error:language==='ar'?'أعد فحص الرمز في مصمّم الميدالية.':'Retest the QR code in the key tag builder.'},{status:400});
     }
    }
   }
  }
  const retryKey=service==='uv-printing'&&selection?.quoteScope?.uvPlan?String(data.get('requestKey')||''):'';
  if(retryKey&&!/^[a-f0-9-]{36}$/.test(retryKey))return fail('Invalid enquiry reference');
  const id=retryKey?await enquiryId(retryKey,name,email,details,design,qrFile?[await artworkHash(qrFile)]:[]):crypto.randomUUID();
  if(retryKey&&await env.DB.prepare('SELECT id FROM enquiries WHERE id=?').bind(id).first())return Response.json({id});
  let fileKey:string|null=null;
  if(file instanceof File && file.size){
   fileKey=`enquiries/${crypto.randomUUID()}`;await env.BUCKET.put(fileKey,qrFile??await file.arrayBuffer(),{httpMetadata:{contentType:'application/octet-stream'}});
  }
  let inserted=false;
  try {
    const requirements=necklaceGuard?chainQuoteDesigns({service,scope:result.design.quoteScope,necklaceProduct}).map(({sku,key,quantity})=>({sku,key,quantity})):[];
    const stock=requirements.length?JSON.stringify(requirements):null;
    const guard=(necklaceGuard?' WHERE NOT EXISTS ('+newerCatalogueVersions+')':'')+(stock?' AND NOT EXISTS ('+stockShortageQuery+')':'');
    const saved=await env.DB.prepare('INSERT OR IGNORE INTO enquiries (id,name,email,service,details,language,design,file_key,file_name,status,notes,created_at) SELECT ?,?,?,?,?,?,?,?,?,?,?,?'+guard)
      .bind(id,name,email,service,details,language==='ar'?'ar':'en',design,fileKey,fileName,'new','',Date.now(),...(necklaceGuard?[JSON.stringify(necklaceGuard.references)]:[]),...(stock?[stock]:[])).run();
    inserted=!!saved.meta.changes;
    if(!inserted && necklaceGuard){
      const shortage=stock?await firstStockShortage(env.DB,stock):null;
      return shortage?stockShortageResponse(shortage,language):necklaceChanged(language);
    }
  }
  finally{if(!inserted&&fileKey)await env.BUCKET.delete(fileKey);}
  return Response.json({id},{status:inserted?201:200});
 }catch {return fail('Unable to save the enquiry. Please try again.',500)}
}
