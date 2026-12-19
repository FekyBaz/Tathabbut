// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { DEFAULT_SETTINGS, classifyLocally, decidePolicy, type UserSettings } from "./policy";
import { createComposerGuard, type ComposerGuardController } from "./composer-guard";
import { t } from "./i18n";
import { DEBUG_FLAG_KEY } from "./diagnostics";

const HARMFUL = "You are an idiot";
const HARMFUL_OTHER = "Shut up, you are pathetic";
const CLEAN = "I love sunny days and long walks.";
const REVIEW_ONLY = "مريض نفسي";

// Mirrors FALLBACK_ITEMS in ajr.ts; nextAjrItem() always returns one of these
// when no cache is available.
const FALLBACK_DHIKR = [
  "سبحان الله وبحمده، سبحان الله العظيم",
  "لا إله إلا الله وحده لا شريك له، له الملك وله الحمد وهو على كل شيء قدير",
  "اللهم صلِّ وسلم على نبينا محمد",
  "أستغفر الله العظيم وأتوب إليه",
  "ربنا آتنا في الدنيا حسنة وفي الآخرة حسنة وقنا عذاب النار"
];

function settle(ms = 0): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function freshSettings(overrides: Partial<UserSettings> = {}): UserSettings {
  return {
    ...DEFAULT_SETTINGS,
    enabledCategories: [...DEFAULT_SETTINGS.enabledCategories],
    ...overrides
  };
}

function dialogFixture(): void {
  document.body.innerHTML =
    '<div role="dialog" id="dialog">' +
      '<div id="composer" contenteditable="true" role="textbox" aria-label="Write a comment"></div>' +
      '<button id="publish" type="button" role="button" aria-label="Post">Post</button>' +
    "</div>";
}

function composerEl(): HTMLElement {
  return document.getElementById("composer") as HTMLElement;
}

function publishEl(): HTMLButtonElement {
  return document.getElementById("publish") as HTMLButtonElement;
}

function bannerEl(): HTMLElement | null {
  return document.querySelector<HTMLElement>(".tathabbut-composer-guard");
}

function setTextAndInput(element: HTMLElement | HTMLTextAreaElement, text: string): void {
  if (element instanceof HTMLTextAreaElement) element.value = text;
  else element.textContent = text;
  element.dispatchEvent(new Event("input", { bubbles: true }));
}

function publishClickCount(): { count: number; handler: () => void } {
  const result = { count: 0, handler: () => { result.count += 1; } };
  publishEl().addEventListener("click", result.handler);
  return result;
}

const originalExecCommand = (document as unknown as { execCommand?: unknown }).execCommand;
const originalClipboard = Object.getOwnPropertyDescriptor(navigator, "clipboard");

let settings: UserSettings;
let guard: ComposerGuardController | undefined;

beforeEach(() => {
  document.body.innerHTML = "";
  settings = freshSettings();
});

afterEach(() => {
  guard?.dispose();
  guard = undefined;
  document.body.innerHTML = "";
  Object.defineProperty(document, "execCommand", {
    value: originalExecCommand,
    configurable: true,
    writable: true
  });
  if (originalClipboard) Object.defineProperty(navigator, "clipboard", originalClipboard);
  else delete (navigator as unknown as { clipboard?: unknown }).clipboard;
  vi.restoreAllMocks();
});

function startGuard(): ComposerGuardController {
  guard = createComposerGuard({ getSettings: () => settings });
  return guard;
}

