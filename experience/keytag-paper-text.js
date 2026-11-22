import {
  StandardFonts, PDFHexString, PDFName, PDFOperator, beginText, endText, endMarkedContent,
  pushGraphicsState, popGraphicsState, setFillingRgbColor, setFontAndSize, setTextMatrix, setTextRise
} from 'pdf-lib';

export const pt=72/25.4;
let fontSource;
function arabicFont(){
  if(!fontSource){
    fontSource=Promise.all([import('@pdf-lib/fontkit'),fetch(new URL('fonts/print/IBMPlexSansArabic-Medium.ttf',document.baseURI)).then(r=>{
      if(!r.ok)throw Error('proofFont');return r.arrayBuffer();
    })]).then(([module,data])=>({kit:module.default,bytes:new Uint8Array(data)})).catch(e=>{fontSource=null;throw e;});
  }
  return fontSource;
}
export async function paperText(doc,locale){
  const normal=await doc.embedFont(StandardFonts.Helvetica),bold=await doc.embedFont(StandardFonts.HelveticaBold);
  let typeface,font;
  if(locale==='ar'){
    const {kit,bytes}=await arabicFont();doc.registerFontkit(kit);
    font=await doc.embedFont(bytes);typeface=kit.create(bytes);
  }
  const pageFonts=new WeakMap(),runs=new Map();
  function run(text,direction){
    const key=direction+text;
    if(!runs.has(key)){
      // Register the logical characters with the PDF font's Unicode map before writing positioned glyphs.
      font.encodeText(text);
      runs.set(key,typeface.layout(text,undefined,undefined,undefined,direction));
    }
    return runs.get(key);
  }
  function metrics(text,size,options={}){
    const {strong=false,ltr=false}=options;
    if(typeface&&/[\u0600-\u06ff]/.test(text)){
      const shaped=run(text,ltr?'ltr':'rtl');
      return {shaped,width:shaped.advanceWidth*size/typeface.unitsPerEm};
    }
    const latin=strong?bold:normal;
    return {latin,width:latin.widthOfTextAtSize(text,size)};
  }
  function width(text,size,options){return metrics(text,size,options).width/pt;}
  function draw(page,text,x,y,size,colour,options={}){
    const {latin,shaped,width}=metrics(text,size,options),anchor=options.align||'left';
    const left=x*pt-(anchor==='right'?width:anchor==='center'?width/2:0),base=page.getHeight()-y*pt;
    if(latin){page.drawText(text,{x:left,y:base,font:latin,size,color:colour});return;}
    // Keep logical Arabic text in the document while positioning the font's joined
    // glyphs and combining marks using its actual shaping offsets and advances.
    let resource=pageFonts.get(page);
    if(!resource){resource=page.node.newFontDictionary(font.name,font.ref);pageFonts.set(page,resource);}
    const actual=doc.context.obj({ActualText:PDFHexString.fromText(text)});
    const ops=[pushGraphicsState(),PDFOperator.of('BDC',[PDFName.of('Span'),actual]),
      beginText(),setFillingRgbColor(colour.red,colour.green,colour.blue),setFontAndSize(resource,size),setTextMatrix(1,0,0,1,left,base)];
    const factor=size/typeface.unitsPerEm;let advance=0;
    const positioned=shaped.glyphs.map((glyph,i)=>{
      const pos=shaped.positions[i],item={glyph,x:advance+pos.xOffset,y:pos.yOffset};
      advance+=pos.xAdvance;return item;
    });
    // Traverse the Arabic run from the right. TJ adjustments preserve the shaped
    // positions while the marked span exposes its logical, selectable value.
    positioned.reverse();
    let cursor=0,rise=0,items=[];
    function flush(){if(items.length){ops.push(PDFOperator.of('TJ',[doc.context.obj(items)]));items=[];}}
    for(const {glyph,x,y} of positioned){
      if(y!==rise){flush();rise=y;ops.push(setTextRise(rise*factor));}
      items.push((cursor-x)*1000/typeface.unitsPerEm,PDFHexString.of(glyph.id.toString(16).padStart(4,'0')));
      cursor=x+glyph.advanceWidth;
    }
    flush();
    page.pushOperators(...ops,endText(),endMarkedContent(),popGraphicsState());
  }
  return {draw,width};
}

