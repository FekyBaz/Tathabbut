import { CATEGORIES, DEFAULT_SETTINGS, type Category, type UserSettings } from "./policy";
import { DEBUG_FLAG_KEY, STATUS_KEY, statusViewModel, type ContentStatus } from "./diagnostics";
import { pickLanguage, t, type Language, type LocaleStrings } from "./i18n";
import { clearFeedback, downloadFeedback, readFeedback } from "./feedback";

const byId = <T extends HTMLElement>(id: string): T => {
  const element = document.getElementById(id);
  if (!element) throw new Error("Missing popup element: " + id);
  return element as T;
};

let lang: Language = "ar";
let strings: LocaleStrings = t(lang);

function applyDocumentLanguage(): void {
  document.documentElement.lang = strings.htmlLang;
  document.documentElement.dir = strings.dir;
  document.title = strings.documentTitle;
}

const enabled = byId<HTMLInputElement>("enabled");
const replaceWithAjr = byId<HTMLInputElement>("replaceWithAjr");
const ajrContributeViews = byId<HTMLInputElement>("ajrContributeViews");
const axisEnabled = byId<HTMLInputElement>("axisEnabled");
const hideNoise = byId<HTMLInputElement>("hideNoise");
const composerGuard = byId<HTMLInputElement>("composerGuard");
const threshold = byId<HTMLInputElement>("threshold");
const thresholdValue = byId<HTMLElement>("thresholdValue");
const status = byId<HTMLElement>("status");
const debugToggle = byId<HTMLInputElement>("debug");
const languageSelect = byId<HTMLSelectElement>("language");
const stStarted = byId<HTMLElement>("st-started");
const stSettings = byId<HTMLElement>("st-settings");
const stArticles = byId<HTMLElement>("st-articles");
const stCounts = byId<HTMLElement>("st-counts");
const stReason = byId<HTMLElement>("st-reason");
const stUpdated = byId<HTMLElement>("st-updated");
const stSource = byId<HTMLElement>("st-source");
const stSkips = byId<HTMLElement>("st-skips");
const stAxis = byId<HTMLElement>("st-axis");
const stNoise = byId<HTMLElement>("st-noise");

// A category with no control in the popup (hate stays hidden until its taxonomy
// lands) keeps whatever storage already holds. Saving must never narrow
// enabledCategories to the visible checkboxes: opening the popup and pressing
// save used to switch the hate rules off in storage.
function selectedCategories(stored: UserSettings): Category[] {
  const controlled = new Set(
    Array.from(document.querySelectorAll<HTMLInputElement>('input[name="category"]'))
      .map((input) => input.value as Category)
  );
  const checked = new Set(
    Array.from(document.querySelectorAll<HTMLInputElement>('input[name="category"]:checked'))
      .map((input) => input.value as Category)
  );
  return CATEGORIES.filter((category) =>
    controlled.has(category) ? checked.has(category) : stored.enabledCategories.includes(category));
}

function settingsFromStored(value: unknown): UserSettings {
  const candidate = value && typeof value === "object" ? value as Partial<UserSettings> : undefined;
  return {
    enabled: typeof candidate?.enabled === "boolean" ? candidate.enabled : DEFAULT_SETTINGS.enabled,
    replaceWithAjr: typeof candidate?.replaceWithAjr === "boolean" ? candidate.replaceWithAjr : DEFAULT_SETTINGS.replaceWithAjr,
    ajrContributeViews: typeof candidate?.ajrContributeViews === "boolean" ? candidate.ajrContributeViews : DEFAULT_SETTINGS.ajrContributeViews,
    axisEnabled: typeof candidate?.axisEnabled === "boolean" ? candidate.axisEnabled : DEFAULT_SETTINGS.axisEnabled,
    hideNoise: typeof candidate?.hideNoise === "boolean" ? candidate.hideNoise : DEFAULT_SETTINGS.hideNoise,
    composerGuard: typeof candidate?.composerGuard === "boolean" ? candidate.composerGuard : DEFAULT_SETTINGS.composerGuard,
    enabledCategories: Array.isArray(candidate?.enabledCategories)
      ? candidate.enabledCategories.filter((item): item is Category =>
          DEFAULT_SETTINGS.enabledCategories.includes(item as Category))
      : [...DEFAULT_SETTINGS.enabledCategories],
    threshold: typeof candidate?.threshold === "number" && candidate.threshold >= 0 && candidate.threshold <= 1
      ? candidate.threshold : DEFAULT_SETTINGS.threshold,
    language: pickLanguage(candidate?.language)
  };
}

function hasLegacyApiUrl(value: unknown): value is Record<string, unknown> {
  return Boolean(value && typeof value === "object" && Object.prototype.hasOwnProperty.call(value, "apiUrl"));
}

