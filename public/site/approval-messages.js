// Keep the two drafts independent. Never put the PIN in a QR, the link draft,
// a saved URL or the DOM before a staff member asks to open that draft.
export function whatsappNumber(raw){
 const text=String(raw||'').trim()
  .replace(/[٠-٩۰-۹]/g,c=>String(c.charCodeAt(0)&15))
  .replace(/[\s().\-\u200e\u200f]/g,'');
 if(/^[34567]\d{7}$/.test(text))return '974'+text;
 const digits=text.replace(/^(?:\+|00)/,'');
 if(!/^[1-9]\d{7,14}$/.test(digits))return '';
 if(digits.startsWith('974'))return /^974[34567]\d{7}$/.test(digits)?digits:'';
 return digits.length===8&&text===digits?'':digits;
}

export function whatsappDraft(phone,kind,value,ar){
 const number=whatsappNumber(phone);
 if(!number)throw Error('phone');
 let message;
 if(kind==='link'&&/^https?:\/\/[^\s#]+#[\w-]+$/.test(value)){
  message=(ar?'تصميمك من دكان جاهز للمراجعة. سنرسل رمز الدخول في رسالة منفصلة.':'Your DUKAAN design is ready to review. Your PIN will follow in a separate message.')+'\n\n'+value;
 }else if(kind==='pin'&&/^\d{6}$/.test(value)){
  message=ar?'رمز دخولك لمراجعة تصميم دكان هو '+value+'\nيرجى عدم مشاركة الرمز.':'Your DUKAAN design review PIN is '+value+'\nPlease keep it private.';
 }else throw Error('draft');
 return 'https://wa.me/'+number+'?text='+encodeURIComponent(message);
}
