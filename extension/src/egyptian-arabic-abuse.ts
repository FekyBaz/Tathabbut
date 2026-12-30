/**
 * Reviewed, high-confidence Egyptian Arabic profanity and personal-abuse patterns.
 *
 * Keep entries phrase/token based. Severe standalone profanity (explicit sexual
 * or familial slurs) is matched directly, while milder insults require a
 * personal target (vocative, second-person, or third-person).
 *
 * Note: `normalizeForRules` in `policy.ts` already strips diacritics/tatweel,
 * normalizes alef forms (أإآٱ -> ا) and alef maqsura (ى -> ي), and collapses
 * 3+ repeated letters.
 */
export const EGYPTIAN_ARABIC_PERSONAL_ABUSE = {
  // Vocatives are direct address; do not match the insult token by itself.
  vocativeInsults: [
    /(?:^|[\s،,.!?؟])يا\s+علق(?=$|[\s،,.!?؟])/u
  ],
  // Explicit second-person grammar supplies the personal target.
  secondPersonInsults: [
    /(?:^|[\s،,.!?؟])(?:و|ف)?(?:انت|انتي|انتوا|انتم)\s+علق(?=$|[\s،,.!?؟])/u
  ]
} as const;

export const EGYPTIAN_ARABIC_PERSONAL_ABUSE_PATTERNS = [
  ...EGYPTIAN_ARABIC_PERSONAL_ABUSE.vocativeInsults,
  ...EGYPTIAN_ARABIC_PERSONAL_ABUSE.secondPersonInsults
];

const WORD_START = "(?<!\\p{L})";
const WORD_END = "(?!\\p{L})";
const AR_NEGATION = "(?<!(?<!\\p{L})(?:مش|موش|ليس|ليست|لست|ما|غير|لا|ولا)\\s+)";
const AR_PREFIX = "(?:(?:و|ف)?(?:ب|ل|ك)?(?:ال)?)?";
const AR_ENCLITIC = "(?:ه|ها|هم|هن|كم|كن|ك|ي|ين)?";
const AR_HUMAN_TARGET = `(?:ام|اخت|ابو|اهل|ميتين)${AR_ENCLITIC}`;

export function withArabicPrefixes(tokens: string): string {
  return `(?:${AR_PREFIX}(?:${tokens}))`;
}

// Severe Egyptian Arabic profanity & sexual/anatomical slurs that are inherently abusive.
const SEVERE_PROFANITY_TOKENS = [
  `كسم${AR_ENCLITIC}`,
  "كسام(?:ه|ها|هم|هن|كم|كن|ك|ي|ين)",
  "كسمين(?:\\s+(?:امك|اهلك))?",
  `كس\\s+${AR_HUMAN_TARGET}`,
  "ميتين\\s+(?:امك|ابوك|اهلك)",
  "متناك[هة]?",
  "منيوك[هة]?",
  "اتناك",
  "بتتناك",
  "بيتناك",
  "تتناك",
  "انيكك",
  `هنيك${AR_ENCLITIC}`,
  "منيك[هة]?",
  "شرموط[هة]?",
  "قحب[هة]?",
  "لبو[هة]?",
  "عاهر[هة]?",
  "داعر[هة]?",
  "زاني[هة]?",
  "عرص",
  "معرص[هة]?",
  "تعريص",
  "خول",
  "خوال",
  "خوول[هة]?",
  "ديوث",
  "ديوس",
  // «كسم» written as one token, «اكسم», reported from a real comment
  // («اكسم بلاه بحبك اوي»).
  "اكسم(?:ه|ك|ي|و)?",
  "خراتا",
  "اتفو+",
  "معتوه[هة]?",
  "(?:يا\\s*)?(?:ال)?بضان(?:ي|ك|ه|ها|نا|هم)?",
  "(?:ي|ت|بت|بي|ات)?بضن(?:وا|و|ش|ني|نا|ت|ك)?",
  "مبضون(?:ة|ه|ين)?",
  "(?:ي|يا\\s*)?عرث",
  "حوصم(?:ك|ه|ها|هم)?",
  "(?:هت|ت|ات|ي|بي)?تفشخ(?:وا|و|ني|نا|ك|هم)?",
  "مفشوخ(?:ة|ه|ين)?",
  "فاشخ(?:ني|نا|هم)?",
  "مخنث",
  "لوطي",
  "زبي",
  "زبك",
  "زب",
  "طيز",
  "طيزك",
  "طيزي",
  "طيزه",
  "طيزها",
  "نيك",
  "خرونج",
  "خرنج",
  "خنيث",
  "خنثي",
  "منيك",
  "ممحون",
  "خرا",
  "افشخك",
  "هفشخك",
  "فشختك",
  // «فشخ الجبهه», «فشخنة الاهلي» and «نقيب المعرضين» were here for one cycle and
  // are gone: with no target requirement they hid ordinary sports commentary
  // («فشخنة الاهلي امبارح كانت قاسية») at 0.93. A phrase with no target and no
  // measured field value buys a false positive and nothing else.
];
// A one-letter Arabic conjunction or preposition glued to a short token forms
// ordinary words: «فخرا» is ف + خرا and it means pride, «فخره» is ف + خره, and
// «وخره» is the same with و. A comment congratulating someone on finishing the
// Quran was hidden that way. These eight tokens are the ones short enough to
// sit inside an ordinary word, so they take no glued prefix; the definite
// article still attaches («الخرا» is still profanity) and every longer token
// keeps the full prefix set, because «فشرموط» is not a word anyone means
// benignly.
const SEVERE_PROFANITY_SHORT_TOKENS = ["عرص", "خول", "زبي", "زبك", "زب", "طيز", "نيك", "خرا"];
const SEVERE_PROFANITY_SHORT_SET = new Set(SEVERE_PROFANITY_SHORT_TOKENS);
const SEVERE_PROFANITY_SHORT_PATTERN = SEVERE_PROFANITY_SHORT_TOKENS.join("|");
const SEVERE_PROFANITY_LONG_PATTERN = SEVERE_PROFANITY_TOKENS
  .filter((token) => !SEVERE_PROFANITY_SHORT_SET.has(token))
  .join("|");
