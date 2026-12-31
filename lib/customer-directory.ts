import {customerKeySql} from './shop-members';
import {qatarDate} from './tide-catalogue';

// Derive the directory from existing records. Do not create a second customer
// database, expose session/invite data, or treat an enquiry as marketing consent.
const pageSize=20;
const records=`WITH contacts AS (
 SELECT e.id,e.name,e.email,e.service,e.created_at,coalesce(nullif(e.member_key,''),${customerKeySql}) AS contact,
   CASE WHEN e.status IN ('new','reviewing','quoted') AND (
     SELECT max(d.expires_at) FROM quotes q JOIN quote_deliveries d ON d.quote_id=q.id
     WHERE q.enquiry_id=e.id AND d.status IN ('sent','expired'))<=?1 THEN 'expired' ELSE e.status END AS state,
   w.priority,w.assigned_to,w.follow_up_on,w.next_action,w.revision,w.is_test,p.name AS partner,p.role,'enquiry' AS record_type
 FROM enquiries e LEFT JOIN enquiry_workflow w ON w.enquiry_id=e.id
 LEFT JOIN partner_accounts p ON p.id=e.partner_id WHERE coalesce(w.is_test,0)=?2
 UNION ALL SELECT c.id,c.name,c.email,'contact',c.created_at,c.email_key,'contact',
   NULL,NULL,NULL,NULL,NULL,0,p.name,p.role,'contact'
 FROM vendor_contacts c JOIN partner_accounts p ON p.id=c.partner_id WHERE ?2=0
 UNION ALL SELECT o.id,o.customer,o.email,o.sku,o.created_at,o.email_key,o.state,
   NULL,NULL,NULL,NULL,NULL,0,p.name,p.role,'order'
 FROM vendor_orders o JOIN partner_accounts p ON p.id=o.partner_id WHERE ?2=0
)`;

export async function customerDirectory(db:D1Database,input:Record<string,unknown>){
 const {page=0,search='',group='all',contact='',tests=false}=input;
 if(typeof page!=='number'||!Number.isSafeInteger(page)||page<0||page>1_000_000||
    typeof search!=='string'||search.length>200||typeof contact!=='string'||contact.length>320||
    typeof tests!=='boolean'||typeof group!=='string'||!['all','members','guests','due','approved','referred'].includes(group))return null;
 const now=Date.now(),mode=Number(tests);
 if(contact){
   const [rows,total]=await db.batch([
     db.prepare(records+` SELECT id,name,email,service,created_at,state,priority,assigned_to,follow_up_on,next_action,
       revision,is_test,partner,role,record_type FROM contacts WHERE contact=?3 ORDER BY created_at DESC,id LIMIT ?4 OFFSET ?5`)
       .bind(now,mode,contact,pageSize,page*pageSize),
     db.prepare(records+' SELECT count(*) n FROM contacts WHERE contact=?3').bind(now,mode,contact)
   ]);
   return {items:rows.results,total:(total.results[0] as {n:number}).n,page,pageSize};
 }
 const base=records+`, ranked AS (
   SELECT *,row_number() OVER (PARTITION BY contact ORDER BY created_at DESC,id) AS rn FROM contacts
 ), people AS (
   SELECT contact,max(CASE WHEN rn=1 THEN name END) name,max(CASE WHEN rn=1 THEN email END) email,
     max(created_at) latest,sum(record_type='enquiry') enquiries,sum(record_type='order') orders,sum(state IN ('accepted','approved','paid','preparing','shipped','completed')) approved,count(partner) referred,
     sum(CASE WHEN follow_up_on<>'' AND follow_up_on<=?3 AND state NOT IN ('declined','expired') THEN 1 ELSE 0 END) due,
     max(instr(lower(name||' '||email||' '||id||' '||coalesce(partner,'')||' '||coalesce(assigned_to,'')),?4)) hit
   FROM ranked GROUP BY contact
 ), directory AS (
   SELECT coalesce(p.contact,m.email_key) contact,coalesce(nullif(m.display_name,''),p.name,'') name,
     coalesce(m.address,p.email,m.email_key) email,m.joined_at joined,coalesce(p.latest,m.joined_at) latest,
     coalesce(p.enquiries,0) enquiries,coalesce(p.orders,0) orders,coalesce(p.approved,0) approved,coalesce(p.referred,0) referred,coalesce(p.due,0) due
   FROM people p FULL OUTER JOIN shop_members m ON m.email_key=p.contact
   WHERE (?2=0 OR p.contact IS NOT NULL) AND (?4='' OR p.hit>0 OR
     instr(lower(coalesce(m.display_name,'')||' '||coalesce(m.address,'')||' '||coalesce(m.email_key,p.contact)),?4)>0)
 ), filtered AS (SELECT * FROM directory WHERE ?5='all' OR (?5='members' AND joined IS NOT NULL)
   OR (?5='guests' AND joined IS NULL) OR (?5='due' AND due>0) OR (?5='approved' AND approved>0)
   OR (?5='referred' AND referred>0))`;
 const args=[now,mode,qatarDate(new Date(now)),search.trim().toLowerCase(),group];
 const [rows,total]=await db.batch([
   db.prepare(base+' SELECT * FROM filtered ORDER BY latest DESC,contact LIMIT ?6 OFFSET ?7').bind(...args,pageSize,page*pageSize),
   db.prepare(base+` SELECT count(*) total,count(joined) members,count(CASE WHEN due>0 THEN 1 END) due,
     count(CASE WHEN approved>0 THEN 1 END) approved FROM filtered`).bind(...args)
 ]);
 return {items:rows.results,...(total.results[0] as Record<string,number>),page,pageSize};
}
