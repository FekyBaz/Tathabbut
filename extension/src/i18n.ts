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
  axisEnabledLabel: string;
  hideNoiseLabel: string;
  composerGuardLabel: string;
  composerGuardNotice: string;
  composerGuardReplaceAjr: string;
  composerGuardPostAnyway: string;
  composerGuardCopiedFallback: string;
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
  rowAxis: string;
  rowNoise: string;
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
  feedbackPrompt: string;
  feedbackCorrect: string;
  feedbackWrong: string;
  feedbackSaved: string;
  feedbackAria: string;
  feedbackLegend: string;
  feedbackHint: string;
  feedbackCountLabel: string;
  feedbackEmpty: string;
  feedbackExport: string;
  feedbackExportWarning: string;
  feedbackClear: string;
  feedbackExported: string;
  feedbackCleared: string;
  feedbackStorageFailed: string;
  feedbackFailed: string;
}

const en: LocaleStrings = {
  dir: "ltr",
  htmlLang: "en",
  documentTitle: "Tathabbut settings",
  appSubtitle: "Hide locally. Restore anytime.",
  enableFiltering: "Enable filtering",
  replaceWithAjrLabel: "Replace hidden content with a reminder from Ajr Layanqate3",
  ajrContributeViewsLabel: "Contribute to Ajr Layanqate3 view counter (sends anonymous aggregate counts every 30 minutes only, with no text, links, or personal IDs)",
  axisEnabledLabel: "Count vulgar and mocking comments (review only — nothing is hidden by this)",
  hideNoiseLabel: "Hide comments that are only a long repeated token (هههه، 😂😂، !!!) — noise, not abuse",
  composerGuardLabel: "Pre-publish guard (pause before posting harmful text)",
  composerGuardNotice: "Tathabbut pause: This text may contain harmful language.",
  composerGuardReplaceAjr: "Replace with dhikr",
  composerGuardPostAnyway: "Post anyway",
  composerGuardCopiedFallback: "Dhikr copied — paste to replace",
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
  rowAxis: "Vulgar/mocking review",
  rowNoise: "Hidden as noise",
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
  revealAria: "Reveal content hidden by Tathabbut",
  feedbackPrompt: "Was hiding this right?",
  feedbackCorrect: "Right",
  feedbackWrong: "Wrong",
  feedbackSaved: "Saved, thanks.",
  feedbackAria: "Rate this hide decision",
  feedbackLegend: "Your verdicts on hides",
  feedbackHint: "Kept on this device only, and nothing is sent anywhere. The hidden text itself is saved with your verdict, so it can contain a name, a mention, or a phone number.",
  feedbackCountLabel: "Verdicts recorded",
  feedbackEmpty: "No verdicts yet.",
  feedbackExport: "Export verdicts",
  feedbackExportWarning: "The exported file contains the hidden comment text, which may include personal information. Read it before you share it.",
  feedbackClear: "Clear verdicts",
  feedbackExported: "Exported.",
  feedbackCleared: "Cleared.",
  feedbackStorageFailed: "Could not reach verdict storage.",
  feedbackFailed: "Not saved. Try again."
};

const ar: LocaleStrings = {
  dir: "rtl",
  htmlLang: "ar",
  documentTitle: "إعدادات تثبّت",
  appSubtitle: "حماية محلية على جهازك. يمكنك إظهار أي محتوى في أي وقت.",
  enableFiltering: "تفعيل الحجب التلقائي",
  replaceWithAjrLabel: "استبدال المحتوى المخفي بذكر من أجر لا ينقطع",
  ajrContributeViewsLabel: "المساهمة في عدّاد ظهورات أجر لا ينقطع (يرسل أرقاماً مجمّعة مجهولة كل 30 دقيقة فقط، دون أي نصوص أو روابط أو معرّفات شخصية)",
  axisEnabledLabel: "عدّ التعليقات السوقية والمستفزّة (مراجعة فقط — لا يُخفى بها شيء)",
  hideNoiseLabel: "إخفاء التعليقات التي ليست إلا تكراراً طويلاً لحرف أو رمز (هههه، 😂😂، !!!) — ضوضاء وليست إساءة",
  composerGuardLabel: "وقفة قبل النشر (تنبيه عند كتابة نص مسيء)",
  composerGuardNotice: "وقفة تَثَبُّت: النص قد يحتوي على عبارة مسيئة.",
  composerGuardReplaceAjr: "استبدال بذكر",
  composerGuardPostAnyway: "نشر على أي حال",
  composerGuardCopiedFallback: "تم نسخ الذكر — الصقه بدلاً من النص",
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
  rowAxis: "مراجعة السوقية والاستفزاز",
  rowNoise: "المخفي كضوضاء",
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
  revealAria: "إظهار المحتوى المخفي بواسطة تثبّت",
  feedbackPrompt: "كان الحجب صح؟",
  feedbackCorrect: "صح",
  feedbackWrong: "غلط",
  feedbackSaved: "اتسجّل، شكراً.",
  feedbackAria: "قيّم قرار الحجب",
  feedbackLegend: "أحكامك على الحجب",
  feedbackHint: "بتتحفظ على جهازك بس، ومفيش حاجة بتتبعت. النص المخفي نفسه بيتحفظ مع حكمك، فممكن يكون فيه اسم أو منشن أو رقم تليفون.",
  feedbackCountLabel: "عدد الأحكام",
  feedbackEmpty: "لسه مفيش أحكام.",
  feedbackExport: "تصدير الأحكام",
  feedbackExportWarning: "الملف اللي هيتنزّل فيه نص التعليقات المخفية، وممكن يكون فيه بيانات شخصية. راجعه قبل ما تشاركه.",
  feedbackClear: "مسح الأحكام",
  feedbackExported: "تم التصدير.",
  feedbackCleared: "اتمسحت.",
  feedbackStorageFailed: "تعذر الوصول لتخزين الأحكام.",
  feedbackFailed: "متحفظش. جرّب تاني."
};

export const STRINGS: Record<Language, LocaleStrings> = { ar, en };

/** Resolve any stored value to a supported language; anything else falls back to the product default (Arabic). */
export function pickLanguage(value: unknown): Language {
  if (typeof value === "string") {
    const normalized = value.trim().toLowerCase();
    if (normalized === "en" || normalized === "ar") return normalized as Language;
  }
  return DEFAULT_LANGUAGE;
}

export function t(lang: Language): LocaleStrings {
  return STRINGS[lang];
}
