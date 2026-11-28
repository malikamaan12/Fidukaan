import {ChainAssetError,chainModelLimit,readNecklaceChainMesh} from './necklace-chain-file.js';
import {necklaceOptionLimit} from './necklace-custom.js';
import {chainStyles} from './necklace-options.js';
import {artworkPixels} from './uv-file.js';

export const chainPhotoLimit=5*1024*1024;
export type ChainAssetKind='photo'|'model';
export const chainAssetKey=/^[a-f0-9]{64}$/;
export const chainAssetPath=(kind:ChainAssetKind,key:string)=>'catalogue/necklace-chains/'+kind+'/'+key;
const version='1';
function invalidPhoto():never {throw new ChainAssetError('invalid_photo');}
const knownTypes={photo:['image/png','image/jpeg','image/webp'],model:['model/gltf-binary','model/stl']};
export function knownChainType(kind:ChainAssetKind,type:string|undefined):type is string {
  return Boolean(type&&knownTypes[kind].includes(type));
}

const crcTable=Uint32Array.from({length:256},(_,i)=>{
  let c=i;for(let bit=0;bit<8;bit++)c=(c>>>1)^((c&1)?0xedb88320:0);return c>>>0;
});
function pngData(view:DataView,bytes:Uint8Array) {
  const length=bytes.length;
  if(length<45||view.getUint32(8)!==13||view.getUint32(12)!==0x49484452)invalidPhoto();
  const depth=bytes[24],colour=bytes[25];
  const depths:Record<number,number[]>={0:[1,2,4,8,16],2:[8,16],3:[1,2,4,8],4:[8,16],6:[8,16]};
  if(!depths[colour]?.includes(depth)||bytes[26]||bytes[27]||bytes[28]>1)invalidPhoto();
  let idat=0,palette=false,ended=false;
  for(let p=8;p<length;){
    if(p+12>length)invalidPhoto();
    const size=view.getUint32(p),tag=view.getUint32(p+4),end=p+8+size;
    if(end+4>length)invalidPhoto();
    let crc=0xffffffff;
    for(let i=p+4;i<end;i++)crc=(crc>>>8)^crcTable[(crc^bytes[i])&255];
    if(((crc^0xffffffff)>>>0)!==view.getUint32(end))invalidPhoto();
    if(tag===0x49484452 && p!==8)invalidPhoto();
    if(tag===0x504c5445){if(!size||size>768||size%3||idat||palette)invalidPhoto();palette=true;}
    if(tag===0x49444154)idat+=size;
    if(tag===0x49454e44){if(size||end+4!==length)invalidPhoto();ended=true;}
    p=end+4;
  }
  if(!idat||!ended||(colour===3&&!palette))invalidPhoto();
}
function jpegData(bytes:Uint8Array,view:DataView) {
  let p=2,scan=false,entropy=false;
  while(p<bytes.length){
    if(bytes[p++]!==255)invalidPhoto();
    while(bytes[p]===255)p++;
    const marker=bytes[p++];
    if(marker===217){if(p===bytes.length&&scan&&entropy)return;invalidPhoto();}
    if(p+2>bytes.length||marker===0||marker===216||(marker>=208&&marker<=215))invalidPhoto();
    const size=view.getUint16(p);
    if(size<2||p+size>bytes.length)invalidPhoto();
    p+=size;
    if(marker!==218)continue;
    if(size<8)invalidPhoto();scan=true;
    while(p<bytes.length){
      if(bytes[p]!==255){entropy=true;p++;continue;}
      const start=p++;
      while(bytes[p]===255)p++;
      if(bytes[p]===0||(bytes[p]>=208&&bytes[p]<=215)){entropy=true;p++;continue;}
      p=start;break;
    }
  }
  invalidPhoto();
}
function webpData(bytes:Uint8Array,view:DataView,width:number,height:number) {
  if(view.getUint32(4,true)+8!==bytes.length)invalidPhoto();
  let image=false;
  for(let p=12;p<bytes.length;){
    if(p+8>bytes.length)invalidPhoto();
    const tag=view.getUint32(p),n=view.getUint32(p+4,true),s=p+8;
    if(s+n+(n&1)>bytes.length)invalidPhoto();
    if(tag===0x56503820){
      if(image||n<=10||(bytes[s]&1)||bytes[s+3]!==157||bytes[s+4]!==1||bytes[s+5]!==42||
         (view.getUint16(s+6,true)&16383)!==width||(view.getUint16(s+8,true)&16383)!==height)invalidPhoto();
      image=true;
    }else if(tag===0x5650384c){
      if(image||n<=5||bytes[s]!==47)invalidPhoto();
      const packed=view.getUint32(s+1,true);
      if(packed>>>29||(packed&16383)+1!==width||((packed>>>14)&16383)+1!==height)invalidPhoto();
      image=true;
    }else if(tag===0x56503858 && (p!==12||n!==10))invalidPhoto();
    p=s+n+(n&1);
  }
  if(!image)invalidPhoto();
}
function photoInfo(buffer:ArrayBuffer) {
  const bytes=new Uint8Array(buffer),view=new DataView(buffer);
  if(bytes.length<24)invalidPhoto();
  const magic=view.getUint32(0);
  const ext=magic===0x89504e47?'png':view.getUint16(0)===0xffd8?'jpeg':magic===0x52494646?'webp':'';
  if(!ext)invalidPhoto();
  const size=artworkPixels(bytes,'chain.'+ext);
  if(!size||size[0]*size[1]>20000000)invalidPhoto();
  if(ext==='png')pngData(view,bytes);
  else if(ext==='jpeg')jpegData(bytes,view);
  else webpData(bytes,view,size[0],size[1]);
  return {type:'image/'+ext,details:{pixels:size.join('x')}};
}

