TATHABBUT: PROTOCOL FOR SAFE RULE CHANGES
=========================================

This is a set of hard rules for changing the detection rules. Two review rounds
both produced regressions that were avoidable. Every rule below comes from a
real failure in this repo, with the real example. Follow them literally.

THE ONE RULE
------------
No rule change is done until it has been measured on three corpora, before and
after, with the numbers in your report:

  A. TARGET  - the sentences the change is meant to fix.
  B. BENIGN  - 150+ ordinary Egyptian sentences that must stay ALLOW.
  C. EVAL    - the project's own eval sets.

If you cannot report before/after numbers, the change is not done.


1. NEVER ADD A COMMON WORD TO A TARGET-FREE LIST
------------------------------------------------
A word that appears in ordinary conversation can never HIDE on its own.

Failure in this repo: «حرام» was added as a target-free severe token in order to
catch «ابن الحرام». Result: حرام عليك، ده حرام، يا حرام، الربا حرام،
الغيبة حرام، فلوس حرام، حرام والله، حرام عليهم، حرام شرعا، حرام تضيع وقتك —
all HIDE at 0.93. Thirteen ordinary sentences broken to catch one.

Test before adding any token: write five ordinary sentences that use it. If you
can write even one, it is not target-free.

Fix the phrase, not the word: add a pattern for «ابن/بنت/ولاد + الحرام». The
familial rule already carries its own حرام entry, so the bare token is not
needed at all.


2. NEVER DELETE A RULE TO FIX A FALSE POSITIVE. DEMOTE IT.
----------------------------------------------------------
The ladder is: target-free -> target-required -> REVIEW -> ALLOW.
Move one step. Never jump to deletion.

Failure in this repo: «مستفز» was deleted from the target-required list, so
انت مستفز، هو مستفز، انت مستفزة all went HIDE -> ALLOW. Coverage lost silently.

Failure in this repo: «شرمط[هة]?» was deleted outright, so انت شرمط became ALLOW.

Failure in this repo: «مريض نفسي» was deleted from the insult list, so it now
ALLOWs instead of REVIEWing. The false hide is gone, but the design decision was
never made and the word is now invisible in an insulting frame.


3. NEVER DELETE A CUE TO FIX ITS BOUNDARY. FIX THE BOUNDARY.
------------------------------------------------------------
Failure in this repo: تعليق، منشور، مقال، كلمة were deleted from the
reporting-cue list because «قال» matched inside «برتقال». That fixed برتقال and
broke reported speech: «التعليق بيقول انت غبي» started hiding the person
quoting.

The bug was the missing word boundary. The cue list was never the problem.


4. NEVER TRUNCATE A SENTENCE. CUT A BOUNDED SPAN.
-------------------------------------------------
Failure in this repo: the reporting cue discards everything after it, so a
prefix launders an attack. «في منشور مكتوب انت غبي يا حيوان» HIDEs at v0.2.0
and ALLOWs now. Anyone can prefix an insult with a cue word and become
invisible.

Cut only the quoted span, and keep the rest of the sentence in classification.


5. EVERY FIX SHIPS WITH ITS SENTENCE AND ITS COUNTER-SENTENCES
--------------------------------------------------------------
A test for the failing sentence alone is not enough. That is exactly how a fix
creates a new false hide while the suite stays green.

Failure in this repo: 570 tests pass, and not one of them contains «حرام عليك».

Required for every change: at least one target test, and at least three benign
counter-tests that must stay ALLOW.


6. USE ALL THREE VERDICTS
-------------------------
HIDE only for strings with no other meaning. REVIEW for strings whose meaning
depends on context. A false HIDE makes people uninstall the filter; a false
REVIEW costs almost nothing, and the sensitivity slider lets the user decide.

Currently misused: مريض نفسي should REVIEW, and escalate to HIDE only inside a
clear insulting frame with a personal target.


7. DON'T CHANGE BEHAVIOUR YOU WEREN'T ASKED TO CHANGE
-----------------------------------------------------
Failure in this repo: the separator normaliser change also merged words across a
period with no space, so «انت غبي.الخ» went HIDE -> ALLOW.

Failure in this repo: removing the hate checkbox from popup.html also made
popup.ts write enabledCategories without "hate" on save, so the rules switch off
in storage for anyone who opens the popup. Removing a UI control is not the same
as keeping the rules live.


8. MEASURE THE WHOLE CORPUS, NOT THE TARGET SENTENCES
-----------------------------------------------------
Both rounds scored well on the sentences being fixed and got worse overall.

Round 2: the benign corpus not-ALLOW count went from 7 to 14. Nine new false
hides, two fixed. The headline was still "3 sections fixed". The corpus is the
honest number.


MANDATORY PROCEDURE FOR EVERY CHANGE
------------------------------------
1. Write down the failing sentences and what each one must become.
2. Write down at least three benign sentences that use the same word or pattern
   innocently.
3. Run both sets on the current build. Record verdict and rule ID for each.
4. Make the smallest change that fixes the target set.
5. Re-run both sets, plus the full benign corpus, plus the eval sets.
6. If any benign sentence regressed, the change is wrong. Revert it and try a
   smaller change.
7. Report a table: sentence, expected, before, after, rule ID. Plus the benign
   not-ALLOW count before and after.


SELF-CHECK BEFORE SAYING DONE
-----------------------------
- Did any word I added or promoted appear in my benign corpus? If yes, stop.
- Did I delete anything rather than demote it? If yes, justify it in writing.
- Did the benign not-ALLOW count go up? If yes, the change failed, whatever it
  fixed.
- Does every fix have a target test AND benign counter-tests?
- Is the change confined to what was asked?


THE BENIGN CORPUS
-----------------
Build it once, check it in under eval/, and treat it as the regression gate.
150 to 300 ordinary Egyptian sentences: prices, weather, work, family, food,
football, religion, animals, mental health, criticism of objects, reported
speech, jokes, and the حرام uses above.

It must contain these, which the engine still gets wrong and should not:
  الفيلم ده غبي
  الموبايل ده غبي
  الشغل ده غبي
  الاسلوب ده غبي
  فشخوا الفريق في الماتش
  الحمار بيشيل تقيل
  خروف العيد جه
  سعر كرتونة البيض
  الست بتشتغل في البيت
  صوته واطي في الميكروفون
  ده فشل كبير في التخطيط

Every run reports the count of benign sentences that are not ALLOW. That number
may not go up. If it goes up, nothing else in the report matters.
