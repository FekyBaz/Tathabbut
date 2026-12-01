# Privacy Policy — Tathabbut (تثبّت)

## 1. Local-First Content Classification
All text extraction, normalization, classification, and hiding/revealing run **100% locally in your browser**. Post text, comment text, author names, and Facebook page URLs never leave your device.

## 2. Permissions & Purpose
- **`storage`**:
  - `chrome.storage.sync`: Stores user preferences (`enabled`, `enabledCategories`, `threshold`, `language`, `replaceWithAjr`, `ajrContributeViews`).
  - `chrome.storage.local`: Stores local diagnostic counts (`tathabbutStatus`), debug flag (`tathabbutDebug`), cached Ajr Layanqate3 reminders (`ajrCachedItems`, `ajrCachedAt`), and temporary pending view counts (`ajrPendingViews`).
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
