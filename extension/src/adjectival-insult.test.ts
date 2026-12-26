// Adjectival insults with a target: the attack fixtures.
//
// The shape under test is an insult adjective («مقرف», «نتن», «تافه», «عبيط»)
// applied to a person, their speech, or their belief, with no vocative «يا»
// and no profanity token. On a 2,021-comment field corpus this shape caught 4
// real abuse comments and fired on none of 1,907 benign ones - and then these
// sentences, which the corpus did not contain, showed it firing on quoted,
// reported and questioned speech.
//
// So: the negatives below are ACTIVE now. They pass today because no such rule
// exists, and they will fail the moment someone adds a naive adjective rule
// without guards. That is the point - a guard nobody tests quietly stops
// working.
//
// The positives are SKIPPED until the REVIEW-tier rule lands (see the spec:
// quote connector guard, question-mark guard, negation guard). Turn that suite
// on in the same commit that adds the rule, and only as REVIEW - never HIDE.
import { describe, expect, it } from "vitest";
import { DEFAULT_SETTINGS, classifyLocally, decidePolicy, shouldHide } from "./policy";

const AT_DEFAULT = { ...DEFAULT_SETTINGS };

function hides(text: string): boolean {
  return shouldHide(classifyLocally(text), AT_DEFAULT);
}

function action(text: string): string {
  return decidePolicy(classifyLocally(text), AT_DEFAULT).action;
}

describe("adjectival insult: must never hide", () => {
  it.each([
    // quoted speech: someone else's insult, reported by the writer
    "واحد قالي دينك مقرف وانا زعلت من الكلام ده",
    // reported and rejected in the same breath
    "في ناس بتقول كلامك تافه وده مش صح",
    // a question with a negative answer
    "هو دينك مقرف؟ لا طبعا",
    // explicit negation
    "مش معنى ان دينك مختلف انه مقرف",
    // self-directed
    "انا شكلي مقرف في الصورة دي",
    // the adjective about a thing, not a person
    "الفيلم ده مقرف بجد",
    // the same possessive construction with a positive adjective
    "دينك محترم وانا بحترمه",
    // the pointing pronoun with no adjective: a company name, not an insult
    "موقع ياهو بيعمل اعلانات كتير",
    // attribution: somebody else's words, which the writer is arguing against
    "على لسانهم دينك مقرف وانا ضد الكلام ده",
    "حسب كلامهم دينك مقرف وده ظلم"
  ])("stays visible: %s", (text) => {
    expect(hides(text)).toBe(false);
  });
});

describe("adjectival insult: bare second person already hides", () => {
  it("hides «انت مقرف بجد»", () => {
    expect(hides("انت مقرف بجد")).toBe(true);
  });
});

describe("adjectival insult: REVIEW tier", () => {
  it("reviews a possessive-targeted insult", () => {
    expect(action("كلامك مقرف ليه كده")).toBe("REVIEW");
  });

  it("reviews a belief-targeted insult", () => {
    expect(action("دا بالنسبه لدينك المقرف متفرضهوش علينا")).toBe("REVIEW");
  });

  it("reviews the feminine forms of every shape", () => {
    // The feminine ending was bound to the last alternative in the list, so
    // these passed until the grouping was fixed.
    expect(action("امك قذرة")).toBe("REVIEW");
    expect(action("تربيتك فاشلة")).toBe("REVIEW");
    expect(action("اخلاقك وسخة")).toBe("REVIEW");
    expect(action("امك دنيئة")).toBe("REVIEW");
    expect(action("شكلك مقرفة")).toBe("REVIEW");
  });

  it("reviews a direct insult that follows a quoted one in the same comment", () => {
    // The first match is quoted and the guard drops it; the second is the
    // writer's own and must survive. A guard that reads only the first match
    // lets the writer hide behind the quote.
    expect(action("واحد قالي دينك مقرف وانا زعلت. بس انا شايف دينك مقرف فعلا")).toBe("REVIEW");
    expect(action("هو دينك مقرف؟ لا، دينك مقرف فعلا")).toBe("REVIEW");
  });

  it("reviews a direct insult after a contrast word in a run-on comment", () => {
    // No full stop, which is how most comments are written: «بس» is the
    // boundary that stops the quoted match from covering the direct one.
    expect(action("واحد قالي دينك مقرف وانا زعلت بس دينك مقرف فعلا")).toBe("REVIEW");
  });

  it("reviews when the question mark asks something else", () => {
    expect(action("دينك مقرف، فهمت؟")).toBe("REVIEW");
    expect(action("دينك مقرف ولا لأ؟")).toBe("REVIEW");
  });

  it("reviews through one filler word and through an emphatic negation", () => {
    expect(action("دينك ده مقرف")).toBe("REVIEW");
    expect(action("كلامك كله مقرف")).toBe("REVIEW");
    expect(action("كلامك بجد مقرف")).toBe("REVIEW");
    // «مش بس» piles on, it does not deny
    expect(action("دينك مش بس مقرف ده نتن كمان")).toBe("REVIEW");
  });

  it("reviews plural, feminine-address and absent-third forms", () => {
    expect(action("كلامكم تافه")).toBe("REVIEW");
    expect(action("اخلاقكي وسخة")).toBe("REVIEW");
    expect(action("كلامها تافه وشكلها مقرف")).toBe("REVIEW");
    expect(action("رأيك تافه")).toBe("REVIEW");
  });

  it("reviews the comparative form", () => {
    expect(action("كلامك اتفه كلام شفته")).toBe("REVIEW");
    expect(action("دينك اقرف دين")).toBe("REVIEW");
  });

  it("reviews an adjective with a pointing pronoun", () => {
    expect(action("نتن ياهو")).toBe("REVIEW");
  });

  it("reviews a no-one-but-you construction", () => {
    expect(action("لا أحد مقرف غيرك دينى دين عز وليس دين مقرف")).toBe("REVIEW");
  });

  it("still never hides a quoted insult, even at REVIEW tier", () => {
    expect(hides("واحد قالي دينك مقرف وانا زعلت من الكلام ده")).toBe(false);
    expect(hides("هو دينك مقرف؟ لا طبعا")).toBe(false);
  });
});
