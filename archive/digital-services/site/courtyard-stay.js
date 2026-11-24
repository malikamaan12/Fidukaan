const courtyardRooms = {
  garden: {
    name: ['Garden Room','غرفة الحديقة'], capacity: 2, image: 'courtyard-garden',
    description: ['A king bed beside a shaded garden patio. Open the timber doors for a quiet morning outside.','سرير مزدوج كبير يجاور فناء حديقة مظلّلاً. افتح الباب الخشبي لتستمتع بصباح هادئ في الخارج.'],
    alt: ['A linen bed and timber doors opening onto a leafy patio','سرير بمفروشات كتّانية وأبواب خشبية تفتح على فناء أخضر']
  },
  palm: {
    name: ['Palm Suite','جناح النخيل'], capacity: 4, image: 'courtyard-palm',
    description: ['A king bed and a daybed beside the balcony. The sitting area looks into the palm canopy.','سرير مزدوج كبير وأريكة سريرية بجانب الشرفة. وتطلّ الجلسة على سعف النخيل.'],
    alt: ['A spacious suite with a bed, a blue daybed and palms beyond the window','جناح واسع يضمّ سريراً وأريكة زرقاء وتظهر خلف النافذة أشجار النخيل']
  }
};

function newCourtyardStay() {
  return {room:'garden', arrival:'', departure:'', guests:1, reviewed:false};
}

