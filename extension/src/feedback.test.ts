import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  FEEDBACK_KEY,
  FEEDBACK_MAX_ENTRIES,
  FEEDBACK_TEXT_LIMIT,
  buildFeedbackExport,
  clearFeedback,
  feedbackFileName,
  normalizeFeedbackText,
  readFeedback,
  recordFeedback,
  sanitizeEntry
} from "./feedback";

let store: Record<string, unknown>;

function installStorageStub(): void {
  const local = {
    get: vi.fn(async (key: string) => (key in store ? { [key]: store[key] } : {})),
    set: vi.fn(async (items: Record<string, unknown>) => {
      Object.assign(store, items);
    })
  };
  (globalThis as unknown as { chrome: unknown }).chrome = {
    storage: { local },
    runtime: { getManifest: () => ({ version: "9.9.9" }) }
  };
}

const input = (text: string, verdict: "correct" | "wrong" = "correct") => ({
  text,
  verdict,
  categories: ["harassment"],
  ruleIds: ["harassment.ar-second-person-basic-insult"],
  threshold: 0.85,
  language: "ar"
});

beforeEach(() => {
  store = {};
  installStorageStub();
});

describe("feedback text handling", () => {
  it("collapses whitespace and caps the stored text", () => {
    expect(normalizeFeedbackText("  انت   غبي \n ده  ")).toBe("انت غبي ده");
    expect(normalizeFeedbackText("ا".repeat(FEEDBACK_TEXT_LIMIT + 50))).toHaveLength(FEEDBACK_TEXT_LIMIT);
  });

  it("records the text, verdict, rules and settings but no identifiers", async () => {
    await recordFeedback(input("انت غبي"), 1000);
    const [entry] = await readFeedback();
    expect(entry.text).toBe("انت غبي");
    expect(entry.verdict).toBe("correct");
    expect(entry.action).toBe("HIDE");
    expect(entry.categories).toEqual(["harassment"]);
    expect(entry.ruleIds).toEqual(["harassment.ar-second-person-basic-insult"]);
    expect(entry.threshold).toBe(0.85);
    expect(entry.extensionVersion).toBe("9.9.9");
    expect(Object.keys(entry).sort()).toEqual([
      "action", "at", "categories", "extensionVersion", "language", "ruleIds", "schema", "text", "threshold", "verdict"
    ]);
  });
});

describe("feedback storage", () => {
  it("replaces the earlier verdict for the same text instead of duplicating it", async () => {
    await recordFeedback(input("انت غبي", "correct"), 1000);
    await recordFeedback(input("انت غبي", "wrong"), 2000);
    const entries = await readFeedback();
    expect(entries).toHaveLength(1);
    expect(entries[0].verdict).toBe("wrong");
    expect(entries[0].at).toBe(2000);
  });

  it("keeps different comments apart", async () => {
    await recordFeedback(input("انت غبي"), 1000);
    await recordFeedback(input("الفيلم ده غبي"), 2000);
    expect(await readFeedback()).toHaveLength(2);
  });

  it("drops the oldest verdicts past the cap", async () => {
    for (let i = 0; i < FEEDBACK_MAX_ENTRIES + 3; i += 1) {
      await recordFeedback(input("تعليق رقم " + i), i + 1);
    }
    const entries = await readFeedback();
    expect(entries).toHaveLength(FEEDBACK_MAX_ENTRIES);
    expect(entries[0].text).toBe("تعليق رقم 3");
  });

  it("ignores an empty or whitespace-only comment", async () => {
    await recordFeedback(input("   "), 1000);
    expect(await readFeedback()).toHaveLength(0);
  });

  it("clears everything on request", async () => {
    await recordFeedback(input("انت غبي"), 1000);
    await clearFeedback();
    expect(await readFeedback()).toHaveLength(0);
  });

  it("returns an empty list when storage holds something unexpected", async () => {
    store[FEEDBACK_KEY] = "not an array";
    expect(await readFeedback()).toEqual([]);
    store[FEEDBACK_KEY] = [{ text: "", verdict: "correct" }, { text: "خد", verdict: "maybe" }, { nope: true }];
    expect(await readFeedback()).toEqual([]);
  });

  it("drops a stored row that is missing its verdict", () => {
    expect(sanitizeEntry({ text: "انت غبي" })).toBeNull();
    expect(sanitizeEntry({ text: "انت غبي", verdict: "correct", at: 5 })?.at).toBe(5);
  });
});

describe("feedback export", () => {
  it("wraps the verdicts with schema and version, and counts them", async () => {
    await recordFeedback(input("انت غبي"), 1000);
    await recordFeedback(input("الفيلم ده غبي", "wrong"), 2000);
    const entries = await readFeedback();
    const exported = buildFeedbackExport(entries, Date.parse("2026-12-11T00:00:00Z"), "9.9.9");
    expect(exported.schema).toBe(1);
    expect(exported.count).toBe(2);
    expect(exported.exportedAt).toBe("2026-12-11T00:00:00.000Z");
    expect(exported.verdicts.map((entry) => entry.verdict)).toEqual(["correct", "wrong"]);
  });

  it("rejects instead of pretending a verdict was stored", async () => {
    const local = (globalThis as unknown as { chrome: { storage: { local: { set: unknown } } } })
      .chrome.storage.local as { set: (items: Record<string, unknown>) => Promise<void> };
    local.set = async () => {
      throw new Error("quota exceeded");
    };
    await expect(recordFeedback(input("انت غبي"), 1000)).rejects.toThrow("quota exceeded");
  });

  it("names the file by date", () => {
    expect(feedbackFileName(Date.parse("2026-12-11T10:00:00Z"))).toBe("tathabbut-verdicts-2026-12-11.json");
  });
});
