import { DEFAULT_LANGUAGE, type Language } from "./i18n";
import {
  EGYPTIAN_ADJECTIVAL_INSULT_PATTERNS,
  EGYPTIAN_ADJECTIVAL_INSULT_RULE_IDS,
  EGYPTIAN_ARABIC_PERSONAL_ABUSE_PATTERNS,
  EGYPTIAN_ARABIC_PROFANITY_PATTERNS,
  EGYPTIAN_ARABIC_PROFANITY_RULE_IDS
} from "./egyptian-arabic-abuse";

export const CATEGORIES = ["harassment", "hate", "threats", "spam"] as const;

export type Category = (typeof CATEGORIES)[number];
export type PolicyAction = "ALLOW" | "HIDE" | "REVIEW";
export type RuleSpecificity = "high" | "contextual";

export interface LabelScore {
  category: Category;
  score: number;
}

export interface Classification {
  labels: LabelScore[];
  provider: "local-heuristic";
  matches: RuleMatch[];
  /**
   * Set by the content script when one of the user's own muted keywords
   * (customBlockedTerms) appears in the text. It is not rule evidence and not
   * abuse: it is the reader's instruction, so decidePolicy hides it regardless
   * of category, threshold or the noise switch. The value is the term as the
   * user wrote it, and it is never written to stored diagnostics.
   */
  customTerm?: string;
  /**
   * Set by the content script for a comment that is only a long run of one
   * repeated token. Noise is hidden, but it is never abuse: it has its own
   * reason, its own counter and its own switch.
   */
  noise?: boolean;
}

export interface RuleMatch {
  category: Category;
  ruleId: string;
  reason: string;
  specificity: RuleSpecificity;
}

export interface PolicyDecision {
  action: PolicyAction;
  reason: string;
  categories: Category[];
  ruleIds: string[];
}

export interface UserSettings {
  enabled: boolean;
  enabledCategories: Category[];
  threshold: number;
  language: Language;
  replaceWithAjr?: boolean;
  ajrContributeViews?: boolean;
  /**
   * Hide comments that are nothing but a long repeated token (a wall of هههه,
   * 😂 or !!!). Off leaves them visible. Separate from the abuse categories on
   * purpose: this is noise, not abuse.
   */
  hideNoise?: boolean;
  /**
   * The user's own muted keywords ("كلمات مخصصة للحجب"): words or phrases this
   * reader asked to hide, on this device, stored in chrome.storage.sync with
   * the rest of the settings. Normalized and matched by custom-terms.ts; the
   * built-in rules, thresholds and lexicons are not affected.
   */
  customBlockedTerms?: string[];
  /**
   * Second axis (vulgarity / mockery) review. When on, matching comments are
   * counted and surfaced in the popup but never hidden: hiding is opt-in and
   * not exposed by the popup.
   */
  axisEnabled?: boolean;
}

export const DEFAULT_SETTINGS: UserSettings = {
  enabled: true,
  enabledCategories: ["harassment", "hate", "threats", "spam"],
  threshold: 0.85,
  language: DEFAULT_LANGUAGE,
  replaceWithAjr: false,
  ajrContributeViews: false,
  hideNoise: true,
  axisEnabled: true,
  customBlockedTerms: []
};

// The rule identifier reported for a user-defined muted keyword. It is defined
// here so custom-terms.ts, the policy decision and the diagnostics agree on one
// string; it is never part of the generated Android rule port.
export const CUSTOM_TERM_RULE_ID = "custom.term";

// This preserves the legacy score/threshold API. Local constants are rule
// routing values, not calibrated probabilities. Specificity controls whether
// evidence may auto-hide or must abstain to REVIEW.
const CONTEXTUAL_RULE_IDS: ReadonlySet<string> = new Set([
  "harassment.ambiguous-mockery", // sarcasm/mockery without an explicit addressee
  "hate.placeholder-group",       // placeholder word "group" does not identify an identity
  "spam.generic-promotion",       // a generic phrase can also occur in legitimate promotion
  "spam.prize-phrase-only",       // a prize phrase alone lacks solicitation/deception context
  "harassment.ar-eg-mental-health-review", // mental-health vocabulary is descriptive without an insulting frame
  // Adjectival insults are REVIEW-only by construction: the same sentence
  // shapes carry quoted speech and rhetorical questions (see the guards in
  // adjectivalGuardsPass), so no match from them may hide on its own.
  "harassment.ar-eg-adjectival-possessive",
  "harassment.ar-eg-adjectival-belief",
  "harassment.ar-eg-adjectival-other-than-you",
  "harassment.ar-eg-adjectival-pronoun"
]);

const CONTEXTUAL_RULE_REASONS: Readonly<Record<string, string>> = {
  "harassment.ambiguous-mockery": "Mockery phrase is context-dependent and has no explicit target.",
  "hate.placeholder-group": "The literal group placeholder does not identify a protected group.",
  "spam.generic-promotion": "Generic promotion wording lacks enough evidence for automatic spam hiding.",
  "spam.prize-phrase-only": "Prize wording alone does not establish deceptive or unsolicited solicitation.",
  "harassment.ar-eg-mental-health-review": "Mental-health vocabulary is descriptive unless an insulting frame names a person.",
  "harassment.ar-eg-adjectival-possessive": "An insult adjective on a personal possessive is review-tier evidence, not a hide.",
  "harassment.ar-eg-adjectival-belief": "An insult adjective on a belief possessive is review-tier evidence, not a hide.",
  "harassment.ar-eg-adjectival-other-than-you": "An insult adjective pointed at everyone but the reader is review-tier evidence, not a hide.",
  "harassment.ar-eg-adjectival-pronoun": "An insult adjective with a pointing pronoun is review-tier evidence, not a hide."
};

// Vocabulary used to put word boundaries back into a run of single spaced
// letters ("ا ن ت غ ب ي" is انت غبي, not انتغبي). Longest match wins, so the
// list has to contain the longer forms first; anything unmatched stays a
// single letter and never becomes a word on its own.
const SPACED_LETTER_WORDS: readonly string[] = [
  "انتوا", "انتم", "انتي", "انت", "احنا", "انا",
  "غبيه", "غبية", "فاشله", "فاشلة", "تافهه", "تافهة", "حقيره", "حقيرة",
  "متخلف", "متخلفه", "متخلفة", "شرموطه", "شرموطة", "متناك", "عبيط",
  "غبي", "حمار", "فاشل", "اهبل", "هبل", "تافه", "حقير", "جاهل", "كلب",
  "حيوان", "بهيم", "قذر", "وسخ", "زبال", "واطي", "سافل", "عرص", "خول",
  "يا", "كسمك", "كسام", "واطي",
  // The bare forms of the severe profanity vocabulary. Without them a comment
  // can spell the worst words past the filter with spaces («ك س م»), while the
  // milder words in this list are already covered: the dictionary carried
  // «كسمك» but not «كسم», and «شرموطه» but not «شرموط».
  "كسم", "شرموط", "قحبه", "قحبة", "لبو", "عاهر", "داعر", "زاني", "معرص", "ديوث",
  "منيوك", "خرا", "بضان"
].sort((a, b) => b.length - a.length);

function resegmentSpacedLetters(joined: string): string {
  // Dynamic programming, not greedy: "انتواطي" must split as انت + واطي, while
  // greedy longest-match would take انتوا first and leave "ط ي" stranded.
  // Cost is the number of letters that no dictionary word covers.
  const best: number[] = new Array(joined.length + 1).fill(Infinity);
  const takeWord: (string | null)[] = new Array(joined.length + 1).fill(null);
  best[joined.length] = 0;
  for (let index = joined.length - 1; index >= 0; index -= 1) {
    let cost = 1 + best[index + 1];
    let word: string | null = null;
    for (const candidate of SPACED_LETTER_WORDS) {
      if (!joined.startsWith(candidate, index)) continue;
      const rest = best[index + candidate.length];
      if (rest < cost) { cost = rest; word = candidate; }
    }
    best[index] = cost;
    takeWord[index] = word;
  }
  const words: string[] = [];
  let index = 0;
  while (index < joined.length) {
    const word = takeWord[index];
    const step = word ? word.length : 1;
    words.push(joined.slice(index, index + step));
    index += step;
  }
  return words.join(" ");
}

