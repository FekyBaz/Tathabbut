// A real false positive from a Facebook feed: a comment congratulating someone
// on finishing Quran memorisation was hidden. Nothing in it is abusive.
//
// Cause: «فخرا» (pride) is ف + خرا as far as the rule was concerned. The severe
// profanity pattern allowed a one-letter conjunction or preposition in front of
// every token, so a short token sitting at the end of an ordinary word matched.
// The same collision hid «فخره», «وخره», «بخره»، «كخره» and «لخره» through the
// exclamation rules, because «خره» is a token too.
import { describe, expect, it } from "vitest";
import { DEFAULT_SETTINGS, classifyLocally, decidePolicy } from "./policy";

const decide = (text: string) => decidePolicy(classifyLocally(text), DEFAULT_SETTINGS);

const REPORTED_COMMENT = "الحسن السيد\n\nيكفيك فخرا انك تلبس والديك تاج الوقار\nيكفينا حبآ انك شرفتنا وفخورين بيك\nونتمنى نشوف أولادنا ف نفس المكانه\nفاهل القرآن هم أهل الله وخاصته انت ورب الكعبه فائز\nوكما ختمتها والآخرة خير وابقى";

describe("a congratulation is not profanity", () => {
  it("leaves the reported comment visible", () => {
    const decision = decide(REPORTED_COMMENT);
    expect(decision.action).toBe("ALLOW");
    expect(decision.ruleIds).toEqual([]);
  });

  it("leaves the line that fired visible on its own", () => {
    expect(decide("يكفيك فخرا انك تلبس والديك تاج الوقار").action).toBe("ALLOW");
  });

  it.each(["فخرا", "فخري", "فخر", "فخره", "فخورة", "فخار", "مفخر", "فخور",
            "وخره", "وخرة", "بخره", "كخره", "لخره", "فكرا", "فكرة"])(
    "leaves the ordinary word %s visible",
    (word) => {
      expect(decide(word).action).toBe("ALLOW");
    }
  );

  it.each(["خرا", "خره", "خول", "طيز", "وخول", "وطيز", "ونيك", "والنيك",
            "فكسم", "وكسم", "بكسم", "فشرموط", "بالخرا"])(
    "still hides the profanity %s",
    (word) => {
      expect(decide(word).action).toBe("HIDE");
    }
  );
});
