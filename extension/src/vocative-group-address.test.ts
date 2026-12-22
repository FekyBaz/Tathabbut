import { describe, expect, it } from "vitest";
import { classifyLocally, decidePolicy, DEFAULT_SETTINGS } from "./policy";

function action(text: string): string {
  return decidePolicy(classifyLocally(text), DEFAULT_SETTINGS).action;
}

// Reported from a field sample: a self-directed question under a match post was
// hidden as harassment.ar-eg-insult-ya-name, because the rule read «يا جماعه» as
// the name of the person the insult was aimed at.
describe("a group vocative is not a named target", () => {
  it("allows the reported sentence", () => {
    expect(
      action("هو انا عبيط يا جماعه ولا اهبل ؟؟.بحب دايما اتفرج ع الماتش دا لغاية دلوقت")
    ).toBe("ALLOW");
  });

  it.each([
    "عبيط يا جماعه",
    "عبيط يا شباب",
    "عبيط يا رجاله",
    "عبيط يا جدعان",
    "عبيط يا ناس",
    "عبيط يا جماعة",
    "انا اهبل يا جماعه ولا ايه"
  ])("allows %s", (text) => {
    expect(action(text)).toBe("ALLOW");
  });

  it.each([
    "غبي يا حسن",
    "عبيط يا محمد",
    "انت عبيط يا حسن",
    "غبي يا حسام"
  ])("still hides an insult aimed at a named person: %s", (text) => {
    expect(action(text)).toBe("HIDE");
  });
});
