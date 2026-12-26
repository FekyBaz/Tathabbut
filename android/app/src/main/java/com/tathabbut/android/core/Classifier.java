package com.tathabbut.android.core;

import java.util.ArrayList;
import java.util.Arrays;
import java.util.HashSet;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Set;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * Port of the extension's {@code classificationText}, {@code classifyLocally} and
 * {@code decidePolicy}, plus {@code classifyNoise}.
 *
 * <p>Kept in one class on purpose: the order of the excision steps is the algorithm, and splitting
 * them across files would make the port harder to compare with policy.ts line by line.
 */
public final class Classifier implements Decider {

    public enum Action { ALLOW, HIDE, REVIEW }

    public static final class Settings {
        public boolean enabled = true;
        public double threshold = RulesData.DEFAULT_THRESHOLD;
        public boolean hideNoise = RulesData.DEFAULT_HIDE_NOISE;
        public final Set<String> enabledCategories =
                new HashSet<>(Arrays.asList("harassment", "hate", "threats", "spam"));
    }

    public static final class Decision {
        public final Action action;
        public final String reason;
        public final List<String> categories;
        public final List<String> ruleIds;

        Decision(Action action, String reason, List<String> categories, List<String> ruleIds) {
            this.action = action;
            this.reason = reason;
            this.categories = categories;
            this.ruleIds = ruleIds;
        }

        @Override
        public String toString() {
            return action + "/" + reason + "/" + Texts.join(",", categories);
        }
    }

    private static final String WORD_START = "(?<!\\p{L})";
    private static final String WORD_END = "(?!\\p{L})";

    // A prohibition frame mentions the abuse to forbid it. It cuts exactly
    // the governed predicate, like a reporting cue, so a directed vocative
    // after it still hides. Every frame needs a speech verb: without one a
    // directed imperative is not a mention. Mirrors PROHIBITION_CUE.
    private static final Pattern PROHIBITION_CUE = Pattern.compile(
            WORD_START + "(?:متقولش|ما\\s+تقولش|لا\\s+تقول|عمرك\\s+ما\\s+(?:قلت|قولت)"
                    + "|(?:ممنوع|بلاش|مش\\s+مسموح|غير\\s+مسموح|عيب|حرام|اوعي|اياك|اياكي|حذار"
                    + "|مينفعش|ماينفعش|مش\\s+صح|غلط|لا\\s+يصح)"
                    + "\\s+(?:تقول|تقولي|تقولوا|تقولو|تشتم|تسب|تكتب|تنشر|تتكلم))" + WORD_END);

    private static final Pattern MOVIE_QUOTE = Pattern.compile(
            "(?:فكرني\\s+ب[^()]{0,60}|زي\\s+فيلم[^()]{0,60}|في\\s+مسلسل[^()]{0,60}"
                    + "|في\\s+الاسطور[هة][^()]{0,40})\\([^)]*\\)");

    private static final Pattern PAREN_SAID = Pattern.compile("\\(\\s*(?:قولتلك|قلتلك|قالي)\\b[^)]*\\)");

    private static final Pattern REPORTING_CUE = Pattern.compile(
            "\\b(?:he|she|they|someone|somebody|people|everyone|my\\s+\\w+)\\s+"
                    + "(?:said|says|told|tells|called|calls|wrote|writes|posted|posts|texted|texts"
                    + "|asked|asks|yelled|yells|screamed|screams|quoted|quotes)\\b"
                    + "|\\b(?:post|comment|article|message|text|quote)\\s+"
                    + "(?:says|said|reads|read|contains|contained|uses|used)\\b"
                    + "|\\b(?:said|says|told|tells|called|calls|wrote|writes|posted|posts|texted|texts"
                    + "|quoted|quotes)\\s+(?:me|him|her|them|us)\\b"
                    // The Egyptian report forms are the ones a complaint
                    // actually uses; longest forms first. Mirrors REPORTING_CUE.
                    + "|" + WORD_START
                    + "(?:نقل\\s+عنه\\s+قوله|نقلت\\s+عنه\\s+قولها|شتمني\\s+وقال|قالتلي|قالتلك"
                    + "|قالولي|قالولك|قالي|قالك|قال\\s+لي|قالت\\s+لي|بيقولوا|بيقولو|بيقول"
                    + "|وقال|فقال|وقالت|فقالت|قال|قالت|كتبوا|كتبتلي|كتب|كتبت|نشرت|نشر|يقال)"
                    + WORD_END
                    + "|" + WORD_START + "(?:ال)?(?:تعليق|منشور|مقال|كلمة)\\s+"
                    + "(?:بيقول|يقول|تقول|مكتوب(?:\\s+فيه)?|فيه)" + WORD_END
                    + "|\\b(?:howa|heya|homma)\\s+(?:2al|2alet|katab|katbet)\\b"
                    + "|\\b(?:he|she|they)\\s+(?:thinks?|believes?|claims?)\\b",
            Pattern.CASE_INSENSITIVE | Pattern.UNICODE_CASE);

