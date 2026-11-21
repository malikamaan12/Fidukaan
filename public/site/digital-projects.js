/* Each concept has a permanent address. English and Arabic share the same sample states. */
const digitalCategories = {
  websites: ['Web design', 'تصميم المواقع'],
  social: ['Social media', 'التواصل الاجتماعي'],
  seo: ['SEO', 'تحسين محركات البحث'],
  software: ['Custom software', 'البرمجيات المخصّصة'],
  ai: ['AI solutions', 'حلول الذكاء الاصطناعي'],
  video: ['Video production', 'إنتاج الفيديو']
};

const digitalProjects = {
  websites: [
    {
      slug: 'courtyard-house',
      name: ServiceQuotes.definitions.websites.projects['courtyard-house'],
      summary: ['A bilingual guesthouse website built around the choice of a room.', 'موقع لبيت ضيافة يبدأ فيه الزائر باختيار غرفته، بالعربية أو الإنجليزية.'],
      brief: ['A guesthouse in Doha needs a way for visitors to see the rooms and ask about a stay on their phone.', 'يحتاج بيت ضيافة في الدوحة إلى موقع يتيح للزائر مشاهدة الغرف والاستفسار عن إقامته من الهاتف.'],
      approach: ['The courtyard sets the mood on arrival. Each room has a short description, and a stay preview brings the room, dates and guest count together.', 'يستقبل الفناء الزائر في الصفحة الأولى. ولكل غرفة وصف قصير، وتجمع معاينة طلب الإقامة بين الغرفة والتواريخ وعدد الضيوف.'],
      deliverables: [['Bilingual page layouts', 'تصاميم صفحات باللغتين'], ['Room selection', 'واجهة اختيار الغرف'], ['Stay enquiry flow', 'مسار الاستفسار عن الإقامة']],
      cover: 'courtyard', imprint: ['Guesthouse · Doha','بيت ضيافة · الدوحة'],
      sample: ['Explore the guest website', 'تصفّح نموذج موقع الضيافة'],
      states: [
        {tab:['Arrival','الوصول'], title:['A house around a courtyard.','بيت يلتفّ حول فنائه.'], body:['A quiet address in Doha, with rooms opening onto the shade.','مكان هادئ في الدوحة تفتح غرفه أبوابها على ظلال الفناء.']},
        {tab:['Rooms','الغرف'], title:['Choose your room','اختر غرفتك'], body:['Look inside the garden room or the palm suite.','اكتشف غرفة الحديقة أو جناح النخيل.']},
        {tab:['Stay enquiry','طلب الإقامة'], title:['Plan your stay','خطّط لإقامتك'], body:['Choose your dates and guest count to preview a sample enquiry.','اختر تواريخ الإقامة وعدد الضيوف لمعاينة طلب تجريبي.']}
      ]
    },
    {
      slug: 'tide-objects',
      name: ['Tide Objects', 'أواني مدّ'],
      summary: ['A ceramics catalogue where the shape, glaze and scale of each piece lead the page.', 'كتالوج خزف تُعرَض فيه كل قطعة من خلال شكلها وطلائها ومقاسها.'],
      brief: ['A small ceramics workshop needs an online collection that helps people compare pieces before asking the maker a question.', 'تريد ورشة خزف صغيرة عرض مجموعتها على الويب ليتمكّن الزائر من مقارنة القطع قبل التواصل مع الصانع.'],
      approach: ['Each object has its own photograph and a short note on how it feels or fits on the table. Visitors can move through the collection in either language.', 'لكل قطعة صورة ووصف قصير يشرح ملمسها أو مكانها على المائدة. ويمكن تصفّح المجموعة كاملة بأيٍّ من اللغتين.'],
      deliverables: [['Three product views','ثلاث صفحات عرض للقطع'], ['Material and size notes','تفاصيل الخامة والمقاس'], ['Bilingual catalogue copy','نصوص الكتالوج باللغتين']],
      sample: ['Browse the ceramics collection','تصفّح مجموعة الخزف'],
      cover: 'tide-cup',
      imprint: ['Studio ceramics','خزف يدوي'],
      states: [
        {tab:['Cup','الكوب'], title:['Cobalt cup','كوب الكوبالت'], body:['A small handled cup for morning coffee. The glossy glaze catches the light along the rim.','كوب صغير بمقبض لقهوة الصباح. يلتقط طلاؤه اللامع الضوء على امتداد الحافة.'], image:'tide-cup', alt:['Blue glazed ceramic coffee cup with a curved handle','كوب قهوة خزفي أزرق لامع بمقبض مقوّس'], material:['Glazed stoneware','خزف حجري مطلي'], size:['180 ml','١٨٠ مل']},
        {tab:['Bowl','الزبدية'], title:['Sand bowl','زبدية الرمل'], body:['A shallow, open bowl for dates or olives. The speckles in the clay show through the pale glaze.','زبدية واسعة وقليلة العمق للتمر أو الزيتون. تظهر حبيبات الطين من خلال الطلاء الفاتح.'], image:'tide-bowl', alt:['Shallow ivory ceramic bowl with a speckled finish','زبدية خزفية عاجية قليلة العمق بطلاء منقّط'], material:['Speckled stoneware','خزف حجري منقّط'], size:['18 cm across','قطرها ١٨ سم']},
        {tab:['Vase','المزهرية'], title:['Plum vase','مزهرية البرقوق'], body:['A slender vase for a single stem. Fine ribs draw the light down the plum-coloured surface.','مزهرية رشيقة لغصن واحد. تنساب الإضاءة على تضليعاتها الدقيقة ولونها البرقوقي.'], image:'tide-vase', alt:['Slender plum-coloured ribbed ceramic vase','مزهرية خزفية رفيعة مضلّعة بلون برقوقي'], material:['Ribbed glazed clay','طين مضلّع ومطلي'], size:['24 cm tall','ارتفاعها ٢٤ سم']}
      ]
    }
  ],
  social: [
    {
      slug: 'after-hours-coffee',
      name: ServiceQuotes.definitions.social.projects['after-hours-coffee'],
      summary: ['One cold brew launch told through three social posts.', 'إطلاق قهوة باردة عبر ثلاثة منشورات، لكل منها دور في الحملة.'],
      brief: ['An independent coffee shop wants to introduce an evening cold brew and give followers a reason to visit.', 'يريد مقهى مستقل تقديم مشروب قهوة بارد للمساء ودعوة المتابعين إلى تذوّقه.'],
      approach: ['A tight crop hints at the ingredient. The launch post reveals the drink, then a story turns the same shoot into a question for followers.', 'تلمّح لقطة قريبة إلى المكوّن، ثم يكشف منشور الإطلاق عن المشروب. وتتحوّل صورة من الجلسة نفسها إلى سؤال للمتابعين في القصة.'],
      deliverables: [['Launch art direction', 'الإخراج الفني للإطلاق'], ['Three post formats', 'ثلاث صيغ للمنشورات'], ['English and Arabic captions', 'نصوص منشورات باللغتين']],
      cover: 'coffee', coverLines: [['After','بعد'],['hours.','الغروب.']],
      alt: ['Iced coffee and a burnt-orange coffee pouch in the evening light.','كوب قهوة مثلجة وعبوة برتقالية في ضوء المساء.'],
      sample: ['Browse the campaign', 'تصفّح الحملة'],
      states: [
        {tab:['Teaser','التشويق'], title:['Something is steeping.','شيءٌ لذيذ يُحضّر.'], body:['Cardamom, cold brew and the last light of the day.','هيل وقهوة باردة وآخر خيوط النهار.']},
        {tab:['Launch post','منشور الإطلاق'], title:['After hours, over ice.','بعد الغروب، مع الثلج.'], body:['A cold brew for slow evenings. Ask for the cardamom blend at the counter.','قهوة باردة لأمسية على مهل. اسأل عن خلطة الهيل عند الطلب.']},
        {tab:['Story','القصة'], title:['How do you take it?','كيف تحب قهوتك؟'], body:['The story invites followers to choose between straight cold brew and a splash of milk.','ندعو المتابعين في القصة إلى الاختيار بين القهوة الباردة السادة وقليل من الحليب.']}
      ]
    },
    {
      slug: 'lantern-market',
      name: ServiceQuotes.definitions.social.projects['lantern-market'],
      summary: ['A makers’ night market introduced through an invitation, a maker profile and a visitor guide.', 'حملة لسوق حرفي مسائي تجمع بين الدعوة والتعريف بأحد الصنّاع ودليل للزيارة.'],
      brief: ['A fictional evening market in Doha wants visitors to meet the makers as well as find their way around the stalls.', 'يريد سوق مسائي متخيّل في الدوحة أن يتعرّف زوّاره إلى الصنّاع وأن يجدوا طريقهم بين الأكشاك.'],
      approach: ['Lantern light connects the three posts. Each caption answers a different question about the evening, from what to expect to where to start.', 'يجمع ضوء الفوانيس المنشورات الثلاثة. ويجيب كل نص عن سؤال مختلف، من أجواء الأمسية إلى نقطة بدء الجولة.'],
      deliverables: [['Event invitation','دعوة للفعالية'], ['Maker spotlight','منشور للتعريف بالصانع'], ['Visitor guide','دليل الزائر']],
      sample: ['Explore the market campaign','استكشف حملة السوق'],
      cover:'lantern-market', coverLines:[['Lantern','سوق'],['market.','الفوانيس.']],
      alt:['Handmade lanterns light the stalls of an evening craft market.','فوانيس يدوية تضيء أكشاك سوق حرفي مسائي.'],
      states: [
        {tab:['Invitation','الدعوة'],title:['Meet after sunset.','موعدنا بعد الغروب.'],body:['Follow the lanterns to an evening of ceramics, textiles and conversation with the people who made them.','اتبع الفوانيس إلى أمسية من الخزف والمنسوجات والحوار مع صنّاعها.']},
        {tab:['Maker profile','عن الصانع'],title:['Woven by hand.','منسوجة باليد.'],body:['At the lamp stall, the maker shows how a flat strip becomes the curve of a lantern.','عند كشك المصابيح، يشرح الصانع كيف يتحوّل الشريط المسطّح إلى قوس في فانوس.']},
        {tab:['Visitor guide','دليل الزيارة'],title:['Start at the lanterns.','ابدأ من الفوانيس.'],body:['Enter through the courtyard, browse the pottery tables, then follow the lights to the weaving demonstration.','ادخل من الفناء، ومرّ بطاولات الخزف، ثم اتبع الأضواء إلى عرض النسيج.']}
      ]
    }
  ],
  seo: [
    {
      slug: 'sidra-bakehouse',
      name: ServiceQuotes.definitions.seo.projects['sidra-bakehouse'],
      summary: ['Three local searches, each with a useful page to land on.', 'ثلاث عمليات بحث محلية، تقود كلٌّ منها إلى صفحة تجيب عن سؤال الزائر.'],
      brief: ['People looking for a neighbourhood bakery in Doha ask different questions about its menu, opening hours and location.', 'يبحث أهل الحي عن قائمة المخبز وأوقات عمله وموقعه في الدوحة، ولكل سؤال إجابة مختلفة.'],
      approach: ['We mapped each question to a bilingual page and wrote a distinct title and description. The samples show how the pages could appear in search.', 'خصّصنا لكل سؤال صفحة باللغتين وكتبنا لها عنواناً ووصفاً. توضّح النماذج كيف يمكن أن تبدو هذه الصفحات في نتائج البحث.'],
      deliverables: [['Search intent map', 'خريطة نوايا البحث'], ['Bilingual page titles', 'عناوين صفحات باللغتين'], ['Local page structure', 'هيكل الصفحات المحلية']],
      domain: 'sidra.example', coverLines: [['Near','بالقرب'],['me.','منّي.']],
      sample: ['Explore the search previews', 'استكشف معاينات البحث'],
      states: [
        {tab:['Find the bakery','موقع المخبز'], query:['neighbourhood bakery in Doha','مخبز في الدوحة'], title:['Visit Sidra Bakehouse in Doha','زُر مخبز سدرة في الدوحة'], body:['Find the entrance, see nearby landmarks and plan your visit to the neighbourhood bakery.','اعرف موقع المدخل وأقرب المعالم وخطّط لزيارتك إلى مخبز الحي.'], path:'visit'},
        {tab:['See the menu','قائمة المخبوزات'], query:['cardamom buns in Doha','لفائف الهيل في الدوحة'], title:['Cardamom buns and sourdough | Sidra Bakehouse','لفائف الهيل وخبز العجين المخمّر | مخبز سدرة'], body:['Explore the morning bakes and see what goes into our cardamom buns.','تصفّح مخبوزات الصباح وتعرّف إلى مكوّنات لفائف الهيل.'], path:'menu'},
        {tab:['Opening hours','ساعات العمل'], query:['Sidra Bakehouse opening hours','أوقات عمل مخبز سدرة'], title:['Opening hours | Sidra Bakehouse','أوقات العمل | مخبز سدرة'], body:['Check the bakery’s weekly opening times before heading over.','اطّلع على جدول ساعات العمل الأسبوعي قبل التوجّه إلى المخبز.'], path:'hours'}
      ]
    },
    {
      slug: 'frame-workshops',
      name: ServiceQuotes.definitions.seo.projects['frame-workshops'],
      summary: ['Search previews for three ways to learn photography in Doha.', 'معاينات بحث لثلاث طرق لتعلّم التصوير في الدوحة.'],
      brief: ['A photography teacher offers introductory lessons, walking tours and private sessions. Someone searching for a first lesson needs a different page from a team planning an outing.', 'يقدّم مدرّب تصوير دروساً تمهيدية وجولات ميدانية وجلسات خاصة. وتختلف حاجة المبتدئ في البحث عن حاجة فريق يخطّط لنشاط جماعي.'],
      approach: ['Each search opens a preview of the page written for that audience. The title and description explain the activity and what a visitor would need to bring.', 'يعرض كل بحث نموذجاً لصفحة كُتبت لجمهور محدّد. ويشرح العنوان والوصف طبيعة النشاط وما يحتاج الزائر إلى إحضاره.'],
      deliverables: [['Local search map','خريطة البحث المحلي'], ['Workshop page structure','هيكل صفحات الورش'], ['Bilingual search previews','معاينات بحث باللغتين']],
      sample: ['Match a search to a workshop','اختر بحثاً واعرض الورشة المناسبة'],
      domain:'frame.example', coverLines:[['In','في'],['focus.','البؤرة.']],
      states: [
        {tab:['First lesson','الدرس الأول'],query:['beginner photography class Doha','دورة تصوير للمبتدئين في الدوحة'],title:['Your first photography lesson in Doha','درسك الأول في التصوير في الدوحة'],body:['Practise exposure, focus and framing with your own phone or camera in a small beginner class.','تدرّب على التعريض والتركيز وتكوين الصورة بهاتفك أو كاميرتك ضمن مجموعة صغيرة للمبتدئين.'],path:'first-lesson'},
        {tab:['Photo walk','جولة تصوير'],query:['evening photo walk in Doha','جولة تصوير مسائية في الدوحة'],title:['A guided evening photo walk','جولة تصوير مسائية مع مدرّب'],body:['Explore street light and reflections along a walking route. See the meeting point and what to pack.','استكشف أضواء الشوارع والانعكاسات مشياً على الأقدام. اطّلع على نقطة اللقاء وما يلزمك إحضاره.'],path:'photo-walk'},
        {tab:['Team session','جلسة للفريق'],query:['private photography workshop for teams','ورشة تصوير خاصة للفرق'],title:['A private photography workshop for your team','ورشة تصوير خاصة لفريقك'],body:['Plan a group session around a shared brief, your team size and the cameras you already use.','خطّط لجلسة جماعية تناسب فكرة فريقك وعدد المشاركين والكاميرات التي تستخدمونها.'],path:'team-sessions'}
      ]
    }
  ],
  software: [
    {
      slug: 'print-room',
      name: ServiceQuotes.definitions.software.projects['print-room'],
      summary: ['A production board that keeps artwork, print jobs and collection in one place.', 'لوحة تجمع ملفات التصميم وأعمال الطباعة ومواعيد الاستلام في مكان واحد.'],
      brief: ['A print studio receives artwork in messages and keeps job dates in a spreadsheet. The team needs to see what to prepare next.', 'يستقبل استوديو طباعة التصاميم في الرسائل ويحفظ المواعيد في جدول منفصل. يحتاج الفريق إلى معرفة العمل التالي.'],
      approach: ['One job ticket follows a set of welcome cards from artwork approval to the collection desk. Each stage names the person responsible and their next action.', 'ترافق بطاقة عمل واحدة طلب بطاقات الترحيب من اعتماد التصميم إلى التسليم. وتُبيّن في كل مرحلة المسؤول والخطوة التالية.'],
      deliverables: [['Production board', 'لوحة الإنتاج'], ['Job ticket', 'بطاقة العمل'], ['Collection handoff', 'نموذج التسليم']],
      recordLabel: ['Job ticket','بطاقة العمل'], recordName:['Welcome cards','بطاقات الترحيب'], coverLines:[['Welcome','بطاقات'],['cards','الترحيب']], recordStatus:['Artwork approved','تم اعتماد التصميم'],
      sample: ['Follow a print job', 'تتبّع طلب طباعة'],
      states: [
        {tab:['Proofing','مراجعة التصميم'], title:['Review the artwork','مراجعة ملف التصميم'], body:['The designer checks the trim and approves the final proof.','يراجع المصمّم حدود القص ويعتمد النسخة النهائية.'], owner:['Designer','المصمّم']},
        {tab:['In print','قيد الطباعة'], title:['Run the print batch','تنفيذ دفعة الطباعة'], body:['The operator matches the approved proof and checks the first sheet.','يطابق مشغّل الطابعة الورقة الأولى مع النسخة المعتمدة.'], owner:['Print operator','مشغّل الطابعة']},
        {tab:['Collection','الاستلام'], title:['Pack for collection','تجهيز الطلب للاستلام'], body:['The studio lead checks the count and hands the packed cards to reception.','يتحقق مسؤول الاستوديو من العدد ويسلّم البطاقات المغلّفة إلى الاستقبال.'], owner:['Studio lead','مسؤول الاستوديو']}
      ]
    },
    {
      slug: 'kit-library',
      name: ServiceQuotes.definitions.software.projects['kit-library'],
      summary: ['Follow a camera kit from the equipment shelf to a shoot and back.', 'تابع حقيبة تصوير من رفّ المعدّات إلى موقع التصوير ثم عودتها.'],
      brief: ['A studio shares cameras and lenses across several crews. The equipment desk needs to know who has each kit and which items came back.', 'تتشارك فرق الاستوديو الكاميرات والعدسات. ويحتاج مكتب المعدّات إلى معرفة من استلم كل حقيبة وما أُعيد منها.'],
      approach: ['The same loan record follows a reservation through collection and return. Every handover identifies the person responsible and the items to check.', 'يرافق سجل إعارة واحد الطلب من الحجز إلى الاستلام والإرجاع. وتحدّد كل مرحلة المسؤول والقطع الواجب فحصها.'],
      deliverables: [['Reservation record','سجل الحجز'], ['Equipment handover','نموذج تسليم المعدّات'], ['Return checklist','قائمة فحص الإرجاع']],
      sample: ['Follow a kit loan','تتبّع إعارة المعدّات'],
      recordLabel:['Equipment loan','إعارة معدّات'], recordName:['Field camera kit','حقيبة التصوير الميداني'], coverLines:[['Camera','حقيبة'],['kit','التصوير']], recordStatus:['Ready for pickup','جاهزة للاستلام'],
      states: [
        {tab:['Reserve','الحجز'],owner:['Producer','المنتج'],title:['Hold the field kit','حجز حقيبة التصوير'],body:['Reserve the camera body, lens and two batteries for the shoot dates.','احجز جسم الكاميرا والعدسة وبطاريتين لأيام التصوير.']},
        {tab:['Hand over','التسليم'],owner:['Equipment desk','مكتب المعدّات'],title:['Check the bag together','مراجعة محتويات الحقيبة معاً'],body:['The desk and camera operator check each item and record who collected the bag.','يراجع مسؤول المعدّات والمصوّر كل قطعة ويسجّلان اسم مستلم الحقيبة.']},
        {tab:['Return','الإرجاع'],owner:['Technician','الفنّي'],title:['Close the loan','إغلاق سجل الإعارة'],body:['Check the lens, count the batteries and mark the complete kit ready for the next crew.','افحص العدسة وعُدّ البطاريات، ثم حدّد أن الحقيبة مكتملة وجاهزة للفريق التالي.']}
      ]
    }
  ],
  ai: [
    {
      slug: 'bilingual-desk',
      name: ServiceQuotes.definitions.ai.projects['bilingual-desk'],
      summary: ['An enquiry assistant that prepares a reply for a team member to review.', 'مساعد للاستفسارات يُعدّ مسودة رد يراجعها أحد أعضاء الفريق.'],
      brief: ['An events team receives short enquiries with missing details in English and Arabic. Someone needs to collect enough information to prepare a useful reply.', 'يستقبل فريق فعاليات رسائل قصيرة بالعربية والإنجليزية تنقصها تفاصيل أساسية. ويحتاج إلى جمع ما يكفي لصياغة رد مفيد.'],
      approach: ['The example separates the customer’s words, the details still needed and a suggested reply. A team member reviews the draft before sending.', 'يفصل النموذج بين رسالة العميل والمعلومات الناقصة والرد المقترح. يراجع أحد أعضاء الفريق المسودة قبل إرسالها.'],
      deliverables: [['Enquiry categories', 'تصنيف الاستفسارات'], ['Bilingual response drafts', 'مسودّات رد باللغتين'], ['Human review step', 'خطوة مراجعة بشرية']],
      inputLabel: ['Example conversation','مثال لمحادثة'], draftLabel:['Draft for team review','مسودّة لمراجعة الفريق'],
      sample: ['Explore example replies', 'استكشف أمثلة الردود'],
      states: [
        {tab:['New enquiry','استفسار جديد'], query:['Can you help with our team event?','هل يمكنكم مساعدتنا في فعالية للفريق؟'], title:['Ask for the date and guest count','طلب الموعد وعدد الحضور'], body:['Of course. Which date do you have in mind, and how many guests are you expecting?','يسعدنا ذلك. ما التاريخ الذي تفكّرون فيه، وكم شخصاً تتوقّعون حضوره؟']},
        {tab:['Missing detail','معلومة ناقصة'], query:['We expect 30 guests in March.','نتوقّع حضور ٣٠ شخصاً في مارس.'], title:['Clarify the venue','الاستفسار عن المكان'], body:['Thank you. Have you chosen a venue, or would you like us to suggest one?','شكراً لكم. هل اخترتم مكاناً للفعالية أم تودّون أن نقترح عليكم مكاناً؟']},
        {tab:['Request a change','طلب تعديل'], query:['Can we change the event date?','هل يمكننا تعديل تاريخ الفعالية؟'], title:['Pass the change to the coordinator','إحالة التعديل إلى المنسّق'], body:['Please share your booking reference and preferred date so our coordinator can check availability.','يرجى مشاركة مرجع الحجز والتاريخ المناسب لكم ليتحقق المنسّق من التوافر.']}
      ]
    },
    {
      slug: 'catalogue-studio',
      name: ServiceQuotes.definitions.ai.projects['catalogue-studio'],
      summary: ['See how a maker’s material notes become a product description for an editor to review.', 'شاهد كيف تتحوّل ملاحظات الصانع عن الخامة إلى وصف منتج يراجعه المحرّر.'],
      brief: ['A shop receives product information as short lists of sizes and materials. Its editor needs consistent descriptions in English and Arabic.', 'يتلقّى المتجر مواصفات المنتجات في قوائم قصيرة للمقاسات والخامات. ويحتاج المحرّر إلى أوصاف متّسقة بالعربية والإنجليزية.'],
      approach: ['Choose one of three source notes to see a prewritten example of a draft. Each uses only the supplied facts and keeps the editor’s review visible.', 'اختر إحدى بطاقات المواصفات الثلاث لعرض مثال مكتوب مسبقاً للمسودّة. يستخدم كل وصف المعلومات المتاحة ويُظهر خطوة مراجعة المحرّر.'],
      deliverables: [['Source specification cards','بطاقات المواصفات الأصلية'], ['Bilingual product drafts','مسودّات وصف باللغتين'], ['Editorial review format','نموذج للمراجعة التحريرية']],
      sample: ['Compare a maker’s note and a draft','قارن ملاحظات الصانع بمسودّة الوصف'],
      inputLabel:['Maker’s specification','مواصفات الصانع'], draftLabel:['Sample listing for editorial review','نموذج وصف للمراجعة التحريرية'],
      states: [
        {tab:['Linen throw','غطاء الكتّان'],query:['Linen · oat colour · 140 × 180 cm · fringed edges','كتّان · لون الشوفان · ١٤٠ × ١٨٠ سم · حواف مهدّبة'],title:['Oat linen throw','غطاء كتّان بلون الشوفان'],body:['An oat-coloured linen throw with fringed edges. It measures 140 × 180 cm.','غطاء كتّان بلون الشوفان مع حواف مهدّبة، مقاسه ١٤٠ × ١٨٠ سم.']},
        {tab:['Date tray','صينية التمر'],query:['Walnut · oval · 28 cm long · raised rim','خشب جوز · بيضاوية · طول ٢٨ سم · حافة مرتفعة'],title:['Oval walnut tray','صينية بيضاوية من خشب الجوز'],body:['A 28 cm walnut tray with an oval profile and a raised rim.','صينية بيضاوية من خشب الجوز بطول ٢٨ سم وحافة مرتفعة.']},
        {tab:['Glass carafe','إبريق زجاجي'],query:['Clear glass · 750 ml · narrow neck','زجاج شفّاف · ٧٥٠ مل · عنق ضيّق'],title:['Clear glass carafe','إبريق من الزجاج الشفّاف'],body:['A clear glass carafe with a narrow neck and a capacity of 750 ml.','إبريق زجاجي شفّاف بعنق ضيّق وسعة ٧٥٠ مل.']}
      ]
    }
  ],
  video: [
    {
      slug: 'first-light',
      name: ServiceQuotes.definitions.video.projects['first-light'],
      summary: ['A nine-second motion study following a wooden dhow out to sea.', 'دراسة بصرية من تسع ثوانٍ تتبع مركباً خشبياً في رحلته إلى البحر.'],
      brief: ['Tell a short story about the Gulf coast that can be understood with the sound off.', 'سرد حكاية قصيرة عن ساحل الخليج يمكن فهمها من الصورة وحدها.'],
      approach: ['Three AI-assisted storyboard frames move from a coil of rope to a sail catching the wind and an open horizon. A timed cut tests the pacing.', 'تنتقل ثلاث لقطات أُعدّت بمساعدة الذكاء الاصطناعي من حبل ملفوف إلى شراع يلتقط الريح ثم إلى الأفق. يجمعها مونتاج قصير لاختبار الإيقاع.'],
      deliverables: [['Storyboard', 'لوحة القصة'], ['AI-assisted keyframes', 'لقطات بمساعدة الذكاء الاصطناعي'], ['Silent nine-second edit', 'مونتاج صامت من تسع ثوانٍ']],
      stills:'dawn', cover:'dawn-2',
      sample: ['Watch the motion study', 'شاهد الدراسة البصرية'],
      states: [
        {tab:['The detail','التفصيل'], title:['Rope on deck','الحبل على السطح'], body:['A close shot opens on the rope and timber of the dhow.','تبدأ اللقطة القريبة بالحبل وخشب المركب.']},
        {tab:['The sail','الشراع'], title:['Catching the wind','التقاط الريح'], body:['The sail fills the frame as sunlight reaches the bow.','يملأ الشراع الإطار مع وصول ضوء الشمس إلى مقدّمة المركب.']},
        {tab:['The horizon','الأفق'], title:['Open water','عرض البحر'], body:['The final wide shot leaves the dhow against the morning skyline.','تترك اللقطة الواسعة الأخيرة المركب أمام أفق المدينة عند الصباح.']}
      ]
    },
    {
      slug: 'amber-hour',
      name: ServiceQuotes.definitions.video.projects['amber-hour'],
      summary: ['A nine-second fragrance study, from a piece of raw amber to the finished bottle.', 'دراسة بصرية لعطر في تسع ثوانٍ، من قطعة كهرمان خام إلى زجاجة العطر.'],
      brief: ['Introduce a fictional fragrance through its material and silhouette in a short silent film.', 'تقديم عطر متخيّل عبر خامته وشكل زجاجته في فيلم صامت قصير.'],
      approach: ['Three AI-assisted stills share a plum background and a seam of golden light. A slow camera move and two cuts take the viewer from resin to glass to the full bottle.', 'تجمع ثلاث صور أُعدّت بمساعدة الذكاء الاصطناعي خلفية برقوقية وخيطاً من الضوء الذهبي. وتنقل حركة بطيئة وانتقالان المشاهد من الراتنج إلى الزجاج ثم الزجاجة كاملة.'],
      deliverables: [['Product art direction','إخراج فني للمنتج'], ['Three storyboard frames','ثلاث لقطات للوحة القصة'], ['Captioned nine-second film','فيلم من تسع ثوانٍ مع وصف مكتوب']],
      sample: ['Watch the fragrance study','شاهد الدراسة البصرية للعطر'],
      stills:'amber', cover:'amber-3',
      states: [
        {tab:['Resin','الراتنج'],title:['Raw amber','كهرمان خام'],body:['A sliver of light passes through the raw amber.','يمرّ خيط من الضوء عبر الكهرمان الخام.']},
        {tab:['Glass','الزجاج'],title:['Through the glass','عبر الزجاج'],body:['A golden reflection follows the curved edge of the bottle.','يتبع انعكاس ذهبي انحناءة حافة الزجاجة.']},
        {tab:['The bottle','الزجاجة'],title:['The full silhouette','الزجاجة كاملة'],body:['The amber bottle comes into view against a deep plum background.','تظهر الزجاجة الكهرمانية كاملة على خلفية برقوقية داكنة.']}
      ]
    }
  ]
};

function digitalProjectFor(service, slug) {
  if (!Object.hasOwn(digitalProjects, service)) return null;
  return digitalProjects[service].find(project => project.slug === slug) ?? null;
}
