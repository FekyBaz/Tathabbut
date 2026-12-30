// A field report: typing the letter خ followed by a full stop made a comment
// disappear. The cause was not the normalizer turning a partial token into a
// rule match - it was the mockery rule matching a single خ, because
// normalizeForRules collapses a run of three or more identical letters to one.
// The run is the evidence, and it only exists before normalization, so the rule
// now reads it there.
import { describe, expect, it } from "vitest";
import { DEFAULT_SETTINGS, classifyLocally, decidePolicy } from "./policy";

const decide = (text: string) => decidePolicy(classifyLocally(text), DEFAULT_SETTINGS);

describe("a comment being typed is not mockery", () => {
  it.each(["خ", "خ.", "خ. ", "خ .", "خ..", "خ...", "خ.ا", "خ.ب", "خ.م", "خ.؟"])(
    "leaves %s visible",
    (text) => {
      expect(decide(text).action).toBe("ALLOW");
    }
  );

  it("no longer hides a run, because the rule is gone", () => {
    // main's V17 kept the rule for runs of two or more. Removing rule 19
    // supersedes that: a run of خ names nobody, and the rule never hid an
    // abuse comment on the field corpus.
    for (const text of ["خخ", "خخخ", "خخخخخخخ", "خخخخخخ شكرا على الشرح"]) {
      expect(decide(text).action, text).toBe("ALLOW");
    }
  });

  it("no longer hides a run split by separators", () => {
    // The run is the evidence however it is punctuated: spacing, dots,
    // hyphens or tatweel between the letters is the same mockery run, and
    // these forms hid before the lone-letter guard existed.
    for (const text of ["خ خ خ", "خ خ", "خ.خ.خ", "خ-خ-خ", "خـخ", "خــخ شكرا", "خ خخ", "خخ خ"]) {
      expect(decide(text).action, text).toBe("ALLOW");
    }
  });

  it("no longer hides a run split by Arabic punctuation, marks or invisibles", () => {
    // Normalization strips or spaces every one of these separators, so the
    // collapsed «خ» reaches the rule; the raw-text guard has to count the run
    // through them too, or «خ،خ،خ» is a trivial bypass of «خخخ».
    for (const text of [
      "خ،خ،خ", "خ، خ، خ", "خ؛خ؛خ", "خ؟خ؟خ", "خ!خ!خ", "خ/خ/خ", "خ_خ_خ",
      "خًخًخ", "خ\u200Dخ\u200Dخ", "خ\uFE0Fخ", "خ😂خ😂خ", "الإجابة خ،خ،خ غلط"
    ]) {
      expect(decide(text).action, text).toBe("ALLOW");
    }
  });

  it("still leaves a lone letter inside a longer comment visible", () => {
    for (const text of ["الإجابة خ", "الإجابة خ.", "اختر خ أو ص", "خ، خالد جه"]) {
      expect(decide(text).action, text).toBe("ALLOW");
    }
  });

  it("still leaves a word that merely contains the letter visible", () => {
    for (const text of ["خالد", "خبر مهم", "الخ", "مخ"]) {
      expect(decide(text).action, text).toBe("ALLOW");
    }
  });

  it("does not join a lone letter to a following word", () => {
    // A separated run needs the next خ to stand alone too: a lone letter
    // before or after a word that starts with خ is not a run.
    for (const text of ["خ. خالد جه", "خالد خ", "خ خبر", "خبر خ", "الخ الخ", "مخ مخ"]) {
      expect(decide(text).action, text).toBe("ALLOW");
    }
  });
});
