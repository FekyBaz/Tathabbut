package com.tathabbut.android.core;

import java.text.Normalizer;
import java.util.ArrayList;
import java.util.List;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/** Port of {@code normalizeForRules} from the extension's policy.ts. */
public final class TextNormalizer {

    // JavaScript uses \p{Extended_Pictographic}; Java's Pattern has no such binary property, so
    // this is the same intent written as explicit ranges. Every pictograph that can appear between
    // words in a Facebook comment sits inside one of these blocks.
    private static final String EMOJI =
            "[\\x{1F000}-\\x{1FAFF}\\x{1F1E6}-\\x{1F1FF}\\x{2600}-\\x{27BF}\\x{2B00}-\\x{2BFF}"
                    + "\\x{2190}-\\x{21FF}\\x{2300}-\\x{23FF}\\x{25A0}-\\x{25FF}\\x{2900}-\\x{297F}"
                    + "\\x{3030}\\x{303D}\\x{3297}\\x{3299}\\x{1F3FB}-\\x{1F3FF}\\x{20E3}\\x{FE0F}\\x{200D}]";

    // Persian/Urdu letters that look like Arabic ones fold onto them: the
    // Persian kaf (U+06A9), Persian yeh (U+06CC) and heh goal (U+06C1) are
    // the same words to a reader, so they are the same words to the rules.
    private static final Pattern PERSIAN_KAF = Pattern.compile("\\u06A9");
    private static final Pattern PERSIAN_YEH = Pattern.compile("\\u06CC");
    private static final Pattern HEH_GOAL = Pattern.compile("\\u06C1");
    private static final Pattern DIACRITICS = Pattern.compile("[\\u064B-\\u065F\\u0670\\u0640]");
    // Every invisible format character goes: soft hyphen, the arabic letter
    // mark, invisible operators and tag characters are all Cf; the combining
    // grapheme joiner, the Mongolian vowel separator, variation selectors and
    // the extended Arabic/Quranic marks are not, so they are listed. None of
    // them carries meaning in a comment, and each one split a severe-profanity
    // word past the rule. Mirrors normalizeForRules in policy.ts.
    private static final Pattern INVISIBLES = Pattern.compile(
            "[\\p{Cf}\\u034F\\u180E\\uFE00-\\uFE0F\\x{E0100}-\\x{E01EF}"
                    + "\\u0610-\\u061A\\u06D6-\\u06DC\\u06DF-\\u06E4\\u06E7\\u06E8"
                    + "\\u06EA-\\u06ED\\u08D3-\\u08E2]");
    private static final Pattern EMOJI_RUN = Pattern.compile(EMOJI + "+");
    private static final Pattern APOSTROPHES = Pattern.compile("[\\u2018\\u2019\\u02BC`\\u00B4]");
    private static final Pattern ALEF_FORMS = Pattern.compile("[\\u0623\\u0625\\u0622\\u0671]");
    private static final Pattern ALEF_MAQSURA = Pattern.compile("\\u0649");
    private static final Pattern MULTI_DOT = Pattern.compile("\\.{2,}");
    // Punctuation between Arabic letters is obfuscation, never spelling: up
    // to three marks in a row go, so a word split by the Arabic semicolon,
    // question mark, ! : ' " = # @ % & ^ , or the older symbol set rejoins.
    // The Arabic letter on both sides is what keeps an address, a price and a
    // sentence terminator intact. Mirrors normalizeForRules in policy.ts.
    private static final Pattern SYMBOL_INSIDE_ARABIC = Pattern.compile(
            "(?<=\\p{sc=Arabic})[._\\-*\\u2022\\u00B7|/\\\\~+\\u060C\\u061B\\u061F!:;'\"=<>#@%&^,()\\[\\]{}]{1,3}"
                    + "(?=\\p{sc=Arabic})");
    private static final Pattern SPACED_LETTERS =
            Pattern.compile("(?<=^|\\s)(\\p{sc=Arabic}(?:\\s+\\p{sc=Arabic}){2,})(?=$|\\s|[\\u060C,.!?\\u061F])");
    // Case-insensitive like the extension, so a stretched spelling collapses
    // whichever case the repeated letters were typed in.
    private static final Pattern STRETCHED =
            Pattern.compile("(\\p{L})\\1{2,}", Pattern.CASE_INSENSITIVE | Pattern.UNICODE_CASE);
    private static final Pattern WHITESPACE = Pattern.compile("\\s+");

    private TextNormalizer() {
    }

    public static String normalize(String text) {
        if (text == null) {
            return "";
        }
        String out = Normalizer.normalize(text, Normalizer.Form.NFKC);
        out = PERSIAN_KAF.matcher(out).replaceAll("ك");
        out = PERSIAN_YEH.matcher(out).replaceAll("ي");
        out = HEH_GOAL.matcher(out).replaceAll("ه");
        out = DIACRITICS.matcher(out).replaceAll("");
        out = INVISIBLES.matcher(out).replaceAll("");
        out = EMOJI_RUN.matcher(out).replaceAll(" ");
        out = APOSTROPHES.matcher(out).replaceAll("'");
        out = ALEF_FORMS.matcher(out).replaceAll("\u0627");
        out = ALEF_MAQSURA.matcher(out).replaceAll("\u064A");
        out = MULTI_DOT.matcher(out).replaceAll(" ");
        out = SYMBOL_INSIDE_ARABIC.matcher(out).replaceAll("");
        out = resegmentSpacedLetters(out);
        out = STRETCHED.matcher(out).replaceAll("$1");
        out = WHITESPACE.matcher(out).replaceAll(" ");
        out = out.trim();
        return out.length() > RulesData.MAX_TEXT_LENGTH ? out.substring(0, RulesData.MAX_TEXT_LENGTH) : out;
    }

    private static String resegmentSpacedLetters(String text) {
        Matcher matcher = SPACED_LETTERS.matcher(text);
        StringBuffer buffer = new StringBuffer();
        while (matcher.find()) {
            String joined = matcher.group(1).replaceAll("\\s+", "");
            matcher.appendReplacement(buffer, Matcher.quoteReplacement(resegment(joined)));
        }
        matcher.appendTail(buffer);
        return buffer.toString();
    }

    /** Dynamic programming resegmentation: fewest uncovered letters wins. */
    private static String resegment(String joined) {
        int length = joined.length();
        int[] best = new int[length + 1];
        String[] takeWord = new String[length + 1];
        best[length] = 0;
        for (int index = length - 1; index >= 0; index--) {
            int cost = 1 + best[index + 1];
            String word = null;
            for (String candidate : RulesData.SPACED_LETTER_WORDS) {
                if (!joined.startsWith(candidate, index)) {
                    continue;
                }
                int rest = best[index + candidate.length()];
                if (rest < cost) {
                    cost = rest;
                    word = candidate;
                }
            }
            best[index] = cost;
            takeWord[index] = word;
        }
        List<String> words = new ArrayList<>();
        int index = 0;
        while (index < length) {
            String word = takeWord[index];
            int step = word != null ? word.length() : 1;
            words.add(joined.substring(index, index + step));
            index += step;
        }
        return Texts.join(" ", words);
    }
}