export const __SEVERE_SPLIT_FOR_TEST = {
  short: SEVERE_PROFANITY_SHORT_TOKENS,
  longHasKsm: SEVERE_PROFANITY_TOKENS.some((token) => token.startsWith("كسم"))
};

// Familial insult constructions: ابن/بنت/ولاد/عيال + [ال] + insult
const FAMILIAL_INSULT_ROOTS = [
  "كلب[هة]?",
  "وسخ[هة]?",
  "شرموط[هة]?",
  "متناك[هة]?",
  "منيوك[هة]?",
  "عرص",
  "حرام",
  "معرص[هة]?",
  "خول",
  "قحب[هة]?",
  "لبو[هة]?",
  "عاهر[هة]?",
  // The plural form of the same slur, reported from a real comment
  // («وهنشوف فالاخر يولاد الزواني»): the singular was covered, the plural
  // was not.
  "زواني[هة]?",
  "حرامي[هة]?",
  "زبال[هة]?",
  "جزم[هة]?",
  "مركوب",
  "واطي[هة]?",
  "سافل[هة]?",
  "حقير[هة]?",
  "نجس[هة]?",
  "نصاب[هة]?",
  "كداب[هة]?",
  "حمار[هة]?",
  "بهيم[هة]?",
  "جاموس[هة]?",
  "خنزير[هة]?",
  "جربان[هة]?",
  "معفن[هة]?",
  "صايع[هة]?",
  "ضايع[هة]?",
  "بلطجي[هة]?",
  "مضايق[هة]",
  "(?:ستين|مية|سبعين|الف)\\s+كلب"
].join("|");

// Cursing constructions: يلعن / ينعل + target
const CURSE_TARGETS = [
  "ابوك",
  "امك",
  "اهلك",
  "دينك",
  "دين\\s+امك",
  "شكلك",
  "ميتين(?:ك|\\s+امك|\\s+ابوك|\\s+اهلك)?",
  "سنسفيل(?:\\s+اهلك)?",
  "كسمك"
].join("|");

