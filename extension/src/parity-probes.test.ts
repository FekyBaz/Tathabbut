// The parity probes are the guard cases the Android differential corpus is
// built from (eval/parity-probes.json, picked up by android/tools/gen-rules.mjs).
// This test pins the extension's own decision for each probe, so changing a
// guard here without regenerating the Android corpus - or changing the probe
// file without the engine agreeing - fails in the extension suite too, not
// only in DiffTest on the JVM side.
import { describe, expect, it } from "vitest";
import probes from "../../eval/parity-probes.json";
import { DEFAULT_SETTINGS, classifyLocally, decidePolicy } from "./policy";

const items = probes.items as Array<{ id: string; text: string; expectedAction?: string }>;

describe("parity probes", () => {
  it("has probes", () => {
    expect(items.length).toBeGreaterThan(0);
  });

  for (const item of items) {
    if (!item.expectedAction) continue;
    it(`${item.id}: ${item.text}`, () => {
      const decision = decidePolicy(classifyLocally(item.text), DEFAULT_SETTINGS);
      expect(decision.action).toBe(item.expectedAction);
    });
  }
});
