import { classifyLocally, decidePolicy, type UserSettings } from "./policy";
import { nextAjrItem } from "./ajr";
import { fingerprintText, normalizeText } from "./text-engine";
import { t, type Language } from "./i18n";

// Pre-publish guard («وقفة قبل النشر»).
//
// A self-contained controller that watches Facebook's post/comment composers
// and, when the local classifier returns HIDE for the text being typed, shows
// a calm banner beside the composer and pauses the publish button until the
// user edits the text, replaces it with dhikr, or chooses "Post anyway".
//
// Everything here is local: no network calls, no storage writes, no text or
// author names ever logged. The banner is never inserted inside the
// contenteditable node, so Facebook cannot submit it as part of the post.

const DEBOUNCE_MS = 250;
const COPIED_NOTICE_MS = 3500;
const PULSE_MS = 650;

// Outermost-first editable hosts that Facebook uses for post/comment composers.
const EDITABLE_SELECTOR = [
  '[contenteditable="true"]',
  '[contenteditable=""]',
  '[role="textbox"][contenteditable]:not([contenteditable="false"])'
].join(", ");
const COMPOSER_SELECTOR = EDITABLE_SELECTOR + ", textarea";

const BANNER_CLASS = "tathabbut-composer-guard";
const BANNER_DATA_ATTR = "data-tathabbut-composer-guard";
const PAUSED_CLASS = "tathabbut-guard-paused";
const PAUSED_ATTR = "data-tathabbut-guard-paused";
const PULSE_CLASS = "tathabbut-composer-guard-pulse";

const PUBLISH_LABEL_RE = /(^|\s)(post|comment|reply|submit|send)(\s|$)|نشر|التعليق|تعليق|إرسال|ارسال|رد/i;
const NON_SUBMIT_LABEL_RE = /emoji|gif|photo|sticker|close|cancel|attach|upload|camera|video|avatar|إغلاق|اغلاق|إلغاء|الغاء|تعديل|حذف|ملصق|صورة|فيديو|إيموجي/i;
const CONTAINER_SELECTOR = '[role="dialog"], form';
const ASYNC_VERIFY_MS = 50;

export interface ComposerGuardDeps {
  /** Live settings object owned by the content script. */
  getSettings: () => UserSettings;
  /** Optional metadata-only logger (never receives composer text). */
  log?: (event: string, details?: Record<string, unknown>) => void;
}

export interface ComposerGuardController {
  /** Re-apply the guard after settings change; clears banners when disabled. */
  refresh(): void;
  /** Remove every listener, timer, banner, and paused publish button. */
  dispose(): void;
}

interface ComposerState {
  element: Element;
  banner: HTMLElement | null;
  fallbackEl: HTMLElement | null;
  pausedButton: HTMLElement | null;
  guarded: boolean;
  language: Language | null;
  fallbackTimer: number | undefined;
  pulseTimer: number | undefined;
}

