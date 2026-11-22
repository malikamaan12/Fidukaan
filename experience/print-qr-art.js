import qrcode from 'qrcode-generator';
import { qrMargin, qrRelief } from '../lib/print-qr.js';

const cache=new Map();
export function qrSymbol(url){
  if(!cache.has(url)){
    const code=qrcode(0,'M');code.addData(url,'Byte');code.make();
    const n=code.getModuleCount(),rows=[];
    for(let y=0;y<n;y++){
      const runs=[];
      for(let x=0;x<n;x++)if(code.isDark(y,x)){
        const start=x;while(x+1<n&&code.isDark(y,x+1))x++;
        runs.push([start+qrMargin,x+1+qrMargin]);
      }
      rows.push(runs);
    }
    if(cache.size>=6)cache.delete(cache.keys().next().value);
    cache.set(url,{n,total:n+2*qrMargin,rows});
  }
  return cache.get(url);
}

// Each horizontal ink run is relief in the same watertight shell as the tag.
// Narrow transitions join common ink and separate diagonally touching corners.
// Finder patterns stay solid while adjacent rows form a manifold printable surface.
const gutter=.035;
function commonRuns(a,b){
  const runs=[];let i=0,j=0;
  while(i<a.length&&j<b.length){
    const left=Math.max(a[i][0],b[j][0]),right=Math.min(a[i][1],b[j][1]);
    if(left<right)runs.push([left,right]);
    if(a[i][1]<b[j][1])i++;else j++;
  }
  return runs;
}
export function qrBands(rows){
  const bands=[];
  for(let r=0;r<rows.length;r++){
    const top=r+qrMargin+gutter,bottom=r+qrMargin+1-gutter;
    bands.push({top,bottom,runs:rows[r]});
    if(r+1<rows.length)bands.push({top:bottom,bottom:bottom+2*gutter,runs:commonRuns(rows[r],rows[r+1])});
  }
  return bands;
}
export function qrPatch(face,box,base,side,triangle){
  const {total,rows}=qrSymbol(face.qr.url),pitch=box.width/total,back=side==='back',sign=back?-1:1;
  const depth=face.lettering==='raised'?qrRelief:-qrRelief;
  function point(x,y,z){return [box.x+(x-total/2)*pitch,sign*(box.y+(total/2-y)*pitch),base+sign*z];}
  function cap(loop,z){
    const centre=loop.reduce((p,v)=>[p[0]+v[0]/loop.length,p[1]+v[1]/loop.length],[0,0]),c=point(...centre,z);
    // All cap outlines below run clockwise as seen on the upright face.
    for(let i=0;i<loop.length;i++)triangle(c,point(...loop[(i+1)%loop.length],z),point(...loop[i],z));
  }
  function wall(a,b){
    const a0=point(...a,0),b0=point(...b,0),a1=point(...a,depth),b1=point(...b,depth);
    triangle(a0,b0,b1);triangle(a0,b1,a1);
  }
  const lo=qrMargin-1,hi=total-lo,strips=[];
  function strip(top,bottom,ink=[]){
    const spans=[];let x=lo;
    for(const [left,right] of ink){if(x<left)spans.push([x,left,false]);spans.push([left,right,true]);x=right;}
    if(x<hi)spans.push([x,hi,false]);
    strips.push({top,bottom,spans,edges:[...spans.map(v=>v[0]),hi]});
  }
  strip(lo,qrMargin+gutter);
  for(const band of qrBands(rows))strip(band.top,band.bottom,band.runs);
  strip(qrMargin+rows.length-gutter,hi);
  for(let i=0;i<strips.length;i++){
    const {top,bottom,spans}=strips[i];
    for(const [left,right,ink] of spans){
      const between=v=>v>left&&v<right;
      const north=(strips[i-1]?.edges||[]).filter(between),south=(strips[i+1]?.edges||[]).filter(between);
      cap([[left,top],...north.map(x=>[x,top]),[right,top],[right,bottom],...south.reverse().map(x=>[x,bottom]),[left,bottom]],ink?depth:0);
      if(ink){
        wall([left,top],[left,bottom]);wall([right,bottom],[right,top]);
        for(const [neighbour,v,north] of [[strips[i-1],top,true],[strips[i+1],bottom,false]]){
          for(const [l,r,dark] of neighbour?.spans||[]){
            const a=Math.max(left,l),b=Math.min(right,r);
            if(!dark&&b>a)wall([north?b:a,v],[north?a:b,v]);
          }
        }
      }
    }
  }
  const heights=[lo,...strips.map(s=>s.bottom)];
  cap([[0,0],[total,0],[hi,lo],[lo,lo]],0);
  cap([[hi,lo],[total,0],[total,total],[hi,hi],...heights.slice(1,-1).reverse().map(y=>[hi,y])],0);
  cap([[lo,hi],[hi,hi],[total,total],[0,total]],0);
  cap([[0,0],[lo,lo],...heights.slice(1,-1).map(y=>[lo,y]),[lo,hi],[0,total]],0);
}
export function drawQrPlacement(ctx,qr,box){
  const {rows,total}=qrSymbol(qr.url),pitch=box.width/total,left=box.x-box.width/2,top=box.y+box.width/2;
  ctx.fillStyle='#fff';ctx.fillRect(left,top-box.width,box.width,box.width);
  ctx.fillStyle='#15171a';
  for(const band of qrBands(rows))for(const [a,b] of band.runs){
    ctx.fillRect(left+a*pitch,top-band.bottom*pitch,(b-a)*pitch,(band.bottom-band.top)*pitch);
  }
}
