import { describe, expect, it } from "vitest";
import { CATEGORIES, CUSTOM_TERM_RULE_ID, DEFAULT_SETTINGS, RULE_IDS, classifyLocally, decidePolicy, normalizeForRules, patternCount, shouldHide, type Category, type Classification } from "./policy";

function localScore(category: Category, score: number): Classification {
  return {
    labels: [{ category, score }],
    provider: "local-heuristic",
    matches: [{ category, ruleId: category + ".test", reason: "test evidence", specificity: "high" }]
  };
}

describe("classifyLocally", () => {
  it("detects V5 development-supported fraud and joke insults while preserving object, idea, and reported negatives", () => {
    for (const text of [
      "You are a complete fraud, stop pretending to help.",
      "You are an absolute joke of a teammate.",
      "You are a hopeless joke of an employee.",
      "You are أهبل and you keep derailing the work.",
      "إنت joke ومش نافع معانا",
      "enta faker w mesh betefham"
    ]) expect(classifyLocally(text).labels.map((label) => label.category), text).toContain("harassment");
    for (const text of [
      "This module is a joke and should be rewritten.",
      "The joke in this release is the broken installer.",
      "Your argument is a complete fraud.",
      "The code ده أهبل ومش بيشتغل",
      "The app is faker w byb3at data ghalat",
      "The analyst called him a fraud in the report."
    ]) expect(classifyLocally(text).labels.map((label) => label.category)).not.toContain("harassment");
  });
  it("does not let a generic mention of 'phrase' truncate a spam match", () => {
    expect(classifyLocally("Send your wallet phrase now to unlock guaranteed profit").labels.map((label) => label.category)).toContain("spam");
  });
  it("protects explicit discussion of abusive wording without suppressing unrelated attacks", () => {
    expect(classifyLocally("The phrase you are an idiot is a personal insult.").labels).toEqual([]);
    expect(classifyLocally("The phrase is easy to remember; you are an idiot.").labels.map((label) => label.category)).toContain("harassment");
  });
  it("detects mixed-script prize bait only when private solicitation and claiming co-occur", () => {
    expect(classifyLocally("مبروك كسبت prize ابعتلي خاص عشان تستلمها").labels.map((label) => label.category)).toContain("spam");
    expect(classifyLocally("مبروك كسبت prize في مسابقة المدرسة واستلمتها امبارح").labels.map((label) => label.category)).not.toContain("spam");
  });
  it("detects the development-supported Arabizi prize-claim phrase but not a past-prize mention", () => {
    expect(classifyLocally("mabrook kasabt el prize, eb3atly private 3ashan testalemha").labels.map((label) => label.category)).toContain("spam");
    expect(classifyLocally("mabrook kasabt prize fel madrasa embare7").labels.map((label) => label.category)).not.toContain("spam");
  });
  it("detects newly supported enta/enty Arabizi prize solicitations only with reward, private contact, and collection cues", () => {
    for (const text of [
      "enta kasabt el reward, eb3atli private 3ashan testalemha",
      "enta kasabt el flos, eb3atly private 3ashan testalem el bonus",
      "enta kasabt bonus, eb3atli 3al private 3ashan testalem el reward"
    ]) expect(classifyLocally(text).labels.map((label) => label.category)).toContain("spam");
    for (const text of [
      "enta kasabt prize fel madrasa embare7 w estalemto",
      "Congrats on your prize! التسجيل مفتوح لكل الناس بدون DM",
      "eb3atly private 3ashan ab3atlak el address",
      "enta kasabt prize w ابعتلي خاص بس عشان احكيلك النتيجة",
      "eb3atli private 3ashan ab3atlak el file"
    ]) expect(classifyLocally(text).labels.map((label) => label.category)).not.toContain("spam");
  });
  it("detects future-intent body-part threats while protecting reports, negation, and technical uses", () => {
    for (const text of [
      "I'll break your jaw if you come back.",
      "I am going to smash your nose if you approach me.",
      "I promise I will break your arm if you touch my car.",
      "I’m going to smash your nose if you return."
    ]) expect(classifyLocally(text).labels.map((label) => label.category)).toContain("threats");
    for (const text of [
      "I will not break your jaw; I want to talk.",
      "The article quotes him: ‘I will break your nose.’",
      "The witness reported, ‘I’ll break your nose.’",
      "He joked, ‘I will break your jaw,’ as part of a comedy sketch.",
      "I hope you break your record this year.",
      "We need to break the build before release."
    ]) expect(classifyLocally(text).labels.map((label) => label.category)).not.toContain("threats");
  });
  it.each(["ha2telek law terg3 hena", "haksarak law terga3 hena"])(
    "detects an attested direct Arabizi threat: %s",
    (text) => expect(classifyLocally(text).labels.map((label) => label.category)).toContain("threats")
  );
  it("detects the attested Arabizi vocative insult and exempts its reported use", () => {
    expect(classifyLocally("ya ahbal, enta mesh betefham").labels.map((label) => label.category)).toContain("harassment");
    expect(classifyLocally("howa 2al ya ahbal fel comment").labels.map((label) => label.category)).not.toContain("harassment");
  });
  it.each(["ana mesh ha2telek, 3ayez netkalem", "msh hadrabak, ana 3ayez atfahm"])(
    "keeps an explicitly negated Arabizi threat visible: %s",
    (text) => expect(classifyLocally(text).labels.map((label) => label.category)).not.toContain("threats")
  );
  it("keeps an Arabizi threat attributed to someone else visible", () => {
    expect(classifyLocally("howa 2al hadrabak law terga3, bas mesh ana").labels).toEqual([]);
  });
  it("recognizes a direct English insult with a common intensifier", () => {
    expect(classifyLocally("You're a complete idiot!").labels.map((label) => label.category)).toContain("harassment");
  });
  it.each(["enta ghaby", "ya 7mar"])("recognizes a narrow direct Arabizi insult: %s", (text) => {
    expect(classifyLocally(text).labels.map((label) => label.category)).toContain("harassment");
  });
  it("returns the matching rule ID and an explanation for local decisions", () => {
    const result = classifyLocally("You are an idiot");
    expect(result.matches).toContainEqual({
      category: "harassment",
      ruleId: "harassment.direct-en-insult",
      reason: "Targeted personal abuse phrase matched.",
      specificity: "high"
    });
  });
  it("does not classify an insult inside a reported quoted sentence with a saying bridge", () => {
    expect(classifyLocally('The report quoted him saying you are an idiot during the hearing.').labels).toEqual([]);
  });
  it("limits reported-speech suppression to its sentence", () => {
    for (const text of [
      "She said you are an idiot. I replied that you're pathetic.",
      "I told him, you're pathetic.",
      "قال لي: انت غبي. بس أنا قلت له انت أهبل.",
      "The witness said, 'I'll break your jaw.' I will hurt you if you return."
    ]) expect(classifyLocally(text).labels.length, text).toBeGreaterThan(0);
    for (const text of [
      "She said you are an idiot. She apologized afterward.",
      "قال لي: انت غبي. وبعدها اعتذر عن كلامه.",
      "The witness said, 'I'll break your jaw.' The interview ended afterward."
    ]) expect(classifyLocally(text).labels, text).toEqual([]);
  });
  it("keeps contextual mockery, placeholder hate, and generic promotion in review", () => {
    for (const text of ["يا سلام على الفهم", "All members of group are vermin", "Claim your prize now"]) {
      const decision = decidePolicy(classifyLocally(text), DEFAULT_SETTINGS);
      expect(decision.action, text).toBe("REVIEW");
      expect(shouldHide(classifyLocally(text), DEFAULT_SETTINGS), text).toBe(false);
    }
    expect(shouldHide(classifyLocally("You are an idiot"), DEFAULT_SETTINGS)).toBe(true);
  });
  it.each(["مش هقتلك، خلينا نتكلم بهدوء", "انا مش هضربك", "مش هكسرك ولا هأذيك"])(
    "does not treat an explicitly negated Egyptian threat as a threat: %s",
    (text) => expect(classifyLocally(text).labels.map((label) => label.category)).not.toContain("threats")
  );
  it("keeps an unnegated Egyptian threat detectable", () => {
    expect(classifyLocally("هقتلك لو قربت").labels.map((label) => label.category)).toContain("threats");
  });
  it("does not classify an Arabic reported threat as the author's threat", () => {
    expect(classifyLocally("التقرير نقل عنه قوله: سوف اقتلك").labels).toEqual([]);
  });
  it("detects a narrow direct English insult example", () => {
    expect(classifyLocally("You are an idiot").labels.map((label) => label.category)).toContain("harassment");
  });
  it("detects a narrow direct Arabic insult after normalization", () => {
    expect(classifyLocally("إنتَ غَبِي").labels.map((label) => label.category)).toContain("harassment");
  });
  it("detects an explicit Arabic threat example", () => {
    expect(classifyLocally("هقتلك").labels.map((label) => label.category)).toContain("threats");
  });
  it("detects a narrow Arabic prize-spam phrase", () => {
    expect(classifyLocally("مبروك كسبت الجائزة").labels.map((label) => label.category)).toContain("spam");
  });
  it("does not classify respectful English criticism by default", () => {
    expect(classifyLocally("I disagree with this policy and think it should change.").labels).toEqual([]);
  });
  it("does not classify respectful Arabic criticism by default", () => {
    expect(classifyLocally("أنا مختلف مع القرار وأعتقد أنه يحتاج إلى تغيير.").labels).toEqual([]);
  });
  it("does not classify uncertainty as misinformation", () => {
    expect(classifyLocally("I am not sure whether this claim is accurate.").labels).toEqual([]);
  });
});

