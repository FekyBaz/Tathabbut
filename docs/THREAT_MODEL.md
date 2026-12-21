# Threat model — local-only Release Candidate

## Assets
User privacy, filtering integrity, browser functionality, settings, and accessible restore controls.

| Threat | Mitigation |
|---|---|
| Extracted content sent to an external classification service | All filtering runs 100% locally in the browser; no post/comment text, author names, or Facebook URLs ever leave the device. The MV3 package uses a `background.js` service worker with `storage` and `alarms` permissions only, with no remote classifier and no optional host permissions. |
| Optional reminder/view-count integration leaking user data | When `replaceWithAjr` is enabled, approved public reminders are fetched from `https://ajr-layanqate3.vercel.app` and cached locally for 24 hours (`credentials: "omit"`, `referrerPolicy: "no-referrer"`). Anonymous batched view counts (`ajrContributeViews`) are strictly opt-in (`default: false`), flushed via `chrome.alarms` only when enabled, and transmit only `{ "<submission_uuid>": count }` with zero page text or Facebook context. |
| Overbroad page access | Static host access is limited to HTTPS Facebook hosts; content selectors operate on visible supported text. |
| False positives or false negatives | Conservative local patterns, user settings, REVIEW behavior, manual reveal, regression tests, and evaluation reports. |
| Facebook DOM changes | Defensive selectors and synthetic fixtures; live compatibility remains unverified until manual browser testing. |
| Settings sync mistaken for content transfer | Only preferences are stored in `chrome.storage.sync`; no extracted comment text is included. Browser Sync may sync those preferences through the user's account. |
| Stale remote setting from older versions | The current local flow ignores legacy API URL fields; the popup removes the field from synced settings and attempts to revoke its saved optional origin permission. |
| Oversized or hostile page content | Text length cap, local parsing/normalization, bounded work queue; no remote parser or service is involved. |
| A user keyword misused as a pattern (regular-expression injection, ReDoS) | Custom keywords are normalized, fully regex-escaped and only then wrapped in Unicode letter lookarounds; no character the user types can become regex syntax, quantifier or alternation. Matching is a literal scan bounded by 50 terms × 60 characters over a page text that is already capped at 4000 characters, and a regression test asserts it stays linear on adversarial input. |
| A mute list read as an accuracy claim | A custom keyword is the reader's instruction, not classification evidence: it carries no category, is not counted as abuse, does not alter any built-in rule, threshold or lexicon, and hides through the same reversible presentation with its own `custom-term` reason. |

## Out of scope
Compromised browser/OS, normal Facebook and browser traffic, other extensions, proving truth or intent from text alone, Facebook moderation enforcement, and image/video/private-message filtering.
