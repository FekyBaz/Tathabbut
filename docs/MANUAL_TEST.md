# Manual validation checklist

Automated checks cannot reproduce Facebook's live DOM, a logged-in profile, browser extension permissions, or long-session behavior. Record the exact artifact checksum and browser versions for any manual run. Never include real post text, author names, or profile links in the report.

## Install and inspect

- [ ] Install the extracted package in Chrome from `chrome://extensions/`.
- [ ] Install the same package in Brave from `brave://extensions/`.
- [ ] Enable Tathabbut and confirm the browser reports no manifest or script errors.
- [ ] Confirm the popup has no API URL or remote classification controls.
- [ ] Confirm the installed package manifest has only `storage`, `alarms`, and Facebook host access, plus the `background.js` service worker; no optional origins.
- [ ] Confirm default filtering is on, all four categories are selected, and the blocking-sensitivity slider reads 67% (the stored threshold 0.85 shown in diagnostics).

## Local filtering behavior

Use self-authored or otherwise consent-safe examples only.

- [ ] Confirm a benign neutral item stays visible (ALLOW).
- [ ] Confirm one documented high-specificity harassment example is hidden (HIDE).
- [ ] Confirm an ambiguous contextual example stays visible for review (REVIEW).
- [ ] Reveal a hidden item and confirm its text is restored.
- [ ] Change a filtering setting (sensitivity, categories, keywords) and confirm content is re-evaluated; change only the language or diagnostics toggle and confirm a manually revealed item stays revealed with re-labelled controls.
- [ ] Restart the browser and confirm preferences persist.
- [ ] Enable diagnostics and confirm status updates; disable diagnostics afterwards.
- [ ] Observe a long feed for responsiveness, memory growth, and queue backpressure.
- [ ] Inspect the page console for errors and confirm no Tathabbut network request sends extracted content.
- [ ] Confirm the old API URL setting is removed on first popup open after upgrading; note any permission cleanup warning.
- [ ] Add a custom keyword in the popup, confirm it appears as a removable chip with the `1/50` counter, reload the popup, and confirm the keyword is still there.
- [ ] Confirm a comment containing that keyword is hidden with the same notice, reveal button and verdict control as a rule hide, that the popup's **Last outcome** reads as a custom keyword, and that reveal and re-hide both work.
- [ ] Confirm the keyword does not hide a different word that merely contains it, and that removing the chip brings the item back on the next scan.
- [ ] On a hidden item, answer the verdict control ("صح" or "غلط") and confirm it turns into a short confirmation and cannot be answered twice.
- [ ] Confirm the reveal button still works after answering, and that the exported JSON (popup → "تصدير الأحكام") contains the hidden text, the verdict, and the rule identifiers, with no URL, author, or account data.
- [ ] Confirm the export warning is visible next to the export button in both Arabic and English.
- [ ] With storage unavailable (or a rejected write), answering must show the "not saved" message and leave both buttons usable, and the verdict must not appear in the popup count.

## DOM surface measurement (live capture required before selector changes)

Discovery is structural: `role="article"`, comment units, standalone text
blocks and the mobile/SSR text component, wherever they appear. The surfaces
below are **not** proven to use those shapes, so no selector targets them
yet. For each one, on a logged-in test profile with self-authored content,
record only the structure — ancestor chain of roles/`data-testid`/
`data-mcomponent`, whether the text sits inside `role="button"`, and whether
it is carried in `aria-label`/`alt`/`title` instead of text nodes. Never
record real post text, names, or links. A surface earns a selector only from
its capture, kept as narrow as the capture allows, with a fixture test.

- [ ] Overlay reel comments (not the side panel, which reuses article units).
- [ ] Stories (caption and reply text).
- [ ] Search-result snippets.
- [ ] Notifications list items.
- [ ] Messenger chat bubbles on facebook.com (messenger.com is out of host permissions).
- [ ] Profile bio / intro text.
- [ ] Watch surface comments.
- [ ] Image `alt` text and `aria-label`-only text on cards.
- [ ] Any shadow DOM or iframe carrying feed text.

Until a box is checked with a capture attached to the change, treat that
surface as uncovered rather than guessing a selector for it.

## Platform coverage record

For each browser, record PASS / FAIL / NOT TESTED for install, popup, local filtering, reveal, settings persistence, long-feed behavior, console errors, and `background.js` service-worker errors. A successful synthetic fixture run is not live Facebook validation. Do not claim Facebook compatibility unless the relevant checks were performed against a real logged-in test profile.

## Development-only lifecycle diagnostics

To inspect observer/listener disposal, the opt-in `tathabbutLifecycleDebug` local-storage flag can be enabled on the Facebook origin. This is a developer diagnostic, not proof of browser back/forward-cache behavior. It logs lifecycle metadata, not post text. The flag can be removed from the page's local storage after the check.
