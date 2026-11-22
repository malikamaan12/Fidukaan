import { orientedSize, planPlate, printGaps, turnOnBed } from './print-layout.js';
import { qrSpecification, qrScanKey, qrRelief } from './print-qr.js';
import { printFace } from './print-faces.js';
import { faceLayout, hasEditableLogo, logoSpecification } from './print-logo.js';
// Millimetres are the common coordinate system for the builder, estimates and STL export.
export const printShapes={
  organiser:['Desk organiser','حامل أقلام'],nameplate:['Nameplate','لوحة اسم'],keytag:['Key tag','ميدالية مفاتيح']
};
export const printSurfaces={raised:['Raised','بارز'],engraved:['Engraved','غائر']};
export const printUnits={mm:['Millimetres','مليمترات'],cm:['Centimetres','سنتيمترات'],in:['Inches','بوصات'],m:['Metres','أمتار']};
export const unitMM={mm:1,cm:10,in:25.4,m:1000};
export const printAxes={z:['Original base','القاعدة الأصلية'],x:['On the X side','على الجانب X'],y:['On the Y side','على الجانب Y'],flip:['Upside down','مقلوب']};
export const printSupports={auto:['Studio to assess','يحدّده الاستوديو'],yes:['Add supports','إضافة دعامات'],no:['Without supports','دون دعامات']};
export const printProfiles={
  pla:{bed:[220,220,250],layers:[0.12,0.2,0.28],density:1.24,rate:0.32},
  petg:{bed:[220,220,250],layers:[0.12,0.2,0.28],density:1.27,rate:0.43},
  resin:{bed:[130,82,160],layers:[0.035,0.05,0.1],density:1.12,rate:0.76}
};
export const printLimits={
  organiser:{width:[44,110,72],depth:[35,150,84],wall:[2,6,3],flutes:[0,20,12],twist:[0,90,36]},
  nameplate:{width:[65,180,108],depth:[22,65,36],wall:[3,12,5],relief:[1,2,1]},
  keytag:{width:[35,95,62],depth:[18,42,26],wall:[3,8,4],relief:[1,2,1],hole:[3,8,5]}
};
export function defaultShape(kind) {
  const out={kind};
  for (const [key,range] of Object.entries(printLimits[kind])) out[key]=range[2];
  if (kind!=='organiser') Object.assign(out,{text:'',lettering:'raised'});
  return out;
}
const inRange=(n,min,max)=>typeof n==='number' && Number.isFinite(n) && n>=min && n<=max;
export function validShape(input) {
  if (!input||!Object.hasOwn(printShapes,input.kind)) return null;
  const result={kind:input.kind};
  for (const [key,[min,max]] of Object.entries(printLimits[input.kind])) {
    const value=input[key];
    if (!inRange(value,min,max)) return null;
    const step=['flutes','twist'].includes(key)?1:10;
    if (Math.abs(value*step-Math.round(value*step))>1e-7) return null;
    result[key]=value;
  }
  function readArtwork(face){
    if(!face||typeof face.text!=='string'||face.text.length>48||typeof face.lettering!=='string'||!Object.hasOwn(printSurfaces,face.lettering))return null;
    const artwork={text:face.text.trim(),lettering:face.lettering,relief:face.relief};
    if(!inRange(face.relief,1,2)||Math.abs(face.relief*10-Math.round(face.relief*10))>1e-7)return null;
    if(face.logo!=null){
      const logo=logoSpecification(face.logo);
      if(!logo)return null;
      artwork.logo=logo;
    }
    if(face.qr!=null){
      const qr=qrSpecification(face.qr);
      if(input.kind!=='keytag'||!qr)return null;
      artwork.qr=qr;
    }
    return artwork;
  }
  if(input.kind!=='organiser'){
    const front=readArtwork(input);
    if(!front)return null;
    Object.assign(result,front);
  }else if(input.logo!=null||input.qr!=null)return null;
  if(input.back!=null){
    if(input.kind!=='keytag')return null;
    const back=readArtwork(input.back);
    if(!back)return null;
    result.back=back;
  }
  return result;
}
export function restorePrintShape(input){
  const result=validShape(input);
  function restoreArtwork(face,saved){
    if(!face?.logo)return;
    if(hasEditableLogo(saved.logo))face.logo.mask=saved.logo.mask;
    else delete face.logo;
  }
  restoreArtwork(result,input);
  restoreArtwork(result?.back,input?.back);
  return result;
}
export function normalizePrintPlan(input,material,name) {
  if (!input || !Object.hasOwn(printProfiles,material) || !/\.(stl|obj|glb)$/i.test(name||'')) return null;
  const {units,scale,axis,layer,infill,support,mesh}=input;
  if (!Object.hasOwn(unitMM,units)||!Object.hasOwn(printAxes,axis)||!inRange(scale,1,500)||
      !printProfiles[material].layers.includes(layer)||!Object.hasOwn(printSupports,support)||
      !(material==='resin'?infill===100:[15,30,60,100].includes(infill))) return null;
  if ((/\.glb$/i.test(name))!==(units==='m')) return null;
  if (!mesh || !Array.isArray(mesh.size)||mesh.size.length!==3||!mesh.size.every(n=>inRange(n,0,1e8))||
      !mesh.size.some(n=>n>0)||!inRange(mesh.area,0,1e18)||!inRange(mesh.volume,0,1e24)||
      !['triangles','boundary','nonManifold','winding','degenerate'].every(k=>Number.isInteger(mesh[k])&&inRange(mesh[k],0,600000))||
      mesh.triangles<1||mesh.triangles>200000) return null;
  const plan={units,scale,axis,layer,infill,support,mesh:{size:[...mesh.size],area:mesh.area,volume:mesh.volume}};
  for (const k of ['triangles','boundary','nonManifold','winding','degenerate']) plan.mesh[k]=mesh[k];
  if (input.plateGap !== undefined) {
    if (!printGaps.includes(input.plateGap)) return null;
    plan.plateGap=input.plateGap;
  }
  if (input.shape!=null) {
    const shape=validShape(input.shape);
    if (!shape||units!=='mm'||name!=='dukaan-'+shape.kind+'.stl') return null;
    plan.shape=shape;
    for(const side of ['front','back']){
      const key=qrScanKey(shape,side,scale,material,layer);
      if(!key)continue;
      if(input.qrScans?.[side]!==key)return null;
      (plan.qrScans??={})[side]=key;
    }
  }
  return plan;
}
export function printMetrics(plan,material) {
  const p=printProfiles[material],m=plan.mesh,factor=unitMM[plan.units]*plan.scale/100;
  const size=m.size.map(n=>n*factor);
  const oriented=orientedSize(size,plan.axis);
  // Previously submitted specifications keep their original placement and price.
  const turned=plan.plateGap!==undefined && turnOnBed(oriented,p.bed);
  const dims=turned?[oriented[1],oriented[0],oriented[2]]:oriented;
  const fits=dims.every((n,i)=>n<=p.bed[i]+0.0001);
  const closed=!m.boundary&&!m.nonManifold&&!m.winding&&!m.degenerate&&m.volume>0;
  const volume=m.volume*factor**3/1000,area=m.area*factor**2;
  const layers=Math.max(1,Math.ceil((dims[2]-1e-7)/plan.layer));
  if (!fits||!closed) return {dims,turned,fits,closed,layers};
  // Sample planning allowances. A surface shell uses up to 1.2 mm of the enclosed material.
  const shell=Math.min(volume,area*1.2/1000), fill=plan.infill/100;
  const used=shell+(volume-shell)*fill, support=plan.support==='yes'?1.18:1;
  const grams=Math.max(0.1,Math.round(used*p.density*support*10)/10);
  const minutes=material==='resin'?Math.ceil(12+layers*.14):Math.ceil(8+grams*(.20/plan.layer)*1.55+layers*.026);
  return {dims,turned,fits,closed,layers,volume,grams,minutes};
}
export function printRows(plan,material,locale,quantity=1) {
  const ar=locale==='ar',i=ar?1:0,n=(value,d=2)=>new Intl.NumberFormat(ar?'ar-QA-u-nu-arab':'en-GB',{maximumFractionDigits:d}).format(value);
  const m=printMetrics(plan,material), rows=[],row=(en,arabic,v)=>rows.push([ar?arabic:en,v]);
  if (plan.shape) {
    const s=plan.shape;
    row('Custom design','التصميم المخصّص',printShapes[s.kind][i]);
    if (s.kind==='organiser') {
      row('Wall thickness','سماكة الجدار',n(s.wall)+(ar?' مم':' mm'));
      row('Flutes / twist','عدد التموجات / الالتواء',n(s.flutes)+' / '+n(s.twist)+'°');
    } else {
      const factor=plan.scale/100,mm=ar?' مم':' mm';
      function artworkRows(side){
        const face=printFace(s,side);
        const label=(en,arabic,v)=>{
          const prefix=(s.back||s.qr)?(side==='front'?(ar?'الوجه الأمامي':'Front'):(ar?'الوجه الخلفي':'Back'))+' · ':'';
          rows.push([prefix+(ar?arabic:en),v]);
        };
        if(face.text)label('Lettering','النص',face.text+' · '+printSurfaces[face.lettering][i]+' '+n(face.relief*factor)+mm);
        if(face.logo){
          const a=face.logo,placed=faceLayout(face).logo;
          label('Logo artwork','ملف الشعار',a.name);
          label('Logo relief','بروز الشعار أو حفره',printSurfaces[a.style][i]+' · '+n(a.depth*factor)+mm);
          label('Logo size','أبعاد الشعار',n(placed.width*factor)+' × '+n(placed.height*factor)+mm);
          label('Logo centre on the face','مركز الشعار على الوجه',n(placed.leftMM*factor)+mm+(ar?' من اليسار، ':' from left, ')+n(placed.topMM*factor)+mm+(ar?' من الأعلى':' from top'));
        }
        if(face.qr){
          const box=faceLayout(face).qr;
          label('QR destination','رابط رمز QR',face.qr.url);
          label('QR size including margin','مقاس الرمز مع الهامش',n(box.width*factor)+ ' × '+n(box.width*factor)+mm);
          label('QR centre on the face','مركز الرمز على الوجه',n(box.leftMM*factor)+mm+(ar?' من اليسار، ':' from left, ')+n(box.topMM*factor)+mm+(ar?' من الأعلى':' from top'));
          label('QR finish','تشطيب رمز QR',printSurfaces[face.lettering][i]+' · '+n(qrRelief*factor)+mm+(ar?' · أسود على أبيض':' · Black on white'));
          if(plan.qrScans?.[side])label('Preview scan','فحص الرمز في المعاينة',ar?'تمت قراءة الرابط المطابق':'Decoded link matches');
        }
        if(s.back&&!face.text&&!face.logo&&!face.qr)label('Design','التصميم',ar?'سادة':'Plain');
      }
      artworkRows('front');
      if(s.back)artworkRows('back');
      if(s.kind==='keytag')row('Keyring hole','قطر فتحة الحلقة',n(s.hole*factor)+mm);
    }
  }
  row('File units / scale','وحدة الملف / المقياس',printUnits[plan.units][i]+' · '+n(plan.scale)+'%');
  row('Build orientation','اتجاه الطباعة',printAxes[plan.axis][i]+(m.turned?(ar?' · دوران ٩٠° على المنصّة':' · 90° turn on bed'):''));
  row('Layer height','سماكة الطبقة',n(plan.layer,3)+(ar?' مم':' mm'));
  if (material!=='resin') row('Infill','كثافة الحشو',n(plan.infill)+'%');
  row('Supports','الدعامات',printSupports[plan.support][i]);
  row('Model check','فحص النموذج',!m.closed?(ar?'تحتاج الشبكة إلى مراجعة':'Mesh needs review'):!m.fits?(ar?'يتجاوز مساحة الطباعة النموذجية':'Exceeds sample build volume'):(ar?'شبكة مغلقة ضمن مساحة الطباعة النموذجية':'Closed mesh within the sample build volume'));
  if (plan.plateGap!==undefined) {
    const plate=m.closed&&planPlate(m.dims,printProfiles[material].bed,quantity,plan.plateGap);
    row('Build plate layout','توزيع القطع على المنصّة',plate
      ? (ar ? n(quantity)+' قطعة · عدد الدفعات '+n(plate.builds)+' · حتى '+n(plate.capacity)+' قطعة للمنصّة · تباعد '+n(plate.gap)+' مم'
            : n(quantity)+(quantity===1?' piece · ':' pieces · ')+n(plate.builds)+(plate.builds===1?' build · up to ':' builds · up to ')+n(plate.capacity)+' per plate · '+n(plate.gap)+' mm spacing')
      : (ar?'يراجع الفريق توزيع القطع':'Studio layout review'));
    if (m.grams!=null) row('Estimated material for the order','الخامة التقديرية للطلب',n(m.grams*quantity,1)+(ar?' غ':' g'));
  }
  return rows;
}
export function printCostLines(s,setup,materialMinimum,finishRate) {
  const m=printMetrics(s.printPlan,s.material);
  if (m.grams==null) return [];
  const line=(q,price,en,ar)=>({quantity:q,price,labels:{en,ar}});
  const material=Math.max(materialMinimum,Math.ceil(Math.round(m.grams*10)*Math.round(printProfiles[s.material].rate*100)/10)/100);
  const minutes=m.minutes*17/100;
  return [line(1,setup,'Print preparation','إعداد الطباعة'),line(s.quantity,material,'Print material per piece','خامة الطباعة لكل قطعة'),
    line(s.quantity,minutes,'Printer time per piece','وقت الطابعة لكل قطعة'),line(s.quantity,finishRate,'Surface finish per piece','تشطيب السطح لكل قطعة')];
}
