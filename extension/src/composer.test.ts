// @vitest-environment jsdom
// The composer is where the user types. What it holds is a draft, not a post.
// A field report: while he was typing a comment that contained a swear word,
// the extension blurred his own draft before he had sent it. These tests fail
// against the previous version - the draft was hidden because the block's text
// included it and the composer was the tightest matching child.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const DEBUG_FLAG_KEY = "tathabbutDebug";
let activeContent: typeof import("./content") | undefined;

function disposeActiveContent(): void {
  activeContent?.dispose();
  activeContent = undefined;
}

function installChromeStub(): void {
  const onChanged = { addListener: vi.fn(), removeListener: vi.fn() };
  (globalThis as unknown as { chrome: unknown }).chrome = {
    storage: {
      sync: { get: vi.fn(async () => ({})) },
      local: { get: vi.fn(async () => ({ [DEBUG_FLAG_KEY]: false })), set: vi.fn(async () => undefined) },
      onChanged
    },
    runtime: { sendMessage: vi.fn(async () => undefined) }
  };
}

async function loadContent(): Promise<void> {
  disposeActiveContent();
  vi.resetModules();
  activeContent = await import("./content");
}

const hidden = (element: Element | null): boolean =>
  element !== null &&
  (element.classList.contains("tathabbut-hidden") ||
    element.getAttribute("data-tathabbut-hidden") === "true" ||
    element.closest(".tathabbut-hidden") !== null);

// Nothing in the composer may be hidden, blurred, wrapped or marked.
function composerUntouched(composer: Element): void {
  expect(hidden(composer), "composer hidden").toBe(false);
  expect(composer.querySelectorAll(".tathabbut-hidden, .tathabbut-hidden-text").length).toBe(0);
  expect(composer.querySelectorAll(".tathabbut-reveal, .tathabbut-notice, .tathabbut-feedback").length).toBe(0);
  expect(composer.getAttribute("data-tathabbut-hidden")).toBeNull();
}

beforeEach(() => {
  disposeActiveContent();
  document.body.innerHTML = "";
  installChromeStub();
});

afterEach(() => {
  disposeActiveContent();
  document.body.innerHTML = "";
});

describe("the composer is never filtered", () => {
  it("leaves a draft holding a severe insult alone", async () => {
    document.body.innerHTML =
      '<div id="feed"><div role="article" id="post"><div class="post-body">Great match today</div>' +
      '<div id="composer" contenteditable="true">انت كسم شرموط</div></div></div>';
    await loadContent();
    const composer = document.getElementById("composer")!;
    await new Promise((resolve) => setTimeout(resolve, 300));
    composerUntouched(composer);
    expect(hidden(document.getElementById("post"))).toBe(false);
  });

  it("leaves a focused draft alone while the surrounding post is filtered", async () => {
    document.body.innerHTML =
      '<div id="feed"><div role="article" id="mixed"><div class="post-body">You are an idiot</div>' +
      '<div id="composer" contenteditable="true">انت كسم</div></div></div>';
    await loadContent();
    const composer = document.getElementById("composer")!;
    (composer as HTMLElement).focus();
    await new Promise((resolve) => setTimeout(resolve, 300));
    composerUntouched(composer);
    // The post body itself is still filtered; only the composer is spared.
    expect(hidden(document.querySelector("#mixed .post-body"))).toBe(true);
    expect(hidden(document.getElementById("mixed"))).toBe(false);
  });

  it("leaves a textarea draft alone", async () => {
    document.body.innerHTML = '<div id="feed"><textarea id="ta">انت كسم</textarea></div>';
    await loadContent();
    await new Promise((resolve) => setTimeout(resolve, 300));
    const ta = document.getElementById("ta")!;
    expect(hidden(ta)).toBe(false);
    expect(ta.getAttribute("data-tathabbut-hidden")).toBeNull();
  });

  it("does not treat contenteditable=false as a composer", async () => {
    // Lexical/Facebook mark non-editable islands inside an editor with
    // contenteditable="false". That is rendered content, not a draft: an
    // abusive post body carrying it must still be filtered, while the real
    // composer beside it stays untouched.
    document.body.innerHTML =
      '<div id="feed"><div role="article" id="mixed"><div class="post-body" contenteditable="false">You are an idiot</div>' +
      '<div id="composer" contenteditable="true">انت كسم</div></div></div>';
    await loadContent();
    await new Promise((resolve) => setTimeout(resolve, 300));
    composerUntouched(document.getElementById("composer")!);
    expect(hidden(document.querySelector("#mixed .post-body"))).toBe(true);
    expect(hidden(document.getElementById("mixed"))).toBe(false);
  });

  it("leaves a role=textbox draft alone", async () => {
    document.body.innerHTML =
      '<div id="feed"><div role="textbox" id="box"><span>انت كسم</span></div></div>';
    await loadContent();
    await new Promise((resolve) => setTimeout(resolve, 300));
    composerUntouched(document.getElementById("box")!);
  });
});
