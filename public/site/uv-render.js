const uvCanvas=(w,h)=>Object.assign(document.createElement('canvas'),{width:Math.max(1,Math.round(w)),height:Math.max(1,Math.round(h))});
async function uvReadImage(blob) {
  if(!blob||!blob.size||blob.size>10000000)throw Error('size');
  const url=URL.createObjectURL(blob),image=new Image();
  try{image.src=url;await image.decode();if(!image.naturalWidth||image.naturalWidth*image.naturalHeight>40000000||Math.max(image.naturalWidth,image.naturalHeight)>16000)throw Error('size');return image;}finally{URL.revokeObjectURL(url);}
}
function uvMotif(ctx,design){
  ctx.save();ctx.beginPath();ctx.roundRect(-.5,-.5,1,1,.034);ctx.clip();
  if(design==='arches'){
    ctx.fillStyle='#ff826b';ctx.fillRect(-.5,-.5,1,1);
    for(let row=0;row<2;row++)for(let col=0;col<3;col++){
      const x=-.5+col/3,y=-.5+row/2;
      for(let j=0;j<4;j++){const r=.158-j*.034;
        ctx.fillStyle=['#173cb7','#f8edba','#ff7964','#273dbe'][j];ctx.beginPath();ctx.arc(x+.166,y+.252,r,Math.PI,2*Math.PI);ctx.lineTo(x+.166+r,y+.5);ctx.lineTo(x+.166-r,y+.5);ctx.fill();}
    }
  }else if(design==='sun'){
    ctx.fillStyle='#ead8a6';ctx.fillRect(-.5,-.5,1,1);ctx.fillStyle='#f45c50';ctx.beginPath();ctx.arc(.13,-.15,.22,0,Math.PI*2);ctx.fill();
    for(let j=0;j<4;j++){ctx.fillStyle=['#dfa64e','#ff7862','#1637a6','#18255d'][j];ctx.beginPath();ctx.moveTo(-.55,-.04+j*.13);ctx.bezierCurveTo(-.18,-.38+j*.14,.1,.15+j*.13,.55,-.16+j*.1);ctx.lineTo(.55,.6);ctx.lineTo(-.55,.6);ctx.fill();}
  }else{
    ctx.fillStyle='#1839bd';ctx.fillRect(-.5,-.5,1,1);
    const colors=['#a6eeed','#ff847e','#f4f66e'];
    for(let n=0;n<21;n++){ctx.strokeStyle=colors[Math.floor(n/7)];ctx.lineWidth=.009;ctx.beginPath();const y=-.65+n*.066;
      ctx.moveTo(-.62,y);ctx.bezierCurveTo(-.24,y+.55,-.12,y-.35,.17,y+.03);ctx.bezierCurveTo(.35,y+.25,.45,y+.14,.6,y-.13);ctx.stroke();}
  }
  ctx.restore();
}
const uvInkColour={ink:'#131c37',white:'#fffdf5',blue:'#184bda',coral:'#fb695e'};
const uvImageFor=(source,key)=>source?.images?source.images[key]:(key==='base'?source:null);
function uvTextFont(style,text){
  if(style==='script')return /[\u0600-\u06ff]/.test(text)?'"UV Ruqaa", "UV Arabic", serif':'"UV Script", Georgia, cursive';
  return style==='serif'?'Georgia, "UV Ruqaa", serif':'"UV Arabic", Arial, sans-serif';
}
function uvBaseTextBox(plan){
  const a=ServiceQuotes.uvArea(plan),ratio=Math.max(.9,Math.min(45,Array.from(plan.text||'').length*.62));
  const pose=plan.letterPose,angle=pose?.angle||0,max=ServiceQuotes.uvFitBox(a.w,a.h,ratio,100,50,50,angle);
  const size=Math.min(94,100*(a.h*plan.textSize/100)/max.height);
  const b=ServiceQuotes.uvFitBox(a.w,a.h,ratio,size,pose?.x??50,pose?.y??50,angle);
  if(!pose)b.cy=a.h*({upper:.22,centre:.5,lower:.78}[plan.textRow]);
  return b;
}
function uvFlatRect(w,h,area){
  const k=Math.min(w*.84/area.w,h*.79/area.h),width=k*area.w,height=k*area.h;
  return {x:(w-width)/2,y:(h-height)/2,width,height,k};
}
function uvPrintTexture(plan,source,resolution){
  const Q=ServiceQuotes;plan=Q.validUV(plan,Q.uvAttachmentName(plan))||plan;
  const area=Q.uvArea(plan),u=resolution||640/Math.max(area.w,area.h);
  const W=Math.max(1,Math.round(area.w*u)),H=Math.max(1,Math.round(area.h*u));
  const colour=uvCanvas(W,H),mask=uvCanvas(W,H),white=uvCanvas(W,H),scratch=uvCanvas(W,H);
  const cc=colour.getContext('2d'),mc=mask.getContext('2d'),wc=white.getContext('2d'),c=scratch.getContext('2d');
  function composite(group,coat,paint){
    c.clearRect(0,0,W,H);c.save();paint(c);c.restore();cc.drawImage(scratch,0,0);
    const process=(ctx,covered)=>{ctx.globalCompositeOperation=covered?'source-over':'destination-out';ctx.drawImage(scratch,0,0);};
    process(wc,plan.white==='under'||plan.white===group);
    process(mc,plan.finish!=='matte'&&coat&&(plan.target==='both'||plan.target===group));
  }
  function position(ctx,b){ctx.translate(b.cx*u,b.cy*u);ctx.rotate(b.angle);}
  function lettering(ctx,text,ink,style,b,hex){
    if(!text)return;
    position(ctx,b);ctx.direction=/[\u0600-\u06ff]/.test(text)?'rtl':'ltr';ctx.textAlign='center';ctx.textBaseline='middle';
    ctx.font='500 '+Math.max(1,b.height*u)+'px '+uvTextFont(style,text);ctx.fillStyle=hex||uvInkColour[ink];ctx.fillText(text,0,0,b.width*u);
  }
  if(plan.art!=='none')composite('art',true,ctx=>{
    const b=Q.uvPlacement(plan);position(ctx,b);ctx.scale(b.width*u,b.height*u);
    if(plan.art==='upload'){const img=uvImageFor(source,'base');if(img)ctx.drawImage(img,-.5,-.5,1,1);}
    else uvMotif(ctx,plan.art);
  });
  if(plan.text)composite('text',true,ctx=>{
    const b=uvBaseTextBox(plan);
    // Preserve the original font, fit and preset positions on previously submitted designs.
    if(!plan.letterPose){
      ctx.direction=/[\u0600-\u06ff]/.test(plan.text)?'rtl':'ltr';ctx.textAlign='center';ctx.textBaseline='middle';
      ctx.font='600 '+Math.max(4,H*plan.textSize/100)+'px "UV Arabic", Arial, sans-serif';ctx.fillStyle=plan.inkHex||uvInkColour[plan.ink];ctx.fillText(plan.text,W/2,b.cy*u,W*.94);
    }else lettering(ctx,plan.text,plan.ink,plan.letterPose.font,b,plan.inkHex);
  });
  for(const l of plan.layers||[]){
    const b=Q.uvLayerBox(area,l);composite(l.type==='text'?'text':'art',l.coat,ctx=>{
      if(l.type==='text'){lettering(ctx,l.text,l.ink,l.font,b,l.inkHex);return;}
      position(ctx,b);
      if(l.type==='image'){const img=uvImageFor(source,String(l.id));if(img)ctx.drawImage(img,-b.width*u/2,-b.height*u/2,b.width*u,b.height*u);return;}
      const url=Q.qrUrl(l.url);if(!url)return;
      const qr=Q.uvQrSymbol(url),size=b.width*u,pitch=size/qr.total;
      ctx.translate(-size/2,-size/2);ctx.fillStyle='#fff';ctx.fillRect(0,0,size,size);
      ctx.fillStyle='#101928';qr.rows.forEach((row,y)=>row.forEach(([x,end])=>ctx.fillRect(x*pitch,(y+4)*pitch,(end-x)*pitch,pitch+.012)));
    });
  }
  for(const ctx of [mc,wc]){ctx.globalCompositeOperation='source-in';ctx.fillStyle='#fff';ctx.fillRect(0,0,W,H);}
  return {colour,mask,white,W,H};
}
function makeUVRenderer(){
  let identity='',bitmap=null,texture=null;
  function surface(plan,image,view){
    const k=JSON.stringify(plan);
    if(k!==identity||image!==bitmap){texture=uvPrintTexture(plan,image);identity=k;bitmap=image;}
    const {W,H,colour,mask,white}=texture,out=uvCanvas(W,H),c=out.getContext('2d');
    if(view.mode==='flat')return colour;
    if(view.mode==='white'||view.mode==='finish'){
      c.fillStyle='#202a40';c.fillRect(0,0,W,H);c.drawImage(view.mode==='white'?white:mask,0,0);return out;
    }
    const light=(view.light??30)*Math.PI/180;
    if(plan.finish==='raised'&&plan.side!=='reverse'){
      const height={fine:1.3,medium:2.8,bold:4.6}[plan.relief]*W/480;
      c.shadowColor='rgba(26,16,48,.75)';c.shadowBlur=height*1.1;c.shadowOffsetX=Math.cos(light)*height;c.shadowOffsetY=Math.sin(light)*height+height*.35;
      c.drawImage(mask,0,0);c.shadowColor='transparent';
    }
    c.drawImage(white,0,0);c.globalAlpha=plan.white==='under'?1:.76;c.drawImage(colour,0,0);c.globalAlpha=1;
    if(plan.finish!=='matte'){
      const glint=uvCanvas(W,H),g=glint.getContext('2d');g.drawImage(mask,0,0);
      g.globalCompositeOperation='source-in';
      const focus=W*(.5+.42*Math.cos(light)),dx=Math.cos(light)*W*.47,dy=Math.sin(light)*H*.55;
      const grad=g.createLinearGradient(focus-dx,H*.5-dy,focus+dx,H*.5+dy);
      [[0,0],[.34,.015],[.46,.18],[.5,.57],[.57,.10],[.76,.01],[1,.04]].forEach(([x,alpha])=>grad.addColorStop(x,'rgba(255,255,255,'+alpha+')'));
      g.fillStyle=grad;g.fillRect(0,0,W,H);c.drawImage(glint,0,0);
      if(plan.finish==='raised'){
        const edge=uvCanvas(W,H),e=edge.getContext('2d');e.drawImage(mask,0,0);e.globalCompositeOperation='destination-out';
        const h={fine:1,medium:2,bold:3.5}[plan.relief];e.drawImage(mask,Math.cos(light)*h,Math.sin(light)*h);c.globalAlpha=plan.side==='reverse'?.18:.62;c.drawImage(edge,0,0);c.globalAlpha=1;
      }
    }
    return out;
  }
  function draw(canvas,plan,image,options={}){
    const view={mode:'object',light:35,turn:0,...options},c=canvas.getContext('2d'),W=canvas.width,H=canvas.height,p=ServiceQuotes.shopItems[plan.sku],picture=surface(plan,image,view);
    c.save();c.resetTransform();c.clearRect(0,0,W,H);
    const bg=c.createLinearGradient(0,0,W,H);bg.addColorStop(0,'#c5cee5');bg.addColorStop(.55,'#e4e5ed');bg.addColorStop(1,'#afbace');c.fillStyle=bg;c.fillRect(0,0,W,H);
    if(['flat','white','finish'].includes(view.mode)){
      const {x,y,width:w,height:h}=uvFlatRect(W,H,ServiceQuotes.uvArea(plan));
      c.fillStyle='#f8f9fc';c.fillRect(x,y,w,h);
      if(view.mode==='flat'){c.fillStyle='#e4e7ed';c.save();c.beginPath();c.rect(x,y,w,h);c.clip();for(let yy=0;yy<h;yy+=16)for(let xx=0;xx<w;xx+=16)if((xx/16+yy/16)%2===0)c.fillRect(x+xx,y+yy,16,16);c.restore();}
      c.drawImage(picture,x,y,w,h);c.strokeStyle='#677693';c.strokeRect(x,y,w,h);c.restore();return;
    }
    const macro=view.mode==='macro',zoom=macro?1.7:1;
    c.translate(W/2,H*.51);c.scale(zoom,zoom);
    const light=(view.light??30)*Math.PI/180,area=ServiceQuotes.uvArea(plan),[ww,hh]=p.size;
    if(p.shape==='cylinder'){
      const h=H*.73,w=h*ww/hh,r=w/2,top=-h/2,bottom=h/2,lip=w*.115,x=-r;
      c.save();c.shadowColor='#536078';c.shadowBlur=W*.032;c.shadowOffsetY=H*.035;c.fillStyle='#707d89';c.beginPath();c.ellipse(4,bottom+3,r*.97,lip,0,0,Math.PI*2);c.fill();c.restore();
      const path=new Path2D();path.moveTo(x,top);path.bezierCurveTo(x,top-lip,r,top-lip,r,top);path.lineTo(r,bottom);path.bezierCurveTo(r,bottom+lip,x,bottom+lip,x,bottom);path.closePath();c.save();c.clip(path);
      c.fillStyle='#e8e6da';c.fillRect(x,top-lip,w,h+2*lip);
      const yaw=view.turn*Math.PI/180,wrap=area.w/(Math.PI*ww),ph=h*area.h/hh;
      for(let col=0;col<Math.ceil(w);col++){
        const a=Math.asin(Math.max(-1,Math.min(1,(col+.5-r)/r))),fraction=((a/(2*Math.PI)+yaw/(2*Math.PI)+.5)%1+1)%1;
        const px=(fraction-(1-wrap)/2)/wrap;
        if(px<0||px>=1)continue;
        const yShift=Math.cos(a)*lip*.5,source=Math.min(picture.width-1,px*picture.width);
        c.drawImage(picture,source,0,Math.min(picture.width-source,Math.max(1,picture.width/(w*Math.PI*Math.max(.12,Math.cos(a))))),picture.height,x+col,-ph/2+yShift,1.25,ph);
      }
      const steel=c.createLinearGradient(x,0,r,0);[[0,'#242b3b99'],[.13,'#44526548'],[.34,'#ffffff61'],[.55,'#ffffff08'],[.86,'#5e708453'],[1,'#2e3b4ba8']].forEach(([n,v])=>steel.addColorStop(n,v));c.fillStyle=steel;c.fillRect(x,top-lip,w,h+lip*2);c.restore();
      c.fillStyle='#83909c';c.beginPath();c.ellipse(0,top,r,lip,0,0,Math.PI*2);c.fill();c.lineWidth=2;c.strokeStyle='#eef4f6';c.stroke();c.fillStyle='#303d4a';c.beginPath();c.ellipse(0,top,r*.91,lip*.65,0,0,Math.PI*2);c.fill();
    }else{
      const k=Math.min(W*.69/ww,H*.70/hh),w=ww*k,h=hh*k;
      const yaw=view.turn*Math.PI/180,face=Math.cos(yaw),clear=['acrylic','glass','film'].includes(plan.material);
      c.rotate((-6+2*Math.sin(yaw))*Math.PI/180);c.scale(Math.sign(face||1)*Math.max(.022,Math.abs(face)),1);
      const path=new Path2D();
      if(p.shape==='disc')path.ellipse(0,0,w/2,h/2,0,0,Math.PI*2);
      else path.roundRect(-w/2,-h/2,w,h,p.shape==='case'?w*.14:p.shape==='card'?h*.085:Math.min(w,h)*.027);
      c.save();c.shadowColor='#414f7180';c.shadowBlur=H*.035;c.shadowOffsetX=W*.015;c.shadowOffsetY=H*.046;c.fillStyle='#738197';c.translate(0,5);c.fill(path);c.restore();
      c.save();c.clip(path);const materials={acrylic:['#f8feffa8','#c1d6df9e','#ecfbfdb3'],glass:['#def4ebad','#abcdcd99','#e7fff9bf'],wood:['#c9955e','#e6bf89','#bd8457'],metal:['#758499','#e9eef3','#9199a3'],coated:['#dddacf','#fbf9ed','#c9c9bd'],ceramic:['#f7f2e8','#fffdf7','#dbd7cd'],polymer:['#c7abc9','#f3d9e7','#d5b0cb'],film:['#d9e3eb','#fbfaf8','#cedae0']};
      const grad=c.createLinearGradient(-w/2,-h/2,w/2,h/2);materials[plan.material].forEach((col,i)=>grad.addColorStop(i/2,col));c.fillStyle=grad;c.fillRect(-w/2,-h/2,w,h);
      if(plan.material==='wood'||plan.material==='metal'){
        const wood=plan.material==='wood';c.lineWidth=wood?.8:.55;
        for(let i=0;i<(wood?83:155);i++){const f=Math.sin(i*46.73)*474.52,fr=f-Math.floor(f),yy=-h/2+h*fr;
          c.strokeStyle=wood?'rgba(96,50,20,'+(.07+.1*fr)+')':'rgba(255,255,255,'+(.07+.17*fr)+')';
          c.beginPath();c.moveTo(-w/2,yy);c.bezierCurveTo(-w*.22,yy+(wood?9*Math.sin(i):0),w*.2,yy+(wood?-7:0),w/2,yy+1);c.stroke();}
      }
      if(p.shape==='case'){c.fillStyle='#384453';c.beginPath();c.roundRect(-w*.41,-h*.44,w*.38,h*.21,w*.07);c.fill();for(const [x,y] of [[-.32,-.395],[-.15,-.335],[-.32,-.278]]){c.fillStyle='#111d30';c.beginPath();c.arc(x*w,y*h,w*.062,0,Math.PI*2);c.fill();c.strokeStyle='#8599ad';c.stroke();}}
      const ah=area.h*k,aw=area.w*k;if(face>=0||clear){c.globalAlpha=face<0?.78:1;c.drawImage(picture,-aw/2,p.shape==='case'?(ServiceQuotes.uvWindowOrigin(plan).y-hh/2)*k:-ah/2,aw,ah);c.globalAlpha=1;}
      if(['acrylic','glass'].includes(plan.material)){const line=c.createLinearGradient(-w*.5,-h*.45,w*.5,h*.45);line.addColorStop(0,'#ffffff0a');line.addColorStop(.43,'#ffffff00');line.addColorStop(.50,plan.side==='reverse'?'#ffffff66':'#ffffff24');line.addColorStop(.56,'#ffffff00');line.addColorStop(1,'#ffffff24');c.fillStyle=line;c.fillRect(-w/2,-h/2,w,h);}
      c.restore();c.strokeStyle=['glass','acrylic'].includes(plan.material)?'#edfefe':'#ffffff8a';c.lineWidth=2;c.stroke(path);
      if(p.shape==='decal'){c.beginPath();c.moveTo(w*.36,-h/2);c.lineTo(w/2,-h*.28);c.lineTo(w/2,-h/2);c.fillStyle='#eceef4';c.fill();}
    }
    c.restore();
  }
  return {draw,clear(){identity='';bitmap=null;texture=null;}};
}