async function removeLegacyApiPermission(value: unknown): Promise<boolean> {
  if (typeof value !== "string" || !value.trim()) return true;
  try {
    const parsed = new URL(value);
    if (!["http:", "https:"].includes(parsed.protocol) || !parsed.hostname) return true;
    const origin = parsed.protocol + "//" + parsed.hostname + "/*";
    if (!await chrome.permissions.contains({ origins: [origin] })) return true;
    return await chrome.permissions.remove({ origins: [origin] });
  } catch {
    return false;
  }
}

function renderTexts(): void {
  strings = t(lang);
  applyDocumentLanguage();
  byId("appSubtitle").textContent = strings.appSubtitle;
  byId("enabledLabel").textContent = strings.enableFiltering;
  byId("replaceWithAjrLabel").textContent = strings.replaceWithAjrLabel;
  byId("ajrContributeViewsLabel").textContent = strings.ajrContributeViewsLabel;
  byId("axisEnabledLabel").textContent = strings.axisEnabledLabel;
  byId("hideNoiseLabel").textContent = strings.hideNoiseLabel;
  byId("composerGuardLabel").textContent = strings.composerGuardLabel;
  byId("categoriesLegend").textContent = strings.categoriesLegend;
  byId("cat-harassment").textContent = strings.categoryHarassment;
  const catHate = document.getElementById("cat-hate");
  if (catHate) catHate.textContent = strings.categoryHate;
  byId("cat-threats").textContent = strings.categoryThreats;
  byId("cat-spam").textContent = strings.categorySpam;
  byId("thresholdLabel").textContent = strings.thresholdLabel;
  byId("languageLabel").textContent = strings.languageLabel;
  byId("lang-ar").textContent = strings.languageNameAr;
  byId("lang-en").textContent = strings.languageNameEn;
  byId("save").textContent = strings.saveButton;
  byId("diagnosticsLegend").textContent = strings.diagnosticsLegend;
  byId("diagnosticsToggle").textContent = strings.diagnosticsToggle;
  byId("diagnosticsHint").textContent = strings.diagnosticsHint;
  byId("dt-started").textContent = strings.rowStarted;
  byId("dt-settings").textContent = strings.rowSettings;
  byId("dt-articles").textContent = strings.rowArticles;
  byId("dt-counts").textContent = strings.rowCounts;
  byId("dt-reason").textContent = strings.rowReason;
  byId("dt-skips").textContent = strings.rowSkips;
  byId("dt-axis").textContent = strings.rowAxis;
  byId("dt-noise").textContent = strings.rowNoise;
  byId("dt-updated").textContent = strings.rowUpdated;
  byId("dt-source").textContent = strings.rowSource;
  byId("tabNote").textContent = strings.tabNote;
  byId("refreshStatus").textContent = strings.refreshButton;
  byId("feedbackLegend").textContent = strings.feedbackLegend;
  byId("feedbackHint").textContent = strings.feedbackHint;
  byId("feedbackExport").textContent = strings.feedbackExport;
  byId("feedbackExportWarning").textContent = strings.feedbackExportWarning;
  byId("feedbackClear").textContent = strings.feedbackClear;
  reflectFeedbackCount();
}

let feedbackCount = 0;

function reflectFeedbackCount(): void {
  const label = strings.feedbackCountLabel;
  byId("feedbackCount").textContent = feedbackCount === 0
    ? strings.feedbackEmpty
    : label + ": " + feedbackCount;
}

async function loadFeedbackCount(): Promise<void> {
  try {
    feedbackCount = (await readFeedback()).length;
    reflectFeedbackCount();
  } catch {
    byId("feedbackCount").textContent = strings.feedbackStorageFailed;
  }
}

function sensitivityToThreshold(sensitivityPercent: number): number {
  const clamped = Math.min(100, Math.max(50, Math.round(sensitivityPercent)));
  return Number((0.95 - ((clamped - 50) / 50) * 0.30).toFixed(2));
}

function thresholdToSensitivity(thresholdValue: number): number {
  return Math.min(100, Math.max(50, Math.round(50 + ((0.95 - thresholdValue) / 0.30) * 50)));
}

function reflectThreshold(): void {
  thresholdValue.textContent = threshold.value + "%";
}
threshold.addEventListener("input", reflectThreshold);

async function readStatus(): Promise<{ snapshot?: ContentStatus; storageError: boolean }> {
  try {
    const stored = await chrome.storage.local.get(STATUS_KEY);
    const snapshot = stored[STATUS_KEY] as ContentStatus | undefined;
    if (!snapshot || typeof snapshot !== "object" || typeof snapshot.updatedAt !== "number") {
      return { snapshot: undefined, storageError: false };
    }
    return { snapshot, storageError: false };
  } catch {
    return { snapshot: undefined, storageError: true };
  }
}

function renderStatus(input: { snapshot?: ContentStatus; storageError: boolean }): void {
  const view = statusViewModel(input, lang);
  stStarted.textContent = view.started;
  stSettings.textContent = view.settings;
  stArticles.textContent = view.articles;
  stCounts.textContent = view.counts;
  stReason.textContent = view.reason;
  stUpdated.textContent = view.updated;
  stSource.textContent = view.source;
  stSkips.textContent = view.skips;
  stAxis.textContent = view.axis;
  stNoise.textContent = view.noise;
}

