// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { DEFAULT_SETTINGS } from "./policy";
import { STATUS_KEY } from "./diagnostics";
import popupHtml from "./popup.html?raw";

function popupBodyHtml(): string {
  const match = popupHtml.match(/<body>([\s\S]*)<\/body>/);
  if (!match) throw new Error("popup.html has no body");
  return match[1];
}

let storedSettings: unknown;
let localStore: Record<string, unknown>;
let localGetFails: boolean;

function installPopupChromeStub(): void {
  const sync = {
    get: vi.fn(async (keys: unknown) => {
      if (typeof keys === "string" && keys === "tathabbutSettings") {
        return { tathabbutSettings: storedSettings };
      }
      return {};
    }),
    set: vi.fn(async (items: Record<string, unknown>) => {
      if ("tathabbutSettings" in items) storedSettings = items.tathabbutSettings;
    })
  };
  const local = {
    get: vi.fn(async (keys: unknown) => {
      if (localGetFails) throw new Error("storage unavailable");
      const names = typeof keys === "string" ? [keys] : (keys as string[]);
      const out: Record<string, unknown> = {};
      for (const name of names ?? []) {
        if (name in localStore) out[name] = localStore[name];
      }
      return out;
    }),
    set: vi.fn(async (items: Record<string, unknown>) => {
      Object.assign(localStore, items);
    })
  };
  const permissions = {
    contains: vi.fn(async () => true),
    remove: vi.fn(async () => true)
  };
  (globalThis as unknown as { chrome: unknown }).chrome = {
    storage: { sync, local },
    permissions
  };
}

function freshSnapshot(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    startedAt: Date.now() - 1000,
    settingsOk: true,
    enabled: true,
    threshold: 0.85,
    categories: 4,
    articlesFound: 5,
    evaluated: 5,
    classified: 5,
    hidden: 2,
    skipped: 6,
    skippedUnchanged: 5,
    skippedEmpty: 1,
    skippedDisabled: 0,
    skippedQueueFull: 0,
    lastReason: "rule-match",
    origin: "www.facebook.com",
    updatedAt: Date.now(),
    ...overrides
  };
}

function text(id: string): string {
  const element = document.getElementById(id);
  if (!element) throw new Error("missing popup element: " + id);
  return element.textContent ?? "";
}

async function settle(milliseconds = 50): Promise<void> {
  await new Promise((resolve) => setTimeout(resolve, milliseconds));
}

beforeEach(() => {
  document.body.innerHTML = popupBodyHtml();
  installPopupChromeStub();
  storedSettings = { ...DEFAULT_SETTINGS };
  localStore = {};
  localGetFails = false;
});

afterEach(() => {
  document.body.innerHTML = "";
  vi.restoreAllMocks();
});

async function loadPopupModule() {
  vi.resetModules();
  await import("./popup");
  await settle();
}

async function switchLanguage(value: "ar" | "en"): Promise<void> {
  const select = document.getElementById("language") as HTMLSelectElement;
  select.value = value;
  select.dispatchEvent(new Event("change", { bubbles: true }));
  await settle(150);
}

describe("popup diagnostics panel", () => {
  it("renders the stored status into the panel", async () => {
    localStore[STATUS_KEY] = freshSnapshot();
    await loadPopupModule();
    await switchLanguage("en");
    expect(text("st-source")).toBe("www.facebook.com");
    expect(text("st-articles")).toBe("5");
    expect(text("st-counts")).toBe("5 / 5 / 2 / 6");
    expect(text("st-skips")).toBe("5 unchanged · 1 empty · 0 disabled · 0 queue-full · 0 hide-failed");
    expect(text("st-started")).toContain("Running since");
    expect(text("st-settings")).toContain("threshold 0.85");
  });

  it("shows a readable error when status storage fails", async () => {
    localGetFails = true;
    await loadPopupModule();
    await switchLanguage("en");
    expect(text("st-started")).toContain("Could not read diagnostic storage");
    expect(text("st-articles")).toBe("—");
  });

  it("reports a missing snapshot honestly", async () => {
    await loadPopupModule();
    await switchLanguage("en");
    expect(text("st-started")).toContain("Not reported yet");
  });

  it("labels a stale snapshot as stale", async () => {
    localStore[STATUS_KEY] = freshSnapshot({ updatedAt: Date.now() - 10 * 60_000 });
    await loadPopupModule();
    await switchLanguage("en");
    expect(text("st-started")).toContain("stale");
    expect(text("st-articles")).toBe("5");
  });

  it("persists the debug toggle to device-local storage", async () => {
    await loadPopupModule();
    const toggle = document.getElementById("debug") as HTMLInputElement;
    expect(toggle.checked).toBe(false);
    toggle.checked = true;
    toggle.dispatchEvent(new Event("change", { bubbles: true }));
    await settle();
    expect(localStore["tathabbutDebug"]).toBe(true);
    toggle.checked = false;
    toggle.dispatchEvent(new Event("change", { bubbles: true }));
    await settle();
    expect(localStore["tathabbutDebug"]).toBe(false);
  });

  it("refresh re-reads the panel", async () => {
    localStore[STATUS_KEY] = freshSnapshot({ articlesFound: 5 });
    await loadPopupModule();
    expect(text("st-articles")).toBe("5");
    localStore[STATUS_KEY] = freshSnapshot({ articlesFound: 9 });
    (document.getElementById("refreshStatus") as HTMLButtonElement).click();
    await settle();
    expect(text("st-articles")).toBe("9");
  });
});

