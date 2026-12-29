// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { DEFAULT_SETTINGS } from "./policy";
import { DEBUG_FLAG_KEY, STATUS_KEY } from "./diagnostics";

// Isolated in its own file on purpose: every content-module import installs
// another live MutationObserver on the shared jsdom document, so exact
// submission counting is only deterministic with a single module instance.
let storedSettings: unknown;
let storedDebug: unknown;
let localSets: Array<Record<string, unknown>>;
let changeListeners: Array<(changes: Record<string, unknown>, area: string) => void>;

function installChromeStub(): void {
  changeListeners = [];
  localSets = [];
  const sync = {
    get: vi.fn(async (keys: unknown) => {
      if (typeof keys === "string" && keys === "tathabbutSettings") {
        return { tathabbutSettings: storedSettings };
      }
      return {};
    })
  };
  const local = {
    get: vi.fn(async (keys: unknown) => {
      const names = typeof keys === "string" ? [keys] : (keys as string[]);
      const out: Record<string, unknown> = {};
      for (const name of names ?? []) {
        if (name === DEBUG_FLAG_KEY) out[name] = storedDebug;
      }
      return out;
    }),
    set: vi.fn(async (items: Record<string, unknown>) => {
      localSets.push(items);
    })
  };
  const onChanged = {
    addListener: vi.fn((listener: (changes: Record<string, unknown>, area: string) => void) => {
      changeListeners.push(listener);
    }),
    removeListener: vi.fn((listener: (changes: Record<string, unknown>, area: string) => void) => {
      const index = changeListeners.indexOf(listener);
      if (index >= 0) changeListeners.splice(index, 1);
    })
  };
  (globalThis as unknown as { chrome: unknown }).chrome = {
    storage: { sync, local, onChanged },
    runtime: { sendMessage: vi.fn(async () => undefined) }
  };
}

let activeContent: typeof import("./content") | undefined;

function disposeActiveContent(): void {
  activeContent?.dispose();
  activeContent = undefined;
}

async function loadContentModule(): Promise<typeof import("./content")> {
  disposeActiveContent();
  vi.resetModules();
  const module = await import("./content");
  activeContent = module;
  return module;
}

async function settle(milliseconds = 500): Promise<void> {
  await new Promise((resolve) => setTimeout(resolve, milliseconds));
}

function isHidden(element: HTMLElement): boolean {
  return (
    element.classList.contains("tathabbut-hidden") &&
    element.getAttribute("data-tathabbut-hidden") === "true"
  );
}

beforeEach(() => {
  disposeActiveContent();
  document.body.innerHTML = "";
  window.localStorage.clear();
  installChromeStub();
  storedSettings = { ...DEFAULT_SETTINGS };
  storedDebug = undefined;
  vi.restoreAllMocks();
});

afterEach(() => {
  disposeActiveContent();
  document.body.innerHTML = "";
  window.localStorage.clear();
});

describe("queue saturation accounting", () => {
  it("counts a rejected submission only as skipped", async () => {
    document.body.innerHTML = '<div id="feed"></div>';
    const mod = await loadContentModule();
    const feed = document.getElementById("feed") as HTMLElement;
    for (let i = 0; i < 201; i++) {
      const el = document.createElement("div");
      el.setAttribute("role", "article");
      el.textContent = "You are an idiot number " + i;
      feed.appendChild(el);
      mod.evaluate(el);
    }
    await settle();
    const snapshots = localSets
      .map((items) => items[STATUS_KEY])
      .filter((value): value is Record<string, unknown> => !!value && typeof value === "object");
    expect(snapshots.length).toBeGreaterThan(0);
    const latest = snapshots[snapshots.length - 1] as unknown as {
      evaluated: number;
      skipped: number;
      classified: number;
    };
    // 200 submissions fit the bounded queue; at least the 201st is
    // rejected. Rejections (and only real submissions) drive the counters:
    // evaluated stays near the queue bound instead of counting every
    // observer re-entry, and every rejection surfaces as skipped.
    expect(latest.evaluated).toBeGreaterThanOrEqual(200);
    expect(latest.evaluated).toBeLessThan(250);
    expect(latest.skipped).toBeGreaterThanOrEqual(1);
    expect(latest.classified).toBeGreaterThanOrEqual(190);
    // Classifying 201 items can exceed Vitest's default 5s timeout under
    // load; the work itself is bounded, so allow it to finish.
  }, 30_000);

  it("automatically retries overflowed harmful items after a saturated burst", async () => {
    document.body.innerHTML = '<div id="feed"></div>';
    const mod = await loadContentModule();
    // Let the initial settings load finish so the burst runs against a stable
    // settings version and only the retry can pick up the overflow.
    await settle(50);

    const feed = document.getElementById("feed") as HTMLElement;
    const items: HTMLElement[] = [];
    for (let i = 0; i < 201; i += 1) {
      const el = document.createElement("div");
      el.setAttribute("role", "article");
      el.textContent = "You are an idiot number " + i;
      feed.appendChild(el);
      mod.evaluate(el);
      items.push(el);
    }
    const overflow = items[200];
    expect(isHidden(overflow)).toBe(false);
    expect(isHidden(items[0])).toBe(false);

    // No further mutation, settings change, or evaluate() call: the coalesced
    // queue retry must discover and hide the dropped item by itself.
    await vi.waitFor(() => expect(isHidden(items[0])).toBe(true), { timeout: 2000 });
    await vi.waitFor(() => expect(isHidden(overflow)).toBe(true), { timeout: 2000 });
    expect(items.every((item) => isHidden(item))).toBe(true);
    expect(document.querySelectorAll(".tathabbut-reveal")).toHaveLength(201);
    // Same 201-item burst as above: explicit timeout instead of the
    // default 5s, which load alone can exhaust.
  }, 30_000);

  it("dispose cancels a pending saturation retry and leaves overflow unhidden", async () => {
    document.body.innerHTML = '<div id="feed"></div>';
    const setTimeoutSpy = vi.spyOn(window, "setTimeout");
    const clearTimeoutSpy = vi.spyOn(window, "clearTimeout");
    const mod = await loadContentModule();
    await settle(50);

    const feed = document.getElementById("feed") as HTMLElement;
    const items: HTMLElement[] = [];
    for (let i = 0; i < 201; i += 1) {
      const el = document.createElement("div");
      el.setAttribute("role", "article");
      el.textContent = "You are an idiot number " + i;
      feed.appendChild(el);
      mod.evaluate(el);
      items.push(el);
    }

    const retryCallIndex = setTimeoutSpy.mock.calls.findIndex((call) => call[1] === 250);
    expect(retryCallIndex).toBeGreaterThanOrEqual(0);
    const retryTimer = setTimeoutSpy.mock.results[retryCallIndex]?.value as unknown;
    expect(retryTimer).toBeDefined();

    mod.dispose();
    activeContent = undefined;
    expect(clearTimeoutSpy).toHaveBeenCalledWith(retryTimer);
    expect(changeListeners).toHaveLength(0);

    await settle(400);
    expect(items.some((item) => isHidden(item))).toBe(false);
    expect(document.querySelectorAll(".tathabbut-reveal")).toHaveLength(0);
  });
});
