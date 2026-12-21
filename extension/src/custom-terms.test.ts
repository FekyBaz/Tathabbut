import { describe, expect, it } from "vitest";
import {
  CUSTOM_TERM_RULE_ID,
  MAX_CUSTOM_TERM_LENGTH,
  MAX_CUSTOM_TERMS,
  foldForCustomTerms,
  matchCustomBlockedTerm,
  normalizeCustomBlockedTerms,
  normalizeCustomTerm
} from "./custom-terms";

describe("custom term normalization", () => {
  it("trims, collapses inner whitespace, and strips control characters", () => {
    expect(normalizeCustomTerm("  spam   links  ")).toBe("spam links");
    expect(normalizeCustomTerm("two\nlines")).toBe("two lines");
    expect(normalizeCustomTerm("\ttabbed\t")).toBe("tabbed");
  });

  it("drops empty entries and terms shorter than two characters", () => {
    for (const raw of ["", "   ", "\n", "a", "ة", "-"]) {
      expect(normalizeCustomTerm(raw), JSON.stringify(raw)).toBeNull();
    }
    expect(normalizeCustomTerm("ab")).toBe("ab");
    expect(normalizeCustomTerm("كل")).toBe("كل");
  });

  it("ignores non-string values instead of coercing them", () => {
    for (const raw of [undefined, null, 42, {}, ["spam"], true]) {
      expect(normalizeCustomTerm(raw)).toBeNull();
    }
  });

  it("caps a long term at the documented limit", () => {
    const long = "a".repeat(120);
    const capped = normalizeCustomTerm(long);
    expect(capped).not.toBeNull();
    expect(capped).toHaveLength(MAX_CUSTOM_TERM_LENGTH);
  });

  it("drops a term that normalizes away to nothing", () => {
    // Diacritics and a lone tatweel are removed by the shared normalizer, so
    // these would otherwise match every comment as an empty string.
    expect(normalizeCustomTerm("َُِّ")).toBeNull();
    expect(normalizeCustomTerm("ــــ")).toBeNull();
    expect(normalizeCustomTerm("\u200b\u200b")).toBeNull();
  });

  it("folds Arabic spelling variants onto one key", () => {
    expect(foldForCustomTerms("أحمد")).toBe(foldForCustomTerms("احمد"));
    expect(foldForCustomTerms("إحمد")).toBe(foldForCustomTerms("احمد"));
    expect(foldForCustomTerms("آدم")).toBe(foldForCustomTerms("ادم"));
    expect(foldForCustomTerms("غبية")).toBe(foldForCustomTerms("غبيه"));
    expect(foldForCustomTerms("مصطفى")).toBe(foldForCustomTerms("مصطفي"));
  });

  it("lowercases for duplicate detection without changing the stored spelling", () => {
    expect(foldForCustomTerms("Spam")).toBe(foldForCustomTerms("SPAM"));
    expect(normalizeCustomTerm("Spam")).toBe("Spam");
  });

  it("deduplicates a list on the folded form and keeps the first spelling", () => {
    const terms = normalizeCustomBlockedTerms(["spam", "SPAM", "Spam", "أحمد", "احمد", "غبية", "غبيه"]);
    expect(terms).toEqual(["spam", "أحمد", "غبية"]);
  });

  it("drops empty, short and non-string entries from a stored list", () => {
    expect(normalizeCustomBlockedTerms(["", "a", "  ", null, 7, "ok", "fine"])).toEqual(["ok", "fine"]);
    expect(normalizeCustomBlockedTerms("spam")).toEqual([]);
    expect(normalizeCustomBlockedTerms(undefined)).toEqual([]);
  });

  it("caps a stored list at fifty terms, in order", () => {
    const many = Array.from({ length: MAX_CUSTOM_TERMS + 25 }, (_, index) => "term" + index);
    const normalized = normalizeCustomBlockedTerms(many);
    expect(normalized).toHaveLength(MAX_CUSTOM_TERMS);
    expect(normalized[0]).toBe("term0");
    expect(normalized[MAX_CUSTOM_TERMS - 1]).toBe("term" + (MAX_CUSTOM_TERMS - 1));
  });

  it("produces the same normalized list when applied twice", () => {
    const once = normalizeCustomBlockedTerms(["  spam ", "SPAM", "a", "أحمد", "احمد"]);
    expect(normalizeCustomBlockedTerms(once)).toEqual(once);
  });
});