describe("popup save flow", () => {
  function mocks() {
    const chromeApi = (globalThis as unknown as {
      chrome: { storage: { sync: { set: ReturnType<typeof vi.fn> } } };
    }).chrome;
    return {
      set: vi.mocked(chromeApi.storage.sync.set)
    };
  }

  it("persists local-only settings including the threshold", async () => {
    await loadPopupModule();
    await switchLanguage("en");
    (document.getElementById("threshold") as HTMLInputElement).value = "90";
    (document.getElementById("save") as HTMLButtonElement).click();
    await settle(150);
    const { set } = mocks();
    expect(set).toHaveBeenCalledWith({
      tathabbutSettings: {
        enabled: true,
        replaceWithAjr: false,
        ajrContributeViews: false,
        axisEnabled: true,
        hideNoise: true,
        composerGuard: true,
        enabledCategories: ["harassment", "hate", "threats", "spam"],
        threshold: 0.71,
        language: "en"
      }
    });
    expect(text("status")).toContain("Local-only");
  });

  it("has no remote API controls", async () => {
    expect(document.getElementById("apiUrl")).toBeNull();
    expect(popupHtml).not.toContain("/v1/classify");
    expect(popupHtml).not.toContain("api.example");
    await loadPopupModule();
    (document.getElementById("save") as HTMLButtonElement).click();
    await settle(150);
    expect(mocks().set).toHaveBeenCalledWith({
      tathabbutSettings: {
        enabled: true,
        replaceWithAjr: false,
        ajrContributeViews: false,
        axisEnabled: true,
        hideNoise: true,
        composerGuard: true,
        enabledCategories: ["harassment", "hate", "threats", "spam"],
        threshold: 0.85,
        language: "ar"
      }
    });
  });

  it("defaults the second axis on and persists it when switched off", async () => {
    await loadPopupModule();
    const axis = document.getElementById("axisEnabled") as HTMLInputElement;
    expect(axis).not.toBeNull();
    expect(axis.checked).toBe(true);
    axis.checked = false;
    (document.getElementById("save") as HTMLButtonElement).click();
    await settle(150);
    const saved = mocks().set.mock.calls.at(-1)?.[0] as { tathabbutSettings: { axisEnabled: boolean } };
    expect(saved.tathabbutSettings.axisEnabled).toBe(false);
  });

  it("defaults the noise switch on and persists it when switched off", async () => {
    await loadPopupModule();
    const noise = document.getElementById("hideNoise") as HTMLInputElement;
    expect(noise).not.toBeNull();
    expect(noise.checked).toBe(true);
    noise.checked = false;
    (document.getElementById("save") as HTMLButtonElement).click();
    await settle(150);
    const saved = mocks().set.mock.calls.at(-1)?.[0] as { tathabbutSettings: { hideNoise: boolean } };
    expect(saved.tathabbutSettings.hideNoise).toBe(false);
  });

  it("keeps the hidden hate category in storage when saving", async () => {
    storedSettings = { ...DEFAULT_SETTINGS, enabledCategories: ["harassment", "hate", "threats", "spam"] };
    await loadPopupModule();
    // The hate control is not in the popup until its taxonomy lands.
    expect(document.querySelector('input[name="category"][value="hate"]')).toBeNull();
    (document.getElementById("save") as HTMLButtonElement).click();
    await settle(150);
    const saved = mocks().set.mock.calls.at(-1)?.[0] as { tathabbutSettings: { enabledCategories: string[] } };
    expect(saved.tathabbutSettings.enabledCategories).toEqual(["harassment", "hate", "threats", "spam"]);
  });

  it("clears a legacy API setting and revokes its saved optional host permission", async () => {
    storedSettings = { ...DEFAULT_SETTINGS, language: "en", apiUrl: "https://api.example.com:8443" };
    await loadPopupModule();
    expect(storedSettings).toEqual({
      enabled: true,
      replaceWithAjr: false,
      ajrContributeViews: false,
      axisEnabled: true,
      hideNoise: true,
      composerGuard: true,
      enabledCategories: ["harassment", "hate", "threats", "spam"],
      threshold: 0.85,
      language: "en"
    });
    const chromeApi = (globalThis as unknown as {
      chrome: { permissions: { contains: ReturnType<typeof vi.fn>; remove: ReturnType<typeof vi.fn> } };
    }).chrome;
    expect(chromeApi.permissions.contains).toHaveBeenCalledWith({ origins: ["https://api.example.com/*"] });
    expect(chromeApi.permissions.remove).toHaveBeenCalledWith({ origins: ["https://api.example.com/*"] });
    expect(text("status")).toContain("previous remote API setting was removed");
  });

  it("does not request any optional host permissions", async () => {
    await loadPopupModule();
    (document.getElementById("save") as HTMLButtonElement).click();
    await settle(150);
    const chromeApi = (globalThis as unknown as { chrome: { permissions: { contains: ReturnType<typeof vi.fn>; remove: ReturnType<typeof vi.fn> } } }).chrome;
    expect(chromeApi.permissions.contains).not.toHaveBeenCalled();
    expect(chromeApi.permissions.remove).not.toHaveBeenCalled();
  });
});

