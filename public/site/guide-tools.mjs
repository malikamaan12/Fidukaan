const num=(value,digits=2)=>value.toLocaleString('en-GB',{maximumFractionDigits:digits});
const amount=v=>'QAR '+num(v);
const ltr=value=>'\u2066'+value+'\u2069';
export const tools={
  layer:{
    title:'Fit square packs in a carton',
    fields:[['Usable length (mm)',400],['Usable width (mm)',300],['Pack side including spacing (mm)',102]],
    result:([length,width,side],ar=false)=>{
      const across=Math.floor(length/side),deep=Math.floor(width/side);
      if(ar)return 'الصفوف والأعمدة '+ltr(num(across)+' × '+num(deep))+'، عدد العبوات في الطبقة '+num(across*deep);
      return num(across)+' × '+num(deep)+' = '+num(across*deep)+' packs per layer in a straight grid';
    }
  },
  score:{
    title:'Try the internal supplier scorecard',
    fields:[['Sample quality (0–5)',4,0],['Delivered cost (0–5)',3,0],['Delivery confidence (0–5)',5,0]],
    result:([q,c,d],ar=false)=>ar?(Math.max(q,c,d)>5?'أدخل درجات من 0 إلى 5.':num(q*8+c*7+d*5)+' من 100 · الجودة '+num(q*8)+'، التكلفة '+num(c*7)+'، التسليم '+num(d*5)):(
      Math.max(q,c,d)>5?'Use grades from 0 to 5.':
        num(q*8+c*7+d*5)+' out of 100 · quality '+num(q*8)+' / cost '+num(c*7)+' / delivery '+num(d*5)
    )
  },
  box:{
    title:'Estimate the internal box size',
    fields:[['Width (mm)',95],['Depth (mm)',75],['Height (mm)',145],['Padding per side (mm)',10,0]],
    result:([w,d,h,p],ar=false)=>ar?('الأبعاد الداخلية '+ltr([w,d,h].map(v=>num(v+2*p)).join(' × '))+' مم قبل إضافة أي فواصل أخرى'):(
      [w,d,h].map(v=>num(v+2*p)).join(' × ')+' mm inside, before extra inserts'
    )
  },
  compare:{
    title:'Which quote costs less at your quantity?',
    fields:[['Number of gifts',80,1,true],['A · per gift (QAR)',42,0],['A · fixed fees (QAR)',440,0],['B · per gift (QAR)',46,0],['B · fixed fees (QAR)',0,0]],
    result:([qty,...prices],ar=false)=>{
      const t=(en,arabic)=>ar?arabic:en;
      const [a,feeA,b,feeB]=prices.map(p=>Math.round(p*100));
      const totalA=qty*a+feeA, totalB=qty*b+feeB;
      if(prices.some(p=>Number(p.toFixed(2))!==p)||![totalA,totalB].every(Number.isSafeInteger)){
        return t('Check the totals and use at most two decimal places for prices.','راجع المبالغ وأدخل الأسعار بمنزلتين عشريتين على الأكثر.');
      }
      const price=v=>t(amount(v/100),num(v/100)+' ر.ق');
      const summary=t('A '+price(totalA)+' · B '+price(totalB),'أ '+price(totalA)+' · ب '+price(totalB));
      const offer=first=>first?t('A','أ'):t('B','ب');
      if(totalA===totalB&&a===b)return summary+'\n'+t('Both quotes cost the same at every quantity.','العرضان متساويان عند كل كمية.');
      const cheaper=offer(totalA<totalB), saving=price(Math.abs(totalA-totalB));
      const now=totalA===totalB?t('The quotes are equal here.','يتساوى العرضان عند هذه الكمية.'):
        t(cheaper+' saves '+saving+'.','التوفير مع العرض '+cheaper+' هو '+saving+'.');
      const threshold=(feeB-feeA)/(a-b);
      if(a===b||threshold<1)return summary+'\n'+now+' '+t(cheaper+' costs less at every quantity.','العرض '+cheaper+' أوفر لكل الكميات.');
      const winner=offer(a<b), next=num(Math.floor(threshold)+1);
      return summary+'\n'+now+' '+t(winner+' costs less from '+next+' gifts.','بدءاً من '+next+' هدية يصبح العرض '+winner+' أوفر.');
    }
  },
  cost:{
    title:'Compare your delivered cost',
    fields:[['Number of gifts',80,1,true],['Unit price (QAR)',42,0],['Shared costs (QAR)',440,0],['Packaging each (QAR)',0,0]],
    result:([qty,unit,fixed,pack],ar=false)=>{
      const total=qty*(unit+pack)+fixed;
      if(ar)return 'الإجمالي '+num(total)+' ر.ق · تكلفة الهدية '+num(total/qty)+' ر.ق';
      return amount(total)+' total · '+amount(total/qty)+' per gift';
    }
  },
  budget:{
    title:'Find your spending limit per gift',
    fields:[['Total budget (QAR)',6000],['Recipients',120,1,true],['Shared costs (QAR)',480,0],['Packaging each (QAR)',4,0]],
    result:([budget,count,fixed,pack],ar=false)=>{
      const left=budget-fixed-count*pack;
      if(ar)return left<0?'تجاوزت الميزانية بمقدار '+num(-left)+' ر.ق':'المتاح لكل قطعة '+num(Math.floor(left*100/count)/100)+' ر.ق';
      return left<0?'Already over budget by '+amount(-left):amount(Math.floor(left*100/count)/100)+' available per item';
    }
  },
  batch:{
    title:'Plan separate production runs',
    fields:[['Pieces per run',16,1,true],['Colour A',60,0,true],['Colour B',60,0,true],['Colour C',60,0,true],['Colour D',60,0,true]],
    result:([capacity,...qty],ar=false)=>{
      const total=qty.reduce((a,b)=>a+b,0);
      if(ar)return 'عدد القطع '+num(total)+' · الدفعات المنفصلة '+qty.reduce((sum,n)=>sum+Math.ceil(n/capacity),0)+' · عند الدمج '+Math.ceil(total/capacity);
      return num(total)+' pieces · '+qty.reduce((sum,n)=>sum+Math.ceil(n/capacity),0)+' separate runs · '+Math.ceil(total/capacity)+' if mixed';
    }
  },
  days:{
    title:'Estimate production days',
    fields:[['Finished gifts needed',300,1,true],['Packed per day',60,1,true],['Extra working days',2,0,true]],
    result:([qty,rate,extra],ar=false)=>ar?('أيام الإنتاج '+Math.ceil(qty/rate)+' · إجمالي أيام العمل '+(Math.ceil(qty/rate)+extra)):(
      Math.ceil(qty/rate)+' production days · '+(Math.ceil(qty/rate)+extra)+' working days including your allowance'
    )
  },
  cartons:{
    title:'Count cartons for two destinations',
    fields:[['Pieces per carton',20,1,true],['First stop',75,0,true],['Second stop',45,0,true]],
    result:([capacity,a,b],ar=false)=>ar?('عدد الصناديق حسب الوجهة '+ltr(Math.ceil(a/capacity)+' + '+Math.ceil(b/capacity)+' = '+(Math.ceil(a/capacity)+Math.ceil(b/capacity)))):(
      Math.ceil(a/capacity)+' + '+Math.ceil(b/capacity)+' = '+(Math.ceil(a/capacity)+Math.ceil(b/capacity))+' cartons packed by stop'
    )
  },
  spares:{
    title:'Plan an event reserve',
    fields:[['Confirmed guests',180,1,true],['Late guests',8,0,true],['Replacements',3,0,true]],
    result:([a,b,c],ar=false)=>ar?('إجمالي الهدايا '+num(a+b+c)+' · منها للاحتياط '+num(b+c)):(
      num(a+b+c)+' gifts including '+num(b+c)+' in reserve'
    )
  },
  scale:{
    title:'Calculate uniform scale',
    fields:[['Intended span (mm)',38.1],['Imported span (mm)',1.5]],
    result:([target,actual],ar=false)=>ar?('معامل التحجيم '+num(target/actual,4)+' · النسبة '+ltr(num(100*target/actual,3)+'%')):(
      num(target/actual,4)+'× · set scale to '+num(100*target/actual,3)+'%'
    )
  },
  clearance:{
    title:'Check a centred fit',
    fields:[['Opening width (mm)',40.6],['Total insert width (mm)',40]],
    result:([opening,insert],ar=false)=>ar?(opening<insert?'يتجاوز العرض الفتحة بمقدار '+num(insert-opening,3)+' مم':'الخلوص الكلي '+num(opening-insert,3)+' مم · لكل جانب '+num((opening-insert)/2,3)+' مم'):(
      opening<insert?'Too wide by '+num(insert-opening,3)+' mm':num(opening-insert,3)+' mm total · '+num((opening-insert)/2,3)+' mm per side'
    )
  },
  shadow:{
    title:'Estimate a flat shadow',
    fields:[['Cut-out width (mm)',60],['Light to cut-out (mm)',80],['Light to wall (mm)',400]],
    result:([width,mask,wall],ar=false)=>ar?(wall<=mask?'يجب أن تكون مسافة الجدار أكبر من مسافة الفتحة.':'عرض تقريبي '+num(width*wall/mask)+' مم عند توازي السطحين واستخدام مصدر نقطي'):(
      wall<=mask?'Place the wall beyond the cut-out.':'About '+num(width*wall/mask)+' mm wide with a point light and a parallel wall'
    )
  }
};

