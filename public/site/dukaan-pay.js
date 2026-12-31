// Shared by signed-in orders and accepted, token-protected quotes.
function dukaanPaymentPanel(methods,method,paid,language,escape){
  const t=(en,ar)=>language==='ar'?ar:en;
  if(paid)return `<p role="status">${t('Payment received by DUKAAN.','استلم دكان الدفعة.')}</p>`;
  if(method&&method!=='tap')return `<p role="status">${t('Reference submitted. DUKAAN will check the payment before delivery.','تم إرسال المرجع. سيتحقق دكان من الدفعة قبل التسليم.')}</p>`;
  const options=methods||{};
  const bank=method?[]:['fawran','iban','qr'].filter(k=>options[k]);
  if(method==='tap'&&!options.tap)return `<p role="status">${t('Contact DUKAAN to check your pending payment.','تواصل مع دكان للتحقق من الدفعة المعلّقة.')}</p>`;
  if(!bank.length&&!options.tap)return `<p>${t('Payment is unavailable. Please contact DUKAAN.','الدفع غير متاح حالياً. تواصل مع دكان.')}</p>`;
  const labels={fawran:t('Fawran','فوراً'),iban:t('IBAN transfer','تحويل عبر الآيبان'),qr:t('Scan QR code','مسح رمز QR')};
  const revision=`<input type="hidden" name="settingsRevision" value="${Number(options.revision||0)}">`;
  return `<section class="dukaan-pay">
    <h3>${t('Pay DUKAAN','الدفع لدكان')}</h3>
    <p>${t('Pay the full total once. Delivery follows payment verification.','ادفع الإجمالي مرة واحدة. يتم التسليم بعد التحقق من الدفع.')}</p>
    ${options.tap?`<form data-write="checkout">${revision}<input type="hidden" name="method" value="tap">
      <button class="primary vs-primary" type="submit">${method?t('Check or resume Tap payment','تحقق من الدفع عبر Tap أو أكمله'):t('Pay online with Tap','الدفع الإلكتروني عبر Tap')}</button><p role="status"></p></form>`:''}
    ${bank.map(k=>`<details><summary>${labels[k]}</summary>
      <p>${t('Beneficiary','المستفيد')} · <bdi>${escape(options.beneficiary)}</bdi></p>
      ${k==='qr'?`<img class="dukaan-qr" width="240" height="240" src="${escape(options.qr)}" alt="${t('DUKAAN payment QR','رمز الدفع لدكان')}">`:`<p dir="ltr"><strong>${escape(options[k])}</strong></p>`}
      <form data-write="checkout" autocomplete="off">${revision}<input type="hidden" name="method" value="${k}">
        <label>${t('Bank transaction reference','رقم مرجع العملية البنكية')}<input name="reference" dir="ltr" required minlength="4" maxlength="90"></label>
        <small>${t('Enter the reference from the completed transfer. Never enter a PIN or verification code.','أدخل رقم مرجع التحويل المكتمل فقط. لا تدخل الرقم السري أو رمز التحقق.')}</small>
        <button class="primary vs-primary" type="submit">${t('Submit for verification','إرسال للتحقق')}</button><p role="status"></p>
      </form></details>`).join('')}
  </section>`;
}