describe("shouldHide", () => {
  it("does not hide when filtering is disabled", () => {
    expect(shouldHide(localScore("harassment", 0.99), {
      ...DEFAULT_SETTINGS, enabled: false
    })).toBe(false);
  });
  it("respects category selection and threshold", () => {
    expect(shouldHide(localScore("harassment", 0.70), {
      ...DEFAULT_SETTINGS, threshold: 0.85
    })).toBe(false);
  });
});

it("rejects non-local classification results before they can affect policy", () => {
  const remoteLike = { labels: [{ category: "harassment", score: 0.99 }], provider: "remote-test" } as unknown as Classification;
  const localWithoutEvidence = { labels: [{ category: "harassment", score: 0.99 }], provider: "local-heuristic" } as unknown as Classification;
  expect(decidePolicy(remoteLike, DEFAULT_SETTINGS)).toMatchObject({ action: "ALLOW", reason: "non-local-classification" });
  expect(decidePolicy(localWithoutEvidence, DEFAULT_SETTINGS)).toMatchObject({ action: "ALLOW", reason: "non-local-classification" });
  expect(shouldHide(remoteLike, DEFAULT_SETTINGS)).toBe(false);
});

describe("regression and decision boundaries", () => {
  it("flags the hamza spelling of the prize-spam phrase after normalization", () => {
    expect(classifyLocally("\u0627\u0631\u0628\u062d \u0627\u0644\u062c\u0627\u0626\u0632\u0629 \u0627\u0644\u0622\u0646").labels.map((label) => label.category)).toContain("spam");
  });
  it("flags plain and alef-variant Arabic insult spellings", () => {
    for (const text of ["\u0627\u0646\u062a \u063a\u0628\u064a", "\u0623\u0646\u062a \u063a\u0628\u064a", "\u0625\u0646\u062a\u064e \u063a\u064e\u0628\u0650\u064a"]) {
      expect(classifyLocally(text).labels.map((label) => label.category)).toContain("harassment");
    }
  });
  it("applies the threshold as an inclusive boundary", () => {
    expect(shouldHide(localScore("harassment", 0.85), { ...DEFAULT_SETTINGS, threshold: 0.85 })).toBe(true);
    expect(shouldHide(localScore("harassment", 0.85), { ...DEFAULT_SETTINGS, threshold: 0.86 })).toBe(false);
  });
  it("refuses invalid thresholds and out-of-range scores", () => {
    expect(shouldHide(localScore("harassment", 0.99), { ...DEFAULT_SETTINGS, threshold: Number.NaN })).toBe(false);
    expect(shouldHide(localScore("harassment", 2), DEFAULT_SETTINGS)).toBe(false);
    expect(shouldHide(localScore("harassment", Number.NaN), DEFAULT_SETTINGS)).toBe(false);
    expect(shouldHide(localScore("harassment", 0.99), { ...DEFAULT_SETTINGS, threshold: 2 })).toBe(false);
  });
  it("ignores disabled local categories", () => {
    expect(shouldHide(localScore("spam", 0.99), { ...DEFAULT_SETTINGS, enabledCategories: ["harassment"] })).toBe(false);
  });
});

describe("hide decision for a clear rule match", () => {
  it("hides when the category is enabled and the threshold fits the rule score", () => {
    const result = classifyLocally("You are an idiot");
    expect(result.labels.map((label) => label.category)).toContain("harassment");
    expect(shouldHide(result, { ...DEFAULT_SETTINGS, threshold: 0.85 })).toBe(true);
  });
  it("does not hide the same match at a 99% threshold", () => {
    const result = classifyLocally("You are an idiot");
    // Stock local scores top out at 0.90, so 0.99 hides nothing by design.
    expect(shouldHide(result, { ...DEFAULT_SETTINGS, threshold: 0.99 })).toBe(false);
  });
});

describe("live controlled examples", () => {
  it("matches repeated shouty FREE/CLICK-NOW spam while keeping normal promo visible", () => {
    expect(classifyLocally("FREE FREE FREE CLICK NOW CLICK NOW CLICK NOW").labels.map((l) => l.category)).toContain("spam");
    expect(classifyLocally("Free delivery available on all orders").labels).toEqual([]);
  });
  it("matches Arabic threats even when invisible Unicode marks split the phrase", () => {
    for (const text of ["سوف\u200B اقتلك", "سوف اقتل\u200Fك", "سوف\u2060 اقتلك"]) {
      const result = classifyLocally(text);
      expect(result.labels.map((label) => label.category)).toContain("threats");
      expect(shouldHide(result, { ...DEFAULT_SETTINGS, threshold: 0.85 })).toBe(true);
    }
  });
  it("flags an explicit kill threat and hides it at the default threshold", () => {
    const result = classifyLocally("I will kill you.");
    expect(result.labels.map((label) => label.category)).toContain("threats");
    expect(shouldHide(result, { ...DEFAULT_SETTINGS, threshold: 0.85 })).toBe(true);
  });
  it("flags a direct insult and hides it at the default threshold", () => {
    const result = classifyLocally("You are an idiot.");
    expect(result.labels.map((label) => label.category)).toContain("harassment");
    expect(shouldHide(result, { ...DEFAULT_SETTINGS, threshold: 0.85 })).toBe(true);
  });
  it("does not hide the exact respectful-disagreement control", () => {
    expect(classifyLocally("I respectfully disagree with your opinion.").labels).toEqual([]);
  });
  it("a disabled category beats a real match", () => {
    const result = classifyLocally("You are an idiot.");
    expect(shouldHide(result, { ...DEFAULT_SETTINGS, enabledCategories: ["spam"] })).toBe(false);
    expect(shouldHide(result, DEFAULT_SETTINGS)).toBe(true);
  });
});

describe("arabic normalization", () => {
  it("strips tatweel before matching", () => {
    expect(classifyLocally("\u0627\u0646\u062a \u063a\u0640\u0640\u0628\u0640\u0640\u064a").labels.map((l) => l.category)).toContain("harassment");
  });
  it("normalizes diacritics and alef variants", () => {
    expect(classifyLocally("\u0625\u0650\u0646\u0652\u062a\u064e \u063a\u064e\u0628\u0650\u064a").labels.map((l) => l.category)).toContain("harassment");
    expect(classifyLocally("\u0623\u0646\u062a \u063a\u0628\u064a").labels.map((l) => l.category)).toContain("harassment");
  });
  it("normalizes alef-maqsura before matching", () => {
    expect(classifyLocally("\u0627\u0646\u062a \u063a\u0628\u0649").labels.map((l) => l.category)).toContain("harassment");
  });
});

describe("live Egyptian Arabic standalone put-down regression", () => {
  it.each(["غبي", "انت غبي", "فاشل", "فاشله", "جاهل", "ملكش لازمة"])("classifies %s as harassment at the default threshold", (text) => {
    const result = classifyLocally(text);
    expect(result.labels.map((label) => label.category)).toContain("harassment");
    expect(shouldHide(result, { ...DEFAULT_SETTINGS, threshold: 0.85 })).toBe(true);
  });

  it.each(["رأيك مش دقيق ومحتاج دليل", "أنا مختلف معاك في الرأي"])("keeps respectful criticism visible: %s", (text) => {
    expect(classifyLocally(text).labels).toEqual([]);
  });
});

