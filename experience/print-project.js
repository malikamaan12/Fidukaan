import { restorePrintShape, unitMM, printAxes, printProfiles, printSupports } from '../lib/print-plan.js';
import { printGaps } from '../lib/print-layout.js';
import { productionFields } from '../lib/production-quotes.js';

const encoder=new TextEncoder(), decoder=new TextDecoder('utf-8',{fatal:true});
const signature='DUKAAN3D\n', headerSize=signature.length+4, metadataLimit=600000, modelLimit=10000000;
function readSettings(data, source) {
  if (!data || !Object.hasOwn(printProfiles,data.material)) throw Error('project');
  const fields=productionFields('3d-printing');
  if (!Object.hasOwn(fields.item.options,data.item) || !['raw','sanded','painted'].includes(data.finish) ||
      !Object.hasOwn(fields.previewColour.options,data.colour) || !Object.hasOwn(printAxes,data.axis) ||
      !Object.hasOwn(printSupports,data.support) || !printProfiles[data.material].layers.includes(data.layer) ||
      !(data.material==='resin' ? data.infill===100 : [15,30,60,100].includes(data.infill)) ||
      !Number.isFinite(data.scale) || data.scale<1 || data.scale>500 ||
      !Number.isInteger(data.quantity) || data.quantity<1 || data.quantity>100000 ||
      !printGaps.includes(data.plateGap) || typeof data.designNote!=='string' || data.designNote.length>1200 ||
      !Object.hasOwn(unitMM,data.units) || (source ? /\.glb$/i.test(source)!==(data.units==='m') : data.units!=='mm')) throw Error('project');
  return Object.fromEntries(['material','finish','colour','axis','support','layer','infill','scale','quantity','item','units','plateGap','designNote'].map(key=>[key,data[key]]));
}
function validName(name) {
  return typeof name==='string' && name.length<=255 && !/[/\\\x00-\x1f\x7f]/.test(name) && /\.(stl|obj|glb)$/i.test(name);
}
export function makePrintProject({mode,shape,side,settings,file}) {
  if (mode!=='design' && mode!=='upload') throw Error('project');
  if (mode==='upload' && (!file?.size || file.size>modelLimit || !validName(file.name))) throw Error('project');
  const scene=mode==='design'?{shape,side}:{name:file.name};
  const meta=encoder.encode(JSON.stringify({version:1,mode,...scene,settings:readSettings(settings,scene.name)}));
  if(meta.length>metadataLimit)throw Error('project');
  const header=new Uint8Array(headerSize);header.set(encoder.encode(signature));
  new DataView(header.buffer).setUint32(signature.length,meta.length,true);
  return new Blob([header,meta,...(mode==='upload'?[file]:[])],{type:'application/octet-stream'});
}
export async function readPrintProject(blob) {
  if(blob.size<headerSize || blob.size>headerSize+metadataLimit+modelLimit)throw Error('project');
  const header=await blob.slice(0,headerSize).arrayBuffer();
  if(decoder.decode(new Uint8Array(header,0,signature.length))!==signature)throw Error('project');
  const length=new DataView(header).getUint32(signature.length,true),end=headerSize+length;
  if(!length || length>metadataLimit || end>blob.size)throw Error('project');
  const meta=JSON.parse(decoder.decode(await blob.slice(headerSize,end).arrayBuffer()));
  if(meta?.version!==1 || !['design','upload'].includes(meta.mode))throw Error('project');
  const settings=readSettings(meta.settings,meta.mode==='upload'?meta.name:null);
  if(meta.mode==='design') {
    const shape=restorePrintShape(meta.shape);
    if(end!==blob.size || !shape || (meta.shape.logo && !shape.logo) || (meta.shape.back?.logo && !shape.back?.logo))throw Error('project');
    return {mode:'design',shape,settings,side:shape.kind==='keytag' && meta.side==='back'?'back':'front'};
  }
  if(!validName(meta.name) || blob.size<=end || blob.size-end>modelLimit)throw Error('project');
  return {mode:'upload',file:new File([blob.slice(end)],meta.name,{type:'application/octet-stream'}),settings,side:'front'};
}
