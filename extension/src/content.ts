import { CATEGORIES, DEFAULT_SETTINGS, classifyLocally, decidePolicy, normalizeForRules, shouldHide, type Category, type Classification, type UserSettings } from "./policy";
import { matchCustomBlockedTerm, normalizeCustomBlockedTerms } from "./custom-terms";
import { DEBUG_FLAG_KEY, STATUS_KEY, type ContentStatus } from "./diagnostics";
import { pickLanguage, t } from "./i18n";
import { BoundedTaskQueue, fingerprintText, normalizeText } from "./text-engine";
import { isValidUuid, nextAjrItem, prefetchAjrPool } from "./ajr";
import { recordFeedback, type Verdict } from "./feedback";
import { classifyNoise } from "./noise";
import { DEFAULT_AXIS_SETTINGS, classifyAxis, decideAxisPolicy } from "./vulgarity-axis";

const ARTICLE_SELECTOR = '[role="article"]';
// Semantic fallback units cover common web comments and standalone text blocks
// when a site does not expose role="article". Keep this list conservative.
const COMMENT_SELECTOR = '[role="comment"], [data-testid="comment" i], [data-testid^="comment-" i], .comment';
const STANDALONE_TEXT_SELECTOR = 'p, blockquote, li';
const CONTENT_UNIT_SELECTOR = ARTICLE_SELECTOR + ", " + COMMENT_SELECTOR + ", " + STANDALONE_TEXT_SELECTOR;
// Facebook's current mobile/SSR feed renders text inside
// [data-mcomponent="ServerTextArea"] components. The shared layout classes
// (.m, .bg-s3) and the MContainer wrappers around a post are NOT sufficient
// evidence of a post: author, reactions, and comments are separate siblings.
// This fallback starts at the text component and descends to the smallest
// block that carries the text, so it never selects the vscroller/screen/feed.
const SERVER_TEXT_SELECTOR = '[data-mcomponent="ServerTextArea"]';
// Deliberately NOT covered, pending live-DOM measurement (see
// docs/MANUAL_TEST.md, "DOM surface measurement"): overlay reel comments,
// stories, search-result snippets, notifications, Messenger bubbles, profile
// bios, and text carried only in aria-label/alt/title. Their shapes here are
// guesses - likely bare div[dir="auto"]/span with no unit ancestor, or
// role="button" cards - and widening selectors on a guess risks hiding
// interface chrome or whole cards. Capture each surface's real structure
// first, then add the narrowest selector the capture proves. Shadow DOM,
// iframes and messenger.com are likewise out of scope until measured.
// Text inside controls, editable fields, or hidden/virtualized regions is not
// feed content. Anchors are deliberately NOT suppressed: Facebook often makes
// real content navigable, and benign author names simply classify as shown.
// Kept as (reason, selector) pairs so discovery diagnostics can say WHY a
// candidate was rejected without logging its text.
const SUPPRESSED_CONTEXTS: ReadonlyArray<readonly [string, string]> = [
  ["button", "button"],
  ["role-button", '[role="button"]'],
  ["editable", '[contenteditable]:not([contenteditable="false"])'],
  ["role-navigation", '[role="navigation"]'],
  ["role-banner", '[role="banner"]'],
  // Application chrome, not feed content: a standalone p/li inside a menu,
  // listbox, tab strip or toolbar is a control label, and hiding it would
  // break the interface around the post.
  ["role-menu", '[role="menu"]'],
  ["role-listbox", '[role="listbox"]'],
  ["role-tablist", '[role="tablist"]'],
  ["role-toolbar", '[role="toolbar"]'],
  ["hidden-attribute", "[hidden]"],
  ["aria-hidden", '[aria-hidden="true"]']
];
// A composer is where the user types. What it holds is a draft, not a post, so
// it is never classified, hidden, blurred, marked or replaced - not while it has
// focus, not after it loses it, and not through an ancestor that would take it
// with it. This is a hard rule rather than a heuristic: the cost of getting it
// wrong is the user's own words disappearing while they type them.
const COMPOSER_SELECTOR =
  'textarea, input:not([type="hidden"]):not([type="button"]):not([type="submit"]), [contenteditable]:not([contenteditable="false"]), [role="textbox"], [role="combobox"]';

function isComposer(element: Element): boolean {
  return element.matches(COMPOSER_SELECTOR) || element.closest(COMPOSER_SELECTOR) !== null;
}

// True when hiding this element would hide a composer: either the element is
// one, sits inside one, or contains one. The last case is what hid a draft
// before: the block was picked as the hide target and the composer went with it.
function wouldHideComposer(element: Element): boolean {
  return isComposer(element) || element.querySelector(COMPOSER_SELECTOR) !== null;
}

const HIDDEN_CLASS = "tathabbut-hidden";
// A second, aria-hidden render of text that is already hidden through its
// visible twin. Collapsed without controls; see hideSameTextCopies().
const HIDDEN_COPY_CLASS = "tathabbut-hidden-copy";
const MAX_TEXT_LENGTH = 4000;
const MAX_QUEUED_ITEMS = 200;
let settings: UserSettings = { ...DEFAULT_SETTINGS, enabledCategories: [...DEFAULT_SETTINGS.enabledCategories] };
let settingsVersion = 0;
// Nothing is classified until the first settings read settles. The observer
// starts immediately, but evaluating against the built-in defaults first
// would briefly hide content for a reader who turned filtering off (or set
// a gentler threshold). The first loadSettings() scan picks up everything
// already on the page once the real settings are known; a failed first read
// opens the gate on the defaults, which is the documented fallback.
let settingsReady = false;
// A settings read can overlap a later storage.onChanged event. Only the newest
// load may apply its response; older reads are discarded at each await boundary.
let settingsLoadSeq = 0;
// Set by dispose() to make a torn-down instance inert: a re-created content
// script instance must not let the previous one keep observing or mutating the page.
let disposed = false;

interface ItemState {
  fingerprint: string;
  settingsVersion: number;
}
const itemStates = new WeakMap<Element, ItemState>();
// Unit evaluated -> element actually hidden. Usually identical; differs
// when a match is isolated to one child block (see narrowTarget).
const hiddenTarget = new WeakMap<Element, Element>();
// Reverse mapping lets reveal controls and settings refreshes clean up the
// exact owner/target pair, including when the target is a narrowed child.
const hiddenOwner = new WeakMap<Element, Element>();
interface ManualRevealState {
  fingerprint: string;
  settingsVersion: number;
}
// A user reveal survives incidental mutations outside the actual hidden target.
// It expires when that target's text or the current settings version changes.
const manualReveals = new WeakMap<Element, ManualRevealState>();
// A narrowed hide can put the user's reveal on a child while the evaluated
// owner is its parent. This reverse lookup lets an ALLOW result clear the
// stale child reveal even after the hiddenTarget mapping is gone.
const manualRevealTargets = new WeakMap<Element, Element>();
// The last text fingerprint counted for this target's Ajr view. The DOM marker
// is diagnostic only; this WeakMap is the double-count guard across reveals.
const ajrCountedFingerprints = new WeakMap<Element, string>();

// Block containers stable enough to carry a hide control. Inline elements
// (span, a, …) are excluded: collapsing them is unreliable and a reveal
// button inside running text corrupts readability.
const CONTAINER_TAGS = new Set(["div", "p", "li", "blockquote", "section", "article"]);
const queue = new BoundedTaskQueue(2, MAX_QUEUED_ITEMS);
// Queue saturation drops the overflow element's classification. Coalesce one
// short retry scan so those items are reconsidered once capacity frees up,
// without waiting for another mutation or settings change. The attempt cap
// stops a permanently saturated page from scheduling forever.
const QUEUE_RETRY_DELAY_MS = 250;
const MAX_QUEUE_RETRIES = 10;
let queueRetryTimer: number | undefined;
let queueRetryAttempts = 0;

// Which discovery path produced a unit. Diagnostics only; never affects
// classification or hiding.
type UnitSource = "desktop" | "ssr";
const unitSource = new WeakMap<Element, UnitSource>();

// Counts metadata only: no post text, names, or URLs. Collected per scan and
// per (throttled) mutation batch so the next live run can distinguish
// "selector/hydration found nothing" from "candidates were rejected" from
// "candidates were classified but no rule matched".
interface DiscoveryReport {
  areas: number;
  leaves: number;
  nativeTextLeaves: number;
  nativeTextNodes: number;
  f1Nodes: number;
  suppressed: Record<string, number>;
  insideExisting: number;
  desktopUnits: number;
  serverUnits: number;
  uniqueUnits: number;
  postUnits: number;
  commentUnits: number;
  replyUnits: number;
  unknownUnits: number;
  mixedSkipped: number;
  duplicateNested: number;
  duplicateCandidates: number;
}

function createDiscoveryReport(): DiscoveryReport {
  return {
    areas: 0,
    leaves: 0,
    nativeTextLeaves: 0,
    nativeTextNodes: 0,
    f1Nodes: 0,
    suppressed: {},
    insideExisting: 0,
    desktopUnits: 0,
    serverUnits: 0,
    uniqueUnits: 0,
    postUnits: 0,
    commentUnits: 0,
    replyUnits: 0,
    unknownUnits: 0,
    mixedSkipped: 0,
    duplicateNested: 0,
    duplicateCandidates: 0
  };
}

function countSuppression(report: DiscoveryReport, reason: string): void {
  report.suppressed[reason] = (report.suppressed[reason] ?? 0) + 1;
}

// Writes go out only when the meaningful fields change (updatedAt alone
// does not count), plus forced writes at startup and after settings load.

interface RunStats {
  startedAt: number;
  settingsOk: boolean;
  articlesFound: number;
  evaluated: number;
  classified: number;
  shown: number;
  hidden: number;
  hideFailed: number;
  noRuleMatch: number;
  skipped: number;
  skippedUnchanged: number;
  skippedEmpty: number;
  skippedDisabled: number;
  skippedQueueFull: number;
  /** Comments hidden as noise (a long repeated token), counted apart from abuse. */
  noiseHidden: number;
  /** Second-axis reviews; review-only, never hidden. */
  axisReviews: number;
  axisLabels: string;
  lastReason: string;
}

