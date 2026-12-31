import { CATEGORIES, DEFAULT_SETTINGS, type Category, type UserSettings } from "./policy";
import { DEBUG_FLAG_KEY, STATUS_KEY, statusViewModel, type ContentStatus } from "./diagnostics";
import { pickLanguage, t, type Language, type LocaleStrings } from "./i18n";
import { clearFeedback, downloadFeedback, readFeedback } from "./feedback";
import {
  MAX_CUSTOM_TERMS,
  foldForCustomTerms,
  normalizeCustomBlockedTerms,
  normalizeCustomTerm
} from "./custom-terms";

const byId = <T extends HTMLElement>(id: string): T => {
  const element = document.getElementById(id);
  if (!element) throw new Error("Missing popup element: " + id);
  return element as T;
};

let lang: Language = "ar";
let strings: LocaleStrings = t(lang);

// Until the stored settings have actually been read, the form shows blank
// defaults that do not reflect storage. Saving from that state - a slow read,
// or a failed one - would overwrite the real settings and wipe the custom
// keyword list, so every write that carries form state stays disabled and
// guarded until a load succeeds.
let settingsLoaded = false;
// The stored threshold exactly as read, and the sensitivity percent it was
// displayed as. The percent is a rounded view (one slider step is 0.006 of
// threshold, storage keeps cents), so converting an untouched slider back
// would drift the displayed percent and silently clip a stored threshold
// outside the slider's range (for example 0.60 set from Android). An
// untouched slider therefore saves the original value verbatim.
let loadedThreshold: number | undefined;
let loadedSensitivity: number | undefined;
let thresholdTouched = false;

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
const threshold = byId<HTMLInputElement>("threshold");
const thresholdValue = byId<HTMLElement>("thresholdValue");
const customTermInput = byId<HTMLInputElement>("customTermInput");
const customTermAdd = byId<HTMLButtonElement>("customTermAdd");
const customTermChips = byId<HTMLElement>("customTermChips");
const customTermCount = byId<HTMLElement>("customTermCount");
const customTermEmpty = byId<HTMLElement>("customTermEmpty");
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
   // Trimmed, de-duplicated on the folded form, short and empty entries dropped,
   // capped at 50: whatever is in storage, the popup edits a clean list.
    customBlockedTerms: normalizeCustomBlockedTerms(candidate?.customBlockedTerms),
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
  byId("customTermsLegend").textContent = strings.customTermsLegend;
  byId("customTermsHint").textContent = strings.customTermsHint;
  byId("customTermAdd").textContent = strings.customTermAdd;
  byId("customTermEmpty").textContent = strings.customTermEmpty;
  customTermInput.placeholder = strings.customTermPlaceholder;
  customTermInput.setAttribute("aria-label", strings.customTermPlaceholder);
  renderCustomTerms();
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

// The reader's own muted keywords, kept in the same synced settings object as
// every other preference. Adding or removing a keyword writes immediately so a
// half-finished form cannot lose it, and the Save button writes the same list
// back, so the two paths cannot disagree about what is stored.
let customTerms: string[] = [];

function reflectCustomTermCount(): void {
  const atLimit = customTerms.length >= MAX_CUSTOM_TERMS;
  customTermCount.textContent = customTerms.length + "/" + MAX_CUSTOM_TERMS;
  customTermCount.setAttribute(
    "aria-label",
    customTerms.length + "/" + MAX_CUSTOM_TERMS + " " + strings.customTermCounterAria
  );
  // The same muted line explains an empty list and a full one, so a disabled
  // input is never unexplained.
  customTermEmpty.textContent = customTerms.length === 0
    ? strings.customTermEmpty
    : (atLimit ? strings.customTermLimit : "");
  customTermEmpty.hidden = customTermEmpty.textContent === "";
  customTermAdd.disabled = atLimit || !settingsLoaded;
  customTermInput.disabled = atLimit || !settingsLoaded;
}

function renderCustomTerms(): void {
  customTermChips.replaceChildren();
  for (const term of customTerms) {
    const chip = document.createElement("li");
    chip.className = "chip";
    const label = document.createElement("span");
    label.className = "chip-text";
    // dir="auto" keeps an Arabic keyword right-to-left and an English one
    // left-to-right, whichever interface language is active.
    label.setAttribute("dir", "auto");
    label.textContent = term;
    const remove = document.createElement("button");
    remove.type = "button";
    remove.className = "chip-remove";
    remove.dataset.term = term;
    remove.textContent = "\u00d7";
    remove.setAttribute("aria-label", strings.customTermRemove + ": " + term);
    remove.addEventListener("click", () => {
      void removeCustomTerm(term);
    });
    chip.append(label, remove);
    customTermChips.appendChild(chip);
  }
  reflectCustomTermCount();
}