    private static final Pattern QUOTE_META_CUE = Pattern.compile(
            "\\b(?:word|term|phrase|slur|insult|quote|quoted|example|discussion|article|comment|post"
                    + "|message|text|language|said|says|told|tells|called|calls|wrote|writes|posted|posts"
                    + "|reported|removed|deleted|moderated|unacceptable|offensive|abusive)\\b"
                    // Arabic meta words take the definite article and
                    // possessive/plural suffixes like any noun, and the
                    // explanation vocabulary is meta language too. The cue
                    // only counts in the quote's own sentence (see
                    // stripQuotedSegments). Mirrors QUOTE_META_CUE.
                    + "|" + WORD_START
                    + "(?:ال)?(?:قال|قالت|كتب|كلمة|كلمات|شتيمة|شتائم|شتايم|اهانة|مقال|منشور"
                    + "|تعليق|لغة|مصطلح|معنى|معني|امثلة|مثال|لفظ|الفاظ|شرح|تعريف|قاموس|معجم"
                    + "|ويكيبيديا|حذف|ازال|اتحذف|اتحذفت|اتحذفوا|اتشال|اتشالت|اتمسح|اتمسحت)"
                    + "(?:ات|ها|ه|ي|ين)?" + WORD_END,
            Pattern.CASE_INSENSITIVE | Pattern.UNICODE_CASE);

    private static final Pattern EXPLICIT_ABUSE_DISCUSSION = Pattern.compile(
            "\\b(?:the\\s+)?(?:word|term|phrase|slur|insult|example)\\b[^.!?؟]{0,120}"
                    + "\\b(?:is|was|means|refers\\s+to|can\\s+be|counts\\s+as)\\b[^.!?؟]{0,80}"
                    + "\\b(?:insult|insulting|slur|abuse|offensive|abusive|harmful)\\b",
            Pattern.CASE_INSENSITIVE);

    // Arabic explanation of abuse, unquoted: an explanation frame must be
    // present in the sentence, the abuse must sit next to a mention marker or
    // a frame phrase, and no second-person addressee may stand outside the
    // cut span. Mirrors EXPLANATION_FRAME/MENTION_MARKER/EXPLANATION_PHRASE/
    // SECOND_PERSON_ADDRESSEE in policy.ts.
    private static final Pattern EXPLANATION_FRAME = Pattern.compile(
            WORD_START + "(?:ال)?(?:معني|معناها|تعني|يعني|تعريف|اصل|الاصل|معجم|قاموس|شرح"
                    + "|بنشرح|نشرح|اهانة|شتيمة|لسان\\s+العرب|في\\s+اللغة)" + WORD_END);
    private static final Pattern MENTION_MARKER = Pattern.compile(
            WORD_START + "(?:ال)?(?:كلمة|لفظ|مصطلح|معني|تعريف|اصل|شتيمة)\\s+");
    private static final Pattern EXPLANATION_PHRASE = Pattern.compile(
            WORD_START + "(?:في\\s+(?:المعجم|القاموس|لسان\\s+العرب|الاصل|اللغة)|لسان\\s+العرب)"
                    + WORD_END);
    private static final Pattern SECOND_PERSON_ADDRESSEE = Pattern.compile(
            WORD_START + "(?:و|ف)?(?:انت|انتي|انتوا|انتو|انتم|انك|انكي|انكم)" + WORD_END);
    private static final Pattern EXPLANATION_GAP = Pattern.compile("^[\\s،,:]+");
    private static final Pattern TRAILING_GAP = Pattern.compile("[\\s،,:]+$");

    private static final String QUOTED_SEGMENT_SOURCE = "[\"“”«»][^\"“”«»]*[\"“”«»]|'[^']*'";
    private static final Pattern QUOTED_SEGMENT = Pattern.compile(QUOTED_SEGMENT_SOURCE);
    private static final Pattern HAS_QUOTED_SEGMENT = Pattern.compile(QUOTED_SEGMENT_SOURCE);
    private static final Pattern QUOTED_SPAN = Pattern.compile(QUOTED_SEGMENT_SOURCE);
    private static final Pattern QUOTE_CHARS = Pattern.compile("[\"“”«»]");
    private static final Pattern TERMINAL_QUOTE_TAIL = Pattern.compile("[.!?؟]\\s*['\"«»]\\s*$");
    private static final Pattern QUOTE_MARKS = Pattern.compile("[\"“”«»']");
    private static final Pattern SENTENCE_SPLIT = Pattern.compile("(?<=[.!?؟\\n])");

    private static final Pattern FIRST_PERSON_LEAD =
            Pattern.compile("(?:^|\\bthen\\s+)i\\s*$|(?:^|\\s)(?:انا|احنا)\\s*$",
                    Pattern.CASE_INSENSITIVE | Pattern.UNICODE_CASE);

    private static final Pattern BODY_THREAT_REPORT = Pattern.compile(
            "\\b(?:he|she|they|someone)\\s+(?:joked|jokes|quipped)\\b(?=[^.!?؟]{0,100}[\"“”«»']"
                    + "[^.!?؟]{0,100}\\b(?:break|smash)\\s+(?:your|his|her|their)\\s+"
                    + "(?:jaw|nose|arm|leg|hand|finger|neck|ribs)\\b)",
            Pattern.CASE_INSENSITIVE);

    private static final int MAX_GOVERNED_SPAN = 40;

