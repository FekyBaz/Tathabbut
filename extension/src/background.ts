import { fetchAndStoreAjrCache, isValidUuid } from "./ajr";
import { DEFAULT_SETTINGS, type UserSettings } from "./policy";

export const AJR_VIEWS_ENDPOINT = "https://ajr-layanqate3.vercel.app/api/public/views";
export const AJR_ALARM_NAME = "ajr-flush-views";
export const AJR_PENDING_VIEWS_KEY = "ajrPendingViews";
export const AJR_NEXT_FLUSH_AT_KEY = "ajrNextFlushAt";
export const AJR_BACKOFF_STEP_KEY = "ajrBackoffStep";
export const AJR_BACKOFF_STEPS_MS = [30 * 60_000, 60 * 60_000, 120 * 60_000, 240 * 60_000] as const;
export const MAX_PENDING_KEYS = 500;
export const MAX_BATCH_KEYS = 50;
export const MAX_PER_KEY = 25;
export const MAX_BATCH_TOTAL = 100;

let writeQueue: Promise<unknown> = Promise.resolve();
let isFlushing = false;
let inFlightCacheFetch: Promise<boolean> | null = null;

function enqueueStorageOp<T>(op: () => Promise<T>): Promise<T> {
  const next = writeQueue.then(op, op);
  writeQueue = next.then(() => undefined, () => undefined);
  return next;
}

export function buildViewsBatch(pending: Record<string, number>): Record<string, number> {
  const batch: Record<string, number> = {};
  let keyCount = 0;
  let total = 0;

  for (const [id, rawCount] of Object.entries(pending)) {
    if (keyCount >= MAX_BATCH_KEYS || total >= MAX_BATCH_TOTAL) break;
    if (!isValidUuid(id)) continue;
    const count = Math.floor(Number(rawCount));
    if (!Number.isFinite(count) || count <= 0) continue;

    const allowed = Math.min(count, MAX_PER_KEY, MAX_BATCH_TOTAL - total);
    if (allowed <= 0) break;

    batch[id] = allowed;
    keyCount += 1;
    total += allowed;
  }
  return batch;
}

async function readSettings(): Promise<Partial<UserSettings> | undefined> {
  try {
    const syncStored = await chrome.storage?.sync?.get("tathabbutSettings");
    let s = syncStored?.tathabbutSettings as Partial<UserSettings> | undefined;
    if (!s) {
      const localStored = await chrome.storage.local.get("tathabbutSettings");
      s = localStored?.tathabbutSettings as Partial<UserSettings> | undefined;
    }
    return s;
  } catch {
    return undefined;
  }
}

async function isContributionEnabled(): Promise<boolean> {
  const s = await readSettings();
  if (!s) return Boolean(DEFAULT_SETTINGS.replaceWithAjr && DEFAULT_SETTINGS.ajrContributeViews);
  return s.replaceWithAjr === true && s.ajrContributeViews === true;
}

async function isReplaceWithAjrEnabled(): Promise<boolean> {
  const s = await readSettings();
  if (!s) return Boolean(DEFAULT_SETTINGS.replaceWithAjr);
  return s.replaceWithAjr === true;
}

export async function prefetchAjrCacheSingleWriter(fetchImpl: typeof fetch = fetch): Promise<boolean> {
  if (inFlightCacheFetch) return inFlightCacheFetch;
  inFlightCacheFetch = (async () => {
    try {
      if (!(await isReplaceWithAjrEnabled())) return false;
      return await fetchAndStoreAjrCache(fetchImpl, false);
    } catch {
      return false;
    } finally {
      inFlightCacheFetch = null;
    }
  })();
  return inFlightCacheFetch;
}

export async function clearPendingViews(): Promise<void> {
  return enqueueStorageOp(async () => {
    await chrome.storage.local.remove([AJR_PENDING_VIEWS_KEY, AJR_NEXT_FLUSH_AT_KEY, AJR_BACKOFF_STEP_KEY]);
  });
}

export async function recordPendingView(submissionId: string): Promise<boolean> {
  if (!isValidUuid(submissionId)) return false;
  if (!(await isContributionEnabled())) return false;

  return enqueueStorageOp(async () => {
    const stored = await chrome.storage.local.get(AJR_PENDING_VIEWS_KEY);
    const current = (stored?.[AJR_PENDING_VIEWS_KEY] as Record<string, number> | undefined) ?? {};
    if (!(submissionId in current) && Object.keys(current).length >= MAX_PENDING_KEYS) {
      return false;
    }
    const prev = typeof current[submissionId] === "number" && current[submissionId] > 0 ? current[submissionId] : 0;
    const next = { ...current, [submissionId]: prev + 1 };
    await chrome.storage.local.set({ [AJR_PENDING_VIEWS_KEY]: next });
    return true;
  });
}