const stats: RunStats = {
  startedAt: Date.now(),
  settingsOk: true,
  articlesFound: 0,
  evaluated: 0,
  classified: 0,
  shown: 0,
  hidden: 0,
  hideFailed: 0,
  noRuleMatch: 0,
  skipped: 0,
  skippedUnchanged: 0,
  skippedEmpty: 0,
  skippedDisabled: 0,
  skippedQueueFull: 0,
  noiseHidden: 0,
  axisReviews: 0,
  axisLabels: "",
  lastReason: "starting"
};

const STATUS_MIN_INTERVAL_MS = 1000;

let lastStatusKey = "";
let lastStatusWrite = 0;
let statusTrailingTimer: number | undefined;

function currentStatus(): ContentStatus {
  return {
    startedAt: stats.startedAt,
    settingsOk: stats.settingsOk,
    enabled: settings.enabled,
    threshold: settings.threshold,
    categories: settings.enabledCategories.length,
    articlesFound: stats.articlesFound,
    evaluated: stats.evaluated,
    classified: stats.classified,
    hidden: stats.hidden,
    hideFailed: stats.hideFailed,
    noRuleMatch: stats.noRuleMatch,
    skipped: stats.skipped,
    skippedUnchanged: stats.skippedUnchanged,
    skippedEmpty: stats.skippedEmpty,
    skippedDisabled: stats.skippedDisabled,
    skippedQueueFull: stats.skippedQueueFull,
    noiseHidden: stats.noiseHidden,
    axisReviews: stats.axisReviews,
    axisLabels: stats.axisLabels,
    lastReason: stats.lastReason,
    origin: window.location.hostname,
    updatedAt: Date.now()
  };
}

// Best-effort, device-local snapshot for the popup status panel.
// Metadata only: counters, settings state, and outcome reasons.
// Never post text, names, or URLs. No network involved.
async function persistStatus(force: boolean): Promise<void> {
  if (disposed) {
    lifecycleGuard("persistStatus");
    return;
  }
  try {
    const snapshot = currentStatus();
    const { updatedAt, ...stable } = snapshot;
    void updatedAt;
    const key = JSON.stringify(stable);
    const now = Date.now();
    if (!force) {
      if (key === lastStatusKey) return;
      const waitMs = STATUS_MIN_INTERVAL_MS - (now - lastStatusWrite);
      if (waitMs > 0) {
        // Trailing write: without it the last burst of counters in a quiet
        // tab is dropped by the throttle and the popup shows stale numbers
        // indefinitely. One coalesced timer re-reads the counters when the
        // interval expires, so it always carries the latest values.
        if (statusTrailingTimer === undefined) {
          statusTrailingTimer = window.setTimeout(() => {
            statusTrailingTimer = undefined;
            void persistStatus(false);
          }, waitMs);
        }
        return;
      }
    }
    if (statusTrailingTimer !== undefined) {
      window.clearTimeout(statusTrailingTimer);
      statusTrailingTimer = undefined;
    }
    lastStatusKey = key;
    lastStatusWrite = now;
    await chrome.storage.local.set({ [STATUS_KEY]: snapshot });
  } catch {
    // Diagnostics must never break filtering.
  }
}

const DEBUG_PREFIX = "[Tathabbut debug]";
let debugEnabled = readLocalDebugFlag();
const candidateIds = new WeakMap<Element, string>();
let nextCandidateId = 1;
const lastEmptyExtractionReport = new WeakMap<Element, boolean>();
const lastCandidateSkip = new WeakMap<Element, string>();

function diagnosticCandidateId(element: Element): string | undefined {
  if (!debugEnabled) return undefined;
  let id = candidateIds.get(element);
  if (id === undefined) {
    id = `c${nextCandidateId++}`;
    candidateIds.set(element, id);
  }
  return id;
}

function debugCandidateSkip(element: Element, signature: string, details: Record<string, unknown>): void {
  if (!debugEnabled || lastCandidateSkip.get(element) === signature) return;
  lastCandidateSkip.set(element, signature);
  debugLog("skip", details);
}

function readLocalDebugFlag(): boolean {
  try {
    return window.localStorage?.getItem("tathabbutDebug") === "1";
  } catch {
    return false;
  }
}

// Gated, metadata-only diagnostics. Never logs post text, author names,
// URLs, page content, or text-derived identifiers: only bounded metadata,
// ephemeral candidate IDs, classification outcomes, and skip reasons.
function debugLog(event: string, details?: Record<string, unknown>): void {
  if (!debugEnabled) return;
  try {
    if (details === undefined) console.info(DEBUG_PREFIX + " " + event);
    else console.info(DEBUG_PREFIX + " " + event, details);
  } catch {
    // Local diagnostics must never interrupt classification or DOM updates.
  }
}

// Development-only lifecycle diagnostics. Disabled by default, independent of
// filtering and of the existing [Tathabbut debug] channel. Enable it from the
// page Console with localStorage.setItem("tathabbutLifecycleDebug", "1") and
// reload; disable with localStorage.removeItem(...). It logs only lifecycle
// events (init, observer/listener setup and teardown, pagehide persisted vs
// dispose, and guards that drop work after disposal) and never logs post text,
// author names, or URLs. It swallows its own errors so it cannot change
// extension behavior.
const LIFECYCLE_DEBUG_KEY = "tathabbutLifecycleDebug";
const LIFECYCLE_PREFIX = "[Tathabbut:Lifecycle]";

function lifecycleDiagnosticsEnabled(): boolean {
  try {
    return window.localStorage?.getItem(LIFECYCLE_DEBUG_KEY) === "1";
  } catch {
    return false;
  }
}

function lifecycleLog(event: string, details?: Record<string, unknown>): void {
  try {
    if (!lifecycleDiagnosticsEnabled()) return;
    if (details === undefined) console.info(LIFECYCLE_PREFIX + " " + event);
    else console.info(LIFECYCLE_PREFIX + " " + event, details);
  } catch {
    // Lifecycle diagnostics must never affect extension behavior.
  }
}

function lifecycleGuard(where: string): void {
  lifecycleLog("guard:reject", { where });
}

// Aggregated outcome counters (never text). Throttled so a burst of results
// cannot flood the console.
let lastProgressReportAt = 0;
let progressTimer: number | undefined;

function reportProgress(force = false): void {
  if (!debugEnabled) return;
  const now = Date.now();
  if (!force && now - lastProgressReportAt < 1000) {
    // Schedule a trailing summary so the final result of a burst is not lost.
    if (progressTimer === undefined && !disposed) {
      progressTimer = window.setTimeout(() => {
        progressTimer = undefined;
        reportProgress(true);
      }, 1000 - (now - lastProgressReportAt));
    }
    return;
  }
  lastProgressReportAt = now;
  debugLog("progress", {
    evaluated: stats.evaluated,
    classified: stats.classified,
    shown: stats.shown,
    hidden: stats.hidden,
    hideFailed: stats.hideFailed,
    noRuleMatch: stats.noRuleMatch,
    duplicates: stats.skippedUnchanged,
    lastReason: stats.lastReason
  });
}

// UI labels that are often rendered as sibling spans with no whitespace before
// the post body (for example "…idiot" + "See more"). They are controls, not
// post content, and concatenating them can destroy a word boundary that a rule
// depends on.
const UI_TEXT_LABELS = new Set([
  "see more", "see less", "see translation", "see original",
  "like", "comment", "share", "reply", "send",
  "عرض المزيد", "عرض أقل", "عرض الترجمة", "عرض النص الأصلي",
  "إعجاب", "تعليق", "مشاركة", "رد", "إرسال"
]);

function removeUiLabels(clone: Element): void {
  clone.querySelectorAll('button, [role="button"], span').forEach((element) => {
    if (UI_TEXT_LABELS.has(normalizeText(element.textContent ?? "").toLowerCase())) {
      element.remove();
    }
  });
}

const BLOCK_TEXT_SELECTOR =
  "div, p, li, section, article, blockquote, header, footer, main, aside, nav, " +
  "h1, h2, h3, h4, h5, h6, tr, td, th, br";

function separateBlockText(clone: Element): void {
  clone.querySelectorAll(BLOCK_TEXT_SELECTOR).forEach((block) => {
    if (block.tagName.toLowerCase() === "br") {
      block.replaceWith(" ");
      return;
    }
    block.before(" ");
    block.append(" ");
  });
}

export function readText(element: Element, isolateNestedText = false): string {
  // Do not mix the text of a post with separately represented comments.
  // Cloning also ensures extraction never mutates the live page DOM.
  const clone = element.cloneNode(true) as Element;
  clone.querySelectorAll(
    ARTICLE_SELECTOR + ", " + COMMENT_SELECTOR + ", " + COMPOSER_SELECTOR +
      ", .tathabbut-reveal, .tathabbut-notice, .tathabbut-feedback"
  )
    .forEach((nestedUnit) => nestedUnit.remove());
  // Text the reader cannot see must not decide a hide: aria-hidden and
  // hidden descendants (screen-reader duplicates, collapsed regions) and
  // inline display:none/visibility:hidden subtrees are dropped. Only inline
  // style is checked - a detached clone has no reliable computed style, and
  // class-based hiding is the suppressed-context check's job at discovery.
  // The root itself is exempt: an aria-hidden copy's own text is read through
  // here to match it against its visible twin (hideSameTextCopies).
  clone.querySelectorAll('[aria-hidden="true"], [hidden]').forEach((invisible) => invisible.remove());
  clone.querySelectorAll("[style]").forEach((styled) => {
    const style = (styled as HTMLElement).style;
    if (style !== undefined && (style.display === "none" || style.visibility === "hidden")) {
      styled.remove();
    }
  });
  if (isolateNestedText) {
    // An SSR leaf may contain a nested independent text region (a reply or a
    // duplicate render). The leaf's own text is the only safe classification
    // input; the nested region is discovered separately or intentionally
    // skipped when no safe boundary exists.
    clone.querySelectorAll(".native-text, " + SERVER_TEXT_SELECTOR)
      .forEach((nestedText) => nestedText.remove());
  }
  removeUiLabels(clone);
  if (element.matches(COMMENT_SELECTOR) && clone.querySelector('[dir="auto"]')) {
    const firstAuthorLink = clone.querySelector('a[role="link"]');
    if (firstAuthorLink && !firstAuthorLink.closest('[dir="auto"]')) {
      firstAuthorLink.remove();
    }
  }
  separateBlockText(clone);
  return normalizeText(clone.textContent ?? "").slice(0, MAX_TEXT_LENGTH);
}