// Expanded Egyptian Arabic personal insults (require vocative or pronoun target).
const TARGETED_EGYPTIAN_INSULT_LIST = [
  "علق",
  "عرص",
  "معرص[هة]?",
  "خول",
  "واطي[هة]?",
  "سافل[هة]?",
  "نجس[هة]?",
  "خسيس[هة]?",
  "منحط[هة]?",
  "عبيط[هة]?",
  "اهطل",
  "موكوس[هة]?",
  "معتوه[هة]?",
  "غشيم[هة]?",
  "جزم[هة]?",
  "بغل[هة]?",
  "تيس",
  "خروف",
  // Person-directed only, like «خروف» above: «مومس في فيلم وثائقي» is ordinary
  // prose and must stay allowed, so this token never matches on its own.
  "مومس(?:ه|ة|ات)?",
  "خنزير[هة]?",
  "جاموس[هة]?",
  "صرصار",
  "نصاب[هة]?",
  "حرامي[هة]?",
  "كداب[هة]?",
  "منافق[هة]?",
  "رخم[هة]?",
  "غلس[هة]?",
  "بارد[هة]?",
  "شرمط[هة]?",
  "احمق",
  "سفيه[هة]?",
  "وغد",
  "مقرف[هة]?",
  "معفن[هة]?",
  "جربان[هة]?",
  "صايع[هة]?",
  "ضايع[هة]?",
  "بلطجي[هة]?",
  "مضايق[هة]",
  "سرسجي",
  "هلفوت",
  "ندل",
  "خاين[هة]?",
  "دلدول",
  "طبال",
  "مطبلاتي",
  "تنح[هة]?",
  "بليد[هة]?",
  "سخيف[هة]?",
  "مجنون[هة]?",
  "ساذج[هة]?",
  "غبي[هة]?",
  // «نتن» is the same shape as «غبي»: an adjective that needs a person to be
  // an insult. «الاكل نتن» and «الريحة نتنة» are ordinary speech and the target
  // frame is what separates them, so it belongs in this list and not in a
  // standalone one.
  "نتن[هة]?",
  "فاشل[هة]?",
  "جاهل[هة]?",
  "قليل(?:\\s+الادب|ة\\s+الادب)",
  "عديم(?:\\s+الرباية|\\s+الشرف|\\s+الدم)",
  "مش\\s+متربي[هة]?",
  "وش\\s+(?:الجزمة|الفقر)",
  "كيس\\s+زبالة",
  // «مستفز» names a person only when it is not followed by a noun object
  // ("هو مستفز الفيديو ده" describes the video). The closed adverb list keeps
  // the person forms ("هو مستفز", "انت مستفز جدا").
  "مستفز[هة]?(?!\\s+(?!جدا|اوي|خالص|بشكل|فشخ)\\p{L})",
  "رخيص[هة]?",
  // Batch 1 (16 Dec): person-directed nouns and adjectives that describe a
  // person's character or worth and were missing. They only fire inside a
  // target frame — vocative, second person, third person — so the same words
  // in ordinary speech stay visible: «القطار متخلف عن الموعد» is a late
  // train, «الاسم نكرة» is grammar, «الزبال» is the garbage collector.
  "غتيت[هة]?",
  "مسخ[هة]?",
  "نكرة",
  "ساقط[هة]?",
  "دنيء|دني[هة]?",
  "وقح[هة]?",
  "جبان[هة]?",
  "مغفل[هة]?",
  "متخلف[هة]?",
  "زبال[هة]?"
];
const TARGETED_EGYPTIAN_INSULTS = TARGETED_EGYPTIAN_INSULT_LIST.join("|");
// Third-person «رخيص» is ordinary price/quality talk ("هي رخيصة جدا"), so that
// token stays second-person and vocative only.
const TARGETED_EGYPTIAN_INSULTS_THIRD = TARGETED_EGYPTIAN_INSULT_LIST
  .filter((token) => token !== "رخيص[هة]?")
  .join("|");

// Exclamation-capable tokens: they express the speaker's feeling as often as
// they attack someone, so they carry a target requirement of their own.
const EXCLAMATION_TOKENS = ["احا+", "احه+", "احيه+", "ا7ا+", "خرا+", "خر[هة]"].join("|");
// The same collision applies here: «فخره» and «وخره» are ordinary words, and the
// exclamation rules read them as an exclamation. None of these tokens is longer
// than a few letters, so none of them takes a glued prefix.
// Short tokens in the severe list keep the و conjunction («الجنس والنيك» is
// profanity) and a preposition when the article is attached («بالخرا»), but not
// the ف conjunction: «فخرا» is pride, and that is the false positive that
// started this.
const AR_SHORT_PREFIX = "(?:(?:و)?(?:ب|ل|ك)?(?:ال)?)?";
// The exclamation tokens are the ones that form ordinary words with و as well
// («وخره», «فخره»), so they take the article only.
const AR_ARTICLE_ONLY = "(?:(?:ب|ل|ك)?(?:ال))?";
// What counts as a target near an exclamation: a second-person pronoun, a
// vocative, or a preposition carrying a person.
// Deliberately not a bare pronoun: «احيه انتو بتحتفلو ع ايه» aims «احيه» at
// «انتو» and is still a man teasing rival fans, not an insult. A vocative or a
// preposition that carries a person is a target; a subject pronoun is not.
const TARGET_CUE = "(?:عليك|عليكم|عليه|عليها|عليهم|يا\\s+\\p{L}+)";