    // One time adverb may sit between a reporting cue and the reported abuse.
    // The list is closed and exactly one word is skipped, so the cue cannot
    // reach across a clause to launder an authored insult. Mirrors CUE_ADVERB.
    private static final Pattern CUE_ADVERB = Pattern.compile(
            "^(?:امبارح|النهارده|النهاردة|امس|دلوقتي|وقتها|ساعتها|بعدين|قبلها|فجاة|علنا|صراحة"
                    + "|yesterday|today|earlier|then)(?!\\p{L})",
            Pattern.CASE_INSENSITIVE | Pattern.UNICODE_CASE);

    private static final Pattern CUE_CONNECTOR = buildCueConnector();

    private static final Pattern NEGATED_THREAT = Pattern.compile(
            "(?<!\\p{L})(?:مش|ما)\\s+(?:(?:هقتلك|هذبحك|هضربك|هكسرك|هأذيك|هاذيك|هقتل(?:ه|ها|هم)"
                    + "|هضرب(?:ه|ها|هم)|هخنق(?:ها|هم|ك|ه)ش?))"
                    + "(?:\\s+ولا\\s+(?:هقتلك|هذبحك|هضربك|هكسرك|هأذيك|هاذيك|هقتل(?:ه|ها|هم)"
                    + "|هضرب(?:ه|ها|هم)|هخنق(?:ها|هم|ك|ه)ش?))*(?!\\p{L})");

    private static final Pattern NEGATED_ARABIZI_THREAT =
            Pattern.compile("\\b(?:ana\\s+)?(?:mesh|msh)\\s+(?:ha2telek|hadrabak|haksarak)\\b",
                    Pattern.CASE_INSENSITIVE);

    private static final Pattern ARABIC_ADDRESSEE =
            Pattern.compile("(?<!\\p{L})(?:و|ف)?(?:انت|انتي|انتوا|انتم)\\s+");
    private static final Pattern PRIZE_CUE = Pattern.compile(
            "\\b(?:prize|reward|won)\\b|جائزة|الجائزة|مبروك\\s+كسبت",
            Pattern.CASE_INSENSITIVE | Pattern.UNICODE_CASE);
    private static final Pattern PRIVATE_SOLICITATION = Pattern.compile(
            "\\b(?:dm|message)\\s+me\\b|ابعتلي\\s+(?:خاص|رسالة\\s+خاصة)",
            Pattern.CASE_INSENSITIVE | Pattern.UNICODE_CASE);

    // Guard constants generated from policy.ts (see gen-rules.mjs): the logic
    // that sits beside the rule patterns in classifyLocally. The patterns alone
    // are not the engine - without these, a lone «خ» hid as mockery, «بهنيك»
    // hid as profanity, and counterspeech hid instead of dropping to REVIEW.
    private static final Pattern CONGRATULATION =
            compileGuard(RulesData.CONGRATULATION_SOURCE, RulesData.CONGRATULATION_FLAGS);
    private static final Pattern COUNTERSPEECH_CUE =
            compileGuard(RulesData.COUNTERSPEECH_CUE_SOURCE, RulesData.COUNTERSPEECH_CUE_FLAGS);
    private static final Pattern MOCKERY_KHA_RUN =
            compileGuard(RulesData.MOCKERY_KHA_RUN_SOURCE, RulesData.MOCKERY_KHA_RUN_FLAGS);
    private static final Set<String> HATE_GROUP_RULE_IDS =
            new HashSet<>(Arrays.asList(RulesData.HATE_GROUP_RULE_IDS));

    /** Compile a generated guard pattern, mapping the JavaScript flags that have a Java meaning. */
    private static Pattern compileGuard(String source, String jsFlags) {
        int flags = 0;
        if (jsFlags.indexOf('i') >= 0) {
            flags |= Pattern.CASE_INSENSITIVE | Pattern.UNICODE_CASE;
        }
        if (jsFlags.indexOf('m') >= 0) {
            flags |= Pattern.MULTILINE;
        }
        if (jsFlags.indexOf('s') >= 0) {
            flags |= Pattern.DOTALL;
        }
        // 'g' and 'u' need no mapping: Matcher.find/replaceAll are already
        // global, and Java's \p{...} classes are already Unicode-aware.
        return Pattern.compile(source, flags);
    }

    private static final Set<String> SEVERE_HARASSMENT_IDS = new HashSet<>(Arrays.asList(
            "harassment.en-fuck-screw-you",
            "harassment.ar-eg-severe-profanity",
            "harassment.ar-eg-familial-slur",
            "harassment.ar-eg-familial-slur-attached",
            "harassment.ar-eg-curse-target"));

