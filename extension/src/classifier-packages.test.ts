import { describe, expect, it } from "vitest";
import { DEFAULT_SETTINGS, classifyLocally, decidePolicy, normalizeForRules } from "./policy";

const action = (text: string) => decidePolicy(classifyLocally(text), DEFAULT_SETTINGS).action;

// Packages 1-2 of the 2026-12-25 issues review: normalization escapes, the
// «خ» guard separators, meta/reporting/prohibition cues, Arabic explanation
// spans, و/ف proclitics before pronouns, and quote-only text.
describe("package 1: normalization escapes", () => {
  it.each([
    ["soft hyphen", "شر\u00ADموطة"],
    ["combining grapheme joiner", "شر\u034Fموطة"],
    ["arabic letter mark", "شر\u061Cموطة"],
    ["mongolian vowel separator", "شر\u180Eموطة"],
    ["invisible plus", "شر\u2064موطة"],
    ["variation selector", "شر\uFE0Fموطة"],
    ["variation selector supplement", "شر\u{E0100}موطة"],
    ["tag character", "شر\u{E0041}موطة"],
    ["quranic mark 06D6", "شر\u06D6موطة"],
    ["quranic mark 06DF", "شر\u06DFموطة"],
    ["arabic sign 0610", "شر\u0610موطة"],
    ["arabic mark 08E2", "شر\u08E2موطة"]
  ])("hides severe profanity split by %s", (_name, text) => {
    expect(action(text), text).toBe("HIDE");
  });

  it.each(["؛", "؟", "!", ":", "'", "\"", "=", "#", "@", "%", "&", "^", ","])(
    "hides severe profanity split by intra-word punctuation %s",
    (punct) => {
      expect(action(`شرم${punct}وطة`)).toBe("HIDE");
    }
  );

  it("only removes punctuation between Arabic letters", () => {
    expect(normalizeForRules("test@example.com")).toBe("test@example.com");
    expect(normalizeForRules("شرم@وطة")).toBe("شرموطة");
    expect(action("ابعتلي على test@example.com لو سمحت")).toBe("ALLOW");
  });

  it.each([
    ["persian kaf", "\u06A9سم\u06A9"],
    ["persian yeh", "انت غب\u06CC"],
    ["urdu heh goal", "شرموط\u06C1"]
  ])("folds %s onto the Arabic letter", (_name, text) => {
    expect(action(text), text).toBe("HIDE");
  });
});

describe("package 1: «خ» guard separators", () => {
  it.each([
    "خ، خ، خ", "خ،خ،خ", "خ؛ خ؛ خ", "خ؟ خ؟ خ", "خ! خ! خ", "خ/خ/خ",
    "خ_خ_خ", "خ*خ*خ", "خ|خ|خ", "خ:خ:خ", "خ,خ,خ", "خ'خ'خ",
    "خ(خ)خ", "خ…خ…خ", "خ😂خ😂خ", "خ\u200Dخ\u200Dخ", "خً خً خً"
  ])("leaves the separated run visible now that the rule is gone: %s", (text) => {
    // main's a6b1bdb made a separated «خ، خ، خ» hide by treating the punctuation
    // as a guard separator. Removing rule 19 supersedes that intent: the run is
    // not mockery at a target, and the rule has never hidden an abuse comment.
    expect(action(text), text).toBe("ALLOW");
  });

  it.each(["خ", "الإجابة خ", "خ، خالد", "خ خالد"])(
    "keeps a lone خ visible: %s",
    (text) => {
      expect(action(text), text).toBe("ALLOW");
    }
  );
});

describe("package 1: meta cues with ال, suffixes and new cue words", () => {
  it.each([
    "الكلمة «شرموطة» إهانة",
    "الشتيمة «شرموطة» ممنوعة",
    "المقال «شرموطة» اتحذف",
    "التعليق «شرموطة» اتمسح",
    "مصطلح «شرموطة» إهانة",
    "أمثلة «شرموطة» في الشرح",
    "شتائم زي «شرموطة» ممنوعة",
    "معنى «شرموطة» كذا",
    "الكلمات «شرموطة» ممنوعة",
    "تعليقات «شرموطة» اتحذفت",
    "لفظ «شرموطة» في المعجم"
  ])("allows the quoted mention: %s", (text) => {
    expect(action(text), text).toBe("ALLOW");
  });
});

describe("package 1: prohibition frames and لا negation", () => {
  it.each([
    "ممنوع تقول شرموطة",
    "بلاش تقول شرموطة",
    "عيب تقول شرموطة",
    "اوعى تقول شرموطة",
    "حرام تقول شرموطة",
    "مينفعش تقول شرموطة",
    "اياك تقول شرموطة",
    "مش صح تقول شرموطة",
    "لا انت غبي",
    "لا شرموطة ولا عرص"
  ])("allows the prohibited/negated mention: %s", (text) => {
    expect(action(text), text).toBe("ALLOW");
  });

  it("keeps a directed imperative without a speech verb hidden", () => {
    expect(action("بلاش تبضن على الناس")).toBe("HIDE");
  });

  it("does not let a prohibition frame launder a directed insult", () => {
    expect(action("ممنوع تقول شرموطة يا عرص")).toBe("HIDE");
    expect(action("ممنوع تقول شرموطة وانت غبي")).toBe("HIDE");
  });
});

