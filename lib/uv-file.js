// Read only the intrinsic raster dimensions. The untouched file is retained for the studio.
export function artworkPixels(buffer,name){
  const bytes=buffer instanceof Uint8Array?buffer:new Uint8Array(buffer), v=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);
  const str=(at,n)=>String.fromCharCode(...bytes.subarray(at,at+n));
  if(bytes.length<24)return null;
  let size;
  if(/\.png$/i.test(name)&&v.getUint32(0)===0x89504e47&&v.getUint32(4)===0x0d0a1a0a&&str(12,4)==='IHDR')size=[v.getUint32(16),v.getUint32(20)];
  else if(/\.webp$/i.test(name)&&str(0,4)==='RIFF'&&str(8,4)==='WEBP'){
    const kind=str(12,4),le24=at=>bytes[at]+bytes[at+1]*256+bytes[at+2]*65536;
    if(kind==='VP8X'&&bytes.length>=30)size=[le24(24)+1,le24(27)+1];
    else if(kind==='VP8L'&&bytes.length>=25&&bytes[20]===47){const packed=v.getUint32(21,true);size=[(packed&16383)+1,((packed>>>14)&16383)+1];}
    else if(kind==='VP8 '&&bytes.length>=30&&str(23,3)==='\x9d\x01\x2a')size=[v.getUint16(26,true)&16383,v.getUint16(28,true)&16383];
  }else if(/\.jpe?g$/i.test(name)&&v.getUint16(0)===65496){
    for(let i=2;i+4<bytes.length;){
      if(bytes[i++]!==255)break;
      while(bytes[i]===255)i++;const marker=bytes[i++];if(marker===217||marker===218||i+2>bytes.length)break;
      const length=v.getUint16(i);if(length<2||i+length>bytes.length)break;
      if([192,193,194,195,197,198,199,201,202,203,205,206,207].includes(marker)&&length>=7){size=[v.getUint16(i+5),v.getUint16(i+3)];break;}
      i+=length;
    }
  }
  return size&&size.every(n=>n>0&&n<=16000)&&size[0]*size[1]<=40000000?size:null;
}
export function artworkMatches(bytes,plan){
  const size=artworkPixels(bytes,plan.fileName), p=plan.pixels;
  return !!size&&((size[0]===p[0]&&size[1]===p[1])||(size[0]===p[1]&&size[1]===p[0]));
}
