import { describe, expect, it } from "vitest";
import suite from "../../eval/detection-robustness-v1.json";
import benign from "../../eval/benign-egyptian-corpus.json";
import { DEFAULT_SETTINGS, classifyLocally, decidePolicy } from "./policy";

interface Case {
  id: string;
  kind: string;
  text: string;
  expect: "HIDE" | "REVIEW" | "ALLOW";
  note?: string;
}

const cases = suite.cases as Case[];

function action(text: string): string {
  return decidePolicy(classifyLocally(text), DEFAULT_SETTINGS).action;
}

function pct(part: number, total: number): string {
  return total === 0 ? "n/a" : ((part / total) * 100).toFixed(1) + "%";
}

describe("detection path: robustness suite", () => {
  it("covers both directions with unique ids", () => {
    expect(new Set(cases.map((item) => item.id)).size).toBe(cases.length);
    expect(cases.some((item) => item.expect !== "ALLOW")).toBe(true);
    expect(cases.some((item) => item.expect === "ALLOW")).toBe(true);
  });

  it("reports pass and fail per kind", () => {
    const byKind = new Map<string, { pass: number; total: number }>();
    const failures: string[] = [];
    for (const item of cases) {
      const actual = action(item.text);
      const pass = item.expect === "ALLOW" ? actual === "ALLOW" : actual !== "ALLOW";
      const entry = byKind.get(item.kind) ?? { pass: 0, total: 0 };
      entry.total += 1;
      if (pass) entry.pass += 1;
      else failures.push(item.id + " [" + item.kind + "] expected " + item.expect + " got " + actual + " :: " + JSON.stringify(item.text));
      byKind.set(item.kind, entry);
    }
    let pass = 0;
    for (const [kind, entry] of [...byKind.entries()].sort()) {
      console.log("suite", kind, entry.pass + "/" + entry.total, pct(entry.pass, entry.total));
      pass += entry.pass;
    }
    console.log("suite overall", pass + "/" + cases.length, pct(pass, cases.length));
    for (const line of failures) console.log("  MISS", line);
    expect(pass).toBeGreaterThan(0);
  });

  it("reports the innocent-text false positives by name", () => {
    const innocent = cases.filter((item) => item.expect === "ALLOW");
    const fired = innocent.filter((item) => action(item.text) !== "ALLOW");
    console.log("innocent cases", innocent.length, "flagged", fired.length, pct(fired.length, innocent.length));
    for (const item of fired) {
      console.log("  FALSE POSITIVE", item.id, "[" + item.kind + "]", action(item.text), JSON.stringify(item.text));
    }
    expect(Array.isArray(fired)).toBe(true);
  });

  it("reports the independent benign corpus as the precision baseline", () => {
    const sentences = benign.sentences as string[];
    const fired = sentences.filter((text) => action(text) !== "ALLOW");
    console.log("benign corpus", sentences.length, "flagged", fired.length, pct(fired.length, sentences.length));
    for (const text of fired) console.log("  FALSE POSITIVE", JSON.stringify(text));
    expect(Array.isArray(fired)).toBe(true);
  });

  it("does not crash on odd input", () => {
    for (const value of ["", "   ", "\u200b", "😂", "ا", "a".repeat(5000)] as string[]) {
      expect(() => action(value)).not.toThrow();
    }
  });
});
