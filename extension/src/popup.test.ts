// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { DEFAULT_SETTINGS } from "./policy";
import { STATUS_KEY } from "./diagnostics";
import popupHtml from "./popup.html?raw";
import { MAX_CUSTOM_TERMS } from "./custom-terms";
import { t } from "./i18n";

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
        enabledCategories: ["harassment", "hate", "threats", "spam"],
        threshold: 0.71,
        language: "en",
        customBlockedTerms: []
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
        enabledCategories: ["harassment", "hate", "threats", "spam"],
        threshold: 0.85,
        language: "ar",
        customBlockedTerms: []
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
      enabledCategories: ["harassment", "hate", "threats", "spam"],
      threshold: 0.85,
      language: "en",
      customBlockedTerms: []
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

describe("popup custom muted keywords", () => {
  const strings = () => t("en");
  const chips = () => Array.from(document.querySelectorAll<HTMLElement>("#customTermChips .chip"));
  const chipTexts = () => chips().map((chip) => chip.querySelector(".chip-text")?.textContent ?? "");
  const count = () => text("customTermCount");
  const status = () => text("status");
  const input = () => document.getElementById("customTermInput") as HTMLInputElement;
  const addButton = () => document.getElementById("customTermAdd") as HTMLButtonElement;
  const savedTerms = () => (storedSettings as { customBlockedTerms?: string[] }).customBlockedTerms;

  async function openInEnglish(): Promise<void> {
    await loadPopupModule();
    await switchLanguage("en");
  }

  async function addTerm(term: string): Promise<void> {
    input().value = term;
    addButton().click();
    await settle();
  }

  it("adds a keyword, shows it as a chip, and persists it in chrome.storage.sync", async () => {
    await openInEnglish();
    expect(chipTexts()).toEqual([]);
    expect(count()).toBe("0/" + MAX_CUSTOM_TERMS);
    expect(text("customTermEmpty")).toBe(strings().customTermEmpty);

    await addTerm("spoiler");

    expect(chipTexts()).toEqual(["spoiler"]);
    expect(count()).toBe("1/" + MAX_CUSTOM_TERMS);
    expect((document.getElementById("customTermEmpty") as HTMLElement).hidden).toBe(true);
    expect(savedTerms()).toEqual(["spoiler"]);
    // The input is cleared so the next keyword can be typed straight away.
    expect(input().value).toBe("");
    expect(status()).toBe(strings().customTermAdded);
  });

  it("adds a keyword when Enter is pressed in the input", async () => {
    await openInEnglish();
    input().value = "spoiler";
    input().dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true }));
    await settle();
    expect(chipTexts()).toEqual(["spoiler"]);
    expect(savedTerms()).toEqual(["spoiler"]);
  });

  it("deduplicates on the normalized form and keeps the first spelling", async () => {
    await openInEnglish();
    for (const term of ["Spam", "spam", "SPAM"]) await addTerm(term);
    for (const term of ["أحمد", "احمد"]) await addTerm(term);

    expect(chipTexts()).toEqual(["Spam", "أحمد"]);
    expect(savedTerms()).toEqual(["Spam", "أحمد"]);
    expect(status()).toBe(strings().customTermDuplicate);
  });

  it("rejects an empty or single-character keyword without writing storage", async () => {
    await openInEnglish();
    const syncSet = (globalThis as unknown as {
      chrome: { storage: { sync: { set: ReturnType<typeof vi.fn> } } };
    }).chrome.storage.sync.set;
    // Switching the interface language already wrote once; count only what the
    // three rejected adds would add on top of that.
    const writesBefore = syncSet.mock.calls.length;
    for (const term of ["", "   ", "a"]) await addTerm(term);
    expect(chipTexts()).toEqual([]);
    expect(syncSet.mock.calls.length).toBe(writesBefore);
    expect(status()).toBe(strings().customTermTooShort);
  });

  it("removes a keyword chip and updates storage", async () => {
    storedSettings = { ...DEFAULT_SETTINGS, customBlockedTerms: ["spoiler", "clickbait"] };
    await openInEnglish();
    expect(chipTexts()).toEqual(["spoiler", "clickbait"]);

    (chips()[0].querySelector(".chip-remove") as HTMLButtonElement).click();
    await settle();

    expect(chipTexts()).toEqual(["clickbait"]);
    expect(count()).toBe("1/" + MAX_CUSTOM_TERMS);
    expect(savedTerms()).toEqual(["clickbait"]);
    expect(status()).toBe(strings().customTermRemoved);
  });

  it("loads stored keywords normalized: deduplicated, trimmed, short entries dropped", async () => {
    storedSettings = {
      ...DEFAULT_SETTINGS,
      customBlockedTerms: ["  spoiler  ", "SPOILER", "a", "", "غبية", "غبيه"]
    };
    await openInEnglish();
    expect(chipTexts()).toEqual(["spoiler", "غبية"]);
    expect(count()).toBe("2/" + MAX_CUSTOM_TERMS);
  });

  it("ignores a corrupt stored value instead of crashing", async () => {
    storedSettings = { ...DEFAULT_SETTINGS, customBlockedTerms: "spoiler" };
    await openInEnglish();
    expect(chipTexts()).toEqual([]);
    expect(count()).toBe("0/" + MAX_CUSTOM_TERMS);
  });

  it("stops at fifty keywords and disables the controls", async () => {
    storedSettings = {
      ...DEFAULT_SETTINGS,
      customBlockedTerms: Array.from({ length: MAX_CUSTOM_TERMS }, (_, index) => "keyword" + index)
    };
    await openInEnglish();
    expect(chips()).toHaveLength(MAX_CUSTOM_TERMS);
    expect(count()).toBe(MAX_CUSTOM_TERMS + "/" + MAX_CUSTOM_TERMS);
    expect(input().disabled).toBe(true);
    expect(addButton().disabled).toBe(true);
    expect((document.getElementById("customTermEmpty") as HTMLElement).hidden).toBe(false);
    expect(text("customTermEmpty")).toBe(strings().customTermLimit);

    await addTerm("one-more");
    expect(chips()).toHaveLength(MAX_CUSTOM_TERMS);
  });

  it("reports a rejected write and keeps the list unchanged", async () => {
    await openInEnglish();
    await addTerm("spoiler");
    expect(chipTexts()).toEqual(["spoiler"]);

    const syncSet = (globalThis as unknown as {
      chrome: { storage: { sync: { set: ReturnType<typeof vi.fn> } } };
    }).chrome.storage.sync.set;
    syncSet.mockImplementationOnce(async () => {
      throw new Error("sync unavailable");
    });

    await addTerm("clickbait");

    expect(chipTexts()).toEqual(["spoiler"]);
    expect(savedTerms()).toEqual(["spoiler"]);
    expect(status()).toBe(strings().customTermSaveFailed);
  });

  it("keeps the keywords when the Save button writes the other settings", async () => {
    storedSettings = { ...DEFAULT_SETTINGS, customBlockedTerms: ["spoiler"] };
    await openInEnglish();
    await addTerm("clickbait");

    (document.getElementById("save") as HTMLButtonElement).click();
    await settle();

    const saved = storedSettings as { customBlockedTerms?: string[]; enabled?: boolean; language?: string };
    expect(saved.customBlockedTerms).toEqual(["spoiler", "clickbait"]);
    expect(saved.enabled).toBe(true);
    expect(saved.language).toBe("en");
    expect(status()).toBe(strings().statusSavedLocal);
  });

  it("does not overwrite settings the popup did not edit when a keyword is added", async () => {
    storedSettings = {
      ...DEFAULT_SETTINGS,
      enabled: false,
      threshold: 0.7,
      enabledCategories: ["threats"],
      language: "en"
    };
    await openInEnglish();
    await addTerm("spoiler");

    const saved = storedSettings as { enabled?: boolean; threshold?: number; enabledCategories?: string[] };
    expect(saved.enabled).toBe(false);
    expect(saved.threshold).toBe(0.7);
    expect(saved.enabledCategories).toEqual(["threats"]);
  });

  it("labels the section and the chips in both languages, with RTL/LTR intact", async () => {
    await loadPopupModule();
    await switchLanguage("en");
    expect(text("customTermsLegend")).toBe(t("en").customTermsLegend);
    expect(input().placeholder).toBe(t("en").customTermPlaceholder);
    expect(chips()).toEqual([]);

    storedSettings = { ...DEFAULT_SETTINGS, language: "en", customBlockedTerms: ["كلمة"] };
    await openInEnglish();
    const chipLabel = chips()[0].querySelector(".chip-text") as HTMLElement;
    expect(chipLabel.getAttribute("dir")).toBe("auto");
    expect(chipLabel.textContent).toBe("كلمة");
    expect((chips()[0].querySelector(".chip-remove") as HTMLElement).getAttribute("aria-label"))
      .toBe(t("en").customTermRemove + ": كلمة");

    await switchLanguage("ar");
    expect(document.documentElement.dir).toBe("rtl");
    expect(text("customTermsLegend")).toBe(t("ar").customTermsLegend);
    expect((chips()[0].querySelector(".chip-remove") as HTMLElement).getAttribute("aria-label"))
      .toBe(t("ar").customTermRemove + ": كلمة");
  });
});

