import {Buffer} from 'node:buffer';
import {brotliDecompressSync,inflateSync} from 'node:zlib';

export const fontFileLimit=2*1024*1024;
const expandedLimit=4*1024*1024;
export class FontUploadError extends Error {
  constructor(public code:'invalid_font'|'font_script_mismatch'|'font_too_large'|'invalid_field') {super(code);}
}
function check(value:unknown):asserts value {
  if(!value)throw new FontUploadError('invalid_font');
}
function boundSize(n:number) {
  if(n>expandedLimit)throw new FontUploadError('font_too_large');
}
const woffTags=[
  'cmap','head','hhea','hmtx','maxp','name','OS/2','post','cvt ','fpgm','glyf','loca','prep','CFF ','VORG','EBDT',
  'EBLC','gasp','hdmx','kern','LTSH','PCLT','VDMX','vhea','vmtx','BASE','GDEF','GPOS','GSUB','EBSC','JSTF','MATH',
  'CBDT','CBLC','COLR','CPAL','SVG ','sbix','acnt','avar','bdat','bloc','bsln','cvar','fdsc','feat','fmtx','fvar',
  'gvar','hsty','just','lcar','mort','morx','opbd','prop','trak','Zapf','Silf','Glat','Gloc','Feat','Sill'
];
const ttf=0x00010000,otf=0x4f54544f,woff=0x774f4646,woff2=0x774f4632;
const align4=(length:number)=>Math.ceil(length/4)*4;
type DirectoryEntry={tag:string,offset:number,length:number,stored:number,transform:boolean,checksum?:number};
type FontTable={bytes:Buffer,transform:boolean};

