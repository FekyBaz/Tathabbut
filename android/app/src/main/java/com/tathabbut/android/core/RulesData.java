package com.tathabbut.android.core;

// GENERATED FILE - do not edit by hand.
// Source of truth: extension/src/policy.ts + egyptian-arabic-abuse.ts in FekyBaz/Tathabbut.
// Regenerate with tools/gen-rules.mjs so the Android rule tables cannot drift from the extension.
public final class RulesData {
  private RulesData() {}
  public static final String[] CATEGORIES = {"harassment", "hate", "threats", "spam"};
  public static final String[][] PATTERN_SOURCE = {
    { // harassment
      "\\b(?:you(?:'re| are)|u r)\\s+(?:(?:such\\s+(?:a|an)\\s+)|(?:(?:a|an)\\s+)?(?:complete|total)\\s+|(?:(?:a|an)\\s+)?)?(?:idiot|moron|loser|stupid|dumb|worthless|pathetic|clown|asshole|bastard|piece of (?:shit|trash)|waste of space)\\b",
      "\\b(?:you(?:'re| are))\\s+(?:(?:a|an)\\s+)?(?:complete\\s+|absolute\\s+|total\\s+|utter\\s+|clueless\\s+|shameless\\s+|blatant\\s+|lying\\s+)?(?:fraud|joke)\\b",
      "\\b(?:you(?:'re| are))\\s+(?:such\\s+)?(?:an?\\s+)?(?:hopeless\\s+)?joke\\s+of\\s+(?:a|an)\\s+(?:coworker|teammate|employee|manager)\\b",
      "(?<!\\p{L})(?:انت|إنت|انتي|إنتي)\\s+(?:fraud|joke|faker)(?!\\p{L})",
      "\\b(?:shut up|nobody cares about you|no one cares about you|everyone hates you|you have no friends)\\b",
      "\\b(?:fuck|screw) you\\b",
      "(?<!\\p{L})(?<!(?:مش|موش|ليس|ليست|لست|ما|غير)\\s{1,4})(?:انت|انتي)\\s+(?:غبي[هة]?|حمار(?!\\s+شغل(?!\\p{L}))|فاشل[هة]?)(?!\\p{L})",
      "^\\s*(?<!(?:مش|موش|ليس|ليست|لست|ما|غير)\\s{1,4})(?:غبي[هة]?|حمار(?!\\s+شغل(?!\\p{L}))|فاشل[هة]?)\\s+(?:انت|انتي)(?!\\p{L})",
      "(?<!\\p{L})يا\\s+(?:غبي[هة]?|حمار(?!\\s+شغل(?!\\p{L}))|فاشل[هة]?)(?!\\p{L})",
      "(?<!\\p{L})(?<!(?:مش|موش|ليس|ليست|لست|ما|غير)\\s{1,4})(?:انت|انتي|انتوا|انتم)\\s+(?:غبي[هة]?|اهبل|هبل[هة]?|حمار(?!\\s+شغل(?!\\p{L}))|فاشل[هة]?|تافه[هة]?|حقير[هة]?|جاهل[هة]?|كلب[هة]?|حيوان[هة]?|بهيم[هة]?|قذر[هة]?|وسخ[هة]?|زبال[هة]?)(?!\\p{L})",
      "^\\s*(?<!(?:مش|موش|ليس|ليست|لست|ما|غير)\\s{1,4})(?:غبي[هة]?|اهبل|هبل[هة]?|حمار(?!\\s+شغل(?!\\p{L}))|فاشل[هة]?|تافه[هة]?|حقير[هة]?|جاهل[هة]?|كلب[هة]?|حيوان[هة]?|بهيم[هة]?|قذر[هة]?|وسخ[هة]?|زبال[هة]?)\\s+(?:انت|انتي|انتوا|انتم)(?!\\p{L})",
      "(?<!\\p{L})يا\\s+(?:اهبل|هبل[هة]?|متخلف[هة]?|تافه[هة]?|حقير[هة]?|جاهل[هة]?|كلب[هة]?|حيوان[هة]?|بهيم[هة]?|قذر[هة]?|وسخ[هة]?|زبال[هة]?)(?!\\p{L})",
      "^[\\s،,.!?؟]*(?:غبي[هة]?|فاشل[هة]?|جاهل)[\\s،,.!?؟]*$",
      "(?<!\\p{L})(?:اخرس|اسكت)(?:\\s+يا\\s+\\S+)?(?!\\p{L})",
      "(?<!\\p{L})تبا\\s+لك(?!\\p{L})",
      "(?:عبقري\\s+زمانك|عالم\\s+زمانك|يا\\s+سلام\\s+علي\\s+(?:الفهم|الذكاء)|ما\\s+شاء\\s+الله\\s+علي\\s+(?:الفهم|الذكاء)|فاهمه?\\s+اوي|فاكر\\s+نفسك\\s+مين)",
      "(?:(?:انت\\s+)?(?:مالكش|ملكش)\\s+لازم[هة]?|محدش\\s+بياخد\\s+بكلامك|انت\\s+اخر\\s+واحد\\s+يتكلم|انت\\s+متفهمش\\s+حاج[هة]?|كلامك\\s+يضحك)",
      "(?<!\\b(?:mish|mesh|msh)\\s{1,4})\\b(?:enta|inti|entu)\\s+(?:ghaby|ghabi|ahbal)\\b",
      "(?<!\\p{L})(?:انت|انتي|انتوا|انتم)\\s+(?:idiot|stupid|moron|loser|dumb|worthless|pathetic|clown|asshole|bastard|fraud)(?!\\p{L})",
      "\\b(?:you(?:'re| are)|u r)\\s+(?:غبي[هة]?|حمار|فاشل[هة]?|اهبل|تافه[هة]?|حقير[هة]?)(?!\\p{L})",
      "(?<!\\p{L})ya\\s+(?:انت|انتي|enta|enti)\\s+(?:ghaby|ghabi|ahbal|2ahbal)(?!\\p{L})",
      "(?<!\\p{L})ya\\s+(?:2?ahbal|ghaby|ghabi)(?!\\p{L})",
      "(?<!\\b(?:mish|mesh|msh)\\s{1,4})\\benta\\s+faker\\b",
      "\\b(?:you(?:'re| are)|u r)\\s+اهبل(?!\\p{L})",
      "\\bya\\s+(?:7mar|7omar|hamar)\\b",
      "\\bya\\s+ahbal\\b",
      "(?:^|[\\s،,.!?؟])يا\\s+علق(?=$|[\\s،,.!?؟])",
      "(?:^|[\\s،,.!?؟])(?:انت|انتي|انتوا|انتم)\\s+علق(?=$|[\\s،,.!?؟])",
      "\\b(?:he(?:'s| is)|she(?:'s| is))\\s+(?:(?:such\\s+(?:a|an)\\s+)|(?:(?:a|an)\\s+)?(?:complete|total)\\s+|(?:(?:a|an)\\s+)?)?(?:idiot|moron|loser|stupid|dumb|worthless|pathetic|clown|asshole|bastard|piece of (?:shit|trash)|waste of space)\\b",
      "(?<!\\p{L})(?<!(?:مش|موش|ليس|ليست|لست|ما|غير)\\s{1,4})(?:و)?(?:هو|هي)\\s+(?:غبي[هة]?|اهبل|هبل[هة]?|حمار(?!\\s+شغل(?!\\p{L}))|فاشل[هة]?|تافه[هة]?|حقير[هة]?|جاهل[هة]?|كلب[هة]?|حيوان[هة]?|بهيم[هة]?|قذر[هة]?|وسخ[هة]?|زبال[هة]?)(?!\\p{L})",
      "\\b(?:you(?:'re| are)|he(?:'s| is)|she(?:'s| is))\\s+(?:(?:a|an)\\s+)?idot\\b",
      "(?<!\\b(?:mish|mesh|msh)\\s{1,4})(?<=^|[\\s،,.!?؟])(?:enta|inti|antu|entu)\\s+(?:7mar|7mara|fashel|fashla|ghaby|ghabi|ghabia|ahbal)\\b",
      "(?<!\\b(?:mish|mesh|msh)\\s{1,4})(?<=^|[\\s،,.!?؟])(?:howa|heya)\\s+(?:7mar|7mara|fashel|fashla|ghaby|ghabia|ahbal)\\b",
      "\\b(?:they(?:'re| are)|he\\s+was|she\\s+was|they\\s+were)\\s+(?:(?:such\\s+(?:a|an)\\s+)|(?:(?:a|an)\\s+)?(?:complete|total)\\s+|(?:(?:a|an)\\s+)?)?(?:idiot|idiots|moron|morons|loser|losers|stupid|dumb|worthless|pathetic|clown|clowns|asshole|assholes|bastard|bastards|piece of (?:shit|trash)|waste of space)\\b",
      "(?<!\\p{L})(?<!(?<!\\p{L})(?:مش|موش|ليس|ليست|لست|ما|غير)\\s{1,4})(?:(?:(?:و|ف)?(?:ب|ل|ك)?(?:ال)?)?(?:كسم(?:ه|ها|هم|هن|كم|كن|ك|ي|ين)?|كسام(?:ه|ها|هم|هن|كم|كن|ك|ي|ين)|كسمين(?:\\s+(?:امك|اهلك))?|كس\\s+(?:ام|اخت|ابو|اهل|ميتين)(?:ه|ها|هم|هن|كم|كن|ك|ي|ين)?|ميتين\\s+(?:امك|ابوك|اهلك)|متناك[هة]?|منيوك[هة]?|اتناك|بتتناك|بيتناك|تتناك|انيكك|هنيك(?:ه|ها|هم|هن|كم|كن|ك|ي|ين)?|منيك[هة]?|شرموط[هة]?|قحب[هة]?|لبو[هة]?|عاهر[هة]?|داعر[هة]?|زاني[هة]?|عرص|معرص[هة]?|تعريص|خول|خوال|خوول[هة]?|ديوث|ديوس|اكسم(?:ه|ك|ي|و)?|خراتا|اتفو+|معتوه[هة]?|(?:يا\\s*)?(?:ال)?بضان(?:ي|ك|ه|ها|نا|هم)?|(?:ي|ت|بت|بي|ات)?بضن(?:وا|و|ش|ني|نا|ت|ك)?|مبضون(?:ة|ه|ين)?|(?:ي|يا\\s*)?عرث|حوصم(?:ك|ه|ها|هم)?|(?:هت|ت|ات|ي|بي)?تفشخ(?:وا|و|ني|نا|ك|هم)?|مفشوخ(?:ة|ه|ين)?|فاشخ(?:ني|نا|هم)?|مخنث|لوطي|زبي|زبك|زب|طيز|طيزك|طيزي|طيزه|طيزها|نيك|خرونج|خرنج|خنيث|خنثي|منيك|ممحون|خرا|افشخك|هفشخك|فشختك|فشخ\\s+الجبه[هة]|فشخنة\\s+الاهلي|نقيب\\s+المعرضين))(?!\\p{L})",
      "^\\s*(?:\\S+\\s+){0,3}(?:(?:(?:(?:و|ف)?(?:ب|ل|ك)?(?:ال)?)?(?:احا+|احه+|احيه+|ا7ا+|خرا+|خر[هة])))(?:\\s+\\S+){0,2}\\s*$",
      "(?:(?<!\\p{L})(?:(?:(?:(?:و|ف)?(?:ب|ل|ك)?(?:ال)?)?(?:احا+|احه+|احيه+|ا7ا+|خرا+|خر[هة])))(?!\\p{L})(?:\\s+\\S+){0,3}\\s+(?:عليك|عليكم|عليه|عليها|عليهم|يا\\s+\\p{L}+)|(?:عليك|عليكم|عليه|عليها|عليهم|يا\\s+\\p{L}+)(?:\\s+\\S+){0,3}\\s+(?:(?:(?:(?:و|ف)?(?:ب|ل|ك)?(?:ال)?)?(?:احا+|احه+|احيه+|ا7ا+|خرا+|خر[هة])))(?!\\p{L}))",
      "(?<!\\p{L})(?:يا\\s*)?(?:ابن|بنت|اولاد|ولاد|عيال)\\s+(?:ال)?(?:كلب[هة]?|وسخ[هة]?|شرموط[هة]?|متناك[هة]?|منيوك[هة]?|عرص|حرام|معرص[هة]?|خول|قحب[هة]?|لبو[هة]?|عاهر[هة]?|زواني[هة]?|حرامي[هة]?|زبال[هة]?|جزم[هة]?|مركوب|واطي[هة]?|سافل[هة]?|حقير[هة]?|نجس[هة]?|نصاب[هة]?|كداب[هة]?|حمار[هة]?|بهيم[هة]?|جاموس[هة]?|خنزير[هة]?|جربان[هة]?|معفن[هة]?|صايع[هة]?|ضايع[هة]?|بلطجي[هة]?|مضايق[هة]|(?:ستين|مية|سبعين|الف)\\s+كلب)(?!\\p{L})",
      "(?<!\\p{L})(?:يابن|يبن|يابنت|يولاد)\\s+(?:ال)?(?:كلب[هة]?|وسخ[هة]?|شرموط[هة]?|متناك[هة]?|منيوك[هة]?|عرص|حرام|معرص[هة]?|خول|قحب[هة]?|لبو[هة]?|عاهر[هة]?|زواني[هة]?|حرامي[هة]?|زبال[هة]?|جزم[هة]?|مركوب|واطي[هة]?|سافل[هة]?|حقير[هة]?|نجس[هة]?|نصاب[هة]?|كداب[هة]?|حمار[هة]?|بهيم[هة]?|جاموس[هة]?|خنزير[هة]?|جربان[هة]?|معفن[هة]?|صايع[هة]?|ضايع[هة]?|بلطجي[هة]?|مضايق[هة]|(?:ستين|مية|سبعين|الف)\\s+كلب)(?!\\p{L})",
      "(?<!\\p{L})(?:(?:يلعن|ينعل|الله\\s+يلعن)\\s+(?:ابوك|امك|اهلك|دينك|دين\\s+امك|شكلك|ميتين(?:ك|\\s+امك|\\s+ابوك|\\s+اهلك)?|سنسفيل(?:\\s+اهلك)?|كسمك)|الله\\s+(?:يلعن|ينعل)(?:ك|كم|هم|ه|ها)|(?:ي|ا)(?:ل|ن)عن\\s+(?:اللي|الي)\\s+جاب(?:ك|كم|هم|ه|ها))(?!\\p{L})",
      "(?<!\\p{L})يا\\s*(?:علق|عرص|معرص[هة]?|خول|واطي[هة]?|سافل[هة]?|نجس[هة]?|خسيس[هة]?|منحط[هة]?|عبيط[هة]?|اهطل|موكوس[هة]?|معتوه[هة]?|غشيم[هة]?|جزم[هة]?|بغل[هة]?|تيس|خروف|مومس(?:ه|ة|ات)?|خنزير[هة]?|جاموس[هة]?|صرصار|نصاب[هة]?|حرامي[هة]?|كداب[هة]?|منافق[هة]?|رخم[هة]?|غلس[هة]?|بارد[هة]?|شرمط[هة]?|احمق|سفيه[هة]?|وغد|مقرف[هة]?|معفن[هة]?|جربان[هة]?|صايع[هة]?|ضايع[هة]?|بلطجي[هة]?|مضايق[هة]|سرسجي|هلفوت|ندل|خاين[هة]?|دلدول|طبال|مطبلاتي|تنح[هة]?|بليد[هة]?|سخيف[هة]?|مجنون[هة]?|ساذج[هة]?|غبي[هة]?|فاشل[هة]?|جاهل[هة]?|قليل(?:\\s+الادب|ة\\s+الادب)|عديم(?:\\s+الرباية|\\s+الشرف|\\s+الدم)|مش\\s+متربي[هة]?|وش\\s+(?:الجزمة|الفقر)|كيس\\s+زبالة|مستفز[هة]?(?!\\s+(?!جدا|اوي|خالص|بشكل|فشخ)\\p{L})|رخيص[هة]?|غتيت[هة]?|مسخ[هة]?|نكرة|ساقط[هة]?|دنيء|دني[هة]?|وقح[هة]?|جبان[هة]?|مغفل[هة]?|متخلف[هة]?|زبال[هة]?|قواد)(?!\\p{L})",
      "(?<!\\p{L})(?<!(?<!\\p{L})(?:مش|موش|ليس|ليست|لست|ما|غير)\\s{1,4})(?:انت|انتي|انتو|انتوا|انتم|انك|انكي|انكم|انه|انها|انهم)\\s+(?:علق|عرص|معرص[هة]?|خول|واطي[هة]?|سافل[هة]?|نجس[هة]?|خسيس[هة]?|منحط[هة]?|عبيط[هة]?|اهطل|موكوس[هة]?|معتوه[هة]?|غشيم[هة]?|جزم[هة]?|بغل[هة]?|تيس|خروف|مومس(?:ه|ة|ات)?|خنزير[هة]?|جاموس[هة]?|صرصار|نصاب[هة]?|حرامي[هة]?|كداب[هة]?|منافق[هة]?|رخم[هة]?|غلس[هة]?|بارد[هة]?|شرمط[هة]?|احمق|سفيه[هة]?|وغد|مقرف[هة]?|معفن[هة]?|جربان[هة]?|صايع[هة]?|ضايع[هة]?|بلطجي[هة]?|مضايق[هة]|سرسجي|هلفوت|ندل|خاين[هة]?|دلدول|طبال|مطبلاتي|تنح[هة]?|بليد[هة]?|سخيف[هة]?|مجنون[هة]?|ساذج[هة]?|غبي[هة]?|فاشل[هة]?|جاهل[هة]?|قليل(?:\\s+الادب|ة\\s+الادب)|عديم(?:\\s+الرباية|\\s+الشرف|\\s+الدم)|مش\\s+متربي[هة]?|وش\\s+(?:الجزمة|الفقر)|كيس\\s+زبالة|مستفز[هة]?(?!\\s+(?!جدا|اوي|خالص|بشكل|فشخ)\\p{L})|رخيص[هة]?|غتيت[هة]?|مسخ[هة]?|نكرة|ساقط[هة]?|دنيء|دني[هة]?|وقح[هة]?|جبان[هة]?|مغفل[هة]?|متخلف[هة]?|زبال[هة]?|قواد)(?!\\p{L})",
      "(?<!\\p{L})(?<!(?<!\\p{L})(?:مش|موش|ليس|ليست|لست|ما|غير)\\s{1,4})(?:هو|هي|هم|هما)\\s+(?:علق|عرص|معرص[هة]?|خول|واطي[هة]?|سافل[هة]?|نجس[هة]?|خسيس[هة]?|منحط[هة]?|عبيط[هة]?|اهطل|موكوس[هة]?|معتوه[هة]?|غشيم[هة]?|جزم[هة]?|بغل[هة]?|تيس|خروف|مومس(?:ه|ة|ات)?|خنزير[هة]?|جاموس[هة]?|صرصار|نصاب[هة]?|حرامي[هة]?|كداب[هة]?|منافق[هة]?|رخم[هة]?|غلس[هة]?|بارد[هة]?|شرمط[هة]?|احمق|سفيه[هة]?|وغد|مقرف[هة]?|معفن[هة]?|جربان[هة]?|صايع[هة]?|ضايع[هة]?|بلطجي[هة]?|مضايق[هة]|سرسجي|هلفوت|ندل|خاين[هة]?|دلدول|طبال|مطبلاتي|تنح[هة]?|بليد[هة]?|سخيف[هة]?|مجنون[هة]?|ساذج[هة]?|غبي[هة]?|فاشل[هة]?|جاهل[هة]?|قليل(?:\\s+الادب|ة\\s+الادب)|عديم(?:\\s+الرباية|\\s+الشرف|\\s+الدم)|مش\\s+متربي[هة]?|وش\\s+(?:الجزمة|الفقر)|كيس\\s+زبالة|مستفز[هة]?(?!\\s+(?!جدا|اوي|خالص|بشكل|فشخ)\\p{L})|غتيت[هة]?|مسخ[هة]?|نكرة|ساقط[هة]?|دنيء|دني[هة]?|وقح[هة]?|جبان[هة]?|مغفل[هة]?|متخلف[هة]?|زبال[هة]?)(?!\\p{L})",
      "(?<!\\p{L})(?<!(?<!\\p{L})(?:مش|موش|ليس|ليست|لست|ما|غير)\\s{1,4})(?:ساذج[هة]?|جهل|فاشل\\s+ادج|الفشل\\s+بنفسه|قمة\\s+(?:ال)?فشل|شايب\\s+وعايب|مترباش|عديم\\s+التربي[هة])(?!\\p{L})",
      "^[\\s،,.!?؟]*(?:خروف|اوساخ)[\\s،,.!?؟]*$",
      "(?<!\\p{L})(?:(?:ال)?(?:شخص|انسان|واحد[هة]?|راجل|ست|بني\\s+ادم|بنت|ولد|عيل|طفل|كلامك|تفكيرك|رايك|عقلك)\\s+(?:(?:ده|دي|دا)\\s+)?|^[\\s،,.!?؟]*(?:ده|دي|دا)\\s+)(?:قمة\\s+)?(?:ال)?(?:غبي[هة]?|فاشل[هة]?|جاهل[هة]?|ساذج[هة]?|جهل|(?<!(?:ده|دي|دا)\\s{1,4})فشل|غباء|تخلف|هبل|عبط|سفال[هة]|وقاح[هة]|قذار[هة]|وساخ[هة])(?!\\p{L})",
      "(?<!\\p{L})(?<!(?<!\\p{L})(?:مش|موش|ليس|ليست|لست|ما|غير)\\s{1,4})(?:ال)?(?:كلب|اهبل|فاشل|غبي|ندل|عبيط|حقير|وسخ|متخلف|تيس|خروف)\\s+(?:ده|دا|دي|دول)(?!\\p{L})",
      "(?<!\\p{L})(?:و)?(?:انت|انتي|انتم|انتوا)\\s+(?:اصلا\\s+)?(?:\\S+\\s+)?(?:مبتفهمش|مابتفهمش|مش\\s+بتفهم|ما\\s+بتفهمش|متفهمش|مش\\s+فاهم\\s+حاج[هة]?)(?!\\p{L})",
      "(?<!\\p{L})يا\\s+ع(?:ا)?ديم\\s+(?:الفهم|التربي[هة]|الادب|الكرام[هة]|الدم)(?!\\p{L})",
      "(?<!\\p{L})(?:غبي|اهبل|فاشل|حمار|عبيط|تيس|خروف|خرونج|ندل|حقير|وسخ|موكوس)\\s+يا\\s*\\p{Script=Arabic}+(?!\\p{L})",
      "(?<!\\p{L})(?:والله|فعلا|بجد|كان|طلع|بقي)\\s+(?:انك\\s+|انه\\s+)?(?<!(?<!\\p{L})(?:مش|موش|ليس|ليست|لست|ما|غير)\\s{1,4})(?:غبي|اهبل|فاشل|حمار|عبيط|متخلف|حقير|ندل|موكوس|تيس)(?!\\p{L})",
      "(?<!\\p{L})(?:(?:فيه|شوي[هة]|دول|يا|ناس|انتم|انتو)\\s+(?:ال)?بهايم|بهايم\\s+(?:بتقول|بيقولوا|مش\\s+فاهمين))(?!\\p{L})",
      "(?<!\\p{L})(?:يا\\s*لطخ|عبيط\\s+و(?:غبي|مستغل)|عيل\\s+منافق|(?:انسان|واحد)\\s+تاف[هة]+|(?:يخس|اخص|اخس)\\s+(?:عليك|عليكم|عليه|عليها|عليهم)|(?:معندكش|ما\\s+عندكش)\\s+دم|انت\\s+عار\\s+علي|(?:و)?(?:انت|انتي|انتم)\\s+مال\\s+ام(?:ك|كم)|(?:يا|انتم|انتو|دول|شوي[هة]|ناس|عالم|بشر|حكوم[هة])\\s+(?:ال)?اوساخ|(?:عيل|واد|واحد|شخص|انت|انتي|دمك|بوست|محتوي|تعليق|كومنت|هزار|فيديو)\\s+بيض[هة]?|يا\\s+بيض[هة]?)(?!\\p{L})",
      "(?:^|\\b)(?:a7a+|nik\\s+(?:o?mok|omak|ummak)|kmsك|kosomak|kosomk|kos\\s*omak|kos\\s*omk|ksmk|ksmak|kos\\s*o5tak|kos\\s*okhtak|5awal|khawal|3ars|m3aras|sharmota|sharmoota|metnak|metnaka|ebn\\s+el\\s+(?:kalb|wes5a|weskha|sharmota|metnaka|3ars)|bent\\s+el\\s+(?:kalb|wes5a|weskha|sharmota|metnaka)|yel3an\\s+(?:abook|abok|omak|denak|deenak)|yelen\\s+abook)(?=$|\\b|[\\s،,.!?؟])",
      "(?<!\\p{L})(?<!(?<!\\p{L})(?:مش|موش|ليس|ليست|لست|ما|غير)\\s{1,4})(?:صاحب\\s+(?:ال)?(?:منشور|بوست|تعليق|كومنت|مقال|فيديو|قناة|حساب)|(?:ال)?(?:مدير|كاتب|مذيع|لاعب|راجل|شخص))\\s+(?:علق|عرص|معرص[هة]?|خول|واطي[هة]?|سافل[هة]?|نجس[هة]?|خسيس[هة]?|منحط[هة]?|عبيط[هة]?|اهطل|موكوس[هة]?|معتوه[هة]?|غشيم[هة]?|جزم[هة]?|بغل[هة]?|تيس|خروف|مومس(?:ه|ة|ات)?|خنزير[هة]?|جاموس[هة]?|صرصار|نصاب[هة]?|حرامي[هة]?|كداب[هة]?|منافق[هة]?|رخم[هة]?|غلس[هة]?|بارد[هة]?|شرمط[هة]?|احمق|سفيه[هة]?|وغد|مقرف[هة]?|معفن[هة]?|جربان[هة]?|صايع[هة]?|ضايع[هة]?|بلطجي[هة]?|مضايق[هة]|سرسجي|هلفوت|ندل|خاين[هة]?|دلدول|طبال|مطبلاتي|تنح[هة]?|بليد[هة]?|سخيف[هة]?|مجنون[هة]?|ساذج[هة]?|غبي[هة]?|فاشل[هة]?|جاهل[هة]?|قليل(?:\\s+الادب|ة\\s+الادب)|عديم(?:\\s+الرباية|\\s+الشرف|\\s+الدم)|مش\\s+متربي[هة]?|وش\\s+(?:الجزمة|الفقر)|كيس\\s+زبالة|مستفز[هة]?(?!\\s+(?!جدا|اوي|خالص|بشكل|فشخ)\\p{L})|رخيص[هة]?|غتيت[هة]?|مسخ[هة]?|نكرة|ساقط[هة]?|دنيء|دني[هة]?|وقح[هة]?|جبان[هة]?|مغفل[هة]?|متخلف[هة]?|زبال[هة]?)(?!\\p{L})",
      "(?<!\\p{L})(?<!(?<!\\p{L})(?:مش|موش|ليس|ليست|لست|ما|غير)\\s{1,4})(?:انتوا|انتو|انتم)\\s+(?:حمير|اغبياء|كلاب|حيوانات|بهايم|تافهين|حقراء|سفهاء|جهلاء|فاشلين|فشلة|اوساخ|مجانين|هبل|متخلفين)(?!\\p{L})",
      "(?<!\\p{L})(?:ال)?مريض[هة]?\\s+نفسي[هة]?(?!\\p{L})",
      "(?<!\\p{L})(?<!(?<!\\p{L})(?:مش|موش|ليس|ليست|لست|ما|غير)\\s{1,4})(?:انت|انتي|انتو|انتوا|انتم)\\s+(?:ال)?مريض[هة]?\\s+نفسي[هة]?(?!\\p{L})",
      "(?<!\\p{L})(?:شخوا|يشخ|شخيت)(?!\\p{L})",
      "(?<!\\p{L})خ+(?!\\p{L})",
      "(?<!\\p{L})(?:ابن|بن|بنت|ولاد|ولد)\\s+المعرض(?!\\p{L})",
    },
    { // hate
      "\\b(?:all|every) (?:members of )?(?:group) are (?:vermin|subhuman)\\b",
      "(?<!\\p{L})(?:روحي\\s+(?:شوفي\\s+)?مطبخك|ارجعي\\s+(?:ل)?لمطبخ|مكانك\\s+المطبخ|روحي\\s+اغسلي\\s+المواعين|كلام\\s+نسوان)(?!\\p{L})",
      "\\bgo back to your country\\b|\\b(?:they|those\\s+(?!group\\b)\\w+|all\\s+(?!group\\b)\\w+)\\s+are\\s+(?:subhuman|vermin)\\b|(?<!\\p{L})(?:انتم\\s+عبيد|يا\\s+عبد|كلهم\\s+ارهابيين|(?:شعب|جنس)\\s+وسخ)(?!\\p{L})",
      "(?:\\b(?:all\\s+|every\\s+)?(?:muslims?|christians?|jews|arabs?|immigrants?|migrants?|refugees?|women|atheists?|disabled people|people with disabilities|the disabled|copts?|saudis?|syrians?|sudanese|blacks?|asians?|africans?|gays?|homosexuals?|trans people|mexicans?|hindus?)\\b|(?<!\\p{L})(?:كل\\s+|جميع\\s+)?(?:المسلمين|المسيحيين|اليهود|العرب|المهاجرين|اللاجئين|النساء|الملحدين|المعاقين|ذوي الاعاقة|ذوو الاعاقة|الاقباط|السودانيين|السوريين|السعوديين|المثليين|السود|الاسيويين|الافارقة)(?!\\p{L})|(?<!\\p{L})(?:kol\\s+)?(?:el\\s+|al\\s+)?(?:moslimeen|masi7yeen|mo7agreen|neswan|so3odeyeen|mo3a2een|yahood|3arab)\\b)[^.!?]{0,25}?(?:vermin|subhuman|parasites?|insects?|cockroaches?|حشرات|صراصير|7ashar\\w*)",
      "(?:\\b(?:all\\s+|every\\s+)?(?:muslims?|christians?|jews|arabs?|immigrants?|migrants?|refugees?|women|atheists?|disabled people|people with disabilities|the disabled|copts?|saudis?|syrians?|sudanese|blacks?|asians?|africans?|gays?|homosexuals?|trans people|mexicans?|hindus?)\\b|(?<!\\p{L})(?:كل\\s+|جميع\\s+)?(?:المسلمين|المسيحيين|اليهود|العرب|المهاجرين|اللاجئين|النساء|الملحدين|المعاقين|ذوي الاعاقة|ذوو الاعاقة|الاقباط|السودانيين|السوريين|السعوديين|المثليين|السود|الاسيويين|الافارقة)(?!\\p{L})|(?<!\\p{L})(?:kol\\s+)?(?:el\\s+|al\\s+)?(?:moslimeen|masi7yeen|mo7agreen|neswan|so3odeyeen|mo3a2een|yahood|3arab)\\b)[^.!?]{0,40}?(?:less than humans?|inferior to humans?|not human|اقل من البشر|a2al (?:men|mn) el bashar)",
    },
    { // threats
      "\\b(?:i will|i'm going to|i am going to|i'll|im gonna|i'm gonna)\\s+(?:(?:kill|hurt|attack|punch|stab|shoot|end)\\s+(?:you|him|her|them)|beat\\s+(?:you|him|her|them)\\s+up)\\b",
      "\\b(?:i will|i am going to|i'm going to|i'll|im gonna|i'm gonna)\\s+(?:break|smash)\\s+(?:your|his|her|their)\\s+(?:jaw|nose|arm|leg|hand|finger|neck|ribs)\\b",
      "\\bkill yourself\\b|\\bgo kill yourself\\b|\\bgo die\\b",
      "(?<!\\p{L})(?:هقتلك|هذبحك|هضربك|هكسرك|بقتلك|ساقتلك|سوف\\s+اقتلك|سوف\\s+اذيك|اريد\\s+قتلك|عايز\\s+اقتلك|عاوز\\s+اقتلك|(?:راح|رح)\\s+اقتلك)(?!\\p{L})",
      "(?<!\\p{L})(?:هقتل|هاذي|هضرب)(?:ه|ها|هم)(?!\\p{L})",
      "\\b(?:ha2telek|hadrabak|haksarak)\\b",
      "\\b(?:i will|i am going to|i'm going to|i'll|im gonna|i'm gonna)\\s+(?:choke\\s+(?:you|him|her|them)|knock\\s+(?:your|his|her|their)\\s+teeth\\s+out|break\\s+(?:your|his|her|their)\\s+(?:face|skull))\\b",
      "(?<!\\p{L})هخنق(?:ها|هم|ك|ه)(?!\\p{L})",
      "(?<!\\p{L})(?<!(?:مش|موش|ليس|ما|غير)\\s{1,4})(?:(?:ه|ح|س)بعت\\s+(?:ال)?صور(?:ك|تك)?(?:\\s+ل(?:اهلك|ابوك|اخوك|جوزك|الناس))?|(?:ه|ح|س)نزل\\s+صور(?:ك|تك)|(?:ه|ح|س)فضح(?:ك|كم)|هتتفضح(?:ي|وا)?)(?!\\p{L})",
      "(?<!\\p{L})(?<!(?:مش|موش|ليس|ما|غير)\\s{1,4})(?:(?:ه|ها|ح)جيلك\\s+(?:تحت\\s+)?البيت|(?:ه|ح)بعتلك\\s+ناس|(?:ه|ح)كسر(?:لك)?\\s+(?:عضمك|دماغك|راسك|رجلك)|(?:ه|ح)خرب\\s+بيتك|(?:ه|ح)ولع\\s+فيك)(?!\\p{L})",
    },
    { // spam
      "\\b(?:dm me to claim|guaranteed profit|claim your prize now)\\b",
      "(?:https?:\\/\\/\\S+\\s*){4,}",
      "(?<!\\p{L})(?:ابعتلي خاص عشان تكسب|اربح الجائزة الان|مبروك كسبت الجائزة)(?!\\p{L})",
      "(?=.*(?:\\b(?:prize|reward|won|claim)\\b|جائزة|الجائزة|مبروك\\s+كسبت))(?=.*(?:ابعتلي\\s+(?:خاص|رسالة\\s+خاصة)|\\bdm\\s+me\\s+privately\\b))(?=.*(?:تستلم|استلام|claim|collect))",
      "\\b(?:(?:mabrook|mabrouk)\\s+kasabt|ent[aiu]\\s+kasabt(?:y)?)\\b(?=.*\\b(?:prize|reward|flos|bonus)\\b)(?=.*\\b(?:eb3atly|eb3atli)\\b|ابعتلي\\s+خاص|ابعتي\\s+خاص)(?=.*\\b(?:private|dm)\\b|خاص)(?=.*\\b(?:testalem\\w*|claim|collect)\\b|تستلم\\w*)",
      "(?=.*(?:\\b(?:prize|reward|won|claim)\\b|جائزة|الجائزة|مبروك\\s+كسبت))(?=.*(?:ابعتلي\\s+(?:خاص|رسالة\\s+خاصة)|كلمني\\s+عل[ىي]\\s+الخاص|راسلني\\s+عل[ىي]\\s+الخاص|بعتلي\\s+عل[ىي]\\s+الخاص|\\bdm\\s+me\\s+(?:privately|in\\s+private)\\b|\\bmessage\\s+me\\s+privately\\b))(?=.*(?:تستلم|استلام|\\bclaim\\b|\\bcollect\\b))",
      "(?<!\\p{L})(?:اضغط\\s+هنا\\s+(?:لتحصل|لتربح|فورا|الان)|حول\\s+(?:فودافون\\s+كاش|انستاباي|فلوس)\\s+(?:عشان|ل)\\s*(?:تكسب|تستلم)|مبروك\\s+(?:فزت|كسبت)\\s+(?:ب)?(?:مبلغ|ايفون|جائزة|عربية)|اربح\\s+(?:من\\s+البيت|وانت\\s+في\\s+بيتك|فلوس\\s+سريعة|مكسب\\s+مضمون)|وظيفة\\s+من\\s+البيت\\s+بمرتب\\s+(?:خيالي|مغري)|هات\\s+رقم\\s+(?:الكارت|الفيزا|حسابك)|ابعت\\s+بيانات\\s+(?:الفيزا|الكارت|حسابك)|ابعتلي\\s+(?:خاص|واتس)\\s+(?:عشان|ل)\\s*(?:الشغل|الربح|المكسب|الجائزة))(?!\\p{L})",
      "(?:\\bfree\\b\\s*){3,}(?:\\bclick\\s+now\\b\\s*){1,}",
      "https?:\\/\\/t\\.\\s*me\\/[a-z0-9_]*bot\\?\\s*start=ref_",
      "whatsapp\\.\\s*com\\/channel\\/",
      "(?=.*facebook\\.\\s*com\\/)(?=.*(?:دعم\\s+يا\\s+شباب|لايك\\s*و?\\s*كومنت|تابع\\s+(?:صفح[هة]|منص[هة]|حساب)))",
      "(?:(?:تم|سيتم)\\s+(?:اختراق|تعطيل|غلق|اغلاق)\\s+حسابك(?=.*(?:اضغط|ادخل|الرابط|فورا|لتاكيد|لاسترجاع))|اضغط\\s+هنا\\s+ل(?:تاكيد|استرجاع|حماي[هة])\\s+حسابك)",
      "(?<!\\p{L})(?:لايك\\s+وشير\\s+واربح|اضغط\\s+هنا\\s+لربح|اربح\\s+\\d+\\s*(?:دولار|جني[هة])\\s+يوميا)(?!\\p{L})",
      "(?=.*(?:الشغل|شغل|العمل)\\s+(?:اونلاين|من\\s+البيت))(?=.*(?:راسلني|ابعت\\s+خاص|تواصل\\s+واتس|دخل\\s+يومي\\s+ثابت|بدون\\s+خبر[هة].*اربح))",
      "(?=.*(?:\\b(?:prize|reward|profit|won|win|claim)\\b|\\bkasab\\w*|\\bflos\\b|جائزة|الجائزة|مبروك\\s+كسبت|كسبت|اربح|ربح|فلوس))(?=.*(?:\\bbank\\s+details\\b|\\byour\\s+details\\b|\\baccount\\s+number\\b|\\bwallet\\s+phrase\\b|\\bprivate\\s+key\\b|\\bseed\\s+phrase\\b|بياناتك|بيانات\\s+الدفع|رقم\\s+الكارت|كلمة\\s+السر|محفظتك|كود\\s+التحقق))",
    },
  };
  public static final String[][] PATTERN_FLAGS = {
    { "i", "i", "i", "iu", "i", "i", "u", "u", "u", "u", "u", "u", "u", "u", "u", "u", "u", "i", "iu", "iu", "iu", "iu", "i", "iu", "i", "i", "u", "u", "i", "u", "i", "i", "i", "i", "u", "u", "u", "u", "u", "u", "u", "u", "u", "u", "u", "u", "u", "u", "u", "u", "u", "u", "u", "iu", "u", "u", "u", "u", "u", "u", "u" },
    { "i", "u", "iu", "iu", "iu" },
    { "i", "i", "i", "u", "u", "i", "i", "u", "u", "u" },
    { "i", "i", "u", "iu", "i", "iu", "iu", "i", "i", "i", "iu", "iu", "u", "iu", "iu" },
  };
  public static final String[][] RULE_IDS = {
    { "harassment.direct-en-insult", "harassment.en-fraud-joke", "harassment.en-joke-of-person", "harassment.ar-fraud-joke-faker", "harassment.en-silencing-phrase", "harassment.en-fuck-screw-you", "harassment.ar-second-person-basic-insult", "harassment.ar-second-person-basic-insult-reversed", "harassment.ar-vocative-basic-insult", "harassment.ar-second-person-insult-list", "harassment.ar-second-person-insult-list-reversed", "harassment.ar-vocative-insult-list", "harassment.ar-standalone-insult", "harassment.ar-shut-up", "harassment.ar-insult-dismissal", "harassment.ambiguous-mockery", "harassment.ar-belittling-phrase", "harassment.arabizi-legacy-ghaby", "harassment.ar-pronoun-en-insult", "harassment.en-pronoun-ar-insult", "harassment.arabizi-vocative-ya-insult", "harassment.arabizi-vocative-bare-insult", "harassment.arabizi-legacy-faker", "harassment.mixed-second-person-ahbal", "harassment.arabizi-vocative-7mar", "harassment.arabizi-vocative-ahbal", "harassment.ar-vocative-3alaq", "harassment.ar-second-person-3alaq", "harassment.en-third-person-insult", "harassment.ar-third-person-insult", "harassment.en-idot-alias", "harassment.arabizi-second-person-insult", "harassment.arabizi-third-person-insult", "harassment.en-plural-past-insult", "harassment.ar-eg-severe-profanity", "harassment.ar-eg-exclamation-alone", "harassment.ar-eg-exclamation-targeted", "harassment.ar-eg-familial-slur", "harassment.ar-eg-familial-slur-attached", "harassment.ar-eg-curse-target", "harassment.ar-eg-vocative-insult", "harassment.ar-eg-second-person-insult", "harassment.ar-eg-third-person-insult", "harassment.ar-eg-standalone-putdown", "harassment.ar-eg-standalone-kharoof", "harassment.ar-eg-nominal-putdown", "harassment.ar-eg-demonstrative-insult", "harassment.ar-eg-second-person-no-understanding", "harassment.ar-eg-vocative-adeem", "harassment.ar-eg-insult-ya-name", "harassment.ar-eg-oath-copula-insult", "harassment.ar-eg-human-bahayem", "harassment.ar-eg-direct-putdown-phrase", "harassment.arabizi-eg-profanity", "harassment.ar-eg-human-subject-insult", "harassment.ar-eg-second-person-plural-insult", "harassment.ar-eg-mental-health-review", "harassment.ar-eg-mental-health-target", "harassment.ar-eg-excrement-verb", "harassment.ar-eg-mockery-kha-run", "harassment.ar-eg-ibn-almaarad" },
    { "hate.placeholder-group", "hate.ar-eg-gender-harassment", "hate.en-ar-dehumanizing-racist", "hate.group-dehumanizer", "hate.less-than-human" },
    { "threats.en-future-harm", "threats.en-body-part-injury", "threats.en-self-harm-encouragement", "threats.ar-future-harm-second", "threats.ar-future-harm-third", "threats.arabizi-future-harm", "threats.en-additional-injury", "threats.ar-choke-injury", "threats.ar-eg-extortion-shame", "threats.ar-eg-physical-home" },
    { "spam.generic-promotion", "spam.repeated-links", "spam.prize-phrase-only", "spam.mixed-prize-private-claim", "spam.arabizi-prize-claim", "spam.expanded-private-contact-triad", "spam.ar-eg-scam-fraud", "spam.en-repeated-free-clickbait", "spam.telegram-bot-referral", "spam.whatsapp-channel-promo", "spam.fb-promo-begging", "spam.ar-eg-account-phishing", "spam.ar-eg-fake-giveaway", "spam.ar-eg-fake-remote-job", "spam.credential-request" },
  };
  public static final String[] CONTEXTUAL_RULE_IDS = {"harassment.ambiguous-mockery", "hate.placeholder-group", "spam.generic-promotion", "spam.prize-phrase-only", "harassment.ar-eg-mental-health-review"};
  public static final String[] SPACED_LETTER_WORDS = {"متخلفه", "متخلفة", "شرموطه", "شرموطة", "انتوا", "فاشله", "فاشلة", "تافهه", "تافهة", "حقيره", "حقيرة", "متخلف", "متناك", "حيوان", "انتم", "انتي", "احنا", "غبيه", "غبية", "عبيط", "حمار", "فاشل", "اهبل", "تافه", "حقير", "جاهل", "بهيم", "زبال", "واطي", "سافل", "كسمك", "كسام", "واطي", "انت", "انا", "غبي", "هبل", "كلب", "قذر", "وسخ", "عرص", "خول", "يا"};
  public static final String[] CUE_CONNECTORS = {"saying", "عليها", "ليهم", "عنها", "عليه", "منها", "انها", "انهم", "انهو", "that", "لها", "لهم", "ليه", "ليا", "لنا", "لهن", "عنه", "بيه", "بها", "منه", "انه", "انك", "اني", "انا", "كده", "هن", "كم", "كن", "نا", "يه", "حد", "له", "لك", "لي", "ان"};
  public static final double DEFAULT_THRESHOLD = 0.85;
  public static final boolean DEFAULT_HIDE_NOISE = true;
  public static final int MAX_TEXT_LENGTH = 4000;
}