describe("popup sensitivity slider and load guard", () => {
  const slider = () => document.getElementById("threshold") as HTMLInputElement;
  const saveButton = () => document.getElementById("save") as HTMLButtonElement;
  const syncSet = () => (globalThis as unknown as {
    chrome: { storage: { sync: { set: ReturnType<typeof vi.fn> } } };
  }).chrome.storage.sync.set;
  const syncGet = () => (globalThis as unknown as {
    chrome: { storage: { sync: { get: ReturnType<typeof vi.fn> } } };
  }).chrome.storage.sync.get;
  const savedSettings = () => storedSettings as { threshold?: number; customBlockedTerms?: string[] };

  async function reopen(): Promise<void> {
    document.body.innerHTML = popupBodyHtml();
    installPopupChromeStub();
    await loadPopupModule();
  }

  it("spans 50-100% and starts at the 67% that matches the 0.85 default", async () => {
    expect(slider().min).toBe("50");
    expect(slider().max).toBe("100");
    expect(slider().value).toBe("67");
    expect(text("thresholdValue")).toBe("67%");
    await loadPopupModule();
    expect(slider().value).toBe("67");
    expect(text("thresholdValue")).toBe("67%");
  });

  it("labels the slider as blocking sensitivity in English", async () => {
    await loadPopupModule();
    await switchLanguage("en");
    expect(text("thresholdLabel")).toContain("Blocking sensitivity");
    expect(text("thresholdLabel")).not.toContain("Rule-strength");
  });

  it("saves an untouched out-of-range threshold verbatim instead of clipping it", async () => {
    // 0.60 is reachable from Android but below the slider's 0.65 floor; it
    // displays as 100% and an untouched save must not rewrite it to 0.65.
    storedSettings = { ...DEFAULT_SETTINGS, threshold: 0.6, customBlockedTerms: ["spoiler"] };
    await loadPopupModule();
    expect(slider().value).toBe("100");
    saveButton().click();
    await settle(150);
    expect(savedSettings().threshold).toBe(0.6);
    expect(savedSettings().customBlockedTerms).toEqual(["spoiler"]);

    storedSettings = { ...DEFAULT_SETTINGS, threshold: 0.97 };
    await reopen();
    expect(slider().value).toBe("50");
    saveButton().click();
    await settle(150);
    expect(savedSettings().threshold).toBe(0.97);
  });

  it("does not drift the threshold when the slider is dragged back to its percent", async () => {
    // 0.855 displays as 66%; converting 66% back would store 0.85.
    storedSettings = { ...DEFAULT_SETTINGS, threshold: 0.855 };
    await loadPopupModule();
    expect(slider().value).toBe("66");
    slider().value = "70";
    slider().dispatchEvent(new Event("input", { bubbles: true }));
    slider().value = "66";
    slider().dispatchEvent(new Event("input", { bubbles: true }));
    saveButton().click();
    await settle(150);
    expect(savedSettings().threshold).toBe(0.855);
  });

  it("converts a genuinely moved slider, including to 100%", async () => {
    storedSettings = { ...DEFAULT_SETTINGS, threshold: 0.6 };
    await loadPopupModule();
    slider().value = "90";
    slider().dispatchEvent(new Event("input", { bubbles: true }));
    saveButton().click();
    await settle(150);
    expect(savedSettings().threshold).toBe(0.71);

    storedSettings = { ...DEFAULT_SETTINGS };
    await reopen();
    slider().value = "100";
    slider().dispatchEvent(new Event("input", { bubbles: true }));
    saveButton().click();
    await settle(150);
    expect(savedSettings().threshold).toBe(0.65);
  });

  it("keeps save and keyword writes disabled until the load succeeds", async () => {
    let release!: (value: unknown) => void;
    syncGet().mockImplementationOnce(
      () => new Promise((resolve) => { release = resolve; })
    );
    vi.resetModules();
    await import("./popup");
    await settle(10);
    expect(saveButton().disabled).toBe(true);
    expect((document.getElementById("customTermAdd") as HTMLButtonElement).disabled).toBe(true);
    expect((document.getElementById("customTermInput") as HTMLInputElement).disabled).toBe(true);
    // Even a dispatched click cannot write the blank form over storage.
    saveButton().dispatchEvent(new Event("click", { bubbles: true }));
    await settle(10);
    expect(syncSet()).not.toHaveBeenCalled();

    release({ tathabbutSettings: { ...DEFAULT_SETTINGS, customBlockedTerms: ["spoiler"] } });
    await settle(100);
    expect(saveButton().disabled).toBe(false);
    expect((document.getElementById("customTermAdd") as HTMLButtonElement).disabled).toBe(false);
  });

  it("never overwrites settings or keywords when the load fails", async () => {
    storedSettings = {
      ...DEFAULT_SETTINGS,
      enabled: false,
      threshold: 0.6,
      customBlockedTerms: ["spoiler", "clickbait"]
    };
    syncGet().mockImplementation(async () => {
      throw new Error("storage unavailable");
    });
    await loadPopupModule();
    expect(text("status")).toBe(t("ar").statusLoadFailed);
    expect(saveButton().disabled).toBe(true);
    expect((document.getElementById("customTermAdd") as HTMLButtonElement).disabled).toBe(true);
    expect((document.getElementById("customTermInput") as HTMLInputElement).disabled).toBe(true);

    saveButton().dispatchEvent(new Event("click", { bubbles: true }));
    const input = document.getElementById("customTermInput") as HTMLInputElement;
    input.value = "newterm";
    (document.getElementById("customTermAdd") as HTMLButtonElement)
      .dispatchEvent(new Event("click", { bubbles: true }));
    await settle(100);

    expect(syncSet()).not.toHaveBeenCalled();
    expect(savedSettings().threshold).toBe(0.6);
    expect(savedSettings().customBlockedTerms).toEqual(["spoiler", "clickbait"]);
  });
});