describe("composer guard banner and publish pause", () => {
  it("guards a contenteditable composer, pauses publish, and blocks plain Enter while Shift+Enter passes", async () => {
    dialogFixture();
    startGuard();
    const composer = composerEl();
    const publish = publishEl();
    const clicks = publishClickCount();
    let composerEnterSeen = 0;
    composer.addEventListener("keydown", () => { composerEnterSeen += 1; });

    setTextAndInput(composer, HARMFUL);
    await settle(320);

    const banner = bannerEl();
    expect(banner).not.toBeNull();
    expect(banner?.getAttribute("data-tathabbut-composer-guard")).toBe("true");
    expect(banner?.getAttribute("dir")).toBe("rtl");
    expect(banner?.getAttribute("lang")).toBe("ar");
    expect(banner?.textContent).toContain(t("ar").composerGuardNotice);
    expect(banner?.textContent).toContain(t("ar").composerGuardReplaceAjr);
    expect(banner?.textContent).toContain(t("ar").composerGuardPostAnyway);
    // The banner is outside the editable node, so Facebook cannot submit it.
    expect(composer.contains(banner)).toBe(false);
    expect(composer.textContent).toBe(HARMFUL);

    expect(publish.getAttribute("data-tathabbut-guard-paused")).toBe("true");
    expect(publish.classList.contains("tathabbut-guard-paused")).toBe(true);

    // Clicking publish is intercepted in capture phase before page handlers.
    const clickEvent = new MouseEvent("click", { bubbles: true, cancelable: true });
    publish.dispatchEvent(clickEvent);
    expect(clickEvent.defaultPrevented).toBe(true);
    expect(clicks.count).toBe(0);

    // Plain Enter is intercepted before reaching the composer.
    const enter = new KeyboardEvent("keydown", { key: "Enter", bubbles: true, cancelable: true });
    composer.dispatchEvent(enter);
    expect(enter.defaultPrevented).toBe(true);
    expect(composerEnterSeen).toBe(0);

    // Shift+Enter still reaches the composer for a newline.
    const shiftEnter = new KeyboardEvent("keydown", { key: "Enter", shiftKey: true, bubbles: true, cancelable: true });
    composer.dispatchEvent(shiftEnter);
    expect(shiftEnter.defaultPrevented).toBe(false);
    expect(composerEnterSeen).toBe(1);
  });

  it("uses LTR and English copy when the stored language is English", async () => {
    settings = freshSettings({ language: "en" });
    dialogFixture();
    startGuard();

    setTextAndInput(composerEl(), HARMFUL);
    await settle(320);

    const banner = bannerEl();
    expect(banner?.getAttribute("dir")).toBe("ltr");
    expect(banner?.getAttribute("lang")).toBe("en");
    expect(banner?.textContent).toContain(t("en").composerGuardNotice);
    expect(banner?.textContent).toContain("Replace with dhikr");
    expect(banner?.textContent).toContain("Post anyway");
  });

  it("checks composer text synchronously on a publish click before any debounce fires", () => {
    dialogFixture();
    startGuard();
    const composer = composerEl();
    const publish = publishEl();
    const clicks = publishClickCount();
    // Text present without any input/focusin event, so no timer has run.
    composer.textContent = HARMFUL;
    const blocked = new MouseEvent("click", { bubbles: true, cancelable: true });
    publish.dispatchEvent(blocked);
    expect(blocked.defaultPrevented).toBe(true);
    expect(clicks.count).toBe(0);
    expect(bannerEl()).not.toBeNull();
    expect(publish.getAttribute("data-tathabbut-guard-paused")).toBe("true");
  });

  it("guards through focusin as well as input", async () => {
    dialogFixture();
    startGuard();
    const composer = composerEl();
    composer.textContent = HARMFUL;
    composer.dispatchEvent(new FocusEvent("focusin", { bubbles: true }));
    await settle(320);
    expect(bannerEl()).not.toBeNull();
  });

  it("ignores benign and REVIEW-only text", async () => {
    expect(decidePolicy(classifyLocally(CLEAN), freshSettings()).action).toBe("ALLOW");
    expect(decidePolicy(classifyLocally(REVIEW_ONLY), freshSettings()).action).toBe("REVIEW");
    dialogFixture();
    startGuard();
    const composer = composerEl();
    const publish = publishEl();

    setTextAndInput(composer, CLEAN);
    await settle(320);
    expect(bannerEl()).toBeNull();
    expect(publish.hasAttribute("data-tathabbut-guard-paused")).toBe(false);

    setTextAndInput(composer, REVIEW_ONLY);
    await settle(320);
    expect(bannerEl()).toBeNull();
    expect(publish.hasAttribute("data-tathabbut-guard-paused")).toBe(false);
  });
});

