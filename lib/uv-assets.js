import {zipSync,unzipSync} from 'fflate';
import {artworkMatches} from './uv-file.js';
import {uvOriginals,uvAttachmentName,uvArchiveName} from './uv-layout.js';

export const uvSourcePath=ref=>'originals/'+ref.key+'/'+ref.fileName;
export const uvZip=entries=>zipSync(entries,{level:0,mtime:new Date(2000,0,1)});
export function uvUnpack(bytes,limit,accept,maxCount){
  if(!(bytes instanceof Uint8Array)||bytes.length>limit||bytes.length<22)throw Error('archive');
  let count=0,total=0;const names=new Set();
  const contents=unzipSync(bytes,{filter:f=>{
    if(++count>maxCount||!accept(f.name)||names.has(f.name)||f.compression!==0||f.size!==f.originalSize||(total+=f.originalSize)>limit)throw Error('archive');
    names.add(f.name);return true;
  }});
  if(!count)throw Error('archive');
  return contents;
}
export function uvSourceBytes(plan,bytes){
  const refs=uvOriginals(plan),name=uvAttachmentName(plan);
  if(!name||!(bytes instanceof Uint8Array)||!bytes.length||bytes.length>10000000)throw Error('artwork');
  const out={};
  if(name===uvArchiveName){
    const paths=new Set(refs.map(uvSourcePath));
    const contents=uvUnpack(bytes,10000000,x=>paths.has(x),refs.length);
    for(const ref of refs){const value=contents[uvSourcePath(ref)];if(!value)throw Error('artwork');out[ref.key]=value;}
  }else out.base=bytes;
  for(const ref of refs){const part=out[ref.key];if(!artworkMatches(part,ref))throw Error('artwork');}
  return out;
}
export function uvMatchesOriginals(bytes,plan){
  try{uvSourceBytes(plan,new Uint8Array(bytes));return true;}catch{return false;}
}