describe("popup onboarding, strictness presets, and Show all", () => {
  it("maps Light < Balanced < Strict to ascending sensitivity percentages", async () => {
    await loadPopupModule();
    const threshold = document.getElementById("threshold") as HTMLInputElement;
    const light = document.getElementById("strictLight") as HTMLButtonElement;
    const balanced = document.getElementById("strictBalanced") as HTMLButtonElement;
    const strict = document.getElementById("strictStrict") as HTMLButtonElement;

    light.click();
    const lightVal = Number(threshold.value);
    expect(light.getAttribute("aria-pressed")).toBe("true");
    expect(balanced.getAttribute("aria-pressed")).toBe("false");

    balanced.click();
    const balancedVal = Number(threshold.value);
    expect(balanced.getAttribute("aria-pressed")).toBe("true");

    strict.click();
    const strictVal = Number(threshold.value);
    expect(strict.getAttribute("aria-pressed")).toBe("true");

    expect(lightVal).toBe(70);
    expect(balancedVal).toBe(85);
    expect(strictVal).toBe(90);
    expect(lightVal).toBeLessThan(balancedVal);
    expect(balancedVal).toBeLessThan(strictVal);
  });

  it("toggles the synthetic onboarding example between hidden and shown", async () => {
    await loadPopupModule();
    const toggle = document.getElementById("obExampleToggle") as HTMLButtonElement;
    const hiddenEl = document.getElementById("obExampleHidden") as HTMLElement;
    const shownEl = document.getElementById("obExampleShown") as HTMLElement;

    expect(hiddenEl.hidden).toBe(false);
    expect(shownEl.hidden).toBe(true);
    toggle.click();
    expect(hiddenEl.hidden).toBe(true);
    expect(shownEl.hidden).toBe(false);
    toggle.click();
    expect(hiddenEl.hidden).toBe(false);
    expect(shownEl.hidden).toBe(true);
  });

  it("sends TATHABBUT_SHOW_ALL to the active tab when Show all is clicked", async () => {
    await loadPopupModule();
    const sendMessage = vi.fn(async () => ({ revealed: 3 }));
    const query = vi.fn(async () => [{ id: 42 }]);
    const chromeApi = (globalThis as unknown as { chrome: Record<string, unknown> }).chrome;
    chromeApi.tabs = { query, sendMessage };

    (document.getElementById("showAllBtn") as HTMLButtonElement).click();
    await settle(50);

    expect(query).toHaveBeenCalledWith({ active: true, currentWindow: true });
    expect(sendMessage).toHaveBeenCalledWith(42, { type: "TATHABBUT_SHOW_ALL" });
    expect(text("status")).toContain("3");
  });
});
