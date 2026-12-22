import {tokenHash} from './quote-mail';
import {qatarDate} from './tide-catalogue';
const sources=['direct','search','social','referral','email','invite'];
const stages=['view','design','bag','quote','contact','film','object','fallback','suggestion','register','engaged','options'];
const reserved=['home','shop','collection','help','bag','builder','other'];
const DAY=86400000;
type Visit={stage:string;page:string;visitor:string;visit:string;source:string;device:string;language:string};
export async function recordVisit(db:D1Database,e:Visit,now=Date.now()){
  if(!e||Object.keys(e).length!==7||[e.stage,e.page,e.visitor,e.visit,e.source,e.device,e.language].some(v=>typeof v!=='string')||!['ar','en'].includes(e.language)||
    !sources.includes(e.source)||!stages.includes(e.stage)||!['phone','desktop'].includes(e.device)||
    !/^[a-z0-9-]{1,96}$/.test(e.page)||![e.visit,e.visitor].every(id=>/^[a-f0-9]{32}$/.test(id)))return false;
  const day=qatarDate(new Date(now)),visitor=await tokenHash('browser/'+e.visitor),visit=await tokenHash(e.visitor+'/'+e.visit);
  // Store only known catalogue identifiers and fixed route labels. No raw URLs, form values or referrers.
  await db.prepare(`INSERT INTO visit_events(visitor,visit,at,day,stage,page,language,source,device)
    SELECT ?,?,?,?,?,CASE WHEN ? OR EXISTS(SELECT 1 FROM shop_product_versions WHERE sku_key=?) THEN ? ELSE 'other' END,?,?,?
    WHERE (SELECT count(*) FROM visit_events WHERE visit=? AND at>?)<90`)
    .bind(visitor,visit,now,day,e.stage,Number(reserved.includes(e.page)),e.page,e.page,e.language,e.source,e.device,visit,now-60000).run();
  return true;
}

export async function visitReport(db:D1Database,start:number,end:number,now=Date.now()){
  const from=Math.max(start,now-90*DAY),through=Math.min(end,now+1);
  const aggregate=`WITH sessions AS (
    SELECT visit,visitor,min(at) entry,min(day) first_day,count(*) actions,
      max(stage='engaged') engaged,sum(stage='view') views,
      min(CASE WHEN stage='view' AND page NOT IN ('home','shop','collection','help','bag','builder','other') THEN at END) product,
      max(CASE WHEN stage='bag' THEN at END) bag,
      max(CASE WHEN stage='quote' THEN at END) quote,
      max(stage='fallback') fallback,max(stage='film') video,max(stage='object') model,
      max(stage='suggestion') suggestion,max(stage='options') options,max(stage='register') register,
      max(source) source,max(device) device
    FROM visit_events WHERE at>=? AND at<? GROUP BY visit,visitor HAVING sum(stage='view')>0
  )`;
  const counts=await db.prepare(aggregate+` SELECT count(*) sessions,count(DISTINCT visitor) visitors,
    coalesce(sum(views),0) views,total(views=1 AND engaged=0 AND actions=1) bounces,
    total(product IS NOT NULL) products,total(product<=bag) bags,total(product<=quote) productQuotes,total(quote>=bag AND bag>=product) bagQuotes,
    total(quote IS NOT NULL) quotes,total(fallback) fallbacks,total(video) videos,total(model) models,
    total(suggestion) suggestions,total(options) options,total(register) registrations
    FROM sessions`).bind(from,through).first<Record<string,number>>();
  const retention=await db.prepare(`WITH visits AS (SELECT visitor,min(day) first_day,max(day) last_day FROM visit_events
    WHERE at>=? AND at<? AND stage='view' GROUP BY visitor),
    cohort AS (SELECT v.*, (SELECT min(day) FROM visit_events e WHERE e.visitor=v.visitor AND stage='view') first_seen FROM visits v)
    SELECT total(first_seen<last_day) returning_users,
      total(first_day=first_seen AND first_seen<=?) eligible,
      total(first_day=first_seen AND first_seen<=? AND EXISTS(SELECT 1 FROM visit_events e WHERE e.visitor=cohort.visitor AND stage='view'
        AND day>first_seen AND day<=date(first_seen,'+7 days') AND at<?)) retained FROM cohort`)
    .bind(from,through,qatarDate(new Date(through-8*DAY)),qatarDate(new Date(through-8*DAY)),through).first<Record<string,number>>();
  const channels=await db.prepare(aggregate+` SELECT source key,'source' kind,count(*) n,total(quote IS NOT NULL) conversions FROM sessions GROUP BY source
    UNION ALL SELECT device,'device',count(*),total(quote IS NOT NULL) FROM sessions GROUP BY device`).bind(from,through).all();
  const top=await db.prepare(`SELECT page key,count(*) n,count(DISTINCT visitor) people FROM visit_events
    WHERE at>=? AND at<? AND stage='view' AND page NOT IN ('home','shop','collection','help','bag','builder','other')
    GROUP BY page ORDER BY n DESC,page LIMIT 10`).bind(from,through).all();
  const daily=await db.prepare(`SELECT day,count(DISTINCT visitor) visitors,count(DISTINCT visit) sessions,count(*) views FROM visit_events
    WHERE at>=? AND at<? AND stage='view' GROUP BY day ORDER BY day`).bind(from,through).all();
  const members=await db.prepare(`SELECT count(*) verified,total(marketing='subscribed') opted FROM shop_members WHERE joined_at>=? AND joined_at<?`).bind(start,end).first();
  return {...counts,...retention,channels:channels.results,top:top.results,daily:daily.results,members};
}
