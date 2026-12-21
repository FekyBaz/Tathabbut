import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  AJR_BACKOFF_STEP_KEY,
  AJR_NEXT_FLUSH_AT_KEY,
  AJR_PENDING_VIEWS_KEY,
  buildViewsBatch,
  flushPendingViews,
  prefetchAjrCacheSingleWriter,
  recordPendingView
} from "./background";
import { DEFAULT_SETTINGS } from "./policy";

function makeStorageMock(initial: Record<string, unknown> = {}) {
  const store: Record<string, unknown> = { ...initial };
  return {
    store,
    local: {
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
      }),
      remove: vi.fn(async (keys: string | string[]) => {
        const list = Array.isArray(keys) ? keys : [keys];
        for (const k of list) delete store[k];
      })
    }
  };
}

describe("Ajr views batching and Snapshot & Subtract", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("defaults ajrContributeViews to false", () => {
    expect(DEFAULT_SETTINGS.ajrContributeViews).toBe(false);
  });

  it("enforces max 50 keys, max 25 per key, and max 100 total in buildViewsBatch", () => {
    const pending: Record<string, number> = {};
    for (let i = 1; i <= 60; i += 1) {
      const hex = i.toString(16).padStart(12, "0");
      pending[`11111111-1111-4111-8111-${hex}`] = 30;
    }
    const batch = buildViewsBatch(pending);
    const keys = Object.keys(batch);
    const total = Object.values(batch).reduce((sum, n) => sum + n, 0);

    expect(keys.length).toBeLessThanOrEqual(50);
    expect(total).toBe(100);
    for (const val of Object.values(batch)) {
      expect(val).toBeLessThanOrEqual(25);
    }
  });

  it("preserves new views recorded during an in-flight flush (Snapshot & Subtract)", async () => {
    const uuid = "11111111-1111-4111-8111-111111111111";
    const storage = makeStorageMock({
      tathabbutSettings: { ...DEFAULT_SETTINGS, replaceWithAjr: true, ajrContributeViews: true },
      [AJR_PENDING_VIEWS_KEY]: { [uuid]: 3 }
    });
    vi.stubGlobal("chrome", { storage: { local: storage.local } });

    const fetchMock = vi.fn(async () => {
      // Simulate a new view arriving while POST is in flight
      await recordPendingView(uuid);
      return { ok: true } as Response;
    });

    const ok = await flushPendingViews(fetchMock as unknown as typeof fetch);
    expect(ok).toBe(true);
    expect(storage.store[AJR_PENDING_VIEWS_KEY]).toEqual({ [uuid]: 1 });
  });

  it("leaves pending views untouched on network or 5xx/429 failure", async () => {
    const uuid = "22222222-2222-4222-8222-222222222222";
    const storage = makeStorageMock({
      tathabbutSettings: { ...DEFAULT_SETTINGS, replaceWithAjr: true, ajrContributeViews: true },
      [AJR_PENDING_VIEWS_KEY]: { [uuid]: 4 }
    });
    vi.stubGlobal("chrome", { storage: { local: storage.local } });

    const fetchMock = vi.fn(async () => ({ ok: false, status: 429 } as Response));
    const ok = await flushPendingViews(fetchMock as unknown as typeof fetch);
    expect(ok).toBe(false);
    expect(storage.store[AJR_PENDING_VIEWS_KEY]).toEqual({ [uuid]: 4 });
  });

  it("does not send any network request when opt-in is disabled", async () => {
    const uuid = "33333333-3333-4333-8333-333333333333";
    const storage = makeStorageMock({
      tathabbutSettings: { ...DEFAULT_SETTINGS, replaceWithAjr: true, ajrContributeViews: false },
      [AJR_PENDING_VIEWS_KEY]: { [uuid]: 2 }
    });
    vi.stubGlobal("chrome", { storage: { local: storage.local } });

    const fetchMock = vi.fn();
    const ok = await flushPendingViews(fetchMock as unknown as typeof fetch);
    expect(ok).toBe(false);
    expect(fetchMock).not.toHaveBeenCalled();
    expect(storage.store[AJR_PENDING_VIEWS_KEY]).toBeUndefined();
  });

  it("reads tathabbutSettings from chrome.storage.sync when present", async () => {
    const uuid = "44444444-4444-4444-8444-444444444444";
    const syncStorage = makeStorageMock({
      tathabbutSettings: { ...DEFAULT_SETTINGS, replaceWithAjr: true, ajrContributeViews: true }
    });
    const localStorage = makeStorageMock({
      [AJR_PENDING_VIEWS_KEY]: { [uuid]: 2 }
    });
    vi.stubGlobal("chrome", { storage: { sync: syncStorage.local, local: localStorage.local } });

    const fetchMock = vi.fn(async () => ({ ok: true } as Response));
    const ok = await flushPendingViews(fetchMock as unknown as typeof fetch);
    expect(ok).toBe(true);
    expect(syncStorage.local.get).toHaveBeenCalledWith("tathabbutSettings");
    expect(localStorage.store[AJR_PENDING_VIEWS_KEY]).toEqual({});
  });

  it("applies exponential backoff on 429/5xx and resets on 200 OK", async () => {
    const uuid = "55555555-5555-4555-8555-555555555555";
    const syncStorage = makeStorageMock({
      tathabbutSettings: { ...DEFAULT_SETTINGS, replaceWithAjr: true, ajrContributeViews: true }
    });
    const localStorage = makeStorageMock({
      [AJR_PENDING_VIEWS_KEY]: { [uuid]: 2 }
    });
    vi.stubGlobal("chrome", { storage: { sync: syncStorage.local, local: localStorage.local } });

    const failFetch = vi.fn(async () => ({ ok: false, status: 503 } as Response));
    expect(await flushPendingViews(failFetch as unknown as typeof fetch)).toBe(false);
    expect(typeof localStorage.store[AJR_NEXT_FLUSH_AT_KEY]).toBe("number");
    expect(localStorage.store[AJR_BACKOFF_STEP_KEY]).toBe(1);

    // Subsequent call before nextFlushAt should skip without calling fetch
    const skippedFetch = vi.fn();
    expect(await flushPendingViews(skippedFetch as unknown as typeof fetch)).toBe(false);
    expect(skippedFetch).not.toHaveBeenCalled();

    // Once backoff expires and 200 OK returns, backoff keys are cleared
    localStorage.store[AJR_NEXT_FLUSH_AT_KEY] = Date.now() - 1000;
    const okFetch = vi.fn(async () => ({ ok: true } as Response));
    expect(await flushPendingViews(okFetch as unknown as typeof fetch)).toBe(true);
    expect(localStorage.store[AJR_NEXT_FLUSH_AT_KEY]).toBeUndefined();
    expect(localStorage.store[AJR_BACKOFF_STEP_KEY]).toBeUndefined();
  });

  it("deduplicates concurrent cache fetches via single-writer lock", async () => {
    const syncStorage = makeStorageMock({
      tathabbutSettings: { ...DEFAULT_SETTINGS, replaceWithAjr: true }
    });
    const localStorage = makeStorageMock({});
    vi.stubGlobal("chrome", { storage: { sync: syncStorage.local, local: localStorage.local } });

    const fetchMock = vi.fn(async () => ({
      ok: true,
      json: async () => ({ items: [{ id: "66666666-6666-4666-8666-666666666666", text: "سبحان الله" }] })
    } as unknown as Response));

    const [a, b] = await Promise.all([
      prefetchAjrCacheSingleWriter(fetchMock as unknown as typeof fetch),
      prefetchAjrCacheSingleWriter(fetchMock as unknown as typeof fetch)
    ]);
    expect(a).toBe(true);
    expect(b).toBe(true);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("rejects invalid UUIDs and ignores recording when ajrContributeViews is false or unset", async () => {
    const validUuid = "77777777-7777-4777-8777-777777777777";
    const storage = makeStorageMock({
      tathabbutSettings: { ...DEFAULT_SETTINGS, replaceWithAjr: true }
    });
    vi.stubGlobal("chrome", { storage: { local: storage.local } });

    expect(await recordPendingView("not-a-uuid")).toBe(false);
    expect(await recordPendingView(validUuid)).toBe(false);
    expect(storage.store[AJR_PENDING_VIEWS_KEY]).toBeUndefined();
  });

  it("returns false from prefetchAjrCacheSingleWriter when disabled or when fetch throws", async () => {
    const disabledStorage = makeStorageMock({
      tathabbutSettings: { ...DEFAULT_SETTINGS, replaceWithAjr: false }
    });
    vi.stubGlobal("chrome", { storage: { sync: disabledStorage.local, local: makeStorageMock().local } });
    const neverFetch = vi.fn();
    expect(await prefetchAjrCacheSingleWriter(neverFetch as unknown as typeof fetch)).toBe(false);
    expect(neverFetch).not.toHaveBeenCalled();

    const enabledStorage = makeStorageMock({
      tathabbutSettings: { ...DEFAULT_SETTINGS, replaceWithAjr: true }
    });
    vi.stubGlobal("chrome", { storage: { sync: enabledStorage.local, local: makeStorageMock().local } });
    const throwingFetch = vi.fn(async () => { throw new Error("network down"); });
    expect(await prefetchAjrCacheSingleWriter(throwingFetch as unknown as typeof fetch)).toBe(false);
  });

  it("applies backoff and preserves pending views when fetch throws during flush", async () => {
    const uuid = "88888888-8888-4888-8888-888888888888";
    const localStorage = makeStorageMock({
      tathabbutSettings: { ...DEFAULT_SETTINGS, replaceWithAjr: true, ajrContributeViews: true },
      [AJR_PENDING_VIEWS_KEY]: { [uuid]: 3 }
    });
    vi.stubGlobal("chrome", { storage: { local: localStorage.local } });

    const throwingFetch = vi.fn(async () => { throw new Error("offline"); });
    expect(await flushPendingViews(throwingFetch as unknown as typeof fetch)).toBe(false);
    expect(localStorage.store[AJR_PENDING_VIEWS_KEY]).toEqual({ [uuid]: 3 });
    expect(typeof localStorage.store[AJR_NEXT_FLUSH_AT_KEY]).toBe("number");
  });
});