describe("matchCustomBlockedTerm", () => {
  it("returns the term as the user wrote it, not the normalized form", () => {
    expect(matchCustomBlockedTerms("I hate SPAM bots", ["Spam"])).toBe("Spam");
    expect(matchCustomBlockedTerms("كلام عن أحمد", ["احمد"])).toBe("احمد");
  });

  it("matches Arabic alef variants in both directions", () => {
    for (const [text, term] of [
      ["كلام عن أحمد", "احمد"],
      ["كلام عن احمد", "أحمد"],
      ["إبراهيم هنا", "ابراهيم"],
      ["ابراهيم هنا", "إبراهيم"],
      ["آدم وصل", "ادم"]
    ]) expect(matchCustomBlockedTerms(text, [term]), text + " / " + term).not.toBeNull();
  });

  it("matches ة and ه spellings of the same word", () => {
    expect(matchCustomBlockedTerms("الكلمة غبية", ["غبيه"])).not.toBeNull();
    expect(matchCustomBlockedTerms("الكلمة غبيه", ["غبية"])).not.toBeNull();
  });

  it("ignores diacritics, tatweel, zero-width marks and emoji separators", () => {
    expect(matchCustomBlockedTerms("غَـبِـيَّـة", ["غبية"])).not.toBeNull();
    expect(matchCustomBlockedTerms("انت 😂 غبي", ["انت غبي"])).not.toBeNull();
    // A zero-width joiner inside a word is removed, not turned into a space, so
    // the word still matches as one word.
    expect(matchCustomBlockedTerms("غ\u200cب\u200cي", ["غبي"])).not.toBeNull();
  });

  it("is case-insensitive for English", () => {
    expect(matchCustomBlockedTerms("this is SPAM", ["spam"])).toBe("spam");
    expect(matchCustomBlockedTerms("An Idiot wrote this", ["idiot"])).toBe("idiot");
    expect(matchCustomBlockedTerms("CLICKBAIT headline", ["clickbait"])).toBe("clickbait");
  });

  it("matches whole words only, never inside a longer word", () => {
    // English: no match when the letters are part of a longer word.
    for (const text of ["concatenate the files", "category theory", "testing the build", "spammer account"]) {
      expect(matchCustomBlockedTerms(text, ["cat", "test", "spam"]), text).toBeNull();
    }
    // Arabic: "كلب" must not fire inside "كلبش" (handcuffed) or "الكلبش".
    expect(matchCustomBlockedTerms("اتكلبش", ["كلب"])).toBeNull();
    expect(matchCustomBlockedTerms("الكلبش", ["كلب"])).toBeNull();
    expect(matchCustomBlockedTerms("يا كلب", ["كلب"])).toBe("كلب");
    // Punctuation and digits are not letters, so they still allow a match.
    expect(matchCustomBlockedTerms("قال: كلب!", ["كلب"])).toBe("كلب");
    expect(matchCustomBlockedTerms("spam, spam", ["spam"])).toBe("spam");
  });

  it("matches whole phrases but not their run-together form", () => {
    expect(matchCustomBlockedTerms("this is a bad word here", ["bad word"])).toBe("bad word");
    expect(matchCustomBlockedTerms("this is a badword here", ["bad word"])).toBeNull();
    expect(matchCustomBlockedTerms("انت غبي جدا", ["انت غبي"])).toBe("انت غبي");
  });

  it("treats regex metacharacters as literal text, never as syntax", () => {
    const cases: Array<[string, string, boolean]> = [
      ["the token [a-z]+ appears", "[a-z]+", true],
      ["the token abc appears", "[a-z]+", false],
      ["this is (test) here", "(test)", true],
      ["this is test here", "(test)", false],
      ["literal a.*b only", "a.*b", true],
      ["axxb is not the same", "a.*b", false],
      ["alternation test|spam", "test|spam", true],
      ["plain spam only", "test|spam", false],
      ["cost is $5.00 (approx)", "$5.00 (approx)", true],
      ["back\\slash here", "back\\slash", true],
      ["a+b maths", "a+b", true],
      ["aab maths", "a+b", false]
    ];
    for (const [text, term, expected] of cases) {
      expect(matchCustomBlockedTerms(text, [term]) !== null, text + " / " + term).toBe(expected);
    }
  });

  it("never throws and never matches everything for a pathological term", () => {
    // The old failure mode for unescaped input: ".*" or "(" either matches
    // every comment or throws a SyntaxError. Escaped, both are literal.
    expect(matchCustomBlockedTerms("anything at all", [".*"])).toBeNull();
    expect(matchCustomBlockedTerms("a ( b", ["("])).toBeNull(); // shorter than 2 after trim
    expect(matchCustomBlockedTerms("((((((((", ["(("])).not.toBeNull();
    expect(matchCustomBlockedTerms("[[[[", ["[["])).not.toBeNull();
    expect(matchCustomBlockedTerms("\\\\\\\\", ["\\\\"])).not.toBeNull();
  });

  it("stays linear on adversarial input (no catastrophic backtracking)", () => {
    const adversarialText = "(".repeat(4000);
    // Hostile terms that do NOT appear in the text: the point is that a literal
    // matcher rejects them immediately instead of exploring backtracking states.
    const adversarialTerms = ["(.*)", "(.*)*", "a+a+a+a+a+", "([", "]{", "(?:x+)+y"];
    const started = Date.now();
    for (let run = 0; run < 20; run += 1) {
      expect(matchCustomBlockedTerms(adversarialText, adversarialTerms)).toBeNull();
    }
    const elapsed = Date.now() - started;
    // Twenty scans of a 4000-character comment against four hostile terms. A
    // backtracking matcher would not finish this at all; a literal one is
    // microseconds, so the bound only has to catch a pathological regression.
    expect(elapsed).toBeLessThan(1000);
  });

  it("returns null for empty or unusable input", () => {
    expect(matchCustomBlockedTerms("", ["spam"])).toBeNull();
    expect(matchCustomBlockedTerms("   ", ["spam"])).toBeNull();
    expect(matchCustomBlockedTerms("spam", [])).toBeNull();
    expect(matchCustomBlockedTerms("spam", [""])).toBeNull();
    expect(matchCustomBlockedTerms("spam", ["a"])).toBeNull();
    expect(matchCustomBlockedTerms("spam", [null as unknown as string])).toBeNull();
  });

  it("works with exactly the capped number of terms", () => {
    const terms = Array.from({ length: MAX_CUSTOM_TERMS - 1 }, (_, index) => "keyword" + index);
    terms.push("zebra");
    expect(terms).toHaveLength(MAX_CUSTOM_TERMS);
    expect(matchCustomBlockedTerms("no hit here", terms)).toBeNull();
    // The last entry of a full list is still scanned.
    expect(matchCustomBlockedTerms("a zebra appears", terms)).toBe("zebra");
  });

  it("follows the letter boundary the policy asked for: digits are not letters", () => {
    // Recorded on purpose. The boundary is \p{L}, so "spam" matches "spam2"
    // (a digit is not a letter) while "cat" never matches "concatenate".
    expect(matchCustomBlockedTerms("spam2 account", ["spam"])).toBe("spam");
    expect(matchCustomBlockedTerms("cat2", ["cat"])).toBe("cat");
  });

  it("keeps one rule identifier for the policy, diagnostics and verdicts", () => {
    expect(CUSTOM_TERM_RULE_ID).toBe("custom.term");
  });
});

// Small readable alias: every case above reads as "does this text match?".
function matchCustomBlockedTerms(text: string, terms: readonly string[]): string | null {
  return matchCustomBlockedTerm(text, terms);
}
