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
    /(?:^|[\s،,.!?؟])(?:انت|انتي|انتوا|انتم)\s+علق(?=$|[\s،,.!?؟])/u
  ]
} as const;

export const EGYPTIAN_ARABIC_PERSONAL_ABUSE_PATTERNS = [
  ...EGYPTIAN_ARABIC_PERSONAL_ABUSE.vocativeInsults,
  ...EGYPTIAN_ARABIC_PERSONAL_ABUSE.secondPersonInsults
];

const BOUNDARY_START = "(?:^|[\\s،,.!?؟])";
const BOUNDARY_END = "(?=$|[\\s،,.!?؟])";

// Severe Egyptian Arabic profanity & sexual/anatomical slurs that are inherently abusive.
const SEVERE_PROFANITY_TOKENS = [
  "كسمك",
  "كسمكم",
  "كسمه",
  "كسمها",
  "كسمهم",
  "كسمين(?:\\s+(?:امك|اهلك))?",
  "كس\\s+امك",
  "كس\\s+امها",
  "كس\\s+امهم",
  "كس\\s+اختك",
  "كس\\s+اختهم",
  "ميتين\\s+(?:امك|ابوك|اهلك)",
  "متناك[هة]?",
  "منيوك[هة]?",
  "اتناك",
  "بتتناك",
  "بيتناك",
  "تتناك",
  "انيكك",
  "هنيكك",
  "منيك[هة]?",
  "شرموط[هة]?",
  "شرمط[هة]?",
  "قحب[هة]?",
  "لبو[هة]?",
  "عاهر[هة]?",
  "داعر[هة]?",
  "زاني[هة]?",
  "عرص",
  "معرص[هة]?",
  "تعريص",
  "خول",
  "خوول[هة]?",
  "ديوث",
  "مخنث",
  "قواد",
  "لوطي",
  "زبي",
  "زبك",
  "زب",
  "بتتاخد",
  "تتاخد",
  "طيز",
  "طيزك",
  "طيزي",
  "طيزه",
  "طيزها",
  "نيك",
  "خنيث",
  "خنثي",
  "منيك",
  "ممحون",
  "خرا",
  "زق",
  "مفلقس[هة]?",
  "افشخك",
  "هفشخك",
  "فشختك"
].join("|");