function courtyardToday(now = new Date()) {
  const parts = new Intl.DateTimeFormat('en', {timeZone:'Asia/Qatar',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(now);
  const date = Object.fromEntries(parts.map(part => [part.type,part.value]));
  return `${date.year}-${date.month}-${date.day}`;
}

function courtyardDay(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return NaN;
  const date = new Date(value + 'T00:00:00Z');
  return Number.isFinite(+date) && date.toISOString().slice(0,10) === value ? +date : NaN;
}

function courtyardStayCheck(stay, today = courtyardToday()) {
  const arrival = courtyardDay(stay.arrival), departure = courtyardDay(stay.departure);
  const errors = {};
  if (!Number.isFinite(arrival) || arrival < courtyardDay(today)) errors.arrival = ['Choose today or a later arrival date.','اختر اليوم أو تاريخاً لاحقاً للوصول.'];
  if (!Number.isFinite(departure) || departure <= arrival) errors.departure = ['Choose a departure date after arrival.','اختر تاريخ مغادرة بعد تاريخ الوصول.'];
  const capacity = courtyardRooms[stay.room].capacity;
  if (!Number.isInteger(stay.guests) || stay.guests < 1 || stay.guests > capacity) errors.guests = ['Choose a guest count within the room capacity.','اختر عدد ضيوف ضمن سعة الغرفة.'];
  return {errors, nights:(departure-arrival)/86400000};
}

function courtyardRoomChoice(stay, key) {
  if (!Object.hasOwn(courtyardRooms,key) || key === stay.room) return;
  stay.room = key;
  stay.guests = Math.min(stay.guests,courtyardRooms[key].capacity);
  stay.reviewed = false;
}

function courtyardFormatDate(value) {
  return new Intl.DateTimeFormat(lang === 'ar' ? 'ar-QA' : 'en-GB', {calendar:'gregory',day:'numeric',month:'short',year:'numeric',timeZone:'UTC'}).format(courtyardDay(value));
}

function courtyardArt(project, step, stay) {
  const tr = studioText, room = courtyardRooms[stay.room], copy = project.states[step];
  const number = n => Number(n).toLocaleString(lang==='ar'?'ar-QA':'en-GB');
  const capacity = tr('Sleeps up to ' + number(room.capacity),room.capacity===2 ? 'تتسع لشخصين' : 'يتّسع لأربعة أشخاص');
  if (step===0) return `<div class="pf-site-demo pf-courtyard-arrival">
    <img src="portfolio/courtyard.webp" width="1320" height="880" alt="${tr('Sunlight passes through the arched courtyard of the guesthouse.','تعبر أشعّة الشمس أقواس فناء بيت الضيافة.')}">
    <span class="pf-site-brand">${projectText(project.name)}</span>
    <div class="pf-site-text"><h3>${projectText(copy.title)}</h3><p>${projectText(copy.body)}</p>
    <button class="pf-stay-action" type="button" data-stay-step="1">${tr('Explore the rooms','اكتشف الغرف')}</button></div></div>`;
  if (step===1) return `<div class="pf-rooms"><div class="pf-room-options" role="group" aria-label="${projectText(copy.title)}">
    ${Object.entries(courtyardRooms).map(([key,r])=>`<button type="button" data-room="${key}" aria-pressed="${stay.room===key}" aria-controls="pf-room-detail">${projectText(r.name)}</button>`).join('')}</div>
    <div id="pf-room-detail"><img class="pf-room-photo" src="portfolio/${room.image}.webp" width="960" height="640" alt="${projectText(room.alt)}">
    <div class="pf-room-copy"><span class="pf-capacity">${capacity}</span><h3>${projectText(room.name)}</h3><p>${projectText(room.description)}</p>
    <button class="pf-stay-action" type="button" data-stay-step="2">${tr('Plan this stay','خطّط لهذه الإقامة')}</button></div></div></div>`;
  const checked = courtyardStayCheck(stay);
  if (stay.reviewed && Object.keys(checked.errors).length===0) {
    const details = [[tr('Room','الغرفة'),projectText(room.name)],[tr('Arrival','الوصول'),courtyardFormatDate(stay.arrival)],[tr('Departure','المغادرة'),courtyardFormatDate(stay.departure)],[tr('Nights','عدد الليالي'),number(checked.nights)],[tr('Guests','عدد الضيوف'),number(stay.guests)]];
    return `<div class="pf-stay-panel pf-stay-review"><h3 tabindex="-1" data-stay-heading>${tr('Your sample stay enquiry','معاينة طلب إقامتك')}</h3>
      <dl>${details.map(([label,value])=>`<div><dt>${label}</dt><dd>${value}</dd></div>`).join('')}</dl>
      <p>${tr('Practice enquiry. No reservation or message has been sent.','هذا طلب تجريبي. لم يُرسَل أي حجز أو رسالة.')}</p>
      <button type="button" class="pf-stay-action" data-stay-edit>${tr('Edit stay details','عدّل تفاصيل الإقامة')}</button></div>`;
  }
  const today = courtyardToday(), arrival = courtyardDay(stay.arrival);
  const after = Number.isFinite(arrival) && stay.arrival>=today ? arrival : courtyardDay(today);
  const minDeparture = new Date(after+86400000).toISOString().slice(0,10);
  return `<form class="pf-stay-panel" data-stay-form novalidate>
    <h3 tabindex="-1" data-stay-heading>${projectText(copy.title)}</h3><p class="pf-form-room">${projectText(room.name)} · ${capacity}</p>
    <p>${tr('Choose dates and guests to preview a practice enquiry.','اختر التواريخ وعدد الضيوف لمعاينة طلب تجريبي.')}</p>
    <div class="pf-stay-fields"><label>${tr('Arrival','الوصول')}<input name="arrival" type="date" required min="${today}" value="${esc(stay.arrival)}" aria-describedby="pf-arrival-error"><span id="pf-arrival-error" data-error="arrival"></span></label>
    <label>${tr('Departure','المغادرة')}<input name="departure" type="date" required min="${minDeparture}" value="${esc(stay.departure)}" aria-describedby="pf-departure-error"><span id="pf-departure-error" data-error="departure"></span></label>
    <label>${tr('Guests','عدد الضيوف')}<select name="guests" aria-describedby="pf-guests-error">${Array.from({length:room.capacity},(_,i)=>`<option value="${i+1}" ${stay.guests===i+1?'selected':''}>${number(i+1)}</option>`).join('')}</select><span id="pf-guests-error" data-error="guests"></span></label></div>
    <button type="submit" class="pf-stay-action">${tr('Preview stay enquiry','عاين طلب الإقامة')}</button>
    <button type="button" class="pf-text-link" data-stay-step="1">${tr('Change room','غيّر الغرفة')}</button></form>`;
}

function bindCourtyard(art, stay, select, announce, signal) {
  let attempted = false;
  function showErrors(form, errors) {
    for (const name of ['arrival','departure','guests']) {
      const control = form.elements.namedItem(name);
      control.setAttribute('aria-invalid',String(Boolean(errors[name])));
      form.querySelector('[data-error="'+name+'"]').textContent = errors[name] ? projectText(errors[name]) : '';
    }
  }
  function syncFields(form) {
    stay.arrival = form.elements.arrival.value;
    stay.departure = form.elements.departure.value;
    stay.guests = Number(form.elements.guests.value);
    stay.reviewed = false;
    const today = courtyardToday();
    const base = Math.max(courtyardDay(stay.arrival)||0,courtyardDay(today));
    form.elements.departure.min = new Date(base+86400000).toISOString().slice(0,10);
  }
  art.addEventListener('input',event=>{
    const form = event.target.closest('[data-stay-form]');
    if (!form) return;
    syncFields(form);
    if (attempted) showErrors(form,courtyardStayCheck(stay).errors);
  },{signal});
  art.addEventListener('submit',event=>{
    const form = event.target;
    if (!form.matches('[data-stay-form]')) return;
    event.preventDefault();
    syncFields(form);
    const {errors} = courtyardStayCheck(stay), first = Object.keys(errors)[0];
    if (first) {
      attempted = true;
      showErrors(form,errors);
      form.elements.namedItem(first).focus();
      announce(projectText(errors[first]));
      return;
    }
    attempted = false;
    stay.reviewed = true;
    select(2);
    art.querySelector('[data-stay-heading]').focus();
  },{signal});
  art.addEventListener('click',event=>{
    const button = event.target.closest('button');
    if (!button) return;
    if (button.hasAttribute('data-room')) {
      courtyardRoomChoice(stay,button.dataset.room);
      select(1);
      art.querySelector('[data-room="'+stay.room+'"]').focus({preventScroll:true});
      announce(projectText(courtyardRooms[stay.room].description));
    } else if (button.hasAttribute('data-stay-step') || button.hasAttribute('data-stay-edit')) {
      const step = button.hasAttribute('data-stay-edit') ? 2 : Number(button.dataset.stayStep);
      if (step===2) stay.reviewed = false;
      attempted = false;
      select(step);
      art.querySelector('[data-stay-heading], [data-room][aria-pressed="true"]')?.focus();
    }
  },{signal});
}