    /**
     * Port of {@code adjectivalGuardsPass} in policy.ts. The four adjectival insult rules are
     * REVIEW-only, and these three guards decide whether a match reaches REVIEW at all: a quote
     * connector earlier in the sentence, a question mark in the clause, and a negation before the
     * adjective. Every match is judged, not just the first, so a comment that reports one insult
     * and then aims its own still reviews. Without this port the same comment would review on
     * Android and stay visible in the extension.
     */
    private static final Set<String> ADJECTIVAL_RULE_IDS = new HashSet<>(Arrays.asList(
            "harassment.ar-eg-adjectival-possessive",
            "harassment.ar-eg-adjectival-belief",
            "harassment.ar-eg-adjectival-other-than-you",
            "harassment.ar-eg-adjectival-pronoun"));
    private static final Pattern ADJECTIVAL_QUOTE_CONNECTOR = Pattern.compile(
            "(?<!\\p{L})(?:(?:و|ف|ب|ت|ي|ن)?(?:قال|قالت|قالي|قالتلي|قالوا|قالك|يقول|تقول|بيقول|بتقول"
                    + "|بيقولوا|بتقولوا|بتقولي|حكى|بيحكي|بزعم|كانه|كأنه)"
                    + "|(?:عل[ىي]\\s+لسان|حسب\\s+كلام|بحسب\\s+كلام|عل[ىي]\\s+حسب\\s+كلام"
                    + "|من\\s+وجهة\\s+نظر)(?:ه|ها|هم|هن|ك|ي|نا)?)(?!\\p{L})");
    private static final Pattern ADJECTIVAL_NEGATION = Pattern.compile(
            "(?<!\\p{L})(?:مش(?!\\s+بس)|موش|مو|ما|لا|غير|مفيش)(?!\\p{L})");
    private static final Pattern ADJECTIVAL_QUESTION_AFTER = Pattern.compile("^\\s*[؟?]");
    private static final Pattern ADJECTIVAL_CONTRAST =
            Pattern.compile("(?<!\\p{L})(?:بس|لكن|لكنة)(?!\\p{L})");
    private static final Pattern ADJECTIVAL_ENDORSEMENT = Pattern.compile(
            "(?<!\\p{L})(?:موافق|موافقة|معاهم|معاه|معاها|عندهم\\s+حق|عنده\\s+حق|صح|فعلا"
                    + "|بالظبط|بالضبط)(?!\\p{L})");
    private static final char[] CLAUSE_MARKS = {'.', '!', '؟', '?', '\n', '،', '؛'};

    private static boolean adjectivalGuardsPass(String text, Pattern pattern) {
        if (text == null || text.isEmpty()) {
            return false;
        }
        Matcher matcher = pattern.matcher(text);
        while (matcher.find()) {
            if (matcher.group().isEmpty()) {
                continue;
            }
            if (adjectivalMatchSurvives(text, matcher.start(), matcher.group())) {
                return true;
            }
        }
        return false;
    }

    private static boolean adjectivalMatchSurvives(String text, int start, String matched) {
        int end = start + matched.length();
        int sentenceStart = 0;
        for (char mark : CLAUSE_MARKS) {
            int at = text.lastIndexOf(mark, start - 1);
            if (at + 1 > sentenceStart) {
                sentenceStart = at + 1;
            }
        }
        Matcher contrastBefore = ADJECTIVAL_CONTRAST.matcher(text.substring(0, start));
        while (contrastBefore.find()) {
            if (contrastBefore.end() > sentenceStart) {
                sentenceStart = contrastBefore.end();
            }
        }
        int sentenceEnd = text.length();
        for (char mark : CLAUSE_MARKS) {
            int at = text.indexOf(mark, end);
            if (at != -1 && at + 1 < sentenceEnd) {
                sentenceEnd = at + 1;
            }
        }
        Matcher contrastAfter = ADJECTIVAL_CONTRAST.matcher(text.substring(end));
        if (contrastAfter.find()) {
            sentenceEnd = Math.min(sentenceEnd, end + contrastAfter.start());
        }
        String after = text.substring(end);
        String clauseTail = text.substring(end, Math.max(end, sentenceEnd));
        if (ADJECTIVAL_QUOTE_CONNECTOR.matcher(text.substring(sentenceStart, start)).find()
                && !ADJECTIVAL_ENDORSEMENT.matcher(clauseTail).find()) {
            return false;
        }
        if (ADJECTIVAL_QUESTION_AFTER.matcher(after).find()) {
            return false;
        }
        if (ADJECTIVAL_NEGATION.matcher(matched).find()) {
            return false;
        }
        return true;
    }

    private static final Set<String> MOCKERY_LETTERS = new HashSet<>(Arrays.asList("خ"));
    private static final Pattern LETTERS_ONLY = Pattern.compile("^\\p{L}+$");
    private static final Pattern PUNCT_ONLY = Pattern.compile("^[\\p{P}\\p{S}]+$");
    private static final Pattern WHITESPACE = Pattern.compile("\\s+");
    private static final String EMOJI_TOKEN_SOURCE =
            "[\\x{1F000}-\\x{1FAFF}\\x{2600}-\\x{27BF}\\x{1F1E6}-\\x{1F1FF}]"
                    + "[\\x{1F3FB}-\\x{1F3FF}\\x{FE0F}]*(?:\\x{200D}"
                    + "[\\x{1F000}-\\x{1FAFF}\\x{2600}-\\x{27BF}][\\x{1F3FB}-\\x{1F3FF}\\x{FE0F}]*)*";
    private static final Pattern EMOJI_TOKEN = Pattern.compile(EMOJI_TOKEN_SOURCE);
    private static final Pattern NOISE_EMOJI_ONLY = Pattern.compile("^(?:" + EMOJI_TOKEN_SOURCE + ")+$");

