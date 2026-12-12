/* Qara'a (قراءة) lexicon: reading passages, minimal-pair bank, demo readings.
   Illustrative teaching material only. A speech/language specialist must review every
   word here before real use (see docs/VALIDATION_PLAN-ar.md). No names, no child data.

   Loaded as a classic script so the app works from a plain file:// page.
   Exposes window.QD in the browser and module.exports in Node (for tests and training). */
(function (root) {
  'use strict';

  // Reading passages, three levels. Level 1 = short common words, level 3 = longer and rarer.
  var PASSAGES = [
    { id: 'p1', level: 1, text: 'ذهب الولد إلى المدرسة مع صديقه ثم عاد إلى البيت' },
    { id: 'p2', level: 1, text: 'في الصيف نسافر إلى البحر ونسبح في الماء الصافي' },
    { id: 'p3', level: 1, text: 'أكل سامي تفاحة حمراء ثم شرب الحليب' },
    { id: 'p4', level: 1, text: 'القطة تنام على السجادة والكلب يلعب في الحديقة' },
    { id: 'p5', level: 2, text: 'قال الطبيب إن الغذاء الصحي يساعد الطفل على النمو' },
    { id: 'p6', level: 2, text: 'ظل الطفل يلعب في الحديقة حتى غابت الشمس وعاد مسرعا' },
    { id: 'p7', level: 2, text: 'كتب المعلم الدرس على السبورة وطلب من الطلاب أن يقرؤوه بصوت واضح' },
    { id: 'p8', level: 2, text: 'خرجت الأسرة في رحلة إلى الصحراء وشاهدوا النجوم في السماء' },
    { id: 'p9', level: 3, text: 'قال الأستاذ إن الثعلب ذكي وقرأ الطلاب أن الثلج يذوب في الشمس' },
    { id: 'p10', level: 3, text: 'تحدث صديقي عن ضرورة المحافظة على الماء وعدم تلويث الأنهار' },
    { id: 'p11', level: 3, text: 'شاهد الأطفال الطائرة تحلق فوق الجبل ثم ظهر القمر بين السحاب' },
    { id: 'p12', level: 3, text: 'قرأت في الكتاب أن العلماء يبحثون عن طرق جديدة لعلاج الأمراض' }
  ];

  // Letter group -> real minimal pairs (both words common, differ in one letter).
  // The group key is the pair of letters the exercise trains; the engine uses the same
  // groups when it labels a substitution.
  var PAIRS = {
    'طت': [['طين', 'تين'], ['طاب', 'تاب'], ['طمر', 'تمر'], ['طرح', 'ترح']],
    'صس': [['صور', 'سور'], ['صيف', 'سيف'], ['صام', 'سام'], ['صعد', 'سعد']],
    'ضد': [['ضار', 'دار'], ['ضرس', 'درس'], ['ضل', 'دل'], ['ضرب', 'درب']],
    'قك': [['قلب', 'كلب'], ['قاس', 'كاس'], ['قبر', 'كبر'], ['قرم', 'كرم']],
    'بتثني': [['تين', 'بين'], ['بار', 'نار'], ['ثمر', 'تمر'], ['نور', 'بور']],
    'جحخ': [['جار', 'حار'], ['جمل', 'حمل'], ['جيل', 'خيل'], ['جرح', 'خرح']],
    'فق': [['فلم', 'قلم'], ['فرد', 'قرد'], ['فاس', 'قاس'], ['فيل', 'قيل']],
    'عغ': [['عرب', 'غرب'], ['عين', 'غين'], ['عاب', 'غاب'], ['عرم', 'غرم']],
    'سش': [['سعر', 'شعر'], ['سال', 'شال'], ['سمع', 'شمع'], ['سمس', 'شمس']],
    'حه': [['حرم', 'هرم'], ['حدم', 'هدم'], ['حال', 'هال'], ['حمل', 'همل']],
    'عء': [['عمل', 'أمل'], ['عن', 'أن'], ['عاد', 'آد']],
    'ذد': [['دل', 'ذل'], ['درة', 'ذرة'], ['داب', 'ذاب']],
    'ذز': [['زهر', 'ذهر'], ['زاد', 'ذاد'], ['زكى', 'ذكى']],
    'رز': [['ربد', 'زبد'], ['رهر', 'زهر'], ['روج', 'زوج'], ['راد', 'زاد']],
    'طظ': [['طل', 'ظل'], ['طفر', 'ظفر'], ['طهر', 'ظهر']],
    'صض': [['صرب', 'ضرب'], ['صعف', 'ضعف'], ['صوء', 'ضوء']],
    'ثت': [['ثمر', 'تمر'], ['ثاب', 'تاب'], ['ثور', 'تور']],
    'ةه': [['مدرسة', 'مدرسه'], ['قطة', 'قطه'], ['حديقة', 'حديقه']],
    'ىي': [['على', 'علي'], ['إلى', 'إلي'], ['رمى', 'رمي']]
  };

  // Ready-made demo readings, used by the "example" buttons so a judge can see the
  // analysis without a child. Reading A mixes repeated phonological errors;
  // reading B only applies Egyptian pronunciation, so it should score near zero.
  var DEMOS = [
    {
      id: 'A', passage: 'p7',
      label: { ar: 'مثال: أخطاء صوتية متكررة', en: 'Example: repeated phonological errors' },
      read: 'كتب المعلم الدرس السبورة وتلب من التلاب أن يقرؤوه بسوت واضح'
    },
    {
      id: 'B', passage: 'p9',
      label: { ar: 'مثال: نطق لهجي مصري فقط', en: 'Example: Egyptian pronunciation only' },
      read: 'ءال الأستاد إن التعلب دكي وءرأ الطلاب أن التلج يدوب في الشمس'
    }
  ];

  var D = { PASSAGES: PASSAGES, PAIRS: PAIRS, DEMOS: DEMOS, version: '1.0.0' };
  if (typeof module !== 'undefined' && module.exports) module.exports = D; else root.QD = D;
})(typeof window !== 'undefined' ? window : this);