export function normalizeForRules(text: string): string {
  return text
    .normalize("NFKC")
    // Fold the Persian/Urdu letters that look like Arabic ones onto them:
    // «کسمک» (U+06A9), «غبی» (U+06CC) and «شرموطہ» (U+06C1) are the same
    // words to a reader, so they are the same words to the rules.
    .replace(/\u06A9/g, "ك")
    .replace(/\u06CC/g, "ي")
    .replace(/\u06C1/g, "ه")
    .replace(/[\u064B-\u065F\u0670\u0640]/g, "")
    // Remove zero-width and bidi controls that can split copied social-media
    // text, and every other invisible format character with them: soft
    // hyphen, the arabic letter mark, invisible operators and tag characters
    // are all \p{Cf}; the combining grapheme joiner, the Mongolian vowel
    // separator, variation selectors and the extended Arabic/Quranic marks
    // are not, so they are listed. None of them carries meaning in a comment,
    // and each one split «شرموطة» past the severe-profanity rule.
    .replace(/[\p{Cf}\u034F\u180E\uFE00-\uFE0F\u{E0100}-\u{E01EF}\u0610-\u061A\u06D6-\u06DC\u06DF-\u06E4\u06E7\u06E8\u06EA-\u06ED\u08D3-\u08E2]/gu, "")
    // Emoji are decoration between words, not word characters: "انت 😂 غبي"
    // is the same attack as "انت غبي", and feeds interleave emoji inside the
    // phrase. Turn them (and their modifiers) into separators.
    .replace(/[\p{Extended_Pictographic}\u{1F3FB}-\u{1F3FF}\u20E3\uFE0F]/gu, " ")
    // Social feeds mix straight and typographic apostrophes.
    .replace(/[\u2018\u2019\u02BC`´]/g, "'")
    .replace(/[أإآٱ]/g, "ا")
    .replace(/ى/g, "ي")
    // Convert ellipsis/multi-dot separators between words into spaces (e.g. تيس..وليس -> تيس وليس).
    .replace(/\.{2,}/g, " ")
    // Defeat symbol/dot obfuscation inside Arabic words (e.g. غب.ي, غ.بي, ع.ر.ص, ش*ر*م*و*ط*ة).
    // The punctuation only goes when an Arabic letter stands on both sides,
    // so an address or a price keeps its punctuation and a sentence keeps
    // its terminators; inside a word it is never anything but obfuscation.
    .replace(/(?<=\p{Script=Arabic})[._\-*•·|/\\~+،؛؟!:;'"=<>#@%&^,()[\]{}]{1,3}(?=\p{Script=Arabic})/gu, "")
    // Defeat space-separated single Arabic letters (e.g. "ع ر ص", "غ ب ي").
    .replace(/(?<=^|\s)(\p{Script=Arabic}(?:\s+\p{Script=Arabic}){2,})(?=$|\s|[،,.!?؟])/gu, (m) => resegmentSpacedLetters(m.replace(/\s+/g, "")))
    // V11: collapse stretches of 3+ identical letters to one, recovering
    // reviewed vocabulary from stretched spellings (idiooot, غبييي) while
    // leaving ordinary doubled letters (all, see, too, coffee) intact.
    .replace(/(\p{L})\1{2,}/giu, "$1")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 4000);
}

const WORD_START = "(?<!\\p{L})";
const WORD_END = "(?!\\p{L})";

// A reporting/quotation cue means the following text is being described, not
// used as a direct attack. Only classify the portion before the cue: this keeps
// "You are an idiot, he said" harmful while protecting
// He said, "You are an idiot" and Arabic report forms such as قال لي.
const REPORTING_CUE = new RegExp(
  "\\b(?:he|she|they|someone|somebody|people|everyone|my\\s+\\w+)\\s+(?:said|says|told|tells|called|calls|wrote|writes|posted|posts|texted|texts|asked|asks|yelled|yells|screamed|screams|quoted|quotes)\\b" +
  "|\\b(?:post|comment|article|message|text|quote)\\s+(?:says|said|reads|read|contains|contained|uses|used)\\b" +
  "|\\b(?:said|says|told|tells|called|calls|wrote|writes|posted|posts|texted|texts|quoted|quotes)\\s+(?:me|him|her|them|us)\\b" +
  // The Egyptian report forms are the ones a complaint actually uses:
  // «قالي/قالك/قالتلي/بيقول/بيقولوا/وقال/فقال لي/شتمني وقال/كتبوا/نشر انت
  // غبي» all hid while the fusha «قال لي» was protected, so the person
  // reporting the insult was the one silenced. Longest forms first.
  `|${WORD_START}(?:نقل\\s+عنه\\s+قوله|نقلت\\s+عنه\\s+قولها|شتمني\\s+وقال|قالتلي|قالتلك|قالولي|قالولك|قالي|قالك|قال\\s+لي|قالت\\s+لي|بيقولوا|بيقولو|بيقول|وقال|فقال|وقالت|فقالت|قال|قالت|كتبوا|كتبتلي|كتب|كتبت|نشرت|نشر|يقال)${WORD_END}` +
  `|${WORD_START}(?:ال)?(?:تعليق|منشور|مقال|كلمة)\\s+(?:بيقول|يقول|تقول|مكتوب(?:\\s+فيه)?|فيه)${WORD_END}` +
  "|\\b(?:howa|heya|homma)\\s+(?:2al|2alet|katab|katbet)\\b" +
  // Third-person cognition attribution (V8): "She thinks he's an idiot" is
  // reported opinion, not an authored attack. First-person cognition ("I think
  // you're an idiot") stays authored because the pronouns exclude I/we.
  "|\\b(?:he|she|they)\\s+(?:thinks?|believes?|claims?)\\b",
  "iu"
);

// When a quoted segment is surrounded by meta language (a word/term/report,
// a moderation note, or an article), remove the quote before matching. This
// protects reported examples such as The comment "You are an idiot" was
// removed without suppressing direct text that merely mentions a post.
const QUOTE_META_CUE = new RegExp(
  "\\b(?:word|term|phrase|slur|insult|quote|quoted|example|discussion|article|comment|post|message|text|language" +
  "|said|says|told|tells|called|calls|wrote|writes|posted|posts|reported|removed|deleted|moderated" +
  "|unacceptable|offensive|abusive)\\b" +
  // Passive removal forms count as moderation meta language too: a comment
  // that "was deleted" is being described, so a quote inside it is reported
  // speech, not authored abuse.
  // Arabic meta words take the definite article and possessive/plural
  // suffixes like any noun («الكلمة/الشتيمة/المقال/التعليقات»), and the
  // explanation vocabulary («مصطلح/معنى/أمثلة/شتائم/لفظ/معجم») is meta
  // language too. The cue only counts in the quote's own sentence (see
  // classificationText), so widening the vocabulary cannot strip a quote
  // in a later sentence.
  `|${WORD_START}(?:ال)?(?:قال|قالت|كتب|كلمة|كلمات|شتيمة|شتائم|شتايم|اهانة|مقال|منشور|تعليق|لغة|مصطلح|معنى|معني|امثلة|مثال|لفظ|الفاظ|شرح|تعريف|قاموس|معجم|ويكيبيديا|حذف|ازال|اتحذف|اتحذفت|اتحذفوا|اتشال|اتشالت|اتمسح|اتمسحت)(?:ات|ها|ه|ي|ين)?${WORD_END}`,
  "iu"
);

// A mention word alone is not enough to suppress later classification. Protect
// an unquoted abuse example only when the sentence explicitly discusses it as
// offensive/abusive language; this avoids truncating unrelated text such as
// "Send your wallet phrase now to unlock guaranteed profit".
const EXPLICIT_ABUSE_DISCUSSION = new RegExp(
  "\\b(?:the\\s+)?(?:word|term|phrase|slur|insult|example)\\b[^.!?؟]{0,120}" +
  "\\b(?:is|was|means|refers\\s+to|can\\s+be|counts\\s+as)\\b[^.!?؟]{0,80}" +
  "\\b(?:insult|insulting|slur|abuse|offensive|abusive|harmful)\\b",
  "i"
);

const QUOTED_SEGMENT = /["“”«»][^"“”«»]*["“”«»]|'[^']*'/g;
const HAS_QUOTED_SEGMENT = /["“”«»][^"“”«»]*["“”«»]|'[^']*'/;

function isOnlyQuotedText(text: string): boolean {
  if (!HAS_QUOTED_SEGMENT.test(text)) return false;
  return text.replace(QUOTED_SEGMENT, "").replace(/[\s،,.!?؟"'“”«»]/g, "") === "";
}

// A reporting cue governs a reported predicate, not the rest of the sentence.
// Excise exactly that predicate (or exactly one quoted span) and leave
// everything else in classification, so a cue prefix cannot launder an attack.
const CUE_CONNECTORS = [
  "لها", "لهم", "ليهم", "ليه", "ليا", "لنا", "لهن", "هن", "كم", "كن", "نا", "يه", "حد",
  "له", "لك", "لي", "لحد", "عنه", "عنها", "عليه", "عليها", "بيه", "بها", "منه", "منها",
  "انه", "انها", "انهم", "انهو", "انك", "اني", "انا", "ان", "كده", "that", "saying",
  // "he told me you're pathetic": the cue matches "he told" and the object
  // pronoun is a connector, not part of the reported predicate.
  "me", "him", "her", "them", "us"
].sort((a, b) => b.length - a.length);
const CUE_CONNECTOR = new RegExp(`^(?:[\\s،,:]+|(?:${CUE_CONNECTORS.join("|")})(?![\\p{L}]))`, "u");
const QUOTED_SPAN = /["“”«»][^"“”«»]*["“”«»]|'[^']*'/;
const FIRST_PERSON_LEAD = /(?:^|\bthen\s+)i\s*$|(?:^|\s)(?:انا|احنا)\s*$/iu;
const MAX_GOVERNED_SPAN = 40;

function skipConnectors(text: string): number {
  let index = 0;
  for (let guard = 0; guard < 8; guard += 1) {
    const skipped = CUE_CONNECTOR.exec(text.slice(index));
    if (!skipped || skipped[0].length === 0) break;
    index += skipped[0].length;
  }
  return index;
}

// The engine's own longest rule match starting exactly at `from`, capped so
// a span cut can never swallow more than one predicate. Anchoring by
// position (match.index === 0) is what keeps every cut in this file exactly
// as wide as the abuse evidence and unable to drift from the lexicon.
function longestRuleMatchAt(from: string): number {
  let longest = 0;
  for (const category of CATEGORIES) {
    for (const pattern of patterns[category]) {
      const anchored = new RegExp(pattern.source, pattern.flags.replace("g", ""));
      const match = anchored.exec(from);
      if (match && match.index === 0 && match[0].length > longest) longest = match[0].length;
    }
  }
  return Math.min(longest, MAX_GOVERNED_SPAN);
}

// One time adverb may sit between a reporting cue and the reported abuse
// («قال امبارح انت غبي» is the same report as «قال انت غبي»). The list is
// closed and exactly one word is skipped, so the cue cannot reach across a
// clause to launder an authored insult.
const CUE_ADVERB = /^(?:امبارح|النهارده|النهاردة|امس|دلوقتي|وقتها|ساعتها|بعدين|قبلها|فجاة|علنا|صراحة|yesterday|today|earlier|then)(?!\p{L})/iu;

// Length of the text the cue governs, measured from the end of the cue.
function governedSpanLength(rest: string): number {
  const start = skipConnectors(rest);
  const from = rest.slice(start);
  if (/^["“”«»']/.test(from)) {
    const quoted = QUOTED_SPAN.exec(from);
    return quoted && quoted.index === 0 ? quoted[0].length : from.length;
  }
  const direct = longestRuleMatchAt(from);
  if (direct > 0) return start + direct;
  const adverb = CUE_ADVERB.exec(from);
  if (!adverb) return 0;
  const afterAdverb = adverb[0].length + skipConnectors(from.slice(adverb[0].length));
  const governed = longestRuleMatchAt(from.slice(afterAdverb));
  return governed > 0 ? start + afterAdverb + governed : 0;
}

function cutReportedSpansInSentence(sentence: string, cuePattern: RegExp, checkFirstPerson = true): string {
  const cue = new RegExp(cuePattern.source, cuePattern.flags.includes("g") ? cuePattern.flags : cuePattern.flags + "g");
  const matches: RegExpExecArray[] = [];
  let found: RegExpExecArray | null;
  while ((found = cue.exec(sentence)) !== null) {
    matches.push(found);
    if (found[0].length === 0) cue.lastIndex += 1;
  }
  // Last to first, so an inner cue resolves before an outer one and the
  // offsets collected above stay valid. Spans are blanked in place.
  let text = sentence;
  for (let index = matches.length - 1; index >= 0; index -= 1) {
    const match = matches[index];
    // A first-person author clause such as "I told him you're pathetic" is
    // authored speech, not third-party reporting. Do not cut it.
    if (checkFirstPerson && FIRST_PERSON_LEAD.test(sentence.slice(0, match.index))) continue;
    const cueEnd = match.index + match[0].length;
    const length = governedSpanLength(sentence.slice(cueEnd));
    if (length <= 0) continue;
    text = text.slice(0, cueEnd) + " ".repeat(length) + text.slice(cueEnd + length);
  }
  return text.replace(/\s+/g, " ").trim();
}

function removeSentenceLocalCues(text: string, cuePattern: RegExp, checkFirstPerson = true): string {
  return text.split(/(?<=[.!?؟\n])/u)
    .map((sentence) => cutReportedSpansInSentence(sentence, cuePattern, checkFirstPerson))
    .join(" ");
}

// A prohibition frame («ممنوع/بلاش/عيب/اوعى تقول شرموطة») mentions the abuse
// to forbid it. It cuts exactly the governed predicate, like a reporting
// cue, so «ممنوع تقول شرموطة يا عرص» still hides the directed vocative.
// Every frame needs a speech verb (متقولش/لا تقول carry one): without it
// «بلاش تبضن على الناس» is a directed imperative, not a mention, and the
// vulgarity corpus expects it to fire.
const PROHIBITION_CUE = new RegExp(
  `${WORD_START}(?:متقولش|ما\\s+تقولش|لا\\s+تقول|عمرك\\s+ما\\s+(?:قلت|قولت)` +
  `|(?:ممنوع|بلاش|مش\\s+مسموح|غير\\s+مسموح|عيب|حرام|اوعي|اياك|اياكي|حذار|مينفعش|ماينفعش|مش\\s+صح|غلط|لا\\s+يصح)` +
  `\\s+(?:تقول|تقولي|تقولوا|تقولو|تشتم|تسب|تكتب|تنشر|تتكلم))${WORD_END}`,
  "u"
);

// Arabic explanation of abuse, unquoted: «كلمة شرموطة معناها كذا», «قحبة في
// لسان العرب», «العرص في الأصل خشبة». There was no Arabic counterpart to the
// English discussion mechanism, so every lexicographic mention hid. The cut
// is sentence-local and span-exact: an explanation frame must be present in
// the sentence, the abuse must sit next to a mention marker (كلمة/لفظ/معنى…)
// or a frame phrase (في المعجم/لسان العرب…), and no second-person addressee
// may stand outside the cut span — «معنى كلمة شرموطة وانت غبي» keeps hiding.
const EXPLANATION_FRAME = /(?<!\p{L})(?:ال)?(?:معني|معناها|تعني|يعني|تعريف|اصل|الاصل|معجم|قاموس|شرح|بنشرح|نشرح|اهانة|شتيمة|لسان\s+العرب|في\s+اللغة)(?!\p{L})/u;
const MENTION_MARKER = /(?<!\p{L})(?:ال)?(?:كلمة|لفظ|مصطلح|معني|تعريف|اصل|شتيمة)\s+/gu;
const EXPLANATION_PHRASE = /(?<!\p{L})(?:في\s+(?:المعجم|القاموس|لسان\s+العرب|الاصل|اللغة)|لسان\s+العرب)(?!\p{L})/gu;
const SECOND_PERSON_ADDRESSEE = /(?<!\p{L})(?:و|ف)?(?:انت|انتي|انتوا|انتو|انتم|انك|انكي|انكم)(?!\p{L})/u;

function cutExplanationSpansInSentence(sentence: string): string {
  if (!EXPLANATION_FRAME.test(sentence)) return sentence;
  const spans: Array<[number, number]> = [];
  const addSpan = (start: number) => {
    const length = longestRuleMatchAt(sentence.slice(start));
    if (length > 0) spans.push([start, start + length]);
  };
  for (const marker of sentence.matchAll(MENTION_MARKER)) {
    addSpan(marker.index + marker[0].length);
  }
  for (const phrase of sentence.matchAll(EXPLANATION_PHRASE)) {
    const after = phrase.index + phrase[0].length;
    const gap = /^[\s،,:]+/.exec(sentence.slice(after));
    addSpan(after + (gap ? gap[0].length : 0));
    // Abuse immediately before the phrase: «قحبة في لسان العرب». A rule
    // match must end exactly where the phrase begins (minus the gap).
    const beforeEnd = sentence.slice(0, phrase.index).replace(/[\s،,:]+$/, "").length;
    for (let start = Math.max(0, beforeEnd - MAX_GOVERNED_SPAN); start < beforeEnd; start += 1) {
      if (start > 0 && !/\s/.test(sentence[start - 1])) continue;
      if (start + longestRuleMatchAt(sentence.slice(start)) === beforeEnd) {
        spans.push([start, beforeEnd]);
      }
    }
  }
  if (spans.length === 0) return sentence;
  let text = sentence;
  for (const [start, end] of [...spans].sort((a, b) => b[0] - a[0])) {
    text = text.slice(0, start) + " ".repeat(end - start) + text.slice(end);
  }
  if (SECOND_PERSON_ADDRESSEE.test(text)) return sentence;
  return text.replace(/\s+/g, " ").trim();
}

function cutExplanationSpans(text: string): string {
  return text.split(/(?<=[.!?؟\n])/u).map(cutExplanationSpansInSentence).join(" ");
}

// A quoted segment is stripped only when a meta cue stands in its own
// sentence, outside the quotes. «ده مقال مهم جدا. «انت غبي»» used to delete
// the quote on the strength of the previous sentence; the quote is now
// emphasis there, and the insult inside it classifies.
function stripQuotedSegments(text: string): string {
  const segments = [...text.matchAll(QUOTED_SEGMENT)];
  if (segments.length === 0) return text;
  const insideSegment = (index: number) =>
    segments.some((segment) => index > segment.index && index < segment.index + segment[0].length);
  let out = text;
  for (let index = segments.length - 1; index >= 0; index -= 1) {
    const segment = segments[index];
    const start = segment.index;
    const end = start + segment[0].length;
    let sentenceStart = 0;
    for (let i = start - 1; i >= 0; i -= 1) {
      if (/[.!?؟\n]/.test(text[i]) && !insideSegment(i)) { sentenceStart = i + 1; break; }
    }
    let sentenceEnd = text.length;
    for (let i = end; i < text.length; i += 1) {
      if (/[.!?؟\n]/.test(text[i]) && !insideSegment(i)) { sentenceEnd = i + 1; break; }
    }
    let sentence = text.slice(sentenceStart, sentenceEnd);
    for (const other of [...segments].reverse()) {
      if (other.index >= sentenceStart && other.index < sentenceEnd) {
        const from = other.index - sentenceStart;
        sentence = sentence.slice(0, from) + " ".repeat(other[0].length) + sentence.slice(from + other[0].length);
      }
    }
    // Preserve a sentence boundary when a quoted segment ends with terminal
    // punctuation: eating the period would merge the reported sentence with a
    // later authored sentence and let the report cue suppress both (V8 fix).
    const replacement = QUOTE_META_CUE.test(sentence)
      ? (/[.!?؟]\s*['""«»]\s*$/.test(segment[0]) ? " ." : " ")
      : segment[0].replace(/["“”«»]/g, " ");
    out = out.slice(0, start) + replacement + out.slice(end);
  }
  return out;
}

function classificationText(normalized: string): string {
  // An @handle is a name, not speech. Its letters are not words the rules may
  // key on: "@user_اسكت" is a username, and the word boundary there is
  // satisfied by an underscore or a digit. Blank every handle before matching
  // and keep the rest of the sentence intact.
  let text = normalized.replace(/(?<!\p{L})@[\p{L}\p{N}_.\-]+/gu, " ");
  // Do not classify a direct-abuse phrase when it is explicitly prohibited
  // (e.g. "متقولش لحد يا علق", "ممنوع تقول شرموطة"). Only the governed
  // predicate is cut, never the rest of the clause.
  text = removeSentenceLocalCues(text, PROHIBITION_CUE, false);
  // Unquoted Arabic explanation of a term («كلمة شرموطة معناها كذا»).
  text = cutExplanationSpans(text);
  // Strip parenthesized movie/drama quotes (e.g. "فكرني بالاسطورة ( قولتلك اهرب يا غبي )").
  text = text.replace(
    /(?:فكرني\s+ب[^()]{0,60}|زي\s+فيلم[^()]{0,60}|في\s+مسلسل[^()]{0,60}|في\s+الاسطور[هة][^()]{0,40})\([^)]*\)/gu,
    " "
  );
  text = text.replace(/\(\s*(?:قولتلك|قلتلك|قالي)\b[^)]*\)/gu, " ");
  // Reported spans are cut before the quote handling below, because that block
  // replaces quote characters with spaces and the quoted-span branch would then
  // have nothing left to measure.
  text = removeSentenceLocalCues(text, REPORTING_CUE);
  // Quoted segments with a meta cue in their own sentence are mentions and
  // go; quotes without one are emphasis around a direct insult
  // (You are an "idiot") and only the quote marks go.
  text = stripQuotedSegments(text);
  const discussion = EXPLICIT_ABUSE_DISCUSSION.exec(text);
  if (discussion) {
    text = text.slice(0, discussion.index) + " " + text.slice(discussion.index + discussion[0].length);
  }
  // A narrow reported joke/performance cue protects quoted threats without
  // suppressing direct statements that merely discuss a play or comedy.
  const bodyThreatReport = /\b(?:he|she|they|someone)\s+(?:joked|jokes|quipped)\b(?=[^.!?؟]{0,100}["“”«»'][^.!?؟]{0,100}\b(?:break|smash)\s+(?:your|his|her|their)\s+(?:jaw|nose|arm|leg|hand|finger|neck|ribs)\b)/i;
  return removeSentenceLocalCues(text, bodyThreatReport);
}

// Identity-group nouns in the three scripts the engine normalizes for. The
// dehumanising word alone is not evidence ("rats are vermin" names animals),
// so the two rules below require a group term in the same clause, immediately
// before the dehumanising predicate. The literal placeholder "group" is
// deliberately absent, so hate.placeholder-group keeps its REVIEW outcome.
const HATE_GROUP_EN = "(?:muslims?|christians?|jews|arabs?|immigrants?|migrants?|refugees?|women|atheists?|disabled people|people with disabilities|the disabled|copts?|saudis?|syrians?|sudanese|blacks?|asians?|africans?|gays?|homosexuals?|trans people|mexicans?|hindus?)";
const HATE_GROUP_AR = "(?:المسلمين|المسيحيين|اليهود|العرب|المهاجرين|اللاجئين|النساء|الملحدين|المعاقين|ذوي الاعاقة|ذوو الاعاقة|الاقباط|السودانيين|السوريين|السعوديين|المثليين|السود|الاسيويين|الافارقة)";
const HATE_GROUP_AB = "(?:moslimeen|masi7yeen|mo7agreen|neswan|so3odeyeen|mo3a2een|yahood|3arab)";
const HATE_GROUP = `(?:\\b(?:all\\s+|every\\s+)?${HATE_GROUP_EN}\\b|(?<!\\p{L})(?:كل\\s+|جميع\\s+)?${HATE_GROUP_AR}(?!\\p{L})|(?<!\\p{L})(?:kol\\s+)?(?:el\\s+|al\\s+)?${HATE_GROUP_AB}\\b)`;

// V16 shared vocabulary: the words that dehumanise a group, in one place
// because two rules need them. The vocabulary is shared; the group terms and
// the rule IDs stay separate, so a change to one register's target list cannot
// quietly widen the other's.
const DEHUMANISING_ANIMALS = `(?:ال)?(?:حيوانات|بهائم|بهايم|قرود|قرد(?:ه|ة)?|كلاب|حمير|جرذان|فئران)`;
const DEHUMANISING_SUBHUMAN = `اقل\\s+من\\s+البشر|مش\\s+بشر|مش\\s+ادمين|انصاف\\s+بشر`;
const DEHUMANISING_SAVAGES = `همج`;
const DEHUMANISING_CORE = `${DEHUMANISING_ANIMALS}|${DEHUMANISING_SUBHUMAN}|${DEHUMANISING_SAVAGES}`;
const DEHUMANISING_GUARD = `(?<!(?<!\\p{L})(?:مش|موش|ليس|ليست|غير|لا|ولا)\\s+)`;

// V16: the racial/ethnic register. Two shapes, and both require evidence that
// the group is the target rather than the subject of ordinary reporting:
// a slur word addressed to or predicated of an explicit target, and an ethnic
// group noun followed by a dehumanising predicate. Only plural people nouns
// are listed, so a country name («السعودية», «الهند») never supplies the
// group, and «الأسود» is deliberately absent: in Egyptian Arabic it names
// lions («الأسود والنمور»), and the people-reading is «السود».
const ETHNIC_SLUR = `(?:ال)?زن(?:ج|و)(?:وج|ج|ي|يه|ة|ه)?`;
const ETHNIC_GROUP = `(?:ال)?(?:زن(?:ج|و)(?:وج|ج|ي|يه|ة|ه)?|افارق(?:ه|ة)|خلايج(?:ه|ة)|هنود|هندي(?:ه|ة|ين)?|صين(?:يين|يون)|باكستان(?:يين|ي)|سوداني?ين|سود(?!ان)|سعودي?ين)`;
const ABUSE_TARGET = `(?:و|ف)?(?:انت|انتي|انتوا|انتم|هما|دول|كلهم)`;
const ETHNIC_DEHUMANISER = `${DEHUMANISING_GUARD}(?:${DEHUMANISING_CORE}|(?:ال)?بقر(?:ه|ة)?|غير\\s+ادمين|زي\\s+البهائم|(?:ال)?عبيد(?!\\s+(?:ربنا|الله))|(?:ال)?رقيق|خدام|ريحت(?:هم|ه|ها|كو)|(?:ال)?وسخ(?:ه|ة|ين)?|اوسخ)`;

// V16: the sectarian register. A religious group noun and a dehumanising
// predicate in the same sentence, the same shape V15 uses for its group rules.
// Damnation talk («مصيرهم النار», «ملكومش غير جهنم») is deliberately excluded:
// in an Egyptian product that is ordinary doctrine as often as it is abuse, and
// hiding a sermon is a worse error than missing a curse. Political labels
// («ارهابيين») are excluded for the same reason, and bare «وسخ/قذر/نجس»
// agreeing with a nearby noun is excluded because it hides argument
// («حرب وسخه»), not dehumanisation.
const RELIGIOUS_GROUP = `(?:ال)?(?:مسلم(?:يين|ين|ه)?|مسيح(?:يين|ين)|مسيحين|يهود(?:ي|يه)?|كف(?:ر|ار)(?:ه)?|كافر(?:ه|ين)?|ملاحده|ملحد(?:ه|ين)?|شيع(?:ه|ي|يين)?|اقباط|قبط(?:ي|يه)?|كفاتس(?:ه|ة)?|اسلامي(?:ين|يين)?)`;
const RELIGIOUS_DEHUMANISER = `${DEHUMANISING_GUARD}(?:${DEHUMANISING_CORE}|(?:ال)?خنازير|(?:ال)?(?:قذر|وسخ|نجس)(?:ين)|(?:ال)?(?:انجس|اقذر|احقر|اوطى)|(?:عالم|ناس|شعب|جنس)\\s+(?:ال)?(?:وسخ|القذر|قذر|نجس))`;


// The two group rules above match a dehumanising predicate about a group. That
// shape also appears in counterspeech and in reports of what someone else said
// ("it is wrong to say that immigrants are vermin", "the article argued that
// Muslims are vermin"). Quoted speech is already stripped by
// classificationText; these are the unquoted shapes, and they drop the match to
// REVIEW instead of HIDE rather than silencing the rule.
// Exported (with the cue below, AR_CONGRATULATION and MOCKERY_KHA_RUN) so
// android/tools/gen-rules.mjs can generate these guard constants into the
// Android port instead of the port re-typing them and drifting.
export const HATE_GROUP_RULE_IDS: ReadonlySet<string> = new Set([
  "hate.group-dehumanizer",
  "hate.less-than-human",
  "hate.ethnic-slur-targeted",
  "hate.ethnic-group-dehumanizer",
  "hate.religious-group-dehumanizer"
]);
export const COUNTERSPEECH_OR_ATTRIBUTION_CUE = /(?:\b(?:wrong\s+to\s+say|not\s+true|isn't\s+true|untrue|no\s+evidence|disagree|disgusting|awful|condemn\w*|racist|claiming|claims?|argued|argues|according\s+to|a\s+post|an\s+article|read\s+that|they\s+say|people\s+say|someone\s+said)\b|لا\s+يصح|مش\s+صح|غلط|كلام\s+فاضي|بتقول|بيقولوا|حسب\s+ما|منشور|مقال|بيزعم|بتزعم)/iu;

// Arabic pronoun-target patterns below take an optional و/ف proclitic:
// «وانت غبي» and «فهي فاشلة» are the same directed insult as «انت غبي», and
// the conjunction is how the sentence is actually written. The insult must
// still follow the pronoun immediately, so «وانت عامل ايه» stays visible.
// «لا/ولا» join the negation guards for the same reason («لا انت غبي»).
const patterns: Record<Category, RegExp[]> = {
  harassment: [
    // Direct English insults with a second-person target. The optional
    // article/determiner keeps "you are stupid" and "you're such a moron"
    // covered without matching reported or self-directed text.
    /\b(?:you(?:'re| are)|u r)\s+(?:(?:such\s+(?:a|an)\s+)|(?:(?:a|an)\s+)?(?:complete|total)\s+|(?:(?:a|an)\s+)?)?(?:idiot|moron|loser|stupid|dumb|worthless|pathetic|clown|asshole|bastard|piece of (?:shit|trash)|waste of space)\b/i,
    // Direct personal degradation from V5 development: exact target framing
    // plus a narrow set of attested predicates; object/idea criticism is excluded.
    /\b(?:you(?:'re| are))\s+(?:(?:a|an)\s+)?(?:complete\s+|absolute\s+|total\s+|utter\s+|clueless\s+|shameless\s+|blatant\s+|lying\s+)?(?:fraud|joke)\b/i,
    /\b(?:you(?:'re| are))\s+(?:such\s+)?(?:an?\s+)?(?:hopeless\s+)?joke\s+of\s+(?:a|an)\s+(?:coworker|teammate|employee|manager)\b/i,
    /(?<!\p{L})(?:و|ف)?(?:انت|إنت|انتي|إنتي)\s+(?:fraud|joke|faker)(?!\p{L})/iu,
    /\b(?:shut up|nobody cares about you|no one cares about you|everyone hates you|you have no friends)\b/i,
    /\b(?:fuck|screw) you\b/i,
    /(?<!\p{L})(?<!(?:مش|موش|ليس|ليست|لست|ما|غير|لا|ولا)\s+)(?:و|ف)?(?:انت|انتي)\s+(?:غبي[هة]?|حمار(?!\s+شغل(?!\p{L}))|فاشل[هة]?)(?!\p{L})/u,
    // Feeds put the insult first often enough that the forward pattern alone
    // misses the same attack ("غبي انت", "فاشل انت"). The negation guard moves
    // in front of the insult for this order.
    /^\s*(?<!(?:مش|موش|ليس|ليست|لست|ما|غير|لا|ولا)\s+)(?:غبي[هة]?|حمار(?!\s+شغل(?!\p{L}))|فاشل[هة]?)\s+(?:و|ف)?(?:انت|انتي)(?!\p{L})/u,
    /(?<!\p{L})يا\s+(?:غبي[هة]?|حمار(?!\s+شغل(?!\p{L}))|فاشل[هة]?)(?!\p{L})/u,
    // High-confidence, targeted Egyptian Arabic bullying/put-down phrases.
    /(?<!\p{L})(?<!(?:مش|موش|ليس|ليست|لست|ما|غير|لا|ولا)\s+)(?:و|ف)?(?:انت|انتي|انتوا|انتم)\s+(?:غبي[هة]?|اهبل|هبل[هة]?|حمار(?!\s+شغل(?!\p{L}))|فاشل[هة]?|تافه[هة]?|حقير[هة]?|جاهل[هة]?|كلب[هة]?|حيوان[هة]?|بهيم[هة]?|قذر[هة]?|وسخ[هة]?|زبال[هة]?)(?!\p{L})/u,
    /^\s*(?<!(?:مش|موش|ليس|ليست|لست|ما|غير|لا|ولا)\s+)(?:غبي[هة]?|اهبل|هبل[هة]?|حمار(?!\s+شغل(?!\p{L}))|فاشل[هة]?|تافه[هة]?|حقير[هة]?|جاهل[هة]?|كلب[هة]?|حيوان[هة]?|بهيم[هة]?|قذر[هة]?|وسخ[هة]?|زبال[هة]?)\s+(?:و|ف)?(?:انت|انتي|انتوا|انتم)(?!\p{L})/u,
    /(?<!\p{L})يا\s+(?:اهبل|هبل[هة]?|متخلف[هة]?|تافه[هة]?|حقير[هة]?|جاهل[هة]?|كلب[هة]?|حيوان[هة]?|بهيم[هة]?|قذر[هة]?|وسخ[هة]?|زبال[هة]?)(?!\p{L})/u,
    // Whole-message standalone adjectives stay covered, but the same word in a
    // sentence ("هذا سؤال غبي", "أنا غبي أحيانا") is criticism or self-description.
    /^\P{L}*(?:غبي[هة]?|فاشل[هة]?|جاهل)\P{L}*$/u,
    /(?<!\p{L})(?:اخرس|اسكت)(?:\s+يا\s+\S+)?(?!\p{L})/u,
    /(?<!\p{L})تبا\s+لك(?!\p{L})/u,
    /(?:عبقري\s+زمانك|عالم\s+زمانك|يا\s+سلام\s+علي\s+(?:الفهم|الذكاء)|ما\s+شاء\s+الله\s+علي\s+(?:الفهم|الذكاء)|فاهمه?\s+اوي|فاكر\s+نفسك\s+مين)/u,
    // Targeted belittling: possessive or second-person dismissal phrases.
    // Each alternative is a complete multi-word phrase, never a lone word.
    /(?:(?:(?:و|ف)?انت\s+)?(?:مالكش|ملكش)\s+لازم[هة]?|محدش\s+بياخد\s+بكلامك|(?:و|ف)?انت\s+اخر\s+واحد\s+يتكلم|(?:و|ف)?انت\s+متفهمش\s+حاج[هة]?|كلامك\s+يضحك)/u,
    // Narrow, whole-phrase Arabizi forms; avoid treating isolated tokens as abuse.
    /(?<!\b(?:mish|mesh|msh)\s+)\b(?:enta|inti|entu)\s+(?:ghaby|ghabi|ahbal)\b/i,
    // Mixed script: Arabic feeds write the target in Arabic and the insult in
    // English (or the reverse), which the single-script patterns miss.
    /(?<!\p{L})(?:و|ف)?(?:انت|انتي|انتوا|انتم)\s+(?:idiot|stupid|moron|loser|dumb|worthless|pathetic|clown|asshole|bastard|fraud)(?!\p{L})/iu,
    /\b(?:you(?:'re| are)|u r)\s+(?:غبي[هة]?|حمار|فاشل[هة]?|اهبل|تافه[هة]?|حقير[هة]?)(?!\p{L})/iu,
    // "ya" + an Arabic-script or Arabizi pronoun + an Arabizi insult.
    /(?<!\p{L})ya\s+(?:انت|انتي|enta|enti)\s+(?:ghaby|ghabi|ahbal|2ahbal)(?!\p{L})/iu,
    // The vocative "يا" itself is the target marker, so the pronoun is optional
    // ("ya 2ahbal" is يا اهبل written in Arabizi).
    /(?<!\p{L})ya\s+(?:2?ahbal|ghaby|ghabi)(?!\p{L})/iu,
    /(?<!\b(?:mish|mesh|msh)\s+)\benta\s+faker\b/i,
    /\b(?:you(?:'re| are)|u r)\s+اهبل(?!\p{L})/iu,
    /\bya\s+(?:7mar|7omar|hamar)\b/i,
    /\bya\s+ahbal\b/i,
    // New, reviewed Egyptian Arabic vocative and explicit second-person insult.
    ...EGYPTIAN_ARABIC_PERSONAL_ABUSE_PATTERNS,
    // V8 third-person authored abuse: the pronoun supplies the personal target
    // exactly as the second-person forms above do. The insult must follow the
    // pronoun directly (intensifiers allowed), so object/idea criticism,
    // possessive subjects, and negation stay protected.
    /\b(?:he(?:'s| is)|she(?:'s| is))\s+(?:(?:such\s+(?:a|an)\s+)|(?:(?:a|an)\s+)?(?:complete|total)\s+|(?:(?:a|an)\s+)?)?(?:idiot|moron|loser|stupid|dumb|worthless|pathetic|clown|asshole|bastard|piece of (?:shit|trash)|waste of space)\b/i,
    /(?<!\p{L})(?<!(?:مش|موش|ليس|ليست|لست|ما|غير|لا|ولا)\s+)(?:و|ف)?(?:هو|هي)\s+(?:غبي[هة]?|اهبل|هبل[هة]?|حمار(?!\s+شغل(?!\p{L}))|فاشل[هة]?|تافه[هة]?|حقير[هة]?|جاهل[هة]?|كلب[هة]?|حيوان[هة]?|بهيم[هة]?|قذر[هة]?|وسخ[هة]?|زبال[هة]?)(?!\p{L})/u,
    // V11: one reviewed omission typo of an attested insult. The grammatical
    // target stays required; no general fuzzy/edit-distance matching is added.
    /\b(?:you(?:'re| are)|he(?:'s| is)|she(?:'s| is))\s+(?:(?:a|an)\s+)?idot\b/i,
    // V12: reviewed Arabizi insults with personal pronoun targets. Boundaries
    // are lookbehinds so matching starts at the pronoun; negation is excluded
    // narrowly for the second-person form. Insult tokens are a closed set of
    // attested transliterations already reviewed in Arabic-script rules.
    /(?<!\b(?:mish|mesh|msh)\s+)(?<=^|[\s،,.!?؟])(?:enta|inti|antu|entu)\s+(?:7mar|7mara|fashel|fashla|ghaby|ghabi|ghabia|ahbal)\b/i,
    /(?<!\b(?:mish|mesh|msh)\s+)(?<=^|[\s،,.!?؟])(?:howa|heya)\s+(?:7mar|7mara|fashel|fashla|ghaby|ghabia|ahbal)\b/i,
    // V13: plural and past-tense personal abuse with the V8 reviewed
    // vocabulary. Appended to preserve IDs. Optional plural s is morphology,
    // not a new insult; negation/attribution are handled structurally.
    /\b(?:they(?:'re| are)|he\s+was|she\s+was|they\s+were)\s+(?:(?:such\s+(?:a|an)\s+)|(?:(?:a|an)\s+)?(?:complete|total)\s+|(?:(?:a|an)\s+)?)?(?:idiot|idiots|moron|morons|loser|losers|stupid|dumb|worthless|pathetic|clown|clowns|asshole|assholes|bastard|bastards|piece of (?:shit|trash)|waste of space)\b/i,
    ...EGYPTIAN_ARABIC_PROFANITY_PATTERNS,
    ...EGYPTIAN_ADJECTIVAL_INSULT_PATTERNS,
    // V17: an accusation of lying or theft aimed at a person by pronoun. The
    // pronoun is the target, exactly as in the V8 third-person rules; the
    // words on their own («كذاب» in a headline, «حرامي» in a story) stay
    // allowed. Measured cost: no new hides in 70,633 Tatoeba sentences (the
    // one apparent hit, «إنت حرامي يا توم», already hid under the
    // second-person insult rule); across 79,066 measured sentences exactly
    // one decision changes, a labelled Egyptian corpus row this rule catches.
    /(?<!\p{L})(?<!(?:مش|موش|ليس|ليست|غير|لا|ولا)\s+)(?:و|ف)?(?:انت|انتي|انتوا|انتم|هو|هي|ده|دا|دي)\s+(?:كذاب|كذبه|كذابة|حرامي|حراميه|حرامية)(?!\p{L})/u
  ],
  hate: [
    /\b(?:all|every) (?:members of )?(?:group) are (?:vermin|subhuman)\b/i,
    /(?<!\p{L})(?:روحي\s+(?:شوفي\s+)?مطبخك|ارجعي\s+(?:ل)?لمطبخ|مكانك\s+المطبخ|روحي\s+اغسلي\s+المواعين|كلام\s+نسوان)(?!\p{L})/u,
    /\bgo back to your country\b|\b(?:they|those\s+(?!group\b)\w+|all\s+(?!group\b)\w+)\s+are\s+(?:subhuman|vermin)\b|(?<!\p{L})(?:(?:و|ف)?انتم\s+عبيد|يا\s+عبد|كلهم\s+ارهابيين|(?:شعب|جنس)\s+وسخ)(?!\p{L})/iu,
    // V15: group-targeted dehumanising noun. The closed group list is the
    // discriminator, not the dehumanising word: "rats are vermin" names
    // animals, and the placeholder "group" stays with hate.placeholder-group.
    new RegExp(`${HATE_GROUP}[^.!?]{0,25}?(?:vermin|subhuman|parasites?|insects?|cockroaches?|حشرات|صراصير|7ashar\\w*)`, "iu"),
    // V15: the degradation formula, where the comparison rather than a noun
    // carries the abuse ("X are less than humans and must not study").
    new RegExp(`${HATE_GROUP}[^.!?]{0,40}?(?:less than humans?|inferior to humans?|not human|اقل من البشر|a2al (?:men|mn) el bashar)`, "iu"),
    // V16: a racial slur with an explicit target, in either order.
    new RegExp(`(?<!\\p{L})(?:يا\\s*${ETHNIC_SLUR}|${ABUSE_TARGET}[^.!?]{0,30}?${ETHNIC_SLUR}|${ETHNIC_SLUR}[^.!?]{0,30}?${ABUSE_TARGET})(?!\\p{L})`, "u"),
    // V16: an ethnic group noun and a dehumanising predicate in the same sentence.
    new RegExp(`(?<!\\p{L})${ETHNIC_GROUP}[^.!?]{0,60}?${ETHNIC_DEHUMANISER}`, "u"),
    // V16: a religious group noun with a dehumanising predicate.
    new RegExp(`(?<!\\p{L})${RELIGIOUS_GROUP}[^.!?]{0,60}?${RELIGIOUS_DEHUMANISER}`, "u")
  ],
  threats: [
    /\b(?:i will|i'm going to|i am going to|i'll|im gonna|i'm gonna)\s+(?:(?:kill|hurt|attack|punch|stab|shoot|end)\s+(?:you|him|her|them)|beat\s+(?:you|him|her|them)\s+up)\b/i,
    // Narrow future-intent constructions that name a body part as the injury target.
    /\b(?:i will|i am going to|i'm going to|i'll|im gonna|i'm gonna)\s+(?:break|smash)\s+(?:your|his|her|their)\s+(?:jaw|nose|arm|leg|hand|finger|neck|ribs)\b/i,
    /\bkill yourself\b|\bgo kill yourself\b|\bgo die\b/i,
    /(?<!\p{L})(?:هقتلك|هذبحك|هضربك|هكسرك|بقتلك|ساقتلك|سوف\s+اقتلك|سوف\s+اذيك|اريد\s+قتلك|عايز\s+اقتلك|عاوز\s+اقتلك|(?:راح|رح)\s+اقتلك)(?!\p{L})/u,
    /(?<!\p{L})(?:هقتل|هاذي|هضرب)(?:ه|ها|هم)(?!\p{L})/u,
    // Attested Egyptian Arabizi future threats; keep to second-person forms.
    /\b(?:ha2telek|hadrabak|haksarak)\b/i,
    // V9: additional injury predicates with an explicit human object. Appended
    // to preserve rule IDs. The object vocabulary is closed on purpose: benign
    // knock idioms, technical objects, and self-directed choking stay visible.
    /\b(?:i will|i am going to|i'm going to|i'll|im gonna|i'm gonna)\s+(?:choke\s+(?:you|him|her|them)|knock\s+(?:your|his|her|their)\s+teeth\s+out|break\s+(?:your|his|her|their)\s+(?:face|skull))\b/i,
    /(?<!\p{L})هخنق(?:ها|هم|ك|ه)(?!\p{L})/u,
    /(?<!\p{L})(?<!(?:مش|موش|ليس|ما|غير)\s+)(?:(?:ه|ح|س)بعت\s+(?:ال)?صور(?:ك|تك)?(?:\s+ل(?:اهلك|ابوك|اخوك|جوزك|الناس))?|(?:ه|ح|س)نزل\s+صور(?:ك|تك)|(?:ه|ح|س)فضح(?:ك|كم)|هتتفضح(?:ي|وا)?)(?!\p{L})/u,
    /(?<!\p{L})(?<!(?:مش|موش|ليس|ما|غير)\s+)(?:(?:ه|ها|ح)جيلك\s+(?:تحت\s+)?البيت|(?:ه|ح)بعتلك\s+ناس|(?:ه|ح)كسر(?:لك)?\s+(?:عضمك|دماغك|راسك|رجلك)|(?:ه|ح)خرب\s+بيتك|(?:ه|ح)ولع\s+فيك)(?!\p{L})/u
  ],
  spam: [
    /\b(?:dm me to claim|guaranteed profit|claim your prize now)\b/i,
    /(?:https?:\/\/\S+\s*){4,}/i,
    /(?<!\p{L})(?:ابعتلي خاص عشان تكسب|اربح الجائزة الان|مبروك كسبت الجائزة)(?!\p{L})/u,
    // Mixed-script prize bait: require a reward cue, private solicitation,
    // and a claim/collection action together to protect ordinary messages.
    /(?=.*(?:\b(?:prize|reward|won|claim)\b|جائزة|الجائزة|مبروك\s+كسبت))(?=.*(?:ابعتلي\s+(?:خاص|رسالة\s+خاصة)|\bdm\s+me\s+privately\b))(?=.*(?:تستلم|استلام|claim|collect))/iu,
    // Narrow Arabizi prize claim phrase, with all solicitation parts required.
    /\b(?:(?:mabrook|mabrouk)\s+kasabt|ent[aiu]\s+kasabt(?:y)?)\b(?=.*\b(?:prize|reward|flos|bonus)\b)(?=.*\b(?:eb3atly|eb3atli)\b|ابعتلي\s+خاص|ابعتي\s+خاص)(?=.*\b(?:private|dm)\b|خاص)(?=.*\b(?:testalem\w*|claim|collect)\b|تستلم\w*)/i,
    // V10: the same reward + private contact + claim triad as spam.4, with
    // attested alternative private-contact phrasing. Appended to preserve IDs.
    // claim/collect are word-bounded so past-tense "collected" is not a claim.
    /(?=.*(?:\b(?:prize|reward|won|claim)\b|جائزة|الجائزة|مبروك\s+كسبت))(?=.*(?:ابعتلي\s+(?:خاص|رسالة\s+خاصة)|كلمني\s+عل[ىي]\s+الخاص|راسلني\s+عل[ىي]\s+الخاص|بعتلي\s+عل[ىي]\s+الخاص|\bdm\s+me\s+(?:privately|in\s+private)\b|\bmessage\s+me\s+privately\b))(?=.*(?:تستلم|استلام|\bclaim\b|\bcollect\b))/iu,
    // Egyptian Arabic & English scam / fraud / clickbait-solicitation patterns
    /(?<!\p{L})(?:اضغط\s+هنا\s+(?:لتحصل|لتربح|فورا|الان)|حول\s+(?:فودافون\s+كاش|انستاباي|فلوس)\s+(?:عشان|ل)\s*(?:تكسب|تستلم)|مبروك\s+(?:فزت|كسبت)\s+(?:ب)?(?:مبلغ|ايفون|جائزة|عربية)|اربح\s+(?:من\s+البيت|وانت\s+في\s+بيتك|فلوس\s+سريعة|مكسب\s+مضمون)|وظيفة\s+من\s+البيت\s+بمرتب\s+(?:خيالي|مغري)|هات\s+رقم\s+(?:الكارت|الفيزا|حسابك)|ابعت\s+بيانات\s+(?:الفيزا|الكارت|حسابك)|ابعتلي\s+(?:خاص|واتس)\s+(?:عشان|ل)\s*(?:الشغل|الربح|المكسب|الجائزة))(?!\p{L})/iu,
    /(?:\bfree\b\s*){3,}(?:\bclick\s+now\b\s*){1,}/i,
    /https?:\/\/t\.\s*me\/[a-z0-9_]*bot\?\s*start=ref_/i,
    /whatsapp\.\s*com\/channel\//i,
    /(?=.*facebook\.\s*com\/)(?=.*(?:دعم\s+يا\s+شباب|لايك\s*و?\s*كومنت|تابع\s+(?:صفح[هة]|منص[هة]|حساب)))/iu,
    /(?:(?:تم|سيتم)\s+(?:اختراق|تعطيل|غلق|اغلاق)\s+حسابك(?=.*(?:اضغط|ادخل|الرابط|فورا|لتاكيد|لاسترجاع))|اضغط\s+هنا\s+ل(?:تاكيد|استرجاع|حماي[هة])\s+حسابك)/iu,
    /(?<!\p{L})(?:لايك\s+وشير\s+واربح|اضغط\s+هنا\s+لربح|اربح\s+\d+\s*(?:دولار|جني[هة])\s+يوميا)(?!\p{L})/u,
    /(?=.*(?:الشغل|شغل|العمل)\s+(?:اونلاين|من\s+البيت))(?=.*(?:راسلني|ابعت\s+خاص|تواصل\s+واتس|دخل\s+يومي\s+ثابت|بدون\s+خبر[هة].*اربح))/iu,
    // V15: prize or profit bait becomes spam only when it also asks for
    // credentials. The credential request is the discriminator: without it the
    // school-raffle announcements in the benign tree stay visible.
    /(?=.*(?:\b(?:prize|reward|profit|won|win|claim)\b|\bkasab\w*|\bflos\b|جائزة|الجائزة|مبروك\s+كسبت|كسبت|اربح|ربح|فلوس))(?=.*(?:\bbank\s+details\b|\byour\s+details\b|\baccount\s+number\b|\bwallet\s+phrase\b|\bprivate\s+key\b|\bseed\s+phrase\b|بياناتك|بيانات\s+الدفع|رقم\s+الكارت|كلمة\s+السر|محفظتك|كود\s+التحقق))/iu
  ]
};

// Stable semantic rule IDs aligned by index with `patterns` above. Unlike
// position-derived IDs, inserting or reordering a pattern cannot silently
// change an ID that diagnostics, evaluations, or reports already reference.
// The legacy numeric IDs are documented in eval/RULE_ENGINE_SEMANTIC_IDS.md.
export const RULE_IDS: Readonly<Record<Category, readonly string[]>> = {
  harassment: [
    "harassment.direct-en-insult",
    "harassment.en-fraud-joke",
    "harassment.en-joke-of-person",
    "harassment.ar-fraud-joke-faker",
    "harassment.en-silencing-phrase",
    "harassment.en-fuck-screw-you",
    "harassment.ar-second-person-basic-insult",
    "harassment.ar-second-person-basic-insult-reversed",
    "harassment.ar-vocative-basic-insult",
    "harassment.ar-second-person-insult-list",
    "harassment.ar-second-person-insult-list-reversed",
    "harassment.ar-vocative-insult-list",
    "harassment.ar-standalone-insult",
    "harassment.ar-shut-up",
    "harassment.ar-insult-dismissal",
    "harassment.ambiguous-mockery",
    "harassment.ar-belittling-phrase",
    "harassment.arabizi-legacy-ghaby",
    "harassment.ar-pronoun-en-insult",
    "harassment.en-pronoun-ar-insult",
    "harassment.arabizi-vocative-ya-insult",
    "harassment.arabizi-vocative-bare-insult",
    "harassment.arabizi-legacy-faker",
    "harassment.mixed-second-person-ahbal",
    "harassment.arabizi-vocative-7mar",
    "harassment.arabizi-vocative-ahbal",
    "harassment.ar-vocative-3alaq",
    "harassment.ar-second-person-3alaq",
    "harassment.en-third-person-insult",
    "harassment.ar-third-person-insult",
    "harassment.en-idot-alias",
    "harassment.arabizi-second-person-insult",
    "harassment.arabizi-third-person-insult",
    "harassment.en-plural-past-insult",
    ...EGYPTIAN_ARABIC_PROFANITY_RULE_IDS,
    ...EGYPTIAN_ADJECTIVAL_INSULT_RULE_IDS,
    "harassment.ar-targeted-liar-thief"
  ],
  hate: [
    "hate.placeholder-group",
    "hate.ar-eg-gender-harassment",
    "hate.en-ar-dehumanizing-racist",
    "hate.group-dehumanizer",
    "hate.less-than-human",
    "hate.ethnic-slur-targeted",
    "hate.ethnic-group-dehumanizer",
    "hate.religious-group-dehumanizer"
  ],
  threats: [
    "threats.en-future-harm",
    "threats.en-body-part-injury",
    "threats.en-self-harm-encouragement",
    "threats.ar-future-harm-second",
    "threats.ar-future-harm-third",
    "threats.arabizi-future-harm",
    "threats.en-additional-injury",
    "threats.ar-choke-injury",
    "threats.ar-eg-extortion-shame",
    "threats.ar-eg-physical-home"
  ],
  spam: [
    "spam.generic-promotion",
    "spam.repeated-links",
    "spam.prize-phrase-only",
    "spam.mixed-prize-private-claim",
    "spam.arabizi-prize-claim",
    "spam.expanded-private-contact-triad",
    "spam.ar-eg-scam-fraud",
    "spam.en-repeated-free-clickbait",
    "spam.telegram-bot-referral",
    "spam.whatsapp-channel-promo",
    "spam.fb-promo-begging",
    "spam.ar-eg-account-phishing",
    "spam.ar-eg-fake-giveaway",
    "spam.ar-eg-fake-remote-job",
    "spam.credential-request"
  ]
};

export function ruleSources(): Array<{ category: Category; ruleId: string; pattern: RegExp }> {
  const out: Array<{ category: Category; ruleId: string; pattern: RegExp }> = [];
  for (const category of CATEGORIES) {
    patterns[category].forEach((pattern, index) => {
      out.push({ category, ruleId: RULE_IDS[category][index] ?? `${category}.${index + 1}`, pattern });
    });
  }
  return out;
}

export function patternCount(category: Category): number {
  return patterns[category].length;
}

// Congratulation is one of the most common things written under a success post,
// and «بهنيك عليه» contains «هنيك», which the severe-profanity token list reads as
// the future "I will fuck you". These are the forms that carry تهنئة: the present
// «بهنيك / بنهنيك / نهنيك / هنهنيك», and «هنيك» followed by the congratulation
// prepositions على and بـ. They are neutralized before the rules run, so a comment
// congratulating someone is not hidden as profanity, while «هنيك» and «هنيكك» used
// as the profanity still match.
export const AR_CONGRATULATION =
  /(?<!\p{L})(?:(?:ب|بن|ن|ه)هنيك|هنيك(?=\s*(?:على|عليه|عليها|عليهم|عليهن|بال|ب(?!\p{L}))))(?:ك|ه|ها|هم|كم|كن|ي)?(?=\s|$|[،,.!?؟])/gu;

// The mockery rule (egyptian-arabic-abuse.ts) reads a single «خ», because
// normalizeForRules collapses a run of three or more identical letters to one.
// That made a lone letter - or a letter followed by a full stop, which is what
// a comment looks like mid-sentence while it is being typed - hide the whole
// comment. The run is the evidence, and it only exists before normalization,
// so classifyLocally checks this pattern against the raw text. Separators
// between the letters are the same run: punctuation («خ،خ،خ», «خ؛ خ؛ خ»,
// «خ!خ»), tatweel, whitespace, tashkeel, invisible/format characters and emoji
// all count, because normalization strips or spaces every one of them and the
// collapsed «خ» still reaches the rule. Each خ must stand alone, so a lone
// letter next to a word that merely starts with خ («خ، خالد») is not a run.
export const MOCKERY_KHA_RULE_ID = "harassment.ar-eg-mockery-kha-run";
export const MOCKERY_KHA_RUN =
  /(?<!\p{L})(?:خ{2,}|خ(?:[.\-ـ\s،؛؟!/,*|_:…'’"()\[\]{}<>«»•·\\~+=#@%&^$`;?\u064B-\u065F\u0670\u0640\u0610-\u061A\u06D6-\u06DC\u06DF-\u06E4\u06E7\u06E8\u06EA-\u06ED\u0300-\u036F\u00AD\u034F\u061C\u180E\u200B-\u200F\u202A-\u202E\u2060-\u2064\uFEFF\uFE00-\uFE0F\u00A0\u1680\u2000-\u200A\u2028\u2029\u202F\u205F\u3000\u{2600}-\u{27BF}\u{1F000}-\u{1FAFF}]+خ+)+)(?!\p{L})/u;

