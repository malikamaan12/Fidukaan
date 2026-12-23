const num=(value,digits=2)=>value.toLocaleString('en-GB',{maximumFractionDigits:digits});
const amount=v=>'QAR '+num(v);
export const tools={
  layer:{
    title:'Fit square packs in a carton',
    fields:[['Usable length (mm)',400],['Usable width (mm)',300],['Pack side including spacing (mm)',102]],
    result:([length,width,side])=>{
      const across=Math.floor(length/side),deep=Math.floor(width/side);
      return num(across)+' × '+num(deep)+' = '+num(across*deep)+' packs per layer in a straight grid';
    }
  },
  score:{
    title:'Try the internal supplier scorecard',
    fields:[['Sample quality (0–5)',4,0],['Delivered cost (0–5)',3,0],['Delivery confidence (0–5)',5,0]],
    result:([q,c,d])=>Math.max(q,c,d)>5?'Use grades from 0 to 5.':
      num(q*8+c*7+d*5)+' out of 100 · quality '+num(q*8)+' / cost '+num(c*7)+' / delivery '+num(d*5)
  },
  box:{
    title:'Estimate the internal box size',
    fields:[['Width (mm)',95],['Depth (mm)',75],['Height (mm)',145],['Padding per side (mm)',10,0]],
    result:([w,d,h,p])=>[w,d,h].map(v=>num(v+2*p)).join(' × ')+' mm inside, before extra inserts'
  },
  cost:{
    title:'Compare your delivered cost',
    fields:[['Number of gifts',80,1,true],['Unit price (QAR)',42,0],['Shared costs (QAR)',440,0],['Packaging each (QAR)',0,0]],
    result:([qty,unit,fixed,pack])=>{
      const total=qty*(unit+pack)+fixed;
      return amount(total)+' total · '+amount(total/qty)+' per gift';
    }
  },
  budget:{
    title:'Find your spending limit per gift',
    fields:[['Total budget (QAR)',6000],['Recipients',120,1,true],['Shared costs (QAR)',480,0],['Packaging each (QAR)',4,0]],
    result:([budget,count,fixed,pack])=>{
      const left=budget-fixed-count*pack;
      return left<0?'Already over budget by '+amount(-left):amount(Math.floor(left*100/count)/100)+' available per item';
    }
  },
  batch:{
    title:'Plan separate production runs',
    fields:[['Pieces per run',16,1,true],['Colour A',60,0,true],['Colour B',60,0,true],['Colour C',60,0,true],['Colour D',60,0,true]],
    result:([capacity,...qty])=>{
      const total=qty.reduce((a,b)=>a+b,0);
      return num(total)+' pieces · '+qty.reduce((sum,n)=>sum+Math.ceil(n/capacity),0)+' separate runs · '+Math.ceil(total/capacity)+' if mixed';
    }
  },
  days:{
    title:'Estimate production days',
    fields:[['Finished gifts needed',300,1,true],['Packed per day',60,1,true],['Extra working days',2,0,true]],
    result:([qty,rate,extra])=>Math.ceil(qty/rate)+' production days · '+(Math.ceil(qty/rate)+extra)+' working days including your allowance'
  },
  cartons:{
    title:'Count cartons for two destinations',
    fields:[['Pieces per carton',20,1,true],['First stop',75,0,true],['Second stop',45,0,true]],
    result:([capacity,a,b])=>Math.ceil(a/capacity)+' + '+Math.ceil(b/capacity)+' = '+(Math.ceil(a/capacity)+Math.ceil(b/capacity))+' cartons packed by stop'
  },
  spares:{
    title:'Plan an event reserve',
    fields:[['Confirmed guests',180,1,true],['Late guests',8,0,true],['Replacements',3,0,true]],
    result:([a,b,c])=>num(a+b+c)+' gifts including '+num(b+c)+' in reserve'
  },
  scale:{
    title:'Calculate uniform scale',
    fields:[['Intended span (mm)',38.1],['Imported span (mm)',1.5]],
    result:([target,actual])=>num(target/actual,4)+'× · set scale to '+num(100*target/actual,3)+'%'
  },
  clearance:{
    title:'Check a centred fit',
    fields:[['Opening width (mm)',40.6],['Total insert width (mm)',40]],
    result:([opening,insert])=>opening<insert?'Too wide by '+num(insert-opening,3)+' mm':num(opening-insert,3)+' mm total · '+num((opening-insert)/2,3)+' mm per side'
  },
  shadow:{
    title:'Estimate a flat shadow',
    fields:[['Cut-out width (mm)',60],['Light to cut-out (mm)',80],['Light to wall (mm)',400]],
    result:([width,mask,wall])=>wall<=mask?'Place the wall beyond the cut-out.':'About '+num(width*wall/mask)+' mm wide with a point light and a parallel wall'
  }
};