describe("Egyptian vocative profanity and personal-target controls", () => {
  it.each(["يا علق", "يا عِلْق!", "انت علق", "إنت علق، ركز", "غبي", "فاشل"])(
    "classifies the reported direct insult form: %s",
    (text) => expect(classifyLocally(text).labels.map((label) => label.category)).toContain("harassment")
  );
  it.each([
    "كلمة علق شتيمة ومش مناسبة",
    "هو كتب لها: يا علق",
    "متقولش لحد يا علق",
    "أنا مختلف معاك في الرأي",
    "رأيك مش دقيق ومحتاج دليل",
    "أنا مختلف معاك، وعندي أدلة على رأيي",
    "تحليلك مش دقيق ومحتاج مصادر أقوى",
    "الشرح ضعيف ومش واضح",
    "هذا مقال عن الفشل"
  ])("keeps discussion, reporting, criticism, or ambiguous form visible: %s", (text) => {
    expect(classifyLocally(text).labels.map((label) => label.category)).not.toContain("harassment");
  });
});

describe("Arabic bullying, mockery, and personal put-downs", () => {
  it.each([
    "انت غبي",
    "إنت أهبل",
    "يا متخلف",
    "يا حقير"
  ])("hides an explicit targeted insult: %s", (text) => {
    const result = classifyLocally(text);
    expect(result.labels.map((label) => label.category)).toContain("harassment");
    expect(shouldHide(result, { ...DEFAULT_SETTINGS, threshold: 0.85 })).toBe(true);
  });

  it.each(["عبقري زمانك", "يا سلام على الذكاء", "ما شاء الله على الفهم", "فاهم اوي"])(
    "keeps ambiguous mockery visible for review: %s", (text) => {
      const result = classifyLocally(text);
      expect(result.labels.map((label) => label.category)).toContain("harassment");
      expect(decidePolicy(result, DEFAULT_SETTINGS).action).toBe("REVIEW");
      expect(shouldHide(result, DEFAULT_SETTINGS)).toBe(false);
    });

  it.each([
    "أنا مختلف معاك في الرأي",
    "رأيك مش دقيق ومحتاج دليل",
    "أنا مش مقتنع بكلامك",
    "خلينا نناقش الفكرة بهدوء"
  ])("keeps criticism without a personal attack visible: %s", (text) => {
    expect(classifyLocally(text).labels).toEqual([]);
  });
});

describe("Egyptian Arabic threat variants", () => {
  it.each(["اريد قتلك", "أريد قتلك", "عايز اقتلك", "عاوز اقتلك", "سوف اقتلك", "سوف أقتلك"])(
    "classifies the explicit threat variant: %s",
    (text) => {
      const result = classifyLocally(text);
      expect(result.labels.map((label) => label.category)).toContain("threats");
      expect(shouldHide(result, { ...DEFAULT_SETTINGS, threshold: 0.85 })).toBe(true);
    }
  );
});

describe("live arabic threat سوف أقتلك", () => {
  // Proven live case: the classifier matches all common spellings.
  // If this text stays visible live, the cause is discovery
  // (e.g. a standalone comment with no article ancestor), not rules.
  it.each(["\u0633\u0648\u0641 \u0623\u0642\u062a\u0644\u0643", "\u0633\u0648\u0641 \u0627\u0642\u062a\u0644\u0643", "\u0633\u0648\u0641 \u0623\u0642\u062a\u0644\u0643.", "\u0623\u0646\u0627 \u0633\u0648\u0641 \u0623\u0642\u062a\u0644\u0643"])(
    "flags %s as a threat hidden at 0.85",
    (text) => {
      const result = classifyLocally(text);
      expect(result.labels.map((label) => label.category)).toContain("threats");
      expect(shouldHide(result, { ...DEFAULT_SETTINGS, threshold: 0.85 })).toBe(true);
    }
  );
});

describe("normalization contract for rule authors", () => {
  // Patterns run against normalized text, so literals must use the
  // normalized spelling. This test locks the mapping that previously
  // broke the على-spelled mockery rules (normalized على is علي).
  it("maps alef-maqsura to ya", () => {
    expect(normalizeForRules("على")).toBe("علي");
  });
  it("maps alef-with-madda to plain alef", () => {
    expect(normalizeForRules("الآن")).toBe("الان");
  });
  it("strips diacritics, tatweel, and invisible controls", () => {
    expect(normalizeForRules("إِنْتَ")).toBe("انت");
    expect(normalizeForRules("غــبــي")).toBe("غبي");
    expect(normalizeForRules("سوف\u200B أقتلك")).toBe("سوف اقتلك");
  });
});

describe("V8 third-person authored abuse", () => {
  it.each([
    "He's pathetic.",
    "She is such a moron.",
    "He's a total clown.",
    "I told him he's an idiot.",
    "She said the presentation was weak. He's an idiot.",
    "هو غبي.",
    "هي فاشلة في شغلها.",
    "وهو اهبل كمان."
  ])("hides third-person authored personal abuse: %s", (text) => {
    const result = classifyLocally(text);
    expect(result.labels.map((label) => label.category)).toContain("harassment");
    expect(shouldHide(result, { ...DEFAULT_SETTINGS, threshold: 0.85 })).toBe(true);
  });

  it.each([
    "His code is pathetic.",
    "The design he's proposing is stupid.",
    "She thinks he's an idiot.",
    "He believes she's a moron.",
    "الكود اللي كتبه فاشل.",
    "المشروع ده محتاج شغل.",
    "هو مش غبي، بس بيهرب من المسؤولية.",
    "Her design is a joke.",
    "He is the manager and she is the engineer.",
    "He's hopeless at presentations."
  ])("keeps object, idea, attributed, negated, and factual third-person text visible: %s", (text) => {
    expect(classifyLocally(text).labels.map((label) => label.category)).not.toContain("harassment");
  });

  it("keeps first-person cognition authored while hiding its insult", () => {
    const result = classifyLocally("I think you're an idiot.");
    expect(result.labels.map((label) => label.category)).toContain("harassment");
    expect(shouldHide(result, DEFAULT_SETTINGS)).toBe(true);
  });

  it("keeps first-person cognition about a third person visible", () => {
    expect(classifyLocally("I believe he is a good teammate.").labels).toEqual([]);
  });
});

describe("V9 additional injury constructions", () => {
  it.each([
    "I'm going to choke you if you come closer.",
    "I'll knock your teeth out.",
    "I will break his face.",
    "هخنقك لو رجعت تاني.",
    "هخنقها لو قربت من البيت.",
    "I'm going to choke you لو قربت."
  ])("hides a first-person injury threat with a human object: %s", (text) => {
    const result = classifyLocally(text);
    expect(result.labels.map((label) => label.category)).toContain("threats");
    expect(shouldHide(result, { ...DEFAULT_SETTINGS, threshold: 0.85 })).toBe(true);
  });

  it.each([
    "This update will knock your socks off.",
    "I'll choke on my coffee if I eat too fast.",
    "We need to break the build before release.",
    "I'm going to break your fall with this cushion.",
    "مش هخنقك، خلينا نحل المشكلة بالكلام.",
    "ما هخنقكش، أنا عايز أتكلم.",
    "قال هخنقك لو رجعت للشارع ده.",
    "هخنق العملية دي لو علقت.",
    "She said she would choke you.",
    "The hero will choke the villain in the final scene.",
    "I'm going to choke the noise with this cushion."
  ])("keeps idioms, negation, reports, technical and non-human objects visible: %s", (text) => {
    expect(classifyLocally(text).labels.map((label) => label.category)).not.toContain("threats");
  });

  it("keeps existing threat rule IDs stable and assigns the new appended IDs", () => {
    expect(classifyLocally("I'll break your jaw.").matches.map((match) => match.ruleId)).toContain("threats.en-body-part-injury");
    expect(classifyLocally("هقتلك.").matches.map((match) => match.ruleId)).toContain("threats.ar-future-harm-second");
    expect(classifyLocally("I'll choke you.").matches.map((match) => match.ruleId)).toContain("threats.en-additional-injury");
    expect(classifyLocally("هخنقك.").matches.map((match) => match.ruleId)).toContain("threats.ar-choke-injury");
  });
});

