import {guides} from './guide-pages';
import {guideManifest} from './guide-library.mjs';
import {assignment,draftPair,reviewPair,validatePair} from './guide-writer.mjs';
import {activeProduct} from './catalogue-store';
import {readAvailability} from './shop-availability-store';
import {shopProductOpen} from './shop-availability';
import {productSku} from './shop-urls';

type Schedule={enabled:number;launch_day:string};
type Job={slot:number;attempt:number;result:string;lease_until:number;published_at:number|null;updated_at:number};
type Recent={slug:string;title:string;titleAr:string};
type DB=D1Database;
const safeReasons=new Set(['quota','model','inference','format','length','thin','repeated','slug','language','duplicate','numbers','accuracy','translation','repetition','relevance','clarity','safety','review','unavailable','image','timeout']);
const dateInQatar=(ms:number)=>new Date(ms+3*3600000);
const dayKey=(ms:number)=>dateInQatar(ms).toISOString().slice(0,10);
const latestEdition=guides[0].date;

// An existing manually published edition gets only one commissioning pair.
// Every subsequent Sun–Thu starts a separate set of twenty durable slots.
export function editionAt(ms:number,launchDay:string){
  const local=dateInQatar(ms),day=dayKey(ms);
  const pilot=day===launchDay&&day===latestEdition;
  const active=local.getUTCDay()<5&&local.getUTCHours()>=7;
  return {day,pilot,target:pilot?1:active?20:0};
}
async function state(db:DB,ms:number){
  const day=dayKey(ms);
  const [settings,list]=await db.batch([
    db.prepare('SELECT enabled,launch_day FROM guide_schedule WHERE id=1'),
    db.prepare('SELECT slot,attempt,result,lease_until,published_at,updated_at FROM guide_publications WHERE day=? ORDER BY slot').bind(day)
  ]);
  const config=settings.results[0] as Schedule;
  const jobs=list.results as Job[];
  return {enabled:config.enabled===1,...editionAt(ms,config.launch_day),jobs};
}
export async function publicationStatus(db:DB,ms=Date.now()){
  const {enabled,day,target,jobs}=await state(db,ms);
  const last=jobs.slice().sort((a,b)=>b.updated_at-a.updated_at)[0];
  return {day,enabled,target,published:jobs.filter(j=>j.published_at).length,
    attempts:jobs.reduce((n,j)=>n+j.attempt,0),lastResult:last?.result||'waiting',
    lastActivity:last?new Date(last.updated_at).toISOString():null};
}
async function claim(db:DB,now:number){
  const {day,pilot,enabled,target,jobs}=await state(db,now);
  const cap=pilot?8:32;
  if(!target||!enabled||jobs.some(j=>j.lease_until>now||j.result==='quota')||jobs.reduce((n,j)=>n+j.attempt,0)>=cap)return;
  const remaining=Array.from({length:target},(_,slot)=>({slot,job:jobs.find(j=>j.slot===slot)}))
    .filter(({job})=>!job?.published_at&&(job?.attempt??0)<(pilot?8:5))
    .sort((a,b)=>(a.job?.attempt??0)-(b.job?.attempt??0));
  if(!remaining.length)return;
  const {slot,job}=remaining[0];
  const lease=crypto.randomUUID();
  // Two simultaneous invocations choose the same next slot. Only one can
  // acquire it. The attempt fence also rejects a delayed, stale tick.
  const r=await db.prepare(`INSERT INTO guide_publications
    (day,slot,attempt,lease,lease_until,result,updated_at) VALUES (?,?,1,?,?,'writing',?)
    ON CONFLICT(day,slot) DO UPDATE SET attempt=attempt+1,lease=excluded.lease,
    lease_until=excluded.lease_until,updated_at=excluded.updated_at,result='writing'
    WHERE published_at IS NULL AND lease_until<=? AND attempt=?`)
    .bind(day,slot,lease,now+300000,now,now,job?.attempt??0).run();
  if(r.meta.changes===1)return {lease,day,slot,pilot,attempt:(job?.attempt??0)+1};
}

export async function publishScheduledGuide(env:Cloudflare.Env,scheduledTime:number,clock:()=>number=Date.now){
  const {DB:db,AI:ai,ASSETS:assets}=env;
  if(!db||!ai||!assets)return;
  const qatar=dateInQatar(scheduledTime);
  const current=clock();
  // Older replay events cannot create a backdated article.
  if(dayKey(current)!==dayKey(scheduledTime)||qatar.getUTCHours()<7||qatar.getUTCDay()>=5||
    qatar.getUTCHours()===23&&qatar.getUTCMinutes()>=50)return;
  if(qatar.getUTCHours()>=8&&dayKey(current)!==latestEdition&&qatar.getUTCMinutes()%15!==0)return;
  const work=await claim(db,current);
  if(!work)return;
  const {day,slot,lease,attempt,pilot}=work;
  let phase='source';
  try{
    const plan=assignment(day,slot,attempt,guides,pilot);
    const source=plan.source;
    const [p,policy,recent]=await Promise.all([
      activeProduct(db,productSku(source.product)),readAvailability(db),
      db.prepare('SELECT slug,title,title_ar AS titleAr FROM guide_publications WHERE topic=? AND published_at IS NOT NULL ORDER BY published_at DESC LIMIT 45')
        .bind(plan.topic).all<Recent>()
    ]);
    if(!p||!shopProductOpen(p,policy))throw Error('unavailable');
    const image=await assets.fetch(new Request(new URL(source.image,'https://fidukaan.com'),{method:'HEAD'}));
    if(!image.ok||!image.headers.get('Content-Type')?.startsWith('image/'))throw Error('image');
    const siblings=guides.filter(g=>g.topic===plan.topic);
    const known=[...recent.results,...siblings];
    const titles=[...recent.results.slice(0,9),...siblings].map(g=>g.title);
    phase='draft';
    const draft=await draftPair(ai,plan,titles,attempt);
    phase='validate';
    const article=validatePair(draft,plan,day,known);
    if(guides.some(g=>g.slug===article.slug||g.title===article.title||g.ar.title===article.ar.title))throw Error('duplicate');
    phase='review';
    await reviewPair(ai,article,plan,titles,attempt);
    phase='commit';
    const now=clock();
    if(dayKey(now)!==day||now>=current+300000)throw Error('timeout');
    const preview=guideManifest([article])[0];
    const saved=await db.prepare(`UPDATE guide_publications SET slug=?,title=?,title_ar=?,topic=?,preview=?,content=?,
      published_at=?,updated_at=?,lease=NULL,lease_until=0,result='published'
      WHERE day=? AND slot=? AND lease=? AND published_at IS NULL AND visible=1
      AND EXISTS(SELECT 1 FROM guide_schedule WHERE id=1 AND enabled=1)`)
      .bind(article.slug,article.title,article.ar.title,article.topic,JSON.stringify(preview),
        JSON.stringify(article),now,now,day,slot,lease).run();
    if(saved.meta.changes===1)console.log('Bilingual guide published',day,slot,article.slug);
    else throw Error('cancelled');
  }catch(error){
    const note=error instanceof Error?error.message:'';
    const reason=safeReasons.has(note)?note:/UNIQUE constraint/.test(note)?'duplicate':'error';
    const result=reason==='quota'?'quota':phase+'-'+reason;
    console.warn('Bilingual guide held',day,slot,attempt,result);
    await db.prepare('UPDATE guide_publications SET result=?,lease=NULL,lease_until=0,updated_at=? WHERE day=? AND slot=? AND lease=? AND published_at IS NULL')
      .bind(result,clock(),day,slot,lease).run();
  }
}
