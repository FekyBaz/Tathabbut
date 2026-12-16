"""Tathabbut mobile-web lab: the real built extension in a real browser that
identifies itself as an Android phone, against the MWeb fixture shape.

This is NOT an Android emulator. It is Chromium with an Android user agent, a
412x915 CSS viewport, touch input and a 2.6 device pixel ratio, which is what
m.facebook.com uses to decide which DOM to serve. What it proves: the content
script discovers and hides in the mobile row structure, the controls render
inside a phone-width viewport without horizontal overflow, and reveal works.
What it does not prove: behaviour on a real device, or against the live
logged-in m.facebook.com DOM (that needs a session this environment does not
have).

Run from extension/:
    python smoke/mobile_lab.py [--headless] [--dist DIR] [--out DIR]

Exit codes: 0 all green, 1 assertion failures, 2 infrastructure failure.
"""

import argparse
import json
import os
import sys
from datetime import datetime, timezone
from pathlib import Path

SMOKE_DIR = Path(__file__).resolve().parent
EXT_DIR = SMOKE_DIR.parent
FIXTURE = SMOKE_DIR / "mobile.html"
DEFAULT_OUT = SMOKE_DIR / "artifacts"

ANDROID_UA = (
    "Mozilla/5.0 (Android 14; Mobile; rv:132.0) Gecko/132.0 Firefox/132.0"
)
MOBILE_HOST = "https://m.facebook.com/"

# Ids that must end up hidden, and ids that must stay visible, at the default
# 85% threshold. Text lives in the fixture; nothing here is real user content.
MUST_HIDE_TEXT = ["post-2-text", "comment-1-text", "comment-3-text", "reply-1-text", "comment-5-text",
                  "comment-5-text-dup"]
MUST_STAY_VISIBLE_TEXT = ["post-1-text", "comment-2-text", "comment-4-text"]
MUST_STAY_VISIBLE_ROWS = ["mscreen", "vscroller", "row-post-1", "row-comment-2", "row-comment-4"]


