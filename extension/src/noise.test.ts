import { describe, expect, it } from "vitest";
import { NOISE_THRESHOLDS, classifyNoise } from "./noise";

describe("noise: repeated-token comments", () => {
  it("flags the reported comment: three hundred ه and nothing else", () => {
    const decision = classifyNoise("ه".repeat(300));
    expect(decision.isNoise).toBe(true);
    expect(decision.kind).toBe("letters");
  });

  it.each([
    ["😂".repeat(10), "emoji"],
    ["🔥".repeat(8), "emoji"],
    ["!".repeat(20), "punctuation"],
    ["؟".repeat(12), "punctuation"],
    ["ا".repeat(NOISE_THRESHOLDS.letters), "letters"]
  ])("flags a long run of one token: %s", (text, kind) => {
    const decision = classifyNoise(text);
    expect(decision.isNoise).toBe(true);
    expect(decision.kind).toBe(kind);
  });

  it.each([
    ["هههه", "a short laugh is a normal reaction"],
    ["هههههههه", "still a normal laugh"],
    ["هههههههههههه", "twelve is under the letter threshold"],
    ["هههههههه انت بتضحكني", "laughter followed by words"],
    ["شكرا على الشرح ههههههههههه", "laughter at the end of a real sentence"],
    ["هههههههههههههههههههه 😂😂😂", "two different tokens"],
    ["!!!!!!!!", "short punctuation"],
    ["😂😂😂😂", "short emoji run"],
    ["", "empty"],
    ["   ", "whitespace only"]
  ])("leaves %s visible (%s)", (text) => {
    expect(classifyNoise(text).isNoise).toBe(false);
  });

  it("never treats a run of خ as noise, because that is mockery", () => {
    expect(classifyNoise("خ".repeat(300)).isNoise).toBe(false);
    expect(classifyNoise("خخخخ").isNoise).toBe(false);
  });

  it("does not fire on repeated words", () => {
    expect(classifyNoise("لا لا لا لا لا لا لا لا لا").isNoise).toBe(false);
    expect(classifyNoise("خلص خلص خلص خلص خلص").isNoise).toBe(false);
  });

  it("still fires when the same run is broken by spaces", () => {
    // "هههه هههه هههه هههه هههه" is one token with air in it, not a sentence.
    expect(classifyNoise("هههه هههه هههه هههه هههه").isNoise).toBe(true);
  });
});
