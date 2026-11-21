/* Each concept has a permanent address. English and Arabic share the same sample states. */
const digitalProjects = {
  websites: {
    slug: 'courtyard-house',
    name: ['Courtyard House', 'بيت الفناء'],
    category: ['Web design', 'تصميم المواقع'],
    summary: ['A bilingual guesthouse website built around the choice of a room.', 'موقع لبيت ضيافة يبدأ فيه الزائر باختيار غرفته، بالعربية أو الإنجليزية.'],
    brief: ['A guesthouse in Doha needs a way for visitors to see the rooms and ask about a stay on their phone.', 'يحتاج بيت ضيافة في الدوحة إلى موقع يتيح للزائر مشاهدة الغرف والاستفسار عن إقامته من الهاتف.'],
    approach: ['The courtyard sets the mood on arrival. Each room has a short description, and the enquiry carries the guest’s choice through to the host.', 'يستقبل الفناء الزائر في الصفحة الأولى. ولكل غرفة وصف قصير، وينتقل اختيار الضيف مع استفساره إلى فريق الاستقبال.'],
    deliverables: [['Bilingual page layouts', 'تصاميم صفحات باللغتين'], ['Room selection', 'واجهة اختيار الغرف'], ['Stay enquiry flow', 'مسار الاستفسار عن الإقامة']],
    sample: ['Explore the guest website', 'تصفّح نموذج موقع الضيافة'],
    states: [
      {tab:['Arrival','الوصول'], title:['A house around a courtyard.','بيت يلتفّ حول فنائه.'], body:['A quiet address in Doha, with rooms opening onto the shade.','مكان هادئ في الدوحة تفتح غرفه أبوابها على ظلال الفناء.']},
      {tab:['The room','الغرفة'], title:['The garden room.','غرفة الحديقة.'], body:['A room for two, with a shaded terrace and a view of the water.','غرفة لشخصين، مع شرفة مظللة وإطلالة على الماء.']},
      {tab:['Stay enquiry','طلب الإقامة'], title:['Plan your stay.','خطّط لإقامتك.'], body:['The garden room is selected. The host would confirm dates and availability.','تم اختيار غرفة الحديقة. يؤكد فريق الاستقبال المواعيد وتوافر الغرفة.']}
    ]
  },
  social: {
    slug: 'after-hours-coffee',
    name: ['After Hours Coffee', 'قهوة بعد الغروب'],
    category: ['Social media', 'التواصل الاجتماعي'],
    summary: ['One cold brew launch told through three social posts.', 'إطلاق قهوة باردة عبر ثلاثة منشورات، لكل منها دور في الحملة.'],
    brief: ['An independent coffee shop wants to introduce an evening cold brew and give followers a reason to visit.', 'يريد مقهى مستقل تقديم مشروب قهوة بارد للمساء ودعوة المتابعين إلى تذوّقه.'],
    approach: ['A tight crop hints at the ingredient. The launch post reveals the drink, then a story turns the same shoot into a question for followers.', 'تلمّح لقطة قريبة إلى المكوّن، ثم يكشف منشور الإطلاق عن المشروب. وتتحوّل صورة من الجلسة نفسها إلى سؤال للمتابعين في القصة.'],
    deliverables: [['Launch art direction', 'الإخراج الفني للإطلاق'], ['Three post formats', 'ثلاث صيغ للمنشورات'], ['English and Arabic captions', 'نصوص منشورات باللغتين']],
    sample: ['Browse the campaign', 'تصفّح الحملة'],
    states: [
      {tab:['Teaser','التشويق'], title:['Something is steeping.','شيءٌ لذيذ يُحضّر.'], body:['Cardamom, cold brew and the last light of the day.','هيل وقهوة باردة وآخر خيوط النهار.']},
      {tab:['Launch post','منشور الإطلاق'], title:['After hours, over ice.','بعد الغروب، مع الثلج.'], body:['A cold brew for slow evenings. Ask for the cardamom blend at the counter.','قهوة باردة لأمسية على مهل. اسأل عن خلطة الهيل عند الطلب.']},
      {tab:['Story','القصة'], title:['How do you take it?','كيف تحب قهوتك؟'], body:['The story invites followers to choose between straight cold brew and a splash of milk.','ندعو المتابعين في القصة إلى الاختيار بين القهوة الباردة السادة وقليل من الحليب.']}
    ]
  },
  seo: {
    slug: 'sidra-bakehouse',
    name: ['Sidra Bakehouse', 'مخبز سدرة'],
    category: ['SEO', 'تحسين محركات البحث'],
    summary: ['Three local searches, each with a useful page to land on.', 'ثلاث عمليات بحث محلية، تقود كلٌّ منها إلى صفحة تجيب عن سؤال الزائر.'],
    brief: ['People looking for a neighbourhood bakery in Doha ask different questions about its menu, opening hours and location.', 'يبحث أهل الحي عن قائمة المخبز وأوقات عمله وموقعه في الدوحة، ولكل سؤال إجابة مختلفة.'],
    approach: ['We mapped each question to a bilingual page and wrote a distinct title and description. The samples show how the pages could appear in search.', 'خصّصنا لكل سؤال صفحة باللغتين وكتبنا لها عنواناً ووصفاً. توضّح النماذج كيف يمكن أن تبدو هذه الصفحات في نتائج البحث.'],
    deliverables: [['Search intent map', 'خريطة نوايا البحث'], ['Bilingual page titles', 'عناوين صفحات باللغتين'], ['Local page structure', 'هيكل الصفحات المحلية']],
    sample: ['Explore the search previews', 'استكشف معاينات البحث'],
    states: [
      {tab:['Find the bakery','موقع المخبز'], query:['neighbourhood bakery in Doha','مخبز في الدوحة'], title:['Visit Sidra Bakehouse in Doha','زُر مخبز سدرة في الدوحة'], body:['Find the entrance, see nearby landmarks and plan your visit to the neighbourhood bakery.','اعرف موقع المدخل وأقرب المعالم وخطّط لزيارتك إلى مخبز الحي.'], path:'visit'},
      {tab:['See the menu','قائمة المخبوزات'], query:['cardamom buns in Doha','لفائف الهيل في الدوحة'], title:['Cardamom buns and sourdough | Sidra Bakehouse','لفائف الهيل وخبز العجين المخمّر | مخبز سدرة'], body:['Explore the morning bakes and see what goes into our cardamom buns.','تصفّح مخبوزات الصباح وتعرّف إلى مكوّنات لفائف الهيل.'], path:'menu'},
      {tab:['Opening hours','ساعات العمل'], query:['Sidra Bakehouse opening hours','أوقات عمل مخبز سدرة'], title:['Opening hours | Sidra Bakehouse','أوقات العمل | مخبز سدرة'], body:['Check the bakery’s weekly opening times before heading over.','اطّلع على جدول ساعات العمل الأسبوعي قبل التوجّه إلى المخبز.'], path:'hours'}
    ]
  },
  software: {
    slug: 'print-room',
    name: ['The Print Room', 'غرفة الطباعة'],
    category: ['Custom software', 'البرمجيات المخصّصة'],
    summary: ['A production board that keeps artwork, print jobs and collection in one place.', 'لوحة تجمع ملفات التصميم وأعمال الطباعة ومواعيد الاستلام في مكان واحد.'],
    brief: ['A print studio receives artwork in messages and keeps job dates in a spreadsheet. The team needs to see what to prepare next.', 'يستقبل استوديو طباعة التصاميم في الرسائل ويحفظ المواعيد في جدول منفصل. يحتاج الفريق إلى معرفة العمل التالي.'],
    approach: ['One job ticket follows a set of welcome cards from artwork approval to the collection desk. Each stage names the person responsible and their next action.', 'ترافق بطاقة عمل واحدة طلب بطاقات الترحيب من اعتماد التصميم إلى التسليم. وتُبيّن في كل مرحلة المسؤول والخطوة التالية.'],
    deliverables: [['Production board', 'لوحة الإنتاج'], ['Job ticket', 'بطاقة العمل'], ['Collection handoff', 'نموذج التسليم']],
    sample: ['Follow a print job', 'تتبّع طلب طباعة'],
    states: [
      {tab:['Proofing','مراجعة التصميم'], title:['Review the artwork','مراجعة ملف التصميم'], body:['The designer checks the trim and approves the final proof.','يراجع المصمّم حدود القص ويعتمد النسخة النهائية.'], owner:['Designer','المصمّم']},
      {tab:['In print','قيد الطباعة'], title:['Run the print batch','تنفيذ دفعة الطباعة'], body:['The operator matches the approved proof and checks the first sheet.','يطابق مشغّل الطابعة الورقة الأولى مع النسخة المعتمدة.'], owner:['Print operator','مشغّل الطابعة']},
      {tab:['Collection','الاستلام'], title:['Pack for collection','تجهيز الطلب للاستلام'], body:['The studio lead checks the count and hands the packed cards to reception.','يتحقق مسؤول الاستوديو من العدد ويسلّم البطاقات المغلّفة إلى الاستقبال.'], owner:['Studio lead','مسؤول الاستوديو']}
    ]
  },
  ai: {
    slug: 'bilingual-desk',
    name: ['The Bilingual Desk', 'مكتب الاستفسارات'],
    category: ['AI solutions', 'حلول الذكاء الاصطناعي'],
    summary: ['An enquiry assistant that prepares a reply for a team member to review.', 'مساعد للاستفسارات يُعدّ مسودة رد يراجعها أحد أعضاء الفريق.'],
    brief: ['An events team receives short enquiries with missing details in English and Arabic. Someone needs to collect enough information to prepare a useful reply.', 'يستقبل فريق فعاليات رسائل قصيرة بالعربية والإنجليزية تنقصها تفاصيل أساسية. ويحتاج إلى جمع ما يكفي لصياغة رد مفيد.'],
    approach: ['The example separates the customer’s words, the details still needed and a suggested reply. A team member reviews the draft before sending.', 'يفصل النموذج بين رسالة العميل والمعلومات الناقصة والرد المقترح. يراجع أحد أعضاء الفريق المسودة قبل إرسالها.'],
    deliverables: [['Enquiry categories', 'تصنيف الاستفسارات'], ['Bilingual response drafts', 'مسودّات رد باللغتين'], ['Human review step', 'خطوة مراجعة بشرية']],
    sample: ['Explore example replies', 'استكشف أمثلة الردود'],
    states: [
      {tab:['New enquiry','استفسار جديد'], query:['Can you help with our team event?','هل يمكنكم مساعدتنا في فعالية للفريق؟'], title:['Ask for the date and guest count','طلب الموعد وعدد الحضور'], body:['Of course. Which date do you have in mind, and how many guests are you expecting?','يسعدنا ذلك. ما التاريخ الذي تفكّرون فيه، وكم شخصاً تتوقّعون حضوره؟']},
      {tab:['Missing detail','معلومة ناقصة'], query:['We expect 30 guests in March.','نتوقّع حضور ٣٠ شخصاً في مارس.'], title:['Clarify the venue','الاستفسار عن المكان'], body:['Thank you. Have you chosen a venue, or would you like us to suggest one?','شكراً لكم. هل اخترتم مكاناً للفعالية أم تودّون أن نقترح عليكم مكاناً؟']},
      {tab:['Request a change','طلب تعديل'], query:['Can we change the event date?','هل يمكننا تعديل تاريخ الفعالية؟'], title:['Pass the change to the coordinator','إحالة التعديل إلى المنسّق'], body:['Please share your booking reference and preferred date so our coordinator can check availability.','يرجى مشاركة مرجع الحجز والتاريخ المناسب لكم ليتحقق المنسّق من التوافر.']}
    ]
  },
  video: {
    slug: 'first-light',
    name: ['First Light', 'مع أول ضوء'],
    category: ['Video production', 'إنتاج الفيديو'],
    summary: ['A nine-second motion study following a wooden dhow out to sea.', 'دراسة بصرية من تسع ثوانٍ تتبع مركباً خشبياً في رحلته إلى البحر.'],
    brief: ['Tell a short story about the Gulf coast that can be understood with the sound off.', 'سرد حكاية قصيرة عن ساحل الخليج يمكن فهمها من الصورة وحدها.'],
    approach: ['Three AI-assisted storyboard frames move from a coil of rope to a sail catching the wind and an open horizon. A timed cut tests the pacing.', 'تنتقل ثلاث لقطات أُعدّت بمساعدة الذكاء الاصطناعي من حبل ملفوف إلى شراع يلتقط الريح ثم إلى الأفق. يجمعها مونتاج قصير لاختبار الإيقاع.'],
    deliverables: [['Storyboard', 'لوحة القصة'], ['AI-assisted keyframes', 'لقطات بمساعدة الذكاء الاصطناعي'], ['Silent nine-second edit', 'مونتاج صامت من تسع ثوانٍ']],
    sample: ['Watch the motion study', 'شاهد الدراسة البصرية'],
    states: [
      {tab:['The detail','التفصيل'], title:['Rope on deck','الحبل على السطح'], body:['A close shot opens on the rope and timber of the dhow.','تبدأ اللقطة القريبة بالحبل وخشب المركب.']},
      {tab:['The sail','الشراع'], title:['Catching the wind','التقاط الريح'], body:['The sail fills the frame as sunlight reaches the bow.','يملأ الشراع الإطار مع وصول ضوء الشمس إلى مقدّمة المركب.']},
      {tab:['The horizon','الأفق'], title:['Open water','عرض البحر'], body:['The final wide shot leaves the dhow against the morning skyline.','تترك اللقطة الواسعة الأخيرة المركب أمام أفق المدينة عند الصباح.']}
    ]
  }
};

function digitalProjectFor(service, slug) {
  if (!Object.hasOwn(digitalProjects, service)) return null;
  const project = digitalProjects[service];
  return project.slug === slug ? project : null;
}
