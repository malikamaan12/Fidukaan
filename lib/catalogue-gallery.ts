import {CatalogueError,type Product} from './catalogue-store';
import {cataloguePhotoPrefix,photoKey} from './shop-product';
import {shopImage} from './shop-catalogue';
import {artworkPixels} from './uv-file';
import {bundledCatalogueImage} from './catalogue-print.js';

export const photoLimit=5*1024*1024;
export async function photoType(file:File) {
  if(file.size>photoLimit)throw new CatalogueError('photo_too_large',413,'photo');
  const bytes=await file.arrayBuffer(), pixels=artworkPixels(bytes,file.name);
  if(!pixels || pixels[0]*pixels[1]>20000000)throw new CatalogueError('invalid_photo',400,'photo');
  const view=new DataView(bytes),n=bytes.byteLength;
  let type='';
  if(/\.png$/i.test(file.name)){
    // An IHDR on its own is not a displayable product photo.
    let idat=false;
    for(let i=8;i+12<=n;){
      const length=view.getUint32(i),tag=view.getUint32(i+4);
      if(length>n-i-12)break;
      if(tag===0x49444154 && length>0)idat=true;
      if(tag===0x49454e44 && length===0 && idat && i+12===n){type='image/png';break;}
      i+=length+12;
    }
  } else if(/\.jpe?g$/i.test(file.name) && view.getUint16(n-2)===0xffd9)type='image/jpeg';
  else if(/\.webp$/i.test(file.name) && view.getUint32(4,true)+8===n)type='image/webp';
  if(!type)throw new CatalogueError('invalid_photo',400,'photo');
  return type;
}

type Upload = {key:string; file:File; type:string};
function invalidGallery():never {throw new CatalogueError('invalid_gallery',400,'gallery');}

export async function prepareGallery(product:Product,prior:Product|undefined,slots:unknown,files:File[],cover:File|null,remove:boolean) {
  const fallback=shopImage(product.template);
  if(files.length>4 || (Array.isArray(slots) && slots.length>4))throw new CatalogueError('gallery_limit',400,'gallery');
  if((slots!==undefined && (cover||remove)) || (slots===undefined && files.length) || (cover&&remove))invalidGallery();
  const uploads:Upload[]=(cover?[cover]:files).map(file=>({
    file,key:(crypto.randomUUID()+crypto.randomUUID()).replace(/-/g,''),type:''
  }));
  let gallery:string[];
  if(slots!==undefined) {
    if(!Array.isArray(slots)||slots.length===0)invalidGallery();
    const referenced=new Set<number>();
    gallery=slots.map(slot=>{
      if(slot==='template')return fallback;
      if(typeof slot==='string' && (photoKey(slot)||bundledCatalogueImage(slot)) && prior?.gallery.includes(slot))return slot;
      if(!slot || typeof slot!=='object' || Array.isArray(slot) || Object.keys(slot).length!==1)invalidGallery();
      const i=slot.upload;
      if(!Number.isInteger(i)||i<0||i>=uploads.length || referenced.has(i))invalidGallery();
      referenced.add(i);
      return cataloguePhotoPrefix+uploads[i].key;
    });
    if(referenced.size!==uploads.length||new Set(gallery).size!==gallery.length)invalidGallery();
  } else {
    gallery=[...product.gallery];
    if(cover)gallery[0]=cataloguePhotoPrefix+uploads[0].key;
    if(remove)gallery=[...new Set([fallback,...gallery.slice(1)])];
  }
  // Validate every selected file before the first object write.
  for(const upload of uploads)upload.type=await photoType(upload.file);
  return {gallery,uploads};
}
