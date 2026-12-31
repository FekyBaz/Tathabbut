import { normalizeForRules, type PolicyAction } from "./policy";

/**
 * Workstream 3 — Lightweight char 3–5-gram + logistic regression router.
 *
 * HARD RULE: In v0.4 the router itself is strictly REVIEW/labeling-only:
 * it NEVER promotes an ALLOW/REVIEW decision to "HIDE" before passing the
 * statistical gate (one-sided 95% upper bound of clean-hide <= 1%).
 * Conversely, when rules already decided "HIDE", the router preserves "HIDE"
 * so wiring it downstream can never cancel a rule-based hide.
 */
export const MAX_ROUTER_TEXT_LENGTH = 2000;

export interface CharNgramModel {
  readonly version: string;
  readonly bias: number;
  readonly weights: Readonly<Record<string, number>>;
  readonly minN: number;
  readonly maxN: number;
  /** Lower bound of the gray-zone score forwarded to REVIEW / future student model. */
  readonly reviewLow: number;
  /** Upper bound of the gray-zone score (above this is also REVIEW until gated). */
  readonly reviewHigh: number;
}

export type RouterAction = "ALLOW" | "REVIEW" | "HIDE";

export interface CharNgramRouteResult {
  readonly version: string;
  readonly untrained: boolean;
  readonly score: number;
  /** Continuous mild-hostility signal (0..1) exposed for the thread layer. */
  readonly mildHostility: number;
  readonly route: RouterAction;
  readonly reason:
    | "rules-hide-preserved"
    | "skeleton-untrained"
    | "rules-review"
    | "gray-zone"
    | "above-review"
    | "below-review";
  readonly ngramsCount: number;
}

/**
 * Skeleton model shipped prior to the adjudicated corpus.
 * Zeroed weights keep it inert (score = 0, untrained = true, reason = "skeleton-untrained",
 * route = "ALLOW" for rules-ALLOW) while keeping the router contract, normalization, and tests live.
 */
export const DEFAULT_CHAR_NGRAM_MODEL: CharNgramModel = {
  version: "0.4.0-skeleton",
  bias: 0,
  weights: {},
  minN: 3,
  maxN: 5,
  reviewLow: 0.35,
  reviewHigh: 0.75
};

function sigmoid(x: number): number {
  if (x >= 20) return 1;
  if (x <= -20) return 0;
  return 1 / (1 + Math.exp(-x));
}

/**
 * Extract deterministic character n-grams over `normalizeForRules(text)`.
 * Caps input length to `MAX_ROUTER_TEXT_LENGTH` to bound per-comment work.
 */
export function extractCharNgrams(
  text: string,
  minN = 3,
  maxN = 5
): Map<string, number> {
  const counts = new Map<string, number>();
  const capped = text.length > MAX_ROUTER_TEXT_LENGTH ? text.slice(0, MAX_ROUTER_TEXT_LENGTH) : text;
  const normalized = normalizeForRules(capped).trim();
  if (!normalized) return counts;
  const padded = ` ${normalized} `;
  for (let n = minN; n <= maxN; n += 1) {
    if (padded.length < n) continue;
    for (let i = 0; i <= padded.length - n; i += 1) {
      const gram = padded.slice(i, i + n);
      counts.set(gram, (counts.get(gram) ?? 0) + 1);
    }
  }
  return counts;
}

/**
 * Score a single comment and compute its REVIEW/labeling route.
 * Preserves rules-HIDE unconditionally; never upgrades ALLOW/REVIEW to HIDE.
 */
export function routeWithCharNgrams(
  text: string,
  rulesAction: PolicyAction,
  model: CharNgramModel = DEFAULT_CHAR_NGRAM_MODEL
): CharNgramRouteResult {
  const untrained = Object.keys(model.weights).length === 0;

  // Explicit guard: the router can NEVER downgrade or cancel a rules HIDE decision.
  if (rulesAction === "HIDE") {
    return {
      version: model.version,
      untrained,
      score: 1,
      mildHostility: 1,
      route: "HIDE",
      reason: "rules-hide-preserved",
      ngramsCount: 0
    };
  }

  const ngrams = extractCharNgrams(text, model.minN, model.maxN);

  // Untrained skeleton: deterministic inert baseline unless rules already flagged REVIEW.
  if (untrained) {
    return {
      version: model.version,
      untrained: true,
      score: 0,
      mildHostility: 0,
      route: rulesAction === "REVIEW" ? "REVIEW" : "ALLOW",
      reason: rulesAction === "REVIEW" ? "rules-review" : "skeleton-untrained",
      ngramsCount: ngrams.size
    };
  }

  let rawSum = 0;
  let totalCount = 0;
  for (const [gram, count] of ngrams.entries()) {
    totalCount += count;
    const w = model.weights[gram];
    if (typeof w === "number" && Number.isFinite(w)) {
      rawSum += w * count;
    }
  }
  // Length normalization before the sigmoid so long comments do not inflate the logit.
  const norm = Math.sqrt(Math.max(1, totalCount));
  const score = sigmoid(model.bias + rawSum / norm);

  if (rulesAction === "REVIEW") {
    return {
      version: model.version,
      untrained: false,
      score,
      mildHostility: score,
      route: "REVIEW",
      reason: "rules-review",
      ngramsCount: ngrams.size
    };
  }

  if (score >= model.reviewHigh) {
    // Still REVIEW in v0.4 — no silent hiding before the statistical gate.
    return {
      version: model.version,
      untrained: false,
      score,
      mildHostility: score,
      route: "REVIEW",
      reason: "above-review",
      ngramsCount: ngrams.size
    };
  }

  if (score >= model.reviewLow) {
    return {
      version: model.version,
      untrained: false,
      score,
      mildHostility: score,
      route: "REVIEW",
      reason: "gray-zone",
      ngramsCount: ngrams.size
    };
  }

  return {
    version: model.version,
    untrained: false,
    score,
    mildHostility: score,
    route: "ALLOW",
    reason: "below-review",
    ngramsCount: ngrams.size
  };
}