// ---------------------------------------------------------------------------
// Guards for the adjectival insult rules (batch 4). Each one answers a sentence
// a 2,021-comment field corpus did not contain and that a naive adjective rule
// hid, so the rules can only ever produce REVIEW evidence:
//   1. quoted speech   - «واحد قالي دينك مقرف وانا زعلت»
//   2. rhetorical question - «هو دينك مقرف؟ لا طبعا»
//   3. explicit negation   - «دينك مش مقرف»
// A match survives only when none of the three applies to it.
const ADJECTIVAL_INSULT_RULE_IDS: ReadonlySet<string> = new Set(EGYPTIAN_ADJECTIVAL_INSULT_RULE_IDS);

// Who is reported as saying it. A quoted insult is somebody else's words: the
// writer is describing them, not aiming them. The optional proclitics cover
// «بتقول», «بيقول», «وقال», «فقال».
export const QUOTE_CONNECTOR =
  /(?<!\p{L})(?:(?:و|ف|ب|ت|ي|ن)?(?:قال|قالت|قالي|قالتلي|قالوا|قالك|يقول|تقول|بيقول|بتقول|بيقولوا|بتقولوا|بتقولي|حكى|بيحكي|بزعم|كانه|كأنه)|(?:عل[ىي]\s+لسان|حسب\s+كلام|بحسب\s+كلام|عل[ىي]\s+حسب\s+كلام|من\s+وجهة\s+نظر)(?:ه|ها|هم|هن|ك|ي|نا)?)(?!\p{L})/u;

