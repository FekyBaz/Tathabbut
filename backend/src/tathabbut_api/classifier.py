import re
import unicodedata

from tathabbut_api.schemas import Category, ClassifyRequest, ClassifyResponse, LabelScore

# Word boundaries are written as letter lookarounds, not as a hand-written set of
# punctuation characters. The extension's rules use (?<!\p{L}) and (?!\p{L})
# (extension/src/policy.ts), so a phrase still matches when it is followed by a
# semicolon, an Urdu full stop or any other character that is not a letter. The
# API used to accept only [\s،,.!?؟] here, which let "هقتلك؛" and "انت غبي؛"
# through while the extension hid them.
WORD_START = r"(?<![^\W\d_])"
WORD_END = r"(?![^\W\d_])"

# Arabic script ranges, standing in for \p{Script=Arabic}: Arabic, Arabic
# Supplement, Arabic Extended-A, and the presentation forms that NFKC leaves alone.
_ARABIC = "\u0600-\u06ff\u0750-\u077f\u08a0-\u08ff\ufb50-\ufdff\ufe70-\ufeff"

# Emoji ranges, standing in for \p{Extended_Pictographic} (Python's re has no
# Unicode property escapes): pictographs, dingbats, symbols, variation selectors,
# keycap combining marks and skin-tone modifiers.
_EMOJI = "\U0001f000-\U0001faff\u2600-\u27bf\u2b00-\u2bff\u20e3\ufe0f\U0001f3fb-\U0001f3ff"

# Vocabulary used to put word boundaries back into a run of single spaced letters
# ("ا ن ت غ ب ي" is انت غبي, not انتغبي), copied from the extension so both
# engines read the same text the same way. Longest match wins.
_SPACED_LETTER_WORDS: tuple[str, ...] = tuple(
    sorted(
        (
            "انتوا", "انتم", "انتي", "انت", "احنا", "انا",
            "غبيه", "غبية", "فاشله", "فاشلة", "تافهه", "تافهة", "حقيره", "حقيرة",
            "متخلف", "متخلفه", "متخلفة", "شرموطه", "شرموطة", "متناك", "عبيط",
            "غبي", "حمار", "فاشل", "اهبل", "هبل", "تافه", "حقير", "جاهل", "كلب",
            "حيوان", "بهيم", "قذر", "وسخ", "زبال", "واطي", "سافل", "عرص", "خول",
            "يا", "كسمك", "كسام", "واطي",
        ),
        key=len,
        reverse=True,
    )
)


def _resegment_spaced_letters(joined: str) -> str:
    """Split a run of joined letters back into words with the extension's DP.

    Dynamic programming, not greedy: "انتواطي" splits as انت + واطي, while greedy
    longest-match would take انتوا first and strand "ط ي". The cost is the number
    of letters no dictionary word covers.
    """
    length = len(joined)
    best = [float("inf")] * (length + 1)
    take: list[str | None] = [None] * (length + 1)
    best[length] = 0
    for index in range(length - 1, -1, -1):
        cost = 1 + best[index + 1]
        word: str | None = None
        for candidate in _SPACED_LETTER_WORDS:
            if not joined.startswith(candidate, index):
                continue
            rest = best[index + len(candidate)]
            if rest < cost:
                cost = rest
                word = candidate
        best[index] = cost
        take[index] = word
    words: list[str] = []
    index = 0
    while index < length:
        word = take[index]
        step = len(word) if word else 1
        words.append(joined[index:index + step])
        index += step
    return " ".join(words)