function uvDownload(blob,name){const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),60000);}

// PNG pHYs stores pixels per metre. Preserve every image chunk and replace the canvas encoder's nominal density.
async function uvExportLayer(plan,image,view,prepared){
  if(!prepared&&typeof uvReadyFonts==='function')await uvReadyFonts(plan);
  if(!['flat','white','finish'].includes(view)||plan.art==='upload'&&!image)throw Error('layer');
  const layers=prepared||uvPrintTexture(plan,image,300/25.4),layer={flat:layers.colour,white:layers.white,finish:layers.mask}[view];
  let output=layer;
  if(plan.side==='reverse'){
    output=uvCanvas(layer.width,layer.height);const ctx=output.getContext('2d');
    ctx.translate(layer.width,0);ctx.scale(-1,1);ctx.drawImage(layer,0,0);
  }
  const base=await new Promise((resolve,reject)=>output.toBlob(b=>b?resolve(b):reject(Error('png')),'image/png'));
  const bytes=new Uint8Array(await base.arrayBuffer()),src=new DataView(bytes.buffer),density=new Uint8Array(21),dv=new DataView(density.buffer);
  dv.setUint32(0,9);density.set([112,72,89,115],4);dv.setUint32(8,11811);dv.setUint32(12,11811);density[16]=1;
  let crc=0xffffffff;for(const b of density.subarray(4,17)){crc^=b;for(let n=0;n<8;n++)crc=(crc>>>1)^((crc&1)?0xedb88320:0);}
  dv.setUint32(17,(crc^0xffffffff)>>>0);
  const pieces=[bytes.subarray(0,8)];
  for(let start=8;start<bytes.length;){
    const end=start+src.getUint32(start)+12,kind=String.fromCharCode(...bytes.subarray(start+4,start+8));
    if(kind!=='pHYs')pieces.push(bytes.subarray(start,end));if(kind==='IHDR')pieces.push(density);start=end;
  }
  return new Blob(pieces,{type:'image/png'});
}

