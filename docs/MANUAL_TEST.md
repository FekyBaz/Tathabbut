# Manual validation checklist

Automated checks cannot reproduce Facebook's live DOM, a logged-in profile, browser extension permissions, or long-session behavior. Record the exact artifact checksum and browser versions for any manual run. Never include real post text, author names, or profile links in the report.

## Install and inspect

- [ ] Install the extracted package in Chrome from `chrome://extensions/`.
- [ ] Install the same package in Brave from `brave://extensions/`.
- [ ] Enable Tathabbut and confirm the browser reports no manifest or script errors.
- [ ] Confirm the popup has no API URL or remote classification controls.
- [ ] Confirm the installed package manifest declares `storage` and `alarms` permissions, Facebook HTTPS host access only, no optional host permissions, and the MV3 `background.js` service worker (`background.service_worker`).
- [ ] Confirm default filtering is on, all four category toggles are present and checked (`harassment`، `hate`، `threats`، `spam`), and the threshold is 85%.
- [ ] Confirm the `replaceWithAjr` and `ajrContributeViews` toggles are off by default, and that anonymous view-count contribution requires explicit opt-in.

## Local filtering behavior

Use self-authored or otherwise consent-safe examples only.

- [ ] Confirm a benign neutral item stays visible (ALLOW).
- [ ] Confirm one documented high-specificity harassment example is hidden (HIDE).
- [ ] Confirm an ambiguous contextual example stays visible for review (REVIEW).
- [ ] Verify all four category toggles individually: uncheck one category (including `hate`), save, reopen the popup, and confirm that category remains unchecked and its matching example is no longer hidden; repeat for each of `harassment`, `hate`, `threats`, and `spam`, then re-enable all four and confirm they persist.
- [ ] Switch between Arabic and English and confirm all four category labels update correctly (`الشتائم والإهانات الشخصية` / `خطاب الكراهية والعنصرية` / `التهديدات بالعنف` / `الاحتيال والمحتوى المزعج` and their English equivalents).
- [ ] Reveal a hidden item and confirm its text is restored.
- [ ] Change settings and confirm content is re-evaluated.
- [ ] Restart the browser and confirm preferences persist.
- [ ] Enable diagnostics and confirm status updates; disable diagnostics afterwards.
- [ ] Observe a long feed for responsiveness, memory growth, and queue backpressure.
- [ ] Inspect the page console and network activity for errors and confirm no Tathabbut request sends post/comment text, author names, or Facebook URLs. Only when explicitly enabled, confirm optional Ajr Layanqate3 reminder cards are cached locally for 24 hours and opt-in batched anonymous aggregate view counts (default off) go to `https://ajr-layanqate3.vercel.app` with no text, links, or personal identifiers.
- [ ] Confirm the old API URL setting is removed on first popup open after upgrading; note any permission cleanup warning.
- [ ] On a hidden item, answer the verdict control ("صح" or "غلط") and confirm it turns into a short confirmation and cannot be answered twice.
- [ ] Confirm the reveal button still works after answering, and that the exported JSON (popup → "تصدير الأحكام") contains the hidden text, the verdict, and the rule identifiers, with no URL, author, or account data.
- [ ] Confirm the export warning is visible next to the export button in both Arabic and English.
- [ ] With storage unavailable (or a rejected write), answering must show the "not saved" message and leave both buttons usable, and the verdict must not appear in the popup count.

## Platform coverage record

For each browser, record PASS / FAIL / NOT TESTED for install, popup (including all four category toggles), local filtering, reveal, settings persistence, long-feed behavior, console errors, and background service-worker errors. A successful synthetic fixture run is not live Facebook validation. Do not claim Facebook compatibility unless the relevant checks were performed against a real logged-in test profile.

## Development-only lifecycle diagnostics

To inspect observer/listener disposal, the opt-in `tathabbutLifecycleDebug` local-storage flag can be enabled on the Facebook origin. This is a developer diagnostic, not proof of browser back/forward-cache behavior. It logs lifecycle metadata, not post text. The flag can be removed from the page's local storage after the check.