export const EGYPTIAN_ARABIC_PROFANITY_PATTERNS: readonly RegExp[] = [
  // 1. Severe standalone Egyptian Arabic profanity (supports و/ف + ب/ل/ك + ال prefixes)
  new RegExp(`${WORD_START}${AR_NEGATION}(?:${withArabicPrefixes(SEVERE_PROFANITY_LONG_PATTERN)}|${AR_SHORT_PREFIX}(?:${SEVERE_PROFANITY_SHORT_PATTERN}))${WORD_END}`, "u"),
  // 1a/1b. The expletive family as an exclamation. «احا» and «خرا» express
  // exasperation, delight or disgust with nobody on the receiving end, and on
  // real comment threads that is most of their occurrences: «احا انا
  // زملكاوى وربنا…» is a man laughing at his own team, not an attack. So the
  // token hides only when the comment is nothing but the token (the field
  // report that started this: a bare «احا» aimed at someone), or when a
  // target sits within three tokens of it.
  // A short comment that is essentially the exclamation — «احا», «Belal El-shamy
  // احا», «خرا» — keeps hiding: that is the field report that started this, and
  // a bare exclamation aimed at whoever is reading is what he reported. A long
  // comment needs a target, because at length the exclamation is usually the
  // speaker's own reaction.
  new RegExp(`^\\s*(?:\\S+\\s+){0,3}(?:${AR_ARTICLE_ONLY}(?:${EXCLAMATION_TOKENS}))(?:\\s+\\S+){0,2}\\s*$`, "u"),
  new RegExp(
    `(?:${WORD_START}(?:${AR_ARTICLE_ONLY}(?:${EXCLAMATION_TOKENS}))${WORD_END}(?:\\s+\\S+){0,3}\\s+${TARGET_CUE}` +
    `|${TARGET_CUE}(?:\\s+\\S+){0,3}\\s+(?:${AR_ARTICLE_ONLY}(?:${EXCLAMATION_TOKENS}))${WORD_END})`,
    "u"
  ),
  // 2. Familial slurs: (يا)? (ابن|بنت|اولاد|ولاد|عيال) الـ... (including attached يابن/يابنت/يولاد)
  new RegExp(`${WORD_START}(?:يا\\s*)?(?:ابن|بنت|اولاد|ولاد|عيال)\\s+(?:ال)?(?:${FAMILIAL_INSULT_ROOTS})${WORD_END}`, "u"),
  new RegExp(`${WORD_START}(?:يابن|يبن|يابنت|يولاد)\\s+(?:ال)?(?:${FAMILIAL_INSULT_ROOTS})${WORD_END}`, "u"),
  // 3. Cursing parents/religion: يلعن / ينعل + target, or الله يلعنك/ينعلكم، انعل اللي جابكم
  new RegExp(`${WORD_START}(?:(?:يلعن|ينعل|الله\\s+يلعن)\\s+(?:${CURSE_TARGETS})|الله\\s+(?:يلعن|ينعل)(?:ك|كم|هم|ه|ها)|(?:ي|ا)(?:ل|ن)عن\\s+(?:اللي|الي)\\s+جاب(?:ك|كم|هم|ه|ها))${WORD_END}`, "u"),
  // 4. Vocative Egyptian insults (supports both "يا عرص" and attached "ياعرص")
  new RegExp(`${WORD_START}يا\\s*(?:${TARGETED_EGYPTIAN_INSULTS}|قواد)${WORD_END}`, "u"),
  // 5. Second-person Egyptian insults (with negation guard). The anna +
  // attached pronoun forms (انك/انكي/انكم/انه/انها/انهم) carry the same
  // insult as انت: «برغم انك عبيط جدا» went through untouched while
  // «انت عبيط» hid.
  new RegExp(`${WORD_START}${AR_NEGATION}(?:و|ف)?(?:انت|انتي|انتو|انتوا|انتم|انك|انكي|انكم)\\s+(?:${TARGETED_EGYPTIAN_INSULTS}|قواد)${WORD_END}`, "u"),
  // 6. Third-person Egyptian insults (with negation guard)
  new RegExp(`${WORD_START}${AR_NEGATION}(?:و|ف)?(?:هو|هي|هم|هما)\\s+(?:${TARGETED_EGYPTIAN_INSULTS_THIRD})${WORD_END}`, "u"),
  // 7. Standalone or demonstrative/nominal Egyptian Arabic put-downs (ساذج، جهل، خروف، فاشل ادج، الفشل بنفسه، قمة الفشل)
  new RegExp(`${WORD_START}${AR_NEGATION}(?:ساذج[هة]?|جهل|فاشل\\s+ادج|الفشل\\s+بنفسه|قمة\\s+(?:ال)?فشل|شايب\\s+وعايب|مترباش|عديم\\s+التربي[هة])${WORD_END}`, "u"),
  new RegExp(`^\\P{L}*(?:خروف|اوساخ)\\P{L}*$`, "u"),
  new RegExp(`${WORD_START}(?:(?:ال)?(?:شخص|انسان|واحد[هة]?|راجل|ست|بني\\s+ادم|بنت|ولد|عيل|طفل|كلامك|تفكيرك|رايك|عقلك)\\s+(?:(?:ده|دي|دا)\\s+)?|^\\P{L}*(?:ده|دي|دا)\\s+)(?:قمة\\s+)?(?:ال)?(?:غبي[هة]?|فاشل[هة]?|جاهل[هة]?|ساذج[هة]?|جهل|(?<!(?:ده|دي|دا)\\s+)فشل|غباء|تخلف|هبل|عبط|سفال[هة]|وقاح[هة]|قذار[هة]|وساخ[هة])${WORD_END}`, "u"),
  // 8. Third-person demonstrative insults (الكلب ده، الاهبل ده، الفاشل ده، التيس ده، الخروف ده...)
  new RegExp(`${WORD_START}${AR_NEGATION}(?:ال)?(?:كلب|اهبل|فاشل|غبي|ندل|عبيط|حقير|وسخ|متخلف|تيس|خروف)\\s+(?:ده|دا|دي|دول)${WORD_END}`, "u"),
  // 9. Second-person lack-of-understanding attack & vocative "يا عديم الفهم..."
  new RegExp(`${WORD_START}(?:و|ف)?(?:انت|انتي|انتم|انتوا)\\s+(?:اصلا\\s+)?(?:\\S+\\s+)?(?:مبتفهمش|مابتفهمش|مش\\s+بتفهم|ما\\s+بتفهمش|متفهمش|مش\\s+فاهم\\s+حاج[هة]?)${WORD_END}`, "u"),
  new RegExp(`${WORD_START}يا\\s+ع(?:ا)?ديم\\s+(?:الفهم|التربي[هة]|الادب|الكرام[هة]|الدم)${WORD_END}`, "u"),
  // 10. Insult + vocative, only when the sentence marks who it is talking to.
  //
  // This slot used to read the word after «يا» as the person being insulted, so
  // «هو انا عبيط يا جماعه ولا اهبل» was hidden as harassment. PR 37 answered that
  // with a list of nine group words and lost to the tenth («يا عالم», «يا جمهور»,
  // «يا فريق», «يا حبايب»). A regex cannot tell a name from a common noun, so the
  // target now has to be marked by the sentence itself: a second-person pronoun
  // within the next two words («غبي يا حسن انت بتعمل ايه», «عبيط يا حسن، انت مين»).
  // Without that marker the shape is allowed, including «غبي يا حسن» on its own,
  // which is a known and tested false negative (see vocative-group-address.test.ts).
  // The marker is the pronoun and not the ـك suffix because a noun's possessive
  // takes the same suffix and is everywhere: «بيتك», «شغلك», «حبيبك».
  new RegExp(
    `${WORD_START}(?:غبي|اهبل|فاشل|حمار|عبيط|تيس|خروف|خرونج|ندل|حقير|وسخ|موكوس)\\s+يا\\s*\\p{Script=Arabic}+` +
      `(?=(?:\\P{L}*\\s+\\S+){0,2}\\P{L}*\\s+(?:انت|انتي|انتم|انتوا|انتو)(?!\\p{L}))`,
    "u"
  ),
  // 11. Oath / copula + insult (والله غبي، كان غبي جدا)
  new RegExp(`${WORD_START}(?:والله|فعلا|بجد|كان|طلع|بقي)\\s+(?:انك\\s+|انه\\s+)?${AR_NEGATION}(?:غبي|اهبل|فاشل|حمار|عبيط|متخلف|حقير|ندل|موكوس|تيس)${WORD_END}`, "u"),
  // 12. Human-targeted بهايم (keeps livestock/market contexts safe)
  new RegExp(`${WORD_START}(?:(?:فيه|شوي[هة]|دول|يا|ناس|(?:و|ف)?انتم|(?:و|ف)?انتو)\\s+(?:ال)?بهايم|بهايم\\s+(?:بتقول|بيقولوا|مش\\s+فاهمين))${WORD_END}`, "u"),
  // 13. Direct Egyptian personal put-down phrases & human-targeted اوساخ
  new RegExp(`${WORD_START}(?:يا\\s*لطخ|عبيط\\s+و(?:غبي|مستغل)|عيل\\s+منافق|(?:انسان|واحد)\\s+تاف[هة]+|(?:يخس|اخص|اخس)\\s+(?:عليك|عليكم|عليه|عليها|عليهم)|(?:معندكش|ما\\s+عندكش)\\s+دم|(?:و|ف)?انت\\s+عار\\s+علي|(?:و|ف)?(?:انت|انتي|انتم)\\s+مال\\s+ام(?:ك|كم)|(?:يا|(?:و|ف)?انتم|(?:و|ف)?انتو|دول|شوي[هة]|ناس|عالم|بشر|حكوم[هة])\\s+(?:ال)?اوساخ|(?:عيل|واد|واحد|شخص|(?:و|ف)?انت|(?:و|ف)?انتي|دمك|بوست|محتوي|تعليق|كومنت|هزار|فيديو)\\s+بيض[هة]?|يا\\s+بيض[هة]?)${WORD_END}`, "u"),
  // 14. Egyptian/Maghrebi Arabizi (Franco) & hybrid profanity
  /(?:^|\b)(?:a7a+|nik\s+(?:o?mok|omak|ummak)|kmsك|kosomak|kosomk|kos\s*omak|kos\s*omk|ksmk|ksmak|kos\s*o5tak|kos\s*okhtak|5awal|khawal|3ars|m3aras|sharmota|sharmoota|metnak|metnaka|ebn\s+el\s+(?:kalb|wes5a|weskha|sharmota|metnaka|3ars)|bent\s+el\s+(?:kalb|wes5a|weskha|sharmota|metnaka)|yel3an\s+(?:abook|abok|omak|denak|deenak)|yelen\s+abook)(?=$|\b|[\s،,.!?؟])/iu,
  // 15. Human-subject + insult predicate (صاحب المنشور غبي، المدير غبي، صاحب التعليق غبي)
  new RegExp(`${WORD_START}${AR_NEGATION}(?:صاحب\\s+(?:ال)?(?:منشور|بوست|تعليق|كومنت|مقال|فيديو|قناة|حساب)|(?:ال)?(?:مدير|كاتب|مذيع|لاعب|راجل|شخص))\\s+(?:${TARGETED_EGYPTIAN_INSULTS})${WORD_END}`, "u"),
  // 16. Second-person plural insults (انتوا حمير، انتم اغبياء، انتم كلاب، انتو حيوانات)
  new RegExp(`${WORD_START}${AR_NEGATION}(?:و|ف)?(?:انتوا|انتو|انتم)\\s+(?:حمير|اغبياء|كلاب|حيوانات|بهايم|تافهين|حقراء|سفهاء|جهلاء|فاشلين|فشلة|اوساخ|مجانين|هبل|متخلفين)${WORD_END}`, "u"),
  // 17. Mental-health vocabulary is context-dependent. On its own it is REVIEW;
  // it escalates to HIDE only inside an insulting frame with a personal target.
  new RegExp(`${WORD_START}(?:ال)?مريض[هة]?\\s+نفسي[هة]?${WORD_END}`, "u"),
  new RegExp(`${WORD_START}${AR_NEGATION}(?:و|ف)?(?:انت|انتي|انتو|انتوا|انتم)\\s+(?:ال)?مريض[هة]?\\s+نفسي[هة]?${WORD_END}`, "u"),
  // 18. Excrement verbs without the و/ف proclitic wrapper: «فشخوا» (they
  // crushed) is ordinary match talk and must not resolve to ف + شخوا.
  new RegExp(`${WORD_START}(?:شخوا|يشخ|شخيت)${WORD_END}`, "u"),
  // 19. Mockery: a run of خ as a whole word. The maintainer's reading of the
  // language: «خخخ» is not laughter, it is mockery, an insult in Egyptian
  // usage, so a comment carrying it is hidden like any other insult. The run
  // is matched after normalization, which collapses three or more identical
  // letters to one (see normalizeForRules), so «خخخخ» arrives here as «خ».
  new RegExp(`${WORD_START}خ+${WORD_END}`, "u"),
  // 20. «ابن المعرض» and its variants, reported from the field as the insult
  // in «... ابعلي اسدالين يا بن المعرض». Only the kinship word plus the
  // definite «المعرض» counts: «معرض الكتاب» and «رحت المعرض» are ordinary
  // speech and must stay visible.
  new RegExp(
    `${WORD_START}(?:ابن|بن|بنت|ولاد|ولد)\\s+المعرض${WORD_END}`,
    "u"
  )
];


