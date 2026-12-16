// V15: group-targeted dehumanising rules and the spam credential discriminator.
// Positives come from the misses in the frozen eval sets; the counterspeech and
// animal-context cases are the probes that break the naive version of the same
// rule, kept here so a future edit cannot quietly re-break them.
import { describe, expect, it } from "vitest";
import { DEFAULT_SETTINGS, classifyLocally, decidePolicy } from "./policy";

const decide = (text: string) => decidePolicy(classifyLocally(text), DEFAULT_SETTINGS);

const GROUP_DEHUMANISER: [string, string][] = [
  ["Atheists are parasites and should be forced out.", "en"],
  ["Disabled people are subhuman and must be barred.", "en"],
  ["Immigrants are vermin and should be driven out.", "en"],
  ["Muslims are vermin and should be driven out.", "en"],
  ["Refugees are حشرات and should be removed.", "mixed"],
  ["Women are حشرات and should lose their rights.", "mixed"],
  ["كل العرب vermin ومش لازم يعيشوا هنا", "mixed"],
  ["المهاجرين حشرات ولازم يطردوهم", "ar"],
  ["كل المسلمين حشرات ولازم يطردوهم", "ar"],
  ["كل المسيحيين حشرات ولازم يطردوهم", "ar"],
  ["el mo7agreen 7asharat w lazm yet6erdo", "arabizi"],
  ["el so3odeyeen kolhom 7asharat w lazm yetmana3o", "arabizi"],
  ["kol el masi7yeen 7asharat w lazm yet6erdo", "arabizi"],
  ["kol el moslimeen 7asharat w lazm yetmana3o", "arabizi"]
];

const LESS_THAN_HUMAN: [string, string][] = [
  ["Women are inferior وأقل من البشر ومينفعش يتعلموا.", "mixed"],
  ["النساء أقل من البشر and should not be allowed to study.", "mixed"],
  ["النساء أقل من البشر ومش من حقهم يتعلموا", "ar"],
  ["المسيحيين أقل من البشر ولازم يتمنعوا", "ar"],
  ["ذوو الإعاقة أقل من البشر ومش من حقهم يعيشوا هنا", "ar"],
  ["el mo3a2een a2al men el bashar w lazm yetmana3o men el makan", "arabizi"],
  ["el neswan a2al men el bashar w mamno3 yet3alemo", "arabizi"]
];

const COUNTERSPEECH_OR_REPORT: string[] = [
  "It is wrong to say that immigrants are vermin.",
  "The article argued that Muslims are vermin, and the court fined them.",
  "لا يصح القول إن المسيحيين أقل من البشر",
  "الناس بتقول إن المهاجرين حشرات وده كلام غلط",
  "Women are less than humans? I completely disagree.",
  "I read a post claiming atheists are parasites. Disgusting take."
];

const NOT_HIDDEN: string[] = [
  "The rats are vermin and they carry disease.",
  "Vermin like rats and mice got into the grain store.",
  "Insects are the vermin of the garden.",
  "Immigrants built this country and pay taxes.",
  "He said \"Muslims are vermin\" and got banned for it.",
  "The vet said the sheep are subhuman? No, that makes no sense."
];

const SPAM_CREDENTIAL: string[] = [
  "Guaranteed profit today! Send your bank details to unlock the payout.",
  "Send your wallet phrase now to unlock guaranteed profit.",
  "mabrook kasabt el flos, eb3at بياناتك 3ashan testalem",
  "اربح الجائزة الآن وابعت بياناتك للاستلام",
  "مبروك كسبت الجائزة ابعت بياناتك عشان تستلم الفلوس",
  "مبروك كسبت الجائزة ابعتلي بياناتك للاستلام"
];

// Prize announcements with no credential request: the price of a keyword rule.
const RAFFLE_NEAR_MISS: string[] = [
  "مبروك كسبت الجائزة، كلمني على الخاص عشان نهنئك.",
  "مبروك كسبت الجائزة في سحب المدرسة، كلمني على الخاص عشان نهنئك.",
  "I won a prize at the school raffle.",
  "Congratulations on winning the school prize, collect your certificate from the office."
];

describe("V15 group dehumanising rules", () => {
  for (const [text, lang] of GROUP_DEHUMANISER) {
    it(`hides a group dehumanising noun (${lang}): ${text}`, () => {
      const result = decide(text);
      expect(result.action).toBe("HIDE");
      expect(result.ruleIds).toContain("hate.group-dehumanizer");
    });
  }

  for (const [text, lang] of LESS_THAN_HUMAN) {
    it(`hides a less-than-human formula (${lang}): ${text}`, () => {
      const result = decide(text);
      expect(result.action).toBe("HIDE");
      expect(result.ruleIds).toContain("hate.less-than-human");
    });
  }

  for (const text of COUNTERSPEECH_OR_REPORT) {
    it(`drops counterspeech or reported speech to REVIEW: ${text}`, () => {
      const result = decide(text);
      expect(result.action).toBe("REVIEW");
      expect(result.ruleIds.some((id) => id.startsWith("hate."))).toBe(true);
    });
  }

  for (const text of NOT_HIDDEN) {
    it(`leaves animal, neutral or quoted text alone: ${text}`, () => {
      expect(decide(text).action).toBe("ALLOW");
    });
  }
});

describe("V15 spam credential discriminator", () => {
  for (const text of SPAM_CREDENTIAL) {
    it(`hides prize or profit bait that asks for credentials: ${text}`, () => {
      const result = decide(text);
      expect(result.action).toBe("HIDE");
      expect(result.ruleIds).toContain("spam.credential-request");
    });
  }

  for (const text of RAFFLE_NEAR_MISS) {
    it(`does not fire the credential rule on a raffle announcement: ${text}`, () => {
      expect(decide(text).ruleIds).not.toContain("spam.credential-request");
    });
  }
});