export function createComposerGuard(deps: ComposerGuardDeps): ComposerGuardController {
  let disposed = false;
  const states = new Map<Element, ComposerState>();
  const debounceTimers = new Map<Element, number>();
  const pausedButtons = new Set<HTMLElement>();
  // "Post anyway" unlocks publishing only for the exact text the user saw.
  const dismissedFingerprints = new WeakMap<Element, string>();

  function log(event: string, details?: Record<string, unknown>): void {
    try {
      deps.log?.(event, details);
    } catch {
      // Diagnostics must never affect the guard.
    }
  }

  function isOwnElement(element: Element): boolean {
    let node: Element | null = element;
    while (node) {
      if (node.hasAttribute(BANNER_DATA_ATTR)) return true;
      for (const name of Array.from(node.classList)) {
        // The paused marker is applied to the page's own publish button, so it
        // must not make that button look like a Tathabbut-owned element.
        if (name !== PAUSED_CLASS && name.startsWith("tathabbut-")) return true;
      }
      node = node.parentElement;
    }
    return false;
  }

  function isSearchElement(element: Element): boolean {
    if (element.matches('input[type="search"]')) return true;
    if (element.closest('[role="search"]')) return true;
    let node: Element | null = element;
    while (node) {
      const label = node.getAttribute("aria-label");
      if (label) {
        if (label.toLowerCase().includes("search") || label.includes("بحث")) return true;
      }
      node = node.parentElement;
    }
    return false;
  }

  function isUsableComposer(element: Element): boolean {
    if (element instanceof HTMLTextAreaElement) {
      if (element.disabled || element.readOnly) return false;
    } else if (!element.matches(COMPOSER_SELECTOR)) {
      return false;
    }
    if (isOwnElement(element)) return false;
    if (isSearchElement(element)) return false;
    return true;
  }

  function composerFromTarget(target: EventTarget | null): Element | null {
    if (!(target instanceof Element)) return null;
    if (target instanceof HTMLTextAreaElement) {
      return isUsableComposer(target) ? target : null;
    }
    const editable = target.closest(EDITABLE_SELECTOR);
    if (!editable) return null;
    // Collapse nested editing hosts to the outermost one so a composer is
    // never guarded twice and the banner is inserted outside the whole host.
    let host: Element = editable;
    let outer = host.parentElement?.closest(EDITABLE_SELECTOR) ?? null;
    while (outer) {
      host = outer;
      outer = host.parentElement?.closest(EDITABLE_SELECTOR) ?? null;
    }
    return isUsableComposer(host) ? host : null;
  }

  function readComposerText(element: Element): string {
    if (element instanceof HTMLTextAreaElement) return element.value ?? "";
    return element.textContent ?? "";
  }

  function findSubmitContainer(composer: Element): Element | null {
    const dialogOrForm = composer.closest(CONTAINER_SELECTOR);
    if (dialogOrForm) return dialogOrForm;
    let wrapper: Element | null = composer.parentElement;
    for (let depth = 0; depth < 3 && wrapper?.parentElement; depth += 1) {
      wrapper = wrapper.parentElement;
    }
    return wrapper;
  }

  function findPublishButton(composer: Element): HTMLElement | null {
    const container = findSubmitContainer(composer);
    if (!container) return null;
    const composerSubmit = container.querySelector('#focused-state-composer-submit, [id*="composer-submit" i]');
    if (composerSubmit instanceof HTMLElement && !isOwnElement(composerSubmit)) return composerSubmit;
    const submit = container.querySelector('button[type="submit"]');
    if (submit instanceof HTMLElement && !isOwnElement(submit)) return submit;
    const candidates = container.querySelectorAll('[role="button"][aria-label]');
    for (const candidate of Array.from(candidates)) {
      if (!(candidate instanceof HTMLElement)) continue;
      if (isOwnElement(candidate)) continue;
      const label = normalizeText(candidate.getAttribute("aria-label") ?? "");
      const text = normalizeText(candidate.textContent ?? "");
      if (NON_SUBMIT_LABEL_RE.test(label)) continue;
      if (PUBLISH_LABEL_RE.test(label) || PUBLISH_LABEL_RE.test(text)) return candidate;
    }
    return null;
  }

  function unlockButton(button: HTMLElement): void {
    button.removeAttribute(PAUSED_ATTR);
    button.classList.remove(PAUSED_CLASS);
    pausedButtons.delete(button);
  }

  function syncPausedButton(state: ComposerState, next: HTMLElement | null): void {
    if (state.pausedButton && state.pausedButton !== next) {
      unlockButton(state.pausedButton);
      state.pausedButton = null;
    }
    if (next) {
      next.setAttribute(PAUSED_ATTR, "true");
      next.classList.add(PAUSED_CLASS);
      pausedButtons.add(next);
      state.pausedButton = next;
    }
  }

  function removeBanner(state: ComposerState): void {
    if (state.fallbackTimer !== undefined) {
      window.clearTimeout(state.fallbackTimer);
      state.fallbackTimer = undefined;
    }
    if (state.pulseTimer !== undefined) {
      window.clearTimeout(state.pulseTimer);
      state.pulseTimer = undefined;
    }
    state.banner?.remove();
    state.banner = null;
    state.fallbackEl = null;
    state.language = null;
  }

  function clearGuard(state: ComposerState): void {
    state.guarded = false;
    removeBanner(state);
    if (state.pausedButton) {
      unlockButton(state.pausedButton);
      state.pausedButton = null;
    }
  }

  function isInsideEditable(element: Element): boolean {
    return element.parentElement?.closest(EDITABLE_SELECTOR) != null;
  }

  function insertBanner(state: ComposerState, banner: HTMLElement): void {
    const composer = state.element;
    const container = composer.closest(CONTAINER_SELECTOR);
    if (composer.parentElement) {
      composer.insertAdjacentElement("afterend", banner);
    }
    if (!banner.isConnected || isInsideEditable(banner)) {
      banner.remove();
      if (container) container.appendChild(banner);
      else document.body.appendChild(banner);
    }
  }

  function createBanner(state: ComposerState, settings: UserSettings): void {
    const strings = t(settings.language);
    const composer = state.element;

    const banner = document.createElement("div");
    banner.className = BANNER_CLASS;
    banner.setAttribute(BANNER_DATA_ATTR, "true");
    banner.setAttribute("role", "status");
    banner.setAttribute("aria-live", "polite");
    banner.setAttribute("tabindex", "-1");
    banner.setAttribute("lang", settings.language === "ar" ? "ar" : "en");
    banner.setAttribute("dir", settings.language === "ar" ? "rtl" : "ltr");

    const message = document.createElement("span");
    message.className = "tathabbut-composer-guard-message";
    message.textContent = strings.composerGuardNotice;

    const actions = document.createElement("span");
    actions.className = "tathabbut-composer-guard-actions";

    const replaceButton = document.createElement("button");
    replaceButton.type = "button";
    replaceButton.className = "tathabbut-composer-guard-btn tathabbut-composer-guard-ajr";
    replaceButton.textContent = strings.composerGuardReplaceAjr;
    replaceButton.addEventListener("click", (event) => {
      event.preventDefault();
      event.stopPropagation();
      void replaceWithDhikr(composer, state);
    });

    const dismissButton = document.createElement("button");
    dismissButton.type = "button";
    dismissButton.className = "tathabbut-composer-guard-btn tathabbut-composer-guard-dismiss";
    dismissButton.textContent = strings.composerGuardPostAnyway;
    dismissButton.addEventListener("click", (event) => {
      event.preventDefault();
      event.stopPropagation();
      dismissComposer(composer);
    });

    const fallback = document.createElement("span");
    fallback.className = "tathabbut-composer-guard-fallback";
    fallback.hidden = true;

    actions.append(replaceButton, dismissButton);
    banner.append(message, actions, fallback);
    insertBanner(state, banner);

    state.banner = banner;
    state.fallbackEl = fallback;
    state.language = settings.language;
  }

  function ensureBanner(state: ComposerState, settings: UserSettings): void {
    if (!state.banner || !state.banner.isConnected || state.language !== settings.language) {
      removeBanner(state);
      createBanner(state, settings);
    }
  }

  function showGuard(state: ComposerState, settings: UserSettings): void {
    ensureBanner(state, settings);
    syncPausedButton(state, findPublishButton(state.element));
    state.guarded = true;
  }

  function pulseBanner(state: ComposerState): void {
    const banner = state.banner;
    if (!banner || !banner.isConnected) return;
    banner.classList.remove(PULSE_CLASS);
    // Restart the CSS animation even when the class was already applied.
    void banner.offsetWidth;
    banner.classList.add(PULSE_CLASS);
    if (state.pulseTimer !== undefined) window.clearTimeout(state.pulseTimer);
    state.pulseTimer = window.setTimeout(() => {
      state.pulseTimer = undefined;
      banner.classList.remove(PULSE_CLASS);
    }, PULSE_MS);
    try {
      banner.focus({ preventScroll: true });
    } catch {
      // Focus is best-effort; the pulse alone still draws attention.
    }
  }

  function cancelDebounce(element: Element): void {
    const timer = debounceTimers.get(element);
    if (timer !== undefined) {
      window.clearTimeout(timer);
      debounceTimers.delete(element);
    }
  }

  function scheduleEvaluate(element: Element): void {
    if (disposed) return;
    cancelDebounce(element);
    const timer = window.setTimeout(() => {
      debounceTimers.delete(element);
      if (disposed) return;
      evaluateComposer(element);
    }, DEBOUNCE_MS);
    debounceTimers.set(element, timer);
  }

  /**
   * Evaluate one composer and reflect the outcome in the DOM.
   * Returns true when the composer is guarded (harmful text, not dismissed).
   */
  function evaluateComposer(element: Element): boolean {
    if (disposed) return false;
    cancelDebounce(element);
    if (!element.isConnected || !isUsableComposer(element)) {
      const existing = states.get(element);
      if (existing) {
        clearGuard(existing);
        states.delete(element);
      }
      return false;
    }
    let state = states.get(element);
    if (!state) {
      state = {
        element,
        banner: null,
        fallbackEl: null,
        pausedButton: null,
        guarded: false,
        language: null,
        fallbackTimer: undefined,
        pulseTimer: undefined
      };
      states.set(element, state);
    }

    const current = deps.getSettings();
    const allowed = current.enabled !== false && current.composerGuard !== false;
    if (!allowed) {
      clearGuard(state);
      return false;
    }
    const text = readComposerText(element).trim();
    if (!text) {
      clearGuard(state);
      return false;
    }
    const fingerprint = fingerprintText(text);
    if (dismissedFingerprints.get(element) === fingerprint) {
      clearGuard(state);
      return false;
    }
    // 100% local: no queue, no network, no storage.
    const decision = decidePolicy(classifyLocally(text), current);
    if (decision.action !== "HIDE") {
      clearGuard(state);
      return false;
    }
    showGuard(state, current);
    return true;
  }

  function selectAllEditable(element: HTMLElement): void {
    element.focus();
    try {
      const selection = window.getSelection();
      if (selection) {
        const range = document.createRange();
        range.selectNodeContents(element);
        selection.removeAllRanges();
        selection.addRange(range);
      }
    } catch {
      // Selection is best-effort.
    }
    try {
      if (typeof document.execCommand === "function") {
        document.execCommand("selectAll", false);
      }
    } catch {
      // Best-effort; Range selection may still hold.
    }
  }

  function dispatchSyntheticPaste(element: HTMLElement, text: string): void {
    try {
      const DataTransferCtor = typeof DataTransfer === "function" ? DataTransfer : null;
      const ClipboardEventCtor = typeof ClipboardEvent === "function" ? ClipboardEvent : null;
      if (!DataTransferCtor || !ClipboardEventCtor) return;
      const clipboardData = new DataTransferCtor();
      clipboardData.setData("text/plain", text);
      const pasteEvent = new ClipboardEventCtor("paste", {
        bubbles: true,
        cancelable: true,
        clipboardData
      });
      element.dispatchEvent(pasteEvent);
    } catch {
      // Synthetic paste is unsupported or rejected; fallback runs next.
    }
  }

  function waitVerifyTick(): Promise<void> {
    return new Promise((resolve) => {
      window.setTimeout(resolve, ASYNC_VERIFY_MS);
    });
  }

  function attemptTextareaInsert(element: HTMLTextAreaElement, dhikr: string): void {
    element.focus();
    try {
      element.select();
    } catch {
      // Selection is best-effort.
    }
    element.value = dhikr;
    try {
      const event = typeof InputEvent === "function"
        ? new InputEvent("input", { bubbles: true, inputType: "insertText", data: dhikr })
        : new Event("input", { bubbles: true });
      element.dispatchEvent(event);
    } catch {
      element.dispatchEvent(new Event("input", { bubbles: true }));
    }
  }

  function attemptExecInsert(element: HTMLElement, dhikr: string): void {
    selectAllEditable(element);
    try {
      if (typeof document.execCommand === "function") {
        document.execCommand("insertText", false, dhikr);
      }
    } catch {
      // Facebook's editor rejected the synthetic insertion; caller copies instead.
    }
  }

  async function copyToClipboard(dhikr: string): Promise<void> {
    try {
      const clipboard = typeof navigator !== "undefined" ? navigator.clipboard : undefined;
      if (clipboard && typeof clipboard.writeText === "function") {
        await clipboard.writeText(dhikr);
      }
    } catch {
      // Clipboard permission can be denied; the banner still stays up.
    }
  }

  function showCopiedFallback(state: ComposerState, settings: UserSettings): void {
    const fallback = state.fallbackEl;
    if (!fallback || !state.banner?.isConnected) return;
    fallback.textContent = t(settings.language).composerGuardCopiedFallback;
    fallback.hidden = false;
    if (state.fallbackTimer !== undefined) window.clearTimeout(state.fallbackTimer);
    state.fallbackTimer = window.setTimeout(() => {
      state.fallbackTimer = undefined;
      if (state.fallbackEl) {
        state.fallbackEl.hidden = true;
        state.fallbackEl.textContent = "";
      }
    }, COPIED_NOTICE_MS);
  }

  async function replaceWithDhikr(element: Element, state: ComposerState): Promise<void> {
    if (disposed || !element.isConnected) return;
    const current = deps.getSettings();
    const dhikr = nextAjrItem().text;
    const isLanded = () => normalizeText(readComposerText(element)) === normalizeText(dhikr);

    if (element instanceof HTMLTextAreaElement) {
      attemptTextareaInsert(element, dhikr);
      if (disposed || !element.isConnected) return;
      if (isLanded()) {
        evaluateComposer(element);
        return;
      }
    } else if (element instanceof HTMLElement) {
      selectAllEditable(element);
      dispatchSyntheticPaste(element, dhikr);
      await waitVerifyTick();
      if (disposed || !element.isConnected) return;
      if (isLanded()) {
        evaluateComposer(element);
        return;
      }

      attemptExecInsert(element, dhikr);
      await waitVerifyTick();
      if (disposed || !element.isConnected) return;
      if (isLanded()) {
        evaluateComposer(element);
        return;
      }
    }

    await copyToClipboard(dhikr);
    if (disposed || !element.isConnected) return;
    showCopiedFallback(state, current);
  }

  function dismissComposer(element: Element): void {
    if (disposed) return;
    const composer = isUsableComposer(element) ? element : (composerFromTarget(element) ?? element);
    const text = readComposerText(composer).trim();
    if (text) dismissedFingerprints.set(composer, fingerprintText(text));
    const state = states.get(composer);
    if (state) clearGuard(state);
  }

  function handleInput(event: Event): void {
    if (disposed) return;
    const composer = composerFromTarget(event.target);
    if (!composer) return;
    scheduleEvaluate(composer);
  }

  function handleFocusIn(event: Event): void {
    if (disposed) return;
    const composer = composerFromTarget(event.target);
    if (!composer) return;
    scheduleEvaluate(composer);
  }

  function handleKeyDown(event: KeyboardEvent): void {
    if (disposed) return;
    if (event.key !== "Enter") return;
    if (event.shiftKey || event.ctrlKey || event.metaKey || event.altKey) return;
    if (event.isComposing) return;
    const composer = composerFromTarget(event.target);
    if (!composer) return;
    // Re-check synchronously: text may have changed inside the debounce window.
    if (!evaluateComposer(composer)) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    event.stopPropagation();
    const state = states.get(composer);
    if (state) pulseBanner(state);
    log("composer-guard:enter-blocked");
  }

  function handleClick(event: MouseEvent): void {
    if (disposed) return;
    const target = event.target;
    if (!(target instanceof Node)) return;
    // Composer text can be set programmatically or edited inside the debounce
    // window, so a publish click is always re-checked synchronously.
    const candidates: Element[] = [];
    for (const [composer, state] of Array.from(states)) {
      if (!state.guarded || !composer.isConnected) continue;
      const button = findPublishButton(composer);
      if (button && button.contains(target)) candidates.push(composer);
    }
    if (candidates.length === 0 && target instanceof Element) {
      const button = target.closest('button[type="submit"], [role="button"][aria-label]');
      if (button instanceof HTMLElement) {
        const label = normalizeText(button.getAttribute("aria-label") ?? "");
        const text = normalizeText(button.textContent ?? "");
        const looksLikePublish = button.matches('button[type="submit"]') ||
          PUBLISH_LABEL_RE.test(label) || PUBLISH_LABEL_RE.test(text);
        const container = button.closest(CONTAINER_SELECTOR);
        if (looksLikePublish && container) {
          container.querySelectorAll(COMPOSER_SELECTOR).forEach((composer) => {
            if (isUsableComposer(composer) && findPublishButton(composer) === button) {
              candidates.push(composer);
            }
          });
        }
      }
    }
    for (const composer of candidates) {
      if (!evaluateComposer(composer)) continue;
      event.preventDefault();
      event.stopImmediatePropagation();
      event.stopPropagation();
      const state = states.get(composer);
      if (state) pulseBanner(state);
      log("composer-guard:click-blocked");
      return;
    }
  }

  function refresh(): void {
    if (disposed) return;
    const current = deps.getSettings();
    const allowed = current.enabled !== false && current.composerGuard !== false;
    if (!allowed) {
      for (const timer of debounceTimers.values()) window.clearTimeout(timer);
      debounceTimers.clear();
      for (const state of states.values()) clearGuard(state);
      return;
    }
    for (const [element, state] of Array.from(states)) {
      if (!element.isConnected) {
        clearGuard(state);
        states.delete(element);
        continue;
      }
      evaluateComposer(element);
    }
  }

  function dispose(): void {
    if (disposed) return;
    disposed = true;
    document.removeEventListener("input", handleInput, true);
    document.removeEventListener("focusin", handleFocusIn, true);
    document.removeEventListener("keydown", handleKeyDown, true);
    document.removeEventListener("click", handleClick, true);
    for (const timer of debounceTimers.values()) window.clearTimeout(timer);
    debounceTimers.clear();
    for (const state of states.values()) {
      clearGuard(state);
    }
    states.clear();
    for (const button of Array.from(pausedButtons)) unlockButton(button);
    document.querySelectorAll("." + BANNER_CLASS).forEach((banner) => banner.remove());
    document.querySelectorAll("[" + PAUSED_ATTR + "]").forEach((button) => {
      button.removeAttribute(PAUSED_ATTR);
      button.classList.remove(PAUSED_CLASS);
    });
    pausedButtons.clear();
  }

  document.addEventListener("input", handleInput, true);
  document.addEventListener("focusin", handleFocusIn, true);
  document.addEventListener("keydown", handleKeyDown, true);
  document.addEventListener("click", handleClick, true);

  return { refresh, dispose };
}