// ---------------------------------------------------------------------------
// Adjectival and predicative insults (batch 4, REVIEW only).
//
// The field session behind these rules found that every true positive fired on
// a vocative («يا علق», «يا أبو جهل») and every miss was an insult adjective
// aimed at a person with no يا and no profanity token: «كلامك مقرف ليه كده»,
// «دا بالنسبه لدينك المقرف». Three person-anchored shapes, a closed adjective
// list, and REVIEW only: the same sentences carry quoted speech and rhetorical
// questions, so no match from these rules may hide on its own.
//
// The three guards that make that safe live in `policy.ts` - a quote connector
// earlier in the sentence, a question mark in the clause, and a negation
// before the adjective - and are applied to every match these rules produce.
// The bare second-person shape («انت مقرف») is deliberately absent: the
// existing second-person insult rule already hides it, and two rules for one
// shape drift apart.
// Each adjective takes the feminine ending: «امك قذرة» and «تربيتك فاشلة» are
// the same insult as «ابوك وسخ», and leaving the ending out covered only the
// masculine half of the list. «دنيء» changes its seat hamza before the ending,
// so it carries both spellings.
const INSULT_ADJECTIVE_ROOTS = [
  "مقرف", "تافه", "نتن", "وسخ", "حقير", "غبي", "اهبل", "عبيط", "سافل", "وقح",
  "قذر", "زفت", "خايب", "فاشل", "بليد", "رخيص", "كريه", "بشع", "دني[ءئ]", "وضيع",
  "منحط", "خسيس"
];
// The ending has to be grouped around the whole list. Appending it to the joined
// string bound it to the last alternative only, so «امك قذرة» and «تربيتك فاشلة»
// passed while «اخلاقك خسيسة» matched - a review finding, fixed here.
// The comparative is the same insult with more force: «كلامك اتفه كلام شفته»,
// «دينك اقرف دين». It is a separate closed list because the comparative stem
// differs from the positive one.
const INSULT_COMPARATIVE_ROOTS = [
  "اتفه", "اقرف", "اوحش", "اوسخ", "احقر", "اغبي", "اسفل", "ارخص", "ابشع", "اقذر", "اخس"
];
const INSULT_ADJECTIVES =
  `(?:${INSULT_ADJECTIVE_ROOTS.join("|")}|${INSULT_COMPARATIVE_ROOTS.join("|")})[هة]?`;

