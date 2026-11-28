import {FontUploadError,inspectNecklaceFont} from './necklace-font-file';

export const fontKeyPattern=/^[a-f0-9]{64}$/;
export const fontObjectPath=(key:string)=>'catalogue/necklace-fonts/'+key;
const groups=['latinFont','arabicFont'] as const;
export type NecklaceFontGroup=(typeof groups)[number];
const metadataVersion='1';

export async function storeNecklaceFont(bucket:R2Bucket,file:File,group:NecklaceFontGroup) {
  const bytes=await file.arrayBuffer(),info=inspectNecklaceFont(bytes);
  if(!info[group])throw new FontUploadError('font_script_mismatch');
  const digest=await crypto.subtle.digest('SHA-256',bytes);
  const key=Array.from(new Uint8Array(digest),b=>b.toString(16).padStart(2,'0')).join('');
  // The first immutable write records BOTH scripts, independently of which upload won the race.
  await bucket.put(fontObjectPath(key),bytes,{
    sha256:digest,onlyIf:{etagDoesNotMatch:'*'},httpMetadata:{contentType:info.type},
    customMetadata:{version:metadataVersion,latinFont:info.latinFont?'1':'0',arabicFont:info.arabicFont?'1':'0'}
  });
  return key;
}

export async function verifyNecklaceFonts(bucket:R2Bucket,options:unknown):Promise<boolean> {
  if(options===undefined || options===null)return true;
  if(typeof options!=='object' || Array.isArray(options))return false;
  const keys=new Map<string,Set<NecklaceFontGroup>>();
  for(const group of groups) {
    const records=(options as Record<string,unknown>)[group];
    if(records===undefined)continue;
    if(!records || typeof records!=='object' || Array.isArray(records))return false;
    for(const record of Object.values(records)){
      const key=record?.fontKey;
      if(typeof key!=='string' || !fontKeyPattern.test(key))return false;
      const required=keys.get(key)||new Set<NecklaceFontGroup>();
      required.add(group);keys.set(key,required);
    }
  }
  const checks=await Promise.all(Array.from(keys,async ([key,required])=>{
    const metadata=(await bucket.head(fontObjectPath(key)))?.customMetadata;
    return metadata?.version===metadataVersion && Array.from(required).every(group=>metadata[group]==='1');
  }));
  return checks.every(Boolean);
}