function textForUnit(element: Element): string {
  return readText(
    element,
    unitSource.get(element) === "ssr" || element.matches(".native-text")
  );
}

// Facebook's mobile web renders a second, aria-hidden copy of a text run beside
// the visible one, and puts the accessible label on the interactive container
// instead. Discovery suppresses that copy as decorative, so hiding the visible
// twin left the same words readable next to the hide notice: on a phone the
// filter looked like it had done nothing. A hide now collapses the aria-hidden
// copies of the same text and reveal restores them.
//
// Only aria-hidden copies are collapsed. A visible sibling with the same words is
// a separate item that discovery evaluates on its own, and short Arabic phrases
// collide too easily to hide by text alone.
const hiddenCopies = new WeakMap<Element, Element[]>();
// One copy can be claimed by more than one hidden unit; it stays collapsed until
// the last claimant is revealed. The count lives on the copy itself, so a copy
// that leaves the page with its row takes its count with it instead of pinning a
// detached subtree in a module-level map.
const COPY_CLAIMS_ATTR = "data-tathabbut-copy-claims";
// The walk outward stops before it reaches a container that spans several items,
// so a copy in a neighbouring post is never taken for this one's.
const MAX_COPY_WALK_DEPTH = 8;
const MAX_COPY_WALK_LEAVES = 12;

function copyClaimsOf(copy: Element): number {
  const raw = copy.getAttribute(COPY_CLAIMS_ATTR);
  if (raw === null) return 0;
  const claims = Number.parseInt(raw, 10);
  return Number.isFinite(claims) && claims > 0 ? claims : 0;
}

function setCopyClaims(copy: Element, claims: number): void {
  if (claims > 0) {
    copy.setAttribute(COPY_CLAIMS_ATTR, String(claims));
    copy.classList.add(HIDDEN_COPY_CLASS);
    copy.setAttribute("data-tathabbut-copy", "true");
    return;
  }
  copy.removeAttribute(COPY_CLAIMS_ATTR);
  copy.classList.remove(HIDDEN_COPY_CLASS);
  copy.removeAttribute("data-tathabbut-copy");
}

function ariaHiddenCopyAreas(target: Element, text: string): Element[] {
  const areas: Element[] = [];
  let node: Element | null = target.parentElement;
  for (let depth = 0; node !== null && depth < MAX_COPY_WALK_DEPTH; depth += 1) {
    const leaves = Array.from(node.querySelectorAll(".native-text, " + SERVER_TEXT_SELECTOR));
    if (leaves.length > MAX_COPY_WALK_LEAVES) break;
    for (const leaf of leaves) {
      if (leaf.contains(target) || target.contains(leaf)) continue;
      if (leaf.closest('[aria-hidden="true"]') === null) continue;
      // A copy inside another hidden unit is already collapsed by that unit's
      // own presentation; tagging it here would make that unit's reveal control
      // unreachable.
      if (leaf.closest("." + HIDDEN_CLASS) !== null) continue;
      if (readText(leaf, true) !== text) continue;
      const area = leaf.closest(SERVER_TEXT_SELECTOR) ?? leaf;
      if (!areas.includes(area)) areas.push(area);
    }
    if (areas.length > 0) break;
    node = node.parentElement;
  }
  return areas;
}

function hideSameTextCopies(owner: Element, target: Element): void {
  // A narrowed child of an SSR unit carries no unitSource entry of its own;
  // the owning ServerTextArea leaf is the SSR unit whose copy should collapse.
  if (unitSource.get(target) !== "ssr" && unitSource.get(owner) !== "ssr") return;
  // A repeated hide for the same unit releases its earlier claim first. One
  // target stores one copy list, so stacking a second claim would leave the
  // copies collapsed after a single reveal.
  releaseCopies(target);
  const text = textForUnit(target);
  if (text === "") return;
  const areas = ariaHiddenCopyAreas(target, text);
  if (areas.length === 0) return;
  for (const area of areas) setCopyClaims(area, copyClaimsOf(area) + 1);
  hiddenCopies.set(target, areas);
}

function releaseCopies(target: Element): void {
  const copies = hiddenCopies.get(target);
  if (copies === undefined) return;
  hiddenCopies.delete(target);
  for (const copy of copies) setCopyClaims(copy, copyClaimsOf(copy) - 1);
}

function hasStandaloneTextDescendant(element: Element): boolean {
  for (const descendant of Array.from(element.querySelectorAll(STANDALONE_TEXT_SELECTOR))) {
    if (descendant.closest(ARTICLE_SELECTOR + ", " + COMMENT_SELECTOR) === null) return true;
  }
  return false;
}

function isStandaloneTextBlock(element: Element): boolean {
  return element.matches(STANDALONE_TEXT_SELECTOR) &&
    !element.closest(ARTICLE_SELECTOR) &&
    !element.closest(COMMENT_SELECTOR) &&
    // A standalone parent (li/blockquote) that contains a standalone child
    // (p/blockquote/li) is not its own unit: the deepest block isolates the
    // harmful text and never sweeps a clean sibling sub-list into a hide.
    !hasStandaloneTextDescendant(element);
}

function suppressionReason(element: Element): string | null {
  for (const [reason, selector] of SUPPRESSED_CONTEXTS) {
    if (element.closest(selector) !== null) return reason;
  }
  return null;
}

function isSuppressedTextContext(element: Element): boolean {
  return suppressionReason(element) !== null;
}

// Text carried directly by the element (its own text nodes and inline
// descendants), excluding nested block children. If this is non-empty the
// element is a leaf: its own text lives inline (e.g. native-text > span.f1).
function inlineTextOf(element: Element): string {
  let out = "";
  for (const node of Array.from(element.childNodes)) {
    if (node.nodeType === Node.TEXT_NODE) {
      out += node.textContent ?? "";
    } else if (node instanceof Element && !CONTAINER_TAGS.has(node.tagName.toLowerCase())) {
      out += node.textContent ?? "";
    }
  }
  return normalizeText(out);
}

// Descend through pure block wrappers to the smallest text-bearing blocks.
// - A wrapper whose text is entirely inside one block child is descended.
// - A block holding its own inline text is a leaf.
// - Several text-bearing block children (e.g. a comments region) are split so
//   one offensive item cannot hide its siblings.
function isIndependentTextRegion(element: Element): boolean {
  return element.matches(".native-text") || element.matches(SERVER_TEXT_SELECTOR);
}

function leafServerTextBlocks(root: Element, report?: DiscoveryReport): Element[] {
  const leaves: Element[] = [];
  const visit = (element: Element): void => {
    const text = normalizeText(element.textContent ?? "");
    if (text === "") return;
    const blockChildren = Array.from(element.children).filter(
      (child): child is HTMLElement =>
        child instanceof HTMLElement &&
        CONTAINER_TAGS.has(child.tagName.toLowerCase()) &&
        !child.matches(".tathabbut-reveal, .tathabbut-notice, .tathabbut-feedback, .tathabbut-hidden-text") &&
        normalizeText(child.textContent ?? "") !== ""
    );
    const ownInline = inlineTextOf(element);
    const nestedRegions = blockChildren.filter(isIndependentTextRegion);
    if (ownInline !== "" && nestedRegions.length > 0) {
      // Compare the isolated text (nested regions and UI labels removed) so a
      // duplicate that carries an extra See more control still counts once.
      const ownText = readText(element, true);
      const nestedText = nestedRegions.map((child) => readText(child, true));
      if (ownText !== "" && nestedText.every((candidate) => candidate === ownText)) {
        // The parent and its child render the same text. Keep one target and
        // let readText(isolateNestedText) exclude the duplicate child.
        if (report !== undefined) report.duplicateNested += 1;
        leaves.push(element);
        return;
      }
      // The element mixes its own inline text with a different independent
      // region (for example a comment and a nested reply). Hiding the parent
      // would hide the nested region too, so process only the nested region.
      if (report !== undefined) report.mixedSkipped += 1;
      for (const child of blockChildren) leaves.push(...leafServerTextBlocks(child, report));
      return;
    }
    if (blockChildren.length === 0 || ownInline !== "") {
      leaves.push(element);
      return;
    }
    for (const child of blockChildren) visit(child);
  };
  visit(root);
  return leaves;
}

function discoverServerTextRegions(root: ParentNode, report?: DiscoveryReport): Element[] {
  const regions = new Set<Element>();
  const areas: Element[] = [];
  // querySelectorAll excludes the root itself, so include a root that is a text
  // component (dynamic insertion hands us the inserted node directly).
  if (root instanceof Element && root.matches(SERVER_TEXT_SELECTOR)) areas.push(root);
  root.querySelectorAll(SERVER_TEXT_SELECTOR).forEach((area) => areas.push(area));
  for (const area of areas) {
    if (report !== undefined) {
      report.areas += 1;
      report.nativeTextNodes += area.querySelectorAll(".native-text").length;
      report.f1Nodes += area.querySelectorAll("span.f1").length;
    }
    const areaReason = suppressionReason(area);
    if (areaReason !== null) {
      if (report !== undefined) countSuppression(report, areaReason);
      continue;
    }
    for (const leaf of leafServerTextBlocks(area, report)) {
      if (report !== undefined) {
        report.leaves += 1;
        // The live mobile post body shape: .native-text > span.f1 (plus siblings).
        if (leaf.matches(".native-text") || leaf.querySelector(":scope > span.f1") !== null) {
          report.nativeTextLeaves += 1;
        }
      }
      const leafReason = suppressionReason(leaf);
      if (leafReason !== null) {
        if (report !== undefined) countSuppression(report, "leaf:" + leafReason);
        continue;
      }
      if (regions.has(leaf)) {
        if (report !== undefined) report.duplicateCandidates += 1;
      } else {
        regions.add(leaf);
      }
    }
  }
  return Array.from(regions);
}

function isWithinExistingUnit(element: Element): boolean {
  if (element.closest(ARTICLE_SELECTOR + ", " + COMMENT_SELECTOR)) return true;
  const standalone = element.closest(STANDALONE_TEXT_SELECTOR);
  return standalone !== null && isStandaloneTextBlock(standalone);
}