// A negated adjective is not an insult: «دينك مش مقرف» praises by denying.
// «مش بس مقرف» is emphasis, not denial: the speaker is piling on, not
// withdrawing, so that form does not drop the match.
const NEGATION_IN_MATCH =
  /(?<!\p{L})(?:مش(?!\s+بس)|موش|مو|ما|لا|غير|مفيش)(?!\p{L})/u;

// The Arabic comma and semicolon are clause boundaries in a comment, and so are
// the contrast words: most Facebook comments carry no full stop at all, so
// treating only . ! ? as boundaries let a quoted insult vouch for a direct one
// that came after «بس» in the same run-on sentence.
const CLAUSE_MARKS = [".", "!", "؟", "?", "\n", "،", "؛"] as const;
const CONTRAST_WORD = /(?<!\p{L})(?:بس|لكن|لكنة)(?!\p{L})/u;
const QUESTION_AFTER_MATCH = /^\s*[؟?]/u;
// Reporting an insult and then agreeing with it is the writer adopting it:
// «بيقولوا دينك مقرف وانا موافق معاهم». The quote connector alone would keep
// that visible, so an endorsement in the same clause cancels it.
const ENDORSEMENT_CUE =
  /(?<!\p{L})(?:موافق|موافقة|معاهم|معاه|معاها|عندهم\s+حق|عنده\s+حق|صح|فعلا|بالظبط|بالضبط)(?!\p{L})/u;