PATTERNS: dict[Category, tuple[re.Pattern[str], ...]] = {
    "harassment": (
        re.compile(r"\b(?:you are|you're) (?:a|an) (?:moron|idiot|loser)\b", re.IGNORECASE),
        re.compile(r"\b(?:shut up|you are pathetic)\b", re.IGNORECASE),
        re.compile(WORD_START + r"(?:انت|انتي)\s+(?:غبي[هة]?|حمار|فاشل[هة]?)" + WORD_END),
        re.compile(WORD_START + r"يا\s+(?:غبي[هة]?|حمار|فاشل[هة]?)" + WORD_END),
        re.compile(
            WORD_START
            + r"(?:انت|انتي|انتوا|انتم)\s+(?:غبي[هة]?|اهبل|هبل[هة]?|حمار|فاشل[هة]?|تافه[هة]?|حقير[هة]?|جاهل[هة]?)"
            + WORD_END
        ),
        re.compile(
            WORD_START + r"يا\s+(?:اهبل|هبل[هة]?|متخلف[هة]?|تافه[هة]?|حقير[هة]?|جاهل[هة]?)" + WORD_END
        ),
        re.compile(r"(?:عبقري\s+زمانك|عالم\s+زمانك|يا\s+سلام\s+علي\s+(?:الفهم|الذكاء)|ما\s+شاء\s+الله\s+علي\s+(?:الفهم|الذكاء)|فاهمه?\s+اوي|فاكر\s+نفسك\s+مين)"),
        re.compile(r"(?:(?:انت\s+)?(?:مالكش|ملكش)\s+لازم[هة]?|محدش\s+بياخد\s+بكلامك|انت\s+اخر\s+واحد\s+يتكلم|انت\s+متفهمش\s+حاج[هة]?|كلامك\s+يضحك)"),
    ),
    "hate": (
        re.compile(r"\b(?:all|every) (?:members of )?(?:group) are (?:vermin|subhuman)\b", re.IGNORECASE),
    ),
    "threats": (
        re.compile(r"\b(?:i will|i'm going to) (?:kill|hurt|attack) you\b", re.IGNORECASE),
        re.compile(r"\b(?:i will|i'm going to) kill (?:him|her|them)\b", re.IGNORECASE),
        re.compile(
            WORD_START
            + r"(?:هقتلك|هاذيك|هضربك|سوف\s+اقتلك|سوف\s+اذيك|اريد\s+قتلك|عايز\s+اقتلك|عاوز\s+اقتلك)"
            + WORD_END
        ),
        re.compile(WORD_START + r"(?:هقتل|هاذي|هضرب)(?:ه|ها|هم)" + WORD_END),
    ),
    "spam": (
        re.compile(r"\b(?:dm me to claim|guaranteed profit|claim your prize now)\b", re.IGNORECASE),
        re.compile(r"(?:https?://\S+\s*){4,}", re.IGNORECASE),
        re.compile(WORD_START + r"(?:ابعتلي خاص عشان تكسب|اربح الجائزة الان|مبروك كسبت الجائزة)" + WORD_END),
    ),
}


def _normalize_for_rules(text: str) -> str:
    """Normalize the way the local engine does before any rule runs.

    Each step matches a step in ``normalizeForRules`` (extension/src/policy.ts).
    The two engines share a vocabulary, so they have to read the same text the
    same way; anything normalized on one side only is a phrase that side hides
    and this side allows.
    """
    text = unicodedata.normalize("NFKC", text[:4000]).strip()
    text = re.sub(r"[\u064b-\u065f\u0670\u0640]", "", text)
    text = re.sub(r"[\u200b-\u200f\u202a-\u202e\u2060\ufeff]", "", text)
    # Emoji are decoration between words, not word characters: "انت 😂 غبي" is
    # the same attack as "انت غبي".
    text = re.sub(f"[{_EMOJI}]", " ", text)
    # Social feeds mix straight and typographic apostrophes ("you’re"), while the
    # shared English vocabulary is written with the straight form.
    text = re.sub(r"[\u2018\u2019\u02bc`´]", "'", text)
    text = re.sub(r"[أإآٱ]", "ا", text)
    text = re.sub(r"ى", "ي", text)
    # Ellipsis and multi-dot separators between words are spaces, not letters.
    text = re.sub(r"\.{2,}", " ", text)
    # Symbol/dot obfuscation inside an Arabic word: غب.ي, غ*بي, ع.ر.ص.
    text = re.sub(f"(?<=[{_ARABIC}])[._\\-*•·|/\\\\~+،](?=[{_ARABIC}])", "", text)
    # Space-separated single Arabic letters: "ع ر ص", "غ ب ي".
    text = re.sub(
        f"(?<![^\\s])([{_ARABIC}](?:\\s+[{_ARABIC}]){{2,}})(?=\\s|$|[،,.!?؟])",
        lambda match: _resegment_spaced_letters(re.sub(r"\s+", "", match.group(1))),
        text,
    )
    # Collapse stretches of 3+ identical letters (idiooot, غبييي), matching the
    # local engine's reviewed normalization; ordinary doubled letters stay intact.
    text = re.sub(r"([^\W\d_])\1{2,}", r"\1", text)
    return re.sub(r"\s+", " ", text).strip()


