// Domain-separated HMACs keep the QR link, six digits and session independent.
// The approval_secret row is generated on installation and never returned by the API.
const enc=new TextEncoder();
const hex=(bytes:ArrayBuffer)=>Array.from(new Uint8Array(bytes),n=>n.toString(16).padStart(2,'0')).join('');
export async function approvalKey(db:D1Database){
 const row=await db.prepare('SELECT secret FROM approval_secret WHERE id=?').bind(1).first<{secret:string}>();
 if(!row?.secret)throw Error('Approval key unavailable');
 return crypto.subtle.importKey('raw',enc.encode(row.secret),{name:'HMAC',hash:'SHA-256'},false,['sign','verify']);
}
function sign(key:CryptoKey,context:string){
 return crypto.subtle.sign('HMAC',key,enc.encode(context));
}
export async function linkFor(key:CryptoKey,nonce:string){
 return hex(await sign(key,'link:'+nonce));
}
export type Gate={id:string,token:string|null,pin_nonce:string|null,link_nonce:string|null};
function binding(row:Gate){
 return row.id+':'+row.token+':'+(row.pin_nonce||'initial');
}
export async function pinFor(key:CryptoKey,row:Gate){
 const prefix=hex(await sign(key,'pin:'+binding(row))).slice(0,12);
 return String(parseInt(prefix,16)%1000000).padStart(6,'0');
}
export async function sessionFor(key:CryptoKey,row:Gate,now:number){
 const until=now+30*60_000;
 return until+'.'+hex(await sign(key,'review:'+binding(row)+':'+until));
}
export async function validSession(key:CryptoKey,row:Gate,value:string,now:number){
 const parts=/^(\d{13})\.([0-9a-f]{64})$/.exec(value);
 if(!parts||Number(parts[1])<=now)return false;
 const bytes=Uint8Array.from(parts[2].match(/../g)!,s=>parseInt(s,16));
 return crypto.subtle.verify('HMAC',key,bytes,enc.encode('review:'+binding(row)+':'+parts[1]));
}
export async function unlock(db:D1Database,key:CryptoKey,row:Gate,pin:unknown,now:number){
 if(typeof pin!=='string'||!/^\d{6}$/.test(pin))return {error:'incorrect'};
 // Reserve an attempt atomically, including simultaneous requests. A PIN
 // reset or new link invalidates both the reservation and all old sessions.
 const where=' WHERE id=? AND token=? AND pin_nonce IS ?';
 const args=[row.id,row.token,row.pin_nonce];
 const reserved=await db.prepare(`UPDATE approval_orders SET
   attempts=CASE WHEN reset_at<=? THEN 1 ELSE attempts+1 END,
   reset_at=CASE WHEN reset_at<=? THEN ? ELSE reset_at END`+where+
   ' AND (attempts<5 OR reset_at<=?)').bind(now,now,now+15*60_000,...args,now).run();
 if(!reserved.meta.changes)return {error:'locked'};
 const expected=await pinFor(key,row);
 // Compare through the platform's MAC verifier rather than a digit-by-digit check.
 const proof=await sign(key,'check:'+expected);
 if(!await crypto.subtle.verify('HMAC',key,proof,enc.encode('check:'+pin)))return {error:'incorrect'};
 await db.prepare('UPDATE approval_orders SET attempts=0,reset_at=0'+where).bind(...args).run();
 return {session:await sessionFor(key,row,now)};
}