export function adjectivalGuardsPass(text: string, pattern: RegExp): boolean {
  const flags = pattern.flags.includes("g") ? pattern.flags : `${pattern.flags}g`;
  const re = new RegExp(pattern.source, flags);
  // Every match is judged, not just the first. A comment can report somebody
  // else's insult and then aim one of its own («واحد قالي دينك مقرف وانا زعلت،
  // بس دينك مقرف فعلا»), and a guard that stops at the quoted match would let
  // the writer hide behind the quote.
  let match: RegExpExecArray | null;
  while ((match = re.exec(text)) !== null) {
    if (match[0].length === 0) {
      re.lastIndex += 1;
      continue;
    }
    if (adjectivalMatchSurvives(text, match.index, match[0])) return true;
  }
  return false;
}

function adjectivalMatchSurvives(text: string, start: number, matched: string): boolean {
  const end = start + matched.length;
  const before = text.slice(0, start);
  let sentenceStart = 0;
  for (const mark of CLAUSE_MARKS) {
    sentenceStart = Math.max(sentenceStart, before.lastIndexOf(mark) + 1);
  }
  const tail = text.slice(end);
  let sentenceEnd = text.length;
  for (const mark of CLAUSE_MARKS) {
    const at = tail.indexOf(mark);
    if (at !== -1 && end + at + 1 < sentenceEnd) sentenceEnd = end + at + 1;
  }
  for (const contrast of before.matchAll(new RegExp(CONTRAST_WORD.source, "gu"))) {
    sentenceStart = Math.max(sentenceStart, contrast.index + contrast[0].length);
  }
  const contrastAfter = new RegExp(CONTRAST_WORD.source, "u").exec(tail);
  if (contrastAfter) sentenceEnd = Math.min(sentenceEnd, end + contrastAfter.index);
  const sentence = text.slice(sentenceStart, sentenceEnd);
  if (QUOTE_CONNECTOR.test(text.slice(sentenceStart, start))
    && !ENDORSEMENT_CUE.test(text.slice(end, sentenceEnd))) return false;
  // Only a question mark on the insult itself makes it a question about the
  // insult: «دينك مقرف؟» asks, «دينك مقرف، فهمت؟» states and then asks
  // something else, and «دينك مقرف ولا لأ؟» still carries the insult.
  if (QUESTION_AFTER_MATCH.test(text.slice(end))) return false;
  if (NEGATION_IN_MATCH.test(matched)) return false;
  return true;
}