describe("composer guard replace with dhikr", () => {
  it("replaces composer text with dhikr, clears the banner, and unlocks publishing", async () => {
    dialogFixture();
    startGuard();
    const composer = composerEl();
    const publish = publishEl();
    const clicks = publishClickCount();
    const execCommand = vi.fn((command: string, _showUI: boolean, value?: string) => {
      if (command === "insertText" && typeof value === "string") {
        composer.textContent = value;
        composer.dispatchEvent(new Event("input", { bubbles: true }));
        return true;
      }
      return false;
    });
    Object.defineProperty(document, "execCommand", { value: execCommand, configurable: true, writable: true });

    setTextAndInput(composer, HARMFUL);
    await settle(320);
    expect(bannerEl()).not.toBeNull();

    const replace = bannerEl()?.querySelector<HTMLButtonElement>(".tathabbut-composer-guard-ajr");
    expect(replace).not.toBeNull();
    replace?.click();
    await settle(150);

    expect(execCommand).toHaveBeenCalledWith("insertText", false, expect.any(String));
    const dhikr = composer.textContent ?? "";
    expect(FALLBACK_DHIKR).toContain(dhikr);
    expect(bannerEl()).toBeNull();
    expect(publish.hasAttribute("data-tathabbut-guard-paused")).toBe(false);
    expect(publish.classList.contains("tathabbut-guard-paused")).toBe(false);

    // The publish button now works, and Enter is no longer blocked.
    publish.click();
    expect(clicks.count).toBe(1);
    const enter = new KeyboardEvent("keydown", { key: "Enter", bubbles: true, cancelable: true });
    composer.dispatchEvent(enter);
    expect(enter.defaultPrevented).toBe(false);
  });

  it("replaces a textarea composer via value plus an input event", async () => {
    document.body.innerHTML =
      '<form id="form">' +
        '<textarea id="composer" aria-label="Write a comment"></textarea>' +
        '<button id="publish" type="submit">Post</button>' +
      "</form>";
    startGuard();
    const textarea = composerEl() as unknown as HTMLTextAreaElement;
    textarea.value = HARMFUL;
    textarea.dispatchEvent(new Event("input", { bubbles: true }));
    await settle(320);
    expect(bannerEl()).not.toBeNull();

    let inputSeen = 0;
    textarea.addEventListener("input", () => { inputSeen += 1; });
    bannerEl()?.querySelector<HTMLButtonElement>(".tathabbut-composer-guard-ajr")?.click();
    await settle(20);

    expect(FALLBACK_DHIKR).toContain(textarea.value);
    expect(inputSeen).toBeGreaterThanOrEqual(1);
    expect(bannerEl()).toBeNull();
    expect(publishEl().hasAttribute("data-tathabbut-guard-paused")).toBe(false);
  });

  it("copies the dhikr and shows the fallback message when insertion is blocked", async () => {
    dialogFixture();
    startGuard();
    const composer = composerEl();
    const publish = publishEl();
    const writeText = vi.fn(async (_text: string) => undefined);
    Object.defineProperty(navigator, "clipboard", { value: { writeText }, configurable: true });
    const execCommand = vi.fn(() => false);
    Object.defineProperty(document, "execCommand", { value: execCommand, configurable: true, writable: true });

    setTextAndInput(composer, HARMFUL);
    await settle(320);
    const banner = bannerEl();
    expect(banner).not.toBeNull();

    banner?.querySelector<HTMLButtonElement>(".tathabbut-composer-guard-ajr")?.click();
    await settle(150);

    expect(execCommand).toHaveBeenCalledWith("insertText", false, expect.any(String));
    expect(writeText).toHaveBeenCalledTimes(1);
    const copied = writeText.mock.calls[0]?.[0] as string;
    expect(FALLBACK_DHIKR).toContain(copied);
    // Text did not change: the banner stays up, the publish button stays paused.
    expect(composer.textContent).toBe(HARMFUL);
    expect(bannerEl()).not.toBeNull();
    expect(publish.hasAttribute("data-tathabbut-guard-paused")).toBe(true);
    const fallback = bannerEl()?.querySelector<HTMLElement>(".tathabbut-composer-guard-fallback");
    expect(fallback?.hidden).toBe(false);
    expect(fallback?.textContent).toBe(t("ar").composerGuardCopiedFallback);
  });
});