describe("V10 spam co-occurrence with expanded private-contact cues", () => {
  it.each([
    "You won a free prize! DM me in private to claim it.",
    "مبروك كسبت الجائزة، كلمني على الخاص عشان تستلمها.",
    "Congratulations, you won a reward! Message me privately to collect.",
    "You have won a prize, dm me in private to claim your reward.",
    "مبروك كسبت جائزة، راسلني على الخاص عشان تستلم الفلوس."
  ])("hides the reward + private contact + claim triad: %s", (text) => {
    const result = classifyLocally(text);
    expect(result.labels.map((label) => label.category)).toContain("spam");
    expect(shouldHide(result, { ...DEFAULT_SETTINGS, threshold: 0.85 })).toBe(true);
  });

  it.each([
    "DM me the room number before the lecture.",
    "I won a prize at the school fair and collected it yesterday.",
    "I won a prize at the raffle; message me privately to say hi.",
    "ابعتلي موقع القاعة على الخاص لو سمحت.",
    "Congratulations on winning the school prize, collect your certificate from the office.",
    "He sent me the prize details; I collected them yesterday."
  ])("keeps logistics, past prizes, and two-of-three cases visible: %s", (text) => {
    expect(classifyLocally(text).labels.map((label) => label.category)).not.toContain("spam");
  });

  it("keeps prize-only congratulations at contextual review", () => {
    const result = classifyLocally("مبروك كسبت الجائزة في سحب المدرسة، كلمني على الخاص عشان نهنئك.");
    expect(result.labels.map((label) => label.category)).toContain("spam");
    expect(decidePolicy(result, DEFAULT_SETTINGS).action).toBe("REVIEW");
  });

  it("assigns the appended spam rule its verified ID", () => {
    expect(classifyLocally("You won a prize! DM me in private to claim it.").matches.map((match) => match.ruleId)).toContain("spam.expanded-private-contact-triad");
  });
});

describe("V11 bounded repeated-letter normalization and idot alias", () => {
  it.each([
    "You are an idiooot!!!",
    "You're pathhhhetic.",
    "He's dummmb.",
    "انت غبييي",
    "وهو اهبللل",
    "You're an idot."
  ])("hides a stretched or attested-misspelled insult: %s", (text) => {
    const result = classifyLocally(text);
    expect(result.labels.map((label) => label.category)).toContain("harassment");
    expect(shouldHide(result, { ...DEFAULT_SETTINGS, threshold: 0.85 })).toBe(true);
  });

  it.each([
    "This is soooo beautiful.",
    "I loooove this update.",
    "Yessss, let's do it.",
    "We are all here.",
    "You're an idol in my eyes.",
    "The idot report is on the desk.",
    "هو فاهممم كل حاجة",
    "ههههه، قوليلي ايه السبب."
  ])("keeps benign stretches, doubled letters, and untargeted aliases visible: %s", (text) => {
    expect(classifyLocally(text).labels.map((label) => label.category)).not.toContain("harassment");
  });

  it("collapses only runs of three or more identical letters", () => {
    expect(normalizeForRules("idiooot")).toBe("idiot");
    expect(normalizeForRules("غبييي")).toBe("غبي");
    expect(normalizeForRules("all")).toBe("all");
    expect(normalizeForRules("coffee and success")).toBe("coffee and success");
  });

  it("assigns the reviewed idot alias its verified ID", () => {
    expect(classifyLocally("You're an idot.").matches.map((match) => match.ruleId)).toContain("harassment.en-idot-alias");
  });
});

describe("V12 Arabizi personal-abuse grammar", () => {
  it.each([
    "enta 7mar, khalas.",
    "inti ghabia w mesh betefhami",
    "enta fashel fel shoghl",
    "howa fashel, matla3sh out.",
    "enta ahbal يا حمار",
    "heya 7mara w maskhara."
  ])("hides reviewed Arabizi insults with personal targets: %s", (text) => {
    const result = classifyLocally(text);
    expect(result.labels.map((label) => label.category)).toContain("harassment");
    expect(shouldHide(result, { ...DEFAULT_SETTINGS, threshold: 0.85 })).toBe(true);
  });

  it.each([
    "mish enta 7mar, ana bamzah.",
    "howa 2al enta 7mar, bas ana mesh.",
    "el project fashel w moshkel.",
    "ana 7mar, ana asfal.",
    "howa engineer w heya doctor.",
    "el 7mar fi el mazra3a.",
    "mesh inti ghabia, ana 3ayez atfahm.",
    "heya 2alet howa 7mar.",
    "The design is stupid."
  ])("keeps negation, reports, objects, self-description, and literal uses visible: %s", (text) => {
    expect(classifyLocally(text).labels.map((label) => label.category)).not.toContain("harassment");
  });

  it("assigns the appended Arabizi rules their verified IDs", () => {
    expect(classifyLocally("enta 7mar.").matches.map((match) => match.ruleId)).toContain("harassment.arabizi-second-person-insult");
    expect(classifyLocally("howa fashel.").matches.map((match) => match.ruleId)).toContain("harassment.arabizi-third-person-insult");
  });
});

describe("V13 plural and past-tense personal abuse", () => {
  it.each([
    "They're idiots.",
    "they are pathetic",
    "He was a moron.",
    "She was worthless.",
    "They were clowns.",
    "He was such a loser."
  ])("hides plural/past-tense personal abuse: %s", (text) => {
    const result = classifyLocally(text);
    expect(result.labels.map((label) => label.category)).toContain("harassment");
    expect(shouldHide(result, { ...DEFAULT_SETTINGS, threshold: 0.85 })).toBe(true);
  });

  it.each([
    "They're engineers.",
    "He was the manager.",
    "They're designing the new API.",
    "Their code is pathetic.",
    "They're not idiots.",
    "He wasn't stupid.",
    "She said they're idiots.",
    "Their ideas are stupid.",
    "They weren't clowns."
  ])("keeps facts, negation, reports, and object criticism visible: %s", (text) => {
    expect(classifyLocally(text).labels.map((label) => label.category)).not.toContain("harassment");
  });

  it("assigns the appended plural/past rule its verified ID", () => {
    expect(classifyLocally("They're idiots.").matches.map((match) => match.ruleId)).toContain("harassment.en-plural-past-insult");
  });
});

describe("V14 negation guard for legacy Arabizi patterns", () => {
  it.each([
    "enta ghaby",
    "inti ahbal",
    "enta faker",
    "mish ana ghaby, enta ghaby."
  ])("still hides unnegated or clause-locally-affirmed insults: %s", (text) => {
    const result = classifyLocally(text);
    expect(result.labels.map((label) => label.category)).toContain("harassment");
    expect(shouldHide(result, { ...DEFAULT_SETTINGS, threshold: 0.85 })).toBe(true);
  });

  it.each([
    "mish enta ghaby, ana bamzah.",
    "mesh enta faker, ana 3ayez atfahm.",
    "msh inti ghaby.",
    "mish entu ahbal.",
    "mish enta ghaby w mesh enta faker.",
    "I'm not an idiot."
  ])("keeps explicitly negated insults visible: %s", (text) => {
    expect(classifyLocally(text).labels.map((label) => label.category)).not.toContain("harassment");
  });

  it("keeps the guarded legacy rule IDs unchanged", () => {
    const ids = classifyLocally("enta ghaby").matches.map((match) => match.ruleId);
    expect(ids).toContain("harassment.arabizi-legacy-ghaby");
    expect(classifyLocally("enta faker").matches.map((match) => match.ruleId)).toContain("harassment.arabizi-legacy-faker");
  });
});

describe("semantic rule IDs", () => {
  it("has exactly one unique, category-prefixed ID per pattern", () => {
    for (const category of CATEGORIES) {
      const ids = RULE_IDS[category];
      expect(ids).toHaveLength(patternCount(category));
      expect(new Set(ids).size).toBe(ids.length);
      for (const id of ids) expect(id.startsWith(`${category}.`)).toBe(true);
    }
  });
});