# --- classificationText: the extension's quote/reporting protection --------
#
# Ported from classificationText in extension/src/policy.ts (the Android port
# in Classifier.java is the same algorithm). Without it this API flagged the
# complaint about an insult exactly like the insult: «قال لي انت غبي» and a
# quoted «انت غبي» both matched the harassment patterns. The excision is
# span-bounded on purpose - a reporting cue governs only the predicate it
# introduces (measured with this module's own patterns, capped at 40 chars),
# so a cue prefix cannot launder an authored attack later in the sentence.
# The one piece not ported is the body-threat joke report: this starter
# lexicon has no body-part injury pattern for it to protect, so it would be
# dead code here; add it with that pattern if the lexicon grows one.

_REPORTING_CUE = re.compile(
    r"\b(?:he|she|they|someone|somebody|people|everyone|my\s+\w+)\s+"
    r"(?:said|says|told|tells|called|calls|wrote|writes|posted|posts|texted|texts"
    r"|asked|asks|yelled|yells|screamed|screams|quoted|quotes)\b"
    r"|\b(?:post|comment|article|message|text|quote)\s+"
    r"(?:says|said|reads|read|contains|contained|uses|used)\b"
    r"|\b(?:said|says|told|tells|called|calls|wrote|writes|posted|posts|texted|texts"
    r"|quoted|quotes)\s+(?:me|him|her|them|us)\b"
    + "|"
    + WORD_START
    + r"(?:نقل\s+عنه\s+قوله|نقلت\s+عنه\s+قولها|قال\s+لي|قالت\s+لي|قال|قالت|كتب|كتبت|يقال)"
    + WORD_END
    + "|"
    + WORD_START
    + r"(?:ال)?(?:تعليق|منشور|مقال|كلمة)\s+(?:بيقول|يقول|تقول|مكتوب(?:\s+فيه)?|فيه)"
    + WORD_END
    + r"|\b(?:howa|heya|homma)\s+(?:2al|2alet|katab|katbet)\b"
    + r"|\b(?:he|she|they)\s+(?:thinks?|believes?|claims?)\b",
    re.IGNORECASE,
)

_QUOTE_META_CUE = re.compile(
    r"\b(?:word|term|phrase|slur|insult|quote|quoted|example|discussion|article|comment|post"
    r"|message|text|language|said|says|told|tells|called|calls|wrote|writes|posted|posts"
    r"|reported|removed|deleted|moderated|unacceptable|offensive|abusive)\b"
    + "|"
    + WORD_START
    + r"(?:قال|قالت|كتب|كلمة|شتيمة|اهانة|مقال|منشور|تعليق|لغة|حذف|ازال|اتحذف|اتحذفت"
    r"|اتحذفوا|اتشال|اتشالت|اتمسح|اتمسحت)"
    + WORD_END,
    re.IGNORECASE,
)

_EXPLICIT_ABUSE_DISCUSSION = re.compile(
    r"\b(?:the\s+)?(?:word|term|phrase|slur|insult|example)\b[^.!?؟]{0,120}"
    r"\b(?:is|was|means|refers\s+to|can\s+be|counts\s+as)\b[^.!?؟]{0,80}"
    r"\b(?:insult|insulting|slur|abuse|offensive|abusive|harmful)\b",
    re.IGNORECASE,
)

_PROHIBITED_REPORTED = re.compile(
    WORD_START
    + r"(?:عمرك\s+ما\s+(?:قلت|قولت)|متقولش(?:\s+لحد)?|ما\s+تقولش(?:\s+لحد)?"
    r"|ماينفعش\s+تقول(?:\s+لحد)?|لا\s+تقول(?:\s+لحد)?)\s+[^.!?\n،,]{1,60}"
    + WORD_END
)

_MOVIE_QUOTE = re.compile(
    r"(?:فكرني\s+ب[^()]{0,60}|زي\s+فيلم[^()]{0,60}|في\s+مسلسل[^()]{0,60}"
    r"|في\s+الاسطور[هة][^()]{0,40})\([^)]*\)"
)

_PAREN_SAID = re.compile(r"\(\s*(?:قولتلك|قلتلك|قالي)\b[^)]*\)")

_QUOTED_SEGMENT = re.compile(r"""["“”«»][^"“”«»]*["“”«»]|'[^']*'""")
_QUOTE_CHARS = re.compile(r'["“”«»]')
_TERMINAL_QUOTE_TAIL = re.compile(r"""[.!?؟]\s*['"“”«»]\s*$""")
_SENTENCE_SPLIT = re.compile(r"(?<=[.!?؟\n])")
_FIRST_PERSON_LEAD = re.compile(r"(?:^|\bthen\s+)i\s*$|(?:^|\s)(?:انا|احنا)\s*$", re.IGNORECASE)