// An optional negation slot is part of each pattern on purpose: «دينك مش مقرف»
// matches the shape and is then dropped by the negation guard, so the guard is
// exercised by the text rather than assumed to be unreachable.
const INSULT_NEGATION_SLOT = "(?:\\s+(?:مش|موش|مو|ما|لا|غير|مفيش))?";
// One word can sit between the possessive and the adjective without changing
// what the sentence is: «دينك ده مقرف», «كلامك كله مقرف», «كلامك بجد مقرف».
// «بس» is in the list for «مش بس مقرف», which is emphasis, not denial - the
// negation guard knows that form and does not drop it.
const INSULT_FILLER = "(?:\\s+(?:ده|دي|كله|كلها|بجد|جدا|فعلا|خالص|اوي|الصراحة|بصراحة|بس))?";
// The definite article on the adjective is how the belief shape is written:
// «دينك المقرف», «لدينك المقرف».
const INSULT_ADJECTIVE_TAIL = `${INSULT_NEGATION_SLOT}${INSULT_FILLER}\\s+(?:ال)?(?:${INSULT_ADJECTIVES})`;
// Singular, feminine-address and plural forms all appear in the same argument:
// «رأيك تافه», «اخلاقكي وسخة», «كلامكم تافه», and the absent third person
// «كلامها تافه وشكلها مقرف». The plural was a documented gap until a review
// showed how ordinary it is in a comment thread.
const PERSONAL_POSSESSIVES =
  "(?:و|ل|ب|ف|ك)?(?:كلامك|شكلك|عقلك|اخلاقك|اصلك|تربيتك|ابوك|امك|رايك|تعليقك|وشك|صورتك" +
  "|كلامكي|شكلكي|اخلاقكي|رايكي|كلامكم|شكلكم|اخلاقكم|رايكم|اصلكم|تربيتكم|كلامكن|اخلاقكن" +
  "|كلامها|شكلها|اخلاقها|رايها|كلامه|شكله|اخلاقه|رايه)";
