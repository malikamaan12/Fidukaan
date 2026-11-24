// Use the same orthographic camera and packing positions on devices without WebGL.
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
    const {packaging,plan,lines,selected,arranging,hover,cardCanvas}=state,colour=palette[packaging];
    const faces=[];
    function face(points,fill,edge,img){
      const vertices=points.map(v=>project(...v));
      faces.push({vertices,fill,edge,img,depth:vertices.reduce((n,p)=>n+p[2],0)/vertices.length});
    }
    const w=4.14,d=3.14,h=.96;
    face([[-w,-.13,-d],[w,-.13,-d],[w,-.13,d],[-w,-.13,d]],colour.paper,colour.edge);
    const outline=[[-w,-d],[w,-d],[w,d],[-w,d]];
    for(let i=0;i<4;i++){
      const a=outline[i],b=outline[(i+1)%4];
      face([[a[0],-.18,a[1]],[b[0],-.18,b[1]],[b[0],h,b[1]],[a[0],h,a[1]]],colour.wall,colour.edge);
    }
    if(packaging==='wood')face([[-4,.49,-5.65],[4,.49,-5.65],[4,.49,-3.12],[-4,.49,-3.12]],'#dfbe94',colour.edge);
    else face([[-w,5.65,-5.25],[w,5.65,-5.25],[w,h,-d],[-w,h,-d]],colour.wall,colour.edge);
    const cw=8/plan.columns,ch=6/plan.rows;
    const grid=(slot,scale,y,turn=0)=>{
      const x=-4+(slot%plan.columns+.5)*cw,z=-3+(Math.floor(slot/plan.columns)+.5)*ch;
      const angle=turn*Math.PI/180,ax=(turn%180?ch:cw)*scale/2,az=(turn%180?cw:ch)*scale/2;
      return [[-ax,-az],[ax,-az],[ax,az],[-ax,az]].map(([u,v])=>[x+u*Math.cos(angle)-v*Math.sin(angle),y,z+u*Math.sin(angle)+v*Math.cos(angle)]);
    };
    if(arranging)for(let slot=0;slot<plan.columns*plan.rows;slot++){
      face(grid(slot,.93,.02),slot===hover?'#e2efa2':colour.paper,slot===hover?'#294069':'#b6ada0');
    }
    for(const piece of plan.pieces){
      const slot=piece.key===selected&&hover!==null?hover:piece.slot;
      const coords=grid(slot,.80,.23,piece.turn),img=piece.key==='card'?cardCanvas:photo(lines[piece.line].sku);
      if(piece.key==='card'){
        for(const [near,far] of [[0,3],[1,2]])for(const axis of [0,2]){
          const a=coords[near][axis],b=coords[far][axis];coords[near][axis]=a*.87+b*.13;coords[far][axis]=a*.13+b*.87;
        }
      }
      face(coords,'#faf5e9',arranging&&piece.key===selected?'#1a48bd':'#aca394',img);
    }
    faces.sort((a,b)=>b.depth-a.depth);
    for(const f of faces){polygon(f.vertices,f.fill,f.edge);if(f.img)paintPhoto(f.vertices,f.img);}
  }
  return {
    mode:'canvas',
    resize(w,h){const ratio=Math.min(window.devicePixelRatio||1,1.5);width=canvas.width=Math.max(1,Math.round(w*ratio));height=canvas.height=Math.max(1,Math.round(h*ratio));},
    draw,
    dispose(){dead=true;for(const img of images.values())img.onload=null;images.clear();canvas.width=canvas.height=1;}
  };
}