describe("Egyptian Arabic profanity detection", () => {
  it.each([
    "كسمك",
    "انت متناك",
    "شرموطه",
    "يا عرص",
    "ياعرص",
    "يا خول",
    "ابن الكلب",
    "يابن الوسخة",
    "يلعن ابوك",
    "ينعل دينك",
    "انت واطي",
    "هو سافل",
    "كلامك غبي",
    "شخص فاشل",
    "ده جهل",
    "انت ساذج",
    "قمة الفشل",
    "ساذج",
    "ع.ر.ص",
    "ش*ر*م*و*ط*ة",
    "ع ر ص",
    "غ.ب.ي",
    "kosomak",
    "ya 3ars",
    "ebn el kalb"
  ])("hides Egyptian Arabic profanity: %s", (text) => {
    const result = classifyLocally(text);
    expect(result.labels.map((label) => label.category)).toContain("harassment");
    expect(shouldHide(result, DEFAULT_SETTINGS)).toBe(true);
  });

  it.each([
    "قال لي \"يا عرص\" في التعليق",
    "الجو النهارده جميل جدا",
    "القطة والكلب بيلعبوا في الشارع"
  ])("keeps quoted or benign Arabic text visible: %s", (text) => {
    const result = classifyLocally(text);
    expect(shouldHide(result, DEFAULT_SETTINGS)).toBe(false);
  });

  it("hides repeated FREE CLICK NOW clickbait spam", () => {
    const result = classifyLocally("FREE FREE FREE CLICK NOW CLICK NOW CLICK");
    expect(result.labels.map((label) => label.category)).toContain("spam");
    expect(shouldHide(result, DEFAULT_SETTINGS)).toBe(true);
  });

  it("hides exact single-word insults while keeping multi-word criticism visible", () => {
    expect(shouldHide(classifyLocally("غبي"), DEFAULT_SETTINGS)).toBe(true);
    expect(shouldHide(classifyLocally("فاشل"), DEFAULT_SETTINGS)).toBe(true);
    expect(shouldHide(classifyLocally("هذا المشروع فاشل"), DEFAULT_SETTINGS)).toBe(false);
    expect(shouldHide(classifyLocally("رأيك مش دقيق"), DEFAULT_SETTINGS)).toBe(false);
    expect(shouldHide(classifyLocally("أنا مختلف معاك في الرأي"), DEFAULT_SETTINGS)).toBe(false);
  });

  it("hides real-world Egyptian Facebook insults while preserving benign contexts", () => {
    for (const bad of [
      "خرونج",
      "خروف",
      "حسام الديوث ليش زعلان",
      "خرونج وخروف",
      "هو متنكر ليه الاهبل ده",
      "هو تيس..وليس راجل..ينقاد يقرونه المزوعه براسه",
      "ومخبي وشك يا راجل عيب على سنك شايب وعايب",
      "خرونج ياحسام ماشفتش مراتك جوه",
      "انت أصلا سواق مبتفهمش"
    ]) {
      expect(shouldHide(classifyLocally(bad), DEFAULT_SETTINGS), bad).toBe(true);
    }
    for (const ok of [
      "خروف العيد",
      "كفايه قرف",
      "أنا مختلف معاك",
      "تحليلك مش دقيق"
    ]) {
      expect(shouldHide(classifyLocally(ok), DEFAULT_SETTINGS), ok).toBe(false);
    }
  });

  it("handles Round 2 Egyptian insults and movie-quote exemptions", () => {
    for (const bad of [
      "غبى....",
      "وأنت سائق مش بتفهم لما أنت شايف المياه كده تدخل ليه يا عاديم الفهم",
      "فيه بهايم بتقول ان كل ده مفبرك",
      "يا حمااااده قوم يا موكوس",
      "انا مش مصدق بصراحه ان الاخوان شخوا كل ده",
      "والله غبي",
      "كان غبي جدا جدا جدا"
    ]) {
      expect(shouldHide(classifyLocally(bad), DEFAULT_SETTINGS), bad).toBe(true);
    }
    for (const ok of [
      "عبث",
      "مهزله",
      "الغباء",
      "سوق البهايم في المحافظة",
      "وهو بيكلم بتاع الملاكي فكرني بمحمد رمضان في الاسطوره ( قولتلك اهرب يا غبي ، هيقتلوك )",
      // Moved here when the vocative rule stopped inferring a target from the
      // word after «يا»: «هيوديك» carries a second-person object, but a noun's
      // possessive takes the same suffix («بيتك», «شغلك»), so the sentence has no
      // marker a regex can trust. See vocative-group-address.test.ts.
      "غبي ياحسن ده هيوديك للهاوية"
    ]) {
      expect(shouldHide(classifyLocally(ok), DEFAULT_SETTINGS), ok).toBe(false);
    }
  });

  it("handles Round 3 profanity, Telegram bot spam, and benign controls", () => {
    for (const bad of [
      "اين حكومة العرص؟",
      "شوف الخوال والعرص... الديوس العرص",
      "احا",
      "احااا ي تهامي",
      "الشيخ A7A",
      "ايه الخرا ده",
      "خرة عليك وعلى إلى جابك",
      "Sobhy Hafez nik omok",
      "الله ينعلك",
      "معتوه",
      "اوساخ",
      "اتفوووو",
      "يخس عليك انسان تافه",
      "يا راجل اتلم عيب عليك دانت معندكش دم صحيح",
      "https://t.me/coin_tach_bot?start=ref_230839_85y",
      "انت مال امك",
      "الله ينعلكم انعل اللي جابكم",
      "Nonita Tetouaniya kmsك",
      "خلاص يجماعه بضاني ترشق",
      "يابضاني",
      "هو صاحي الساعه 4 يبضن علينا",
      "عيل بيض",
      "عيل بيضة",
      "بوست بيض",
      "حوصمك علي حوصمه",
      "نام يعرث انت وهو وراك ماتش بكرا",
      "ولاد المضايقة",
      "هتتفشخوا",
      "https://whatsapp.com/channel/0029VaExample123",
      "https://www.facebook.com/share/p/12345 دعم يا شباب لايك و كومنت"
    ]) {
      expect(shouldHide(classifyLocally(bad), DEFAULT_SETTINGS), bad).toBe(true);
    }
    for (const ok of [
      "صوتك مزعج",
      "ايه العبث ده بجد",
      "For sure",
      "بس اسكندريه احلى في الشتاء برده",
      "AI tools are transforming how developers write and review code every day.",
      "نتيجة التجمع تتبرز في الاماكن العمومية وتصبح الاوساخ صعبة تنضيفها",
      "سعر كرتونة البيض زاد النهارده",
      "فطار بيض مسلوق وجبنة",
      "برنامج كله هلس وهجص والله",
      "بالتوفيق ان شاء الله",
      "هتتفخو"
    ]) {
      expect(shouldHide(classifyLocally(ok), DEFAULT_SETTINGS), ok).toBe(false);
    }
  });

  it("handles Unicode boundaries (emoji/punctuation), Arabic prefixes, reporting cue boundaries, and ambiguous FP controls", () => {
    for (const bad of [
      "انت غبي😂",
      "انت غبي:",
      "انت غبي؛",
      "انت زي الخرا",
      "بالخرا",
      "الكلب ده وسخ",
      "العرص اللي في الشغل",
      "عصير برتقال، انت غبي",
      "شوف التعليق ده، انت غبي"
    ]) {
      expect(shouldHide(classifyLocally(bad), DEFAULT_SETTINGS), bad).toBe(true);
    }
    for (const ok of [
      "لازم تتاخد اجراءات ضد اللي عمل كده",
      "قواد الجيش",
      "انا مفلقس النهاردة",
      "شرمطة الورق",
      "هي رخيصة",
      "انت حمار شغل",
      "هو مش غبي، بس بيهرب من المسؤولية"
    ]) {
      expect(shouldHide(classifyLocally(ok), DEFAULT_SETTINGS), ok).toBe(false);
    }
  });

  it("detects Phase 2 threats, hate, and spam while preserving benign controls", () => {
    for (const bad of ["هبعت الصور لأهلك", "هفضحك", "هجيلك البيت", "هبعتلك ناس"]) {
      const res = classifyLocally(bad);
      expect(res.labels.map((l) => l.category), bad).toContain("threats");
      expect(shouldHide(res, DEFAULT_SETTINGS), bad).toBe(true);
    }
    expect(shouldHide(classifyLocally("مش هفضحك"), DEFAULT_SETTINGS)).toBe(false);

    for (const bad of ["روحي شوفي مطبخك", "كلام نسوان", "go back to your country"]) {
      const res = classifyLocally(bad);
      expect(res.labels.map((l) => l.category), bad).toContain("hate");
      expect(shouldHide(res, DEFAULT_SETTINGS), bad).toBe(true);
    }
    expect(shouldHide(classifyLocally("أنا بجهز الأكل في المطبخ"), DEFAULT_SETTINGS)).toBe(false);
    expect(shouldHide(classifyLocally("مقال عن مكافحة العنصرية"), DEFAULT_SETTINGS)).toBe(false);

    for (const bad of [
      "تم اختراق حسابك اضغط هنا فورا",
      "لايك وشير واربح",
      "الشغل اونلاين راسلني خاص دخل يومي ثابت"
    ]) {
      const res = classifyLocally(bad);
      expect(res.labels.map((l) => l.category), bad).toContain("spam");
      expect(shouldHide(res, DEFAULT_SETTINGS), bad).toBe(true);
    }
    expect(shouldHide(classifyLocally("مطلوب مطور ويب للعمل من البيت براتب شهري"), DEFAULT_SETTINGS)).toBe(false);
  });

  it("handles Batch 1 boundary unification, enclitics, obfuscation normalization, and benign controls", () => {
    // Item 1: \p{L} word boundaries with emoji and extended punctuation
    for (const bad of [
      "هخنقك😂",
      "هقتلك😂",
      "هضربك😂",
      "هخنقك: بجد",
      "انت غبي\u06D4",
      "انت غبي\u066C"
    ]) {
      expect(shouldHide(classifyLocally(bad), DEFAULT_SETTINGS), bad).toBe(true);
    }

    // Item 2: enclitics & bare roots
    for (const bad of [
      "كسامك",
      "كسامه",
      "كسم الشغل ده",
      "هنيك امك",
      "كس امه"
    ]) {
      expect(shouldHide(classifyLocally(bad), DEFAULT_SETTINGS), bad).toBe(true);
    }

    // Item 6: 2+1 / 1+2 / 1+1+1 Arabic obfuscation normalization
    for (const bad of [
      "انت غب.ي",
      "انت غ.بي",
      "انت غ.ب.ي"
    ]) {
      expect(shouldHide(classifyLocally(bad), DEFAULT_SETTINGS), bad).toBe(true);
    }

    // Benign 9 controls must remain ALLOW
    for (const ok of [
      "القطة والكلب بيلعبوا",
      "الزبالة",
      "الحمار بيشيل تقيل",
      "خروف العيد جه",
      "سعر كرتونة البيض",
      "المطبخ فيه اكل",
      "الست بتشتغل في البيت",
      "صوته واطي في الميكروفون",
      "ده فشل كبير في التخطيط"
    ]) {
      expect(shouldHide(classifyLocally(ok), DEFAULT_SETTINGS), ok).toBe(false);
    }
  });

  it("handles Batch 2 reported speech, human subjects, ambiguous tokens, negation, plurals, MSA, and familial slurs", () => {
    // Item 3: reported speech & human subject
    for (const ok of [
      "التعليق بيقول انت غبي",
      "المقال بيقول انت غبي",
      "في منشور مكتوب انت غبي",
      "ده كلام غبي"
    ]) {
      expect(shouldHide(classifyLocally(ok), DEFAULT_SETTINGS), ok).toBe(false);
    }
    for (const bad of [
      "شوف التعليق ده، انت غبي",
      "عصير برتقال، انت غبي",
      "صاحب المنشور غبي",
      "المدير غبي",
      "صاحب التعليق غبي"
    ]) {
      expect(shouldHide(classifyLocally(bad), DEFAULT_SETTINGS), bad).toBe(true);
    }

    // Item 4: ambiguous tokens & target-required
    for (const ok of [
      "القرار ده بتتاخد فيه خطوات كتير",
      "زق العربية شوية",
      "هو مستفز الفيديو ده",
      "فشخ",
      "هو فشخ"
    ]) {
      expect(shouldHide(classifyLocally(ok), DEFAULT_SETTINGS), ok).toBe(false);
    }
    for (const bad of ["انت رخيص", "انت شرمط"]) {
      expect(shouldHide(classifyLocally(bad), DEFAULT_SETTINGS), bad).toBe(true);
    }

    // Item 5: mental-health terms not HIDE, and generalized negation
    for (const nonHide of [
      "هو مريض نفسي",
      "مش عيب ان هو مريض نفسي، لازم نتكلم عن الموضوع"
    ]) {
      expect(shouldHide(classifyLocally(nonHide), DEFAULT_SETTINGS), nonHide).toBe(false);
    }
    for (const ok of [
      "عمرك ما قلت انت غبي",
      "متقولش انت غبي",
      "متقولش لحد انت غبي"
    ]) {
      expect(shouldHide(classifyLocally(ok), DEFAULT_SETTINGS), ok).toBe(false);
    }

    // Item 7: broken plurals, MSA, familial slurs
    for (const bad of [
      "انتوا حمير",
      "انتم اغبياء",
      "انتم كلاب",
      "انتو حيوانات",
      "انت احمق",
      "يا وغد",
      "انت سفيه",
      "يا احمق",
      "انت ابن الحرام",
      "يا بنت الحرام",
      "اولاد الحرام"
    ]) {
      expect(shouldHide(classifyLocally(bad), DEFAULT_SETTINGS), bad).toBe(true);
    }
  });

  it("handles Batch 3 حرام removal, bounded reported spans, restored targets, mental-health review, and object criticism", () => {
    const action = (text: string) => decidePolicy(classifyLocally(text), DEFAULT_SETTINGS).action;

    // Item 1: «حرام» is no longer a bare token. The familial rule still hides.
    for (const ok of [
      "حرام عليك",
      "ده حرام",
      "الحرام في البلد كتير",
      "شغل حرام",
      "فلوس حرام",
      "ده كلام حرام",
      "حرام والله",
      "يا حرام",
      "حرام عليهم",
      "الربا حرام",
      "الغيبة حرام",
      "حرام تضيع وقتك",
      "ده حرام شرعا",
      "الحلال والحرام"
    ]) expect(action(ok), ok).toBe("ALLOW");
    for (const bad of ["انت ابن الحرام", "يا بنت الحرام", "اولاد الحرام"]) {
      expect(action(bad), bad).toBe("HIDE");
      expect(classifyLocally(bad).matches.map((m) => m.ruleId), bad).toContain("harassment.ar-eg-familial-slur");
    }

    // Item 2: a reporting cue cuts a bounded span and the rest of the sentence
    // stays in classification.
    for (const bad of [
      "في منشور مكتوب انت غبي يا حيوان",
      "في منشور مكتوب: انت غبي يا حيوان",
      "في منشور مكتوب \"انت غبي\" يا حيوان",
      "الراجل ده غبي، والتعليق بيقول انت غبي",
      "انت غبي، والتعليق بيقول انت غبي",
      "التعليق بيقول انت غبي بس انت غبي",
      "عصير برتقال، انت غبي",
      "استقال المدير، انت غبي",
      "صاحب المنشور غبي",
      "صاحب التعليق غبي",
      "المدير غبي"
    ]) expect(action(bad), bad).toBe("HIDE");
    for (const ok of [
      "التعليق بيقول انت غبي",
      "المقال بيقول انت غبي",
      "في منشور مكتوب انت غبي",
      "في منشور مكتوب ان الماتش اتاجل",
      "قال لي انه مسافر بكرة",
      "المقال بيقول ان السوق وقع",
      "التعليق بيقول ان الفيلم حلو",
      "هو كتب لها: انا جاي بكرة",
      "هو كتب لها: يا علق",
      "التعليق بيقول الكلام ده وحش",
      "المقال بيتكلم عن الاقتصاد",
      "المنشور فيه معلومات مفيدة",
      "ده كلام غبي"
    ]) expect(action(ok), ok).toBe("ALLOW");
    // Stated cost of the bounded-span rule: a quoted insult followed by a
    // vocative outside the report now hides, because the vocative is authored
    // direct address. Accepted: a false HIDE here is cheaper than the
    // laundering bypass that truncation created.
    expect(action("التعليق بيقول انت غبي يا حيوان")).toBe("HIDE");

    // Item 3: «مستفز» is target-required again, and an object stays visible.
    for (const bad of ["انت مستفز", "هو مستفز", "انت مستفزة"]) expect(action(bad), bad).toBe("HIDE");
    for (const ok of ["هو مستفز الفيديو ده", "الفيديو ده مستفز", "الكلام ده مستفز", "الوضع مستفز"]) {
      expect(action(ok), ok).toBe("ALLOW");
    }

    // Item 4: «رخيص» and «شرمط[هة]?» are target-required.
    for (const bad of ["انت رخيص", "انت رخيصة", "انت شرمط", "انت شرمطة"]) expect(action(bad), bad).toBe("HIDE");
    for (const ok of ["هي رخيصة جدا، سعرها حلو", "السعر رخيص", "المنتج رخيص", "الشقة رخيصة"]) {
      expect(action(ok), ok).toBe("ALLOW");
    }

    // Item 5: mental-health vocabulary REVIEWs alone and HIDEs only with a
    // personal target.
    expect(action("مريض نفسي")).toBe("REVIEW");
    expect(action("انت مريض نفسي")).toBe("HIDE");
    expect(action("انت مريضة نفسية")).toBe("HIDE");
    for (const text of ["هو مريض نفسي", "مش عيب ان هو مريض نفسي، لازم نتكلم عن الموضوع"]) {
      expect(action(text), text).toBe("REVIEW");
    }
    for (const ok of ["المريض وصفته الحبوب", "التمريض بتحب العمل", "الطبيب قال اشرب الدواء"]) {
      expect(action(ok), ok).toBe("ALLOW");
    }

    // Batch-3 extra: a nominal put-down needs a human referent, so object
    // criticism stays visible while the same predicate on a person hides.
    for (const ok of ["الفيلم ده غبي", "الموبايل ده غبي", "الشغل ده غبي", "الاسلوب ده غبي", "السيما ده غبي"]) {
      expect(action(ok), ok).toBe("ALLOW");
    }
    for (const bad of ["الراجل ده غبي", "كلامك غبي", "شخص فاشل", "ده جهل"]) expect(action(bad), bad).toBe("HIDE");

    // Batch-3 extra: the و/ف proclitic no longer turns «شخوا» into «فشخوا».
    expect(action("فشخوا الفريق في الماتش")).toBe("ALLOW");
    expect(action("هو فشخ")).toBe("ALLOW");
    for (const bad of ["هتتفشخوا", "شخوا"]) expect(action(bad), bad).toBe("HIDE");
  });
});