// All referenced tables must fit, without overlap, before any decompressor sees bytes.
function checkBlocks(blocks:{offset:number,length:number}[],start:number,bytes:Buffer,packed:boolean) {
  let cursor=start;
  function padding(until:number) {
    check(until-cursor<=3);
    while(cursor<until)check(bytes[cursor++]===0);
  }
  for(const block of blocks.filter(b=>b.length).sort((a,b)=>a.offset-b.offset)) {
    check(block.offset>=cursor && block.offset%4===0 && block.length<=bytes.length-block.offset);
    if(packed)padding(block.offset);
    cursor=block.offset+block.length;
  }
  if(packed)padding(bytes.length);
}
function tableChecksum(bytes:Buffer,tag:string) {
  let sum=0;
  for(let i=0;i<bytes.length;i+=4) {
    if(tag==='head' && i===8)continue;
    if(i+4<=bytes.length)sum+=bytes.readUInt32BE(i);
    else for(let j=0;i+j<bytes.length;j++)sum+=bytes[i+j]*2**(24-j*8);
  }
  return sum>>>0;
}
function readContainer(bytes:Buffer) {
  const signature=bytes.readUInt32BE(0),packed=signature===woff || signature===woff2;
  const flavor=packed?bytes.readUInt32BE(4):signature;
  check(flavor===ttf || flavor===otf);
  const count=bytes.readUInt16BE(packed?12:4);
  check(count>=8 && count<=96);
  const directory:DirectoryEntry[]=[],seen=new Set<string>();
  const extra:{offset:number,length:number}[]=[];
  let cursor=packed?(signature===woff?44:48):12,decompressed=0,sfntSize=12+16*count;
  if(packed) {
    check(bytes.readUInt32BE(8)===bytes.length && bytes.readUInt16BE(14)===0);
    boundSize(bytes.readUInt32BE(16));
    const meta=signature===woff?24:28;
    const metaOriginal=bytes.readUInt32BE(meta+8);
    boundSize(metaOriginal);
    for(const index of [meta,meta+12]) {
      const offset=bytes.readUInt32BE(index),length=bytes.readUInt32BE(index+4);
      check(Boolean(offset)===Boolean(length));
      if(length)extra.push({offset,length});
    }
    check(Boolean(metaOriginal)===Boolean(bytes.readUInt32BE(meta)));
  }
  function base128() {
    let n=0;
    for(let i=0;i<5;i++) {
      const b=bytes.readUInt8(cursor++);
      check(!(i===0 && b===128) && n<=0x01ffffff);
      n=n*128+(b&127);
      if(b<128)return n;
    }
    throw new FontUploadError('invalid_font');
  }
  for(let i=0;i<count;i++) {
    let tag:string,length:number,offset:number,stored:number,transform=false,checksum:number|undefined;
    if(signature===woff2) {
      const flags=bytes.readUInt8(cursor++),index=flags&63,version=flags>>>6;
      if(index===63){tag=bytes.toString('latin1',cursor,cursor+4);cursor+=4;}
      else tag=woffTags[index];
      length=base128();
      if(tag==='glyf'||tag==='loca'){check(version===0||version===3);transform=version===0;}
      else {check(version===0 || (tag==='hmtx'&&version===1));transform=version===1;}
      stored=transform?base128():length;
      if(tag==='loca'&&transform)check(stored===0);
      offset=decompressed;
    } else {
      tag=bytes.toString('latin1',cursor,cursor+4);
      if(signature===woff) {
        offset=bytes.readUInt32BE(cursor+4);stored=bytes.readUInt32BE(cursor+8);
        length=bytes.readUInt32BE(cursor+12);checksum=bytes.readUInt32BE(cursor+16);cursor+=20;
        check(stored<=length);
      } else {
        checksum=bytes.readUInt32BE(cursor+4);offset=bytes.readUInt32BE(cursor+8);
        length=bytes.readUInt32BE(cursor+12);stored=length;cursor+=16;
      }
    }
    check(/^[\x20-\x7e]{4}$/.test(tag) && !seen.has(tag));
    seen.add(tag);decompressed+=stored;sfntSize+=align4(length);
    boundSize(decompressed);boundSize(sfntSize);
    directory.push({tag,length,offset,stored,transform,checksum});
  }
  let source=bytes;
  if(signature===woff2) {
    const compressedSize=bytes.readUInt32BE(20);
    check(decompressed>0 && compressedSize>0 && compressedSize<=bytes.length-cursor);
    checkBlocks(extra,cursor+compressedSize,bytes,true);
    // workerd's decoder needs room for its working buffer even for small, valid web fonts.
    source=brotliDecompressSync(bytes.subarray(cursor,cursor+compressedSize),{maxOutputLength:expandedLimit});
    check(source.length===decompressed);
  } else {
    if(signature===woff)check(bytes.readUInt32BE(16)===sfntSize);
    checkBlocks([...extra,...directory.map(d=>({offset:d.offset,length:d.stored}))],cursor,bytes,packed);
  }
  const tables=new Map<string,FontTable>();
  for(const item of directory) {
    let contents=source.subarray(item.offset,item.offset+item.stored);
    if(signature===woff && item.stored!==item.length) {
      check(item.stored>0);
      contents=inflateSync(contents,{maxOutputLength:expandedLimit});
      check(contents.length===item.length);
    }
    if(item.checksum!==undefined)check(tableChecksum(contents,item.tag)===item.checksum);
    tables.set(item.tag,{bytes:contents,transform:item.transform});
  }
  const type=signature===woff2?'font/woff2':signature===woff?'font/woff':flavor===otf?'font/otf':'font/ttf';
  return {tables,type,flavor};
}

function componentList(data:Buffer,start:number,n:number) {
  let pos=start,flags=0;
  const children:number[]=[];
  do {
    flags=data.readUInt16BE(pos);
    const id=data.readUInt16BE(pos+2);
    check(id<n && children.length<64);
    children.push(id);
    pos+=4+(flags&1?4:2)+(flags&8?2:flags&64?4:flags&128?8:0);
    check(pos<=data.length);
  } while(flags&32);
  return {children,pos,instructions:Boolean(flags&256)};
}

