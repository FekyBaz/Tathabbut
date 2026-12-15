import { describe, expect, it } from "vitest";
import {
  DEBUG_FLAG_KEY,
  STATUS_KEY,
  describeReason,
  formatStatusAge,
  isFreshStatus,
  statusViewModel,
  type ContentStatus
} from "./diagnostics";

function sampleStatus(overrides: Partial<ContentStatus> = {}): ContentStatus {
  return {
    startedAt: 1000,
    settingsOk: true,
    enabled: true,
    threshold: 0.85,
    categories: 4,
    articlesFound: 3,
    evaluated: 3,
    classified: 3,
    hidden: 1,
    skipped: 4,
    skippedUnchanged: 2,
    skippedEmpty: 1,
    skippedDisabled: 0,
    skippedQueueFull: 1,
    lastReason: "rule-match",
    origin: "www.facebook.com",
    updatedAt: 2000,
    ...overrides
  };
}

describe("diagnostics helpers", () => {
  it("reports noise apart from abuse", () => {
    const view = statusViewModel({ snapshot: sampleStatus({ noiseHidden: 2, hidden: 1 }), storageError: false }, "en", 2000);
    expect(view.noise).toBe("2 (noise, not counted as abuse)");
    const quiet = statusViewModel({ snapshot: sampleStatus(), storageError: false }, "en", 2000);
    expect(quiet.noise).toBe("0 (noise, not counted as abuse)");
  });

  it("reports the second axis as review-only, with its labels and no hidden count", () => {
    const quiet = statusViewModel({ snapshot: sampleStatus(), storageError: false }, "en", 2000);
    expect(quiet.axis).toContain("review only");
    expect(quiet.axis).toContain("nothing hidden");
    const firing = statusViewModel(
      { snapshot: sampleStatus({ axisReviews: 2, axisLabels: "vulgar,mockery" }), storageError: false },
      "en",
      2000
    );
    expect(firing.axis).toBe("2 (vulgar,mockery) — review only, nothing hidden");
    const arabic = statusViewModel(
      { snapshot: sampleStatus({ axisReviews: 1, axisLabels: "vulgar" }), storageError: false },
      "ar",
      2000
    );
    expect(arabic.axis).toContain("1 (vulgar)");
    expect(arabic.axis).toContain("بلا إخفاء");
  });


  it("uses stable storage keys", () => {
    expect(DEBUG_FLAG_KEY).toBe("tathabbutDebug");
    expect(STATUS_KEY).toBe("tathabbutStatus");
  });

  it("explains every known outcome reason", () => {
    for (const reason of [
      "rule-match",
      "no-rule-match",
      "below-threshold",
      "category-disabled",
      "filter-disabled",
      "empty-text",
      "unchanged",
      "queue-full",
      "hide-failed",
      "user-revealed",
      "starting"
    ]) {
      const text = describeReason(reason);
      expect(text.length).toBeGreaterThan(reason.length);
    }
    expect(describeReason("something-new")).toBe("something-new");
  });

  it("formats status age without leaking anything", () => {
    expect(formatStatusAge(1000, "en", 1000)).toBe("just now");
    expect(formatStatusAge(1000, "en", 46_000)).toBe("45s ago");
    expect(formatStatusAge(1000, "en", 121_000)).toBe("2m ago");
    expect(formatStatusAge(1000, "en", 3_700_000)).toBe("stale (over an hour old)");
  });

  it("formats status age in Arabic", () => {
    expect(formatStatusAge(1000, "ar", 1000)).toBe("الآن");
    expect(formatStatusAge(1000, "ar", 2000)).toBe("منذ ثانية");
    expect(formatStatusAge(1000, "ar", 3000)).toBe("منذ ثانيتين");
    expect(formatStatusAge(1000, "ar", 6000)).toBe("منذ 5 ثوانٍ");
    expect(formatStatusAge(1000, "ar", 46_000)).toBe("منذ 45 ثانية");
    expect(formatStatusAge(1000, "ar", 121_000)).toBe("منذ دقيقتين");
    expect(formatStatusAge(1000, "ar", 3_700_000)).toBe("قديمة (أقدم من ساعة)");
  });

  it("explains reasons in Arabic", () => {
    expect(describeReason("rule-match", "ar")).toBe("طابقت قاعدة وأُخفي العنصر.");
    expect(describeReason("below-threshold", "ar")).toContain("العتبة");
    expect(describeReason("contextual-rule-match", "en")).toContain("visible for review");
    expect(describeReason("contextual-rule-match", "ar")).toContain("ظاهرًا للمراجعة");
    expect(describeReason("something-new", "ar")).toBe("something-new");
  });

  it("treats missing or stale snapshots as not fresh", () => {
    expect(isFreshStatus(undefined)).toBe(false);
    expect(isFreshStatus(sampleStatus(), 2000 + 60_000)).toBe(true);
    expect(isFreshStatus(sampleStatus(), 2000 + 6 * 60_000)).toBe(false);
  });
});

describe("statusViewModel", () => {
  it("reports a missing snapshot honestly", () => {
    const view = statusViewModel({ snapshot: undefined, storageError: false });
    expect(view.started).toContain("Not reported yet");
    expect(view.articles).toBe("—");
  });

  it("reports a storage failure instead of silence", () => {
    const view = statusViewModel({ snapshot: undefined, storageError: true });
    expect(view.started).toContain("Could not read diagnostic storage");
    expect(view.updated).toBe("—");
  });

  it("labels a stale snapshot as stale while keeping last-known values", () => {
    const view = statusViewModel(
      { snapshot: sampleStatus(), storageError: false },
      "en",
      2000 + 10 * 60_000
    );
    expect(view.started).toContain("stale");
    expect(view.articles).toBe("3");
    expect(view.source).toBe("www.facebook.com");
  });

  it("renders a fresh snapshot with its reporting site", () => {
    const view = statusViewModel(
      { snapshot: sampleStatus(), storageError: false },
      "en",
      2000 + 10_000
    );
    expect(view.started).toContain("Running since");
    expect(view.settings).toContain("threshold 0.85");
    expect(view.counts).toBe("3 / 3 / 1 / 4");
    expect(view.skips).toBe("2 unchanged · 1 empty · 0 disabled · 1 queue-full · 0 hide-failed");
    expect(view.source).toBe("www.facebook.com");
  });

  it("renders a fresh snapshot in Arabic", () => {
    const view = statusViewModel(
      { snapshot: sampleStatus(), storageError: false },
      "ar",
      2000 + 10_000
    );
    expect(view.started).toContain("يعمل منذ");
    expect(view.settings).toContain("العتبة");
    expect(view.reason).toContain("أُخفي");
    expect(view.source).toBe("www.facebook.com");
  });
});