async function applyBackoff(): Promise<void> {
  await enqueueStorageOp(async () => {
    const stored = await chrome.storage.local.get(AJR_BACKOFF_STEP_KEY);
    const step = typeof stored?.[AJR_BACKOFF_STEP_KEY] === "number" ? stored[AJR_BACKOFF_STEP_KEY] : 0;
    const clampedStep = Math.min(step, AJR_BACKOFF_STEPS_MS.length - 1);
    const delayMs = AJR_BACKOFF_STEPS_MS[clampedStep];
    await chrome.storage.local.set({
      [AJR_NEXT_FLUSH_AT_KEY]: Date.now() + delayMs,
      [AJR_BACKOFF_STEP_KEY]: Math.min(clampedStep + 1, AJR_BACKOFF_STEPS_MS.length - 1)
    });
  });
}

async function resetBackoff(): Promise<void> {
  await enqueueStorageOp(async () => {
    await chrome.storage.local.remove([AJR_NEXT_FLUSH_AT_KEY, AJR_BACKOFF_STEP_KEY]);
  });
}

export async function flushPendingViews(fetchImpl: typeof fetch = fetch): Promise<boolean> {
  if (isFlushing) return false;
  isFlushing = true;
  try {
    if (!(await isContributionEnabled())) {
      await clearPendingViews();
      return false;
    }

    const meta = await enqueueStorageOp(async () => {
      const stored = await chrome.storage.local.get([AJR_PENDING_VIEWS_KEY, AJR_NEXT_FLUSH_AT_KEY]);
      return {
        pending: (stored?.[AJR_PENDING_VIEWS_KEY] as Record<string, number> | undefined) ?? {},
        nextFlushAt: typeof stored?.[AJR_NEXT_FLUSH_AT_KEY] === "number" ? stored[AJR_NEXT_FLUSH_AT_KEY] : 0
      };
    });

    if (meta.nextFlushAt > Date.now()) {
      return false;
    }

    const batch = buildViewsBatch(meta.pending);
    if (Object.keys(batch).length === 0) return false;

    const res = await fetchImpl(AJR_VIEWS_ENDPOINT, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      credentials: "omit",
      referrerPolicy: "no-referrer",
      body: JSON.stringify({ views: batch })
    });

    if (!res.ok) {
      await applyBackoff();
      return false;
    }

    await enqueueStorageOp(async () => {
      const stored = await chrome.storage.local.get(AJR_PENDING_VIEWS_KEY);
      const latest = { ...((stored?.[AJR_PENDING_VIEWS_KEY] as Record<string, number> | undefined) ?? {}) };
      for (const [id, sent] of Object.entries(batch)) {
        const remaining = (latest[id] ?? 0) - sent;
        if (remaining <= 0) {
          delete latest[id];
        } else {
          latest[id] = remaining;
        }
      }
      await chrome.storage.local.set({ [AJR_PENDING_VIEWS_KEY]: latest });
    });
    await resetBackoff();

    return true;
  } catch {
    await applyBackoff();
    return false;
  } finally {
    isFlushing = false;
  }
}

async function ensureAlarm(): Promise<void> {
  if (!chrome.alarms) return;
  const existing = await chrome.alarms.get(AJR_ALARM_NAME);
  if (!existing) {
    chrome.alarms.create(AJR_ALARM_NAME, { periodInMinutes: 30 });
  }
}

if (typeof chrome !== "undefined" && chrome.runtime?.id) {
  chrome.runtime.onInstalled?.addListener(() => {
    void ensureAlarm();
  });

  chrome.runtime.onStartup?.addListener(() => {
    void ensureAlarm();
  });

  chrome.alarms?.onAlarm?.addListener((alarm) => {
    if (alarm.name === AJR_ALARM_NAME) {
      void flushPendingViews();
    }
  });

  chrome.runtime.onMessage?.addListener((message: unknown, _sender, sendResponse) => {
    if (message && typeof message === "object") {
      const msg = message as { type?: unknown; submissionId?: unknown };
      if (msg.type === "AJR_RECORD_VIEW" && typeof msg.submissionId === "string") {
        void recordPendingView(msg.submissionId).then((ok) => sendResponse({ ok }));
        return true;
      }
      if (msg.type === "AJR_PREFETCH_CACHE") {
        void prefetchAjrCacheSingleWriter().then((ok) => sendResponse({ ok }));
        return true;
      }
    }
    return false;
  });

  chrome.storage?.onChanged?.addListener((changes, areaName) => {
    if ((areaName !== "sync" && areaName !== "local") || !changes.tathabbutSettings) return;
    const next = changes.tathabbutSettings.newValue as Partial<UserSettings> | undefined;
    if (!next || next.replaceWithAjr !== true || next.ajrContributeViews !== true) {
      void clearPendingViews();
    }
  });
}