async function loadDiagnostics(): Promise<void> {
  try {
    const stored = await chrome.storage.local.get(DEBUG_FLAG_KEY);
    debugToggle.checked = stored[DEBUG_FLAG_KEY] === true;
  } catch {
    debugToggle.checked = false;
  }
  renderStatus(await readStatus());
}

debugToggle.addEventListener("change", async () => {
  try {
    await chrome.storage.local.set({ [DEBUG_FLAG_KEY]: debugToggle.checked });
  } catch {
    status.textContent = strings.statusDiagSaveFailed;
  }
});

byId<HTMLButtonElement>("refreshStatus").addEventListener("click", async () => {
  renderStatus(await readStatus());
});

async function persistLanguage(next: Language): Promise<void> {
  lang = next;
  renderTexts();
  try {
    const stored = await chrome.storage.sync.get("tathabbutSettings");
    const saved = settingsFromStored(stored.tathabbutSettings);
    const hadLegacyApiUrl = hasLegacyApiUrl(stored.tathabbutSettings);
    await chrome.storage.sync.set({
      tathabbutSettings: { ...saved, enabledCategories: [...saved.enabledCategories], language: next }
    });
    if (hadLegacyApiUrl) {
      status.textContent = await removeLegacyApiPermission(stored.tathabbutSettings.apiUrl)
        ? strings.statusLegacyApiRemoved : strings.statusLegacyApiPermissionNotRemoved;
    }
  } catch {
    status.textContent = strings.statusSaveFailed;
  }
  renderStatus(await readStatus());
}

languageSelect.addEventListener("change", () => {
  void persistLanguage(pickLanguage(languageSelect.value));
});

async function load(): Promise<void> {
  renderTexts();
  try {
    const stored = await chrome.storage.sync.get("tathabbutSettings");
    const value = settingsFromStored(stored.tathabbutSettings);
    const hadLegacyApiUrl = hasLegacyApiUrl(stored.tathabbutSettings);
    lang = pickLanguage(value.language);
    renderTexts();
    enabled.checked = value.enabled;
    replaceWithAjr.checked = Boolean(value.replaceWithAjr);
    ajrContributeViews.checked = Boolean(value.ajrContributeViews);
    axisEnabled.checked = value.axisEnabled !== false;
    hideNoise.checked = value.hideNoise !== false;
    composerGuard.checked = value.composerGuard !== false;
    threshold.value = String(thresholdToSensitivity(value.threshold));
    languageSelect.value = lang;
    document.querySelectorAll<HTMLInputElement>('input[name="category"]').forEach((input) => {
      input.checked = value.enabledCategories.includes(input.value as Category);
    });
    reflectThreshold();
    if (hadLegacyApiUrl) {
      await chrome.storage.sync.set({
        tathabbutSettings: { ...value, enabledCategories: [...value.enabledCategories] }
      });
      status.textContent = await removeLegacyApiPermission(stored.tathabbutSettings.apiUrl)
        ? strings.statusLegacyApiRemoved : strings.statusLegacyApiPermissionNotRemoved;
    }
  } catch {
    status.textContent = strings.statusLoadFailed;
  }
  await loadDiagnostics();
}

byId<HTMLButtonElement>("save").addEventListener("click", async () => {
  try {
    const stored = settingsFromStored((await chrome.storage.sync.get("tathabbutSettings")).tathabbutSettings);
    const value: UserSettings = {
      enabled: enabled.checked,
      replaceWithAjr: replaceWithAjr.checked,
      ajrContributeViews: ajrContributeViews.checked,
      axisEnabled: axisEnabled.checked,
      hideNoise: hideNoise.checked,
      composerGuard: composerGuard.checked,
      enabledCategories: selectedCategories(stored),
      threshold: sensitivityToThreshold(Number(threshold.value)),
      language: pickLanguage(languageSelect.value)
    };
    await chrome.storage.sync.set({ tathabbutSettings: value });
    status.textContent = strings.statusSavedLocal;
  } catch {
    status.textContent = strings.statusSaveFailed;
  }
});
byId<HTMLButtonElement>("feedbackExport").addEventListener("click", async () => {
  try {
    const entries = await readFeedback();
    feedbackCount = entries.length;
    reflectFeedbackCount();
    if (entries.length === 0) {
      status.textContent = strings.feedbackEmpty;
      return;
    }
    downloadFeedback(entries);
    status.textContent = strings.feedbackExported;
  } catch {
    status.textContent = strings.feedbackStorageFailed;
  }
});

byId<HTMLButtonElement>("feedbackClear").addEventListener("click", async () => {
  try {
    await clearFeedback();
    feedbackCount = 0;
    reflectFeedbackCount();
    status.textContent = strings.feedbackCleared;
  } catch {
    status.textContent = strings.feedbackStorageFailed;
  }
});

void load();
void loadFeedbackCount();