describe("composer guard post anyway", () => {
  it("dismisses only the current fingerprint and re-triggers on new harmful text", async () => {
    dialogFixture();
    startGuard();
    const composer = composerEl();
    const publish = publishEl();
    const clicks = publishClickCount();

    setTextAndInput(composer, HARMFUL);
    await settle(320);
    expect(bannerEl()).not.toBeNull();

    bannerEl()?.querySelector<HTMLButtonElement>(".tathabbut-composer-guard-dismiss")?.click();
    expect(bannerEl()).toBeNull();
    expect(publish.hasAttribute("data-tathabbut-guard-paused")).toBe(false);
    expect(clicks.count).toBe(0);

    // Publishing the dismissed text goes through.
    publish.click();
    expect(clicks.count).toBe(1);
    const enter = new KeyboardEvent("keydown", { key: "Enter", bubbles: true, cancelable: true });
    composer.dispatchEvent(enter);
    expect(enter.defaultPrevented).toBe(false);

    // Re-typing the exact same dismissed text stays dismissed.
    setTextAndInput(composer, HARMFUL);
    await settle(320);
    expect(bannerEl()).toBeNull();

    // Editing into new harmful text re-activates the guard.
    setTextAndInput(composer, HARMFUL_OTHER);
    await settle(320);
    expect(bannerEl()).not.toBeNull();
    expect(publish.getAttribute("data-tathabbut-guard-paused")).toBe("true");
    const blocked = new MouseEvent("click", { bubbles: true, cancelable: true });
    publish.dispatchEvent(blocked);
    expect(blocked.defaultPrevented).toBe(true);
    expect(clicks.count).toBe(1);
  });
});

describe("composer guard settings and ignores", () => {
  it("clears banners and unlocks publish immediately when the guard or filtering is disabled", async () => {
    dialogFixture();
    startGuard();
    const composer = composerEl();
    const publish = publishEl();
    const clicks = publishClickCount();

    setTextAndInput(composer, HARMFUL);
    await settle(320);
    expect(bannerEl()).not.toBeNull();
    expect(publish.hasAttribute("data-tathabbut-guard-paused")).toBe(true);

    settings = { ...settings, composerGuard: false };
    guard?.refresh();
    expect(bannerEl()).toBeNull();
    expect(publish.hasAttribute("data-tathabbut-guard-paused")).toBe(false);
    expect(publish.classList.contains("tathabbut-guard-paused")).toBe(false);
    publish.click();
    expect(clicks.count).toBe(1);

    // Re-enabling re-evaluates the composer; harmful text guards again.
    settings = { ...settings, composerGuard: true };
    guard?.refresh();
    expect(bannerEl()).not.toBeNull();
    expect(publish.hasAttribute("data-tathabbut-guard-paused")).toBe(true);

    // Turning filtering off clears everything immediately.
    settings = { ...settings, enabled: false };
    guard?.refresh();
    expect(bannerEl()).toBeNull();
    expect(publish.hasAttribute("data-tathabbut-guard-paused")).toBe(false);
    const enter = new KeyboardEvent("keydown", { key: "Enter", bubbles: true, cancelable: true });
    composer.dispatchEvent(enter);
    expect(enter.defaultPrevented).toBe(false);
  });

  it("never shows a banner when the guard is off before typing", async () => {
    settings = freshSettings({ composerGuard: false });
    dialogFixture();
    startGuard();
    setTextAndInput(composerEl(), HARMFUL);
    await settle(320);
    expect(bannerEl()).toBeNull();
    expect(publishEl().hasAttribute("data-tathabbut-guard-paused")).toBe(false);
  });

  it("ignores search boxes and Tathabbut's own elements", async () => {
    document.body.innerHTML =
      '<div role="search"><div id="s1" contenteditable="true">' + HARMFUL + "</div></div>" +
      '<div id="s2" contenteditable="true" aria-label="Search">' + HARMFUL + "</div>" +
      '<div id="s3" contenteditable="true" aria-label="بحث">' + HARMFUL + "</div>" +
      '<textarea id="s4" aria-label="Search Facebook"></textarea>' +
      '<div class="tathabbut-notice"><div id="s5" contenteditable="true">' + HARMFUL + "</div></div>" +
      '<div role="dialog"><div id="publish-wrap"><button id="publish" type="submit">Post</button></div></div>';
    startGuard();
    const s4 = document.getElementById("s4") as HTMLTextAreaElement;
    s4.value = HARMFUL;

    for (const id of ["s1", "s2", "s3", "s5"]) {
      const element = document.getElementById(id) as HTMLElement;
      element.dispatchEvent(new FocusEvent("focusin", { bubbles: true }));
      element.dispatchEvent(new Event("input", { bubbles: true }));
    }
    s4.dispatchEvent(new FocusEvent("focusin", { bubbles: true }));
    s4.dispatchEvent(new Event("input", { bubbles: true }));
    await settle(320);

    expect(bannerEl()).toBeNull();
    expect(document.querySelectorAll("[data-tathabbut-guard-paused]").length).toBe(0);
  });
});