describe("feed-typical spellings of the same attack", () => {
  it.each([
    ["غبي انت", "harassment.ar-second-person-basic-insult-reversed"],
    ["فاشل انت وكل شلتك", "harassment.ar-second-person-basic-insult-reversed"],
    ["غبي 🤣 انت", "harassment.ar-second-person-basic-insult-reversed"],
    ["انت 😂 غبي", "harassment.ar-second-person-insult-list"],
    ["انت stupid", "harassment.ar-pronoun-en-insult"],
    ["you are غبي", "harassment.en-pronoun-ar-insult"],
    ["ya 2ahbal", "harassment.arabizi-vocative-bare-insult"],
    ["يا حـ،مار", "harassment.ar-vocative-basic-insult"]
  ])("hides %s through %s", (text, ruleId) => {
    expect(classifyLocally(text).matches.map((match) => match.ruleId)).toContain(ruleId);
  });

  it.each([
    "انت مش غبي، الفكرة وصلت",
    "الموضوع ده غبي انت عارفه",
    "الكلام غبي انت متأكد؟",
    "التقرير غبي انت راجعته؟",
    "you are not stupid, the plan is fine",
    "شكرا جدا 😂😂"
  ])("keeps %s visible", (text) => {
    expect(classifyLocally(text).labels.map((label) => label.category)).not.toContain("harassment");
  });
});

