import { describe, expect, it } from "vitest";
import { classifyLocally, decidePolicy, DEFAULT_SETTINGS } from "./policy";

function hidden(text: string): boolean {
  return decidePolicy(classifyLocally(text), DEFAULT_SETTINGS).action === "HIDE";
}

describe("congratulation is not profanity", () => {
  // Reported from a real feed: congratulating someone hid the comment as
  // harassment.ar-eg-severe-profanity because «بهنيك» contains «هنيك».
  it.each([
    "بهنيك عليه يا محمد رمضان",
    "بهنيك على النجاح",
    "بهنيك",
    "بنهنيك على التخرج",
    "نهنيك بالنجاح",
    "هنهنيك على الشغل الجديد",
    "هنيك عليه",
    "هنيك بالنجاح",
    "هنيالك يا بطل",
    "هنيئا لك"
  ])("allows %s", (text) => {
    expect(hidden(text)).toBe(false);
  });

  it.each([
    "هنيك",
    "هنيكك",
    "انت نيك",
    "كسمك",
    "انت عرص",
    "بهنيك عليه يا كلب"
  ])("still hides %s", (text) => {
    expect(hidden(text)).toBe(true);
  });

  it("keeps the severe-profanity rule id for a real insult", () => {
    const result = classifyLocally("انت نيك");
    expect(result.matches.map((m) => m.ruleId)).toContain("harassment.ar-eg-severe-profanity");
  });
});