// Walk the compact outline records directly. Never execute hints or recursively expand contours.
function trueTypeOutlines(glyf:FontTable,loca:FontTable,n:number,format:number) {
  const data=glyf.bytes,points=new Int32Array(n),components=new Map<number,number[]>();
  check(glyf.transform===loca.transform && (format===0||format===1));
  if(glyf.transform) {
    check(data.readUInt16BE(0)===0 && data.readUInt16BE(2)<=1 && data.readUInt16BE(4)===n && data.readUInt16BE(6)===format);
    let pos=36;
    const streams:Buffer[]=[];
    for(let i=0;i<7;i++){
      const size=data.readUInt32BE(8+i*4);
      check(size<=data.length-pos);
      streams.push(data.subarray(pos,pos+size));pos+=size;
    }
    const [contours,counts,flags,deltas,composites,bboxes,hints]=streams;
    check(pos+((data.readUInt16BE(2)&1)?Math.ceil(n/8):0)===data.length && contours.length===n*2);
    const bitmap=4*Math.ceil(n/32);
    check(bboxes.length>=bitmap);
    let countPos=0,flagPos=0,deltaPos=0,compPos=0,bboxBytes=bitmap,hintBytes=0;
    function uint255(stream:Buffer,offset:number) {
      const code=stream.readUInt8(offset);
      if(code<=252)return {value:code,next:offset+1};
      if(code===253)return {value:stream.readUInt16BE(offset+1),next:offset+3};
      return {value:stream.readUInt8(offset+1)+(code===255?253:506),next:offset+2};
    }
    for(let id=0;id<n;id++) {
      const k=contours.readInt16BE(id*2);
      check(k>=-1 && k<=512);
      const hasBox=Boolean(bboxes[id>>>3]&(128>>(id&7)));
      if(hasBox)bboxBytes+=8;
      let hasHints=false;
      if(k===-1) {
        check(hasBox);
        const item=componentList(composites,compPos,n);compPos=item.pos;
        components.set(id,item.children);hasHints=item.instructions;
      } else if(k>0) {
        for(let j=0;j<k;j++) {
          const item=uint255(counts,countPos);countPos=item.next;
          check(item.value>0);points[id]+=item.value;
        }
        check(points[id]<=8192 && flagPos+points[id]<=flags.length);
        for(let j=0;j<points[id];j++) {
          const flag=flags[flagPos++]&127;
          deltaPos+=flag<84?1:flag<120?2:flag<124?3:4;
        }
        hasHints=true;
      }
      if(hasHints){const item=uint255(deltas,deltaPos);deltaPos=item.next;hintBytes+=item.value;}
    }
    check(flagPos===flags.length && countPos===counts.length && deltaPos===deltas.length &&
      compPos===composites.length && bboxBytes===bboxes.length && hintBytes===hints.length);
  } else {
    const stride=format===0?2:4;
    check(loca.bytes.length===(n+1)*stride);
    const offset=(i:number)=>stride===2?2*loca.bytes.readUInt16BE(i*2):loca.bytes.readUInt32BE(i*4);
    for(let id=0;id<n;id++) {
      const start=offset(id),end=offset(id+1);
      check(start<=end && end<=data.length);
      if(start===end)continue;
      const glyph=data.subarray(start,end),k=glyph.readInt16BE(0);
      check(glyph.length>=10 && k>=-1 && k<=512);
      if(k===-1){
        const item=componentList(glyph,10,n);
        components.set(id,item.children);
        if(item.instructions)check(item.pos+2+glyph.readUInt16BE(item.pos)<=glyph.length);
      } else if(k>0){
        let pos=10,last=-1;
        for(let j=0;j<k;j++){const endPoint=glyph.readUInt16BE(pos);pos+=2;check(endPoint>last);last=endPoint;}
        points[id]=last+1;check(points[id]<=8192);
        pos+=2+glyph.readUInt16BE(pos);
        let passed=0,coords=0;
        while(passed<points[id]){
          const flag=glyph.readUInt8(pos++),repeat=flag&8?1+glyph.readUInt8(pos++):1;
          passed+=repeat;coords+=repeat*((flag&2?1:flag&16?0:2)+(flag&4?1:flag&32?0:2));
        }
        check(passed===points[id] && pos+coords<=glyph.length);
      }
    }
  }
  const visited=new Uint8Array(n),depths=new Uint8Array(n);
  function resolve(id:number,depth:number) {
    check(depth<=16 && visited[id]!==1);
    if(visited[id]===2)return;
    visited[id]=1;
    for(const child of components.get(id)||[]) {
      resolve(child,depth+1);
      points[id]+=points[child];depths[id]=Math.max(depths[id],depths[child]+1);
      check(points[id]<=16384 && depths[id]<=16);
    }
    visited[id]=2;
  }
  for(const id of components.keys())resolve(id,0);
  return points;
}

