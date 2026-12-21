// Custom muted keywords ("كلمات مخصصة للحجب" / "Custom muted keywords").
//
// A user keyword is not a classification rule: it is an instruction from the
// person reading the feed, kept beside the settings and matched on this device.
// Nothing here changes a built-in rule, threshold or lexicon, and nothing here
// touches the network — the terms live in chrome.storage.sync inside
// `tathabbutSettings.customBlockedTerms` and never leave the browser.
//
// The matcher is literal by construction. The user's term is normalized, then
// fully regex-escaped, and only then wrapped in Unicode letter lookarounds, so
// no character the user typed can become regex syntax: no quantifier, no
// alternation, no group, and therefore no catastrophic backtracking. A 4000
// character comment costs one linear scan per term, bounded by the caps below.

import { CUSTOM_TERM_RULE_ID, normalizeForRules } from "./policy";

export { CUSTOM_TERM_RULE_ID };

/** How many keywords the settings may hold. */
export const MAX_CUSTOM_TERMS = 50;
/** Longest single term, measured after whitespace is collapsed. */
export const MAX_CUSTOM_TERM_LENGTH = 60;
/** Shortest term worth matching: a single letter hides half a feed. */
export const MIN_CUSTOM_TERM_LENGTH = 2;

// Control characters (newlines, tabs, NUL) never belong in a keyword: they are
// turned into spaces so a pasted multi-line block becomes one phrase.
const CONTROL_CHARS = /[\u0000-\u001F\u007F]/g;
// Arabic letter forms that the built-in normalizer keeps apart. Folding them
// here — and only here — lets a term typed with ة still match text written with
// ه, which is how the same word is spelled from one phone to the next. This is
// the user's own matching, not a change to any rule in policy.ts.
const TEH_MARBUTA = /\u0629/g;
const HEH = "\u0647";

/**
 * Normalization used for matching and for duplicate detection.
 *
 * `normalizeForRules` already folds أ/إ/آ to ا, ى to ي, strips diacritics,
 * tatweel, zero-width and bidi controls, turns emoji into separators, and
 * collapses whitespace — so a keyword is matched against the same text the
 * rules see. On top of that this folds ة to ه and lowercases, so English is
 * case-insensitive and Arabic spelling variants collide on purpose.
 */
export function foldForCustomTerms(text: string): string {
  return normalizeForRules(text).replace(TEH_MARBUTA, HEH).toLowerCase();
}

/**
 * Clean one stored or typed term: collapse whitespace, drop control characters,
 * cap the length, and reject anything that is empty, shorter than two
 * characters, or reduces to nothing once normalized (diacritics only, a lone
 * tatweel, a zero-width mark).
 */
export function normalizeCustomTerm(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const collapsed = value.replace(CONTROL_CHARS, " ").replace(/\s+/gu, " ").trim();
  if (collapsed === "") return null;
  const capped = collapsed.slice(0, MAX_CUSTOM_TERM_LENGTH).trim();
  if (capped.length < MIN_CUSTOM_TERM_LENGTH) return null;
  if (foldForCustomTerms(capped) === "") return null;
  return capped;
}

/**
 * Normalize a whole stored list: clean every entry, drop empties and short
 * terms, deduplicate on the folded form (so "Spam"/"spam" and "أحمد"/"احمد"
 * are one keyword), keep the user's first spelling, and stop at the cap.
 */
export function normalizeCustomBlockedTerms(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  const out: string[] = [];
  const seen = new Set<string>();
  for (const entry of value) {
    const term = normalizeCustomTerm(entry);
    if (term === null) continue;
    const key = foldForCustomTerms(term);
    if (key === "" || seen.has(key)) continue;
    seen.add(key);
    out.push(term);
    if (out.length >= MAX_CUSTOM_TERMS) break;
  }
  return out;
}

// Escape every character that could be read as regex syntax. Applied AFTER the
// term is normalized and BEFORE it is placed inside the lookarounds below.
const REGEX_METACHARACTERS = /[.*+?^${}()|[\]\\/]/g;

function escapeLiteral(literal: string): string {
  return literal.replace(REGEX_METACHARACTERS, "\\$&");
}

// One compiled pattern per folded term. A feed scan re-uses the same handful of
// keywords, so compiling once keeps the per-comment cost to a literal search.
const PATTERN_CACHE = new Map<string, RegExp>();
const PATTERN_CACHE_LIMIT = 512;

function patternFor(foldedTerm: string): RegExp {
  const cached = PATTERN_CACHE.get(foldedTerm);
  if (cached !== undefined) return cached;
  // Whole word / whole phrase: a letter on either side means this term is part
  // of a longer word, not the word the user asked to mute ("cat" must not match
  // "concatenate", "كلب" must not match "كلبش").
  const pattern = new RegExp("(?<!\\p{L})" + escapeLiteral(foldedTerm) + "(?!\\p{L})", "u");
  if (PATTERN_CACHE.size >= PATTERN_CACHE_LIMIT) PATTERN_CACHE.clear();
  PATTERN_CACHE.set(foldedTerm, pattern);
  return pattern;
}

interface PreparedTerm {
  /** The term as the user wrote it, so callers can report what matched. */
  term: string;
  pattern: RegExp;
}

// The settings object holds one array per load, and the content script passes
// that same array for every comment, so the prepared list is reused instead of
// re-normalizing fifty terms per candidate. A fresh array (the popup, a test)
// simply prepares its own copy; correctness never depends on the cache.
const PREPARED_CACHE = new WeakMap<readonly string[], readonly PreparedTerm[]>();

function prepareTerms(terms: readonly string[]): readonly PreparedTerm[] {
  const cached = PREPARED_CACHE.get(terms);
  if (cached !== undefined) return cached;
  const prepared: PreparedTerm[] = [];
  for (const raw of terms) {
    const term = normalizeCustomTerm(raw);
    if (term === null) continue;
    const folded = foldForCustomTerms(term);
    if (folded === "") continue;
    prepared.push({ term, pattern: patternFor(folded) });
    if (prepared.length >= MAX_CUSTOM_TERMS) break;
  }
  PREPARED_CACHE.set(terms, prepared);
  return prepared;
}

/**
 * Return the first user keyword that appears in `text` as a whole word or
 * phrase, or `null` when none does.
 *
 * Both sides go through the same normalization, so أ/إ/آ match ا, ة matches ه,
 * diacritics and invisible characters are ignored, and English is
 * case-insensitive. Matching is literal: "[a-z]+" only matches the text
 * "[a-z]+", and it can never behave as a regular expression.
 */
export function matchCustomBlockedTerm(text: string, terms: readonly string[]): string | null {
  if (typeof text !== "string" || text === "") return null;
  if (!Array.isArray(terms) || terms.length === 0) return null;
  const haystack = foldForCustomTerms(text);
  if (haystack === "") return null;
  for (const prepared of prepareTerms(terms)) {
    if (prepared.pattern.test(haystack)) return prepared.term;
  }
  return null;
}
