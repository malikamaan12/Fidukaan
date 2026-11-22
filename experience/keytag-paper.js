import {
  PDFDocument, PDFOperator, PrintScaling, ReadingDirection, Duplex, rgb, moveTo, lineTo, closePath,
  fill, rectangle, clip, endPath, pushGraphicsState, popGraphicsState, concatTransformationMatrix, setFillingRgbColor
} from 'pdf-lib';
import { printFace, printOutline, printColours } from '../lib/print-faces.js';
import { faceLayout } from '../lib/print-logo.js';
import { logoProfile } from './print-logo-art.js';
import { qrSymbol, qrBands } from './print-qr-art.js';
import { paperMargin, overlap, paperSheets } from './keytag-paper-layout.js';
import { pt, paperText } from './keytag-paper-text.js';

const ink=rgb(.10,.15,.14),muted=rgb(.27,.33,.30),rule=rgb(.71,.75,.71),blue=rgb(.025,.33,.79);
const paint=c=>setFillingRgbColor(c.red,c.green,c.blue);
const evenOdd=()=>PDFOperator.of('f*');
const sides=['front','back'];
function rgbHex(hex){
  const v=parseInt(hex.slice(1),16);return rgb((v>>16)/255,((v>>8)&255)/255,(v&255)/255);
}
function paths(rings,x=0,y=0,sx=1,sy=1){
  const ops=[];
  for(const ring of rings){
    ring.forEach(([a,b],i)=>ops.push((i?lineTo:moveTo)(x+a*sx,y+b*sy)));
    ops.push(closePath());
  }
  return ops;
}
function makeFaceArtwork(art,shape,side,lettering,colour){
  const face=printFace(shape,side),layout=faceLayout(face,lettering);
  const page=art.addPage([shape.width*pt,shape.depth*pt]),outline=printOutline(shape);
  page.pushOperators(pushGraphicsState(),concatTransformationMatrix(pt,0,0,pt,shape.width*pt/2,shape.depth*pt/2),
    paint(rgbHex(printColours[colour]||printColours.terracotta)),...paths([outline.outer,...outline.holes]),evenOdd());
  function artwork(profile,x,y,sx,sy){
    for(const region of profile.polygons)page.pushOperators(...paths(region,x,y,sx,sy),evenOdd());
  }
  page.pushOperators(paint(ink));
  if(layout.text){const {x,y,scale}=layout.text;artwork(lettering,x,y,scale,scale);}
  if(layout.logo){
    const logo=logoProfile(face.logo),p=layout.logo;artwork(logo,p.x,p.y,p.width/logo.width,p.height/logo.height);
  }
  if(layout.qr){
    const b=layout.qr,left=b.x-b.width/2,top=b.y+b.width/2;
    const {rows,total}=qrSymbol(face.qr.url),pitch=b.width/total;
    page.pushOperators(setFillingRgbColor(1,1,1),rectangle(left,top-b.width,b.width,b.width),fill(),setFillingRgbColor(0,0,0));
    // Batch the same relief bands as the STL into one vector fill. Shared edges stay solid at any printer DPI.
    for(const {top:north,bottom:south,runs} of qrBands(rows))for(const [a,b] of runs){
      page.pushOperators(rectangle(left+a*pitch,top-south*pitch,(b-a)*pitch,(south-north)*pitch));
    }
    page.pushOperators(fill());
  }
  page.pushOperators(popGraphicsState());
  return {page,side,url:face.qr?.url,qr:layout.qr};
}
function wrapLink(value,text,maxWidth){
  const lines=[];let line='',length=0;
  for(const ch of (value||'').match(/%[a-f0-9]{2}|./gi)||[]){
    const w=text.width(ch,8.5);
    if(line&&length+w>maxWidth){lines.push(line);line='';length=0;}
    line+=ch;length+=w;
  }
  if(line)lines.push(line);return lines;
}