// A CFF INDEX has one-based offsets and a terminal offset. CFF2 uses a four-byte count.
function cffIndex(data:Buffer,pos:number,v2=false) {
  const n=v2?data.readUInt32BE(pos):data.readUInt16BE(pos);
  pos+=v2?4:2;check(n<=32768);
  const offsets:number[]=[];
  if(n) {
    const width=data.readUInt8(pos++);check(width>=1 && width<=4 && pos+(n+1)*width<=data.length);
    let previous=1;
    for(let i=0;i<=n;i++,pos+=width) {
      const value=data.readUIntBE(pos,width);
      check(i===0?value===1:value>=previous);
      offsets.push(value-1);previous=value;
    }
  }
  const end=pos+(offsets[n]||0);
  check(end<=data.length);
  return {n,end,record:(i:number)=>data.subarray(pos+offsets[i],pos+offsets[i+1])};
}
function cffOutlines(data:Buffer,n:number,v2:boolean) {
  check(data.readUInt8(0)===(v2?2:1) && data.readUInt8(2)>=(v2?5:4));
  let dict:Buffer;
  if(v2) {
    const start=data[2],end=start+data.readUInt16BE(3);
    check(end<=data.length);dict=data.subarray(start,end);cffIndex(data,end,true);
  } else {
    const names=cffIndex(data,data[2]),tops=cffIndex(data,names.end);
    check(names.n===1 && tops.n===1);
    dict=tops.record(0);cffIndex(data,cffIndex(data,tops.end).end);
  }
  let operand=NaN,strings=0;
  for(let i=0;i<dict.length;) {
    const b=dict.readUInt8(i++);
    if(b===28){operand=dict.readInt16BE(i);i+=2;}
    else if(b===29){operand=dict.readInt32BE(i);i+=4;}
    else if(b===30) {
      let digit:number;
      do {digit=dict.readUInt8(i++);}while((digit&15)!==15 && (digit>>>4)!==15);
      operand=NaN;
    } else if(b>=32 && b<=246)operand=b-139;
    else if(b>=247 && b<=254){const extra=dict.readUInt8(i++);operand=b<251?(b-247)*256+extra+108:-(b-251)*256-extra-108;}
    else {
      if(b===17){check(Number.isInteger(operand) && operand>0);strings=operand;}
      if(b===12)dict.readUInt8(i++);
      operand=NaN;
    }
  }
  check(strings>0);
  const index=cffIndex(data,strings,v2);check(index.n===n);
  const outlines=new Int32Array(n);
  for(let i=0;i<n;i++) {
    const bytes=index.record(i);check(bytes.length<=65535);
    outlines[i]=v2?bytes.length:Number(bytes.length>1 || (bytes.length===1 && bytes[0]!==14));
  }
  return outlines;
}