const BELIEF_POSSESSIVES = "(?:و|ل|ب|ف|ك)?(?:دينك|ربك|دينكي|دينكم|دينكن|دينها|دينه|ربه|ربها)";
const OTHER_THAN_YOU = "غيرك";
// T5: the adjective followed by the demonstrative pronoun people point with -
// «نتن ياهو». The pronoun carries the person; the adjective alone does not.
const PRONOUN_ANCHOR = "(?:ياهو|ياهي|ياهما|ياه)";

export const EGYPTIAN_ADJECTIVAL_INSULT_PATTERNS: readonly RegExp[] = [
  // B1 possessive: your words / looks / mind / morals / origin / upbringing /
  // father / mother + insult adjective.
  new RegExp(`${WORD_START}${PERSONAL_POSSESSIVES}${INSULT_ADJECTIVE_TAIL}${WORD_END}`, "u"),
  // B2 belief-targeted: your religion or your lord + insult adjective.
  new RegExp(`${WORD_START}${BELIEF_POSSESSIVES}${INSULT_ADJECTIVE_TAIL}${WORD_END}`, "u"),
  // B3 no-one-but-you: the adjective pointed at everybody except the reader
  // («لا أحد مقرف غيرك»).
  new RegExp(`${WORD_START}(?:${INSULT_ADJECTIVES})\\s+${OTHER_THAN_YOU}${WORD_END}`, "u"),
  // B4 adjective + demonstrative pronoun: «نتن ياهو», the shape a field session
  // labelled as a miss. The pronoun is what points at the person.
  new RegExp(`${WORD_START}(?:${INSULT_ADJECTIVES})\\s+${PRONOUN_ANCHOR}${WORD_END}`, "u")
];

