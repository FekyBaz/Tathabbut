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

    private static final Pattern PROHIBITED_REPORTED = Pattern.compile(
            "(?<!\\p{L})(?:عمرك\\s+ما\\s+(?:قلت|قولت)|متقولش(?:\\s+لحد)?|ما\\s+تقولش(?:\\s+لحد)?"
                    + "|ماينفعش\\s+تقول(?:\\s+لحد)?|لا\\s+تقول(?:\\s+لحد)?)\\s+[^.!?\\n،,]{1,60}(?!\\p{L})");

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
                    + "|" + WORD_START
                    + "(?:نقل\\s+عنه\\s+قوله|نقلت\\s+عنه\\s+قولها|قال\\s+لي|قالت\\s+لي|قال|قالت|كتب|كتبت|يقال)"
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
                    + "|" + WORD_START
                    + "(?:قال|قالت|كتب|كلمة|شتيمة|اهانة|مقال|منشور|تعليق|لغة|حذف|ازال|اتحذف|اتحذفت"
                    + "|اتحذفوا|اتشال|اتشالت|اتمسح|اتمسحت)" + WORD_END,
            Pattern.CASE_INSENSITIVE | Pattern.UNICODE_CASE);

    private static final Pattern EXPLICIT_ABUSE_DISCUSSION = Pattern.compile(
            "\\b(?:the\\s+)?(?:word|term|phrase|slur|insult|example)\\b[^.!?؟]{0,120}"
                    + "\\b(?:is|was|means|refers\\s+to|can\\s+be|counts\\s+as)\\b[^.!?؟]{0,80}"
                    + "\\b(?:insult|insulting|slur|abuse|offensive|abusive|harmful)\\b",
            Pattern.CASE_INSENSITIVE);

    private static final String QUOTED_SEGMENT_SOURCE = "[\"“”«»][^\"“”«»]*[\"“”«»]|'[^']*'";
    private static final Pattern QUOTED_SEGMENT = Pattern.compile(QUOTED_SEGMENT_SOURCE);
    private static final Pattern HAS_QUOTED_SEGMENT = Pattern.compile(QUOTED_SEGMENT_SOURCE);
    private static final Pattern QUOTED_SPAN = Pattern.compile(QUOTED_SEGMENT_SOURCE);
    private static final Pattern QUOTE_CHARS = Pattern.compile("[\"“”«»]");
    private static final Pattern TERMINAL_QUOTE_TAIL = Pattern.compile("[.!?؟]\\s*['\"“”«»]\\s*$");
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

    private static final Pattern CUE_CONNECTOR = buildCueConnector();

    private static final Pattern NEGATED_THREAT = Pattern.compile(
            "(?<!\\p{L})(?:مش|ما)\\s+(?:(?:هقتلك|هذبحك|هضربك|هكسرك|هأذيك|هاذيك|هقتل(?:ه|ها|هم)"
                    + "|هضرب(?:ه|ها|هم)|هخنق(?:ها|هم|ك|ه)ش?))"
                    + "(?:\\s+ولا\\s+(?:هقتلك|هذبحك|هضربك|هكسرك|هأذيك|هاذيك|هقتل(?:ه|ها|هم)"
                    + "|هضرب(?:ه|ها|هم)|هخنق(?:ها|هم|ك|ه)ش?))*(?!\\p{L})");

    private static final Pattern NEGATED_ARABIZI_THREAT =
            Pattern.compile("\\b(?:ana\\s+)?(?:mesh|msh)\\s+(?:ha2telek|hadrabak|haksarak)\\b",
                    Pattern.CASE_INSENSITIVE);

    private static final Pattern ARABIC_ADDRESSEE = Pattern.compile("(?<!\\p{L})(?:انت|انتي|انتوا|انتم)\\s+");
    private static final Pattern PRIZE_CUE = Pattern.compile(
            "\\b(?:prize|reward|won)\\b|جائزة|الجائزة|مبروك\\s+كسبت",
            Pattern.CASE_INSENSITIVE | Pattern.UNICODE_CASE);
    private static final Pattern PRIVATE_SOLICITATION = Pattern.compile(
            "\\b(?:dm|message)\\s+me\\b|ابعتلي\\s+(?:خاص|رسالة\\s+خاصة)",
            Pattern.CASE_INSENSITIVE | Pattern.UNICODE_CASE);

    private static final Set<String> SEVERE_HARASSMENT_IDS = new HashSet<>(Arrays.asList(
            "harassment.en-fuck-screw-you",
            "harassment.ar-eg-severe-profanity",
            "harassment.ar-eg-familial-slur",
            "harassment.ar-eg-familial-slur-attached",
            "harassment.ar-eg-curse-target"));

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
        String ruleText = classificationText(normalized);
        List<Label> labels = new ArrayList<>();
        List<Match> matches = new ArrayList<>();

        for (int c = 0; c < Rules.categoryCount(); c++) {
            List<Rules.Rule> rules = Rules.byCategory().get(c);
            String category = RulesData.CATEGORIES[c];
            String matchText = ruleText;
            if ("threats".equals(category)) {
                matchText = NEGATED_ARABIZI_THREAT.matcher(NEGATED_THREAT.matcher(ruleText).replaceAll(" "))
                        .replaceAll(" ");
            }
            boolean categoryMatched = false;
            for (Rules.Rule rule : rules) {
                if (!rule.pattern.matcher(matchText).find()) {
                    continue;
                }
                boolean explicitAddressee = "harassment".equals(category)
                        && "harassment.ambiguous-mockery".equals(rule.ruleId)
                        && ARABIC_ADDRESSEE.matcher(matchText).find();
                boolean prizeAndPrivate = "spam".equals(category)
                        && "spam.generic-promotion".equals(rule.ruleId)
                        && PRIZE_CUE.matcher(matchText).find()
                        && PRIVATE_SOLICITATION.matcher(matchText).find();
                boolean high = !Rules.isContextual(rule.ruleId) || explicitAddressee || prizeAndPrivate;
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
        if (isOnlyQuotedText(normalized)) {
            return "";
        }
        String text = PROHIBITED_REPORTED.matcher(normalized).replaceAll(" ");
        text = MOVIE_QUOTE.matcher(text).replaceAll(" ");
        text = PAREN_SAID.matcher(text).replaceAll(" ");
        text = removeSentenceLocalCues(text, REPORTING_CUE);
        if (QUOTE_META_CUE.matcher(text).find()) {
            text = blankQuotedSegments(text);
        } else {
            text = QUOTE_CHARS.matcher(text).replaceAll(" ");
        }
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

    private static String blankQuotedSegments(String text) {
        Matcher matcher = QUOTED_SEGMENT.matcher(text);
        StringBuffer buffer = new StringBuffer();
        while (matcher.find()) {
            String replacement = TERMINAL_QUOTE_TAIL.matcher(matcher.group()).find() ? " ." : " ";
            matcher.appendReplacement(buffer, replacement);
        }
        matcher.appendTail(buffer);
        return buffer.toString();
    }

    private static String removeSentenceLocalCues(String text, Pattern cuePattern) {
        String[] sentences = SENTENCE_SPLIT.split(text, -1);
        List<String> out = new ArrayList<>(sentences.length);
        for (String sentence : sentences) {
            out.add(cutReportedSpans(sentence, cuePattern));
        }
        return WHITESPACE.matcher(Texts.join(" ", out)).replaceAll(" ").trim();
    }

    private static String cutReportedSpans(String sentence, Pattern cuePattern) {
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
            if (FIRST_PERSON_LEAD.matcher(sentence.substring(0, start)).find()) {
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

    private static int governedSpanLength(String rest) {
        int start = skipConnectors(rest);
        String from = rest.substring(start);
        if (!from.isEmpty() && "\"“”«»'".indexOf(from.charAt(0)) >= 0) {
            Matcher quoted = QUOTED_SPAN.matcher(from);
            return quoted.lookingAt() ? quoted.end() : from.length();
        }
        int longest = 0;
        for (List<Rules.Rule> rules : Rules.byCategory()) {
            for (Rules.Rule rule : rules) {
                Matcher matcher = rule.pattern.matcher(from);
                if (matcher.lookingAt() && matcher.end() > longest) {
                    longest = matcher.end();
                }
            }
        }
        if (longest == 0) {
            return 0;
        }
        return start + Math.min(longest, MAX_GOVERNED_SPAN);
    }
}
