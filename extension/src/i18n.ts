// Centralized locale dictionary. Arabic is the product default; English is
// selectable. chrome.i18n is intentionally NOT used: it follows the browser
// UI language, while Tathabbut must default to Arabic independently of it.
// The stored setting keeps the technical enum value ("ar" | "en"); only
// displayed labels are localized, never identifiers or settings payloads.
export type Language = "ar" | "en";

export const LANGUAGES: readonly Language[] = ["ar", "en"];

export const DEFAULT_LANGUAGE: Language = "ar";

export interface LocaleStrings {
  dir: "rtl" | "ltr";
  htmlLang: string;
  documentTitle: string;
  appSubtitle: string;
  enableFiltering: string;
  replaceWithAjrLabel: string;
  ajrContributeViewsLabel: string;
  categoriesLegend: string;
  categoryHarassment: string;
  categoryHate: string;
  categoryThreats: string;
  categorySpam: string;
  thresholdLabel: string;
  saveButton: string;
  languageLabel: string;
  languageNameAr: string;
  languageNameEn: string;
  diagnosticsLegend: string;
  diagnosticsToggle: string;
  diagnosticsHint: string;
  tabNote: string;
  refreshButton: string;
  rowStarted: string;
  rowSettings: string;
  rowArticles: string;
  rowCounts: string;
  rowReason: string;
  rowSkips: string;
  rowUpdated: string;
  rowSource: string;
  statusLoadFailed: string;
  statusSavedLocal: string;
  statusSaveFailed: string;
  statusDiagSaveFailed: string;
  statusLegacyApiRemoved: string;
  statusLegacyApiPermissionNotRemoved: string;
  statusLegacyApiClearFailed: string;
  noticeHidden: string;
  noticeSupport: string;
  revealLabel: string;
  rehideLabel: string;
  revealAria: string;
}

const en: LocaleStrings = {
  dir: "ltr",
  htmlLang: "en",
  documentTitle: "Tathabbut settings",
  appSubtitle: "Hide locally. Restore anytime.",
  enableFiltering: "Enable filtering",
  replaceWithAjrLabel: "Replace hidden content with a reminder from Ajr Layanqate3",
  ajrContributeViewsLabel: "Contribute to Ajr Layanqate3 view counter (sends anonymous aggregate counts every 30 minutes only, with no text, links, or personal IDs)",
  categoriesLegend: "Filter categories",
  categoryHarassment: "Personal insults / harassment",
  categoryHate: "Hateful or dehumanizing attacks",
  categoryThreats: "Threats of violence",
  categorySpam: "Scam & Spam",
  thresholdLabel: "Rule-strength threshold:",
  saveButton: "Save settings",
  languageLabel: "Language",
  languageNameAr: "Arabic",
  languageNameEn: "English",
  diagnosticsLegend: "Diagnostics",
  diagnosticsToggle: "Enable diagnostic mode (this device only)",
  diagnosticsHint: "Shows whether the content script runs and what it finds. Counts and reasons only — never post text or names, and nothing leaves this device.",
  tabNote: "With several Facebook tabs open, this reflects the most recently updated tab. Pinpointing the exact tab would need extra browser permissions, which this extension does not request.",
  refreshButton: "Refresh status",
  rowStarted: "Content script",
  rowSettings: "Settings",
  rowArticles: "Content units found",
  rowCounts: "Evaluated / classified / hidden / skipped",
  rowReason: "Last outcome",
  rowSkips: "Skipped by cause",
  rowUpdated: "Status updated",
  rowSource: "Reported from",
  statusLoadFailed: "Could not load settings; defaults are active.",
  statusSavedLocal: "Settings saved. Local-only mode is active.",
  statusSaveFailed: "Could not save settings.",
  statusLegacyApiRemoved: "A previous remote API setting was removed. This version classifies locally only.",
  statusLegacyApiPermissionNotRemoved: "The old API setting was removed, but its saved site permission could not be removed automatically.",
  statusLegacyApiClearFailed: "Remote API settings are ignored, but could not be removed from synced storage.",
  statusDiagSaveFailed: "Could not save the diagnostic setting.",
  noticeHidden: "This content was hidden by Tathabbut.",
  noticeSupport: "You can reveal it again.",
  revealLabel: "Reveal content",
  rehideLabel: "Hide again",
  revealAria: "Reveal content hidden by Tathabbut"
};