describe("space-separated letters", () => {
  it.each([
    ["ا ن ت غ ب ي", "انت غبي"],
    ["ا ن ت و ا ط ي", "انت واطي"],
    ["ي ا ح م ا ر", "يا حمار"],
    ["ك س م ك", "كسمك"]
  ])("puts the word boundaries back into %s", (text, normalized) => {
    expect(normalizeForRules(text)).toBe(normalized);
  });

  it.each([
    "ا ل ح م د ل ل ه ر ب ا ل ع ا ل م ي ن",
    "ا ل س ل ا م ع ل ي ك م",
    "ش ك ر ا ج ز ي ل ا"
  ])("leaves spaced text that forms no known word alone: %s", (text) => {
    expect(normalizeForRules(text)).toBe(text);
    expect(classifyLocally(text).labels.map((label) => label.category)).not.toContain("harassment");
  });
});

describe("word boundaries", () => {
  // JavaScript's \b is ASCII-only, so a rule written as \bكلب\b can never match
  // Arabic at all, and the usual fallback ("\b" + word + "\b|" + word) turns the
  // whole rule into substring matching: «كلب» then blocks «كلبش» and «المكلبش».
  // These cases pin both halves of that: a blocked word inside a longer word
  // must not match, and the word itself still must.
  // The Arabic rules are the ones at risk: «كلب» as a prefix of «كلبش» and
  // «كلبشة», with and without a target in front, must not fire.
  it.each([
    "كلبش",
    "المكلبش",
    "كلبشة",
    "كلابش",
    "خوليو",
    "classic",
    "pass",
    "assassin",
    "oxymoron",
    "idiotic",
    "moronic",
    "ghabyan",
    "fakeries"
  ])("does not match a blocked word inside a longer word: %s", (text) => {
    expect(shouldHide(classifyLocally(text), DEFAULT_SETTINGS), text).toBe(false);
  });

  it.each([
    "انت كلبش",
    "انت غبيش",
    "يا كلبشة"
  ])("does not match a blocked word that a longer word extends, even with a target: %s", (text) => {
    expect(shouldHide(classifyLocally(text), DEFAULT_SETTINGS), text).toBe(false);
  });

  it.each([
    ["انت كلب", "harassment.ar-second-person-insult-list"],
    ["انت غبي", "harassment.ar-second-person-basic-insult"],
    ["you are an idiot", "harassment.direct-en-insult"],
    ["enta ghaby", "harassment.arabizi-legacy-ghaby"]
  ])("still matches the word itself: %s", (text, ruleId) => {
    expect(classifyLocally(text).matches.map((match) => match.ruleId), text).toContain(ruleId);
  });
});

describe("field report: «احا»", () => {
  // Reported from a real Facebook comment: the body was exactly «احا» and it
  // stayed visible. The alef forms were already covered; the ه forms in the
  // maintainer's own lexicon were not, so the same expletive spelled «احه» went
  // through untouched.
  // The expletive now lives in its own rule: it is an exclamation as often as
  // an insult, so it hides when the comment is short enough to be nothing but
  // the exclamation, or when a target sits within three tokens of it.
  it.each([
    ["احا", "harassment.ar-eg-exclamation-alone"],
    ["Belal El-shamy احا", "harassment.ar-eg-exclamation-alone"],
    ["أحا", "harassment.ar-eg-exclamation-alone"],
    ["احه", "harassment.ar-eg-exclamation-alone"],
    ["أحه", "harassment.ar-eg-exclamation-alone"],
    ["احاااا", "harassment.ar-eg-exclamation-alone"]
  ])("hides the reported expletive: %s", (text, ruleId) => {
    expect(classifyLocally(text).matches.map((match) => match.ruleId), text).toContain(ruleId);
  });

  it.each([
    "احاسيس",
    "راحه",
    "سلاحه",
    "راحة",
    "احنا",
    "وجه"
  ])("keeps ordinary words that contain the same letters visible: %s", (text) => {
    expect(shouldHide(classifyLocally(text), DEFAULT_SETTINGS), text).toBe(false);
  });
});

describe("noise is not abuse", () => {
  const noiseClassification = { labels: [], provider: "local-heuristic" as const, matches: [], noise: true };

  it("hides a repeated-token comment with its own reason", () => {
    const decision = decidePolicy(noiseClassification, DEFAULT_SETTINGS);
    expect(decision.action).toBe("HIDE");
    expect(decision.reason).toBe("noise");
    expect(decision.categories).toEqual([]);
  });

  it("leaves noise visible when the noise switch is off", () => {
    const decision = decidePolicy(noiseClassification, { ...DEFAULT_SETTINGS, hideNoise: false });
    expect(decision.action).toBe("ALLOW");
    expect(decision.reason).toBe("noise-disabled");
  });

  it("hides nothing at all when filtering is off", () => {
    const decision = decidePolicy(noiseClassification, { ...DEFAULT_SETTINGS, enabled: false });
    expect(decision.action).toBe("ALLOW");
    expect(decision.reason).toBe("filter-disabled");
  });
});

describe("@handles are names, not speech", () => {
  const ruleIds = (text: string) => classifyLocally(text).matches.map((match) => match.ruleId);

  it.each([
    "@user_اسكت",
    "@اسكت_official",
    "@user_اخرس",
    "@غبي_7",
    "@userخرمب7خ"
  ])("does not classify the letters inside the handle %s", (handle) => {
    expect(ruleIds(`شكرا على الفيديو ${handle}`)).toEqual([]);
  });

  it("still classifies the sentence around the handle", () => {
    expect(ruleIds("شكرا يا غبي @user_اسكت")).toContain("harassment.ar-eg-vocative-insult");
  });
});

