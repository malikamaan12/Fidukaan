import qrCode from 'qrcode-generator';

export async function drawQR(canvas,url){
 const icon=new Image();
 icon.src='/site/brand/dukaan-icon.svg';
 await icon.decode();
 const qr=qrCode(0,'H');
 qr.addData(url,'Byte');
 qr.make();
 const count=qr.getModuleCount(),quiet=5,step=16;
 canvas.width=canvas.height=(count+2*quiet)*step;
 const ctx=canvas.getContext('2d');
 ctx.fillStyle='#fff';
 ctx.fillRect(0,0,canvas.width,canvas.height);
 ctx.fillStyle='#151311';
 for(let y=0;y<count;y++)for(let x=0;x<count;x++){
  if(qr.isDark(y,x))ctx.fillRect((x+quiet)*step,(y+quiet)*step,step,step);
 }
 // Keep a white margin around the favicon. Snap the knockout to complete modules.
 const side=2*Math.floor(count*.09)+1,span=side*step;
 const start=(canvas.width-span)/2;
 ctx.fillStyle='#fff';
 ctx.fillRect(start,start,span,span);
 ctx.drawImage(icon,start+step,start+step,span-2*step,span-2*step);
 return canvas.toDataURL('image/png');
}
