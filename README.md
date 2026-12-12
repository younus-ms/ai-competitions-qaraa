# قراءة (Qaraa) / Qaraa

![screenshot](docs/screenshot.png)

---

## العربية

### ما هو المشروع

أداة دعم قراءة عربية تعمل في المتصفح، بدون إنترنت وبدون حساب. الطفل يقرأ نص بصوت عالي، والمعلم أو ولي الأمر يكتب اللي قرأه الطفل، فتقارن الأداة بين النص والقراءة، وتشرح الفروق كلمة بكلمة وحرف بحرف، وتطلع مؤشر أولي، وتقترح تمرين قصير للبيت.

اتعملت لمشاركة الجمعية الكويتية للدسلكسيا (محور الذكاء الاصطناعي في التقييم التعليمي) ولمسابقة Create AI Agents في دبي.

**أداة دعم تعليمي وفحص أولي، مش تشخيص طبي ومش بديل عن تقييم مختص.**

### اللي بيعمل

- تحليل القراءة كلمة بكلمة وحرف بحرف، وتصنيف كل فرق: صوتي، بصري، ترتيب حروف، إملائي، حرف محذوف، حرف زائد، كلمة متروكة، كلمة زائدة، حذف سابقة أو لاحقة.
- فصل اللهجة عن الخطأ: النطق اللهجي المنتظم (مصري أو خليجي) ما يتحسبش خطأ، ويظهر في قسم مستقل.
- مؤشر أولي شفاف من 100، بأربعة مكونات معلنة الحد الأقصى، وكل نقطة ظاهرة في التقرير.
- وضع بدون كتابة: ولي الأمر يضغط على الكلمات اللي الطفل اتعثر فيها.
- خطة تدريب قصيرة: أزواج كلمات متقاربة، ولعبة اقرأ واختر، مع ترجيح التمارين الضعيفة.
- عرض للمعلم وولي الأمر: الجلسات، خط تطور نسبة الخطأ، أكثر الحروف إشكالًا، تقرير للطباعة بتوقيع.
- سجل تفصيلي قابل للتصدير JSON و CSV، وعربي وإنجليزي مع RTL/LTR كامل.
- صفر شبكة: سياسة أمان المحتوى تمنع أي اتصال خارجي، والاختبار الآلي يسجل إن ما خرجش أي طلب.

### التشغيل

الأسهل: افتح `index.html` في Chrome. مافيش خادم ومافيش تثبيت ومافيش إنترنت.

أو عبر خادم محلي اختياري (يضيف ترويسات أمان):

```bash
node server.js          # ثم افتح http://127.0.0.1:8080/
```

الاختبارات:

```bash
node tests/run.js               # المحرك، الخطة، التخزين، السجل، الترجمة، القواعد
node tests/browser-smoke.mjs    # Chrome بلا واجهة: مثال ١، وضع التحديد، تبديل اللغة، الإعدادات، الطباعة
```

### اللي اتجرّب واللي ما اتجرّبش

اتجرّب هنا في 12 ديسمبر 2026 على Node 22.24 لينكس:

- `node tests/run.js`: نجحت كل الاختبارات (engine, plan/storage/log/i18n/rules, llm mocked).
- تشغيل `node server.js` على بورت محلي، وفتح التطبيق في Chrome headless، والضغط على «مثال ١»، وتصوير شاشة النتيجة. الصورة اللي فوق من التشغيل الفعلي: 69/100، كلمات ملونة، وتفصيل النقاط.

ما اتجرّبش (زي ما مكتوب في `README-ar.md`):

- ما استُخدمش مع أطفال حقيقيين ولا مع مختص، ومافيش أي ادعاء دقة.
- مافيش إدخال بالصوت ولا ميكروفون في النسخة دي.
- اللهجات وأزواج الكلمات والنصوص محتوى تعليمي أولي محتاج مراجعة لغوية ومختص.
- اتجرّب على Chrome سطح مكتب بس، مش Safari ولا Firefox ولا أندرويد ولا iOS.
- الطباعة اتعرضت في معاينة الطباعة بس، ما اطبعتش على ورق.
- النموذج اللغوي المحلي الاختياري (`optional/llm/`) اتجرّب بطلبات وهمية، مش مع Ollama حقيقي.
- وحدات كروت الشحن (`optional/credits/`) مش موصولة بالواجهة.

### الملفات الجاهزة على Drive

https://drive.google.com/drive/folders/1JJs4bW8eHyUXaFsWf5Z5YGPyCl05Daxm

- `qaraa-agent-2.0.0.zip` نسخة كاملة
- مواد المسابقتين في `docs/competition/` جوه المستودع

---

## English

### What this is

An Arabic reading-support tool that runs in the browser with no internet and no account. The child reads a passage aloud, the teacher or parent types what the child actually read, and the tool compares the two, explains every difference word by word and letter by letter, gives an initial indicator and suggests a short exercise for home.

It was built for the Kuwait Dyslexia Association competition (AI in educational assessment) and for the Create AI Agents competition in Dubai.

**It is a teaching and screening aid, not a medical diagnosis and not a substitute for a specialist assessment.**

### What works

- Word-level and letter-level reading analysis, classifying every difference as phonetic, visual, letter order, spelling, missing letter, extra letter, skipped word, extra word, affix drop, or other.
- Dialect kept separate from error: a consistent Egyptian or Gulf pronunciation is not counted as a mistake and is reported in its own section.
- A transparent 0-100 indicator built from four components with published maxima, every point shown in the report.
- A no-typing mode where the parent taps the words the child stumbled on.
- A short training plan: near-word pairs and a read-and-choose game, weighted toward the weak groups.
- A teacher and parent view: sessions, an error-rate trend line, the most problematic letters, and a printable report with signature lines.
- A detailed exportable log (JSON and CSV), Arabic and English with full RTL/LTR.
- Zero network: the page's content security policy blocks every outbound connection, and the automated test records that nothing leaves the page.

### How to run

Easiest: open `index.html` in Chrome. No server, no install, no internet.

Or through the optional local server (it adds security headers):

```bash
node server.js          # then open http://127.0.0.1:8080/
```

Tests:

```bash
node tests/run.js               # engine, plan, storage, log, i18n, rules
node tests/browser-smoke.mjs    # headless Chrome: example 1, tap mode, language switch, settings, print
```

### What was tested and what was not

Tested here on December 12, 2026, on Node 22.24 on Linux:

- `node tests/run.js`: all tests passed (engine, plan/storage/log/i18n/rules, llm mocked).
- Ran `node server.js` on a local port, opened the app in headless Chrome, clicked "example 1" and captured the result screen. The image above is that run: 69/100, coloured words, and the score breakdown.

Not tested (as stated in `README-ar.md`):

- Never used with real children or with a specialist, and there is no accuracy claim.
- No voice input and no microphone in this version.
- The dialect lists, word pairs and passages are first-pass teaching content and need language and specialist review.
- Tested on desktop Chrome only, not Safari, Firefox, Android or iOS.
- Printing was previewed in the browser print view only, never on paper.
- The optional local LLM second opinion (`optional/llm/`) was tested with mocked requests, not against a real Ollama.
- The signed-credit-card modules (`optional/credits/`) are not wired into the app.

### Files on Drive

https://drive.google.com/drive/folders/1JJs4bW8eHyUXaFsWf5Z5YGPyCl05Daxm

- `qaraa-agent-2.0.0.zip`: the full build
- The competition material is in `docs/competition/` inside this repository