const ar: LocaleStrings = {
  dir: "rtl",
  htmlLang: "ar",
  documentTitle: "إعدادات تثبّت",
  appSubtitle: "حماية محلية على جهازك. يمكنك إظهار أي محتوى في أي وقت.",
  enableFiltering: "تفعيل الحجب التلقائي",
  replaceWithAjrLabel: "استبدال المحتوى المخفي بذكر من أجر لا ينقطع",
  ajrContributeViewsLabel: "المساهمة في عدّاد ظهورات أجر لا ينقطع (يرسل أرقاماً مجمّعة مجهولة كل 30 دقيقة فقط، دون أي نصوص أو روابط أو معرّفات شخصية)",
  categoriesLegend: "أنواع المحتوى المحجوب",
  categoryHarassment: "الشتائم والإهانات الشخصية",
  categoryHate: "خطاب الكراهية والعنصرية",
  categoryThreats: "التهديدات بالعنف",
  categorySpam: "الاحتيال والمحتوى المزعج",
  thresholdLabel: "حساسية الحجب:",
  saveButton: "حفظ الإعدادات",
  languageLabel: "اللغة",
  languageNameAr: "العربية",
  languageNameEn: "الإنجليزية",
  diagnosticsLegend: "سجل الفحص والأعطال",
  diagnosticsToggle: "تفعيل سجل الفحص (على جهازك فقط)",
  diagnosticsHint: "يوضح هل الإضافة تعمل وماذا رصدت (أرقام فقط بدون حفظ أي نصوص أو أسماء، ولا يخرج أي شيء من جهازك).",
  tabNote: "عند فتح عدة تبويبات لفيسبوك، يعرض هذا آخر تبويب تم تحديثه.",
  refreshButton: "تحديث الحالة",
  rowStarted: "حالة التشغيل",
  rowSettings: "الإعدادات",
  rowArticles: "عناصر المحتوى المكتشفة",
  rowCounts: "تم التقييم / التصنيف / الإخفاء / التجاوز",
  rowReason: "آخر نتيجة",
  rowSkips: "المتجاوَز حسب السبب",
  rowUpdated: "آخر تحديث للحالة",
  rowSource: "مصدر التقرير",
  statusLoadFailed: "تعذر تحميل الإعدادات؛ الإعدادات الافتراضية نشطة.",
  statusSavedLocal: "تم حفظ الإعدادات بنجاح (يعمل محلياً على جهازك).",
  statusSaveFailed: "تعذر حفظ الإعدادات.",
  statusLegacyApiRemoved: "أُزيل إعداد الواجهة البعيد السابق. هذا الإصدار يصنّف محليًا فقط.",
  statusLegacyApiPermissionNotRemoved: "أُزيل إعداد الواجهة السابق، لكن تعذر إزالة إذن الموقع المحفوظ تلقائيًا.",
  statusLegacyApiClearFailed: "تم تجاهل إعداد الواجهة البعيد، لكن تعذر حذفه من التخزين المتزامن.",
  statusDiagSaveFailed: "تعذر حفظ إعداد التشخيص.",
  noticeHidden: "تم إخفاء هذا المحتوى بواسطة تثبّت.",
  noticeSupport: "يمكنك إظهار المحتوى مرة أخرى.",
  revealLabel: "إظهار المحتوى",
  rehideLabel: "إعادة إخفاء",
  revealAria: "إظهار المحتوى المخفي بواسطة تثبّت"
};

export const STRINGS: Record<Language, LocaleStrings> = { ar, en };

/** Resolve any stored value to a supported language; falls back to browser UI language or Arabic. */
export function pickLanguage(value: unknown): Language {
  if (value === "en" || value === "ar") return value;
  const uiLang = typeof chrome !== "undefined" ? chrome.i18n?.getUILanguage?.() : undefined;
  if (typeof uiLang === "string" && uiLang.toLowerCase().startsWith("en")) return "en";
  return "ar";
}

export function t(lang: Language): LocaleStrings {
  return STRINGS[lang];
}
