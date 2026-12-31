import {object,reject,revisionOf,stringField} from './partner-data';
import {photoType} from './catalogue-gallery';

type SettingsRow={
  beneficiary:string;fawran:string;iban:string;tap_enabled:number;fawran_enabled:number;
  iban_enabled:number;qr_enabled:number;qr_key:string|null;revision:number;updated_at:number;
};
const methods=['tap','fawran','iban','qr'] as const;
export const qrLimit=1024*1024;

export function tapConfigured(config:Cloudflare.Env){
  return !!(config.TAP_MERCHANT_ID&&config.TAP_SECRET_KEY?.startsWith('sk_live_')&&/^https:\/\/[a-z0-9.-]+$/i.test(config.TAP_RETURN_ORIGIN||''));
}

function defaultQr(config:Cloudflare.Env){
  const path=config.DUKAAN_QR_PATH||'';
  return /^\/[\w/-]+\.(png|jpg|webp|gif)$/i.test(path)&&!path.startsWith('//')?path:'';
}

// Only the preview endpoint needs the image bytes. No gateway secret is returned.
export async function settings(db:D1Database,config:Cloudflare.Env){
  const saved=await db.prepare('SELECT beneficiary,fawran,iban,tap_enabled,fawran_enabled,iban_enabled,qr_enabled,qr_key,revision,updated_at FROM payment_settings WHERE id=1')
    .first<SettingsRow>();
  const beneficiary=(saved?.beneficiary??config.DUKAAN_BENEFICIARY??'').trim();
  const fawran=saved?.fawran??config.DUKAAN_FAWRAN??'';
  const iban=saved?.iban??config.DUKAAN_IBAN??'';
  const qrKey=saved?saved.qr_key:defaultQr(config)?'default':null;
  const qr=qrKey==='default'?defaultQr(config):qrKey?'/api/payment-qr?id='+qrKey:'';
  const tapReady=tapConfigured(config);
  const enabled={
    tap:tapReady&&(!saved||!!saved.tap_enabled),
    fawran:!!(beneficiary&&fawran&&(!saved||saved.fawran_enabled)),
    iban:!!(beneficiary&&iban&&(!saved||saved.iban_enabled)),
    qr:!!(beneficiary&&qr&&(!saved||saved.qr_enabled))
  };
  return {beneficiary,fawran,iban,qr,qrKey,tapReady,enabled,revision:saved?.revision??0,updatedAt:saved?.updated_at??null};
}

export async function paymentOptions(db:D1Database,config:Cloudflare.Env){
  const p=await settings(db,config);
  return {tap:p.enabled.tap,revision:p.revision,
    ...(p.enabled.fawran||p.enabled.iban||p.enabled.qr?{beneficiary:p.beneficiary}:{}),
    ...(p.enabled.fawran?{fawran:p.fawran}:{}),...(p.enabled.iban?{iban:p.iban}:{}),...(p.enabled.qr?{qr:p.qr}:{})};
}

export async function paymentsEnabled(db:D1Database,config:Cloudflare.Env){
  const options=await paymentOptions(db,config);
  return Boolean(options.tap||options.fawran||options.iban||options.qr);
}

function digits(value:string){
  return value.replace(/[٠-٩]/g,d=>String(d.charCodeAt(0)-1632)).replace(/[۰-۹]/g,d=>String(d.charCodeAt(0)-1776));
}
function validIban(value:string){
  if(!/^QA\d{2}[A-Z]{4}[A-Z0-9]{21}$/.test(value))return false;
  let remainder=0;
  for(const ch of value.slice(4)+value.slice(0,4)){
    const n=parseInt(ch,36);
    remainder=(remainder*(n<10?10:100)+n)%97;
  }
  return remainder===1;
}
function fawranId(raw:string){
  const value=digits(raw);
  if(!value)return '';
  const phone=value.replace(/[\s()-]/g,'');
  if(/^(?:\+?974|00974)?\d{8}$/.test(phone))return '+974'+phone.slice(-8);
  if(/^[A-Za-z][A-Za-z0-9_.-]{1,34}$/.test(value))return value;
  return reject('invalid_fawran',400,'fawran');
}