type UnitKind = "post" | "comment" | "reply" | "unknown";

function unitKind(element: Element): UnitKind {
  const comment = element.closest(COMMENT_SELECTOR);
  if (comment !== null) {
    const parentComment = comment.parentElement?.closest(COMMENT_SELECTOR) ?? null;
    return parentComment === null ? "comment" : "reply";
  }
  if (element.closest(ARTICLE_SELECTOR) !== null) return "post";
  return "unknown";
}

function countUnitKind(report: DiscoveryReport, kind: UnitKind): void {
  if (kind === "post") report.postUnits += 1;
  else if (kind === "comment") report.commentUnits += 1;
  else if (kind === "reply") report.replyUnits += 1;
  else report.unknownUnits += 1;
}

function discoverUnits(root: ParentNode = document, report?: DiscoveryReport): Element[] {
  const found = new Set<Element>();
  const desktop = new Set<Element>();
  const addDesktopCandidate = (element: Element): void => {
    const reason = suppressionReason(element);
    if (reason !== null) {
      if (report !== undefined) countSuppression(report, reason);
      return;
    }
    desktop.add(element);
  };
  root.querySelectorAll(ARTICLE_SELECTOR + ", " + COMMENT_SELECTOR).forEach(addDesktopCandidate);
  root.querySelectorAll(STANDALONE_TEXT_SELECTOR).forEach((element) => {
    if (isStandaloneTextBlock(element)) addDesktopCandidate(element);
  });
  for (const element of desktop) {
    if (found.has(element)) {
      if (report !== undefined) report.duplicateCandidates += 1;
      continue;
    }
    found.add(element);
    unitSource.set(element, "desktop");
  }
  // Conventional desktop units keep ownership of any text nested inside them.
  for (const region of discoverServerTextRegions(root, report)) {
    if (isWithinExistingUnit(region)) {
      if (report !== undefined) report.insideExisting += 1;
      continue;
    }
    if (found.has(region)) {
      if (report !== undefined) report.duplicateCandidates += 1;
      continue;
    }
    found.add(region);
    unitSource.set(region, "ssr");
    if (report !== undefined) report.serverUnits += 1;
  }
  if (report !== undefined) {
    report.desktopUnits += desktop.size;
    report.uniqueUnits = found.size;
    for (const element of found) countUnitKind(report, unitKind(element));
  }
  return Array.from(found);
}

function contentUnitFor(node: Node): Element | null {
  const element = node instanceof Element ? node : node.parentElement;
  if (!element) return null;
  const closestUnit = element.closest(CONTENT_UNIT_SELECTOR);
  if (closestUnit) {
    if (closestUnit.matches(STANDALONE_TEXT_SELECTOR) && !isStandaloneTextBlock(closestUnit)) {
      const owner = closestUnit.closest(ARTICLE_SELECTOR + ", " + COMMENT_SELECTOR);
      if (owner !== null) {
        if (suppressionReason(owner) !== null) return null;
        unitSource.set(owner, "desktop");
      }
      return owner;
    }
    if (suppressionReason(closestUnit) !== null) return null;
    unitSource.set(closestUnit, "desktop");
    return closestUnit;
  }
  // SSR/mobile text components are not matched by CONTENT_UNIT_SELECTOR; map a
  // mutation inside one to the smallest block that owns the changed node.
  const serverArea = element.closest(SERVER_TEXT_SELECTOR);
  if (serverArea === null || isSuppressedTextContext(serverArea)) return null;
  const owners = leafServerTextBlocks(serverArea).filter(
    (leaf) => !isSuppressedTextContext(leaf) && (leaf === element || leaf.contains(element))
  );
  // Choose the deepest owning leaf so a mutation inside a nested reply does
  // not re-evaluate (and hide) its containing comment.
  const owner = owners.reduce<Element | undefined>(
    (deepest, leaf) => (deepest === undefined || leaf.contains(deepest) ? leaf : deepest),
    undefined
  );
  if (owner !== undefined) unitSource.set(owner, "ssr");
  return owner ?? null;
}

function unitsWithin(node: Node, report?: DiscoveryReport): Element[] {
  if (!(node instanceof Element)) return [];
  const found = discoverUnits(node, report);
  if (node.matches(ARTICLE_SELECTOR + ", " + COMMENT_SELECTOR) ||
      isStandaloneTextBlock(node)) {
    const reason = suppressionReason(node);
    if (reason !== null) {
      if (report !== undefined) countSuppression(report, reason);
    } else {
      found.unshift(node);
      unitSource.set(node, "desktop");
    }
  }
  return [...new Set(found)];
}

