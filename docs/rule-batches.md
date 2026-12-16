# Rule batches: what each one bought, and what it cost

Every batch is measured on the same three surfaces before it ships:

1. **The field corpus** — 722 real YouTube comments from 21 threads (session 2) and 262 from session 1. This is the only data the rule writer did not author. Abuse caught is the headline number; benign fired is the price.
2. **The eight zero-abuse threads** (t02, t05, t06, t11, t12, t13, t16, t20). A batch that fires on one of those has bought recall with false positives, whatever else it says.
3. **The regression guards** — the eval benign tree (359 items), the 27 REVIEW-labelled items the engine hides, and the self-written person-directed probes. These are written by the same person who writes the rules, so they are a guard, not evidence.

The corpus labels are one field labeller's reading: 51 abuse, 671 benign, 7.1% abuse density. Football rivalry trolling is in there as abuse, which is looser than the product's own definition, so the absolute number matters less than the delta each batch produces.

## The running table

| Point | Abuse caught (of 51) | Benign fired (of 671) | Zero-abuse threads hit | Probes caught | Eval benign fired | REVIEW over-hides |
| --- | --- | --- | --- | --- | --- | --- |
| main at d428df8 | 0 | 4 | 0 | 1/12 | 0/359 | 19/27 |
| + #18 (four field misses) | **4** | 5 | 0 | 1/12 | 0/359 | 19/27 |
| + batch 1 (person-directed nouns) | 4 | 5 | 0 | **10/12** | 0/359 | 19/27 |
| batch 2 (orthographic twins), measured and held | 4 | 5 | 0 | 10/12 | 0/359 | 19/27 |

## What the numbers say

- **The four field misses in #18 are worth more than any lexicon batch so far.** They move abuse caught from 0 to 4 and cost exactly one benign false positive: «احيه انتو بتحتفلو ع ايه…», where «احيه» is used as an exclamation, not an insult.
- **Batch 1 buys nothing on real comments.** None of the 51 abuse comments contains any of its ten words. It only moves the self-written probes, which is precisely the failure mode of measuring against your own sentences.
- **Batch 2 buys nothing anywhere.** كذاب and نذل are real orthographic twins of tokens already present, but no comment in either corpus uses them, so the measurement is flat and the batch is held rather than shipped. Adding it would be growth past what we can measure.
- **The false positives are the interesting part.** All four on main are the same shapes: profanity used as an exclamation («احا انا زملكاوى…»), a mockery run inside laughter («خخخخ» in a joke), a slur word inside ordinary talk («وخره ايه» matching خرا), and a phrase rule firing on the one comment in t03 that objects to the doormen slur («ما لهم البوابين…»). That last one is the shape to design against: a rule that hides someone arguing against the insult.

## Where this leaves the ceiling

On this corpus the rules catch 4 of 51 abuse comments — about 8% — against 22.6% on the 1,634-comment sample from 11 December. Both are real numbers on real data and they disagree, because the corpora differ: one is Facebook-style threads with directed insults, the other is football YouTube banter where the "abuse" is mostly rivalry trolling that no lexical rule can separate from ordinary teasing. That gap is the ceiling question, and it is a data question before it is a rule question.
