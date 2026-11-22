export { scanQrFace, qrRaster, qrPanel } from '../lib/print-qr-proof.js';
import { shapeName, necklaceFont } from './name-outline.js';
import { logoProfile } from './print-logo-art.js';
import { designTriangles, inspectTriangles, binarySTL } from './print-geometry.js';
export { readLogoArtwork, drawLogoPlacement } from './print-logo-art.js';
export { preparePrintVertices, binarySTL } from './print-geometry.js';
export { printStage } from './print-stage.js';

const textProfiles=new Map();
async function letteringProfile(value){
  const name=value?.trim();
  if(!name)return null;
  if(textProfiles.has(name))return textProfiles.get(name);
  await document.fonts?.load('160px '+necklaceFont,name);
  const outline=shapeName(document.createElement('canvas'),name);
  if(!outline)throw Error('lettering');
  if(textProfiles.size>=6)textProfiles.delete(textProfiles.keys().next().value);
  textProfiles.set(name,outline);return outline;
}
export async function buildDesign(shape){
  const [frontText,backText]=await Promise.all([letteringProfile(shape.text),letteringProfile(shape.back?.text)]);
  const frontLogo=shape.logo?logoProfile(shape.logo):null,backLogo=shape.back?.logo?logoProfile(shape.back.logo):null;
  const vertices=designTriangles(shape,frontText,frontLogo,{text:backText,logo:backLogo});
  return {vertices,mesh:inspectTriangles(vertices),letterProfile:frontText,backLetterProfile:backText};
}
export async function inspectFile(file,signal) {
  const bytes=await file.arrayBuffer();
  signal.throwIfAborted();
  return new Promise((resolve,reject)=>{
    const worker=new Worker(new URL('./print-worker.js',import.meta.url),{type:'module'});
    function done(){worker.terminate();signal.removeEventListener('abort',abort);}
    function abort(){done();reject(new DOMException('Cancelled','AbortError'));}
    signal.addEventListener('abort',abort,{once:true});
    worker.onmessage=({data})=>{done();if(data.error)reject(Error(data.error));else resolve(data);};
    worker.onerror=()=>{done();reject(Error('mesh'));};worker.postMessage({name:file.name,bytes},[bytes]);
  });
}

export function downloadPrintSTL(points,name){
  const url=URL.createObjectURL(new Blob([binarySTL(points)],{type:'application/octet-stream'}));
  const link=document.createElement('a');link.href=url;link.download=name.replace(/\.[^.]+$/,'')+'-print-mm.stl';
  document.body.append(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(url),30000);
}