export async function saveSettings(db:D1Database,config:Cloudflare.Env,actor:string,body:unknown,file?:File){
  const d=object(body,'settings'),enabled=object(d.enabled,'enabled');
  const prior=await settings(db,config);
  const rev=revisionOf(d.revision);
  if(rev!==prior.revision)return reject('revision_conflict',409);
  for(const key of methods)if(typeof enabled[key]!=='boolean')return reject('invalid_field',400,key);
  if(enabled.tap&&!prior.tapReady)return reject('tap_unavailable',400,'tap');
  const beneficiary=stringField(d.beneficiary,'beneficiary',140,false);
  if(/[\u202a-\u202e\u2066-\u2069]/.test(beneficiary))return reject('invalid_field',400,'beneficiary');
  const fawran=fawranId(stringField(d.fawran,'fawran',40,false));
  const iban=digits(stringField(d.iban,'iban',48,false)).replace(/\s/g,'').toUpperCase();
  if((enabled.fawran||enabled.iban||enabled.qr)&&!beneficiary)return reject('missing_beneficiary',400,'beneficiary');
  if(enabled.fawran&&!fawran)return reject('invalid_fawran',400,'fawran');
  if((iban||enabled.iban)&&!validIban(iban))return reject('invalid_iban',400,'iban');
  if(file&&d.removeQr)return reject('invalid_photo',400,'qr');
  let qrKey=d.removeQr===true?null:prior.qrKey;
  let type:string|null=null,bytes:ArrayBuffer|null=null;
  if(file){
    if(file.size>qrLimit)return reject('photo_limit',413,'qr');
    type=await photoType(file).catch(()=>reject('invalid_photo',400,'qr'));
    if(file.type!==type)return reject('invalid_photo',400,'qr');
    bytes=await file.arrayBuffer();
    qrKey=crypto.randomUUID();
  }
  if(enabled.qr&&!qrKey)return reject('missing_qr',400,'qr');
  const changes:string[]=methods.filter(m=>enabled[m]!==prior.enabled[m]).map(m=>m+'_enabled');
  if(prior.beneficiary!==beneficiary)changes.push('beneficiary');
  if(prior.fawran!==fawran)changes.push('fawran');
  if(prior.iban!==iban)changes.push('iban');
  if(prior.qrKey!==qrKey)changes.push('qr');
  const now=Date.now(),replace=!!file||d.removeQr===true;
  const values=[beneficiary,fawran,iban,...methods.map(m=>Number(enabled[m])),qrKey,rev+1,now,actor];
  // Keep metadata, QR replacement and the audit entry on the same committed revision.
  const write=rev===0
    ?db.prepare(`INSERT OR IGNORE INTO payment_settings
      (id,beneficiary,fawran,iban,tap_enabled,fawran_enabled,iban_enabled,qr_enabled,qr_key,revision,updated_at,updated_by,qr_type,qr_image)
      VALUES(1,?,?,?,?,?,?,?,?,?,?,?,?,?)`).bind(...values,type,bytes)
    :db.prepare(`UPDATE payment_settings SET beneficiary=?,fawran=?,iban=?,tap_enabled=?,fawran_enabled=?,iban_enabled=?,
      qr_enabled=?,qr_key=?,revision=?,updated_at=?,updated_by=?${replace?',qr_type=?,qr_image=?':''}
      WHERE id=1 AND revision=?`).bind(...values,...(replace?[type,bytes]:[]),rev);
  const history=db.prepare('INSERT INTO payment_settings_history SELECT ?,?,?,? WHERE changes()=1')
    .bind(rev+1,JSON.stringify(changes),now,actor);
  const [result]=await db.batch([write,history]);
  if(!result.meta.changes)return reject('revision_conflict',409);
  return settings(db,config);
}