function unicodeMap(cmap:Buffer,n:number) {
  check(cmap.readUInt16BE(0)===0);
  const records=cmap.readUInt16BE(2);check(records>0 && records<=128 && 4+8*records<=cmap.length);
  let best=0,position=0;
  for(let i=0;i<records;i++) {
    const at=4+8*i,platform=cmap.readUInt16BE(at),encoding=cmap.readUInt16BE(at+2),offset=cmap.readUInt32BE(at+4);
    const format=cmap.readUInt16BE(offset);
    if(platform!==0 && !(platform===3 && (encoding===1||encoding===10)))continue;
    const score=format===12?3:format===4?2:format===13?1:0;
    if(score>best){best=score;position=offset;}
  }
  check(best>0);
  const sub=cmap.subarray(position);
  if(best===2){
    const length=sub.readUInt16BE(2),segments=sub.readUInt16BE(6)/2;
    check(Number.isInteger(segments) && segments>0 && segments<=8192 && 16+8*segments<=length && length<=sub.length);
    const starts=16+2*segments,deltas=starts+2*segments,ranges=deltas+2*segments;
    let previous=-1;
    for(let i=0;i<segments;i++){
      const start=sub.readUInt16BE(starts+2*i),end=sub.readUInt16BE(14+2*i),range=sub.readUInt16BE(ranges+i*2);
      check(start>previous && start<=end && (!range || (range%2===0 && ranges+2*i+range+2*(end-start+1)<=length)));
      previous=end;
    }
    check(previous===65535);
    return (code:number)=>{
      for(let i=0;i<segments;i++){
        if(sub.readUInt16BE(14+i*2)<code)continue;
        const start=sub.readUInt16BE(starts+i*2);if(code<start)return 0;
        const delta=sub.readInt16BE(deltas+i*2),range=sub.readUInt16BE(ranges+i*2);
        const raw=range?sub.readUInt16BE(ranges+i*2+range+2*(code-start)):code;
        const id=raw?(raw+delta)&65535:0;check(id<n);return id;
      }
      return 0;
    };
  }
  const size=sub.readUInt32BE(4),groups=sub.readUInt32BE(12);
  check(size<=sub.length && groups>0 && groups<=32768 && 16+12*groups<=size);
  let previous=-1;
  for(let i=0;i<groups;i++){
    const at=16+12*i,first=sub.readUInt32BE(at),last=sub.readUInt32BE(at+4),glyph=sub.readUInt32BE(at+8);
    check(first>previous && first<=last && last<=0x10ffff && glyph+(best===3?last-first:0)<n);previous=last;
  }
  return (code:number)=>{
    let low=0,high=groups-1;
    while(low<=high){
      const i=(low+high)>>>1,at=16+i*12,first=sub.readUInt32BE(at),last=sub.readUInt32BE(at+4);
      if(code<first)high=i-1;
      else if(code>last)low=i+1;
      else return sub.readUInt32BE(at+8)+(best===3?code-first:0);
    }
    return 0;
  };
}

// Check joining features are actually referenced from the Arabic/default language system.
function arabicJoining(table:Buffer|undefined) {
  if(!table)return false;
  check(table.readUInt16BE(0)===1);
  const scripts=table.readUInt16BE(4),features=table.readUInt16BE(6),lookups=table.readUInt16BE(8);
  const scriptCount=table.readUInt16BE(scripts),featureCount=table.readUInt16BE(features),lookupCount=table.readUInt16BE(lookups);
  check(scriptCount<=256 && featureCount<=4096 && lookupCount<=4096 &&
    scripts+2+6*scriptCount<=table.length && features+2+6*featureCount<=table.length && lookups+2+2*lookupCount<=table.length);
  const joining=new Set<number>();
  for(let i=0;i<featureCount;i++){
    const pos=features+2+i*6,tag=table.toString('latin1',pos,pos+4),offset=features+table.readUInt16BE(pos+4);
    const count=table.readUInt16BE(offset+2);
    check(offset+4+2*count<=table.length);
    if(['init','medi','fina','rlig'].includes(tag) && count){
      const lookup=table.readUInt16BE(offset+4);check(lookup<lookupCount);
      const def=lookups+table.readUInt16BE(lookups+2+2*lookup);
      check(table.readUInt16BE(def)>0 && table.readUInt16BE(def+4)>0);
      joining.add(i);
    }
  }
  for(let i=0;i<scriptCount;i++){
    const pos=scripts+2+i*6,tag=table.toString('latin1',pos,pos+4);
    if(tag!=='arab'&&tag!=='DFLT')continue;
    const script=scripts+table.readUInt16BE(pos+4),lang=table.readUInt16BE(script),systems=table.readUInt16BE(script+2);
    check(systems<=256 && script+4+6*systems<=table.length);
    for(let j=-1;j<systems;j++){
      const offset=j<0?lang:table.readUInt16BE(script+4+j*6+4);
      if(!offset)continue;
      const sys=script+offset,required=table.readUInt16BE(sys+2),count=table.readUInt16BE(sys+4);
      check(count<=featureCount && sys+6+2*count<=table.length);
      if(joining.has(required))return true;
      for(let k=0;k<count;k++)if(joining.has(table.readUInt16BE(sys+6+2*k)))return true;
    }
  }
  return false;
}

