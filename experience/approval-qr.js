import qrCode from 'qrcode-generator';

const designs={
 blue:{ink:'#0e1c55',accent:'#1015b8',highlight:'#ffeb27',radius:.43,eye:2.25},
 maroon:{ink:'#441328',accent:'#821639',highlight:'#deb671',radius:.36,eye:1.1},
 ink:{ink:'#141414',accent:'#141414',highlight:'#141414',radius:0,eye:0}
};

function rect(ctx,x,y,w,h,r=0){
 if(!r||!ctx.roundRect){ctx.fillRect(x,y,w,h);return}
 ctx.beginPath();ctx.roundRect(x,y,w,h,r);ctx.fill();
}

export async function drawQR(canvas,url,style='blue'){
 const icon=new Image();
 icon.src='/site/brand/dukaan-icon.svg';
 await icon.decode();
 const qr=qrCode(0,'H');
 qr.addData(url,'Byte');
 qr.make();
 const count=qr.getModuleCount(),quiet=5,step=24;
 canvas.width=canvas.height=(count+2*quiet)*step;
 const ctx=canvas.getContext('2d'),design=designs[style];
 ctx.fillStyle='#fff';
 ctx.fillRect(0,0,canvas.width,canvas.height);
 ctx.save();
 ctx.translate(quiet*step,quiet*step);
 ctx.fillStyle=design.ink;
 // Round exposed ends only, preserving the solid timing and alignment marks.
 const dark=(x,y)=>x>=0&&y>=0&&x<count&&y<count&&qr.isDark(y,x);
 for(let y=0;y<count;y++)for(let x=0;x<count;x++){
  if(!dark(x,y)||(x<7&&y<7)||(x>=count-7&&y<7)||(x<7&&y>=count-7))continue;
  const left=dark(x-1,y),right=dark(x+1,y),top=dark(x,y-1),bottom=dark(x,y+1);
  const r=design.radius*step;
  rect(ctx,x*step,y*step,step,step,r&&[left||top?0:r,right||top?0:r,right||bottom?0:r,left||bottom?0:r]);
 }
 for(const [x,y] of [[0,0],[count-7,0],[0,count-7]]){
  for(const i of [0,1,2]){
   ctx.fillStyle=i===1?'#fff':design.accent;
   const side=(7-2*i)*step;
   rect(ctx,(x+i)*step,(y+i)*step,side,side,design.eye*side/7);
  }
 }
 ctx.restore();
 // Center the mark on whole modules and keep a white margin around it.
 const span=(2*Math.floor(count*.09)+1)*step,start=(canvas.width-span)/2;
 ctx.fillStyle='#fff';
 ctx.fillRect(start,start,span,span);
 ctx.drawImage(icon,start+step,start+step,span-2*step,span-2*step);
 return canvas.toDataURL('image/png');
}

// The printed card never includes the customer name, phone, quotation or PIN.
export async function reviewCard(qr,number,expires,style='blue'){
 const logo=new Image();
 logo.src='/site/brand/dukaan-header.svg';
 await Promise.all([logo.decode(),document.fonts.load('600 48px DM'),document.fonts.load('500 48px Arabic','دكان')]);
 const canvas=document.createElement('canvas'),design=designs[style];
 const width=canvas.width=qr.width+192,height=canvas.height=qr.height+876;
 const ctx=canvas.getContext('2d'),center=width/2;
 ctx.fillStyle=design.accent;ctx.fillRect(0,0,width,height);
 ctx.fillStyle='#fff';rect(ctx,42,42,width-84,height-84,60);
 ctx.drawImage(logo,center-170,94,340,206);
 ctx.textAlign='center';
 function label(text,y,size,colour=design.ink,rtl=false){
  ctx.fillStyle=colour;ctx.direction=rtl?'rtl':'ltr';
  ctx.font=rtl?'500 '+size+'px Arabic, sans-serif':'600 '+size+'px DM, sans-serif';
  ctx.fillText(text,center,y,width-280);
 }
 label('Scan to review your design',412,72);
 label('امسح الرمز لمراجعة تصميمك',509,66,design.ink,true);
 ctx.drawImage(qr,96,540);
 ctx.fillStyle=design.highlight;rect(ctx,center-72,height-310,144,14,7);
 label('#'+number,height-196,60,design.accent);
 label('Valid until  ·  '+expires+'  ·  صالح حتى',height-107,43,'#444862');
 return canvas.toDataURL('image/png');
}
