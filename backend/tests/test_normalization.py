"""Normalization parity between the API rules and the local engine.

The local engine normalizes typographic apostrophes and letter stretching before
matching (``normalizeForRules`` in ``extension/src/policy.ts``). The API duplicated
the rule vocabulary without those two normalizations, so a comment the extension
hides could be allowed by the API.
"""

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
