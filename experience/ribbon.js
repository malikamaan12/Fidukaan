// Project a twisting strip of ink across the approach section. Each quad has its own lit face.
export function makeRibbon(section, paused, signal) {
  const canvas=section.querySelector('.ink-ribbon'), ctx=canvas.getContext('2d');
  if(!ctx) return null;
  let width=0,height=0,frame=0,time=0,last=0,progress=.43,visible=false;
  let aimX=0,aimY=0,x=0,y=0;
  const rtl=document.documentElement.dir==='rtl';
  const trail=Array.from({length:22},()=>({x:0,y:0}));
  let tipX=0,tipY=0,lastStroke=-Infinity,ink=0;

  function drawStroke(now,dt) {
    const fresh=now-lastStroke<130;
    ink=fresh?Math.min(1,ink+dt*10):Math.max(0,ink-dt*2.3);
    if(!ink)return;
    let tx=tipX,ty=tipY,previous=null;
    const follow=1-Math.exp(-dt*32);
    for(let i=0;i<trail.length;i++){
      const p=trail[i],u=i/(trail.length-1);
      const dx=(tx-p.x)*width,dy=(ty-p.y)*height;
      p.x+=(tx-p.x)*follow;p.y+=(ty-p.y)*follow;
      tx=p.x;ty=p.y;
      const length=Math.hypot(dx,dy);
      const half=Math.sin(Math.PI*u)**.72*Math.min(22,Math.min(width,height)*.024,length*1.5)*ink;
      const ox=-dy/Math.max(.01,length)*half,oy=dx/Math.max(.01,length)*half;
      const cx=p.x*width,cy=p.y*height;
      const edge=[cx-ox,cy-oy,cx+ox,cy+oy];
      if(previous){
        ctx.fillStyle='rgba(22,53,200,'+ink+')';
        ctx.beginPath();ctx.moveTo(previous[0],previous[1]);ctx.lineTo(edge[0],edge[1]);
        ctx.lineTo(edge[2],edge[3]);ctx.lineTo(previous[2],previous[3]);ctx.closePath();ctx.fill();
        ctx.strokeStyle='rgba(100,161,255,'+ink+')';ctx.lineWidth=1.5;
        ctx.beginPath();ctx.moveTo(previous[0],previous[1]);ctx.lineTo(edge[0],edge[1]);ctx.stroke();
      }
      previous=edge;
    }
  }
  function draw(now) {
    frame=0;
    if(!visible || document.hidden || signal.aborted)return;
    const elapsed=Math.min(.04,(now-(last||now-16))/1000); last=now;
    if(!paused)time+=elapsed;
    x+=(aimX-x)*Math.min(1,elapsed*8); y+=(aimY-y)*Math.min(1,elapsed*8);
    ctx.clearRect(0,0,width,height);
    const quads=[];
    let previous;
    const turn=progress*Math.PI*.95+x*.26;
    for(let i=0;i<=128;i++) {
      const u=i/128,theta=u*Math.PI*2.28-2.1;
      const h=Math.sin(theta+turn);
      const drift=Math.sin(time*.63+theta*.45)*.018;
      let cx=width*(.57+.265*Math.cos(theta)+.10*(u-.5)+.055*h+drift+x*.065);
      if(rtl)cx=width-cx;
      const cy=height*(.46+.32*h+.14*(u-.5)+y*.075);
      const z=Math.sin(theta+.8)*.75;
      const twist=theta*1.55+turn+time*.13;
      const band=Math.min(width,height)*.046*(.50+.5*Math.sin(Math.PI*u));
      const dx=Math.cos(twist)*band,dy=Math.sin(twist)*band;
      const pair=[cx-dx,cy-dy,cx+dx,cy+dy,z];
      if(previous)quads.push({a:previous,b:pair,z:(previous[4]+z)/2,l:.5+.5*Math.cos(twist-.75)});
      previous=pair;
    }
    quads.sort((a,b)=>a.z-b.z);
    for(const {a,b,l} of quads) {
      ctx.fillStyle=ctx.strokeStyle='rgb('+Math.round(13+l*41)+','+Math.round(53+l*59)+','+Math.round(170+l*78)+')';
      ctx.beginPath();ctx.moveTo(a[0],a[1]);ctx.lineTo(a[2],a[3]);ctx.lineTo(b[2],b[3]);ctx.lineTo(b[0],b[1]);ctx.closePath();
      ctx.fill();ctx.lineWidth=.7;ctx.stroke();
    }
    if(!paused)drawStroke(now,elapsed);
    if(!paused)frame=requestAnimationFrame(draw);
  }
  function requestDraw(){if(!frame&&visible&&!document.hidden)frame=requestAnimationFrame(draw);}
  const resizer=new ResizeObserver(()=>{
    width=canvas.clientWidth; height=canvas.clientHeight;
    const ratio=Math.min(devicePixelRatio||1,1.4);
    canvas.width=Math.round(width*ratio);canvas.height=Math.round(height*ratio);
    ctx.setTransform(ratio,0,0,ratio,0,0);requestDraw();
  });
  resizer.observe(canvas);
  const observer=new IntersectionObserver(([entry])=>{
    visible=entry.isIntersecting;
    if(visible)requestDraw();else{cancelAnimationFrame(frame);frame=last=0;}
  });
  observer.observe(section);
  section.addEventListener('pointermove',e=>{
    if(paused || e.pointerType==='touch')return;
    const sectionBox=section.getBoundingClientRect();
    aimX=(e.clientX-sectionBox.left)/sectionBox.width*2-1;aimY=(e.clientY-sectionBox.top)/sectionBox.height*2-1;
    const box=canvas.getBoundingClientRect();
    if(e.clientX<box.left || e.clientX>box.right || e.clientY<box.top || e.clientY>box.bottom)return;
    tipX=(e.clientX-box.left)/box.width;tipY=(e.clientY-box.top)/box.height;
    if(!ink)for(const p of trail){p.x=tipX;p.y=tipY;}
    lastStroke=performance.now();
  },{signal,passive:true});
  section.addEventListener('pointerleave',()=>{aimX=aimY=0;},{signal});
  document.addEventListener('visibilitychange',requestDraw,{signal});
  signal.addEventListener('abort',()=>{observer.disconnect();resizer.disconnect();cancelAnimationFrame(frame);},{once:true});
  return {
    setProgress(p){if(!paused){progress=p;requestDraw();}},
    setPaused(value){paused=value;cancelAnimationFrame(frame);frame=last=0;if(!paused)requestDraw();}
  };
}