export function inspectNecklaceFont(bytes:ArrayBuffer) {
  if(bytes.byteLength>fontFileLimit)throw new FontUploadError('font_too_large');
  try {
    const {tables,type,flavor}=readContainer(Buffer.from(bytes));
    const get=(tag:string)=>{const table=tables.get(tag);check(table);return table;};
    const head=get('head').bytes,maxp=get('maxp').bytes,n=maxp.readUInt16BE(4);
    check(head.length>=54 && head.readUInt32BE(12)===0x5f0f3cf5 &&
      head.readUInt16BE(18)>=16 && head.readUInt16BE(18)<=16384 && n>1 && n<=8192);
    const name=get('name').bytes,count=name.readUInt16BE(2),start=name.readUInt16BE(4);
    check(count>0 && count<=4096 && start>=6+12*count && start<=name.length);
    let named=false;
    for(let i=0;i<count;i++){
      const at=6+i*12,id=name.readUInt16BE(at+6),length=name.readUInt16BE(at+8),offset=name.readUInt16BE(at+10);
      check(start+offset+length<=name.length);if((id===1||id===16)&&length)named=true;
    }
    check(named && get('OS/2').bytes.length>=78 && get('post').bytes.length>=32);
    const metrics=get('hhea').bytes.readUInt16BE(34),hmtx=get('hmtx');
    check(metrics>0 && metrics<=n);
    if(hmtx.transform){
      const flags=hmtx.bytes.readUInt8(0);
      check(flags>=1 && flags<=3 && hmtx.bytes.length===1+metrics*2+((flags&1)?0:metrics*2)+((flags&2)?0:(n-metrics)*2));
    }else check(hmtx.bytes.length>=metrics*4+(n-metrics)*2);
    let outlines:Int32Array;
    if(flavor===ttf){
      check(maxp.length>=32 && maxp.readUInt32BE(0)===0x10000 && !tables.has('CFF ') && !tables.has('CFF2'));
      outlines=trueTypeOutlines(get('glyf'),get('loca'),n,head.readInt16BE(50));
    }else{
      check(maxp.readUInt32BE(0)===0x5000 && !tables.has('glyf') && (tables.has('CFF ')!==tables.has('CFF2')));
      const v2=tables.has('CFF2');outlines=cffOutlines(get(v2?'CFF2':'CFF ').bytes,n,v2);
    }
    const glyph=unicodeMap(get('cmap').bytes,n);
    const covered=(text:string,minUnique:number)=>{
      const ids=Array.from(text,c=>glyph(c.codePointAt(0)!));
      return ids.every(id=>id>0 && outlines[id]>0) && new Set(ids).size>=minUnique;
    };
    const latinFont=covered('ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz',26);
    const joining=arabicJoining(tables.get('GSUB')?.bytes);
    const arabicFont=joining && covered('ابتثجحخدذرزسشصضطظعغفقكلمنهويءآأؤإئةى',26);
    return {type,latinFont,arabicFont};
  } catch(error) {
    if(error instanceof FontUploadError)throw error;
    throw new FontUploadError('invalid_font');
  }
}