    private static final int NOISE_LETTERS = 16;
    private static final int NOISE_EMOJI = 8;
    private static final int NOISE_PUNCTUATION = 12;

    private final Settings settings;

    public Classifier(Settings settings) {
        this.settings = settings;
    }

    public Classifier() {
        this(new Settings());
    }

    private static Pattern buildCueConnector() {
        StringBuilder source = new StringBuilder("^(?:[\\s،,:]+|(?:");
        for (int i = 0; i < RulesData.CUE_CONNECTORS.length; i++) {
            if (i > 0) {
                source.append('|');
            }
            source.append(Pattern.quote(RulesData.CUE_CONNECTORS[i]));
        }
        source.append(")(?!\\p{L}))");
        return Pattern.compile(source.toString());
    }

    @Override
    public Decision decide(String rawText) {
        boolean noise = isNoise(rawText);
        return decidePolicy(rawText, noise);
    }

    // ---------------------------------------------------------------- noise

    public static boolean isNoise(String text) {
        if (text == null) {
            return false;
        }
        String stripped = WHITESPACE.matcher(text).replaceAll("");
        if (stripped.isEmpty()) {
            return false;
        }
        if (LETTERS_ONLY.matcher(stripped).matches()) {
            int[] points = stripped.codePoints().toArray();
            String first = new String(Character.toChars(points[0]));
            if (MOCKERY_LETTERS.contains(first)) {
                return false;
            }
            for (int cp : points) {
                if (!new String(Character.toChars(cp)).equals(first)) {
                    return false;
                }
            }
            return points.length >= NOISE_LETTERS;
        }
        Matcher emoji = EMOJI_TOKEN.matcher(stripped);
        if (NOISE_EMOJI_ONLY.matcher(stripped).matches()) {
            List<String> tokens = new ArrayList<>();
            while (emoji.find()) {
                tokens.add(emoji.group());
            }
            if (tokens.size() < NOISE_EMOJI) {
                return false;
            }
            Set<String> distinct = new HashSet<>(tokens);
            return distinct.size() == 1;
        }
        return PUNCT_ONLY.matcher(stripped).matches() && stripped.length() >= NOISE_PUNCTUATION;
    }

    // -------------------------------------------------------- classification

    public static final class Label {
        public final String category;
        public final double score;

        Label(String category, double score) {
            this.category = category;
            this.score = score;
        }
    }

    public static final class Match {
        public final String category;
        public final String ruleId;
        public final boolean highSpecificity;

        Match(String category, String ruleId, boolean highSpecificity) {
            this.category = category;
            this.ruleId = ruleId;
            this.highSpecificity = highSpecificity;
        }
    }

    public static final class Classification {
        public final List<Label> labels;
        public final List<Match> matches;

        Classification(List<Label> labels, List<Match> matches) {
            this.labels = labels;
            this.matches = matches;
        }
    }

    public static Classification classify(String text) {
        String normalized = TextNormalizer.normalize(text);
        // A bare quote with no reporting or meta context abstains: the quoted
        // content is classified, but every match is contextual, so the
        // decision is REVIEW instead of HIDE or ALLOW. A bare quote with no
        // abuse inside still allows. Mirrors classifyLocally in policy.ts.
        boolean quotedOnly = isOnlyQuotedText(normalized);
        String ruleText = quotedOnly
                ? QUOTE_MARKS.matcher(normalized).replaceAll(" ")
                : classificationText(normalized);
        List<Label> labels = new ArrayList<>();
        List<Match> matches = new ArrayList<>();

        for (int c = 0; c < Rules.categoryCount(); c++) {
            List<Rules.Rule> rules = Rules.byCategory().get(c);
            String category = RulesData.CATEGORIES[c];
            String matchText = ruleText;
            if ("threats".equals(category)) {
                matchText = NEGATED_ARABIZI_THREAT.matcher(NEGATED_THREAT.matcher(ruleText).replaceAll(" "))
                        .replaceAll(" ");
            } else if ("harassment".equals(category)) {
                // «بهنيك عليه» is congratulation, not the profanity «هنيك» it
                // contains; neutralize it before the harassment rules run,
                // exactly as classifyLocally does.
                matchText = CONGRATULATION.matcher(ruleText).replaceAll(" مبروك ");
            }
            boolean categoryMatched = false;
            for (Rules.Rule rule : rules) {
                if (!rule.pattern.matcher(matchText).find()) {
                    continue;
                }
                // The mockery rule reads a single «خ» after normalization
                // collapses the run, so the run itself is checked in the raw
                // text: a lone letter (or one inside a sentence, «الإجابة خ»)
                // is not mockery, however it is punctuated.
                if (RulesData.MOCKERY_KHA_RULE_ID.equals(rule.ruleId)
                        && (text == null || !MOCKERY_KHA_RUN.matcher(text).find())) {
                    continue;
                }
                if (ADJECTIVAL_RULE_IDS.contains(rule.ruleId)
                        && !adjectivalGuardsPass(matchText, rule.pattern)) {
                    continue;
                }
                boolean explicitAddressee = "harassment".equals(category)
                        && "harassment.ambiguous-mockery".equals(rule.ruleId)
                        && ARABIC_ADDRESSEE.matcher(matchText).find();
                boolean prizeAndPrivate = "spam".equals(category)
                        && "spam.generic-promotion".equals(rule.ruleId)
                        && PRIZE_CUE.matcher(matchText).find()
                        && PRIVATE_SOLICITATION.matcher(matchText).find();
                // Counterspeech or attribution around a group-dehumanising
                // match drops it to REVIEW: replying to hate speech is not
                // hate speech. Mirrors hasCounterspeechCue in policy.ts.
                boolean counterspeech = HATE_GROUP_RULE_IDS.contains(rule.ruleId)
                        && COUNTERSPEECH_CUE.matcher(matchText).find();
                boolean high = !quotedOnly
                        && (!Rules.isContextual(rule.ruleId) || explicitAddressee || prizeAndPrivate)
                        && !counterspeech;
                matches.add(new Match(category, rule.ruleId, high));
                categoryMatched = true;
            }
            if (categoryMatched) {
                List<Match> categoryMatches = new ArrayList<>();
                for (Match match : matches) {
                    if (match.category.equals(category)) {
                        categoryMatches.add(match);
                    }
                }
                boolean severe = "threats".equals(category) || "hate".equals(category);
                if (!severe) {
                    for (Match match : categoryMatches) {
                        if (SEVERE_HARASSMENT_IDS.contains(match.ruleId)) {
                            severe = true;
                            break;
                        }
                    }
                }
                boolean allContextual = true;
                for (Match match : categoryMatches) {
                    if (match.highSpecificity) {
                        allContextual = false;
                        break;
                    }
                }
                labels.add(new Label(category, severe ? 0.93 : allContextual ? 0.70 : 0.86));
            }
        }
        return new Classification(labels, matches);
    }

