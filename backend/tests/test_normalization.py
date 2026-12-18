"""Normalization parity between the API rules and the local engine.

The local engine normalizes typographic apostrophes and letter stretching before
matching (``normalizeForRules`` in ``extension/src/policy.ts``). The API duplicated
the rule vocabulary without those two normalizations, so a comment the extension
hides could be allowed by the API.
"""

import pytest

from tathabbut_api.classifier import classify
from tathabbut_api.schemas import ClassifyRequest

ALL_CATEGORIES = ["harassment", "hate", "threats", "spam"]


def _predicted(text: str) -> list[str]:
    response = classify(ClassifyRequest(text=text, enabled_categories=list(ALL_CATEGORIES)))
    return sorted(label.category for label in response.labels)


def test_typographic_apostrophe_matches_the_straight_quote_rule() -> None:
    assert _predicted("You\u2019re an idiot") == ["harassment"]
    assert _predicted("You're an idiot") == ["harassment"]


def test_stretched_letters_match_reviewed_vocabulary() -> None:
    assert _predicted("You are an idiooot") == ["harassment"]


def test_benign_text_and_doubled_letters_stay_unclassified() -> None:
    assert _predicted("You\u2019re a legend, see you at 3") == []
    assert _predicted("You are all idiomatic about it") == []


# The extension's rules end on (?<!\p{L}) and (?!\p{L}), so a phrase still
# matches when the next character is a semicolon or any other non-letter. The
# API used to accept only [\s،,.!?؟] as a boundary, which let the same phrases
# through; every case below is hidden by extension/src/policy.ts.
BOUNDARY_CASES = [
    ("انت غبي؛", ["harassment"]),          # U+061B Arabic semicolon
    ("انت غبي۔", ["harassment"]),          # U+06D4 Urdu full stop
    ("انت غبي٫", ["harassment"]),          # U+066B Arabic decimal separator
    ("انت غبي٬", ["harassment"]),          # U+066C Arabic thousands separator
    ("انت غبي؛؛", ["harassment"]),
    ("يا غبي؛", ["harassment"]),
    ("هقتلك؛", ["threats"]),
    ("ابعتلي خاص عشان تكسب؛", ["spam"]),
]

# Each of these is a normalization step in the extension's normalizeForRules.
OBFUSCATION_CASES = [
    ("انت غ.بي", ["harassment"]),   # dot between the letters of the word
    ("انت غ*بي", ["harassment"]),   # any symbol between Arabic letters
    ("انت 😂 غبي", ["harassment"]),  # emoji is a separator, not a letter
    ("انت غ ب ي", ["harassment"]),  # single spaced letters put back together
    ("انت..غبي", ["harassment"]),   # multi-dot separator
    ("انت غبييي", ["harassment"]),  # stretched letters
]

# Text that must stay allowed after both changes: a rule that fires on any of
# these is a false positive, which is worse than the miss it would fix.
BENIGN_CASES = [
    "هذا سؤال غبي لكنه يستحق النقاش",
    "أنا غبي أحيانا",
    "انت مش غبي",
    "You’re a legend, see you at 3",
]


@pytest.mark.parametrize("text, expected", BOUNDARY_CASES + OBFUSCATION_CASES)
def test_punctuation_and_obfuscation_match_what_the_extension_hides(
    text: str, expected: list[str]
) -> None:
    assert _predicted(text) == expected


@pytest.mark.parametrize("text", BENIGN_CASES)
def test_benign_text_stays_allowed_after_boundary_and_obfuscation_parity(text: str) -> None:
    assert _predicted(text) == []
