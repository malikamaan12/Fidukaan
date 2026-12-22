(()=>{
  const ar=new URLSearchParams(location.search).get('lang')==='ar',t=(a,b)=>ar?b:a;
  const [challenge,link]=location.hash.slice(1).split('.');
  history.replaceState(null,'',location.pathname+location.search);
  document.documentElement.lang=ar?'ar':'en';document.documentElement.dir=ar?'rtl':'ltr';
  const h=document.querySelector('h1'),p=document.querySelector('p'),button=document.querySelector('button'),a=document.querySelector('a');
  a.href=ar?'/ar':'/en';a.textContent=t('Return to Dukaan','العودة إلى دكان');
  const invalid=()=>{h.textContent=t('Request a fresh link','اطلب رابطًا جديدًا');p.textContent=t('This link is incomplete, expired or already used.','الرابط غير مكتمل أو منتهي الصلاحية أو مستخدم.');button.hidden=true;a.hidden=false;};
  if(!/^[a-f0-9-]{36}$/.test(challenge)||!/^[a-f0-9]{64}$/.test(link))return invalid();
  h.textContent=t('Confirm your email','أكّد بريدك الإلكتروني');
  p.textContent=t('Continue if you requested a sign-in link from Dukaan on this device.','تابع إذا طلبت رابط تسجيل الدخول من دكان على هذا الجهاز.');
  button.textContent=t('Verify and sign in','تأكيد البريد والدخول');button.hidden=false;
  button.onclick=async()=>{
    button.disabled=true;
    try{
      const res=await fetch('/api/offers',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'verify',challenge,link})});
      if(res.status===400)return invalid();
      if(!res.ok)throw new Error();
      location.replace(a.href);
    }catch{button.disabled=false;p.textContent=t('Connection interrupted. Please try again.','انقطع الاتصال. حاول من جديد.');}
  };
})();
