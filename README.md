<p align="center">
  <img src="extension/icons/icon-128.png" width="96" alt="Tathabbut logo" />
</p>

<h1 align="center">تَثَبُّت · Tathabbut</h1>

<p align="center">
  <strong>إضافة متصفح تحمي خصوصيتك وتُخفي أو تستبدل المحتوى المسيء على فيسبوك محلياً 100%</strong><br />
  <strong>A privacy-first, reversible text filter for Facebook feeds — 100% local classification.</strong>
</p>

---

## Key Features · المزايا الرئيسية

- **100% Local Classification · تصنيف محلي بالكامل:** All text extraction, normalization, and classification run locally in your browser. No post text, comment text, author names, or Facebook URLs ever leave your device.
- **Arabic, Egyptian Dialect, Arabizi & English · دعم العربية واللهجة المصرية والفرانكو:** Dedicated rules for Egyptian Arabic profanity, obfuscated/split letters, Arabizi, threats, hate speech, and scam/spam patterns.
- **Tiered Sensitivity & Controls · حساسية حجب متدرجة:** Adjust blocking sensitivity (`50%–100%`), toggle categories, and reveal or re-hide any item with one click.
- **Your Own Muted Keywords · كلماتك المخصصة للحجب:** Up to 50 words or phrases of your own, matched locally as whole words with Arabic spelling variants (أ/ا, ة/ه) and English case-insensitivity, and hidden through the same reversible notice. Literal matching only — a term is never treated as a pattern, and the list is kept in `chrome.storage.sync` with your other preferences.
- **Optional Ajr Layanqate3 Integration · تكامل اختياري مع أجر لا ينقطع:** Optionally replace hidden content with verified reminders from [أجر لا ينقطع (Ajr Layanqate3)](https://github.com/FekyBaz/ajr_layanqate3) cached locally for 24 hours.
- **Dark & Light Mode + Local Diagnostics · الوضع الداكن والفاتح وسجل فحص محلي:** Supports Dark/Light themes and an opt-in local-only diagnostic counter (numbers only, no text).

---

## Privacy & Permissions · الخصوصية والصلاحيات

- **`storage`:** `chrome.storage.sync` for user preferences; `chrome.storage.local` for local diagnostic counts, 24h cached reminders, and optional pending view counts.
- **`alarms`:** Used only when `ajrContributeViews` (default: `false`, opt-in) is enabled, to flush anonymous aggregate view counts (`{ views: { "<uuid>": count } }`) every 30 minutes with `credentials: "omit"` and `referrerPolicy: "no-referrer"`.
- **Host access (`facebook.com` & `*.facebook.com`):** Used solely to inject the local content script and stylesheet on Facebook pages.

See [Privacy Policy](docs/PRIVACY.md), [Chrome Web Store Listing](docs/STORE_LISTING.md), [Responsible Filtering](docs/RESPONSIBLE_FILTERING.md), and [Threat Model](docs/THREAT_MODEL.md).

---

## Also in this repository · أيضاً في هذا المستودع

`android/` holds the Android app: an `AccessibilityService` that reads Facebook's accessibility node
tree and covers the comments the same rules would hide. It is a separate client, not a second copy of
the extension, and it is proven on an emulator against a fixture rather than against Facebook on a
phone.

---

## Install · التثبيت

1. Download the single release zip from the [latest GitHub Release](https://github.com/FekyBaz/Tathabbut/releases/latest) (or build from source below).
2. Open `chrome://extensions/` (or `brave://extensions/`).
3. Enable **Developer mode**, click **Load unpacked**, and select the extracted folder (or `extension/dist`).

### Firefox Support · دعم فايرفوكس

Firefox is a release asset again (`tathabbut-firefox-<version>.zip` on each GitHub Release, or built locally via `npm run build:firefox`). Until AMO signing is in place, install it honestly as a **temporary add-on**:

1. Download and extract `tathabbut-firefox-<version>.zip` from the [latest GitHub Release](https://github.com/FekyBaz/Tathabbut/releases/latest) (or run `npm run build:firefox`).
2. Open `about:debugging#/runtime/this-firefox` in Firefox.
3. Click **Load Temporary Add-on...** and select `manifest.json` from the extracted folder (or `extension/dist-firefox/manifest.json`). Note: temporary add-ons are removed when Firefox restarts.

## Build, Test & Package · البناء والاختبار والتغليف

```bash
cd extension
npm ci
npm test
npm run typecheck
npm run build
npm run build:firefox
npm run package:release
```

## Contributing & Security · المساهمة والأمان

See [CONTRIBUTING.md](CONTRIBUTING.md), [CODE_OF_CONDUCT.md](CODE_OF_CONDUCT.md), [SECURITY.md](SECURITY.md), and [LICENSE](LICENSE) (MIT).