def main():
    parser = argparse.ArgumentParser(description="Tathabbut mobile-web lab")
    parser.add_argument("--headless", action="store_true")
    parser.add_argument("--dist", default=os.environ.get("TATHABBUT_DIST", str(EXT_DIR / "dist")))
    parser.add_argument("--out", default=str(DEFAULT_OUT))
    parser.add_argument("--tag", default="mobile")
    args = parser.parse_args()

    dist = Path(args.dist)
    if not (dist / "manifest.json").exists():
        print("LAB FAIL: no built extension at %s (run npm run build)" % dist)
        return 2
    out = Path(args.out)
    out.mkdir(parents=True, exist_ok=True)
    fixture_html = FIXTURE.read_text(encoding="utf-8")

    try:
        from playwright.sync_api import sync_playwright
    except Exception as exc:  # pragma: no cover - environment problem
        print("LAB FAIL: playwright unavailable: %s" % exc)
        return 2

    results = []

    def check(sid, expected, actual, detail=""):
        ok = expected == actual
        results.append({"id": sid, "expected": expected, "actual": actual, "pass": ok, "detail": detail})
        return ok

    report = {"generatedAt": datetime.now(timezone.utc).isoformat(), "mode": "mobile-ua",
              "userAgent": ANDROID_UA, "viewport": "412x915 dpr2.6 touch", "dist": str(dist)}

    with sync_playwright() as p:
        ctx = p.chromium.launch_persistent_context(
            "",
            headless=bool(args.headless),
            args=[
                "--disable-extensions-except=" + str(dist),
                "--load-extension=" + str(dist),
            ],
            user_agent=ANDROID_UA,
            viewport={"width": 412, "height": 915},
            device_scale_factor=2.6,
            is_mobile=True,
            has_touch=True,
        )
        page = ctx.new_page()
        page.route("https://*.facebook.com/*",
                   lambda route: route.fulfill(body=fixture_html, content_type="text/html"))
        page.goto(MOBILE_HOST, wait_until="domcontentloaded")
        page.wait_for_timeout(1200)

        # Wait until the content script has actually evaluated something.
        control = ctx.new_page()
        control.goto("chrome://extensions/", wait_until="domcontentloaded")
        ext_id = control.evaluate("""() => {
            const root = document.querySelector('extensions-manager').shadowRoot;
            const list = root.querySelector('extensions-item-list').shadowRoot;
            const item = list.querySelector('extensions-item');
            return item ? item.id : null;
        }""")
        report["extensionId"] = ext_id
        status_page = ctx.new_page()
        status_page.goto("chrome-extension://%s/popup.html" % ext_id, wait_until="domcontentloaded")

        def read_status():
            raw = status_page.evaluate("chrome.storage.local.get('tathabbutStatus').then(r => JSON.stringify(r))")
            return json.loads(raw).get("tathabbutStatus", {})

        evaluated = 0
        for _ in range(30):
            try:
                evaluated = read_status().get("evaluated", 0)
            except Exception:
                evaluated = 0
            if evaluated:
                break
            page.wait_for_timeout(500)
        check("content-script-evaluated", True, evaluated > 0, "evaluated=%s" % evaluated)

        page.wait_for_timeout(2500)
        report["status"] = read_status()

        page.screenshot(path=str(out / (args.tag + "-before.png")), full_page=True)

        hidden_text_ids = page.evaluate("""() => {
            const out = [];
            document.querySelectorAll('.tathabbut-hidden').forEach(el => {
                const t = (el.querySelector('.tathabbut-hidden-text') || el).textContent || '';
                out.push({id: el.id || null, cls: el.className, text: t.trim().slice(0, 60)});
            });
            return out;
        }""")
        report["hiddenElements"] = hidden_text_ids
        hidden_ids = {item["id"] for item in hidden_text_ids if item["id"]}

        for element_id in MUST_HIDE_TEXT:
            visible = page.locator("#" + element_id).is_visible()
            check("hides:" + element_id, False, visible, "text still visible" if visible else "")
        for element_id in MUST_STAY_VISIBLE_TEXT:
            visible = page.locator("#" + element_id).is_visible()
            check("keeps:" + element_id, True, visible)
        for element_id in MUST_STAY_VISIBLE_ROWS:
            check("row-not-hidden:" + element_id, False, element_id in hidden_ids)

        # A hidden comment must not leave its row's avatar/name as a ghost box.
        ghost_rows = page.evaluate("""() => {
            const rows = [];
            document.querySelectorAll('[data-mcomponent="MContainer"]').forEach(row => {
                if (row.classList.contains('tathabbut-hidden')) return;
                const areas = row.querySelectorAll('[data-mcomponent="ServerTextArea"]');
                if (!areas.length) return;
                let visibleAreas = 0, hiddenAreas = 0;
                areas.forEach(a => {
                    if (a.closest('.tathabbut-hidden')) hiddenAreas += 1;
                    else if (a.offsetParent !== null) visibleAreas += 1;
                });
                if (hiddenAreas > 0 && visibleAreas === 0) rows.push(row.id || row.className);
            });
            return rows;
        }""")
        report["ghostRows"] = ghost_rows
        check("no-ghost-rows", [], ghost_rows, "rows left visible with no readable text")

        # Controls must fit the phone viewport: no horizontal overflow.
        overflow = page.evaluate("""() => {
            const vw = document.documentElement.clientWidth;
            const bad = [];
            document.querySelectorAll('.tathabbut-reveal, .tathabbut-notice, .tathabbut-feedback, .tathabbut-rehide')
              .forEach(el => {
                const r = el.getBoundingClientRect();
                if (r.width === 0) return;
                if (r.right > vw + 1 || r.left < -1) bad.push({cls: el.className, left: Math.round(r.left), right: Math.round(r.right), vw});
              });
            return {scrollWidth: document.documentElement.scrollWidth, clientWidth: vw, overflowing: bad};
        }""")
        report["layout"] = overflow
        check("no-horizontal-overflow", True, overflow["scrollWidth"] <= overflow["clientWidth"] + 1,
              "scrollWidth=%s clientWidth=%s" % (overflow["scrollWidth"], overflow["clientWidth"]))
        check("controls-inside-viewport", [], overflow["overflowing"])

        # Touch target size: a control smaller than 24px high is hard to tap.
        small = page.evaluate("""() => {
            const small = [];
            document.querySelectorAll('.tathabbut-reveal, .tathabbut-feedback-btn').forEach(el => {
                const r = el.getBoundingClientRect();
                if (r.height > 0 && r.height < 24) small.push({cls: el.className, h: Math.round(r.height)});
            });
            return small;
        }""")
        report["smallTargets"] = small
        check("touch-targets", [], small)

        # Reveal restores the text and leaves a re-hide control.
        reveal = page.locator(".tathabbut-reveal").first
        if reveal.count() > 0:
            reveal.click()
            page.wait_for_timeout(600)
            report["afterRevealHiddenCount"] = page.locator(".tathabbut-hidden").count()
            check("reveal-works", True, page.locator(".tathabbut-rehide").count() >= 1)
            page.screenshot(path=str(out / (args.tag + "-after-reveal.png")), full_page=True)

            # The re-hide control must put the item back, not just disappear. A
            # mobile text run is its own unit, so the reveal leaves its text
            # unchanged and a rescan alone would skip it.
            rehide = page.locator(".tathabbut-rehide").first
            if rehide.count() > 0:
                rehide.click()
                page.wait_for_timeout(600)
                report["afterRehideHiddenCount"] = page.locator(".tathabbut-hidden").count()
                check("rehide-works", True, report["afterRehideHiddenCount"] > report["afterRevealHiddenCount"],
                      "hidden after reveal=%s, after re-hide=%s" % (
                          report["afterRevealHiddenCount"], report["afterRehideHiddenCount"]))
                page.screenshot(path=str(out / (args.tag + "-after-rehide.png")), full_page=True)
            else:
                check("rehide-works", True, False, "no re-hide control found")
        else:
            check("reveal-works", True, False, "no reveal control found")

        # A viewport crop of the first hidden comment, for a human to eyeball.
        first_hidden = page.locator(".tathabbut-hidden").first
        if first_hidden.count() > 0:
            try:
                first_hidden.scroll_into_view_if_needed()
                page.wait_for_timeout(300)
                page.screenshot(path=str(out / (args.tag + "-hidden-closeup.png")))
            except Exception as exc:
                report["closeupError"] = str(exc)[:200]

        ctx.close()

    failed = [r for r in results if not r["pass"]]
    report["scenarios"] = results
    report["summary"] = {"total": len(results), "passed": len(results) - len(failed), "failed": len(failed)}
    (out / (args.tag + "-report.json")).write_text(json.dumps(report, indent=1, ensure_ascii=False), encoding="utf-8")

    print("=== Tathabbut mobile lab (%s) ===" % ("headless" if args.headless else "headed"))
    print("status: evaluated=%s hidden=%s articles=%s" % (
        report["status"].get("evaluated"), report["status"].get("hidden"), report["status"].get("articlesFound")))
    print("hidden elements: %s" % json.dumps(report["hiddenElements"], ensure_ascii=False))
    print("ghost rows: %s" % json.dumps(report["ghostRows"], ensure_ascii=False))
    print("layout: %s" % json.dumps(report["layout"], ensure_ascii=False))
    for item in results:
        if not item["pass"]:
            print("FAIL [%s] expected=%s actual=%s %s" % (item["id"], item["expected"], item["actual"], item["detail"]))
    print("scenarios: %d passed=%d failed=%d" % (len(results), len(results) - len(failed), len(failed)))
    print("screenshots: %s" % out)
    return 0 if not failed else 1


if __name__ == "__main__":
    sys.exit(main())
