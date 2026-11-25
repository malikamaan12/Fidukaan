// Use the same orthographic camera and packing positions on devices without WebGL.
import {visibleColumns} from './packing-fit-view.js';
import {packingLidAngle,recipientLabelPose} from './packed-packaging.js';

const palette={
  kraft:{edge:'#977347',wall:'#c39c6b',paper:'#f4ebda'},
  cobalt:{edge:'#172d72',wall:'#2549ac',paper:'#f1c6d3'},
  wood:{edge:'#956e45',wall:'#cba475',paper:'#f2ead8'}
};

export function packingCanvas(canvas,project,invalidate){
  const ctx=canvas.getContext('2d'),images=new Map();
  let width=1,height=1,dead=false;
  function photo(sku){
    if(!images.has(sku)){
      const img=new Image();
      img.onload=()=>{if(!dead)invalidate();};
      img.src=globalThis.ServiceQuotes.shopImage(sku);images.set(sku,img);
    }
    const img=images.get(sku);return img.complete&&img.naturalWidth?img:null;
  }
  function polygon(points,fill,stroke){
    ctx.beginPath();points.forEach(([x,y],i)=>i?ctx.lineTo(x*width,y*height):ctx.moveTo(x*width,y*height));ctx.closePath();
    ctx.fillStyle=fill;ctx.fill();
    if(stroke){ctx.strokeStyle=stroke;ctx.lineWidth=Math.max(1,width/650);ctx.stroke();}
  }
  function paintPhoto(points,img){
    if(!img?.width||!img.height)return;
    const [a,b,,d]=points;ctx.save();
    ctx.transform((b[0]-a[0])*width/img.width,(b[1]-a[1])*height/img.width,
      (d[0]-a[0])*width/img.height,(d[1]-a[1])*height/img.height,a[0]*width,a[1]*height);
    ctx.drawImage(img,0,0,img.width,img.height);ctx.restore();
  }
  function draw(state){
    ctx.clearRect(0,0,width,height);
    const {packaging,plan,lines,selected,arranging,hover,cardCanvas,recipientCanvas,measured}=state,colour=palette[packaging];
    const faces=[];
    function face(points,fill,edge,img,background=false){
      const vertices=points.map(v=>project(...v));
      const f={vertices,fill,edge,img,depth:background?2:vertices.reduce((n,p)=>n+p[2],0)/vertices.length};
      faces.push(f);return f;
    }
    function corners(x,z,width,depth,y,turn=0){
      const angle=turn*Math.PI/180,ax=(turn%180?depth:width)/2,az=(turn%180?width:depth)/2;
      return [[-ax,-az],[ax,-az],[ax,az],[-ax,az]].map(([u,v])=>[x+u*Math.cos(angle)-v*Math.sin(angle),y,z+u*Math.sin(angle)+v*Math.cos(angle)]);
    }
    function solid(x,z,width,depth,base,height,turn,img,fill='#e2d3bc',edge='#a39482'){
      const bottom=corners(x,z,width,depth,base,turn),top=corners(x,z,width,depth,base+height,turn);
      for(let i=0;i<4;i++)face([bottom[i],bottom[(i+1)%4],top[(i+1)%4],top[i]],fill,edge);
      face(top,fill,edge,img);
    }
    const w=4.14,d=3.14,h=measured?.wall??.96;
    face([[-w,-.13,-d],[w,-.13,-d],[w,-.13,d],[-w,-.13,d]],colour.paper,colour.edge,null,true);
    const outline=[[-w,-d],[w,-d],[w,d],[-w,d]];
    for(let i=0;i<4;i++){
      const a=outline[i],b=outline[(i+1)%4];
      face([[a[0],-.18,a[1]],[b[0],-.18,b[1]],[b[0],h,b[1]],[a[0],h,a[1]]],colour.wall,colour.edge);
    }
    let lid;
    if(packaging==='wood')lid=face([[-3.9,4.55,-7.03],[4.16,4.55,-7.03],[4.16,-.1,-3.26],[-3.9,-.1,-3.26]],'#dfbe94',colour.edge);
    else{
      const angle=packingLidAngle(packaging,!!measured),edgeY=h-Math.sin(angle)*5.94,edgeZ=-3.085+Math.cos(angle)*5.94;
      lid=face([[-w,edgeY,edgeZ],[w,edgeY,edgeZ],[w,h,-d],[-w,h,-d]],colour.wall,colour.edge);
    }
    if(recipientCanvas){
      const pos=recipientLabelPose(packaging,measured?.wall);
      const corners=[[-1,1],[1,1],[1,-1],[-1,-1]].map(([right,up])=>project(
        pos.x+right*pos.width/2,pos.y+up*pos.height/2*Math.cos(pos.angle),pos.z+up*pos.height/2*Math.sin(pos.angle)));
      const [a,b,,d]=corners;
      if((b[0]-a[0])*(d[1]-a[1])>(b[1]-a[1])*(d[0]-a[0]))lid.nameLabel=corners;
    }
    const cw=8/plan.columns,ch=6/plan.rows;
    const grid=(slot,scale,y,turn=0)=>{
      const x=-4+(slot%plan.columns+.5)*cw,z=-3+(Math.floor(slot/plan.columns)+.5)*ch;
      return corners(x,z,cw*scale,ch*scale,y,turn);
    };
    if(arranging)for(let slot=0;slot<plan.columns*plan.rows;slot++){
      face(grid(slot,.93,.02),slot===hover?'#e2efa2':colour.paper,slot===hover?'#294069':'#b6ada0');
    }
    const imageFor=piece=>piece.key==='card'?cardCanvas:photo(lines[piece.line].sku);
    if(measured&&!arranging){
      for(const item of measured.contents){
        if(item.compact){
          const x=item.x+(item.cols-1)*item.stepX/2,z=item.z+(item.rows-1)*item.stepZ/2;
          solid(x,z,item.spanX,item.spanZ,item.y,item.spanY,0,null,'#d1b799','#9b836d');
        }
        for(const [x,z] of visibleColumns(item)){
          const base=item.compact?item.y+(item.levels-1)*item.layerStep:item.y;
          const extent=item.compact?item.height:item.spanY;
          solid(x,z,item.width,item.depth,base,extent,item.turn,imageFor(item.piece));
        }
      }
      if(measured.tray){
        const tray=measured.tray;
        face(corners(tray.x,tray.z,tray.width,tray.depth,-.14),'#f0d2b6','#94603f',null,true);
        for(const sample of measured.samples){
          const img=imageFor(sample.piece);
          const aspect=img?.naturalWidth/img?.naturalHeight||img?.width/img?.height||1.4;
          const w=Math.min(1.94,1.34*aspect);
          solid(sample.x,sample.z,w,w/aspect,-.11,.08,0,img,'#f8ead9','#aa886b');
        }
      }
    }else for(const piece of plan.pieces){
      const slot=piece.key===selected&&hover!==null?hover:piece.slot;
      const coords=grid(slot,.80,.23,piece.turn),img=imageFor(piece);
      if(piece.key==='card'){
        for(const [near,far] of [[0,3],[1,2]])for(const axis of [0,2]){
          const a=coords[near][axis],b=coords[far][axis];coords[near][axis]=a*.87+b*.13;coords[far][axis]=a*.13+b*.87;
        }
      }
      face(coords,'#faf5e9',arranging&&piece.key===selected?'#1a48bd':'#aca394',img);
    }
    faces.sort((a,b)=>b.depth-a.depth);
    for(const f of faces){
      polygon(f.vertices,f.fill,f.edge);
      if(f.img)paintPhoto(f.vertices,f.img);
      if(f.nameLabel)paintPhoto(f.nameLabel,recipientCanvas);
    }
  }
  return {
    mode:'canvas',
    resize(w,h){const ratio=Math.min(window.devicePixelRatio||1,1.5);width=canvas.width=Math.max(1,Math.round(w*ratio));height=canvas.height=Math.max(1,Math.round(h*ratio));},
    draw,
    dispose(){dead=true;for(const img of images.values())img.onload=null;images.clear();canvas.width=canvas.height=1;}
  };
}
