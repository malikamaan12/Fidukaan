import {scryptSync} from 'node:crypto';
import {Buffer} from 'node:buffer';

export const validToken=(value:string)=>/^[a-f0-9]{64}$/.test(value);
export const usernamePattern=/^[a-z0-9][a-z0-9._-]{2,31}$/;
export const normalize=(value:unknown)=>typeof value==='string'?value.trim().toLowerCase():'';
export const hashPassword=(password:string,salt:string)=>scryptSync(password,Buffer.from(salt,'hex'),32,{
  N:32768,r:8,p:3,maxmem:48*1024*1024
});
// A conditional write reserves each attempt, including simultaneous requests.
export async function reserve(db:D1Database,bucket:string,max:number,window:number){
  const now=Date.now();
  const result=await db.prepare(`INSERT INTO studio_login_limits VALUES (?,1,?)
    ON CONFLICT(bucket) DO UPDATE SET
      attempts=CASE WHEN expires<=? THEN 1 ELSE attempts+1 END,
      expires=CASE WHEN expires<=? THEN excluded.expires ELSE expires END
    WHERE expires<=? OR attempts<?`).bind(bucket,now+window,now,now,now,max).run();
  return result.meta.changes===1;
}
