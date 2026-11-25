const uvDecoded=new WeakMap(),uvVisibleInk=new WeakMap();
function uvImageVisibleAtProofScale(image){
  const ratio=Math.min(1,256/Math.max(image.naturalWidth,image.naturalHeight));
  const sample=uvCanvas(image.naturalWidth*ratio,image.naturalHeight*ratio),ctx=sample.getContext('2d',{willReadFrequently:true});
  ctx.drawImage(image,0,0,sample.width,sample.height);
  const rgba=ctx.getImageData(0,0,sample.width,sample.height).data;
  for(let i=3;i<rgba.length;i+=4)if(rgba[i])return true;
  return false;
}

const uvPlainBlob=canvas=>new Promise((ok,fail)=>canvas.toBlob(b=>b?ok(b):fail(Error('png')),'image/png'));
async function uvReadyFonts(plan){
  if(!document.fonts)return;
  const fonts=[['sans','دكان']];
  if(plan.text)fonts.push([plan.letterPose?.font||'sans',plan.text]);
  for(const l of plan.layers||[])if(l.type==='text'&&l.text)fonts.push([l.font,l.text]);
  await Promise.all(fonts.map(([style,s])=>document.fonts.load('500 32px '+uvTextFont(style,s),s)));
}
function uvFileType(name){return /\.png$/i.test(name)?'image/png':/\.webp$/i.test(name)?'image/webp':'image/jpeg';}
async function uvDecode(file){
  if(!uvDecoded.has(file)){
    uvDecoded.set(file,(async()=>{
      if(!ServiceQuotes.uvRasterName(file.name)||!file.size||file.size>10000000)throw Error('image');
      const bytes=new Uint8Array(await file.arrayBuffer());
      if(!ServiceQuotes.uvImagePixels(bytes,file.name))throw Error('image');
      const img=await uvReadImage(file);
      if(!ServiceQuotes.uvImageMatches(bytes,{fileName:file.name,pixels:[img.naturalWidth,img.naturalHeight]}))throw Error('image');
      uvVisibleInk.set(img,uvImageVisibleAtProofScale(img));
      return img;
    })().catch(e=>{uvDecoded.delete(file);throw e;}));
  }
  return uvDecoded.get(file);
}
async function uvSources(plan,attachment){
  const refs=ServiceQuotes.uvOriginals(plan),files={},images={};
  if(!refs.length)return {files,images};
  if(!attachment)throw Error('image');
  const parts=ServiceQuotes.uvSourceBytes(plan,new Uint8Array(await attachment.arrayBuffer()));
  for(const ref of refs){
    const file=new File([parts[ref.key]],ref.fileName,{type:uvFileType(ref.fileName)});
    const image=await uvDecode(file);files[ref.key]=file;images[ref.key]=image;
  }
  return {files,images};
}
async function uvSourceEntries(plan,files){
  const entries={};
  for(const ref of ServiceQuotes.uvOriginals(plan)){
    const file=files[ref.key];if(!file||file.name!==ref.fileName)throw Error('image');
    entries[ServiceQuotes.uvSourcePath(ref)]=new Uint8Array(await file.arrayBuffer());
  }
  return entries;
}
async function uvAttachment(plan,files){
  const Q=ServiceQuotes,name=Q.uvAttachmentName(plan);
  if(!name)return null;
  if(name!==Q.uvArchiveName){if(files.base?.name!==name)throw Error('image');return files.base;}
  const archive=Q.uvZip(await uvSourceEntries(plan,files));if(archive.length>10000000)throw Error('size');
  return new File([archive],name,{type:'application/zip'});
}
function uvProjectRecord(plan,quantity,product){return {format:'dukaan-uv-project',version:1,quantity,design:plan,...(product?.revision?{listingSku:product.sku}:{})};}
async function uvWriteProject(plan,files,quantity,product){
  const entries=await uvSourceEntries(plan,files);
  entries['project.json']=new TextEncoder().encode(JSON.stringify(uvProjectRecord(plan,quantity,product)));
  return new Blob([ServiceQuotes.uvZip(entries)],{type:'application/zip'});
}
async function uvReadProject(file){
  const Q=ServiceQuotes;if(!file?.size||file.size>10200000)throw Error('project');
  const raw=new Uint8Array(await file.arrayBuffer());
  const entries=Q.uvUnpack(raw,10200000,name=>name==='project.json'||/^originals\/(base|[1-9]\d{0,2})\/[^/\\]+$/.test(name),Q.uvLayerLimit+2);
  if(!entries['project.json']||entries['project.json'].length>18000)throw Error('project');
  const doc=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(entries['project.json']));
  const plan=Q.validUV(doc.design,Q.uvAttachmentName(doc.design));
  if(doc.format!=='dukaan-uv-project'||doc.version!==1||!plan||!Number.isInteger(doc.quantity)||doc.quantity<1||doc.quantity>10000)throw Error('project');
  const refs=Q.uvOriginals(plan);
  if(Object.keys(entries).length!==refs.length+1)throw Error('project');
  const files={},images={};let bytes=0;
  for(const ref of refs){
    const input=entries[Q.uvSourcePath(ref)];if(!input||!Q.uvImageMatches(input,ref)||(bytes+=input.length)>10000000)throw Error('image');
    const source=new File([input],ref.fileName,{type:uvFileType(ref.fileName)}),img=await uvDecode(source);
    if(img.naturalWidth!==ref.pixels[0]||img.naturalHeight!==ref.pixels[1])throw Error('image');
    files[ref.key]=source;images[ref.key]=img;
  }
  if(Q.uvAttachmentName(plan)===Q.uvArchiveName&&Q.uvZip(Object.fromEntries(Object.entries(entries).filter(([k])=>k!=='project.json'))).length>10000000)throw Error('size');
  const listingSku=typeof doc.listingSku==='string'&&/^[A-Za-z0-9][A-Za-z0-9_-]*$/.test(doc.listingSku)?doc.listingSku:null;
  return {plan,qty:doc.quantity,files,images,listingSku};
}
async function uvPaper(plan,quantity,locale,colour,product){
  const Q=ServiceQuotes,i=locale==='ar'?1:0,p=Q.shopItems[plan.sku],area=Q.uvArea(plan);
  const {uvPaperProof}=await import('./interactive/uv-output.js');
  const png=new Uint8Array(await (await uvPlainBlob(colour)).arrayBuffer());
  return uvPaperProof({png,width:area.w,height:area.h,origin:plan.window?Q.uvWindowOrigin(plan):null,locale,title:(product||p).name[i],stock:Q.uvStocks[plan.material][i],finish:Q.uvFinishes[plan.finish][i],reverse:plan.side==='reverse',quantity,wrap:p.method==='round'});
}
async function uvDeliveryFile(action,plan,source,quantity,locale,product){
  const Q=ServiceQuotes;plan=Q.validUV(plan,Q.uvAttachmentName(plan));if(!plan)throw Error('design');await uvReadyFonts(plan);
  const sku=product?.sku||plan.sku;
  if(action==='project')return {blob:await uvWriteProject(plan,source.files,quantity,product),name:sku+'.dukaan-uv.zip'};
  const layers=uvPrintTexture(plan,source,300/25.4),paper=await uvPaper(plan,quantity,locale,layers.colour,product);
  if(action==='paper')return {blob:new Blob([paper],{type:'application/pdf'}),name:'dukaan-'+sku+'-'+locale+'-actual-size.pdf'};
  const area=Q.uvArea(plan),manifest={format:'dukaan-uv-production',version:1,quantity,locale,unit:'mm',area:{width:area.w,height:area.h},ppi:300,blankSize:Q.shopItems[plan.sku].size,originMm:Q.uvWindowOrigin(plan),mirrored:plan.side==='reverse',design:plan,
    ...(product?.revision?{listingSku:sku,productName:product.name}:{}),specification:Q.uvSpecRows(plan,locale),separations:[]};
  const names={flat:'colour',white:'white-underbase',finish:'varnish'};
  const order=['flat',...(plan.white==='off'?[]:['white']),...(plan.finish==='matte'?[]:['finish'])];
  const entries=await uvSourceEntries(plan,source.files);
  for(const key of order){const path='layers/'+names[key]+'.png';entries[path]=new Uint8Array(await (await uvExportLayer(plan,source,key,layers)).arrayBuffer());manifest.separations.push(path);}
  entries['proof-'+locale+'.pdf']=paper;const enc=new TextEncoder();
  entries['job.json']=enc.encode(JSON.stringify(manifest,null,2));entries['project.json']=enc.encode(JSON.stringify(uvProjectRecord(plan,quantity,product)));
  return {blob:new Blob([Q.uvZip(entries)],{type:'application/zip'}),name:'dukaan-'+sku+'-'+locale+'-production.zip'};
}
async function uvScanLayout(plan,source){
  const l=plan.layers?.find(x=>x.type==='qr'),Q=ServiceQuotes,url=l&&Q.qrUrl(l.url);if(!url)return false;
  await uvReadyFonts(plan);const layer=uvPrintTexture(plan,source,300/25.4).colour,area=Q.uvArea(plan),b=Q.uvLayerBox(area,l);
  const n=Math.min(1100,Math.max(150,Math.ceil(b.bw*300/25.4)+8)),m=Math.min(1100,Math.max(150,Math.ceil(b.bh*300/25.4)+8));
  const c=uvCanvas(n,m),ctx=c.getContext('2d');ctx.fillStyle='white';ctx.fillRect(0,0,n,m);
  const u=300/25.4,pad=2;
  ctx.drawImage(layer,(b.cx-b.bw/2)*u-pad,(b.cy-b.bh/2)*u-pad,b.bw*u+pad*2,b.bh*u+pad*2,0,0,n,m);
  const {readUVCode}=await import('./interactive/uv-output.js');return await readUVCode(c)===url;
}