    public Decision decidePolicy(String text, boolean noise) {
        Classification result = classify(text);
        if (!settings.enabled) {
            return new Decision(Action.ALLOW, "filter-disabled", new ArrayList<>(), new ArrayList<>());
        }
        if (noise) {
            if (!settings.hideNoise) {
                return new Decision(Action.ALLOW, "noise-disabled", new ArrayList<>(), new ArrayList<>());
            }
            return new Decision(Action.HIDE, "noise", new ArrayList<>(),
                    new ArrayList<>(Arrays.asList("noise.repeated-token")));
        }
        if (!(settings.threshold >= 0 && settings.threshold <= 1)) {
            return new Decision(Action.ALLOW, "invalid-rule-threshold", new ArrayList<>(), new ArrayList<>());
        }
        List<Label> valid = new ArrayList<>();
        for (Label label : result.labels) {
            if (settings.enabledCategories.contains(label.category) && label.score >= 0 && label.score <= 1) {
                valid.add(label);
            }
        }
        if (valid.isEmpty()) {
            boolean disabledMatch = !result.labels.isEmpty();
            return new Decision(Action.ALLOW, disabledMatch ? "category-disabled" : "no-rule-match",
                    new ArrayList<>(), new ArrayList<>());
        }
        List<Label> above = new ArrayList<>();
        for (Label label : valid) {
            if (label.score >= settings.threshold) {
                above.add(label);
            }
        }
        if (above.isEmpty()) {
            return new Decision(Action.REVIEW, "below-threshold", uniqueCategories(valid), allRuleIds(result));
        }
        Set<String> eligible = new HashSet<>();
        for (Label label : above) {
            eligible.add(label.category);
        }
        List<Match> highEvidence = new ArrayList<>();
        List<Match> evidence = new ArrayList<>();
        for (Match match : result.matches) {
            if (!eligible.contains(match.category)) {
                continue;
            }
            evidence.add(match);
            if (match.highSpecificity) {
                highEvidence.add(match);
            }
        }
        if (!highEvidence.isEmpty()) {
            List<String> categories = new ArrayList<>();
            List<String> ids = new ArrayList<>();
            for (Match match : highEvidence) {
                categories.add(match.category);
                ids.add(match.ruleId);
            }
            return new Decision(Action.HIDE, "rule-match", dedupe(categories), ids);
        }
        List<String> categories = new ArrayList<>();
        List<String> ids = new ArrayList<>();
        for (Match match : evidence) {
            categories.add(match.category);
            ids.add(match.ruleId);
        }
        return new Decision(Action.REVIEW, "contextual-rule-match", dedupe(categories), ids);
    }

    private static List<String> uniqueCategories(List<Label> labels) {
        List<String> out = new ArrayList<>();
        for (Label label : labels) {
            out.add(label.category);
        }
        return dedupe(out);
    }

    private static List<String> allRuleIds(Classification result) {
        List<String> ids = new ArrayList<>();
        for (Match match : result.matches) {
            ids.add(match.ruleId);
        }
        return ids;
    }

    private static List<String> dedupe(List<String> values) {
        return new ArrayList<>(new LinkedHashSet<>(values));
    }

    // ------------------------------------------------------- text excision

