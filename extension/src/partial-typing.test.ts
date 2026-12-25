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

  it("still hides a run of two or more", () => {
    for (const text of ["خخ", "خخخ", "خخخخخخخ", "خخخخخخ شكرا على الشرح"]) {
      expect(decide(text).action, text).toBe("HIDE");
    }
  });

  it("still hides a run split by separators", () => {
    // The run is the evidence however it is punctuated: spacing, dots,
    // hyphens or tatweel between the letters is the same mockery run, and
    // these forms hid before the lone-letter guard existed.
    for (const text of ["خ خ خ", "خ خ", "خ.خ.خ", "خ-خ-خ", "خـخ", "خــخ شكرا", "خ خخ", "خخ خ"]) {
      expect(decide(text).action, text).toBe("HIDE");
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