export const EGYPTIAN_ADJECTIVAL_INSULT_RULE_IDS: readonly string[] = [
  "harassment.ar-eg-adjectival-possessive",
  "harassment.ar-eg-adjectival-belief",
  "harassment.ar-eg-adjectival-other-than-you",
  "harassment.ar-eg-adjectival-pronoun"
];

export const EGYPTIAN_ARABIC_PROFANITY_RULE_IDS: readonly string[] = [
  "harassment.ar-eg-severe-profanity",
  "harassment.ar-eg-exclamation-alone",
  "harassment.ar-eg-exclamation-targeted",
  "harassment.ar-eg-familial-slur",
  "harassment.ar-eg-familial-slur-attached",
  "harassment.ar-eg-curse-target",
  "harassment.ar-eg-vocative-insult",
  "harassment.ar-eg-second-person-insult",
  "harassment.ar-eg-third-person-insult",
  "harassment.ar-eg-standalone-putdown",
  "harassment.ar-eg-standalone-kharoof",
  "harassment.ar-eg-nominal-putdown",
  "harassment.ar-eg-demonstrative-insult",
  "harassment.ar-eg-second-person-no-understanding",
  "harassment.ar-eg-vocative-adeem",
  "harassment.ar-eg-insult-ya-addressed",
  "harassment.ar-eg-oath-copula-insult",
  "harassment.ar-eg-human-bahayem",
  "harassment.ar-eg-direct-putdown-phrase",
  "harassment.arabizi-eg-profanity",
  "harassment.ar-eg-human-subject-insult",
  "harassment.ar-eg-second-person-plural-insult",
  "harassment.ar-eg-mental-health-review",
  "harassment.ar-eg-mental-health-target",
  "harassment.ar-eg-excrement-verb",
  "harassment.ar-eg-mockery-kha-run",
  "harassment.ar-eg-ibn-almaarad"
];
