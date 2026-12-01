import { isValidUuid } from "./ajr";
import { DEFAULT_SETTINGS, type UserSettings } from "./policy";

export const AJR_VIEWS_ENDPOINT = "https://ajr-layanqate3.vercel.app/api/public/views";
export const AJR_ALARM_NAME = "ajr-flush-views";
export const AJR_PENDING_VIEWS_KEY = "ajrPendingViews";
export const MAX_BATCH_KEYS = 50;
export const MAX_PER_KEY = 25;
export const MAX_BATCH_TOTAL = 100;

let writeQueue: Promise<unknown> = Promise.resolve();
let isFlushing = false;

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

async function isContributionEnabled(): Promise<boolean> {
  try {
    const stored = await chrome.storage.local.get("tathabbutSettings");
    const s = stored?.tathabbutSettings as Partial<UserSettings> | undefined;
    if (!s) return Boolean(DEFAULT_SETTINGS.replaceWithAjr && DEFAULT_SETTINGS.ajrContributeViews);
    return s.replaceWithAjr === true && s.ajrContributeViews === true;
  } catch {
    return false;
  }
}

export async function clearPendingViews(): Promise<void> {
  return enqueueStorageOp(async () => {
    await chrome.storage.local.remove(AJR_PENDING_VIEWS_KEY);
  });
}

export async function recordPendingView(submissionId: string): Promise<boolean> {
  if (!isValidUuid(submissionId)) return false;
  if (!(await isContributionEnabled())) return false;

  return enqueueStorageOp(async () => {
    const stored = await chrome.storage.local.get(AJR_PENDING_VIEWS_KEY);
    const current = (stored?.[AJR_PENDING_VIEWS_KEY] as Record<string, number> | undefined) ?? {};
    const prev = typeof current[submissionId] === "number" && current[submissionId] > 0 ? current[submissionId] : 0;
    const next = { ...current, [submissionId]: prev + 1 };
    await chrome.storage.local.set({ [AJR_PENDING_VIEWS_KEY]: next });
    return true;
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

    const snapshot = await enqueueStorageOp(async () => {
      const stored = await chrome.storage.local.get(AJR_PENDING_VIEWS_KEY);
      return (stored?.[AJR_PENDING_VIEWS_KEY] as Record<string, number> | undefined) ?? {};
    });

    const batch = buildViewsBatch(snapshot);
    if (Object.keys(batch).length === 0) return false;

    const res = await fetchImpl(AJR_VIEWS_ENDPOINT, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      credentials: "omit",
      referrerPolicy: "no-referrer",
      body: JSON.stringify({ views: batch })
    });

    if (!res.ok) {
      // Leave counts untouched on 429, 5xx, or other non-ok responses.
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

    return true;
  } catch {
    // Network errors leave counts untouched for the next alarm.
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
    if (message && typeof message === "object" && (message as { type?: unknown }).type === "AJR_RECORD_VIEW") {
      const submissionId = (message as { submissionId?: unknown }).submissionId;
      if (typeof submissionId === "string") {
        void recordPendingView(submissionId).then((ok) => sendResponse({ ok }));
        return true;
      }
    }
    return false;
  });

  chrome.storage?.onChanged?.addListener((changes, areaName) => {
    if (areaName !== "local" || !changes.tathabbutSettings) return;
    const next = changes.tathabbutSettings.newValue as Partial<UserSettings> | undefined;
    if (!next || next.replaceWithAjr !== true || next.ajrContributeViews !== true) {
      void clearPendingViews();
    }
  });
}
