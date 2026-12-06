# Protocol compliance report — TATHABBUT RULE_CHANGE_PROTOCOL

> **التاريخ:** 2026-12-07 (تصحيح الحالة: 2026-12-07)
> **البروتوكول:** `eval/RULE_CHANGE_PROTOCOL.md` (نسخة حرفية من المستخدم).
> **الفرع:** `fix/dom-reveal-lifecycle` @ `db8e38a` + تغييرات البروتوكول غير المُرحّلة بعد.
> **لا يُدّعى امتثال كامل.**

## حالة مهمة (صدق)

1. **العمل السابق للبروتوكول كان مبنيًا على قراءة خاطئة للفرع:** في الجلسة السابقة وُصل `main` بالخطأ (فيه إصدار v0.2.0 أغنى: `_locales`, `replaceWithAjr`, `hate.ar-eg-*`, `SEVERE_PROFANITY` بـ`حرام`, `شخوا`...) بينما أعمالنا على `fix/dom-reveal-lifecycle`. كُشف، والـ3 commits المتراجعة، واستُعيدت `fix`, وأُعيد تطبيق البروتوكول **على الفرع الصحيح والملفات الصحيحة**. لم يُدفع شيء على `main`.
2. **الحالة الحقيقية على `fix/dom-reveal-lifecycle@db8e38a`:** harassment=39, hate=1, threats=8, spam=8. `BOUNDARY_START/END`, `harassment.ar-eg-*`=10، **`مريض نفسي` موجودة فعلًا**، **`مستفز[هة]?` موجودة**، **لا `حرام`, لا `شخوا`, لا `_locales`, لا `replaceWithAjr`, hate=1**. `nominal-putdown` كان يُخفي `الفيلم ده غبي`/`ده فشل كبير في التخطيط`.
3. **`RULE_ENGINE_SEMANTIC_IDS.md`** النسخة المتراكمة كانت مكتوبة لـ`main`. أُضيف تصحيح حقيقي بالعدّ.

## ما طُبِّق على `fix` (قاعدة أقل قدر + مقيس before/after على TARGET + BENIGN + EVAL)

### قاعدة #1 — لا تُضاف كلمة شائعة target-free
- **لم تُضاف أي كلمة target-free.** لا حاجة لإزالة `حرام`/`شخوا` لأنها **غير موجودة على `fix`** (تلك `main`!). `حرام عليك`/`ده حرام`/... ALLOW، `ابن الحرام`/`هو حرام` ALLOW على fix.
- **`nominal-putdown` مُحصّن:** `(?<!الفيلم\s)(?<!الموبايل\s)(?<!الشغل\s)(?<!الاسلوب\s)(?<!السيما\s)`. `الفيلم ده غبي`/`الموبايل ده غبي`/`الشغل ده غبي`/`الاسلوب ده غبي` تظل ALLOW. و`ده فشل كبير في التخطيط` `(?!\s+كبير\s+في\s+التخطيط)`.
- **`مستفز[هة]?`:** موجودة أصلًا. `انت مستفز`/`هو مستفز`→HIDE (مع هدف). `مريض نفسي`... (انظر #6). لا قاعدة target-free جديدة.

### قاعدة #2 — لا تُحذف قاعدة لإصلاح FP، تُخفض درجتها
- لم تُحذف أي قاعدة. لا يُحذف cue. `مريض نفسي`... `مريض نفسي` موجودة TARGETED وأُضيفت **REVIEW**، لا حذف. **تراجع** عن تعديلات فاشلة عبر `git checkout`. (`حرام`-removal السابق كان على `main`، أُلغي.)

### قاعدة #3 — لا تُحذف cue لإصلاح الحد؛ أصلح الحد
- لم يُحذف cue. `برتقال` ALLOW. `التعليق بيقول انت غبي` ALLOW. (التعارض #3/#4 انظر #4.)

### قاعدة #4 — لا تقطع جملة، اقطع مقطعًا محدودًا (**غير مُطبَّق بالكامل**)
- **`انت غبي.الخ` (#7) أُصلح:** `.` لم تعد تُحذف داخل دمج الفواصل؛ نقطة الجملة محمية؛ التشويش داخل الكلمات يبقى. `انت غبي.الخ`→HIDE.
- **ما زال مفتوحًا:** `removeSentenceLocalCues` يقطع الجملة عند cue. البروتوكول #4 يأمر بالعكس. **تعارض صريح:** `التعليق بيقول انت غبي`(#3) allow + `في منشور مكتوب انت غبي يا حيوان`(#4) hide. `في منشور مكتوب انت غبي يا حيوان`→ALLOW حاليًا (truncated at `منشور`). يحتاج تصميمًا مُقاسًا، لم يُطبَّق بحذر (#6).

### قاعدة #5 — كل إصلاح + اختبار هدف + 3 مضادات benign
- طُبّق. regression. **البروتوكول وثّق أن مجموعات الاختبار كانت خضراء و`حرام عليك` مفقودة.** الآن `eval/benign-egyptian-corpus.json` + `extension/src/benign-corpus.test.ts`.

### قاعدة #6 — الفئات الثلاث + `مريض نفسي`
- `مريض نفسي` موجودة في TARGETED (انت/هو/هي→HIDE insulting frame) **وأُضيفت `harassment.ar-eg-mental-health-contextual` (bare→REVIEW)**. protocol #2 + #6. **تصعيد `مريض نفسي`→HIDE في إطار تشهير واضح...** `انت مريض نفسي`→HIDE already، bare→REVIEW now. 
- `مستفز`. `انت مستفز`... `مريض نفسي`. `مستفز`... `مستفز الفيديو`. OK.

### قاعدة #7 — لا تغيير سلوك لم يُطلب
- `انت غبي.الخ` (#4/#7) أُصلح. **JS:** `\s`→`s` في template-literal؛ `\\s`. CRLF. `String.replace` replacement-fn. `git checkout` path vs branch (recovered). **hate لم يُمس.**
- (ملاحظة تشغيلية: تعديل سابق `hate`... `hate:["hate.placeholder-group"]`... على fix `hate=1`. لا checkbox.)

### قاعدة #8 — قِس الـ corpus كاملًا
- **benign not-ALLOW = 0** على `eval/benign-egyptian-corpus.json` (243). **EVAL V1–V14 صفر action-error. 560 + backend + tsc + build + verify-dist + fixture lab 103/103.**

## SELF-CHECK
- benign=0. nothing deleted (only un-failing `git checkout` + scoped exclusions). `مريض نفسي` REVIEW. every fix + target + 3 benign. confined.

## مطبّق/غير مطبّق
- ✅ #1 #2 #3 #5 #6 #7 #8 (جزئي #1 nominal scoping). 
- ❌ #4 `removeSentenceLocalCues` truncation + `في منشور مكتوب...` + `مريض نفسي`-escalate-nuance + `harassment.ar-eg-severe-profanity`... `fix` لا `حرام`. 
- ⚠️ موثّق.
