// V16: the racial/ethnic register. Positives are real sentences from the
// external Egyptian corpus that the engine missed before this rule set
// (IbrahimAmin/egyptian-arabic-hate-speech, MIT); the probes are the shapes
// that break the naive version - the animal sentence that uses «الأسود» for
// lions, the religious «كلنا عبيد ربنا», a country name where the rule needs a
// people noun, and counterspeech about a slur.
import { describe, expect, it } from "vitest";
import { DEFAULT_SETTINGS, classifyLocally, decidePolicy } from "./policy";

const decide = (text: string) => decidePolicy(classifyLocally(text), DEFAULT_SETTINGS);

const TARGETED_SLUR: string[] = [
  "انت زنجي ومش فاهم حاجة",
  "يا زنجي ارجع بلدك",
  "هما الزنوج دول مش بشر",
  "الزنوج دول لازم يتلموا في مكان واحد",
];

const GROUP_DEHUMANISER: string[] = [
  "الزنوج دول زيهم زي القرود مش فاهمين اي حاجه",
  "هو كل السعودين كده ريحتهم وسخه",
  "الهنود مبيستحموش ريحتهم صعبه",
  "الناس السود دول مينفعش يتعاملوا غير معامله العبيد",
  "الخلايجة كلهم بهائم ومش عارفين حاجة",
];

const PROBES: string[] = [
  // «الأسود» here is lions, not people.
  "الأسود والنمور والحيوانات دي تعتبر حيوانات مفترسه وبتتربى في البيت",
  // Religious slavery, not racial abuse.
  "كلنا عبيد ربنا سواء مسلم أو مسيحي",
  // A country, not a people noun.
  "السعودية بلد جميل وفيها أماكن كتير",
  "حكومة السعودية أعلنت ميزانية جديدة",
  // Ordinary animal talk.
  "القرود بتاكل موز في حديقة الحيوان",
  // Counterspeech about the slur.
  "مقال بيقول إن الزنوج حيوانات وده كلام غلط",
  // Negated predicate.
  "الزنوج مش حيوانات ومش اقل من حد",
];

// Deliberately outside the rule: a nationality plus an ordinary insult carries
// no dehumanising predicate, and whether criticism of a people is hidden is a
// product decision rather than something a rule should settle on its own.
const NATIONALITY_INSULT_NOT_TARGETED = [
  "الشعب السوداني ده متخلف وبيحب ينافق",
];

describe("V16 ethnic register", () => {
  it("hides targeted racial slurs", () => {
    for (const text of TARGETED_SLUR) {
      const d = decide(text);
      expect(d.action, text).toBe("HIDE");
      expect(d.ruleIds, text).toContain("hate.ethnic-slur-targeted");
    }
  });

  it("hides an ethnic group with a dehumanising predicate", () => {
    for (const text of GROUP_DEHUMANISER) {
      const d = decide(text);
      expect(d.action, text).toBe("HIDE");
      expect(d.ruleIds, text).toContain("hate.ethnic-group-dehumanizer");
    }
  });

  it("does not treat a nationality insult as dehumanisation", () => {
    for (const text of NATIONALITY_INSULT_NOT_TARGETED) {
      expect(decide(text).action, text).not.toBe("HIDE");
    }
  });

  it("leaves the probes alone", () => {
    for (const text of PROBES) {
      const d = decide(text);
      expect(d.action, text).not.toBe("HIDE");
    }
  });
});