async function uvProofPoster(plan,source,locale,light,turn,product){
  const Q=ServiceQuotes,ar=locale==='ar',i=ar?1:0,scene=uvCanvas(1260,785),renderer=makeUVRenderer();
  renderer.draw(scene,plan,source,{mode:'object',turn,light});renderer.clear();
  const measure=uvCanvas(2,2).getContext('2d'),font='500 25px "UV Arabic", Arial';measure.font=font;
  const lines=[],original=[Q.uvStocks[plan.material][i]+' · '+Q.uvFinishes[plan.finish][i],...Q.uvSpecRows(plan,locale).slice(1).map(([k,v])=>k+' · '+v)];
  for(const paragraph of original){
    let line='';for(const ch of paragraph){if(line&&measure.measureText(line+ch).width>1200){lines.push(line);line='';}line+=ch;}lines.push(line);
  }
  const out=uvCanvas(1360,Math.max(1450,1055+lines.length*36)),ctx=out.getContext('2d'),x=ar?1290:70;
  ctx.fillStyle='#f5f3ed';ctx.fillRect(0,0,out.width,out.height);ctx.direction=ar?'rtl':'ltr';ctx.textAlign=ar?'right':'left';ctx.fillStyle='#18254a';
  ctx.font='600 44px "UV Arabic", Arial';ctx.fillText((ar?'دكان':'Dukaan')+' · '+(product||Q.shopItems[plan.sku]).name[i],x,75,1220);ctx.drawImage(scene,50,110);
  ctx.font=font;lines.forEach((s,j)=>ctx.fillText(s,x,950+j*36));
  ctx.font='500 23px "UV Arabic", Arial';ctx.fillText(ar?'معاينة رقمية · يراجع الاستوديو العيّنة قبل الإنتاج':'Digital proof · studio sample review before production',x,out.height-40);
  return {blob:await uvPlainBlob(out),name:'dukaan-'+(product?.sku||plan.sku)+'-'+locale+'-proof.png'};
}
