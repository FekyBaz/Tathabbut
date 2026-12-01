const AJR_PUBLIC_API = "https://ajr-layanqate3.vercel.app/api/public/submissions?limit=50&sort=random";
export const CACHE_ITEMS_KEY = "ajrCachedItems";
export const CACHE_AT_KEY = "ajrCachedAt";
export const CACHE_TTL_MS = 24 * 60 * 60 * 1000;

export interface AjrItem {
  id?: string;
  text: string;
  typeLabel?: string;
  url?: string;
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export function isValidUuid(value: unknown): value is string {
  return typeof value === "string" && UUID_RE.test(value.trim());
}

const FALLBACK_ITEMS: readonly AjrItem[] = [
  { text: "سبحان الله وبحمده، سبحان الله العظيم", typeLabel: "ذكر" },
  { text: "لا إله إلا الله وحده لا شريك له، له الملك وله الحمد وهو على كل شيء قدير", typeLabel: "ذكر" },
  { text: "اللهم صلِّ وسلم على نبينا محمد", typeLabel: "ذكر" },
  { text: "أستغفر الله العظيم وأتوب إليه", typeLabel: "ذكر" },
  { text: "ربنا آتنا في الدنيا حسنة وفي الآخرة حسنة وقنا عذاب النار", typeLabel: "دعاء" }
];

let sourceItems: AjrItem[] = [...FALLBACK_ITEMS];
let queue: AjrItem[] = [];
let lastShownText: string | null = null;
let cacheLoadInflight: Promise<void> | null = null;

function shuffleAvoidingRepeat(items: readonly AjrItem[]): AjrItem[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  if (arr.length > 1 && lastShownText !== null && arr[0].text === lastShownText) {
    [arr[0], arr[1]] = [arr[1], arr[0]];
  }
  return arr;
}

export function sanitizeAjrItems(raw: unknown): AjrItem[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((item): item is Record<string, unknown> =>
      Boolean(item && typeof item === "object" && typeof (item as Record<string, unknown>).text === "string" &&
      String((item as Record<string, unknown>).text).trim().length > 0))
    .map((item) => ({
      id: isValidUuid(item.id) ? item.id.trim() : undefined,
      text: String(item.text).trim(),
      typeLabel: typeof item.typeLabel === "string" ? item.typeLabel : undefined,
      url: typeof item.url === "string" ? item.url : undefined
    }));
}

/**
 * Reads cached Ajr items from chrome.storage.local. If missing or expired,
 * signals the background service worker (single-writer) to refresh the cache.
 */
export async function prefetchAjrPool(): Promise<void> {
  if (cacheLoadInflight) return cacheLoadInflight;
  cacheLoadInflight = (async () => {
    try {
      const storage = typeof chrome !== "undefined" ? chrome.storage?.local : undefined;
      if (storage) {
        const cached = await storage.get([CACHE_ITEMS_KEY, CACHE_AT_KEY]);
        const cachedAt = typeof cached?.[CACHE_AT_KEY] === "number" ? cached[CACHE_AT_KEY] : 0;
        const cachedItems = sanitizeAjrItems(cached?.[CACHE_ITEMS_KEY]);
        if (cachedItems.length > 0) {
          sourceItems = cachedItems;
          queue = shuffleAvoidingRepeat(sourceItems);
        }
        if (cachedItems.length === 0 || Date.now() - cachedAt >= CACHE_TTL_MS) {
          try {
            void chrome.runtime?.sendMessage?.({ type: "AJR_PREFETCH_CACHE" });
          } catch {
            // Ignore if extension context was invalidated.
          }
        }
      }
    } catch {
      // Fall back to local dhikr.
    } finally {
      cacheLoadInflight = null;
    }
  })();
  return cacheLoadInflight;
}

/**
 * Single-writer network fetch intended to be called only by the background service worker.
 */
export async function fetchAndStoreAjrCache(fetchImpl: typeof fetch = fetch, force = false): Promise<boolean> {
  const storage = typeof chrome !== "undefined" ? chrome.storage?.local : undefined;
  if (!force && storage) {
    const cached = await storage.get([CACHE_ITEMS_KEY, CACHE_AT_KEY]);
    const cachedAt = typeof cached?.[CACHE_AT_KEY] === "number" ? cached[CACHE_AT_KEY] : 0;
    const cachedItems = sanitizeAjrItems(cached?.[CACHE_ITEMS_KEY]);
    if (cachedItems.length > 0 && Date.now() - cachedAt < CACHE_TTL_MS) {
      return true;
    }
  }
  const res = await fetchImpl(AJR_PUBLIC_API, {
    method: "GET",
    credentials: "omit",
    referrerPolicy: "no-referrer"
  });
  if (!res.ok) return false;
  const data = (await res.json()) as { items?: unknown };
  const valid = sanitizeAjrItems(data?.items);
  if (valid.length === 0) return false;
  if (storage) {
    await storage.set({ [CACHE_ITEMS_KEY]: valid, [CACHE_AT_KEY]: Date.now() });
  }
  return true;
}

export function nextAjrItem(): AjrItem {
  if (queue.length === 0) {
    void prefetchAjrPool();
    queue = shuffleAvoidingRepeat(sourceItems);
  }
  const item = queue.shift()!;
  lastShownText = item.text;
  if (queue.length < 3) {
    void prefetchAjrPool();
  }
  return item;
}
