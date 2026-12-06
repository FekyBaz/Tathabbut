import { describe, expect, it } from "vitest";
import { DEFAULT_SETTINGS, classifyLocally, decidePolicy } from "./policy";
import corpus from "../../eval/benign-egyptian-corpus.json";

describe("Benign Egyptian corpus gate (protocol rule 8)", () => {
  it("contains at least 150 unique ordinary sentences and every mandated item", () => {
    expect(corpus.sentences.length).toBeGreaterThanOrEqual(150);
    expect(new Set(corpus.sentences).size).toBe(corpus.sentences.length);
    for (const m of corpus.mandatedMustInclude) expect(corpus.sentences).toContain(m);
  });

  it("reports benign not-ALLOW count", () => {
    const notAllow: Array<[string, string, string[]]> = [];
    for (const text of corpus.sentences) {
      const d = decidePolicy(classifyLocally(text), DEFAULT_SETTINGS);
      if (d.action !== "ALLOW") notAllow.push([text, d.action, d.ruleIds]);
    }
    console.log("benign total", corpus.sentences.length, "not-ALLOW", notAllow.length);
    for (const [t, a, ids] of notAllow) console.log("  NOT-ALLOW", a, JSON.stringify(ids), JSON.stringify(t));
  });
});