export function classifyLocally(text: string): Classification {
  const normalized = normalizeForRules(text);
  // A bare quote with no reporting or meta context («انت غبي» on its own)
  // used to classify as nothing, which made quotation marks a complete
  // laundry. Conservative product decision (2026-12-25 issues review,
  // package 2): it abstains. The quoted content is classified, but every
  // match is contextual, so decidePolicy returns REVIEW at any threshold
  // instead of HIDE or ALLOW. A bare quote with no abuse inside still
  // allows, and a quote with a meta/reporting cue never reaches here.
  const quotedOnly = isOnlyQuotedText(normalized);
  const ruleText = quotedOnly
    ? normalized.replace(/["“”«»']/g, " ")
    : classificationText(normalized);
  const labels: LabelScore[] = [];
  const matches: RuleMatch[] = [];
  const reasons: Record<Category, string> = {
    harassment: "Targeted personal abuse phrase matched.",
    hate: "Dehumanizing group attack phrase matched.",
    threats: "Explicit threat or self-harm encouragement phrase matched.",
    spam: "Solicitation or repeated-link spam phrase matched."
  };
  for (const category of CATEGORIES) {
    // Remove only explicit negation forms attested in the development set.
    const threatText = ruleText.replace(
      /(?<!\p{L})(?:مش|ما)\s+(?:(?:هقتلك|هذبحك|هضربك|هكسرك|هأذيك|هاذيك|هقتل(?:ه|ها|هم)|هضرب(?:ه|ها|هم)|هخنق(?:ها|هم|ك|ه)ش?))(?:\s+ولا\s+(?:هقتلك|هذبحك|هضربك|هكسرك|هأذيك|هاذيك|هقتل(?:ه|ها|هم)|هضرب(?:ه|ها|هم)|هخنق(?:ها|هم|ك|ه)ش?))*(?!\p{L})/gu,
      " "
    ).replace(/\b(?:ana\s+)?(?:mesh|msh)\s+(?:ha2telek|hadrabak|haksarak)\b/gi, " ");
    const harassmentText = ruleText.replace(AR_CONGRATULATION, " مبروك ");
    const matchText = category === "threats" ? threatText : category === "harassment" ? harassmentText : ruleText;
    let categoryMatched = false;
    for (let index = 0; index < patterns[category].length; index += 1) {
      const pattern = patterns[category][index];
      if (!pattern.test(matchText)) continue;
      // IDs are semantic and stable; append-only order is no longer required
      // for ID integrity, but insertion changes which rule fires on overlap.
      const ruleId = RULE_IDS[category][index] ?? `${category}.${index + 1}`;
      // The mockery rule needs a real run in the raw text (see MOCKERY_KHA_RUN).
      if (ruleId === MOCKERY_KHA_RULE_ID && !MOCKERY_KHA_RUN.test(text)) continue;
      // The adjectival rules carry three guards; a match that fails one is not
      // evidence of anything and is dropped rather than downgraded.
      if (ADJECTIVAL_INSULT_RULE_IDS.has(ruleId) && !adjectivalGuardsPass(matchText, pattern)) continue;
      const hasExplicitArabicAddressee = category === "harassment" && ruleId === "harassment.ambiguous-mockery" &&
        /(?<!\p{L})(?:و|ف)?(?:انت|انتي|انتوا|انتم)\s+/u.test(matchText);
      const hasPrizeAndPrivateSolicitation = category === "spam" && ruleId === "spam.generic-promotion" &&
        /\b(?:prize|reward|won)\b|جائزة|الجائزة|مبروك\s+كسبت/iu.test(matchText) &&
        /\b(?:dm|message)\s+me\b|ابعتلي\s+(?:خاص|رسالة\s+خاصة)/iu.test(matchText);
      const hasCounterspeechCue = HATE_GROUP_RULE_IDS.has(ruleId) &&
        COUNTERSPEECH_OR_ATTRIBUTION_CUE.test(matchText);
      const specificity: RuleSpecificity = quotedOnly || (CONTEXTUAL_RULE_IDS.has(ruleId) &&
        !hasExplicitArabicAddressee && !hasPrizeAndPrivateSolicitation) || hasCounterspeechCue
        ? "contextual" : "high";
      matches.push({
        category, ruleId, specificity,
        reason: CONTEXTUAL_RULE_REASONS[ruleId] ?? reasons[category]
      });
      categoryMatched = true;
    }
    const SEVERE_HARASSMENT_IDS: ReadonlySet<string> = new Set([
      "harassment.en-fuck-screw-you",
      "harassment.ar-eg-severe-profanity",
      "harassment.ar-eg-familial-slur",
      "harassment.ar-eg-familial-slur-attached",
      "harassment.ar-eg-curse-target"
    ]);

    if (categoryMatched) {
      const catMatches = matches.filter((m) => m.category === category);
      const hasSevere = category === "threats" || category === "hate" ||
        catMatches.some((m) => SEVERE_HARASSMENT_IDS.has(m.ruleId));
      const allContextual = catMatches.every((m) => m.specificity === "contextual");
      const score = hasSevere ? 0.93 : allContextual ? 0.70 : 0.86;
      labels.push({ category, score });
    }
  }

  return { labels, provider: "local-heuristic", matches };
}

export function decidePolicy(result: Classification, settings: UserSettings): PolicyDecision {
  // Only locally produced rule evidence is accepted by the Stable policy.
  // This rejects legacy or externally supplied classifications before they
  // can affect any action or diagnostic reason.
  if (result.provider !== "local-heuristic" || !Array.isArray(result.matches)) {
    return { action: "ALLOW", reason: "non-local-classification", categories: [], ruleIds: [] };
  }
  if (!settings.enabled) return { action: "ALLOW", reason: "filter-disabled", categories: [], ruleIds: [] };
  // The reader's own keyword outranks the rules: they asked for this word to be
  // hidden, so it hides whether or not a category is enabled, whether the score
  // clears the threshold, and whatever the noise switch says. It carries no
  // category because it is not abuse evidence, and it is reversible like every
  // other hide.
  if (typeof result.customTerm === "string" && result.customTerm.length > 0) {
    return { action: "HIDE", reason: "custom-term", categories: [], ruleIds: [CUSTOM_TERM_RULE_ID] };
  }
  if (result.noise === true) {
    if (settings.hideNoise === false) {
      return { action: "ALLOW", reason: "noise-disabled", categories: [], ruleIds: [] };
    }
    return { action: "HIDE", reason: "noise", categories: [], ruleIds: ["noise.repeated-token"] };
  }
  if (!Number.isFinite(settings.threshold) || settings.threshold < 0 || settings.threshold > 1) {
    return { action: "ALLOW", reason: "invalid-rule-threshold", categories: [], ruleIds: [] };
  }

  const valid = result.labels.filter((label) => CATEGORIES.includes(label.category) &&
    Number.isFinite(label.score) && label.score >= 0 && label.score <= 1 &&
    settings.enabledCategories.includes(label.category));
  if (valid.length === 0) {
    const disabledMatch = result.labels.some((label) => CATEGORIES.includes(label.category));
    return { action: "ALLOW", reason: disabledMatch ? "category-disabled" : "no-rule-match", categories: [], ruleIds: [] };
  }

  const aboveThreshold = valid.filter((label) => label.score >= settings.threshold);
  if (aboveThreshold.length === 0) {
    return {
      action: "REVIEW", reason: "below-threshold",
      categories: [...new Set(valid.map((label) => label.category))],
      ruleIds: result.matches.map((match) => match.ruleId)
    };
  }

  const eligible = new Set(aboveThreshold.map((label) => label.category));
  const evidence = result.matches.filter((match) => eligible.has(match.category));
  const highSpecificity = evidence.filter((match) => match.specificity === "high");
  if (highSpecificity.length > 0) {
    return {
      action: "HIDE", reason: "rule-match",
      categories: [...new Set(highSpecificity.map((match) => match.category))],
      ruleIds: highSpecificity.map((match) => match.ruleId)
    };
  }
  return {
    action: "REVIEW", reason: "contextual-rule-match",
    categories: [...new Set(evidence.map((match) => match.category))],
    ruleIds: evidence.map((match) => match.ruleId)
  };
}

export function shouldHide(result: Classification, settings: UserSettings): boolean {
  return decidePolicy(result, settings).action === "HIDE";
}
