# Privacy Policy — Tathabbut (تثبّت)

## 1. Local-First Content Classification
All text extraction, normalization, classification, and hiding/revealing run **100% locally in your browser**. Post text, comment text, author names, and Facebook page URLs never leave your device.

## 2. Permissions & Purpose
- **`storage`**:
  - `chrome.storage.sync`: Stores user preferences (`enabled`, `enabledCategories`, `threshold`, `language`, `replaceWithAjr`, `ajrContributeViews`).
  - `chrome.storage.local`: Stores local diagnostic counts (`tathabbutStatus`), debug flag (`tathabbutDebug`), cached Ajr Layanqate3 reminders (`ajrCachedItems`, `ajrCachedAt`), temporary pending view counts (`ajrPendingViews`), and the verdicts you record on hidden items (`tathabbutFeedbackVerdicts`, see section 5).
- **`alarms`**:
  - Used only when the user explicitly opts in to `ajrContributeViews` to flush anonymous aggregate view counts every 30 minutes.
- **Host permissions (`https://facebook.com/*`, `https://*.facebook.com/*`)**:
  - Used exclusively to inject the local content script and CSS on Facebook pages so harmful text can be hidden or replaced locally.

## 3. Optional Integration with Ajr Layanqate3 (`https://ajr-layanqate3.vercel.app`)
- **Replacing hidden content with reminders (`replaceWithAjr`, default: `false`)**:
  - When enabled, the extension fetches approved public reminders (`GET /api/public/submissions?limit=50&sort=random`) using `credentials: "omit"` and `referrerPolicy: "no-referrer"`, and caches them locally for 24 hours. When disabled or offline, no network request is made.
- **Anonymous view counter (`ajrContributeViews`, default: `false` / Opt-in)**:
  - Disabled by default. Only when explicitly enabled by the user, the background service worker sends anonymous aggregate counts every 30 minutes (`POST /api/public/views` with `{ views: { "<submission_uuid>": count } }`) using `credentials: "omit"` and `referrerPolicy: "no-referrer"`. No text, cookies, user IDs, or Facebook context are ever transmitted.
  - Turning off `ajrContributeViews` or `replaceWithAjr` immediately stops recording/sending and clears `ajrPendingViews`.

## 4. User Controls
Users can enable/disable filtering, choose categories, adjust blocking sensitivity, toggle Ajr Layanqate3 replacement and anonymous view contribution, and reveal or re-hide any hidden item at any time.

## 5. Verdicts you record on hidden items (optional, local)

Every hidden item carries a small control asking whether hiding it was right ("صح" / "غلط"). Answering is optional, and an unanswered control does nothing.

- **What is stored, in `chrome.storage.local` under `tathabbutFeedbackVerdicts`:** the hidden text (whitespace-collapsed, capped at 1000 characters), your verdict, the categories and rule identifiers that fired, the rule-strength threshold, the interface language, the extension version, and the time you answered. At most 500 verdicts are kept; the oldest are dropped first. Answering again for the same text replaces the earlier verdict.
- **What is never stored:** the page URL, the post or comment author, user names, Facebook identifiers, your account details, or anything about the page you were on. The record holds the text and the decision, nothing else.
- **Nothing is transmitted.** There is no upload path for verdicts: the extension sends no verdict anywhere, and there is no background job that reads them.
- **You control the data.** The popup shows how many verdicts are stored and offers "تصدير الأحكام" (export, which writes a JSON file to your computer through the browser's own download) and "مسح الأحكام" (clear, which deletes them). Removing the extension deletes the stored verdicts with the rest of its local storage.
