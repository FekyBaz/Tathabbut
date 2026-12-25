"""Quote/reporting protection parity with the extension's classificationText.

The backend used to classify the normalized text directly, so a complaint
about an insult («قال لي انت غبي», a quoted «انت غبي») matched the same
patterns as the insult itself. These cases mirror the extension's behaviour:
reported or quoted abuse is excised, authored abuse still matches, and a
reporting cue cannot launder an attack that follows it.
"""

from tathabbut_api.classifier import classify
from tathabbut_api.schemas import ClassifyRequest

ALL_CATEGORIES = ["harassment", "hate", "threats", "spam"]


def _categories(text: str) -> list[str]:
    response = classify(ClassifyRequest(text=text, enabled_categories=list(ALL_CATEGORIES)))
    return sorted(label.category for label in response.labels)


def test_quoted_only_arabic_insult_is_not_flagged() -> None:
    assert _categories("«انت غبي»") == []


def test_quoted_only_english_insult_is_not_flagged() -> None:
    assert _categories('"You are a moron"') == []


def test_arabic_reporting_is_not_flagged() -> None:
    assert _categories("قال لي انت غبي") == []


def test_english_reporting_is_not_flagged() -> None:
    assert _categories("He said you are a moron") == []


def test_quoted_insult_with_meta_language_is_not_flagged() -> None:
    assert _categories('The comment "you are a moron" was removed') == []


def test_prohibited_insult_is_not_flagged() -> None:
    assert _categories("متقولش لحد انت غبي") == []


def test_explicit_abuse_discussion_is_not_flagged() -> None:
    assert _categories("The phrase you are a moron is an insult") == []


def test_parenthesized_reported_insult_is_not_flagged() -> None:
    assert _categories("(قالي انت غبي)") == []


def test_movie_quote_is_not_flagged() -> None:
    assert _categories("فكرني بالاسطورة ( انت غبي )") == []


def test_direct_insult_still_flagged() -> None:
    assert _categories("انت غبي") == ["harassment"]


def test_emphasis_quotes_do_not_protect_direct_insult() -> None:
    assert _categories('You are a "moron"') == ["harassment"]


def test_reporting_cue_does_not_launder_later_attack() -> None:
    # The cue governs only the predicate it introduces; "hello" is not abuse
    # evidence, so nothing is excised and the authored insult still matches.
    assert _categories("He said hello, you are a moron") == ["harassment"]


def test_first_person_telling_is_authored() -> None:
    assert _categories("I told him you are a moron") == ["harassment"]


def test_reported_threat_is_not_flagged_but_direct_threat_is() -> None:
    assert _categories("قال لي هقتلك") == []
    assert _categories("هقتلك") == ["threats"]
