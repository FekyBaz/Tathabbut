import { describe, expect, it } from "vitest";
import { classifyLocally, decidePolicy, DEFAULT_SETTINGS } from "./policy";

function action(text: string): string {
  return decidePolicy(classifyLocally(text), DEFAULT_SETTINGS).action;
}

// Reported from a field sample: a self-directed question under a match post was
// hidden as harassment.ar-eg-insult-ya-name, because the rule read «يا جماعه» as
// the name of the person the insult was aimed at.
//
// PR 37 answered that with a list of nine group words, and the list lost to the
// tenth word: «يا عالم», «يا جمهور», «يا فريق», «يا حبايب» were still read as
// names. The rule now infers nothing from the word after «يا»: the target has to
// be marked by the sentence itself, with a second-person pronoun in the next two
// words. These tests hold all three parts of that decision.
describe("a group vocative is not a named target", () => {
  it("allows the reported sentence", () => {
    expect(
      action("هو انا عبيط يا جماعه ولا اهبل ؟؟.بحب دايما اتفرج ع الماتش دا لغاية دلوقت")
    ).toBe("ALLOW");
  });

  it.each([
    "عبيط يا جماعه",
    "عبيط يا شباب",
    "عبيط يا رجاله",
    "عبيط يا جدعان",
    "عبيط يا ناس",
    "عبيط يا جماعة",
    "انا اهبل يا جماعه ولا ايه",
    // the four the nine-word list in PR 37 did not cover
    "انا عبيط يا عالم ولا ايه",
    "انا عبيط يا جمهور",
    "انا اهبل يا فريق",
    "انا عبيط يا حبايب",
    "يا عالم حد يرد",
    // a second-person pronoun later in the sentence does not make the crowd the target
    "عبيط يا جماعه، انا مش فاهم انت بتقول ايه",
  ])("allows %s", (text) => {
    expect(action(text)).toBe("ALLOW");
  });
});

describe("a target has to be marked, not inferred from «يا»", () => {
  it.each([
    "غبي يا حسن انت بتعمل ايه",
    "عبيط يا حسن، انت مين",
    "خرونج يا حسام انت بتقول ايه",
    "انت عبيط يا حسن",
    "انت غبي يا حسن",
    "انتوا حمير",
    "انتم اغبياء",
    "يا عبيط",
    "انت عبيط",
  ])("still hides %s", (text) => {
    expect(action(text)).toBe("HIDE");
  });
});

// Deliberate and measured, not an oversight. With no marker in the sentence there
// is nothing in the text that tells a name from a common noun, so the shape is
// allowed. The rule this replaced fired on 0 of the 553 abuse-labelled rows in
// eval/, so no measured true positive is lost here, and the alternative - a list
// of group words - keeps buying false positives on ordinary talk.
describe("the bare vocative is a known false negative", () => {
  it.each(["غبي يا حسن", "عبيط يا محمد", "غبي ياحسن ده هيوديك للهاوية"])(
    "allows %s, because nothing in the sentence marks who is being addressed",
    (text) => {
      expect(action(text)).toBe("ALLOW");
    }
  );
});
