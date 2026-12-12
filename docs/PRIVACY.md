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

- **What is stored, in `chrome.storage.local` under `tathabbutFeedbackVerdicts`:** the hidden text (whitespace-collapsed, capped at 1000 characters), your verdict, the categories and rule identifiers that fired, the rule-strength threshold, the interface language, the extension version, and the time you answered. At most 500 verdicts are kept; the oldest are dropped first, and answering again for the same text replaces the earlier verdict. If the write fails, the extension says the verdict was not saved and leaves the control available to retry.
- **The stored text may contain personal information.** The comment is saved as its author wrote it, so it can contain a name, an @mention, a phone number, an address, or anything else they typed. The extension does not strip or anonymise it, because a label without its text cannot be used to train or measure anything.
- **No author, account, or page metadata is collected.** A verdict contains no page URL, no post or comment identifier, no author name or handle, no profile link, and nothing about your own account or the page you were reading. This is narrower than "no personal data": the text is the comment's content, and it is personal to whoever wrote it.
- **Nothing is transmitted.** There is no upload path for verdicts: the extension sends no verdict anywhere, and no background job reads them. Data leaves the device only if you export the file and then share it yourself.
- **You control the data.** The popup shows how many verdicts are stored, warns next to the export button that the file contains the comment text and may include personal information, and offers "تصدير الأحكام" (export, which writes a JSON file to your computer through the browser's own download) and "مسح الأحكام" (clear, which deletes them). Removing the extension deletes the stored verdicts with the rest of its local storage.
