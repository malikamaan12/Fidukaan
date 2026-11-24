import {PDFDocument,PrintScaling,ReadingDirection,rgb} from 'pdf-lib';
import {pt,paperText} from './keytag-paper-text.js';

export async function readUVCode(canvas){
  const {default:jsQR}=await import('jsqr');
  const image=canvas.getContext('2d',{willReadFrequently:true}).getImageData(0,0,canvas.width,canvas.height);
  return jsQR(image.data,image.width,image.height,{inversionAttempts:'dontInvert'})?.data||null;
}
export async function uvPaperProof({png,width,height,origin,locale,title,stock,finish,reverse,quantity,wrap}){
  const ar=locale==='ar',t=(en,a)=>ar?a:en;
  const doc=await PDFDocument.create(),prefs=doc.catalog.getOrCreateViewerPreferences();
  prefs.setPrintScaling(PrintScaling.None);prefs.setReadingDirection(ar?ReadingDirection.R2L:ReadingDirection.L2R);
  doc.setTitle(t('Dukaan UV print proof','معاينة طباعة UV من دكان'));doc.setCreator('Dukaan');
  const text=await paperText(doc,locale),w=width>180?297:210,h=width>180?210:297;
  const page=doc.addPage([w*pt,h*pt]),navy=rgb(.07,.13,.26),blue=rgb(.08,.22,.64),grey=rgb(.25,.30,.37);
  const align=ar?'right':'left',start=ar?w-14:14;
  const label=(msg,x,y,size,colour=navy,options={})=>text.draw(page,msg,x,y,size,colour,{align,...options});
  const line=(x1,y1,x2,y2,ink=grey)=>page.drawLine({start:{x:x1*pt,y:(h-y1)*pt},end:{x:x2*pt,y:(h-y2)*pt},thickness:.65,color:ink});
  // Shape Arabic words and place technical values in their own left-to-right runs.
  function arabicLine(parts,y,size,colour){
    let right=start;
    for(const part of parts){
      const [value,ltr=false]=Array.isArray(part)?part:[part];
      const options={align:'right',ltr};
      text.draw(page,value,right,y,size,colour,options);
      right-=text.width(value,size,options)+1.3;
    }
  }
  const n=v=>new Intl.NumberFormat(ar?'ar-QA-u-nu-arab':'en-GB',{maximumFractionDigits:1}).format(v);
  label(t('Dukaan / Actual-size print proof','دكان / معاينة الطباعة بالحجم الفعلي'),start,17,18,blue,{strong:true});
  label(title+' · '+stock+' · '+finish,start,27,12);
  if(ar){
    arabicLine(['مساحة الطباعة',[n(width)+' × '+n(height),true],'مم','   الكمية',[n(quantity),true]],34,10,grey);
    if(origin)arabicLine(['الإزاحة من اليسار والأعلى',[n(origin.x)+' / '+n(origin.y),true],'مم'],40,9,grey);
  }else{
    label('Printable area  '+n(width)+' × '+n(height)+' mm     Quantity  '+n(quantity),start,34,10,grey);
    if(origin)label('Offset from left and top  '+n(origin.x)+' / '+n(origin.y)+' mm',start,40,9,grey);
  }
  const top=44+(h-101-height)/2,left=(w-width)/2;
  const image=await doc.embedPng(png);page.drawImage(image,{x:left*pt,y:(h-top-height)*pt,width:width*pt,height:height*pt});
  for(const [x,sx] of [[left,-1],[left+width,1]])for(const [y,sy] of [[top,-1],[top+height,1]]){
    line(x+sx,y,x+4*sx,y);line(x,y+sy,x,y+4*sy);
  }
  const ruleX=ar?w-64:14;
  line(ruleX,h-39,ruleX+50,h-39,blue);
  for(const mark of [0,10,20,30,40,50])line(ruleX+mark,h-39,ruleX+mark,h-39-(mark%50?1.5:3),blue);
  if(ar){
    arabicLine(['مقياس ضبط',[n(50),true],'مم'],h-32,10,blue);
    arabicLine(['اطبع على ورق',['A4',true],'بنسبة',[n(100)+'٪',true],'. قس خط الضبط قبل استخدام المعاينة.'],h-21,10,navy);
  }else{
    label('50 mm calibration',start,h-32,10,blue);
    label('Print on A4 at 100%. Measure the scale before using the proof.',start,h-21,10);
  }
  const note=reverse?t('Viewed from the front. The production PNGs are mirrored for reverse printing.','المعاينة من الأمام. تُعكس ملفات PNG الإنتاجية للطباعة الخلفية.'):wrap?t('The wrap is shown flat. The unprinted seam is outside the crop marks.','يظهر تصميم الكوب مفروشاً. يقع الفاصل غير المطبوع خارج علامات القص.'):t('Crop marks indicate the printable area of the product.','تحدّد علامات القص حدود المساحة القابلة للطباعة على القطعة.');
  if(ar&&reverse)arabicLine(['المعاينة من الأمام. تُعكس ملفات',['PNG',true],'الإنتاجية للطباعة الخلفية.'],h-13,9,grey);
  else label(note,start,h-13,9,grey);
  return doc.save();
}