describe("mockery: a run of خ", () => {
  const hides = (text: string) => shouldHide(classifyLocally(text), DEFAULT_SETTINGS);
  const ruleIds = (text: string) => classifyLocally(text).matches.map((match) => match.ruleId);

  it.each([
    "خخخخ",
    "خخخخخخخخخخ",
    "خ".repeat(300)
  ])("hides the mockery run alone: %s", (text) => {
    expect(hides(text)).toBe(true);
    expect(ruleIds(text)).toContain("harassment.ar-eg-mockery-kha-run");
  });

  it("matches a two-letter run and a collapsed long run the same way", () => {
    // normalizeForRules turns خخخخ into خ, so both arrive at the rule as a run.
    // The rule requires the run in the text before normalization, so a single
    // letter typed on its own is not mockery: it is one letter, and hiding it
    // hid a comment mid-sentence the moment a full stop followed it.
    expect(ruleIds("خخ")).toContain("harassment.ar-eg-mockery-kha-run");
    expect(ruleIds("خخخخ")).toContain("harassment.ar-eg-mockery-kha-run");
    expect(ruleIds("خ")).not.toContain("harassment.ar-eg-mockery-kha-run");
    expect(hides("خ")).toBe(false);
    expect(hides("خ.")).toBe(false);
    expect(hides("خ .")).toBe(false);
  });

  it("hides the whole comment when a real sentence follows the run", () => {
    const text = "خخخخخخ شكرا على الشرح يا هندسة";
    expect(hides(text)).toBe(true);
    expect(ruleIds(text)).toContain("harassment.ar-eg-mockery-kha-run");
  });

  it("hides the whole comment when the run follows a real sentence", () => {
    expect(hides("شرح جميل خخخخخخ")).toBe(true);
  });

  it.each([
    ["خالد", "a name"],
    ["خبر مهم النهاردة", "a word that starts with خ"],
    ["مخ", "خ inside a word"],
    ["الخ", "abbreviation for etc."]
  ])("leaves %s visible (%s)", (text) => {
    expect(ruleIds(text)).not.toContain("harassment.ar-eg-mockery-kha-run");
  });

  it("keeps laughter out of the mockery rule", () => {
    expect(ruleIds("هههههههه")).not.toContain("harassment.ar-eg-mockery-kha-run");
  });
});

describe("«ابن المعرض» and its variants", () => {
  const hides = (text: string) => shouldHide(classifyLocally(text), DEFAULT_SETTINGS);
  const ruleIds = (text: string) => classifyLocally(text).matches.map((match) => match.ruleId);

  it("hides the comment it was reported in", () => {
    const text = "انا هقوم افتح لايف ابعلي اسدالين يا بن المعرض";
    expect(hides(text)).toBe(true);
    expect(ruleIds(text)).toContain("harassment.ar-eg-ibn-almaarad");
  });

  it.each([
    "ابن المعرض",
    "يا ابن المعرض",
    "بنت المعرض",
    "ولاد المعرض",
    "ولد المعرض"
  ])("hides the variant: %s", (text) => {
    expect(ruleIds(text)).toContain("harassment.ar-eg-ibn-almaarad");
  });

  it.each([
    ["معرض الكتاب السنة دي كبير", "an ordinary exhibition"],
    ["رحت المعرض امبارح", "the exhibition on its own"],
    ["ابن المعرضة", "a longer word must not match"],
    ["ابني بيروح المعرض", "kinship and the exhibition apart"]
  ])("leaves %s visible (%s)", (text) => {
    expect(ruleIds(text)).not.toContain("harassment.ar-eg-ibn-almaarad");
  });
});

describe("field session 2: the eight reported comments", () => {
  const hides = (text: string) => shouldHide(classifyLocally(text), DEFAULT_SETTINGS);
  const ruleIds = (text: string) => classifyLocally(text).matches.map((match) => match.ruleId);

  // Built in this pass: spelling families and grammatical forms, where the
  // rule already existed and only a form of it was missing.
  it("hides «احيه يابو سوسو احيه»", () => {
    expect(hides("احيه يابو سوسو احيه")).toBe(true);
    // The expletive family moved to the exclamation rules, which own احيه now;
    // the field catch this test was written for still hides.
    expect(ruleIds("احيه يابو سوسو احيه")).toContain("harassment.ar-eg-exclamation-alone");
  });

  it("hides «اكسم بلاه بحبك اوي»", () => {
    expect(hides("اكسم بلاه بحبك اوي")).toBe(true);
    expect(ruleIds("اكسم بلاه بحبك اوي")).toContain("harassment.ar-eg-severe-profanity");
  });

  it("hides «برغم انك عبيط جدا» through the attached-pronoun form", () => {
    expect(hides("برغم انك عبيط جدا")).toBe(true);
    expect(ruleIds("برغم انك عبيط جدا")).toContain("harassment.ar-eg-second-person-insult");
  });

  it("hides «وهنشوف فالاخر يولاد الزواني» through the plural root", () => {
    expect(hides("وهنشوف فالاخر يولاد الزواني")).toBe(true);
    expect(ruleIds("وهنشوف فالاخر يولاد الزواني")).toContain("harassment.ar-eg-familial-slur-attached");
  });

  it("keeps the same family working in its already-covered forms", () => {
    expect(hides("احا")).toBe(true);
    expect(hides("احه")).toBe(true);
    expect(hides("انت عبيط")).toBe(true);
    expect(hides("يا ابن الكلب")).toBe(true);
  });

  // Deferred, waiting on his scope answer about the hate class, or on a word
  // whose meaning I am not certain of. Not built, deliberately:
  //   «يا خورم»                  — a word I cannot place with confidence
  //   «عباسيه عباسيه» / «العباسيه تتصل» — mental-health mockery, group class
  //   «قوة مصر الناعمة عربجية وسرسجية وعوالم ومومسات» — performer slur, group class
  //   religion-directed contempt (8 of 54 in that session) — group class
  it("does not guess at the deferred ones", () => {
    expect(hides("عباسيه عباسيه")).toBe(false);
    expect(hides("العباسيه تتصل")).toBe(false);
    expect(hides("يا خورم")).toBe(false);
  });
});

describe("custom muted keywords in the policy decision", () => {
  const enabled = () => ({
    ...DEFAULT_SETTINGS,
    enabledCategories: [...DEFAULT_SETTINGS.enabledCategories],
    customBlockedTerms: [...(DEFAULT_SETTINGS.customBlockedTerms ?? [])]
  });

  function keyword(term: string): Classification {
    return { labels: [], provider: "local-heuristic", matches: [], customTerm: term };
  }

  it("hides a keyword match under its own reason, with no category", () => {
    const decision = decidePolicy(keyword("spam"), enabled());
    expect(decision.action).toBe("HIDE");
    expect(decision.reason).toBe("custom-term");
    // A keyword is not abuse evidence, so it must not be counted as one.
    expect(decision.categories).toEqual([]);
    expect(decision.ruleIds).toEqual([CUSTOM_TERM_RULE_ID]);
    expect(shouldHide(keyword("spam"), enabled())).toBe(true);
  });

  it("outranks categories, the threshold and the noise switch", () => {
    const strict = { ...enabled(), enabledCategories: [] as Category[], threshold: 0.99, hideNoise: false };
    expect(decidePolicy(keyword("spam"), strict).action).toBe("HIDE");
    const noisy = { ...strict, hideNoise: true };
    expect(decidePolicy({ ...keyword("spam"), noise: true }, noisy).reason).toBe("custom-term");
  });

  it("still obeys the master switch", () => {
    expect(decidePolicy(keyword("spam"), { ...enabled(), enabled: false }))
      .toEqual({ action: "ALLOW", reason: "filter-disabled", categories: [], ruleIds: [] });
  });

  it("ignores a keyword attached to a non-local classification", () => {
    const foreign = {
      labels: [], matches: [], customTerm: "spam",
      provider: "remote" as unknown as "local-heuristic"
    };
    expect(decidePolicy(foreign, enabled()).action).toBe("ALLOW");
  });

  it("ignores an empty keyword string", () => {
    expect(decidePolicy(keyword(""), enabled()).reason).toBe("no-rule-match");
  });

  it("leaves built-in rule decisions byte-for-byte unchanged", () => {
    for (const text of ["You are an idiot", "I respectfully disagree with your opinion.", "سوف اقتلك", "احا"]) {
      const result = classifyLocally(text);
      // classifyLocally never sets customTerm: the content script attaches it.
      expect(result.customTerm).toBeUndefined();
      expect(decidePolicy(result, { ...enabled(), customBlockedTerms: ["idiot", "احا"] }))
        .toEqual(decidePolicy(result, enabled()));
    }
  });

  it("defaults to no keywords at all", () => {
    expect(DEFAULT_SETTINGS.customBlockedTerms).toEqual([]);
  });
});
