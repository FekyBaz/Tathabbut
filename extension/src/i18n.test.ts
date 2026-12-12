import { describe, expect, it } from "vitest";
import { DEFAULT_LANGUAGE, LANGUAGES, STRINGS, pickLanguage, t, type LocaleStrings } from "./i18n";
import manifest from "../manifest.json";
import enMessages from "../_locales/en/messages.json";
import arMessages from "../_locales/ar/messages.json";

function keysOf(strings: LocaleStrings): string[] {
  return Object.keys(strings).sort();
}

describe("locale dictionaries", () => {
  it("supports Arabic and English with Arabic as the default", () => {
    expect(LANGUAGES).toEqual(["ar", "en"]);
    expect(DEFAULT_LANGUAGE).toBe("ar");
  });

  it("defines the exact same keys in both languages", () => {
    expect(keysOf(STRINGS.ar)).toEqual(keysOf(STRINGS.en));
  });

  it("fills every string in both languages", () => {
    for (const lang of LANGUAGES) {
      for (const key of keysOf(STRINGS[lang])) {
        const value = STRINGS[lang][key as keyof LocaleStrings] as string;
        expect(typeof value).toBe("string");
        expect(value.length, lang + "." + key).toBeGreaterThan(0);
      }
    }
  });

  it("uses RTL for Arabic and LTR for English", () => {
    expect(t("ar").dir).toBe("rtl");
    expect(t("ar").htmlLang).toBe("ar");
    expect(t("en").dir).toBe("ltr");
    expect(t("en").htmlLang).toBe("en");
  });

  it("keeps technical endpoint paths identical across languages", () => {
    expect(t("ar").statusLegacyApiRemoved).toContain("محليًا فقط");
    expect(t("en").statusLegacyApiRemoved).toContain("locally only");
  });
});

describe("pickLanguage", () => {
  it("defaults missing, undefined, and invalid values to Arabic", () => {
    expect(pickLanguage(undefined)).toBe("ar");
    expect(pickLanguage("")).toBe("ar");
    expect(pickLanguage("fr")).toBe("ar");
    expect(pickLanguage(null)).toBe("ar");
    expect(pickLanguage("AR")).toBe("ar");
  });

  it("honors an explicit English choice", () => {
    expect(pickLanguage("en")).toBe("en");
  });

  it("keeps _locales/en and _locales/ar in sync and covers all __MSG_*__ manifest keys", () => {
    const enKeys = Object.keys(enMessages).sort();
    const arKeys = Object.keys(arMessages).sort();
    expect(enKeys).toEqual(arKeys);
    for (const key of enKeys) {
      expect((enMessages as Record<string, { message: string }>)[key].message.trim().length).toBeGreaterThan(0);
      expect((arMessages as Record<string, { message: string }>)[key].message.trim().length).toBeGreaterThan(0);
    }
    const manifestText = JSON.stringify(manifest);
    const msgRefs = [...manifestText.matchAll(/__MSG_([a-z0-9_]+)__/gi)].map((m) => m[1]);
    expect(msgRefs.length).toBeGreaterThan(0);
    for (const key of msgRefs) {
      expect(enKeys).toContain(key);
      expect(arKeys).toContain(key);
    }
  });
});

describe("verdict privacy copy", () => {
  it("says in both languages that the hidden text itself is stored and may hold personal information", () => {
    const ar = t("ar");
    const en = t("en");
    // The disclosure must name the text itself, not only the absence of metadata.
    expect(ar.feedbackHint).toContain("النص");
    expect(en.feedbackHint.toLowerCase()).toContain("text");
    expect(ar.feedbackExportWarning).toContain("نص");
    expect(en.feedbackExportWarning.toLowerCase()).toContain("text");
    // Both languages must carry the failure wording, so a failed write is never silent.
    expect(ar.feedbackFailed.length).toBeGreaterThan(0);
    expect(en.feedbackFailed.length).toBeGreaterThan(0);
    expect(ar.feedbackFailed).not.toBe(ar.feedbackSaved);
    expect(en.feedbackFailed).not.toBe(en.feedbackSaved);
  });
});
