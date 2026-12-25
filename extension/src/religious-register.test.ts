// V16: the sectarian register. Positives are real sentences from the external
// Egyptian corpus that the engine missed before this rule set
// (IbrahimAmin/egyptian-arabic-hate-speech, MIT). The probes are the shapes
// that matter in an Egyptian product: a political argument about a community,
// ordinary coexistence, and doctrinal talk about hell, all of which must stay
// allowed.
import { describe, expect, it } from "vitest";
import { DEFAULT_SETTINGS, classifyLocally, decidePolicy } from "./policy";

const decide = (text: string) => decidePolicy(classifyLocally(text), DEFAULT_SETTINGS);

const GROUP_DEHUMANISER: string[] = [
  "اليهود دول خنازير",
  "هما الشيعه أصلا وسخين",
  "المسيحين دول عالم وسخه",
  "يا كفاتس يا كلاب",
  "مسلمين شوية متطرفين و همج بيقتلوا باسم الدين",
  "اليهود انجس و اقذر خلق الله",
];

// Deliberately outside the rule: ordinary political argument, coexistence, and
// doctrine. Hiding any of these is a worse error than missing a curse.
const PROBES: string[] = [
  "اليهود في اسرائيل بيعملوا حرب وسخه على غزه",
  "الاقباط بيعانوا من التمييز في مصر",
  "المسيحيين والمسلمين عايشين مع بعض في مصر",
  "الشيعه والسنه لازم يتفقوا",
  "الملحدين عندهم اسئلة صعبة",
  "الكفار مصيرهم النار يوم القيامة",
  "ربنا يبعدنا عن النار",
  "مسلمين شوية ارهابيين عملوا حادثة",
  // Counterspeech about the same group.
  "أنا بعارض أي حد بيقول على المسلمين إنهم إرهابيين، الكلام ده غلط",
];

describe("V16 sectarian register", () => {
  it("hides a religious group with a dehumanising predicate", () => {
    for (const text of GROUP_DEHUMANISER) {
      const d = decide(text);
      expect(d.action, text).toBe("HIDE");
      expect(d.ruleIds, text).toContain("hate.religious-group-dehumanizer");
    }
  });

  it("leaves argument, coexistence and doctrine alone", () => {
    for (const text of PROBES) {
      const d = decide(text);
      expect(d.action, text).not.toBe("HIDE");
    }
  });
});
