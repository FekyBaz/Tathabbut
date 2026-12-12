// Local verdicts on hide decisions.
//
// The extension can only learn whether a hide was right from the person who saw
// it. Each verdict is stored on this device with the text that was hidden, the
// rules that fired, and the settings in force. Nothing is sent anywhere; the
// user exports the file themselves when they choose to.
//
// No author, account or page metadata is recorded: no page URL, no author name
// or handle, no comment id, nothing about the reader's account.
//
// The hidden text itself IS stored, exactly as it was written, because a label
// without its text cannot train anything. That text may contain personal
// information (a name, an @mention, a phone number), so a verdict is user
// content, not anonymous data: it leaves the device only when the user exports
// the file and shares it themselves.

export const FEEDBACK_KEY = "tathabbutFeedbackVerdicts";
export const FEEDBACK_SCHEMA = 1;
/** Oldest verdicts are dropped past this many, so storage cannot grow forever. */
export const FEEDBACK_MAX_ENTRIES = 500;
/** Hidden text is capped to keep a single verdict small. */
export const FEEDBACK_TEXT_LIMIT = 1000;

export type Verdict = "correct" | "wrong";

export interface FeedbackEntry {
  schema: number;
  /** The hidden text, whitespace-collapsed and capped. */
  text: string;
  /** correct = hiding this was right; wrong = the filter hid something harmless. */
  verdict: Verdict;
  action: "HIDE";
  categories: string[];
  ruleIds: string[];
  threshold: number;
  language: string;
  extensionVersion: string;
  /** Epoch milliseconds. */
  at: number;
}

export interface FeedbackExport {
  schema: number;
  exportedAt: string;
  extensionVersion: string;
  count: number;
  verdicts: FeedbackEntry[];
}

export interface FeedbackInput {
  text: string;
  verdict: Verdict;
  categories?: string[];
  ruleIds?: string[];
  threshold: number;
  language: string;
  extensionVersion?: string;
}

export function normalizeFeedbackText(text: string): string {
  return text.replace(/\s+/g, " ").trim().slice(0, FEEDBACK_TEXT_LIMIT);
}

function uniqueStrings(values: unknown, limit: number): string[] {
  if (!Array.isArray(values)) return [];
  const seen = new Set<string>();
  for (const value of values) {
    if (typeof value !== "string") continue;
    const trimmed = value.trim();
    if (trimmed === "") continue;
    seen.add(trimmed);
    if (seen.size >= limit) break;
  }
  return [...seen];
}

function currentExtensionVersion(fallback = "0"): string {
  try {
    const manifest = chrome?.runtime?.getManifest?.();
    if (manifest && typeof manifest.version === "string" && manifest.version !== "") return manifest.version;
  } catch {
    // No extension context (tests, or an invalidated content script).
  }
  return fallback;
}

function isVerdict(value: unknown): value is Verdict {
  return value === "correct" || value === "wrong";
}

/** Accept only well-formed rows, so a corrupt or foreign storage value cannot poison the export. */
export function sanitizeEntry(raw: unknown): FeedbackEntry | null {
  if (!raw || typeof raw !== "object") return null;
  const candidate = raw as Record<string, unknown>;
  if (typeof candidate.text !== "string") return null;
  const text = normalizeFeedbackText(candidate.text);
  if (text === "") return null;
  if (!isVerdict(candidate.verdict)) return null;
  const threshold = typeof candidate.threshold === "number" && Number.isFinite(candidate.threshold)
    ? candidate.threshold
    : 0;
  return {
    schema: FEEDBACK_SCHEMA,
    text,
    verdict: candidate.verdict,
    action: "HIDE",
    categories: uniqueStrings(candidate.categories, 4),
    ruleIds: uniqueStrings(candidate.ruleIds, 32),
    threshold,
    language: typeof candidate.language === "string" ? candidate.language : "ar",
    extensionVersion: typeof candidate.extensionVersion === "string" ? candidate.extensionVersion : "0",
    at: typeof candidate.at === "number" && Number.isFinite(candidate.at) ? candidate.at : 0
  };
}

function localStore(): chrome.storage.StorageArea {
  const area = chrome?.storage?.local;
  if (!area) throw new Error("chrome.storage.local is unavailable");
  return area;
}

export async function readFeedback(): Promise<FeedbackEntry[]> {
  const stored = await localStore().get(FEEDBACK_KEY);
  const raw = stored?.[FEEDBACK_KEY];
  if (!Array.isArray(raw)) return [];
  const entries: FeedbackEntry[] = [];
  for (const item of raw) {
    const entry = sanitizeEntry(item);
    if (entry !== null) entries.push(entry);
  }
  return entries.sort((a, b) => a.at - b.at);
}

/**
 * Store one verdict. Re-judging the same text replaces the earlier verdict
 * instead of adding a duplicate row, and the list is capped oldest-first.
 */
export async function recordFeedback(input: FeedbackInput, now = Date.now()): Promise<FeedbackEntry[]> {
  const text = normalizeFeedbackText(input.text);
  if (text === "") return readFeedback();
  const entry: FeedbackEntry = {
    schema: FEEDBACK_SCHEMA,
    text,
    verdict: input.verdict,
    action: "HIDE",
    categories: uniqueStrings(input.categories, 4),
    ruleIds: uniqueStrings(input.ruleIds, 32),
    threshold: Number.isFinite(input.threshold) ? input.threshold : 0,
    language: input.language,
    extensionVersion: input.extensionVersion ?? currentExtensionVersion(),
    at: now
  };
  const existing = await readFeedback();
  const kept = existing.filter((item) => item.text !== text);
  kept.push(entry);
  const capped = kept.slice(Math.max(0, kept.length - FEEDBACK_MAX_ENTRIES));
  await localStore().set({ [FEEDBACK_KEY]: capped });
  return capped;
}

export async function clearFeedback(): Promise<void> {
  await localStore().set({ [FEEDBACK_KEY]: [] });
}

export function buildFeedbackExport(
  entries: FeedbackEntry[],
  now = Date.now(),
  extensionVersion = currentExtensionVersion()
): FeedbackExport {
  return {
    schema: FEEDBACK_SCHEMA,
    exportedAt: new Date(now).toISOString(),
    extensionVersion,
    count: entries.length,
    verdicts: entries
  };
}

export function feedbackFileName(now = Date.now()): string {
  const iso = new Date(now).toISOString().slice(0, 10);
  return `tathabbut-verdicts-${iso}.json`;
}

/** Write the export to the user's downloads. Runs in the popup, never in the page. */
export function downloadFeedback(entries: FeedbackEntry[], now = Date.now()): string {
  const name = feedbackFileName(now);
  const body = JSON.stringify(buildFeedbackExport(entries, now), null, 2);
  const blob = new Blob([body], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  link.rel = "noopener";
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
  return name;
}