    static String classificationText(String normalized) {
        // Explicitly prohibited abuse is mentioned, not used. Only the
        // governed predicate is cut, never the rest of the clause, and a
        // first-person lead does not make a prohibition authored speech.
        String text = removeSentenceLocalCues(normalized, PROHIBITION_CUE, false);
        // Unquoted Arabic explanation of a term.
        text = cutExplanationSpans(text);
        text = MOVIE_QUOTE.matcher(text).replaceAll(" ");
        text = PAREN_SAID.matcher(text).replaceAll(" ");
        // Reported spans are cut before the quote handling below, because
        // that block replaces quote characters with spaces and the
        // quoted-span branch would then have nothing left to measure.
        text = removeSentenceLocalCues(text, REPORTING_CUE);
        // Quoted segments with a meta cue in their own sentence are mentions
        // and go; quotes without one are emphasis around a direct insult and
        // only the quote marks go.
        text = stripQuotedSegments(text);
        Matcher discussion = EXPLICIT_ABUSE_DISCUSSION.matcher(text);
        if (discussion.find()) {
            text = text.substring(0, discussion.start()) + " " + text.substring(discussion.end());
        }
        return removeSentenceLocalCues(text, BODY_THREAT_REPORT);
    }

    private static boolean isOnlyQuotedText(String text) {
        if (!HAS_QUOTED_SEGMENT.matcher(text).find()) {
            return false;
        }
        String withoutQuotes = QUOTED_SEGMENT.matcher(text).replaceAll("");
        return withoutQuotes.replaceAll("[\\s،,.!?؟\"'“”«»]", "").isEmpty();
    }

    /**
     * A quoted segment is stripped only when a meta cue stands in its own
     * sentence, outside the quotes. A meta cue in a previous sentence leaves
     * the quote as emphasis, and the insult inside it classifies. Mirrors
     * stripQuotedSegments in policy.ts.
     */
    private static String stripQuotedSegments(String text) {
        Matcher matcher = QUOTED_SEGMENT.matcher(text);
        List<int[]> segments = new ArrayList<>();
        while (matcher.find()) {
            segments.add(new int[]{matcher.start(), matcher.end()});
            if (matcher.end() == matcher.start()) {
                break;
            }
        }
        if (segments.isEmpty()) {
            return text;
        }
        String out = text;
        for (int i = segments.size() - 1; i >= 0; i--) {
            int start = segments.get(i)[0];
            int end = segments.get(i)[1];
            int sentenceStart = 0;
            for (int j = start - 1; j >= 0; j--) {
                if (isSentenceTerminator(text.charAt(j)) && !insideSegment(segments, j)) {
                    sentenceStart = j + 1;
                    break;
                }
            }
            int sentenceEnd = text.length();
            for (int j = end; j < text.length(); j++) {
                if (isSentenceTerminator(text.charAt(j)) && !insideSegment(segments, j)) {
                    sentenceEnd = j + 1;
                    break;
                }
            }
            StringBuilder sentence = new StringBuilder(text.substring(sentenceStart, sentenceEnd));
            for (int k = segments.size() - 1; k >= 0; k--) {
                int otherStart = segments.get(k)[0];
                int otherEnd = segments.get(k)[1];
                if (otherStart >= sentenceStart && otherStart < sentenceEnd) {
                    for (int j = otherStart - sentenceStart; j < otherEnd - sentenceStart; j++) {
                        sentence.setCharAt(j, ' ');
                    }
                }
            }
            // Preserve a sentence boundary when a quoted segment ends with
            // terminal punctuation: eating the period would merge the
            // reported sentence with a later authored sentence.
            String segment = text.substring(start, end);
            String replacement = QUOTE_META_CUE.matcher(sentence).find()
                    ? (TERMINAL_QUOTE_TAIL.matcher(segment).find() ? " ." : " ")
                    : QUOTE_CHARS.matcher(segment).replaceAll(" ");
            out = out.substring(0, start) + replacement + out.substring(end);
        }
        return out;
    }

    private static boolean isSentenceTerminator(char c) {
        return c == '.' || c == '!' || c == '?' || c == '؟' || c == '\n';
    }

    private static boolean insideSegment(List<int[]> segments, int index) {
        for (int[] segment : segments) {
            if (index > segment[0] && index < segment[1]) {
                return true;
            }
        }
        return false;
    }

    private static String cutExplanationSpans(String text) {
        String[] sentences = SENTENCE_SPLIT.split(text, -1);
        List<String> out = new ArrayList<>(sentences.length);
        for (String sentence : sentences) {
            out.add(cutExplanationSpansInSentence(sentence));
        }
        return Texts.join(" ", out);
    }

