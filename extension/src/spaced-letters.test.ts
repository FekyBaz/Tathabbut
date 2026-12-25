// V17: spaced-letter obfuscation of the severe vocabulary. The resegmenter only
// joins letters through a fixed dictionary, and the dictionary carried the
// suffixed forms («كسمك», «شرموطه») but not the bare ones, so the worst words
// in the lexicon were the ones a commenter could spell past the filter.
import { describe, expect, it } from "vitest";
import { DEFAULT_SETTINGS, classifyLocally, decidePolicy, normalizeForRules } from "./policy";

const decide = (text: string) => decidePolicy(classifyLocally(text), DEFAULT_SETTINGS);

const SPACED_SEVERE: string[] = [
  "ك س م",
  "ش ر م و ط",
  "ق ح ب ه",
  "انت ك س م",
  "ي ا ك س م",
  "ع ا ه ر",
];

const STILL_COVERED: string[] = ["انت غ ب ي", "ع ر ص", "خ و ل"];

describe("V17 spaced-letter obfuscation", () => {
  it("rejoins the bare severe forms", () => {
    for (const text of SPACED_SEVERE) {
      const d = decide(text);
      expect(d.action, text).toBe("HIDE");
    }
  });

  it("keeps the forms that already worked", () => {
    for (const text of STILL_COVERED) {
      expect(decide(text).action, text).toBe("HIDE");
    }
    expect(normalizeForRules("انت غ ب ي")).toBe("انت غبي");
  });

  it("does not turn ordinary spaced text into a hide", () => {
    for (const text of ["ك ل م ه", "ب ي ت", "انت ك د ا", "و ا ح د"]) {
      expect(decide(text).action, text).toBe("ALLOW");
    }
  });
});