# Words that can sit between a reporting cue and the predicate it governs.
_CUE_CONNECTORS = tuple(
    sorted(
        (
            "لها", "لهم", "ليهم", "ليه", "ليا", "لنا", "لهن", "هن", "كم", "كن", "نا", "يه", "حد",
            "له", "لك", "لي", "عنه", "عنها", "عليه", "عليها", "بيه", "بها", "منه", "منها",
            "انه", "انها", "انهم", "انهو", "انك", "اني", "انا", "ان", "كده", "that", "saying",
        ),
        key=len,
        reverse=True,
    )
)
_CUE_CONNECTOR = re.compile(
    r"^(?:[\s،,:]+|(?:" + "|".join(re.escape(word) for word in _CUE_CONNECTORS) + r")(?![^\W\d_]))"
)
_MAX_GOVERNED_SPAN = 40


def _is_only_quoted_text(text: str) -> bool:
    if not _QUOTED_SEGMENT.search(text):
        return False
    without_quotes = _QUOTED_SEGMENT.sub("", text)
    return re.sub(r"[\s،,.!?؟\"'“”«»]", "", without_quotes) == ""


def _skip_connectors(text: str) -> int:
    index = 0
    for _ in range(8):
        skipped = _CUE_CONNECTOR.match(text[index:])
        if not skipped or skipped.end() == 0:
            break
        index += skipped.end()
    return index


def _governed_span_length(rest: str) -> int:
    """Length of the text a reporting cue governs, from the end of the cue.

    The span is this module's own longest rule match starting there, so it is
    exactly as wide as the abuse evidence and cannot drift from the lexicon.
    """
    start = _skip_connectors(rest)
    governed = rest[start:]
    if governed[:1] in "\"“”«»'":
        quoted = _QUOTED_SEGMENT.match(governed)
        return quoted.end() if quoted else len(governed)
    longest = 0
    for patterns in PATTERNS.values():
        for pattern in patterns:
            match = pattern.match(governed)
            if match and match.end() > longest:
                longest = match.end()
    if longest == 0:
        return 0
    return start + min(longest, _MAX_GOVERNED_SPAN)


def _cut_reported_spans(sentence: str) -> str:
    matches = list(_REPORTING_CUE.finditer(sentence))
    text = sentence
    # Last to first, so an inner cue resolves before an outer one and the
    # offsets collected above stay valid. Spans are blanked in place.
    for match in reversed(matches):
        # "I told him you're pathetic" is authored speech, not reporting.
        if _FIRST_PERSON_LEAD.search(sentence[: match.start()]):
            continue
        cue_end = match.end()
        length = _governed_span_length(sentence[cue_end:])
        if length <= 0:
            continue
        text = text[:cue_end] + " " * length + text[cue_end + length :]
    return re.sub(r"\s+", " ", text).strip()


def _classification_text(normalized: str) -> str:
    """The text the rules actually read, after quote/reporting excision."""
    if _is_only_quoted_text(normalized):
        return ""
    text = _PROHIBITED_REPORTED.sub(" ", normalized)
    text = _MOVIE_QUOTE.sub(" ", text)
    text = _PAREN_SAID.sub(" ", text)
    # Reported spans are cut before the quote handling below, because that
    # block replaces quote characters with spaces and the quoted-span branch
    # would then have nothing left to measure.
    text = " ".join(_cut_reported_spans(sentence) for sentence in _SENTENCE_SPLIT.split(text))
    if _QUOTE_META_CUE.search(text):
        # Preserve a sentence boundary when a quoted segment ends with
        # terminal punctuation, as in the extension.
        text = _QUOTED_SEGMENT.sub(
            lambda segment: " ." if _TERMINAL_QUOTE_TAIL.search(segment.group()) else " ",
            text,
        )
    else:
        # Quotes used for emphasis around a direct insult: You are a "moron".
        text = _QUOTE_CHARS.sub(" ", text)
    discussion = _EXPLICIT_ABUSE_DISCUSSION.search(text)
    if discussion:
        text = text[: discussion.start()] + " " + text[discussion.end() :]
    return re.sub(r"\s+", " ", text).strip()


def classify(request: ClassifyRequest) -> ClassifyResponse:
    """Use conservative rules until an evaluated provider adapter is configured."""
    text = _classification_text(_normalize_for_rules(request.text))
    labels: list[LabelScore] = []
    for category in request.enabled_categories:
        if any(pattern.search(text) for pattern in PATTERNS[category]):
            labels.append(LabelScore(category=category, score=0.90 if category == "threats" else 0.86))
    return ClassifyResponse(labels=labels, provider="local-heuristic")