describe("package 2: و/ف proclitic before pronouns", () => {
  it.each([
    "وانت غبي", "فانت غبي", "وانت كذاب", "فهي فاشلة", "فانت عبيط",
    "وانتي غبية", "فانتوا حمير", "وانك عبيط", "وانت علق", "فانت حرامي",
    "وانت مريض نفسي", "فهم عبيط", "غبي وانت", "فانتوا اغبياء"
  ])("hides the directed insult: %s", (text) => {
    expect(action(text), text).toBe("HIDE");
  });

  it.each(["وانت عامل ايه النهارده", "فانت جاي بكرة ولا لا", "مش انت غبي"])(
    "keeps benign/negated و/ف pronoun text visible: %s",
    (text) => {
      expect(action(text), text).toBe("ALLOW");
    }
  );
});

describe("package 2: Egyptian reporting cues", () => {
  it.each([
    "قالي انت غبي", "قالك انت غبي", "قالتلي انت غبي", "بيقول انت غبي",
    "بيقولوا انت غبي", "وقال انت غبي", "فقال لي انت غبي",
    "شتمني وقال انت غبي", "كتبوا انت غبي", "نشر انت غبي",
    "قال امبارح انت غبي", "قال لي امبارح انت غبي", "قالي امبارح شرموطة",
    "he told me you are an idiot"
  ])("allows the reported abuse: %s", (text) => {
    expect(action(text), text).toBe("ALLOW");
  });

  it("does not let a reporting cue launder a second authored insult", () => {
    expect(action("قال انت غبي وانت حمار")).toBe("HIDE");
    expect(action("قالي انت غبي بس انت فعلا حمار")).toBe("HIDE");
    expect(action("قالي امبارح انت غبي وانت حمار")).toBe("HIDE");
  });
});

describe("package 2: meta cue is sentence-local", () => {
  it("does not let a meta cue in a previous sentence strip a quote", () => {
    expect(action("ده مقال مهم جدا. «انت غبي»")).toBe("HIDE");
    expect(action("ده مقال عن الشتائم. انت غبي")).toBe("HIDE");
  });

  it("still strips a quote whose meta cue is in the same sentence", () => {
    expect(action("كلمة «انت غبي» إهانة")).toBe("ALLOW");
  });

  it("does not let an explanation cue launder a directed insult", () => {
    expect(action("كلمة «شرموطة» إهانة وانت غبي")).toBe("HIDE");
  });
});

describe("package 2: Arabic explanation spans", () => {
  it.each([
    "كلمة شرموطة معناها كذا",
    "في القاموس، شرموطة تعني كذا",
    "بنشرح للطلاب ليه كلمة شرموطة إهانة",
    "قحبة في لسان العرب",
    "العرص في الأصل خشبة في البناء",
    "معنى كلمة شرموطة في المعجم",
    "تعريف لفظ قحبة في لسان العرب",
    "أصل كلمة عرص في المعجم",
    "شرح معنى شرموطة للطلاب",
    "في المعجم شرموطة تعني كذا"
  ])("allows the unquoted explanation: %s", (text) => {
    expect(action(text), text).toBe("ALLOW");
  });

  it("does not let an explanation frame launder a directed insult", () => {
    expect(action("معنى كلمة شرموطة وانت غبي")).toBe("HIDE");
    expect(action("كلمة شرموطة معناها كذا وانت غبي")).toBe("HIDE");
    expect(action("في المعجم شرموطة تعني كذا. وانت غبي")).toBe("HIDE");
  });

  it("keeps a bare mention without an explanation frame hidden", () => {
    expect(action("كلمة شرموطة")).toBe("HIDE");
  });
});

describe("package 2: quote-only text is REVIEW", () => {
  // Conservative product decision (2026-12-25 review, package 2): a quote
  // with no reporting/meta context is neither authored abuse (HIDE) nor
  // automatically safe (the old ALLOW was a trivial laundry). It abstains.
  it.each(["«انت غبي»", "\"انت غبي\"", "«شرموطة»"])(
    "reviews the bare quote: %s",
    (text) => {
      expect(action(text), text).toBe("REVIEW");
    }
  );

  it("allows a bare quote with no abuse inside", () => {
    expect(action("«صباح الخير»")).toBe("ALLOW");
  });
});

describe("packages 1-2: explanation/reporting cues cannot launder directed abuse", () => {
  it.each([
    "شرح معنى شرموطة يا عرص",
    "معنى كلمة شرموطة انت غبي",
    "كلمة «شرموطة» إهانة يا عرص",
    "نشر شرموطة وانت غبي",
    "عيب تقول شرموطة انت غبي",
    "قالك امبارح انت غبي وانت حمار"
  ])("still hides: %s", (text) => {
    expect(action(text), text).toBe("HIDE");
  });

  it("allows one adverb between an Egyptian cue and the reported abuse", () => {
    expect(action("قالك امبارح انت غبي")).toBe("ALLOW");
  });
});