    private static String cutExplanationSpansInSentence(String sentence) {
        if (!EXPLANATION_FRAME.matcher(sentence).find()) {
            return sentence;
        }
        List<int[]> spans = new ArrayList<>();
        Matcher marker = MENTION_MARKER.matcher(sentence);
        while (marker.find()) {
            addExplanationSpan(sentence, marker.end(), spans);
        }
        Matcher phrase = EXPLANATION_PHRASE.matcher(sentence);
        while (phrase.find()) {
            int after = phrase.end();
            Matcher gap = EXPLANATION_GAP.matcher(sentence.substring(after));
            addExplanationSpan(sentence, after + (gap.lookingAt() ? gap.end() : 0), spans);
            // Abuse immediately before the phrase: a rule match must end
            // exactly where the phrase begins, minus the gap.
            int beforeEnd = TRAILING_GAP.matcher(sentence.substring(0, phrase.start()))
                    .replaceAll("").length();
            for (int start = Math.max(0, beforeEnd - MAX_GOVERNED_SPAN); start < beforeEnd; start++) {
                if (start > 0 && !Character.isWhitespace(sentence.charAt(start - 1))) {
                    continue;
                }
                if (start + longestRuleMatchAt(sentence.substring(start)) == beforeEnd) {
                    spans.add(new int[]{start, beforeEnd});
                }
            }
        }
        if (spans.isEmpty()) {
            return sentence;
        }
        spans.sort((a, b) -> Integer.compare(b[0], a[0]));
        StringBuilder text = new StringBuilder(sentence);
        for (int[] span : spans) {
            for (int index = span[0]; index < span[1]; index++) {
                text.setCharAt(index, ' ');
            }
        }
        // An explanation frame cannot launder a directed insult: if a
        // second-person addressee stands outside the cut span, nothing is cut.
        if (SECOND_PERSON_ADDRESSEE.matcher(text).find()) {
            return sentence;
        }
        return WHITESPACE.matcher(text.toString()).replaceAll(" ").trim();
    }

    private static void addExplanationSpan(String sentence, int start, List<int[]> spans) {
        int length = longestRuleMatchAt(sentence.substring(start));
        if (length > 0) {
            spans.add(new int[]{start, start + length});
        }
    }

    private static String removeSentenceLocalCues(String text, Pattern cuePattern) {
        return removeSentenceLocalCues(text, cuePattern, true);
    }

    private static String removeSentenceLocalCues(
            String text, Pattern cuePattern, boolean checkFirstPerson) {
        String[] sentences = SENTENCE_SPLIT.split(text, -1);
        List<String> out = new ArrayList<>(sentences.length);
        for (String sentence : sentences) {
            out.add(cutReportedSpans(sentence, cuePattern, checkFirstPerson));
        }
        return Texts.join(" ", out);
    }

    private static String cutReportedSpans(
            String sentence, Pattern cuePattern, boolean checkFirstPerson) {
        Matcher cue = cuePattern.matcher(sentence);
        List<int[]> spans = new ArrayList<>();
        while (cue.find()) {
            spans.add(new int[]{cue.start(), cue.end()});
            if (cue.end() == cue.start()) {
                break;
            }
        }
        StringBuilder text = new StringBuilder(sentence);
        for (int i = spans.size() - 1; i >= 0; i--) {
            int start = spans.get(i)[0];
            int cueEnd = spans.get(i)[1];
            // A first-person author clause is authored speech, not
            // third-party reporting. Prohibition frames skip this check.
            if (checkFirstPerson && FIRST_PERSON_LEAD.matcher(sentence.substring(0, start)).find()) {
                continue;
            }
            int length = governedSpanLength(sentence.substring(cueEnd));
            if (length <= 0 || cueEnd + length > text.length()) {
                continue;
            }
            for (int index = cueEnd; index < cueEnd + length; index++) {
                text.setCharAt(index, ' ');
            }
        }
        return WHITESPACE.matcher(text.toString()).replaceAll(" ").trim();
    }

    private static int skipConnectors(String rest) {
        int index = 0;
        for (int guard = 0; guard < 8; guard++) {
            Matcher matcher = CUE_CONNECTOR.matcher(rest.substring(index));
            if (!matcher.lookingAt() || matcher.end() == 0) {
                break;
            }
            index += matcher.end();
        }
        return index;
    }

    /**
     * The engine's own longest rule match starting exactly at {@code from},
     * capped so a span cut can never swallow more than one predicate.
     * Anchoring by position is what keeps every cut exactly as wide as the
     * abuse evidence. Mirrors longestRuleMatchAt in policy.ts.
     */
    private static int longestRuleMatchAt(String from) {
        int longest = 0;
        for (List<Rules.Rule> rules : Rules.byCategory()) {
            for (Rules.Rule rule : rules) {
                Matcher matcher = rule.pattern.matcher(from);
                if (matcher.lookingAt() && matcher.end() > longest) {
                    longest = matcher.end();
                }
            }
        }
        return Math.min(longest, MAX_GOVERNED_SPAN);
    }

    /** Length of the text the cue governs, measured from the end of the cue. */
    private static int governedSpanLength(String rest) {
        int start = skipConnectors(rest);
        String from = rest.substring(start);
        if (!from.isEmpty() && "\"“”«»'".indexOf(from.charAt(0)) >= 0) {
            Matcher quoted = QUOTED_SPAN.matcher(from);
            return quoted.lookingAt() ? quoted.end() : from.length();
        }
        int direct = longestRuleMatchAt(from);
        if (direct > 0) {
            return start + direct;
        }
        Matcher adverb = CUE_ADVERB.matcher(from);
        if (!adverb.lookingAt()) {
            return 0;
        }
        int afterAdverb = adverb.end() + skipConnectors(from.substring(adverb.end()));
        int governed = longestRuleMatchAt(from.substring(afterAdverb));
        return governed > 0 ? start + afterAdverb + governed : 0;
    }
}