function normalizationFlags(text: string): Record<string, boolean> {
  return {
    nfkc: text.normalize("NFKC") !== text,
    arabicDiacriticsOrTatweel: /[\u064B-\u065F\u0670\u0640]/u.test(text),
    invisibleOrBidi: /[\u200B-\u200F\u202A-\u202E\u2060\uFEFF]/u.test(text),
    typographicApostrophe: /[\u2018\u2019\u02BC`´]/u.test(text),
    alefVariant: /[أإآٱ]/u.test(text),
    alefMaqsura: /ى/u.test(text),
    whitespaceNeedsNormalization: /^\s|\s$|\s{2,}/u.test(text)
  };
}

// The rules and the reader's own muted keywords run over the same extracted
// text, and the keyword is attached to the local classification so every
// existing path - decidePolicy, shouldHide, narrowTarget, the hide notice, the
// Ajr card, manual reveal and re-hide - treats it exactly like a rule match.
// No built-in rule, threshold or lexicon changes: this only records that a word
// the user typed appears in the text.
function locallyWithCustomTerms(text: string): Classification {
  const result = classifyLocally(text);
  const term = matchCustomBlockedTerm(text, settings.customBlockedTerms ?? []);
  return term === null ? result : { ...result, customTerm: term };
}

async function classify(text: string, candidateId: string | undefined): Promise<Classification> {
  const localResult = locallyWithCustomTerms(text);
  if (debugEnabled) {
    const normalized = normalizeForRules(text);
    debugLog("normalization", {
      candidateId,
      inputLength: text.length,
      outputLength: normalized.length,
      flags: normalizationFlags(text)
    });
  }
  const classificationDetails = (mode: string, result: Classification) => ({
    candidateId,
    mode,
    labels: result.labels.slice(0, CATEGORIES.length).map(({ category, score }) => ({ category, score })),
    localRuleIds: localResult.matches.map(({ ruleId }) => ruleId).slice(0, 32),
    enabledCategories: [...settings.enabledCategories],
    threshold: settings.threshold
  });
  debugLog("classify", classificationDetails("local", localResult));
  return localResult;
}
function wrapDirectTextNodes(element: Element): void {
  for (const node of Array.from(element.childNodes)) {
    if (node.nodeType !== Node.TEXT_NODE || !node.textContent?.trim()) continue;
    const wrapper = document.createElement("span");
    wrapper.className = "tathabbut-hidden-text";
    wrapper.textContent = node.textContent;
    element.replaceChild(wrapper, node);
  }
}

function removeRehideControl(target: Element): void {
  let sibling = target.nextElementSibling;
  while (sibling !== null && sibling.classList.contains("tathabbut-rehide")) {
    const stale = sibling;
    sibling = sibling.nextElementSibling;
    stale.remove();
  }
}

function clearManualReveal(owner: Element, target: Element): void {
  manualReveals.delete(target);
  if (manualRevealTargets.get(owner) === target) manualRevealTargets.delete(owner);
}

function clearHiddenPresentation(target: Element): void {
  // A reveal leaves its re-hide control beside the target. Clear it here too,
  // not only for a currently hidden target, so a reset of an already-revealed
  // item cannot leave an orphaned button next to visible content.
  removeRehideControl(target);
  target.classList.remove(HIDDEN_CLASS);
  target.removeAttribute("data-tathabbut-hidden");
  target.removeAttribute("data-tathabbut-ajr-counted");
  target
    .querySelectorAll(":scope > .tathabbut-reveal, :scope > .tathabbut-notice, :scope > .tathabbut-feedback")
    .forEach((control) => control.remove());
  target.querySelectorAll(":scope > .tathabbut-hidden-text").forEach((wrapper) => {
    wrapper.replaceWith(document.createTextNode(wrapper.textContent ?? ""));
  });
}

function releaseHiddenTarget(owner: Element, target: Element, userInitiated: boolean): void {
  if (userInitiated) {
    const previousTarget = manualRevealTargets.get(owner);
    if (previousTarget !== undefined && previousTarget !== target) manualReveals.delete(previousTarget);
    manualReveals.set(target, {
      fingerprint: fingerprintText(textForUnit(target)),
      settingsVersion
    });
    manualRevealTargets.set(owner, target);
  }
  hiddenTarget.delete(owner);
  if (hiddenOwner.get(target) === owner) hiddenOwner.delete(target);
  clearHiddenPresentation(target);
  releaseCopies(target);
}

// Facebook may re-render attributes independently of child nodes. Treat the
// controls themselves as the idempotency marker too, and repair duplicate
// direct controls rather than inserting a second hide notice for the same DOM
// target. Incomplete stale presentation is removed and rebuilt by applyResult.
function reuseExistingHidePresentation(target: Element): boolean {
  const notices = Array.from(target.children).filter((child) => child.classList.contains("tathabbut-notice"));
  const buttons = Array.from(target.children).filter((child) => child.classList.contains("tathabbut-reveal"));
  const feedbacks = Array.from(target.children).filter((child) => child.classList.contains("tathabbut-feedback"));
  if (notices.length === 0 && buttons.length === 0 && feedbacks.length === 0) return false;
  if (notices.length === 0 || buttons.length === 0) {
    [...notices, ...buttons, ...feedbacks].forEach((control) => control.remove());
    return false;
  }
  notices.slice(1).forEach((control) => control.remove());
  buttons.slice(1).forEach((control) => control.remove());
  feedbacks.slice(1).forEach((control) => control.remove());
  target.classList.add(HIDDEN_CLASS);
  target.setAttribute("data-tathabbut-hidden", "true");
  return true;
}

export function reveal(element: Element, reason = "reconsideration"): void {
  if (disposed) {
    lifecycleGuard("reveal");
    return;
  }
  // Prefer the forward mapping when the caller passes the evaluated unit;
  // otherwise resolve a narrowed target back to its owner.
  const owner = hiddenTarget.has(element) ? element : (hiddenOwner.get(element) ?? element);
  const target = hiddenTarget.get(owner) ?? element;
  const wasHidden = hiddenTarget.has(owner) || hiddenOwner.has(target) || target.classList.contains(HIDDEN_CLASS);
  if (wasHidden) debugLog("reveal", { candidateId: diagnosticCandidateId(owner), reason,
    connected: target.isConnected });
  releaseHiddenTarget(owner, target, false);
}

function rehideFromButton(owner: Element, target: Element): void {
  if (disposed) {
    lifecycleGuard("rehideFromButton");
    return;
  }
  if (!target.isConnected || !settings.enabled) {
    // Keep the control for a later settings reload or a reconnected target.
    // Removing it here would silently drop the user's only way back to hidden.
    lifecycleLog("rehide:skip", { connected: target.isConnected, enabled: settings.enabled });
    return;
  }
  removeRehideControl(target);
  clearManualReveal(owner, target);
  // A reveal leaves the unit's own text unchanged: on a mobile text run the
  // re-hide control is inserted beside the unit, not inside it, so a rescan
  // alone treats the unit as unchanged and skips it. The control would vanish
  // and the comment would stay readable. Drop the stored state so the unit is
  // classified and hidden again.
  itemStates.delete(owner);
  if (owner !== target) itemStates.delete(target);
  scan();
}

function revealFromButton(owner: Element, target: Element): void {
  if (disposed) {
    lifecycleGuard("revealFromButton");
    return;
  }
  debugLog("reveal", { candidateId: diagnosticCandidateId(owner), reason: "user-click",
    connected: target.isConnected });
  releaseHiddenTarget(owner, target, true);
  if (target.isConnected && target.parentElement) {
    // Always rebuild the control so its label and closure use the current
    // language and owner instead of a stale sibling left by an earlier reveal.
    removeRehideControl(target);
    const strings = t(settings.language);
    const rehideBtn = document.createElement("button");
    rehideBtn.type = "button";
    rehideBtn.className = "tathabbut-rehide";
    rehideBtn.textContent = strings.rehideLabel;
    rehideBtn.setAttribute("aria-label", strings.rehideLabel);
    rehideBtn.addEventListener("click", () => rehideFromButton(owner, target));
    target.insertAdjacentElement("afterend", rehideBtn);
  }
}

interface Decision {
  action: "ALLOW" | "HIDE" | "REVIEW";
  reason: string;
  category?: Category;
  categories: string[];
  ruleIds: string[];
}

// Keep diagnostics aligned with the policy action used by shouldHide.
function describeDecision(result: Classification): Decision {
  const policy = decidePolicy(result, settings);
  return {
    action: policy.action,
    reason: policy.reason,
    category: policy.categories[0],
    categories: policy.categories,
    ruleIds: policy.ruleIds
  };
}

function categoryDecisionSummary(result: Classification): Array<Record<string, unknown>> {
  return CATEGORIES.map((category) => {
    const label = result.labels.find((item) => item.category === category);
    const enabled = settings.enabledCategories.includes(category);
    const matches = result.matches?.filter((item) => item.category === category) ?? [];
    return { category, matched: label !== undefined, score: label?.score ?? null, enabled,
      threshold: settings.threshold,
      hide: settings.enabled && enabled && label !== undefined &&
        decidePolicy({ ...result, labels: [label] }, settings).action === "HIDE",
      specificity: matches.map((item) => item.specificity), ruleIds: matches.map((item) => item.ruleId) };
  });
}

/**
 * Return the element that should actually be hidden for a unit-level
 * hide decision: the single matching child block when the unit holds
 * several sibling blocks and exactly one of them independently hides,
 * otherwise the unit itself. Multi-match units, single-block units, and
 * Any local high-specificity match keeps unit-level hiding.
 */
// Which block a hide collapses. Every hide decision lands here, so a future
// "hide only the offending part, keep the rest of the comment" rule is a change
// in this one function rather than a rewrite. Today the maintainer's verdict is
// the whole comment: an insult, a bad word or a mockery run hides all of it.
function narrowTarget(element: Element): Element {
  if (!shouldHide(locallyWithCustomTerms(textForUnit(element)), settings)) return element;
  const kids = Array.from(element.children).filter(
    (child): child is HTMLElement =>
      child instanceof HTMLElement &&
      CONTAINER_TAGS.has(child.tagName.toLowerCase()) &&
      !child.matches(".tathabbut-reveal, .tathabbut-notice, .tathabbut-feedback, .tathabbut-hidden-text") &&
      !child.matches(ARTICLE_SELECTOR + ", " + COMMENT_SELECTOR) &&
      !wouldHideComposer(child)
  );
  if (kids.length < 2) {
    // A block that carries a composer cannot be the target itself: hiding it
    // would take the user's draft with it. Hide the one matching child instead.
    if (wouldHideComposer(element) && kids.length === 1) {
      const only = kids[0];
      const text = textForUnit(only);
      if (text !== "" && shouldHide(locallyWithCustomTerms(text), settings)) return only;
    }
    return element;
  }
  const matching = kids.filter((child) => {
    const text = textForUnit(child);
    return text !== "" && shouldHide(locallyWithCustomTerms(text), settings);
  });
  return matching.length === 1 ? matching[0] : element;
}

/**
 * One local verdict per hidden unit: was hiding this right? The control sits
 * beside the reveal button, stores the answer on this device only, and turns
 * into a short confirmation so a second click cannot double-count.
 */
function createFeedbackControl(target: Element, decision: Decision): HTMLSpanElement {
  const strings = t(settings.language);
  const wrapper = document.createElement("span");
  wrapper.className = "tathabbut-feedback";
  wrapper.setAttribute("lang", settings.language === "ar" ? "ar" : "en");
  wrapper.setAttribute("role", "group");
  wrapper.setAttribute("aria-label", strings.feedbackAria);

  const prompt = document.createElement("span");
  prompt.className = "tathabbut-feedback-prompt";
  prompt.textContent = strings.feedbackPrompt;
  wrapper.appendChild(prompt);

  const clearFailureNotice = (): void => {
    wrapper.querySelector(".tathabbut-feedback-failed")?.remove();
  };

  // Success is shown only after chrome.storage.local confirms the write. A
  // rejected write keeps the buttons usable and says plainly that nothing was
  // stored, so the reader can retry instead of being told a verdict was kept.
  const record = async (verdict: Verdict): Promise<void> => {
    const hiddenText = textForUnit(target);
    const controls = Array.from(wrapper.querySelectorAll<HTMLButtonElement>(".tathabbut-feedback-btn"));
    for (const control of controls) control.disabled = true;
    clearFailureNotice();
    try {
      await recordFeedback({
        text: hiddenText,
        verdict,
        categories: decision.categories,
        ruleIds: decision.ruleIds,
        threshold: settings.threshold,
        language: settings.language
      });
    } catch {
      for (const control of controls) control.disabled = false;
      const failed = document.createElement("span");
      failed.className = "tathabbut-feedback-failed";
      failed.setAttribute("role", "alert");
      failed.textContent = strings.feedbackFailed;
      wrapper.appendChild(failed);
      debugLog("feedback", { candidateId: diagnosticCandidateId(target), verdict, stored: false });
      return;
    }
    const saved = document.createElement("span");
    saved.className = "tathabbut-feedback-saved";
    saved.textContent = strings.feedbackSaved;
    wrapper.replaceChildren(saved);
    debugLog("feedback", { candidateId: diagnosticCandidateId(target), verdict, stored: true });
  };

  const addVerdictButton = (verdict: Verdict, label: string): void => {
    const control = document.createElement("button");
    control.type = "button";
    control.className = "tathabbut-feedback-btn";
    control.dataset.verdict = verdict;
    control.textContent = label;
    control.setAttribute("aria-label", label);
    // Not once:true — a failed write must leave the control able to retry.
    control.addEventListener("click", () => {
      void record(verdict);
    });
    wrapper.appendChild(control);
  };

  addVerdictButton("correct", strings.feedbackCorrect);
  addVerdictButton("wrong", strings.feedbackWrong);
  return wrapper;
}

/**
 * Second axis (vulgarity / mockery): review-only by contract.
 *
 * It never touches the DOM and never hides anything: `hideEnabled` is pinned
 * to false here regardless of what is stored, and it only runs on units the
 * abuse rules already left visible. What it adds is evidence - how often the
 * axis would have flagged a visible comment, and which labels fired - kept in
 * the device-local status snapshot the popup shows.
 */
function reviewAxis(result: Classification, text: string): void {
  if (disposed) return;
  if (settings.axisEnabled === false) return;
  if (describeDecision(result).action === "HIDE") return;
  const decision = decideAxisPolicy(classifyAxis(text), {
    ...DEFAULT_AXIS_SETTINGS,
    hideEnabled: false
  });
  if (decision.action === "ALLOW") return;
  stats.axisReviews += 1;
  stats.axisLabels = decision.labels.join(",");
  // Forced: a review usually lands in the same burst as the abuse decision
  // that preceded it, and the throttled write would drop it. Reviews are rare
  // (one per comment that fires a lexicon entry), so the extra write is cheap.
  void persistStatus(true);
}

export function applyResult(element: Element, result: Classification, candidateId = diagnosticCandidateId(element)): void {
  if (disposed) {
    lifecycleGuard("applyResult");
    return;
  }
  const decision = describeDecision(result);
  const noise = result.noise === true;
  const via = unitSource.get(element) ?? "unknown";
  const kind = unitKind(element);
  if (!noise && decision.action !== "HIDE") {
    // A visible/benign result must not leave a reveal-era re-hide control or a
    // stale manual-reveal marker behind. The target may be a narrowed child.
    const manualTarget = manualRevealTargets.get(element);
    if (manualTarget !== undefined) {
      removeRehideControl(manualTarget);
      clearManualReveal(element, manualTarget);
    } else {
      removeRehideControl(element);
    }
    manualReveals.delete(element);
    reveal(element, "classification-show");
    stats.shown += 1;
    if (decision.reason === "no-rule-match") stats.noRuleMatch += 1;
    const details: Record<string, unknown> = {
      decision: decision.action === "REVIEW" ? "review" : "shown",
      reason: decision.reason,
      candidateId,
      via,
      kind,
      categoryDecisions: categoryDecisionSummary(result)
    };
    stats.lastReason = decision.reason;
    void persistStatus(false);
    if (decision.category !== undefined) details.category = decision.category;
    if (decision.ruleIds.length) details.ruleIds = decision.ruleIds;
    debugLog("decision", details);
    reportProgress();
    return;
  }
  // Hide the tightest block that isolates the match instead of a broad
  // ancestor: a harassing reply must not take respectful siblings with it.
  // Single-block units keep unit-level hiding (no pointless reparenting).
  // Nested comment/article units manage themselves and are never absorbed.
      // Local results without a rule explanation cannot be treated as evidence.
  const target = narrowTarget(element);
  // The composer is never a hide target, whatever the decision says.
  if (wouldHideComposer(target)) {
    stats.lastReason = "composer";
    void persistStatus(false);
    debugLog("decision", { decision: "shown", reason: "composer", candidateId, via, kind });
    reportProgress();
    return;
  }
  const manualReveal = manualReveals.get(target);
  if (manualReveal !== undefined) {
    const currentTargetFingerprint = fingerprintText(textForUnit(target));
    if (manualReveal.settingsVersion === settingsVersion &&
        manualReveal.fingerprint === currentTargetFingerprint) {
      stats.lastReason = "user-revealed";
      void persistStatus(false);
      debugLog("decision", {
        decision: "shown",
        reason: "user-revealed",
        candidateId,
        via,
        kind,
        categoryDecisions: categoryDecisionSummary(result),
        narrowed: target !== element
      });
      reportProgress();
      return;
    }
    // The user changed the target text or policy settings changed; reconsider it.
    clearManualReveal(element, target);
  }
  // Hiding a target that was previously revealed must also retire the sibling
  // re-hide control before the hide presentation is rebuilt.
  removeRehideControl(target);
  debugLog("hide", { candidateId, stage: "attempt", narrowed: target !== element });
  const controlsBefore = target.querySelectorAll(":scope > .tathabbut-reveal, :scope > .tathabbut-notice, :scope > .tathabbut-feedback").length;
  if (reuseExistingHidePresentation(target)) {
    if (!hiddenTarget.has(element) && !hiddenOwner.has(target)) {
      hiddenTarget.set(element, target);
      hiddenOwner.set(target, element);
    }
    // Ownership is recorded before the copies are claimed, so a reveal of this
    // unit can always find and release them.
    hideSameTextCopies(element, target);
    debugLog("hide", { candidateId, stage: "reused", controlsBefore,
      duplicateControlsRemoved: Math.max(0, controlsBefore - 2),
      controlsAfter: target.querySelectorAll(":scope > .tathabbut-reveal, :scope > .tathabbut-notice, :scope > .tathabbut-feedback").length });
    return;
  }
  const controlsAfterCleanup = target.querySelectorAll(":scope > .tathabbut-reveal, :scope > .tathabbut-notice, :scope > .tathabbut-feedback").length;
  // Text-only blocks (for example a standalone <p>) need a wrapper so CSS can
  // blur their text without blurring the reveal control or hiding sibling content.
  try {
    wrapDirectTextNodes(target);
    target.classList.add(HIDDEN_CLASS);
    target.setAttribute("data-tathabbut-hidden", "true");
    const strings = t(settings.language);
    const notice = document.createElement("span");
    notice.className = settings.replaceWithAjr ? "tathabbut-notice tathabbut-notice-ajr" : "tathabbut-notice";
    notice.setAttribute("lang", settings.language === "ar" ? "ar" : "en");
    if (settings.replaceWithAjr) {
      const ajr = nextAjrItem();
      const quoteSpan = document.createElement("span");
      quoteSpan.textContent = `«${ajr.text}»`;
      notice.appendChild(quoteSpan);
      const sourceLink = document.createElement("a");
      sourceLink.className = "tathabbut-ajr-source";
      sourceLink.href = ajr.url || "https://ajr-layanqate3.vercel.app";
      sourceLink.target = "_blank";
      sourceLink.rel = "noopener noreferrer";
      sourceLink.textContent = settings.language === "ar" ? "أجر لا ينقطع" : "Ajr Layanqate3";
      notice.appendChild(sourceLink);
      if (settings.ajrContributeViews === true && isValidUuid(ajr.id)) {
        // Count once per distinct text fingerprint on this DOM node. A reveal
        // followed by a re-hide keeps the same fingerprint and must not count
        // twice; a recycled node carrying different content is a new item.
        const targetFingerprint = fingerprintText(textForUnit(target));
        const alreadyCounted = ajrCountedFingerprints.get(target) === targetFingerprint;
        if ((target as HTMLElement).dataset) {
          (target as HTMLElement).dataset.tathabbutAjrCounted = "1";
        }
        if (!alreadyCounted) {
          ajrCountedFingerprints.set(target, targetFingerprint);
          try {
            const maybePromise = chrome.runtime?.sendMessage?.({ type: "AJR_RECORD_VIEW", submissionId: ajr.id }) as unknown as Promise<unknown> | undefined;
            if (maybePromise && typeof maybePromise.catch === "function") {
              maybePromise.catch(() => {});
            }
          } catch {
            // Ignore messaging errors if extension context was invalidated.
          }
        }
      }
    } else {
      notice.textContent = strings.noticeHidden + " " + strings.noticeSupport;
    }
    const button = document.createElement("button");
    button.type = "button";
    button.className = "tathabbut-reveal";
    button.textContent = strings.revealLabel;
    button.setAttribute("aria-label", strings.revealAria);
    button.addEventListener("click", () => revealFromButton(element, target), { once: true });
    target.prepend(button);
    target.prepend(notice);
    if (!noise) button.insertAdjacentElement("afterend", createFeedbackControl(target, decision));
  } catch {
    // A page re-render can make the selected target temporarily unwritable.
    // Restore any partial presentation so a failed hide never leaves a
    // half-blurred block or an orphan control behind.
    try {
      clearHiddenPresentation(target);
    } catch {
      // Best-effort cleanup only.
    }
    // A hide that failed must not leave the aria-hidden copy collapsed with no
    // control that can restore it.
    releaseCopies(target);
    stats.hideFailed += 1;
    stats.lastReason = "hide-failed";
    void persistStatus(true);
    debugLog("decision", {
      decision: "hide-failed",
      reason: "dom-error",
      candidateId,
      via,
      kind,
      narrowed: target !== element,
      categoryDecisions: categoryDecisionSummary(result)
    });
    debugLog("hide", { candidateId, stage: "failed", failureStage: "apply-or-cleanup" });
    reportProgress();
    return;
  }
  hiddenTarget.set(element, target);
  hiddenOwner.set(target, element);
  hideSameTextCopies(element, target);
  if (noise) {
    stats.noiseHidden += 1;
  } else {
    stats.hidden += 1;
  }
  stats.lastReason = decision.reason;
  void persistStatus(true);
  debugLog("decision", {
    decision: "hidden",
    narrowed: target !== element,
    reason: decision.reason,
    category: decision.category,
    ruleIds: decision.ruleIds,
    candidateId,
    categoryDecisions: categoryDecisionSummary(result),
    via,
    kind
  });
  debugLog("hide", { candidateId, stage: "success", narrowed: target !== element,
    controlsBefore, duplicateControlsRemoved: Math.max(0, controlsBefore - controlsAfterCleanup), controlsAfterCleanup,
    controlsAfter: target.querySelectorAll(":scope > .tathabbut-reveal, :scope > .tathabbut-notice, :scope > .tathabbut-feedback").length });
  reportProgress();
}

export function evaluate(element: Element, trigger: "scan" | "mutation" = "scan"): void {
  if (disposed) {
    lifecycleGuard("evaluate");
    return;
  }
  // See settingsReady: never classify against defaults before the first
  // settings read settles. The load's own scan re-discovers the page.
  if (!settingsReady) return;
  const candidateId = element instanceof Element ? diagnosticCandidateId(element) : undefined;
  if (!(element instanceof HTMLElement) || !element.isConnected) {
    debugLog("candidate", { candidateId, stage: "evaluate", trigger, connected: false,
      outcome: "detached-or-not-html-element" });
    return;
  }
  const suppression = suppressionReason(element);
  if (suppression !== null || isComposer(element)) {
    // A unit can become suppressed after it was hidden (aria-hidden/hidden
    // toggled, role changed, turned into a composer). Its hide presentation
    // must not outlive the reason it was a candidate.
    reveal(element, "suppressed");
    itemStates.delete(element);
    debugCandidateSkip(element, `suppressed:${suppression ?? "composer"}:${settingsVersion}`, {
      candidateId, reason: "suppressed", suppression: suppression ?? "composer", trigger
    });
    return;
  }
  if (!settings.enabled) {
    reveal(element, "filter-disabled");
    stats.skipped += 1;
    stats.skippedDisabled += 1;
    stats.lastReason = "filter-disabled";
    void persistStatus(false);
    debugCandidateSkip(element, `filter-disabled:${settingsVersion}`, { candidateId, reason: "filter-disabled", trigger });
    return;
  }

  const text = textForUnit(element);
  if (!text) {
    if (debugEnabled && lastEmptyExtractionReport.get(element) !== true) {
      debugLog("candidate", { candidateId, stage: "extraction", trigger,
        kind: unitKind(element), source: unitSource.get(element) ?? "unknown", textLength: 0,
        outcome: "empty", connected: element.isConnected, nestedUnitsExcluded: true,
        nestedTextIsolated: unitSource.get(element) === "ssr" || element.matches(".native-text") });
      lastEmptyExtractionReport.set(element, true);
    }
    itemStates.delete(element);
    reveal(element, "empty-text");
    stats.skipped += 1;
    stats.skippedEmpty += 1;
    if (stats.lastReason === "none") stats.lastReason = "empty-text";
    void persistStatus(false);
    debugCandidateSkip(element, `empty-text:${settingsVersion}`, { candidateId, reason: "empty-text", trigger });
    return;
  }

  const detachedTarget = hiddenTarget.get(element);
  if (detachedTarget !== undefined && !detachedTarget.isConnected) {
    clearHiddenPresentation(detachedTarget);
    releaseCopies(detachedTarget);
    hiddenTarget.delete(element);
    if (hiddenOwner.get(detachedTarget) === element) hiddenOwner.delete(detachedTarget);
    itemStates.delete(element);
  }

  const fingerprint = fingerprintText(text);
  const previous = itemStates.get(element);
  if (previous?.fingerprint === fingerprint && previous.settingsVersion === settingsVersion) {
    stats.skipped += 1;
    stats.skippedUnchanged += 1;
    if (stats.lastReason === "none") stats.lastReason = "unchanged";
    void persistStatus(false);
    debugCandidateSkip(element, `unchanged:${settingsVersion}`, { candidateId, reason: "unchanged",
      textLength: text.length, trigger });
    return;
  }

  lastEmptyExtractionReport.set(element, false);
  debugLog("candidate", { candidateId, stage: "extraction", trigger,
    kind: unitKind(element), source: unitSource.get(element) ?? "unknown", via: unitSource.get(element) ?? "unknown",
    textLength: text.length, outcome: "nonempty", connected: element.isConnected,
    nestedUnitsExcluded: true,
    nestedTextIsolated: unitSource.get(element) === "ssr" || element.matches(".native-text") });
  debugLog("candidate", { candidateId, stage: "classification-queued", trigger,
    textLength: text.length, connected: element.isConnected });

  // A changed post invalidates the previous decision immediately; stale async results cannot re-hide it.
  reveal(element, "content-reconsideration");
  const state: ItemState = { fingerprint, settingsVersion };
  itemStates.set(element, state);

  const accepted = queue.enqueue(async () => {
    if (disposed) {
      lifecycleGuard("queue-task-entry");
      return;
    }
    const result = await classify(text, candidateId);
    // The instance may have been disposed while classification was awaited;
    // do not read state or account for a result that can no longer be applied.
    if (disposed) {
      lifecycleGuard("classify-after-dispose");
      return;
    }
    const latest = itemStates.get(element);
    if (!element.isConnected ||
        latest?.fingerprint !== fingerprint ||
        latest.settingsVersion !== settingsVersion ||
        state.settingsVersion !== settingsVersion) {
      debugCandidateSkip(element, `${!element.isConnected ? "disconnected-result" : "stale-result"}:${settingsVersion}`,
        { candidateId, reason: !element.isConnected ? "disconnected-result" : "stale-result",
          connected: element.isConnected, trigger });
      return;
    }
    stats.classified += 1;
    // Noise is not abuse: it is hidden through the same reversible path, but
    // with its own reason, counter and switch, and it never reaches the abuse
    // numbers. Abuse wins when both would fire.
    const noise = settings.hideNoise !== false && classifyNoise(text).isNoise;
    if (noise && describeDecision(result).action !== "HIDE") {
      applyResult(element, { labels: [], provider: "local-heuristic", matches: [], noise: true }, candidateId);
    } else {
      applyResult(element, result, candidateId);
      reviewAxis(result, text);
    }
  });

  // If the bounded queue is saturated, schedule one coalesced retry scan for
  // when the queue has drained instead of waiting for another page mutation.
  if (!accepted) {
    itemStates.delete(element);
    stats.skipped += 1;
    stats.skippedQueueFull += 1;
    stats.lastReason = "queue-full";
    void persistStatus(false);
    scheduleQueueRetry();
    debugCandidateSkip(element, `queue-full:${settingsVersion}`,
      { candidateId, reason: "queue-full", trigger });
    return;
  }
  stats.evaluated += 1;
}

function cancelQueueRetry(): void {
  if (queueRetryTimer === undefined) return;
  window.clearTimeout(queueRetryTimer);
  queueRetryTimer = undefined;
}

function scheduleQueueRetry(): void {
  if (disposed || queueRetryTimer !== undefined) return;
  if (queueRetryAttempts >= MAX_QUEUE_RETRIES) {
    lifecycleLog("queue-retry:limit", { attempts: queueRetryAttempts });
    return;
  }
  queueRetryAttempts += 1;
  lifecycleLog("queue-retry:schedule", { attempt: queueRetryAttempts });
  queueRetryTimer = window.setTimeout(() => {
    queueRetryTimer = undefined;
    if (disposed) {
      lifecycleGuard("queue-retry-after-dispose");
      return;
    }
    lifecycleLog("queue-retry:scan", { attempt: queueRetryAttempts });
    scan();
  }, QUEUE_RETRY_DELAY_MS);
}

export function scan(): void {
  if (!settingsReady) return;
  // Counts are collected only while diagnostics are on, so normal filtering
  // does no extra DOM queries.
  const report = debugEnabled ? createDiscoveryReport() : undefined;
  const found = discoverUnits(document, report);
  stats.articlesFound = found.length;
  void persistStatus(false);
  debugLog("scan", { articles: found.length, ...(report ?? {}) });
  const queueFullBefore = stats.skippedQueueFull;
  for (const element of found) evaluate(element);
  // A clean pass resets the consecutive-retry budget. A saturated pass keeps
  // the budget so repeated retries stay bounded.
  if (stats.skippedQueueFull === queueFullBefore && queueRetryTimer === undefined) {
    queueRetryAttempts = 0;
  }
}

// One concise, throttled summary per burst instead of a line per mutation.
let lastMutationReportAt = 0;

// Mutation batches are coalesced into one pass per macrotask. A busy feed
// delivers many batches back to back (and our own hide controls add more);
// processing each synchronously re-ran discovery and text extraction for the
// same units repeatedly. The affected set already deduplicates units, so
// coalescing only merges work, it never drops a unit: every record is kept
// until the flush, and a 0ms timer keeps the delay below one frame.
let pendingMutationRecords: MutationRecord[] = [];
let mutationTimer: number | undefined;

function processMutations(records: MutationRecord[]): void {
  if (disposed) {
    lifecycleGuard("processMutations");
    return;
  }
  pendingMutationRecords.push(...records);
  if (mutationTimer === undefined) {
    mutationTimer = window.setTimeout(flushMutations, 0);
  }
}

function flushMutations(): void {
  mutationTimer = undefined;
  const records = pendingMutationRecords;
  pendingMutationRecords = [];
  if (disposed) {
    lifecycleGuard("flushMutations");
    return;
  }
  const report = debugEnabled ? createDiscoveryReport() : undefined;
  const affected = new Set<Element>();
  for (const record of records) {
    const parentUnit = contentUnitFor(record.target);
    if (parentUnit) affected.add(parentUnit);
    for (const addedNode of Array.from(record.addedNodes)) {
      const containingUnit = contentUnitFor(addedNode);
      if (containingUnit) affected.add(containingUnit);
      for (const nestedUnit of unitsWithin(addedNode, report)) affected.add(nestedUnit);
    }
    if (record.type === "attributes" && record.target instanceof Element) {
      const target = record.target;
      // A watched attribute can make units appear or disappear without any
      // childList change: aria-hidden/hidden lifted reveals a suppressed
      // unit to discovery, role="article" creates one, contenteditable
      // turns one into a composer. Look inside the target as well as at it.
      for (const nestedUnit of unitsWithin(target, report)) affected.add(nestedUnit);
      // A hidden unit under a newly suppressed ancestor is no longer
      // discoverable, so discovery alone would never revisit it; evaluate
      // hidden descendants explicitly so evaluate() can reveal them.
      target.querySelectorAll("." + HIDDEN_CLASS).forEach((hidden) => affected.add(hidden));
      if (target.classList.contains(HIDDEN_CLASS)) {
        const noLongerUnit = record.attributeName === "role" &&
          !target.matches(ARTICLE_SELECTOR + ", " + COMMENT_SELECTOR) &&
          !isStandaloneTextBlock(target) &&
          unitSource.get(target) !== "ssr";
        if (noLongerUnit || suppressionReason(target) !== null || isComposer(target)) {
          reveal(target, "attribute-change");
          itemStates.delete(target);
        } else {
          affected.add(target);
        }
      }
    }
  }
  const now = Date.now();
  if (now - lastMutationReportAt >= 1000) {
    lastMutationReportAt = now;
    debugLog("mutations", { batches: records.length, affected: affected.size, ...(report ?? {}) });
  }
  for (const element of affected) evaluate(element, "mutation");
}

// Which settings can change a hide decision or the hide presentation.
// Language, the diagnostics flag, the review-only second axis switch and the
// Ajr view-counting switch cannot: changing only those must not cancel a
// manual reveal or re-hide what the reader chose to see. They still apply to
// units evaluated afterwards because the settings object itself is replaced.
function filteringSettingsChanged(previous: UserSettings, next: UserSettings): boolean {
  const sameSet = (a: readonly string[], b: readonly string[]): boolean =>
    a.length === b.length && a.every((item) => b.includes(item));
  return previous.enabled !== next.enabled ||
    previous.threshold !== next.threshold ||
    previous.replaceWithAjr !== next.replaceWithAjr ||
    (previous.hideNoise !== false) !== (next.hideNoise !== false) ||
    !sameSet(previous.enabledCategories, next.enabledCategories) ||
    !sameSet(previous.customBlockedTerms ?? [], next.customBlockedTerms ?? []);
}

// A language-only change re-labels the controls already on the page in
// place. Revealing everything and re-hiding it (the old path) also cancelled
// manual reveals; relabeling keeps every decision exactly as it was.
function relabelHiddenPresentations(): void {
  const strings = t(settings.language);
  const lang = settings.language === "ar" ? "ar" : "en";
  document.querySelectorAll("." + HIDDEN_CLASS).forEach((target) => {
    target.querySelectorAll(":scope > .tathabbut-reveal").forEach((button) => {
      button.textContent = strings.revealLabel;
      button.setAttribute("aria-label", strings.revealAria);
    });
    target.querySelectorAll(":scope > .tathabbut-notice").forEach((notice) => {
      notice.setAttribute("lang", lang);
      const ajrSource = notice.querySelector(".tathabbut-ajr-source");
      if (ajrSource !== null) {
        ajrSource.textContent = settings.language === "ar" ? "أجر لا ينقطع" : "Ajr Layanqate3";
      } else {
        notice.textContent = strings.noticeHidden + " " + strings.noticeSupport;
      }
    });
    target.querySelectorAll(":scope > .tathabbut-feedback").forEach((feedback) => {
      feedback.setAttribute("lang", lang);
      feedback.setAttribute("aria-label", strings.feedbackAria);
      const prompt = feedback.querySelector(".tathabbut-feedback-prompt");
      if (prompt !== null) prompt.textContent = strings.feedbackPrompt;
      feedback.querySelectorAll<HTMLButtonElement>(".tathabbut-feedback-btn").forEach((button) => {
        const label = button.dataset.verdict === "wrong" ? strings.feedbackWrong : strings.feedbackCorrect;
        button.textContent = label;
        button.setAttribute("aria-label", label);
      });
      const saved = feedback.querySelector(".tathabbut-feedback-saved");
      if (saved !== null) saved.textContent = strings.feedbackSaved;
      const failed = feedback.querySelector(".tathabbut-feedback-failed");
      if (failed !== null) failed.textContent = strings.feedbackFailed;
    });
  });
  document.querySelectorAll(".tathabbut-rehide").forEach((button) => {
    button.textContent = strings.rehideLabel;
    button.setAttribute("aria-label", strings.rehideLabel);
  });
}

async function loadSettings(): Promise<void> {
  if (disposed) {
    lifecycleGuard("loadSettings-entry");
    return;
  }
  // Overlapping storage reads finish out of order. Only the most recently
  // started load may apply; stale responses are dropped after every await.
  const seq = ++settingsLoadSeq;
  let storedDebug: unknown = false;
  let nextSettings: UserSettings | undefined;
  try {
    const stored = await chrome.storage.sync.get("tathabbutSettings");
    // A load that started before teardown must not apply after it: bail out
    // before touching state, DOM, or scanning.
    if (disposed) {
      lifecycleGuard("loadSettings-after-sync-read");
      return;
    }
    if (seq !== settingsLoadSeq) return;
    let localDebug: unknown = false;
    try {
      const localStored = await chrome.storage.local.get(DEBUG_FLAG_KEY);
      localDebug = localStored[DEBUG_FLAG_KEY];
      storedDebug = localDebug;
    } catch {
      // A missing local flag simply leaves diagnostics off.
    }
    // The second read is also a suspension point; recheck before applying.
    if (disposed) {
      lifecycleGuard("loadSettings-after-local-read");
      return;
    }
    if (seq !== settingsLoadSeq) return;
    const candidate = stored.tathabbutSettings as Partial<UserSettings> | undefined;
    if (candidate && typeof candidate === "object") {
      nextSettings = {
        enabled: typeof candidate.enabled === "boolean" ? candidate.enabled : DEFAULT_SETTINGS.enabled,
        enabledCategories: Array.isArray(candidate.enabledCategories)
          ? candidate.enabledCategories.filter((item): item is UserSettings["enabledCategories"][number] =>
              DEFAULT_SETTINGS.enabledCategories.includes(item as UserSettings["enabledCategories"][number]))
          : [...DEFAULT_SETTINGS.enabledCategories],
        threshold: typeof candidate.threshold === "number" && candidate.threshold >= 0 && candidate.threshold <= 1
          ? candidate.threshold : DEFAULT_SETTINGS.threshold,
        language: pickLanguage(candidate.language),
        replaceWithAjr: typeof candidate.replaceWithAjr === "boolean" ? candidate.replaceWithAjr : DEFAULT_SETTINGS.replaceWithAjr,
        ajrContributeViews: typeof candidate.ajrContributeViews === "boolean" ? candidate.ajrContributeViews : DEFAULT_SETTINGS.ajrContributeViews,
        axisEnabled: typeof candidate.axisEnabled === "boolean" ? candidate.axisEnabled : DEFAULT_SETTINGS.axisEnabled,
        hideNoise: typeof candidate.hideNoise === "boolean" ? candidate.hideNoise : DEFAULT_SETTINGS.hideNoise,
        customBlockedTerms: normalizeCustomBlockedTerms(candidate.customBlockedTerms)
      };
    } else {
      nextSettings = { ...DEFAULT_SETTINGS, enabledCategories: [...DEFAULT_SETTINGS.enabledCategories], customBlockedTerms: [] };
    }
  } catch {
    if (disposed) {
      lifecycleGuard("loadSettings-error-after-dispose");
      return;
    }
    // A failed read keeps whatever settings are already in force (the
    // defaults before the first successful read) and reports it. It must
    // not fall through to the reveal-and-rescan path: a transient storage
    // error is not a settings change and must not cancel manual reveals.
    stats.settingsOk = false;
    if (settingsReady) {
      void persistStatus(true);
      return;
    }
    // First read failed: open the gate on the defaults below.
  }

  // Final guard before applying, so a torn-down instance never mutates the
  // page or schedules work.
  if (disposed) {
    lifecycleGuard("loadSettings-before-apply");
    return;
  }
  if (seq !== settingsLoadSeq) return;
  debugEnabled = storedDebug === true || readLocalDebugFlag();

  if (nextSettings !== undefined) {
    // A successful read clears an earlier failure; settingsOk used to latch
    // false forever after the first storage error.
    stats.settingsOk = true;
    const filteringChanged = !settingsReady || filteringSettingsChanged(settings, nextSettings);
    settings = nextSettings;
    if (settings.replaceWithAjr) {
      void prefetchAjrPool();
    }
    if (!filteringChanged) {
      // Language/diagnostics-only change: decisions and manual reveals stand,
      // existing controls are re-labelled in place, and no rescan runs.
      settingsReady = true;
      relabelHiddenPresentations();
      debugLog("settings", {
        enabled: settings.enabled,
        enabledCategories: [...settings.enabledCategories],
        threshold: settings.threshold,
        mode: "local",
        filteringChanged: false
      });
      void persistStatus(true);
      return;
    }
  }

  settingsReady = true;
  void persistStatus(true);

  settingsVersion += 1;
  debugLog("settings", {
    enabled: settings.enabled,
    enabledCategories: [...settings.enabledCategories],
    threshold: settings.threshold,
    mode: "local"
  });
  // A filtering-settings change invalidates manual reveals. Drop both hidden
  // presentations and any sibling re-hide controls so nothing is left
  // pointing at a target whose filtering rules just changed.
  document.querySelectorAll(".tathabbut-rehide").forEach((control) => control.remove());
  document.querySelectorAll("." + HIDDEN_CLASS).forEach((element) => reveal(element, "settings-change"));
  scan();
}

void loadSettings();

function handleStorageChange(changes: { [key: string]: unknown }, areaName: string): void {
  if (disposed) {
    lifecycleGuard("handleStorageChange");
    return;
  }
  if (areaName === "sync" && changes.tathabbutSettings) void loadSettings();
  else if (areaName === "local" && changes[DEBUG_FLAG_KEY]) void loadSettings();
}

const observer = new MutationObserver(processMutations);

// A content script owns its observer and storage listener for as long as the
// document lives. dispose() is the single teardown point for that ownership: it
// detaches both registrations and marks the instance inert so work it already
// queued cannot keep mutating the DOM. Permanent pagehide binds the same
// teardown to real document unload, and a re-imported module (as tests do) can
// call it explicitly instead of leaking the previous instance's resources.
export function dispose(): void {
  if (disposed) return;
  disposed = true;
  cancelQueueRetry();
  if (statusTrailingTimer !== undefined) {
    window.clearTimeout(statusTrailingTimer);
    statusTrailingTimer = undefined;
  }
  if (mutationTimer !== undefined) {
    window.clearTimeout(mutationTimer);
    mutationTimer = undefined;
  }
  pendingMutationRecords = [];
  if (progressTimer !== undefined) {
    window.clearTimeout(progressTimer);
    progressTimer = undefined;
  }
  observer.disconnect();
  chrome.storage.onChanged.removeListener(handleStorageChange);
  window.removeEventListener("pagehide", handlePageHide);
  lifecycleLog("dispose", {
    observer: "disconnected",
    storageListener: "removed",
    pagehideListener: "removed"
  });
}

// pagehide fires both for permanent unload and when the document is frozen into
// the back-forward cache. A bfcached document is restored without re-running its
// content script, so disposing on persisted=true would leave filtering dead after
// a restore. Only a real teardown (persisted=false) disposes; keeping the single
// observer/listener registered means a restore needs no reinitialization and
// cannot register duplicates.
function handlePageHide(event: PageTransitionEvent): void {
  const persisted = event.persisted === true;
  lifecycleLog("pagehide", { persisted });
  if (persisted) {
    // A frozen document is restored without re-running the content script, so
    // teardown here would leave filtering dead after a restore.
    lifecycleLog("pagehide:keep-alive");
    return;
  }
  dispose();
}

observer.observe(document.documentElement, {
  childList: true,
  subtree: true,
  characterData: true,
  // Restricted to the attributes that decide whether a unit exists or is
  // suppressed. Anything wider (class, style, aria-label) fires constantly
  // on a live feed and would drown discovery; our own presentation writes
  // touch none of these, so this cannot feedback-loop.
  attributes: true,
  attributeFilter: ["aria-hidden", "hidden", "role", "contenteditable"]
});
lifecycleLog("observer:observe");

chrome.storage.onChanged.addListener(handleStorageChange);
window.addEventListener("pagehide", handlePageHide);
lifecycleLog("listeners:add", { storage: true, pagehide: true });

void persistStatus(true);
debugLog("loaded", { buildId: __TATHABBUT_DIAGNOSTIC_BUILD_ID__, topFrame: window.top === window });
lifecycleLog("init", { topFrame: window.top === window });

// Allow the popup's "Show all" control to reveal every currently hidden item in one click.
if (typeof chrome !== "undefined" && chrome.runtime?.onMessage?.addListener) {
  chrome.runtime.onMessage.addListener((message: unknown, _sender, sendResponse) => {
    if (!message || typeof message !== "object") return;
    if ((message as { type?: string }).type !== "TATHABBUT_SHOW_ALL") return;
    const buttons = Array.from(document.querySelectorAll<HTMLButtonElement>("button.tathabbut-toggle"));
    let revealed = 0;
    for (const btn of buttons) {
      if (btn.closest(`.${HIDDEN_CLASS}`) || document.querySelector(`[data-tathabbut-hidden="true"]`)) {
        btn.click();
        revealed += 1;
      }
    }
    sendResponse?.({ revealed });
  });
}
