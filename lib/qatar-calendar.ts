const day=24*60*60*1000;
const qatarZone=new Intl.DateTimeFormat('en-US',{timeZone:'Asia/Qatar',timeZoneName:'longOffset'});
function offsetAt(time:number) {
  const name=qatarZone.formatToParts(time).find(part=>part.type==='timeZoneName')!.value;
  if(name==='GMT')return 0;
  const [hours,minutes=0,seconds=0]=name.slice(4).split(':').map(Number);
  return (name[3]==='-'?-1:1)*(hours*3600+minutes*60+seconds)*1000;
}

// UTC midnight represents the requested calendar date. Find its first actual instant in Doha,
// including dates on which the historical offset changed at the edge of the day.
function qatarDayStart(midnight:number) {
  let low=midnight-day,high=midnight+day;
  const offset=offsetAt(low);
  if(offset===offsetAt(high))return midnight-offset;
  while(high-low>1){
    const middle=low+Math.floor((high-low)/2);
    if(middle+offsetAt(middle)>=midnight)high=middle;else low=middle;
  }
  return high;
}

function calendarDate(value:string|null,field:'from'|'to',invalid:(field:'from'|'to')=>Error) {
  if(value===null)return null;
  if(!/^(?!0000)\d{4}-\d{2}-\d{2}$/.test(value))throw invalid(field);
  const time=Date.parse(value+'T00:00:00.000Z');
  if(!Number.isFinite(time)||new Date(time).toISOString().slice(0,10)!==value)throw invalid(field);
  return time;
}

export function qatarDateBounds(from:string|null,to:string|null,invalid:(field:'from'|'to')=>Error) {
  const first=calendarDate(from,'from',invalid),last=calendarDate(to,'to',invalid);
  if(first!==null&&last!==null&&last<first)throw invalid('to');
  return {start:first===null?null:qatarDayStart(first),end:last===null?null:qatarDayStart(last+day)};
}

const qatarClock=new Intl.DateTimeFormat('en-GB',{timeZone:'Asia/Qatar',calendar:'gregory',numberingSystem:'latn',
  year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',second:'2-digit',hourCycle:'h23'});

export function qatarTimestamp(ms:number){
  const parts=Object.fromEntries(qatarClock.formatToParts(ms).map(({type,value})=>[type,value]));
  return `${parts.year.padStart(4,'0')}-${parts.month}-${parts.day} ${parts.hour}:${parts.minute}:${parts.second}`;
}