// Familial insult constructions: ابن/بنت/ولاد/عيال + [ال] + insult
const FAMILIAL_INSULT_ROOTS = [
  "كلب[هة]?",
  "وسخ[هة]?",
  "شرموط[هة]?",
  "متناك[هة]?",
  "منيوك[هة]?",
  "عرص",
  "معرص[هة]?",
  "خول",
  "قحب[هة]?",
  "لبو[هة]?",
  "عاهر[هة]?",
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
const TARGETED_EGYPTIAN_INSULTS = [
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
  "معتوه[هة]?",
  "غشيم[هة]?",
  "جزم[هة]?",
  "بغل[هة]?",
  "تيس",
  "خروف",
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
  "مستفز[هة]?",
  "مقرف[هة]?",
  "معفن[هة]?",
  "جربان[هة]?",
  "صايع[هة]?",
  "ضايع[هة]?",
  "بلطجي[هة]?",
  "سرسجي",
  "هلفوت",
  "ندل",
  "خاين[هة]?",
  "رخيص[هة]?",
  "دلدول",
  "طبال",
  "مطبلاتي",
  "تنح[هة]?",
  "بليد[هة]?",
  "سخيف[هة]?",
  "مجنون[هة]?",
  "ساذج[هة]?",
  "غبي[هة]?",
  "فاشل[هة]?",
  "جاهل[هة]?",
  "مريض\\s+نفسي",
  "قليل(?:\\s+الادب|ة\\s+الادب)",
  "عديم(?:\\s+الرباية|\\s+الشرف|\\s+الدم)",
  "مش\\s+متربي[هة]?",
  "وش\\s+(?:الجزمة|الفقر)",
  "كيس\\s+زبالة"
].join("|");

export const EGYPTIAN_ARABIC_PROFANITY_PATTERNS: readonly RegExp[] = [
  // 1. Severe standalone Egyptian Arabic profanity
  new RegExp(`${BOUNDARY_START}(?:${SEVERE_PROFANITY_TOKENS})${BOUNDARY_END}`, "u"),
  // 2. Familial slurs: (يا)? (ابن|بنت|ولاد|عيال) الـ... (including attached يابن/يابنت/يولاد)
  new RegExp(`${BOUNDARY_START}(?:يا\\s*)?(?:ابن|بنت|ولاد|عيال)\\s+(?:ال)?(?:${FAMILIAL_INSULT_ROOTS})${BOUNDARY_END}`, "u"),
  new RegExp(`${BOUNDARY_START}(?:يابن|يبن|يابنت|يولاد)\\s+(?:ال)?(?:${FAMILIAL_INSULT_ROOTS})${BOUNDARY_END}`, "u"),
  // 3. Cursing parents/religion: يلعن / ينعل + target
  new RegExp(`${BOUNDARY_START}(?:يلعن|ينعل|الله\\s+يلعن)\\s+(?:${CURSE_TARGETS})${BOUNDARY_END}`, "u"),
  // 4. Vocative Egyptian insults (supports both "يا عرص" and attached "ياعرص")
  new RegExp(`${BOUNDARY_START}يا\\s*(?:${TARGETED_EGYPTIAN_INSULTS})${BOUNDARY_END}`, "u"),
  // 5. Second-person Egyptian insults
  new RegExp(`${BOUNDARY_START}(?:انت|انتي|انتو|انتوا|انتم)\\s+(?:${TARGETED_EGYPTIAN_INSULTS})${BOUNDARY_END}`, "u"),
  // 6. Third-person Egyptian insults
  new RegExp(`${BOUNDARY_START}(?:هو|هي|هم|هما)\\s+(?:${TARGETED_EGYPTIAN_INSULTS})${BOUNDARY_END}`, "u"),
  // 7. Standalone or demonstrative/nominal Egyptian Arabic put-downs (ساذج، جهل، فاشل ادج، الفشل بنفسه، قمة الفشل)
  new RegExp(`${BOUNDARY_START}(?<!(?:مش|موش|ليس|ليست|لست|غير)\\s+)(?:ساذج[هة]?|جهل|فاشل\\s+ادج|الفشل\\s+بنفسه|قمة\\s+(?:ال)?فشل)${BOUNDARY_END}`, "u"),
  new RegExp(`${BOUNDARY_START}(?<!الفيلم\\s)(?<!الموبايل\\s)(?<!الشغل\\s)(?<!الاسلوب\\s)(?<!السيما\\s)(?:ده|دي|دا|كلامك|تفكيرك|رايك|عقلك|شخص|انسان|واحد|واحد[هة]|راجل|ست|بني\\s+ادم)\\s+(?:قمة\\s+)?(?:ال)?(?:غبي[هة]?|فاشل[هة]?|جاهل[هة]?|ساذج[هة]?|جهل|فشل(?!\\s+كبير\\s+في\\s+التخطيط)|غباء|تخلف|هبل|عبط|سفال[هة]|وقاح[هة]|قذار[هة]|وساخ[هة])${BOUNDARY_END}`, "u"),
  // 8. Egyptian Arabizi (Franco) profanity
  /\b(?:kosomak|kosomk|kos\s*omak|kos\s*omk|ksmk|ksmak|kos\s*o5tak|kos\s*okhtak|5awal|khawal|3ars|m3aras|sharmota|sharmoota|metnak|metnaka|ebn\s+el\s+(?:kalb|wes5a|weskha|sharmota|metnaka|3ars)|bent\s+el\s+(?:kalb|wes5a|weskha|sharmota|metnaka)|yel3an\s+(?:abook|abok|omak|denak|deenak)|yelen\s+abook)\b/i
];

export const EGYPTIAN_ARABIC_PROFANITY_RULE_IDS: readonly string[] = [
  "harassment.ar-eg-severe-profanity",
  "harassment.ar-eg-familial-slur",
  "harassment.ar-eg-familial-slur-attached",
  "harassment.ar-eg-curse-target",
  "harassment.ar-eg-vocative-insult",
  "harassment.ar-eg-second-person-insult",
  "harassment.ar-eg-third-person-insult",
  "harassment.ar-eg-standalone-putdown",
  "harassment.ar-eg-nominal-putdown",
  "harassment.arabizi-eg-profanity"
];
