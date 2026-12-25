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

  it("still leaves a word that merely contains the letter visible", () => {
    for (const text of ["خالد", "خبر مهم", "الخ", "مخ"]) {
      expect(decide(text).action, text).toBe("ALLOW");
    }
  });
});