const arabic={
  layer: ["كم عبوة مربعة تتسع لها الطبقة؟","الطول المتاح (مم)","العرض المتاح (مم)","ضلع العبوة شاملاً الفاصل (مم)"],
  score: ["تقييم المورّد بالأوزان المقترحة","جودة العينة (0–5)","التكلفة الشاملة (0–5)","الثقة بالتسليم (0–5)"],
  box: ["تقدير أبعاد العلبة الداخلية","العرض (مم)","العمق (مم)","الارتفاع (مم)","الحشوة لكل جهة (مم)"],
  compare: ["أيّ العرضين أوفر للكميّة المطلوبة؟","عدد الهدايا","أ · سعر الهدية (ر.ق)","أ · الرسوم الثابتة (ر.ق)","ب · سعر الهدية (ر.ق)","ب · الرسوم الثابتة (ر.ق)"],
  cost: ["تكلفة الهدايا مع التوصيل","عدد الهدايا","سعر الوحدة (ر.ق)","الرسوم المشتركة (ر.ق)","تغليف كل هدية (ر.ق)"],
  budget: ["احسب سقف الإنفاق لكل هدية","إجمالي الميزانية (ر.ق)","عدد المستلمين","الرسوم المشتركة (ر.ق)","تغليف كل هدية (ر.ق)"],
  batch: ["عدد دفعات الإنتاج حسب اللون","سعة الدفعة","اللون الأول","اللون الثاني","اللون الثالث","اللون الرابع"],
  days: ["تقدير مدة الإنتاج","عدد الهدايا المطلوبة","عدد القطع المغلّفة يومياً","أيام العمل الإضافية"],
  cartons: ["عدد الصناديق لوجهتين","عدد القطع في الصندوق","الوجهة الأولى","الوجهة الثانية"],
  spares: ["تقدير احتياطي الفعالية","الحضور المؤكد","التسجيل المتأخر","قطع الاستبدال"],
  scale: ["حساب مقياس النموذج","البعد المطلوب (مم)","البعد عند الاستيراد (مم)"],
  clearance: ["الخلوص عند توسيط القطعة","عرض الفتحة (مم)","العرض الكلي للقطعة (مم)"],
  shadow: ["تقدير عرض الظل على الجدار","عرض الفتحة (مم)","من الضوء إلى الفتحة (مم)","من الضوء إلى الجدار (مم)"]
};
export function guideTool(name,lang='en'){
  const tool=tools[name];
  if(!tool)throw Error('No calculator for '+name);
  if(lang==='en')return tool;
  const [title,...labels]=arabic[name]||[];
  if(!title||labels.length!==tool.fields.length)throw Error('Missing Arabic calculator for '+name);
  return {title,fields:tool.fields.map(([, ...limits],i)=>[labels[i],...limits]),result:values=>tool.result(values,true)};
}

export const normaliseDigits=text=>text.replace(/[٠-٩۰-۹]/g,d=>String(d.charCodeAt(0)&15));
export function guideValue(text,[,,minimum=0.001,whole]){
  const clean=normaliseDigits(text.trim()).replace(/٫/g,'.').replace(/٬/g,',');
  if(!/^(?:\d+|\d{1,3}(?:,\d{3})+)(?:\.\d+)?$/.test(clean))return NaN;
  const value=Number(clean.replaceAll(',',''));
  return value>=minimum&&value<=1e8&&(!whole||Number.isInteger(value))?value:NaN;
}
export const searchKey=text=>normaliseDigits(text).normalize('NFKC').toLowerCase().replace(/[\u064B-\u065F\u0670ـ]/g,'')
  .replace(/[أإآٱ]/g,'ا').replace(/ى/g,'ي').replace(/ة/g,'ه').replace(/[^\p{L}\p{N}]+/gu,' ').trim();