// Persist the list by merging it into the stored settings. Reading storage
// first matters: the popup must not overwrite preferences it did not edit.
async function storeCustomTerms(next: readonly string[]): Promise<boolean> {
  // The in-memory list is only trustworthy after a successful load; writing
  // it over storage before then could erase keywords never shown here.
  if (!settingsLoaded) return false;
  try {
    const stored = await chrome.storage.sync.get("tathabbutSettings");
    const saved = settingsFromStored(stored.tathabbutSettings);
    const normalized = normalizeCustomBlockedTerms(next);
    await chrome.storage.sync.set({
      tathabbutSettings: {
        ...saved,
        enabledCategories: [...saved.enabledCategories],
        customBlockedTerms: normalized
      }
    });
    customTerms = normalized;
    renderCustomTerms();
    return true;
  } catch {
    return false;
  }
}

async function addCustomTerm(): Promise<void> {
  if (!settingsLoaded) {
    status.textContent = strings.statusLoadFailed;
    return;
  }
  const term = normalizeCustomTerm(customTermInput.value);
  if (term === null) {
    status.textContent = strings.customTermTooShort;
    return;
  }
  if (customTerms.length >= MAX_CUSTOM_TERMS) {
    status.textContent = strings.customTermLimit;
    return;
  }
  const key = foldForCustomTerms(term);
  if (customTerms.some((existing) => foldForCustomTerms(existing) === key)) {
    status.textContent = strings.customTermDuplicate;
    return;
  }
  if (!await storeCustomTerms([...customTerms, term])) {
    status.textContent = strings.customTermSaveFailed;
    return;
  }
  customTermInput.value = "";
  status.textContent = strings.customTermAdded;
}

async function removeCustomTerm(term: string): Promise<void> {
  const key = foldForCustomTerms(term);
  const next = customTerms.filter((existing) => foldForCustomTerms(existing) !== key);
  if (!await storeCustomTerms(next)) {
    status.textContent = strings.customTermSaveFailed;
    return;
  }
  status.textContent = strings.customTermRemoved;
}

customTermAdd.addEventListener("click", () => {
  void addCustomTerm();
});

// Enter is how a keyword input is expected to submit; keep the popup open.
customTermInput.addEventListener("keydown", (event) => {
  if (event.key !== "Enter") return;
  event.preventDefault();
  void addCustomTerm();
});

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
threshold.addEventListener("input", () => {
  thresholdTouched = true;
  reflectThreshold();
});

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
  const statusData = await readStatus();
  lastReadStatus = statusData.snapshot ?? null;
  renderStatus(statusData);
  renderOnboarding();
}

debugToggle.addEventListener("change", async () => {
  try {
    await chrome.storage.local.set({ [DEBUG_FLAG_KEY]: debugToggle.checked });
  } catch {
    status.textContent = strings.statusDiagSaveFailed;
  }
});

byId<HTMLButtonElement>("refreshStatus").addEventListener("click", async () => {
  const statusData = await readStatus();
  lastReadStatus = statusData.snapshot ?? null;
  renderStatus(statusData);
  renderOnboarding();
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
    loadedThreshold = value.threshold;
    loadedSensitivity = thresholdToSensitivity(value.threshold);
    thresholdTouched = false;
    threshold.value = String(loadedSensitivity);
    customTerms = [...normalizeCustomBlockedTerms(value.customBlockedTerms)];
    languageSelect.value = lang;
    document.querySelectorAll<HTMLInputElement>('input[name="category"]').forEach((input) => {
      input.checked = value.enabledCategories.includes(input.value as Category);
    });
    reflectThreshold();
    // The form now reflects storage, so writes may carry its state. This is
    // set before the legacy cleanup below: a cleanup failure must not lock
    // the popup out of settings it already read successfully.
    settingsLoaded = true;
    byId<HTMLButtonElement>("save").disabled = false;
    renderCustomTerms();
    if (hadLegacyApiUrl) {
      try {
        await chrome.storage.sync.set({
          tathabbutSettings: { ...value, enabledCategories: [...value.enabledCategories] }
        });
        status.textContent = await removeLegacyApiPermission(stored.tathabbutSettings.apiUrl)
          ? strings.statusLegacyApiRemoved : strings.statusLegacyApiPermissionNotRemoved;
      } catch {
        status.textContent = strings.statusSaveFailed;
      }
    }
  } catch {
    // settingsLoaded stays false: save and keyword writes remain disabled
    // rather than overwriting stored settings with the blank form.
    status.textContent = strings.statusLoadFailed;
  }
  await loadDiagnostics();
}

