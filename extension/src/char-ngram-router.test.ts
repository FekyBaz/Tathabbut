import { describe, expect, it } from "vitest";
import {
  DEFAULT_CHAR_NGRAM_MODEL,
  extractCharNgrams,
  routeWithCharNgrams,
  type CharNgramModel
} from "./char-ngram-router";

describe("char-ngram-router (v0.4 REVIEW/labeling-only)", () => {
  it("extracts deterministic char 3-5-grams after normalizeForRules", () => {
    const a = extractCharNgrams("أهلاً   بكم!!");
    const b = extractCharNgrams("اهلا بكم!!");
    expect(a.size).toBeGreaterThan(0);
    expect([...a.entries()]).toEqual([...b.entries()]);
    expect(extractCharNgrams("   ").size).toBe(0);
  });

  it("stays inert on rules-ALLOW with the untrained skeleton model", () => {
    const res = routeWithCharNgrams("يوم جميل النهاردة", "ALLOW", DEFAULT_CHAR_NGRAM_MODEL);
    expect(res.version).toBe("0.4.0-skeleton");
    expect(res.route).toBe("ALLOW");
    expect(res.reason).toBe("skeleton-untrained");
    expect(res.score).toBe(0);
  });

  it("forwards rules-REVIEW even with the untrained skeleton model", () => {
    const res = routeWithCharNgrams("كلام ملتبس", "REVIEW", DEFAULT_CHAR_NGRAM_MODEL);
    expect(res.route).toBe("REVIEW");
    expect(res.reason).toBe("rules-review");
  });

  it("routes gray-zone and high-score rules-ALLOW comments to REVIEW and NEVER returns HIDE", () => {
    const trained: CharNgramModel = {
      version: "0.4.0-test",
      bias: -0.5,
      weights: { " وحش": 1.2, "وحش ": 1.2, "انت": 0.4 },
      minN: 3,
      maxN: 5,
      reviewLow: 0.35,
      reviewHigh: 0.75
    };

    const benign = routeWithCharNgrams("صباح الخير", "ALLOW", trained);
    expect(benign.route).toBe("REVIEW"); // sigmoid(-0.5) ≈ 0.3775 in gray-zone [0.35, 0.75)
    expect(benign.reason).toBe("gray-zone");

    const strong = routeWithCharNgrams("انت وحش", "ALLOW", trained);
    expect(strong.score).toBeGreaterThanOrEqual(0.75);
    expect(strong.route).toBe("REVIEW");
    expect(strong.reason).toBe("above-review");
    expect(strong.mildHostility).toBe(strong.score);
    expect(strong.route).not.toBe("HIDE" as string);

    const lowModel: CharNgramModel = { ...trained, bias: -3.0 };
    const clean = routeWithCharNgrams("صباح الخير", "ALLOW", lowModel);
    expect(clean.route).toBe("ALLOW");
    expect(clean.reason).toBe("below-review");
  });
});