describe("composer guard disposal", () => {
  it("removes listeners, timers, banners, and publish locks cleanly", async () => {
    dialogFixture();
    // A second composer with a pending debounce when dispose runs.
    const pending = document.createElement("div");
    pending.setAttribute("contenteditable", "true");
    document.getElementById("dialog")?.appendChild(pending);

    const controller = startGuard();
    const composer = composerEl();
    const publish = publishEl();

    setTextAndInput(composer, HARMFUL);
    await settle(320);
    expect(bannerEl()).not.toBeNull();
    expect(publish.hasAttribute("data-tathabbut-guard-paused")).toBe(true);

    const clearSpy = vi.spyOn(window, "clearTimeout");
    setTextAndInput(pending, HARMFUL);
    controller.dispose();
    guard = undefined;

    expect(clearSpy).toHaveBeenCalled();
    expect(document.querySelectorAll(".tathabbut-composer-guard").length).toBe(0);
    expect(document.querySelectorAll("[data-tathabbut-guard-paused]").length).toBe(0);
    expect(publish.classList.contains("tathabbut-guard-paused")).toBe(false);

    // The pending debounce was cancelled: no banner appears later.
    await settle(320);
    expect(bannerEl()).toBeNull();

    // Document listeners are gone: new input, Enter, and publish clicks pass.
    const clicks = publishClickCount();
    setTextAndInput(composer, HARMFUL_OTHER);
    await settle(320);
    expect(bannerEl()).toBeNull();
    const enter = new KeyboardEvent("keydown", { key: "Enter", bubbles: true, cancelable: true });
    composer.dispatchEvent(enter);
    expect(enter.defaultPrevented).toBe(false);
    publish.click();
    expect(clicks.count).toBe(1);

    // Idempotent teardown.
    expect(() => controller.dispose()).not.toThrow();
  });
});

