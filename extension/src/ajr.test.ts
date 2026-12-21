import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  CACHE_AT_KEY,
  CACHE_ITEMS_KEY,
  CACHE_TTL_MS,
  fetchAndStoreAjrCache,
  nextAjrItem,
  prefetchAjrPool,
  sanitizeAjrItems
} from "./ajr";

function makeLocalStorage(initial: Record<string, unknown> = {}) {
  const store: Record<string, unknown> = { ...initial };
  return {
    store,
    get: vi.fn(async (keys?: string | string[]) => {
      if (typeof keys === "string") return { [keys]: store[keys] };
      if (Array.isArray(keys)) {
        const out: Record<string, unknown> = {};
        for (const k of keys) out[k] = store[k];
        return out;
      }
      return { ...store };
    }),
    set: vi.fn(async (items: Record<string, unknown>) => {
      Object.assign(store, items);
    })
  };
}

describe("ajr cache and pool behavior", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("sanitizes items and strips invalid UUIDs or empty text", () => {
    const validUuid = "11111111-1111-4111-8111-111111111111";
    const items = sanitizeAjrItems([
      { id: validUuid, text: "  الحمد لله  ", typeLabel: "ذكر" },
      { id: "not-a-uuid", text: "سبحان الله" },
      { id: validUuid, text: "   " },
      null
    ]);
    expect(items).toEqual([
      { id: validUuid, text: "الحمد لله", typeLabel: "ذكر", url: undefined },
      { id: undefined, text: "سبحان الله", typeLabel: undefined, url: undefined }
    ]);
  });

  it("uses a fresh 24h cache without calling fetch", async () => {
    const storage = makeLocalStorage({
      [CACHE_ITEMS_KEY]: [{ text: "لا حول ولا قوة إلا بالله" }],
      [CACHE_AT_KEY]: Date.now() - 1000
    });
    vi.stubGlobal("chrome", { storage: { local: storage } });
    const fetchMock = vi.fn();

    expect(await fetchAndStoreAjrCache(fetchMock as unknown as typeof fetch)).toBe(true);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("refetches when cache TTL (24h) has expired and returns false on HTTP error", async () => {
    const storage = makeLocalStorage({
      [CACHE_ITEMS_KEY]: [{ text: "قديم" }],
      [CACHE_AT_KEY]: Date.now() - CACHE_TTL_MS - 1000
    });
    vi.stubGlobal("chrome", { storage: { local: storage } });

    const failFetch = vi.fn(async () => ({ ok: false, status: 500 } as Response));
    expect(await fetchAndStoreAjrCache(failFetch as unknown as typeof fetch)).toBe(false);
    expect(failFetch).toHaveBeenCalledTimes(1);

    const okFetch = vi.fn(async () => ({
      ok: true,
      json: async () => ({ items: [{ text: "جديد" }] })
    } as unknown as Response));
    expect(await fetchAndStoreAjrCache(okFetch as unknown as typeof fetch)).toBe(true);
    expect(storage.store[CACHE_ITEMS_KEY]).toEqual([{ id: undefined, text: "جديد", typeLabel: undefined, url: undefined }]);
  });

  it("falls back safely when chrome.storage is unavailable", async () => {
    vi.stubGlobal("chrome", undefined);
    await expect(prefetchAjrPool()).resolves.toBeUndefined();
    const item = nextAjrItem();
    expect(item.text.trim().length).toBeGreaterThan(0);
    await prefetchAjrPool();
  });

  it("sends AJR_PREFETCH_CACHE when cache is missing or expired, and skips when fresh", async () => {
    vi.resetModules();
    const freshMod = await import("./ajr");
    const sendMessage = vi.fn();
    const expiredStorage = makeLocalStorage({
      [CACHE_ITEMS_KEY]: [{ text: "ذكر من الكاش" }],
      [CACHE_AT_KEY]: Date.now() - CACHE_TTL_MS - 500
    });
    vi.stubGlobal("chrome", { storage: { local: expiredStorage }, runtime: { sendMessage } });

    await freshMod.prefetchAjrPool();
    expect(expiredStorage.get).toHaveBeenCalledWith([CACHE_ITEMS_KEY, CACHE_AT_KEY]);
    expect(sendMessage).toHaveBeenCalledWith({ type: "AJR_PREFETCH_CACHE" });

    sendMessage.mockClear();
    const freshStorage = makeLocalStorage({
      [CACHE_ITEMS_KEY]: [{ text: "ذكر طازج 1" }, { text: "ذكر طازج 2" }],
      [CACHE_AT_KEY]: Date.now()
    });
    vi.stubGlobal("chrome", { storage: { local: freshStorage }, runtime: { sendMessage } });

    await freshMod.prefetchAjrPool();
    expect(sendMessage).not.toHaveBeenCalled();
  });

  it("avoids repeating the exact last shown item immediately across reshuffles", () => {
    vi.stubGlobal("chrome", undefined);
    let prev = nextAjrItem().text;
    for (let i = 0; i < 12; i += 1) {
      const next = nextAjrItem().text;
      expect(next).not.toBe(prev);
      prev = next;
    }
  });
});