describe("popup language", () => {
  function syncSet() {
    const chromeApi = (globalThis as unknown as {
      chrome: { storage: { sync: { set: ReturnType<typeof vi.fn> } } };
    }).chrome;
    return vi.mocked(chromeApi.storage.sync.set);
  }

  it("defaults to Arabic with RTL for fresh installs", async () => {
    await loadPopupModule();
    expect(document.documentElement.dir).toBe("rtl");
    expect(document.documentElement.lang).toBe("ar");
    expect(document.title).toBe("إعدادات تثبّت");
    expect(text("save")).toBe("حفظ الإعدادات");
    expect(text("thresholdLabel")).toContain("حساسية الحجب");
    expect(text("st-started")).toContain("لا يوجد تقرير");
  });

  it("falls back to Arabic for invalid stored values", async () => {
    storedSettings = { ...DEFAULT_SETTINGS, language: "xx" };
    await loadPopupModule();
    expect(document.documentElement.dir).toBe("rtl");
    expect(text("save")).toBe("حفظ الإعدادات");
  });

  it("switches to English, persists it, and flips direction", async () => {
    localStore[STATUS_KEY] = freshSnapshot();
    await loadPopupModule();
    await switchLanguage("en");
    expect(document.documentElement.dir).toBe("ltr");
    expect(document.documentElement.lang).toBe("en");
    expect(text("save")).toBe("Save settings");
    expect(text("st-started")).toContain("Running since");
    expect(syncSet()).toHaveBeenCalledWith(
      expect.objectContaining({ tathabbutSettings: expect.objectContaining({ language: "en" }) })
    );
  });

  it("keeps the language choice when saving other settings", async () => {
    await loadPopupModule();
    await switchLanguage("en");
    (document.getElementById("save") as HTMLButtonElement).click();
    await settle(150);
    expect(syncSet()).toHaveBeenCalledWith(
      expect.objectContaining({ tathabbutSettings: expect.objectContaining({ language: "en" }) })
    );
    expect(syncSet()).toHaveBeenCalledWith(
      expect.objectContaining({ tathabbutSettings: expect.objectContaining({ threshold: 0.85 }) })
    );
  });
});

describe("popup pre-publish guard toggle", () => {
  function savedComposerGuard(): boolean | undefined {
    const chromeApi = (globalThis as unknown as {
      chrome: { storage: { sync: { set: ReturnType<typeof vi.fn> } } };
    }).chrome;
    const calls = vi.mocked(chromeApi.storage.sync.set).mock.calls;
    const last = calls.at(-1)?.[0] as { tathabbutSettings?: { composerGuard?: boolean } } | undefined;
    return last?.tathabbutSettings?.composerGuard;
  }

  it("renders the localized label in Arabic and English", async () => {
    await loadPopupModule();
    expect(text("composerGuardLabel")).toBe("وقفة قبل النشر (تنبيه عند كتابة نص مسيء)");
    await switchLanguage("en");
    expect(text("composerGuardLabel")).toBe("Pre-publish guard (pause before posting harmful text)");
  });

  it("defaults on and reflects a saved off state", async () => {
    await loadPopupModule();
    const checkbox = document.getElementById("composerGuard") as HTMLInputElement;
    expect(checkbox).not.toBeNull();
    expect(checkbox.checked).toBe(true);

    storedSettings = { ...DEFAULT_SETTINGS, composerGuard: false };
    await loadPopupModule();
    expect((document.getElementById("composerGuard") as HTMLInputElement).checked).toBe(false);

    storedSettings = { ...DEFAULT_SETTINGS, composerGuard: true };
    await loadPopupModule();
    expect((document.getElementById("composerGuard") as HTMLInputElement).checked).toBe(true);
  });

  it("persists on/off changes when saving", async () => {
    await loadPopupModule();
    const checkbox = document.getElementById("composerGuard") as HTMLInputElement;
    checkbox.checked = false;
    (document.getElementById("save") as HTMLButtonElement).click();
    await settle(150);
    expect(savedComposerGuard()).toBe(false);

    checkbox.checked = true;
    (document.getElementById("save") as HTMLButtonElement).click();
    await settle(150);
    expect(savedComposerGuard()).toBe(true);
  });
});
