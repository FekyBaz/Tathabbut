/**
 * Noise, not abuse.
 *
 * A comment that is nothing but a long run of one repeated token ("هههه…" for
 * three hundred characters, a wall of 😂, a line of "!!!!") carries no content
 * and no target. It is not an attack on anyone, so it must never be counted or
 * reported as abusive: it gets its own switch, its own reason and its own
 * counter.
 *
 * The boundaries are the whole point:
 * - the ENTIRE comment has to be the run. One real word anywhere and this does
 *   not fire, because "هههههههه انت بتضحكني" is a normal reply.
 * - the run has to be long. Across the 5,546 texts in eval/, the longest run of
 *   one repeated character is 8 (laughter inside a sentence), so 16 is double
 *   the longest thing ordinary text produced and short laughs stay visible.
 */

export type NoiseKind = "letters" | "emoji" | "punctuation";

export interface NoiseDecision {
  isNoise: boolean;
  kind: NoiseKind | null;
  /** Length of the run in characters, after whitespace is removed. */
  length: number;
}

// Runs of خ are mockery in Egyptian usage, not laughter, and the maintainer
// decides whether a mockery run hides or is only marked. They are excluded
// here so noise can never swallow them.
const MOCKERY_LETTERS: ReadonlySet<string> = new Set(["خ"]);

export const NOISE_THRESHOLDS = {
  letters: 16,
  emoji: 8,
  punctuation: 12
} as const;

const NOT_NOISE: NoiseDecision = { isNoise: false, kind: null, length: 0 };

const EMOJI_TOKEN = /\p{Extended_Pictographic}[\u{1F3FB}-\u{1F3FF}\uFE0F]*(?:\u200D\p{Extended_Pictographic}[\u{1F3FB}-\u{1F3FF}\uFE0F]*)*/gu;

export function classifyNoise(text: string): NoiseDecision {
  if (typeof text !== "string") return NOT_NOISE;
  const stripped = text.replace(/\s+/g, "");
  if (stripped === "") return NOT_NOISE;

  // One letter, repeated: "ههههه…", "hahahaha…", "ااااا…".
  if (/^\p{L}+$/u.test(stripped)) {
    const first = Array.from(stripped)[0];
    if (MOCKERY_LETTERS.has(first)) return NOT_NOISE;
    if (stripped.length === Array.from(stripped).filter((char) => char === first).length &&
        stripped.length >= NOISE_THRESHOLDS.letters) {
      return { isNoise: true, kind: "letters", length: stripped.length };
    }
    return NOT_NOISE;
  }

  // One emoji, repeated. Skin-tone modifiers and the variation selector are
  // part of the token, not separate characters.
  const emoji = stripped.match(EMOJI_TOKEN);
  if (emoji !== null && emoji.join("") === stripped) {
    if (emoji.length >= NOISE_THRESHOLDS.emoji && new Set(emoji).size === 1) {
      return { isNoise: true, kind: "emoji", length: emoji.length };
    }
    return NOT_NOISE;
  }

  // A punctuation or symbol run: "!!!!!!!!!!!!", "؟؟؟؟؟؟؟؟؟؟؟؟".
  if (/^[\p{P}\p{S}]+$/u.test(stripped)) {
    if (stripped.length >= NOISE_THRESHOLDS.punctuation) {
      return { isNoise: true, kind: "punctuation", length: stripped.length };
    }
  }
  return NOT_NOISE;
}
