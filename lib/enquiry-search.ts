import { lastReminderRun } from './quote-reminders';
import {qatarDate} from './tide-catalogue';

const states=['new','reviewing','quoted','changes_requested','accepted','declined','expired'];
const labels:Record<string,string>={
  new:'New جديد',reviewing:'Reviewing قيد المراجعة',quoted:'Quoted تم إرسال العرض',changes_requested:'Changes requested تعديلات مطلوبة',
  accepted:'Accepted Approved مقبول معتمد',declined:'Declined مرفوض',expired:'Expired منتهي الصلاحية',
  'studio-question':'Studio question سؤال للاستوديو',storefront:'Dukaan shop متجر دكان',gifts:'Custom gifts jewellery هدايا مجوهرات',decor:'Decor ديكور',
  '3d-printing':'3D printing طباعة ثلاثية الأبعاد','uv-printing':'UV printing الطباعة بالأشعة فوق البنفسجية',
  seo:'SEO تحسين محركات البحث',social:'Social media التواصل الاجتماعي',websites:'Website building تصميم المواقع',
  software:'Custom software برمجيات',ai:'AI solutions الذكاء الاصطناعي',video:'Video production إنتاج الفيديو'
};
export async function enquirySearch(db:D1Database,params:URLSearchParams) {
  const q=(params.get('q')||'').trim().toLowerCase(),service=params.get('service')||'',status=params.get('status')||'';
  const queue=params.get('queue')||'',tests=params.get('tests')||'all';
  if(!['','due','urgent','unplanned'].includes(queue)||!['all','live','test'].includes(tests))return null;
  const limit=Number(params.get('limit')??(params.has('view')?50:500));
  if(q.length>250||service.length>100||(status&&!states.includes(status))||!Number.isInteger(limit)||limit<1||limit>500)return null;
  const scope=JSON.stringify([q,service,status,limit,queue,tests]);
  let maximum:number,time:number,afterTime:number|null=null,afterId='';
  if(params.has('cursor')){
    try{
      const token=params.get('cursor')!;
      if(token.length>1400)return null;
      const [s,m,t,c,id]=JSON.parse(token);
      if(s!==scope||![m,t,c].every(n=>Number.isSafeInteger(n)&&n>=0)||typeof id!=='string'||!id||id.length>150)return null;
      maximum=m;time=t;afterTime=c;afterId=id;
    }catch{return null;}
  }else{
    maximum=Number(await db.prepare('SELECT COALESCE(MAX(rowid),0) AS maximum FROM enquiries').first<number>('maximum'));
    time=Date.now();
  }
  const aliases=Object.entries(labels).filter(([,names])=>q&&names.toLowerCase().includes(q)).map(([id])=>id);
  const base=`WITH candidates AS (
    SELECT e.id,e.name,e.email,e.service,e.language,e.created_at,COALESCE(w.priority,'normal') AS priority,
      COALESCE(w.follow_up_on,'') AS follow_up_on,COALESCE(w.assigned_to,'') AS assigned_to,
      COALESCE(w.next_action,'') AS next_action,COALESCE(w.is_test,0) AS is_test,
      CASE WHEN e.status IN ('new','reviewing','quoted') AND (
        SELECT MAX(d.expires_at) FROM quotes q JOIN quote_deliveries d ON d.quote_id=q.id
        WHERE q.enquiry_id=e.id AND d.status IN ('sent','expired'))<=?1 THEN 'expired' ELSE e.status END AS state
    FROM enquiries e LEFT JOIN enquiry_workflow w ON w.enquiry_id=e.id WHERE e.rowid<=?2 AND (?3='' OR e.service=?3)
      AND (?10='all' OR (?10='test' AND w.is_test=1) OR (?10='live' AND COALESCE(w.is_test,0)=0))
  ), searched AS (SELECT * FROM candidates WHERE (?4='' OR state=?4) AND
    (?5='' OR instr(lower(name),?5)>0 OR instr(lower(email),?5)>0 OR instr(lower(id),?5)>0 OR instr(lower(service),?5)>0
      OR instr(state,?5)>0 OR instr(lower(assigned_to),?5)>0 OR service IN (SELECT value FROM json_each(?6)) OR state IN (SELECT value FROM json_each(?6)))),
  matched AS (SELECT * FROM searched WHERE ?11='' OR (?11='due' AND follow_up_on<>'' AND follow_up_on<=?12 AND state NOT IN ('declined','expired'))
    OR (?11='urgent' AND priority='urgent' AND state NOT IN ('declined','expired'))
    OR (?11='unplanned' AND follow_up_on='' AND state IN ('new','reviewing','changes_requested'))) `;
  const args=[time,maximum,service,status,q,JSON.stringify(aliases),afterTime,afterId,limit+1,tests,queue,qatarDate(new Date(time))];
  const [rows,count,services,summary]=await db.batch([
    db.prepare(base+`SELECT id,name,email,service,language,created_at,state AS status,priority,follow_up_on,assigned_to,next_action,is_test FROM matched
      WHERE (?7 IS NULL OR (created_at,id)<(?7,?8)) ORDER BY created_at DESC,id DESC LIMIT ?9`).bind(...args),
    db.prepare(base+'SELECT COUNT(*) AS matched,(SELECT COUNT(*) FROM enquiries WHERE rowid<=?2) AS total FROM matched').bind(...args),
    db.prepare('SELECT DISTINCT service FROM enquiries WHERE rowid<=?').bind(maximum),
    db.prepare(base+`SELECT COUNT(*) AS total,COUNT(CASE WHEN state='new' THEN 1 END) AS new,
      COUNT(CASE WHEN follow_up_on<>'' AND follow_up_on<=?12 AND state NOT IN ('declined','expired') THEN 1 END) AS due,
      COUNT(CASE WHEN priority='urgent' AND state NOT IN ('declined','expired') THEN 1 END) AS urgent,
      COUNT(CASE WHEN follow_up_on='' AND state IN ('new','reviewing','changes_requested') THEN 1 END) AS unplanned FROM searched`).bind(...args)
  ]);
  const total=count.results[0] as {matched:number;total:number};
  const enquiries=rows.results.slice(0,limit) as {created_at:number;id:string}[];
  const end=enquiries.at(-1);
  return {enquiries,...total,nextCursor:end&&rows.results.length>limit?JSON.stringify([scope,maximum,time,end.created_at,end.id]):null,
    summary:summary.results[0],today:qatarDate(new Date(time)),
    recordedServices:(services.results as {service:string}[]).map(r=>r.service),reminderRun:await lastReminderRun(db)};
}
