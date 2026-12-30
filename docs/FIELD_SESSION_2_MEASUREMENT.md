# Session 2 field measurement: what the rules reach on comments nobody on the team wrote

Measured 28 December 2026. This is the only check in the repository against comments written by
people outside the project. Everything else is measured on corpora the rule writer had in hand.

## Input

722 YouTube comments across 21 threads, collected 16 December, labelled by one labeller: 51 abuse,
671 benign. The corpus is private field data and is not in this repository in any ref. Only aggregate
numbers and the four comments already published in `rule-batches.md` appear here.

## What was run

The engine was run fresh on both trees, same settings (`DEFAULT_SETTINGS`: threshold 0.85, all four
categories enabled), importing the rule layer from each tree rather than reading the stored
`engine_action` column:

- **pre-#23** — `fe4c492`, the first parent of `656808a` ("Merge pull request #23 from
  muradpasha2003/v15-hate-group-rules").
- **main** — `8e1c5c7`.

## The result

| | pre-#23 | main |
| --- | --- | --- |
| HIDE, of 722 | 5 | 5 |
| abuse hidden, of 51 | 4 (7.8%) | 4 (7.8%) |
| benign hidden, of 671 | 1 | 1 |
| hides in the eight clean threads | 0 | 0 |
| **rows whose decision differs between the trees** | — | **0** |

**Zero decision changes across 722 comments**, while the rule sources differ by hundreds of lines
(`policy.ts` 648 → 1,072 lines). V15 did not change a single outcome on real comments, and neither
did any batch merged after it.

The one benign hide is the `t07` comment that carries a run of the letter kha inside laughter. The
maintainer ruled twice that a run of kha is mockery and hiding it is intended, so unintended false
positives on this corpus are **0 of 671**.

## What the four caught comments have in common

All four carry an explicit attack token in a shape the rules already own: severe profanity, a
familial slur, a second-person predicate, and an exclamation with a vocative. Nothing here is subtle:
the rules catch abuse that names itself. No comment text is quoted here; the corpus stays private.

## What the 47 missed comments have in common

They are abuse the vocabulary does not mark, in four groups:

- **8 carry the thread's in-group slur**, a comparison of a rival club's supporters to doormen, used
  as a group attack. Thread `t03` is built on that slur and **9 of its 9 abuse comments are missed** —
  the thread is entirely invisible to the engine.
- **3 use a football-crush construction** in which a rival club is the object of a crushing verb. These
  were in the rules for one cycle and were removed on purpose, because without a target they hid
  ordinary sports commentary; the removal is documented in `egyptian-arabic-abuse.ts` and it costs
  these three.
- **7 are laughter and jeering**, a run of laughter letters plus "cannot stop laughing", with the
  insult carried by the thread's context rather than by the words.
- **4 contain a profanity token but no target**, which the target requirement excludes by design.

The remainder is general taunting that no lexical rule separates from ordinary rivalry banter.

## The gap, both numbers side by side

**7.8% of field abuse caught (4 of 51) against 22–26% on the labelled corpora.** Both are real
measurements on real text and they disagree because the corpora differ: the labelled sets contain
comments written to be classified, while the field set is football rivalry where most of the
"abuse" is teasing a rule cannot separate from ordinary speech.

## What this does not answer

The blind adjudication of the flips and disagreements was **not run**: no model route is available to
the agent that ran this measurement, and inventing one would have produced an unverifiable number. The
68-row set (1 engine-hid-but-labelled-benign, 47 labelled-abuse-missed, 20 unchanged controls,
shuffled, text only) is prepared and held outside the repository with its key, so the pass can run
later without rebuilding it.

It also does not answer whether a second detection layer is needed. The misses are dominated by
shapes the rules deliberately do not hide, so this number is a floor on what the rule layer reaches,
not proof that the layer has been exhausted. That is a product decision, not a measurement.
