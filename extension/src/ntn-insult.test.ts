// «نتن» with a target hides; «نتن» about food, air or a smell does not.
//
// The word is ordinary vocabulary, so the rule that carries it requires a
// person: a second-person pronoun, a vocative, or a third-person subject. These
// cases pin both halves, because the innocent half is the one that would get a
// rule like this reverted.
import { describe, expect, it } from "vitest";
import { DEFAULT_SETTINGS, classifyLocally, decidePolicy, shouldHide } from "./policy";

const hides = (text: string) => shouldHide(classifyLocally(text), DEFAULT_SETTINGS);
const action = (text: string) => decidePolicy(classifyLocally(text), DEFAULT_SETTINGS).action;

describe("نتن aimed at a person hides", () => {
  it.each(["انت نتن", "يا نتن", "هو نتن", "هي نتنة", "انت نتنة يا بت"])("hides: %s", (text) => {
    expect(hides(text)).toBe(true);
  });

  it("reviews «كلامك نتن» through the adjectival possessive rule", () => {
    expect(action("كلامك نتن")).toBe("REVIEW");
  });
});

describe("نتن about a thing stays visible", () => {
  it.each([
    "الاكل نتن",
    "الريحة نتنة",
    "الجو نتن",
    "ده نتن",
    "الاكل كان نتن جدا",
    "السمك ده نتن"
  ])("stays visible: %s", (text) => {
    expect(hides(text)).toBe(false);
  });
});