export async function makeKeytagProof(shape,model,{scale,colour,locale}){
  if(shape.kind!=='keytag'||!Number.isFinite(scale)||scale<1||scale>500)throw Error('proofSize');
  const ar=locale==='ar',t=(en,arabic)=>ar?arabic:en,frac=scale/100;
  const doc=await PDFDocument.create(),art=await PDFDocument.create(),text=await paperText(doc,locale);
  const title=t('Key tag print proof','معاينة الميدالية للطباعة');
  doc.setTitle(title);doc.setAuthor(t('Dukaan','دكان'));doc.setLanguage(ar?'ar-QA':'en-QA');
  const preferences=doc.catalog.getOrCreateViewerPreferences();
  preferences.setPrintScaling(PrintScaling.None);preferences.setPickTrayByPDFSize(true);
  preferences.setDuplex(Duplex.Simplex);preferences.setReadingDirection(ar?ReadingDirection.R2L:ReadingDirection.L2R);
  const faces=sides.map(side=>makeFaceArtwork(art,shape,side,side==='front'?model.letterProfile:model.backLetterProfile,colour));
  const embedded=await doc.embedPages(faces.map(f=>f.page));
  const width=shape.width*frac,height=shape.depth*frac;
  for(const [i,face] of faces.entries()){
    face.art=embedded[i];face.lines=wrapLink(face.url,text,210-2*paperMargin-1);
    if(face.qr){const q=face.qr;face.box={left:(q.leftMM-q.width/2)*frac,top:(q.topMM-q.width/2)*frac,size:q.width*frac};}
  }
  const sheets=paperSheets(width,height,faces),number=v=>new Intl.NumberFormat(ar?'ar-QA-u-nu-arab':'en-GB',{maximumFractionDigits:3,useGrouping:false}).format(v);
  for(const face of faces){
    if(!face.box)continue;
    const b=face.box;
    face.scanPage=sheets.findIndex(sheet=>sheet.sections.some(({side,tile,frame})=>side===face.side&&
      (!tile||(b.left>=tile.x-.00001&&b.top>=tile.y-.00001&&b.left+b.size<=tile.x+frame.w+.00001&&b.top+b.size<=tile.y+frame.h+.00001))))+1;
  }
  for(const [index,sheet] of sheets.entries()){
    const [w,h]=sheet.size,page=doc.addPage([w*pt,h*pt]);
    const start=ar?w-paperMargin:paperMargin,end=ar?paperMargin:w-paperMargin;
    const leading=ar?'right':'left',trailing=ar?'left':'right',separate=!!sheet.sections[0].tile;
    const tile=sheet.sections[0].tile,tiled=tile&&(tile.cols>1||tile.rows>1);
    function label(value,x,y,size,colour=ink,opt={}){text.draw(page,value,x,y,size,colour,{align:leading,...opt});}
    function line(x,y,x2,y2,color=rule,thickness=.5){
      page.drawLine({start:{x:x*pt,y:(h-y)*pt},end:{x:x2*pt,y:(h-y2)*pt},color,thickness});
    }
    function measure(numbers,x,y,align){
      const values=numbers.map(number),unit=ar?'مم':'mm',size=ar?11.2:10,separator=' × ';
      const gap=text.width(separator,size),unitW=text.width(unit,size);
      const valueW=values.reduce((sum,v)=>sum+text.width(v,size,{ltr:true}),gap*(values.length-1));
      const left=align==='right'?x-valueW-unitW-1.4:x;
      let pen=ar?left+unitW+1.4:left;
      for(const [index,value] of values.entries()){
        if(index){text.draw(page,separator,pen,y,size,ink);pen+=gap;}
        text.draw(page,value,pen,y,size,ink,{ltr:true});pen+=text.width(value,size,{ltr:true});
      }
      text.draw(page,unit,ar?left:left+valueW+1.4,y,size,ink);
    }
    label(t('Dukaan','دكان'),start,separate?11.5:15.5,separate?14:17,blue,{strong:true});
    label('A4   /   100%',end,separate?11:15,10,ink,{align:trailing,strong:true});
    line(paperMargin,separate?15:20,w-paperMargin,separate?15:20);
    label(title,start,separate?24:35,separate?19:23,ink,{strong:true});
    label(t('Print at Actual size (100%). Check the line below with a ruler.','اطبع بالحجم الفعلي ثم استخدم مسطرة لقياس خط المعايرة.'),start,separate?31:46,ar?11.5:10.5,muted);
    const hasCode=faces.some(f=>f.url);
    if(tiled)label(t('Align matching trim marks. Adjacent sheets overlap by 10 mm.','طابق علامات القص بين الأوراق المتجاورة. مساحة التداخل سنتيمتر واحد.'),start,37,ar?10.5:10,muted);
    else if(hasCode)label(t('Scan each printed code with your phone and compare the destination below.','امسح كل رمز بكاميرا هاتفك وقارن الرابط بما يظهر أسفل الوجه.'),start,separate?37:53,ar?11.5:10.5,muted);

    for(const section of sheet.sections){
      const face=faces.find(f=>f.side===section.side),{top,frame,tile}=section;
      const name=face.side==='front'?t('Front side','الوجه الأمامي'):t('Back side','الوجه الخلفي');
      if(!separate)line(paperMargin,top,w-paperMargin,top);
      label(name,start,top+(separate?3:6),ar?14:13.5,ink,{strong:true});
      if(tiled){
        const id=String.fromCharCode(65+tile.col)+(tile.row+1),last=String.fromCharCode(64+tile.cols)+tile.rows;
        label(id+'   /   '+last,end,top+3,10,muted,{align:trailing,strong:true});
      }else measure([width,height],end,top+(separate?3:6),trailing);
      const dx=tile?tile.x:(width-frame.w)/2,dy=tile?tile.y:(height-frame.h)/2;
      page.pushOperators(pushGraphicsState(),rectangle(frame.x*pt,(h-frame.y-frame.h)*pt,frame.w*pt,frame.h*pt),clip(),endPath());
      page.drawPage(face.art,{x:(frame.x-dx)*pt,y:(h-frame.y+dy-height)*pt,width:width*pt,height:height*pt});
      page.pushOperators(popGraphicsState());
      if(tiled){
        const {x,y,w:fw,h:fh}=frame,trim=overlap/2;
        const vx=[];if(tile.col>0)vx.push(x+trim);if(tile.col<tile.cols-1)vx.push(x+fw-trim);
        for(const u of vx){line(u,y-2.4,u,y-.3,ink);line(u,y+fh+.3,u,y+fh+2.4,ink);}
        const vy=[];if(tile.row>0)vy.push(y+trim);if(tile.row<tile.rows-1)vy.push(y+fh-trim);
        for(const v of vy){line(x-2.4,v,x-.3,v,ink);line(x+fw+.3,v,x+fw+2.4,v,ink);}
      }
      if(face.lines.length){
        const caption=t('QR destination','رابط الرمز'),size=ar?10:9;
        label(caption,start,section.destinationY,size,muted,{strong:true});
        if(tiled&&face.scanPage){
          const words=t('Complete code on page','الرمز بالكامل في الصفحة'),sign=ar?-1:1;
          const after=start+sign*(text.width(caption,size,{strong:true})+5);
          label(words,after,section.destinationY,size,muted);
          label(number(face.scanPage),after+sign*(text.width(words,size)+1.5),section.destinationY,size,ink,{ltr:true,strong:true});
        }
        face.lines.forEach((part,i)=>text.draw(page,part,ar?w-paperMargin:paperMargin,section.destinationY+4.8+i*4,8.5,ink,{align:leading,ltr:true}));
      }
    }
    line(paperMargin,h-21,w-paperMargin,h-21);
    const rulerX=ar?w-paperMargin-50:paperMargin,rulerY=h-9;
    label(t('Scale check','خط المعايرة'),start,h-15,ar?11.5:9,muted,{strong:true});
    line(rulerX,rulerY,rulerX+50,rulerY,ink,.85);
    for(let i=0;i<=50;i+=10)line(rulerX+i,rulerY-(i===0||i===50?2.7:1.5),rulerX+i,rulerY+.45,ink,.8);
    measure([50],ar?rulerX-3:rulerX+53,rulerY+1,ar?'right':'left');
    label((index+1)+' / '+sheets.length,end,rulerY+.5,9,muted,{align:trailing});
  }
  return doc.save();
}

