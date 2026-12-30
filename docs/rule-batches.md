# Rule batches: what each one bought, and what it cost

Every batch is measured on the same three surfaces before it ships:

1. **The field corpus** — 722 real YouTube comments from 21 threads (session 2) and 262 from session 1. This is the only data the rule writer did not author. Abuse caught is the headline number; benign fired is the price.
2. **The eight zero-abuse threads** (t02, t05, t06, t11, t12, t13, t16, t20). A batch that fires on one of those has bought recall with false positives, whatever else it says.
3. **The regression guards** — the eval benign tree (359 items), the 27 REVIEW-labelled items the engine hides, and the self-written person-directed probes. These are written by the same person who writes the rules, so they are a guard, not evidence.

The corpus labels are one field labeller's reading: 51 abuse, 671 benign, 7.1% abuse density. Football rivalry trolling is in there as abuse, which is looser than the product's own definition, so the absolute number matters less than the delta each batch produces.

## The running table

> **The `engine_action` column in the session-2 field corpus is stale. Do not use it as a baseline.**
> Measured on 28 Dec 2026 against the same 722 comments: 3 rows stored HIDE now ALLOW, 4 stored ALLOW
> now HIDE, and 5 stored NOISE now ALLOW. Reading the stored column understates today's hides and
> misses four of the five. Re-run the engine; see `FIELD_SESSION_2_MEASUREMENT.md`.


