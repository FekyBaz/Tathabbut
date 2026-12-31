# Chrome Web Store Listing Guide — Tathabbut (تثبّت)

## 1. Single Purpose Description
- **EN:** Locally filter and hide or replace abusive, threatening, or spammy comments and posts on Facebook directly in the user's browser.
- **AR:** تصفية وإخفاء أو استبدال التعليقات والمنشورات المسيئة أو المهددة أو الاحتيالية على فيسبوك محلياً داخل متصفح المستخدم.

---

## 2. Extension Name & Short Description (<= 132 chars)
- **Name:** `Tathabbut — تثبّت`
- **Short Description (AR):** إضافة محلية لحجب الشتائم والتهديدات والاحتيال على فيسبوك (خصوصاً اللهجة المصرية) مع خيار استبدالها بأذكار من أجر لا ينقطع.
- **Short Description (EN):** Local-first Facebook filter to hide profanity, threats & scams (with Egyptian Arabic focus), optionally replaced by Ajr reminders.

---

## 3. Detailed Description
### العربية
**تثبّت (Tathabbut)** هي إضافة خفيفة ومجانية تحمي تجربتك على فيسبوك من الشتائم والإهانات والتهديدات ومنشورات النصب والاحتيال، مع تركيز خاص على **اللغة العربية واللهجة المصرية** (بما في ذلك الفرانكو ومحاولات التحايل بتقطيع الحروف).

**أهم المميزات:**
- **خصوصية تامة 100%:** كل فحص وتصنيف النصوص يتم محلياً داخل متصفحك؛ لا تغادر نصوص المنشورات أو التعليقات جهازك أبداً.
- **تحكم كامل:** فعّل أو عطّل الفئات التي تريدها (الشتائم، خطاب الكراهية، التهديدات، الاحتيال)، واضبط حساسية الحجب، مع زر لإظهار المحتوى أو إعادة إخفائه في أي وقت.
- **تكامل اختياري مع «أجر لا ينقطع»:** يمكنك استبدال التعليقات المخفية بأذكار وأدعية معتمدة من منصة أجر لا ينقطع، مع دعم الوضع الداكن (Dark Mode).

### English
**Tathabbut** is a lightweight, privacy-first browser extension that filters profanity, personal insults, threats, and scam/spam content on Facebook, with dedicated support for **Arabic and Egyptian Arabic** (including Arabizi and obfuscated spellings).

**Key Features:**
- **100% Local Classification:** All text analysis happens locally in your browser; post and comment text never leaves your device.
- **Full User Control:** Toggle categories, adjust blocking sensitivity, and reveal or re-hide any filtered item with one click.
- **Optional Ajr Layanqate3 Integration:** Optionally replace hidden content with verified reminders/dhikr, with full Dark Mode support.

---

## 4. Permission Justifications
- **`storage`**: Used to save user filtering preferences (`chrome.storage.sync`) and local-only diagnostic counts, cached reminders, and optional pending view counts (`chrome.storage.local`).
- **`alarms`**: Used solely to schedule a 30-minute background flush of anonymous, aggregate view counts to Ajr Layanqate3 when the user explicitly opts in (`ajrContributeViews`).
- **`host_permissions` (`https://facebook.com/*`, `https://*.facebook.com/*`)**: Required to inject the local content script and stylesheet on Facebook pages to classify and hide/replace matching posts and comments.

---

## 5. Privacy Practices Tab
- **Does it collect/transmit user data?** No personal data, browsing history, or Facebook post/comment text ever leaves your device. Only if the user explicitly opts in to `ajrContributeViews` (default: `false`), the extension sends anonymous, aggregate reminder view counts (`{ views: { "<submission_uuid>": count } }`) every 30 minutes to `https://ajr-layanqate3.vercel.app/api/public/views` with `credentials: "omit"` and `referrerPolicy: "no-referrer"`. When `replaceWithAjr` is enabled, it fetches approved public reminders from the same host and caches them locally for 24 hours.
- **Public Privacy Policy URL:** `https://github.com/FekyBaz/Tathabbut/blob/main/docs/PRIVACY.md`
