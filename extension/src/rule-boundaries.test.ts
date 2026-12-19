import { describe, expect, it } from "vitest";
import {
  EGYPTIAN_ARABIC_PERSONAL_ABUSE_PATTERNS,
  EGYPTIAN_ARABIC_PROFANITY_PATTERNS
} from "./egyptian-arabic-abuse";
import { classifyLocally, decidePolicy, DEFAULT_SETTINGS, ruleSources } from "./policy";

function action(text: string): string {
  return decidePolicy(classifyLocally(text), DEFAULT_SETTINGS).action;
}

const ABUSE_FILE = "extension/src/egyptian-arabic-abuse.ts";
const POLICY_FILE = "extension/src/policy.ts";
const ABUSE_PATTERNS = new Set<RegExp>([
  ...EGYPTIAN_ARABIC_PERSONAL_ABUSE_PATTERNS,
  ...EGYPTIAN_ARABIC_PROFANITY_PATTERNS
]);

// A word boundary written as a list of punctuation characters only accepts the
// characters in the list. «؛» (U+061B), «۔», «٫», «٬» and every other non-letter
// end a phrase for a reader but not for such a rule, so the same comment hides
// with a full stop and passes with a semicolon. The rules below are the ones
// where a second rule with letter lookarounds already covers the phrase, so the
// whitelist cannot open a hole; each is checked by a probe, not by reading it.
const COVERED_ELSEWHERE: ReadonlyMap<string, string> = new Map([
  ["harassment.ar-vocative-3alaq", "harassment.ar-eg-vocative-insult hides «يا علق؛»"],
  ["harassment.ar-second-person-3alaq", "harassment.ar-eg-second-person-insult hides «انت علق؛»"],
  ["harassment.arabizi-second-person-insult", "the trailing \\b already accepts «؛»: «enta 7mar؛» hides"],
  ["harassment.arabizi-third-person-insult", "the trailing \\b already accepts «؛»: «howa 7mar؛» hides"],
  ["harassment.arabizi-eg-profanity", "the trailing \\b already accepts «؛»: «kosomak؛» hides"]
]);

const PUNCTUATION_WHITELIST = /\[[^\]]*،[^\]]*\]/;

describe("word boundaries accept any non-letter", () => {
  it("no rule uses a punctuation whitelist unless another rule covers the phrase", () => {
    const offenders = ruleSources()
      .filter((rule) => PUNCTUATION_WHITELIST.test(rule.pattern.source))
      .filter((rule) => !COVERED_ELSEWHERE.has(rule.ruleId))
      .map((rule) => {
        const file = ABUSE_PATTERNS.has(rule.pattern) ? ABUSE_FILE : POLICY_FILE;
        return `${file} rule ${rule.ruleId}: the boundary is a punctuation whitelist, so a phrase followed by «؛» or any other non-letter passes.\n  pattern: ${rule.pattern.source}\n  fix: use (?<!\\p{L}) / (?!\\p{L}) (or \\P{L} when the whole message must be the word).`;
      });
    expect(offenders).toEqual([]);
  });

  it.each([
    ["غبي؛", "a one-word comment with an Arabic semicolon"],
    ["فاشل؛", "same, another token"],
    ["جاهل؛", "same, another token"],
    ["غبية؛", "same, feminine"],
    ["خروف؛", "same, the standalone kharoof rule"],
    ["اوساخ؛", "same, the second token of that rule"],
    ["؛ده غبي", "a demonstrative put-down with a leading semicolon"]
  ])("hides %s (%s)", (text) => {
    expect(action(text)).toBe("HIDE");
  });

  it.each(["الخروف في المزرعة", "خروف العيد جه", "خمسة", "غبي فيلم مضحك"])(
    "keeps allowing %s",
    (text) => {
      expect(action(text)).toBe("ALLOW");
    }
  );
});