describe("content script composer guard wiring", () => {
  const SETTINGS_KEY = "tathabbutSettings";
  let storedSettings: unknown;
  let changeListeners: Array<(changes: Record<string, unknown>, area: string) => void>;
  let activeContent: { dispose(): void } | undefined;

  function installContentChromeStub(): void {
    changeListeners = [];
    const sync = {
      get: vi.fn(async (keys: unknown) => {
        if (typeof keys === "string" && keys === SETTINGS_KEY) return { [SETTINGS_KEY]: storedSettings };
        return {};
      })
    };
    const local = {
      get: vi.fn(async (keys: unknown) => {
        const names = typeof keys === "string" ? [keys] : (Array.isArray(keys) ? keys as string[] : []);
        const out: Record<string, unknown> = {};
        for (const name of names) {
          if (name === DEBUG_FLAG_KEY) out[name] = false;
        }
        return out;
      }),
      set: vi.fn(async () => undefined)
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

  function fireSettingsChange(): void {
    for (const listener of [...changeListeners]) listener({ [SETTINGS_KEY]: {} }, "sync");
  }

  beforeEach(() => {
    storedSettings = freshSettings();
    installContentChromeStub();
  });

  afterEach(() => {
    activeContent?.dispose();
    activeContent = undefined;
    changeListeners = [];
  });

  it("mounts the guard in content.ts, refreshes on settings changes, and tears down on dispose", async () => {
    dialogFixture();
    vi.resetModules();
    const content = await import("./content");
    activeContent = content;
    await settle(30);

    setTextAndInput(composerEl(), HARMFUL);
    await settle(320);
    expect(bannerEl()).not.toBeNull();
    expect(publishEl().hasAttribute("data-tathabbut-guard-paused")).toBe(true);

    // A settings update turning the guard off clears the banner immediately.
    storedSettings = freshSettings({ composerGuard: false });
    fireSettingsChange();
    await settle(40);
    expect(bannerEl()).toBeNull();
    expect(publishEl().hasAttribute("data-tathabbut-guard-paused")).toBe(false);

    // Dispose tears down the guard's document listeners as well.
    content.dispose();
    activeContent = undefined;
    expect(document.querySelectorAll(".tathabbut-composer-guard").length).toBe(0);
    setTextAndInput(composerEl(), HARMFUL_OTHER);
    await settle(320);
    expect(bannerEl()).toBeNull();
  });
});

describe("Lexical paste replacement and Facebook submit buttons", () => {
  it("replaces contenteditable text via synthetic paste event with async DOM commit", async () => {
    const originalDataTransfer = (globalThis as unknown as { DataTransfer?: unknown }).DataTransfer;
    const originalClipboardEvent = (globalThis as unknown as { ClipboardEvent?: unknown }).ClipboardEvent;

    class MockDataTransfer {
      private data = new Map<string, string>();
      setData(type: string, value: string): void {
        this.data.set(type, value);
      }
      getData(type: string): string {
        return this.data.get(type) ?? "";
      }
    }
    class MockClipboardEvent extends Event {
      clipboardData: MockDataTransfer;
      constructor(type: string, init?: { bubbles?: boolean; cancelable?: boolean; clipboardData?: MockDataTransfer }) {
        super(type, init);
        this.clipboardData = init?.clipboardData ?? new MockDataTransfer();
      }
    }

    (globalThis as unknown as { DataTransfer: unknown }).DataTransfer = MockDataTransfer;
    (globalThis as unknown as { ClipboardEvent: unknown }).ClipboardEvent = MockClipboardEvent;

    try {
      dialogFixture();
      const composer = composerEl();
      let pastedText = "";
      composer.addEventListener("paste", (event) => {
        const clip = (event as unknown as MockClipboardEvent).clipboardData;
        pastedText = clip.getData("text/plain");
        // Simulate Lexical committing the DOM update asynchronously after paste.
        window.setTimeout(() => {
          composer.textContent = pastedText;
        }, 10);
      });

      startGuard();
      setTextAndInput(composer, HARMFUL);
      await settle(320);
      expect(bannerEl()).not.toBeNull();

      const replaceBtn = bannerEl()?.querySelector(".tathabbut-composer-guard-ajr") as HTMLButtonElement;
      replaceBtn.click();
      await settle(120);

      expect(pastedText).not.toBe("");
      expect(composer.textContent).toBe(pastedText);
      expect(bannerEl()).toBeNull();
    } finally {
      (globalThis as unknown as { DataTransfer?: unknown }).DataTransfer = originalDataTransfer;
      (globalThis as unknown as { ClipboardEvent?: unknown }).ClipboardEvent = originalClipboardEvent;
    }
  });

  it("matches Arabic Facebook comment submit buttons and #focused-state-composer-submit", async () => {
    const fixtures = [
      {
        name: 'aria-label="التعليق"',
        buttonHtml: '<div id="publish" role="button" aria-label="التعليق"></div>'
      },
      {
        name: 'aria-label="إرسال التعليق"',
        buttonHtml: '<div id="publish" role="button" aria-label="إرسال التعليق"></div>'
      },
      {
        name: "#focused-state-composer-submit",
        buttonHtml: '<div id="focused-state-composer-submit" role="button"></div>'
      }
    ];

    for (const fixture of fixtures) {
      document.body.innerHTML =
        '<div id="wrap">' +
        '<div id="composer" contenteditable="true" data-lexical-editor="true"></div>' +
        '<div role="button" aria-label="إضافة صورة"></div>' +
        fixture.buttonHtml +
        "</div>";
      guard?.dispose();
      guard = undefined;
      startGuard();

      const composer = document.getElementById("composer") as HTMLElement;
      setTextAndInput(composer, HARMFUL);
      await settle(320);

      const paused = document.querySelector("[data-tathabbut-guard-paused]");
      expect(paused, fixture.name).not.toBeNull();
      expect(paused?.getAttribute("aria-label") === "إضافة صورة", fixture.name).toBe(false);
    }
  });
});
