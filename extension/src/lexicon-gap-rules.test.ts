import { describe, expect, it } from "vitest";
import { classifyLocally, decidePolicy, DEFAULT_SETTINGS } from "./policy";

function action(text: string): string {
  return decidePolicy(classifyLocally(text), DEFAULT_SETTINGS).action;
}

// The five forms added after the classification pass. Each one is written so it
// cannot match inside a longer word, and each one has a benign neighbour that
// must stay allowed.
describe("lexicon gaps added from the field list", () => {
  it.each([
    "يا مومسة",
    "انت مومس",
    "مومسات يا مومسات"
  ])("hides %s", (text) => {
    expect(action(text)).toBe("HIDE");
  });

  // The three phrase rules this file used to assert are gone: with no target
  // requirement they hid ordinary sports commentary at 0.93.
  it.each([
    "فشخ الجبهه",
    "فشخنة الاهلي",
    "نقيب المعرضين",
    "فشخنة الاهلي امبارح كانت قاسية",
    "نقيب المعرضين قال كلمة في الافتتاح",
    "فشخوا الفريق في الشوط التاني"
  ])("allows %s now that the phrase rules are gone", (text) => {
    expect(action(text)).toBe("ALLOW");
  });

  it.each([
    "فشخالجبهه",
    "نفشخ الجبهه",
    "فشخنة الاهليج",
    "نخخخمسة",
    "خخخمسة",
    "منقيب المعرضين",
    "خمسة",
    "نقيب",
    "الجبهة",
    "الاهلي كسب امبارح",
    "مومس في فيلم وثائقي"
  ])("allows %s", (text) => {
    expect(action(text)).toBe("ALLOW");
  });

  it("cannot see «خخخمسة»: normalization collapses it to «خمسة»", () => {
    // Kept as a documented decision, not an oversight: the token would have to be
    // read before the 3+ letter collapse, which is a change to every rule.
    expect(action("خخخمسة")).toBe("ALLOW");
  });

  it("does not add the sheep word: the farm post stays allowed", () => {
    expect(action("الخروف في المزرعة")).toBe("ALLOW");
    expect(action("خروف العيد جه")).toBe("ALLOW");
    expect(action("الخرفان في السوق")).toBe("ALLOW");
  });

  it("does not add the dumpster word bare: the place stays allowed", () => {
    expect(action("رمي الزبالة في المزبلة")).toBe("ALLOW");
  });
});
