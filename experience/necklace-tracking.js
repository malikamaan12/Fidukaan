const clamp=(v,lo,hi)=>Math.max(lo,Math.min(v,hi));
const mid=(a,b)=>({x:(a.x+b.x)/2,y:(a.y+b.y)/2});
const visible=(p,min)=>p && Number.isFinite(p.x) && Number.isFinite(p.y) && (p.visibility??1)>=min;

// MediaPipe supplies no neck joint. Locate the collar between the shoulder line
// and the mouth. Compute angles and widths in square source pixels.
export function locateNeck(points,aspect,world) {
  if (!points || !(aspect>0)) return null;
  const [a,b]=[points[11],points[12]];
  if (!visible(a,.62) || !visible(b,.62) || !visible(points[9],.52) || !visible(points[10],.52)) return null;
  const [left,right]=a.x<b.x ? [a,b] : [b,a];
  const dx=right.x-left.x,dy=(right.y-left.y)/aspect;
  const across=Math.hypot(dx,dy), angle=Math.atan2(dy,dx);
  if (across<.14 || dx<.12 || Math.abs(angle)>.72) return null;
  const shoulders=mid(left,right), mouth=mid(points[9],points[10]);
  const up=(shoulders.y-mouth.y)/aspect*Math.cos(angle)-(shoulders.x-mouth.x)*Math.sin(angle);
  if (up<across*.12 || up>across*1.15 || Math.abs(mouth.x-shoulders.x)>across*.57) return null;
  const left3=world?.[left===a?11:12],right3=world?.[left===a?12:11];
  const turn=left3 && right3 ? Math.atan2(right3.z-left3.z,Math.hypot(right3.x-left3.x,right3.y-left3.y))
    : Math.atan2((right.z??0)-(left.z??0),across);
  const yaw=Math.sign(turn)*clamp((Math.abs(turn)-.12)*.75,0,.55);
  const frontal=across/Math.cos(yaw);
  let span=.335*frontal;
  if (visible(points[7],.62) && visible(points[8],.62)) {
    const ears=Math.hypot(points[7].x-points[8].x,(points[7].y-points[8].y)/aspect);
    span=.72*span+.28*clamp(ears*.85,frontal*.26,frontal*.39);
  }
  // Shoulder landmarks lie below the neck on the outer arms. Climb toward
  // the mouth along the torso's vertical axis, with less lateral head motion.
  const cos=Math.cos(angle),sin=Math.sin(angle);
  const sideways=(mouth.x-shoulders.x)*cos+(mouth.y-shoulders.y)/aspect*sin;
  const x=shoulders.x+.27*sideways*cos+.60*up*sin;
  const y=shoulders.y+aspect*(.27*sideways*sin-.60*up*cos);
  if (x<.02 || x>.98 || y<.025 || y>.94) return null;
  return {x,y,span,angle,yaw};
}

export function smoothNeck(previous,next,time) {
  if (!previous || time-previous.time>430) return {...next,time};
  const dt=clamp(time-previous.time,1,220);
  const distance=Math.hypot(next.x-previous.x,next.y-previous.y)/Math.max(.04,previous.span);
  const follow=1-Math.exp(-dt/(distance>.2 ? 32 : 72)), stable=1-Math.exp(-dt/105);
  const mix=(key,gain)=>previous[key]+gain*(next[key]-previous[key]);
  return {x:mix('x',follow),y:mix('y',follow),span:mix('span',stable),
    angle:mix('angle',stable),yaw:mix('yaw',stable),time};
}

// The video uses centered object-fit:cover. Mirror the placement coordinates
// with the selfie feed while keeping the actual name upright and readable.
export function projectNeck(neck,videoWidth,videoHeight,width,height,mirror,placement=0,widthPercent=100) {
  if (!neck || !width || !height || !videoWidth || !videoHeight) return null;
  const scale=Math.max(width/videoWidth,height/videoHeight), w=videoWidth*scale,h=videoHeight*scale;
  const angle=mirror?-neck.angle:neck.angle, span=w*neck.span;
  const shift=span*placement/100;
  return {width,height,cx:(width-w)/2+(mirror ? 1-neck.x : neck.x)*w-Math.sin(angle)*shift,
    cy:(height-h)/2+neck.y*h+Math.cos(angle)*shift,span:span*widthPercent/100,
    angle,yaw:mirror?-neck.yaw:neck.yaw};
}