byId<HTMLButtonElement>("save").addEventListener("click", async () => {
  if (!settingsLoaded) {
    status.textContent = strings.statusLoadFailed;
    return;
  }
  try {
    const stored = settingsFromStored((await chrome.storage.sync.get("tathabbutSettings")).tathabbutSettings);
    // Untouched slider (never touched, or dragged back to the displayed
    // percent): keep the stored threshold verbatim, so rounding cannot
    // drift it and an out-of-slider-range value is never silently clipped.
    // The final percent comparison is the deciding signal; thresholdTouched
    // records the interaction itself.
    const untouched = !thresholdTouched && Number(threshold.value) === loadedSensitivity;
    const sliderMoved = !untouched && Number(threshold.value) !== loadedSensitivity;
    const value: UserSettings = {
      enabled: enabled.checked,
      replaceWithAjr: replaceWithAjr.checked,
      ajrContributeViews: ajrContributeViews.checked,
      axisEnabled: axisEnabled.checked,
      hideNoise: hideNoise.checked,
      enabledCategories: selectedCategories(stored),
      threshold: sliderMoved || loadedThreshold === undefined
        ? sensitivityToThreshold(Number(threshold.value))
        : loadedThreshold,
      language: pickLanguage(languageSelect.value),
      customBlockedTerms: [...customTerms]
    };
    await chrome.storage.sync.set({ tathabbutSettings: value });
    loadedThreshold = value.threshold;
    loadedSensitivity = Number(threshold.value);
    thresholdTouched = false;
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

// --- Workstream 2: Guided onboarding, strictness presets, Show all, DOM watchdog ---
const STRICTNESS_PRESETS: Readonly<Record<"light" | "balanced" | "strict", number>> = {
  light: 55,
  balanced: 67,
  strict: 80
};

let lastReadStatus: ContentStatus | null = null;
let exampleRevealed = false;

function onboardingCopy(currentLang: Language) {
  if (currentLang === "en") {
    return {
      showAll: "Show all",
      showAllDone: (n: number) => `Revealed ${n} hidden item(s).`,
      showAllUnavailable: "Open a Facebook tab to reveal hidden items.",
      step1Title: "1. How it works (100% local)",
      step1Body: "Abusive comments are hidden inside your browser — nothing leaves your device, and every hide is reversible.",
      exampleHidden: "Hidden example comment (local filter).",
      exampleShown: "Example shown — real text stays on your device only.",
      exampleShowBtn: "Show",
      exampleHideBtn: "Hide",
      step2Title: "2. Choose strictness",
      light: "Light",
      balanced: "Balanced",
      strict: "Strict",
      step3Title: "3. Open Facebook and see",
      openFacebook: "Open Facebook →",
      liveCount: (hidden: number, seen: number) => `Hidden: ${hidden} · Checked: ${seen}`,
      emptyState: "Running — no visible abuse right now, and that is good.",
      watchdog: "Can't read comments on this page? Export numeric diagnostics (no text).",
      exportDiag: "Export diagnostics",
      diagExported: "Numeric diagnostics exported.",
      advanced: "Advanced settings, privacy & diagnostics"
    };
  }
  return {
    showAll: "إظهار الكل",
    showAllDone: (n: number) => `تم إظهار ${n} عنصر مخفي.`,
    showAllUnavailable: "افتح تبويب فيسبوك لإظهار العناصر المخفية.",
    step1Title: "1. كيف تعمل الإضافة (محلياً 100%)",
    step1Body: "التعليقات المسيئة تُخفى داخل متصفحك فقط — لا يغادر أي نص جهازك، ويمكنك إظهار أي عنصر فوراً.",
    exampleHidden: "مثال لتعليق مخفي (تصفية محلية).",
    exampleShown: "تم إظهار المثال — النصوص الحقيقية تبقى على جهازك فقط.",
    exampleShowBtn: "إظهار",
    exampleHideBtn: "إخفاء",
    step2Title: "2. اختر مستوى التشدّد",
    light: "خفيف",
    balanced: "متوازن",
    strict: "صارم",
    step3Title: "3. افتح فيسبوك وشاهد النتيجة",
    openFacebook: "افتح فيسبوك ←",
    liveCount: (hidden: number, seen: number) => `المخفي: ${hidden} · المفحوص: ${seen}`,
    emptyState: "الإضافة تعمل — لا توجد إساءة ظاهرة الآن، وهذا شيء جيد.",
    watchdog: "تعذّر قراءة التعليقات في هذه الصفحة؟ صدّر أرقام التشخيص (بدون أي نصوص).",
    exportDiag: "تصدير التشخيص",
    diagExported: "تم تصدير أرقام التشخيص.",
    advanced: "إعدادات متقدمة وخصوصية وتشخيص"
  };
}

function syncStrictnessButtons(): void {
  const val = Number(threshold.value);
  const buttons: ReadonlyArray<readonly [string, number]> = [
    ["strictLight", STRICTNESS_PRESETS.light],
    ["strictBalanced", STRICTNESS_PRESETS.balanced],
    ["strictStrict", STRICTNESS_PRESETS.strict]
  ];
  for (const [id, target] of buttons) {
    const btn = document.getElementById(id);
    if (btn) btn.setAttribute("aria-pressed", String(Math.abs(val - target) <= 2));
  }
}

function renderOnboarding(): void {
  const copy = onboardingCopy(lang);
  const set = (id: string, text: string) => {
    const el = document.getElementById(id);
    if (el) el.textContent = text;
  };
  set("showAllBtn", copy.showAll);
  set("obStep1Title", copy.step1Title);
  set("obStep1Body", copy.step1Body);
  set("obExampleHidden", copy.exampleHidden);
  set("obExampleShown", copy.exampleShown);
  set("obExampleToggle", exampleRevealed ? copy.exampleHideBtn : copy.exampleShowBtn);
  const hiddenEl = document.getElementById("obExampleHidden");
  const shownEl = document.getElementById("obExampleShown");
  if (hiddenEl) hiddenEl.hidden = exampleRevealed;
  if (shownEl) shownEl.hidden = !exampleRevealed;

  set("obStep2Title", copy.step2Title);
  set("strictLight", copy.light);
  set("strictBalanced", copy.balanced);
  set("strictStrict", copy.strict);
  syncStrictnessButtons();

  set("obStep3Title", copy.step3Title);
  set("openFacebookLink", copy.openFacebook);
  set("watchdogText", copy.watchdog);
  set("exportDiagBtn", copy.exportDiag);
  set("advancedSummary", copy.advanced);

  const hidden = lastReadStatus?.hidden ?? 0;
  const seen = lastReadStatus?.articlesFound ?? 0;
  set("liveCounter", copy.liveCount(hidden, seen));
  const emptyEl = document.getElementById("emptyState");
  if (emptyEl) {
    emptyEl.textContent = copy.emptyState;
    emptyEl.hidden = hidden > 0;
  }
  const watchdogEl = document.getElementById("domWatchdog");
  if (watchdogEl) {
    watchdogEl.hidden = !(lastReadStatus !== null && seen === 0);
  }
}

document.getElementById("obExampleToggle")?.addEventListener("click", () => {
  exampleRevealed = !exampleRevealed;
  renderOnboarding();
});

for (const [id, preset] of [
  ["strictLight", STRICTNESS_PRESETS.light],
  ["strictBalanced", STRICTNESS_PRESETS.balanced],
  ["strictStrict", STRICTNESS_PRESETS.strict]
] as const) {
  document.getElementById(id)?.addEventListener("click", () => {
    threshold.value = String(preset);
    thresholdValue.textContent = `${preset}%`;
    thresholdTouched = true;
    syncStrictnessButtons();
  });
}

threshold.addEventListener("input", syncStrictnessButtons);

document.getElementById("showAllBtn")?.addEventListener("click", async () => {
  const copy = onboardingCopy(lang);
  try {
    const tabs = await chrome.tabs?.query?.({ active: true, currentWindow: true });
    const tabId = tabs?.[0]?.id;
    if (typeof tabId !== "number" || !chrome.tabs?.sendMessage) {
      status.textContent = copy.showAllUnavailable;
      return;
    }
    const resp = await chrome.tabs.sendMessage(tabId, { type: "TATHABBUT_SHOW_ALL" }) as { revealed?: number } | undefined;
    status.textContent = copy.showAllDone(typeof resp?.revealed === "number" ? resp.revealed : 0);
  } catch {
    status.textContent = copy.showAllUnavailable;
  }
});

document.getElementById("exportDiagBtn")?.addEventListener("click", () => {
  const copy = onboardingCopy(lang);
  const payload = {
    exportedAt: new Date().toISOString(),
    articlesFound: lastReadStatus?.articlesFound ?? 0,
    evaluated: lastReadStatus?.evaluated ?? 0,
    hidden: lastReadStatus?.hidden ?? 0,
    skipped: lastReadStatus?.skipped ?? 0,
    threshold: Number(threshold.value)
  };
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = "tathabbut-diagnostics.json";
  a.click();
  URL.revokeObjectURL(url);
  status.textContent = copy.diagExported;
});

languageSelect.addEventListener("change", () => {
  window.setTimeout(renderOnboarding, 0);
});

renderOnboarding();