export async function storeNecklaceChainAsset(bucket:R2Bucket,file:File,kind:ChainAssetKind) {
  if(file.size>(kind==='photo'?chainPhotoLimit:chainModelLimit))throw new ChainAssetError('asset_too_large');
  const bytes=await file.arrayBuffer();
  let type:string,details:Record<string,string>;
  if(kind==='photo')({type,details}=photoInfo(bytes));
  else{
    const mesh=readNecklaceChainMesh(bytes);
    type=mesh.format==='glb'?'model/gltf-binary':'model/stl';details={triangles:String(mesh.triangles)};
  }
  const digest=await crypto.subtle.digest('SHA-256',bytes);
  const key=Array.from(new Uint8Array(digest),b=>b.toString(16).padStart(2,'0')).join('');
  await bucket.put(chainAssetPath(kind,key),bytes,{
    sha256:digest,onlyIf:{etagDoesNotMatch:'*'},httpMetadata:{contentType:type},customMetadata:{version,kind,...details}
  });
  return key;
}

export async function verifyNecklaceChainAssets(bucket:R2Bucket,options:unknown):Promise<boolean> {
  if(options===undefined||options===null)return true;
  if(typeof options!=='object'||Array.isArray(options))return false;
  const records=(options as Record<string,unknown>).chainStyle;
  if(records===undefined)return true;
  if(!records||typeof records!=='object'||Array.isArray(records)||Object.keys(records).filter(code=>!Object.hasOwn(chainStyles,code)).length>necklaceOptionLimit)return false;
  const assets=new Map<string,ChainAssetKind>();
  for(const record of Object.values(records)){
    if(!record||typeof record!=='object'||Array.isArray(record))return false;
    for(const kind of ['photo','model'] as const){
      const id=record[kind+'Key'];
      if(id===undefined)continue;
      if(typeof id!=='string'||!chainAssetKey.test(id))return false;
      assets.set(chainAssetPath(kind,id),kind);
    }
  }
  const checks=await Promise.all(Array.from(assets,async ([path,kind])=>{
    const obj=await bucket.head(path);
    return obj?.customMetadata?.version===version&&obj.customMetadata.kind===kind&&knownChainType(kind,obj.httpMetadata?.contentType);
  }));
  return checks.every(Boolean);
}