| Point | Abuse caught (of 51) | Benign fired (of 671) | Zero-abuse threads hit | Probes caught | Eval benign fired | REVIEW over-hides |
| --- | --- | --- | --- | --- | --- | --- |
| main at d428df8 | 0 | 4 | 0 | 1/12 | 0/359 | 19/27 |
| + #18 (four field misses), measured on d428df8 | **4** | 5 | 0 | 1/12 | 0/359 | 19/27 |
| + batch 1 (person-directed nouns), measured on d428df8 | 4 | 5 | 0 | **10/12** | 0/359 | 19/27 |
| batch 2 (orthographic twins), measured and held | 4 | 5 | 0 | 10/12 | 0/359 | 19/27 |
| **main at c005457 (#18 and #20 merged)** | **4** | **5** | **0** | 1/12 | 0/359 | 19/27 |
| **+ this branch as rebased on c005457** | **4** | **0** (of 670 counted) | **0** | **10/12** | 0/359 | 19/27 |

The first four rows were measured before #18 and #20 merged, each batch alone on d428df8. The last two are measured on the tree that would actually merge: c005457 (main with #18 and #20) as the baseline, then the three commits of this branch on top of it, with the same scripts and the same corpus.

One hit in the field corpus is deliberate and is not counted as a false positive: the «خخخخ» run inside a laugh in t07. The maintainer ruled twice that a run of خ is mockery and hiding it is intended («خخخخ ده ضحك ازاي دي شتيمة», then «اخفي خخخخخخ»), so the rule is doing what he asked and the field labeller's banter reading of that one comment is superseded. Do not read the zero in the benign column and conclude the خ rule is broken when it fires there: it is supposed to. The corpus row carries that ruling in its note, and the eval entry for the خ run records the laughter case as `fire` rather than a known limitation.

## What the numbers say

- **The four field misses in #18 are worth more than any lexicon batch so far.** They move abuse caught from 0 to 4 and cost exactly one benign false positive: «احيه انتو بتحتفلو ع ايه…», where «احيه» is used as an exclamation, not an insult. On the rebased tree that false positive is gone, because the exclamation rule owns «احيه» now.
- **#20 moves nothing here, and that is measured, not assumed.** It touches the content script and the stylesheet only; the rule layer it does not touch. Baseline c005457 reads exactly like the #18 row: 4 caught, 5 benign, 1/12 probes, 19/27 REVIEW.
- **The exclamation batch is the first one that pays on real data.** On the rebased tree it takes benign fired from 5 to 0 of 671 with abuse caught unchanged at 4 of 51, so it removes five false positives and loses no catch. The fifth one, the «خخخخ» run in t07, is not a false positive: hiding it is intended by the maintainer's ruling, and it is excluded from the count.
- **Batch 1 buys nothing on real comments.** None of the 51 abuse comments contains any of its ten words. It only moves the self-written probes, which is precisely the failure mode of measuring against your own sentences.
- **Batch 2 buys nothing anywhere.** كذاب and نذل are real orthographic twins of tokens already present, but no comment in either corpus uses them, so the measurement is flat and the batch is held rather than shipped. Adding it would be growth past what we can measure.
- **The false positives are the interesting part.** All four on main are the same shapes: profanity used as an exclamation («احا انا زملكاوى…»), a mockery run inside laughter («خخخخ» in a joke), a slur word inside ordinary talk («وخره ايه» matching خرا), and a phrase rule firing on the one comment in t03 that objects to the doormen slur («ما لهم البوابين…»). That last one is the shape to design against: a rule that hides someone arguing against the insult. On the rebased tree all five are gone: four by the exclamation rule, and the fifth because the «خخخخ» hit was never a false positive to begin with.

## Where this leaves the ceiling

On this corpus the rules catch 4 of 51 abuse comments — about 8% — against 22.6% on the 1,634-comment sample from 11 December. Both are real numbers on real data and they disagree, because the corpora differ: one is Facebook-style threads with directed insults, the other is football YouTube banter where the "abuse" is mostly rivalry trolling that no lexical rule can separate from ordinary teasing. That gap is the ceiling question, and it is a data question before it is a rule question.

## Batch 4: adjectival insults, REVIEW only (26 Dec 2026)

The field session behind this batch found every true positive firing on a vocative («يا علق», «يا أبو جهل») and every miss to be an adjective aimed at a person with no vocative and no profanity token. Four shapes ship as REVIEW-tier rules - possessive, belief-targeted, no-one-but-you, and adjective + pointing pronoun («نتن ياهو») - behind three guards: a quote connector earlier in the sentence, a question mark in the clause, and a negation before the adjective. None of them can hide: all four are in `CONTEXTUAL_RULE_IDS`, so their score is 0.70 against the 0.85 default threshold.

Measured on 70,869 clean sentences (70,605 Tatoeba + 264 benign Egyptian): HIDE 91 -> 91, REVIEW 3 -> 4 - the one new REVIEW is «نتن ياهو هو مجرم حرب.», a true positive reaching the review tier. On 8,169 labelled offensive rows: HIDE 1,610 -> 1,610, three rows move to REVIEW. On 930 sentences of health/legal prose and 650 of general prose: unchanged.

Review found two defects in the first version, both fixed before merge: the feminine ending was appended to the joined adjective list, so it bound to the last alternative only and «امك قذرة» / «تربيتك فاشلة» passed; and the guard read only the first match, so a comment that reported one insult and then aimed its own let the second one through untouched. Both shapes now have fixtures.

The same fixtures exposed a defect that predates the batch: the second-person insult rule listed the third-person pronouns إنه، إنها، إنهم among its targets, so «إنه غبي» hid as if it had been aimed at the reader. That fix is separate (`502f1e3`); it takes the clean corpus from 101 hides to 91, all ten of them that shape, and costs nothing on the offensive corpus.

## Known gaps

- **The reporting-cue excision has never been exercised by real data.** Disabling `removeSentenceLocalCues(text, REPORTING_CUE)` in `classificationText` changes **0 decisions** on 8,169 labelled rows, 0 on 70,869 clean sentences and 0 on 2,135 Neutral rows, even though 478 labelled rows and 878 clean rows contain a reporting cue. No row in either corpus carries both a reporting cue and an insult token that would otherwise hide. So the mechanism that keeps reported speech visible has only ever been tested by probes we wrote ourselves, and it stays in place for that reason: the corpora cannot tell a genuine report («واحد قالي انت غبي», which must stay visible) from a writer endorsing a reported insult («بيقولوا دينك مقرف وانا موافق معاهم تماما», which should review), and with the cut disabled both flip together. Do not loosen it because it looks harmless - measure that distinction on data that contains it first.

- **Plural address is not covered by the adjectival rules.** «كلامكم تافه» and «دينكم مقرف» pass; the possessives are singular ـك only, and the plural is an ordinary shape in a Facebook argument. Adding it means a plural possessive set (ـكم/ـكن) with its own measurement, because the plural pronoun is also how people address a group they are not insulting.
- **Android parity for the guards is open.** `RulesData.java` carries the four patterns, but `Classifier.java` has no port of `adjectivalGuardsPass`, so on Android a quoted or negated match would reach REVIEW where the extension leaves it visible. The desktop JVM parity probes do not contain a sentence that separates the two, which is why CI is green. Either port the guards or document the divergence at the call site before the rules are considered shipped on both surfaces.

- ~~«انت نتن» does not hide.~~ Closed: `نتن[هة]?` is in `TARGETED_EGYPTIAN_INSULT_LIST`, so «انت نتن»، «يا نتن»، «هو نتن» and «هي نتنة» hide, while «الاكل نتن»، «الريحة نتنة»، «الجو نتن»، «ده نتن»، «الاكل كان نتن جدا» and «السمك ده نتن» stay visible. Measured cost: 0 decision changes on 70,869 clean sentences, 0 on 8,169 labelled rows and 0 on 2,135 Neutral rows - and 0 catches on those corpora too, so the benefit rests on the probes in `ntn-insult.test.ts`.
- **A third-person statement about a person is visible by design after `502f1e3`:** «انها مقرفة» said about a woman no longer hides, while «هي مقرفة» still does. That is the price of removing ten false hides of the same shape, and it is recorded here so nobody re-adds إنه، إنها، إنهم to the second-person rule without reading the corpus diff first.
