// V17: an accusation of lying or theft aimed at a person. The pronoun is the
// target, so the words on their own stay allowed. The measured cost of this
// rule on 79,066 sentences (8,169 corpus rows, the 264 benign corpus and
// 70,633 Tatoeba sentences) is one decision: a corpus row that moves from
// ALLOW to HIDE. It fires on nothing else in any of them.
import { describe, expect, it } from "vitest";
import { DEFAULT_SETTINGS, classifyLocally, decidePolicy } from "./policy";

const decide = (text: string) => decidePolicy(classifyLocally(text), DEFAULT_SETTINGS);

const TARGETED: string[] = [
  "انت كذاب",
  "الراجل ده ك.ذ.اب وحرامي",
  "البت دي حراميه ونصابه",
  "هو حرامي وبياخد حق الناس",
];

const NOT_TARGETED: string[] = [
  "كذاب",
  "حرامي",
  "الفيلم ده عن كذاب بيضحك على الناس",
  "القصة بتحكي عن حرامي اتصلح حاله",
  "انت مش كذاب",
];

describe("V17 targeted accusation", () => {
  it("hides an accusation aimed at a person", () => {
    for (const text of TARGETED) {
      const d = decide(text);
      expect(d.action, text).toBe("HIDE");
      expect(d.ruleIds, text).toContain("harassment.ar-targeted-liar-thief");
    }
  });

  it("leaves the words alone when nobody is the target", () => {
    for (const text of NOT_TARGETED) {
      expect(decide(text).action, text).not.toBe("HIDE");
    }
  });
});
