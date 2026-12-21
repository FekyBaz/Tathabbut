# Repository review — suggested improvements (2026-12-21)

A review artifact, not project documentation. Triage it, act on what is useful, then delete it
or fold the accepted items into `docs/ROADMAP.md`.

Everything below was verified in a clean checkout of `main` at `95bb349` (branch
`arena/66c15a3e-tathabbut`), on Node 22.22.3 / Python 3.11.

**Measured baseline (all green):**

| Check | Result |
| --- | --- |
| `npm ci && npx vitest run` | 841 tests, 37 files, pass (≈41 s) |
| `tsc --noEmit` | clean |
| `npm run build` (`vite` + `verify-dist`) | pass — `content.js` 75.9 kB raw / 25.3 kB gzip |
| `ruff check . && pytest` (backend) | 54 tests, pass, lint clean |
| Statement / branch coverage (extension) | **93.2 % / 83.3 %** (measured with `@vitest/coverage-v8`, not currently in the repo) |
| `npm audit` (dev graph) | **5 advisories: 3 critical, 1 high, 1 moderate** |
| `npm audit --omit=dev` | 0 (no production dependencies) |

The engineering discipline here is well above average: frozen eval cycles with before/after
numbers, a generated Android rule port with a drift gate, an artifact verifier that asserts the
shipped manifest, and honest "this is emulator evidence, not field evidence" wording. The
suggestions below are about closing the gaps that discipline has not covered yet.

---

## P0 — claims that no longer match the artifact

### 1. Several shipped/front-door docs describe a package that no longer exists

`extension/manifest.json` now declares a background service worker and the `alarms` permission:

```json
"permissions": ["storage", "alarms"],
"background": { "service_worker": "background.js", "type": "module" }
```

But these still say the opposite:

| File:line | Stale claim | Reality |
| --- | --- | --- |
| `docs/MANUAL_TEST.md:11` | "manifest has only `storage` and Facebook host access; **no … background service worker**" | `background.js` ships, `alarms` is declared |
| `docs/MANUAL_TEST.md:35` | "the local package **should not have a service worker**" | it does, and it is required for the Ajr cache + view flush |
| `docs/THREAT_MODEL.md:8` | "no remote classifier, external endpoint configuration, **background service worker**, or optional host permissions" | `https://ajr-layanqate3.vercel.app` is contacted when the user opts in |
| `docs/OWNERSHIP_AND_LICENSING_AUDIT.md:110` | "`content.ts` sends extracted text to the service worker when `apiUrl` is configured" | `apiUrl`/remote classify path is gone; `verify-dist` now *fails* on it |
| `docs/OWNERSHIP_AND_LICENSING_AUDIT.md:118` | "Remove the background service worker if it has no remaining local purpose; it currently exists for remote fetch only" | the worker's purpose is now Ajr cache + opt-in view flush |
| `docs/ROADMAP.md:14` | "البنية الآن **local-only** (بدون background/remote-api في الحزمة)" | background is in the package |
| `docs/RC1_INDEPENDENT_REVIEW.md:39` | "no `background` service worker … ZIP contains no … background implementation files" | true of that RC, false of today's package |
| `README.md` "Privacy & Permissions" | lists `storage` + `alarms` + host access, never mentions the service worker | readers cannot reconcile it with the store listing |

This matters more than ordinary doc rot because **`MANUAL_TEST.md`, `THREAT_MODEL.md`,
`PRIVACY.md` and `RESPONSIBLE_FILTERING.md` are copied into `dist/` and shipped to users**, and
because the manual checklist is the release gate: a tester following line 11 today would record
a FAIL against a correct package.

Suggested fix (two parts, cheap):

1. Make `README.md` the single front door: one "Permissions & network" table listing
   `storage`, `alarms`, the two Facebook host patterns, the service worker's two jobs, and the
   one third-party origin, each with the opt-in that enables it. Then point the other docs at it
   instead of restating it.
2. Turn the claim into a test instead of prose. `src/manifest.test.ts` already exists; extend it
   to read the docs that ship and assert they mention every declared permission and the worker:

```ts
// src/docs-claims.test.ts (sketch)
import { readFileSync } from "node:fs";
import manifest from "../manifest.json";

const SHIPPED_DOCS = ["../docs/PRIVACY.md", "../docs/THREAT_MODEL.md", "../docs/MANUAL_TEST.md"];

it("shipped docs mention every permission the manifest declares", () => {
  for (const doc of SHIPPED_DOCS) {
    const text = readFileSync(new URL(doc, import.meta.url), "utf8");
    for (const permission of manifest.permissions) expect(text).toContain(permission);
    if (manifest.background) expect(text.toLowerCase()).toContain("service worker");
  }
});
```

Also add a `Superseded 2026-12-XX, see <commit>` banner to `RC1_INDEPENDENT_REVIEW.md` and the two
`STABLE_1_0_*` audits and move them to `docs/audits/` — they are good evidence but they read as
current state.

### 2. Dev toolchain has 3 critical advisories, one of them an RCE in the dev server

```
vite       4.0.0 - 6.4.5   critical   server.fs.deny bypass; network-exposed dev server RCE (GHSA-p4f5-76q4-ffq7)
vitest     0.0.95 - 4.1.10 critical   path traversal / code injection via mocks
tinypool   <= 2.1.1        critical   prototype-pollution gadget to RCE
undici     7.0.0 - 7.30.0  high       EventSource DoS, SRI bypass
@vitest/mocker <= 4.1.11   moderate   redirect-mock arbitrary file read
```

The installed `vite` is 6.4.4, inside the affected range, and `npm run dev` exists. Nothing here
ships to users (`npm audit --omit=dev` is clean), so severity is about the contributor machine, not
the extension — but a critical RCE in the default dev workflow deserves a fix and a gate.

- Now: `npm audit fix` moves `vite` and `undici` within existing ranges (`^6.1.0`), no code change.
  Re-run `npm test` + `npm run build` after.
- Then: `vitest` needs a major (`5.1.2`) to clear the remaining three. Do it as its own PR with the
  suite green; the config surface used here (`vitest run`, jsdom, coverage) is small.
- Prevent regressions: add `npm audit --omit=dev --audit-level=high` to CI (blocks the real risk)
  and a weekly scheduled job running the full `npm audit` + `pip-audit`.

---

## P1 — the quality gates that are missing

### 3. Coverage is measured by nobody, and the untested code is exactly the risky code

Not a vanity metric here: the two modules with weak branch coverage are the ones that touch the
network and persistent storage, and both are privacy-relevant. Measured per file:

| File | Stmts | Branch | Note |
| --- | --- | --- | --- |
| `ajr.ts` | 85.8 % | **36.7 %** | 24 h cache freshness, invalid UUID, fetch failure/fallback paths |
| `background.ts` | 77.1 % | 63.5 % | alarm scheduling, backoff steps, batch caps |
| `popup.ts` | 86.9 % | 65.0 % | export/clear verdicts, save failures |
| `feedback.ts` | 88.1 % | 85.9 % | |
| `content.ts` | 92.2 % | 84.4 % | |
| `policy.ts`, `egyptian-arabic-abuse.ts`, `i18n.ts`, `noise.ts`, `text-engine.ts` | ≥ 98 % | ≥ 83 % | the rule engine is genuinely well covered |

Suggestions:

- Add `@vitest/coverage-v8` and a `coverage` script; keep the report out of git.
- Gate on **branch** coverage with a global floor around the current number (e.g. 80 %) and
  per-file floors for the three weak modules (`ajr.ts` ≥ 80 %, `background.ts` ≥ 75 %,
  `popup.ts` ≥ 75 %) so they can only improve.
- The uncovered branch in `ajr.ts` is cache expiry and failed-fetch fallback — worth explicit tests
  regardless of the gate, because "offline shows a stale reminder" is user-visible behavior.

### 4. No linter, and the code is async-heavy

TypeScript `strict` is on (good), but nothing catches the mistake class this codebase is most
exposed to: unawaited promises and misused async callbacks in the storage/observer paths. There is
no ESLint/Prettier config in the repo, and style is currently consistent only by discipline
(2-space, double quotes, semicolons — Prettier defaults match it almost exactly, so adoption would
be near-zero-diff if done now, and much larger later).

Minimum useful setup:

```bash
npm i -D eslint typescript-eslint
```

```js
// eslint.config.js — correctness only, no style opinions
import tseslint from "typescript-eslint";
export default tseslint.config(
  ...tseslint.configs.recommendedTypeChecked,
  {
    languageOptions: { parserOptions: { projectService: true, tsconfigRootDir: import.meta.dirname } },
    rules: {
      "@typescript-eslint/no-floating-promises": "error",
      "@typescript-eslint/no-misused-promises": "error",
      "@typescript-eslint/require-await": "warn",
      "no-console": ["warn", { allow: ["error", "warn"] }]
    },
    ignores: ["dist/**", "smoke/**"]
  }
);
```

`verify-dist` currently greps the bundle for forbidden transports — a lint rule set gives the same
kind of protection at author time, before the build.

### 5. CI: cheap wins, and two build targets that are never exercised

`.github/workflows/ci.yml` and `android.yml` are careful (path filters, a real Playwright run, an
artifact inventory check). Remaining gaps:

- **No `concurrency` group.** A second push to a PR leaves the old run burning ~10 minutes of the
  Playwright install + lab. Add:

```yaml
concurrency:
  group: ci-${{ github.ref }}
  cancel-in-progress: true
```

- **No npm cache.** `actions/setup-node@v4` supports `cache: npm` +
  `cache-dependency-path: extension/package-lock.json`; saves most of `npm ci`.
- **Actions pinned by tag, not SHA** (`actions/checkout@v4`, `upload-artifact@v4`, …). For a project
  whose whole pitch is verifiability, pinning to commit SHAs with a comment is cheap and consistent
  with the repo's own philosophy. Add Dependabot so the pins stay current automatically
  (see item 7).
- **Node version drift:** extension CI runs Node 20, `android.yml` runs Node 22, local dev has no
  constraint at all. Pick one (22 LTS), add `"engines": { "node": ">=20 <23" }` and `.nvmrc`, and
  reference it from both workflows.
- **Firefox is a supported target with no CI coverage.** `npm run build:firefox`,
  `package:firefox`, `scripts/package-firefox.py` and `scripts/build-firefox.mjs` all exist, and
  `manifest.test.ts` checks the transform — but no job builds the Firefox package, so a broken
  `build:firefox` is only discovered by whoever releases. Add a job that runs
  `npm run build:firefox && npm run package:firefox` and uploads the `.xpi`/zip as an artifact.
- **Playwright is unpinned** (`pip install playwright`) in a job whose results are recorded as
  evidence. Pin `playwright==<version>`; an unpinned browser build changes what "lab passed" means
  between runs.
- **Backend has no type check and no coverage**: add `mypy`/`pyright` (the code is already typed:
  `--strict`-ish annotations, `list[str | None]`) and `pytest --cov` with a floor.

### 6. Bundle-size budget

`content.js` is 75.9 kB raw / 25.3 kB gzip and injected into every Facebook page. `verify-dist`
already knows the inventory, so a budget check is a few lines and turns "the content script got
bigger" into a deliberate decision:

```js
const budget = { raw: 120_000, gzip: 40_000 };
if (Buffer.byteLength(contentSource, "utf8") > budget.raw) fail("content.js exceeds its size budget");
```

Record the current numbers in `README.md` too — "25 kB gzipped, injected on facebook.com only" is a
marketing and a review asset.

### 7. No automated dependency updates

Add `.github/dependabot.yml` covering all four ecosystems this repo actually has:

```yaml
version: 2
updates:
  - package-ecosystem: npm
    directory: /extension
    schedule: { interval: weekly }
    groups: { dev-dependencies: { dependency-type: development } }
    open-pull-requests-limit: 5
  - package-ecosystem: pip
    directory: /backend
    schedule: { interval: weekly }
  - package-ecosystem: github-actions
    directory: /
    schedule: { interval: weekly }
  - package-ecosystem: gradle
    directory: /android
    schedule: { interval: monthly }
```

Weekly grouped dev-dependency PRs, with the existing CI as the safety net, is exactly the workflow
this test suite was built to support.

---

## P2 — structure and maintainability

### 8. `content.ts` is 1658 lines; `content.test.ts` is 2883

Discovery/selectors, hide + reveal + re-hide, Ajr rendering, the mutation observer, the bounded
queue, and diagnostics all live in one module. It is readable today mainly because it is heavily
commented (a real strength — keep those comments). Splitting it now is cheap; splitting it after the
next feature lands is not. Suggested seams, in the order they already appear in the file:

- `content/candidates.ts` — selectors, `SUPPRESSED_CONTEXTS`, text extraction, `MAX_TEXT_LENGTH`
- `content/hiding.ts` — `HIDDEN_CLASS`, `hiddenTarget`, narrow-target logic, reveal/re-hide
- `content/ajr-render.ts` — the replacement box and its source link
- `content/observer.ts` — the `MutationObserver`, the queue, `dispose()` / teardown ordering
- `content/index.ts` — settings load, wiring, the existing top-level sequence

The tests import from `./content`; keep that path working via a re-export so the 2883-line test file
does not have to move in the same PR.

### 9. Duplicated build config and a few `tsconfig` escapes

- `vite.config.ts` and `vite.content.config.ts` each declare `const buildId`, the
  `__TATHABBUT_DIAGNOSTIC_BUILD_ID__` define, and a hand-written `declare const process`. Extract
  the shared bits into `vite.shared.mjs` (or a plugin) — two copies of a build identity that must
  agree is a bug waiting to happen.
- `declare const process: {...}` exists only because `@types/node` is absent while
  `types: ["chrome"]` narrows the global scope. Add `@types/node` as a dev dependency and this hack
  disappears.
- `tsconfig.json` could take `"noUncheckedIndexedAccess": true` (the code already guards most
  indexing; the compiler would confirm), `"verbatimModuleSyntax": true`, and `"noImplicitOverride"`.
  Worth doing as its own commit so any fallout is attributable.

### 10. The Python rules are a third hand-maintained copy — decide what they are

Rules exist in: TypeScript (`policy.ts` + `egyptian-arabic-abuse.ts` + `vulgarity-lexicon.json`) → Java
(**generated**, drift-gated in CI, excellent) → Python (`backend/src/tathabbut_api/classifier.py`,
**hand-maintained**, with a 31-line parity test against `eval/dataset.json` strict items only).

So the one copy that is not generated is also the one verified against the smallest corpus. Two clean
end states, pick one:

1. **Treat the API as legacy.** Say so at the top of `backend/README.md` and `docs/ARCHITECTURE.md`
   ("the extension no longer calls it; the rules are not kept in parity; do not deploy as a
   classifier"), keep the tests as a smoke net, and stop spending effort on parity.
2. **Generate it, like Java.** Emit the Python rule table from `extension/src` and extend
   `test_eval_parity.py` to run the full V14 dev + held-out + benign corpus, so the backend inherits
   the same evidence the extension has.

Option 1 is the honest one given the local-only product direction and the roadmap; option 2 is the
one to choose only if a remote tier is genuinely coming back.

### 11. Android: no Gradle wrapper, and CI never runs Gradle

`android/` has `settings.gradle.kts`, `build.gradle.kts` and `app/build.gradle.kts`, but no
`gradlew`, no `gradle/wrapper/*`, and neither workflow invokes Gradle. The APK is built by
`tools/build-apk.sh` (aapt2 → javac → d8 → zipalign → apksigner), and the four `tools/*Test.java`
programs are compiled by `tools/test-jvm.sh` and run as `main()` classes.

Consequences: the Gradle files are unverified configuration that can rot silently; version numbers
live twice (`app/build.gradle.kts`: `versionName = "0.1.0"`, `targetSdk = 34`, `compileSdk = 35`;
`tools/build-apk.sh`: `--version-name 0.1.0 --target-sdk-version 34 --compileSdk` implicit);
and JVM tests produce no report a CI UI can show (a failure is a non-zero exit plus stdout).

Suggested, smallest-first:

1. Commit the wrapper (`gradle wrapper --gradle-version 8.x`) and add a CI job that at least runs
   `./gradlew :app:assembleDebug` — this proves the declared build config is real.
2. Move `DiffTest`/`TreeAnalyzerTest`/`CoverThemeTest`/`AjrRotationTest` into
   `app/src/test/java/...` as JUnit tests (the classes are already dependency-free and
   self-checking), run `./gradlew :app:test` in the workflow, and keep `tools/test-jvm.sh` as the
   no-Gradle path for contributors without an SDK.
3. Single source for `versionName`/`versionCode`/Sdk levels — read them in `build-apk.sh` from one
   small properties file (or from `build.gradle.kts` via a tiny parser), so the two cannot diverge.

The workflow comment already explains why the emulator run lives in another repo; that reasoning is
sound. The gap is only the JVM-level Gradle path.

### 12. Release binaries in git

`release/` holds 12 committed ZIPs (0.1.0, 0.1.1, 0.2.0 × local/firefox) plus `.sha256` files
(~355 kB now). It will grow linearly with every version. Suggest GitHub Releases: tag
`v0.2.0`, attach the ZIP + `.sha256` generated by `scripts/package-release.py`, and keep in git only
`release/INVENTORY.txt` (or a small `release/README.md` explaining how to reproduce a package
byte-for-byte). Tag-based releases also make the changelog (item 13) and the "install unpacked"
instructions stable, and give the README a real version badge.

### 13. No CHANGELOG, and the version lives in two files

`extension/package.json` and `extension/manifest.json` both say `0.2.0`; `package-release.py` already
cross-checks the built `dist/manifest.json` against the source manifest (good) but nothing checks
`package.json` against `manifest.json`, so a bump can half-land. Two small additions:

- A test in `src/manifest.test.ts`: `expect(packageJson.version).toBe(manifest.version)`.
- `CHANGELOG.md` in Keep-a-Changelog format with entries for 0.1.0 → 0.1.1 → 0.2.0 → Unreleased.
  The eval cycle reports (`eval/RULE_ENGINE_V*_CYCLE_REPORT.md`) already contain far better release
  notes than most projects produce; a changelog entry can be two lines plus a link to the cycle
  report.

### 14. Repo hygiene files that are missing

| Missing | Why it matters here |
| --- | --- |
| `.gitattributes` | `extension/dev-build.cmd` (CRLF) and `android/tools/*.sh` (LF) in one repo with no `text=auto`/`eol` rules; also gives GitHub the right language stats by marking `*.psv`/fixtures |
| `.editorconfig` | 3 ecosystems, 4 languages; cheapest way to keep `core.autocrlf`/tabs/indent consistent across contributors |
| `.nvmrc` + `engines` | see item 5 |
| `docs/README.md` | 16 files in `docs/`, 34 in `eval/`, no index — a reader cannot tell `STABLE_1_0_READINESS_AUDIT.md` (historical) from `THREAT_MODEL.md` (current) |

Concrete `.gitattributes`:

```gitattributes
* text=auto eol=lf
*.cmd text eol=crlf
*.bat text eol=crlf
*.sh text eol=lf
*.png binary
*.zip binary
*.psv text eol=lf
```

### 15. Asset clutter in `extension/icons/`

```
Code_Generated_Image.png        214K
Code_Generated_Image (1).png    284K
Code_Generated_Image (2).png    131K
Code_Generated_Image (3).png    259K
large-promo-1400x560.png        703K
small-promo-440x280.png         117K
icon-16/32/48/128.png           6K total
```

The four `Code_Generated_Image*.png` are raw generations (~890 kB) referenced by nothing; the two
promo images are Chrome Web Store assets referenced by nothing either (`STORE_LISTING.md` does not
point at them), living in a folder whose only contract is "what `copy-extension-files.mjs` copies".
Move the promo art to `docs/assets/store/`, delete the raw generations, and keep `icons/` to the four
shipped icons — then `verify-dist`'s permissive `icons/` rule can be tightened to an allowlist.
(The spaces and parentheses in filenames would also bite anyone writing a shell loop later.)

### 16. Evaluation and docs organization

`eval/` is 34 markdown files and 33 JSON datasets at one level, spanning V2 → V14. It is genuinely
valuable evidence, but the current cycle is buried among superseded ones and nothing says which
dataset the current code is scored against.

- Keep at top level: `eval/README.md` (as an index), the current cycle's plan/report/dev/test files,
  `ANNOTATION_GUIDELINES.md`, `INDEPENDENT_ANNOTATION_PACKAGE.md`, `RULE_ENGINE_CEILING_ASSESSMENT.md`.
- Move V2–V13 into `eval/archive/vNN/` with their plans and reports; a one-line table in
  `eval/README.md` maps cycle → dataset → held-out result → commit, which is what readers actually
  want from the archive.
- `docs/ROADMAP.md` opens with a "current state" block quoting **399 tests in 19 files**; today it is
  841 in 37. Either drop the number (it will always drift) or make it generated — a tiny
  `npm run stats` that writes the block, checked in CI, would keep the roadmap honest with zero
  maintenance.

---

## P3 — product and process

### 17. README: the front door undersells the project

The README is accurate and well-bilingual, but it is all text. High-leverage additions, in order:

1. **One screenshot.** `docs/assets/mobile-duplicate-before-after.png` already exists; add a desktop
   before/after for the top of the README. For a filter, "what a hidden post looks like" is the
   entire pitch in one image.
2. **A "verify it yourself" block**, three commands, no trust required:

```bash
git clone … && cd Tathabbut/extension && npm ci && npm run build
rg -n "fetch\(|XMLHttpRequest|sendBeacon" dist/content.js dist/popup.js   # no matches
```

3. **Checksum verification** next to the install step (`sha256sum -c release/*.sha256`) — the
   `.sha256` files already exist and the README never mentions them.
4. **Compatibility table**: Chrome/Brave/Edge (unpacked), Firefox (`build:firefox`), Android (separate
   app, accessibility service), and which Facebook surfaces are targeted (`www`, `web`, `m` — the
   `manifest.test.ts` comment documents exactly why).
5. Badges: CI status, MIT, version, gzip size.

### 18. Ajr endpoint has no host permission — document the CORS dependency

`ajr.ts` fetches `https://ajr-layanqate3.vercel.app/...` from the service worker, but
`host_permissions` lists Facebook only. From an MV3 service worker that is a normal CORS request, so
the feature works **only because the Ajr endpoint sends permissive CORS headers**. Three
consequences worth handling:

- If the Ajr server ever tightens CORS, replacement silently falls back to bundled items and nobody
  will know why. A test/comment on the fetch path stating the dependency would help.
- `THREAT_MODEL.md` should name this origin explicitly as the one third-party network destination,
  and what is sent (a GET; and on opt-in, `{ views: { uuid: count } }`).
- If you would rather not depend on someone else's CORS config, add
  `optional_host_permissions` for that origin and request it when the user enables the feature —
  which changes the "no optional origins" assertion in `verify-dist`, so it is a deliberate,
  documented decision either way.

### 19. Open PR #32

`#32 rules: drop the three phrase rules that hid ordinary sports talk` (branch
`fix/drop-targetless-phrases`) is open from today. Nothing in this review blocks it; just noting it
is the only open thread, and that after it merges the Android drift gate will require
`tools/gen-rules.mjs` output to be regenerated in the same PR (as `#29` did) — worth repeating in
the PR template so contributors do not discover it in CI.

### 20. Manual test checklist: add a release subset and a last-run stamp

`docs/MANUAL_TEST.md` is ~35 checks; useful, but in practice the release flow needs a 10-minute
subset. Add a "Release smoke (do every release)" section at the top — install, one HIDE, one ALLOW,
one reveal, one settings change, popup diagnostics — and a stamp line
(`Last run: 0.2.0, Chrome 1xx, 2026-12-__`) so the file records evidence instead of intention.

---

## What I would do first, in one PR

1. Fix the P0 doc claims (item 1) + add the docs-claims test — highest trust-per-line-of-code ratio.
2. `npm audit fix` (item 2) and re-run the suite.
3. Add `.gitattributes`, `.editorconfig`, `.nvmrc`, `engines`, `dependabot.yml`, CI `concurrency` +
   npm cache (items 5, 7, 14) — pure addition, no behavioral risk.
4. Add the coverage script with per-file floors set just below today's numbers (item 3), so the
   number can only go up.

Then, as separate PRs: ESLint (item 4), Firefox CI job and Playwright pin (item 5), the
`content.ts` split (item 8), the Android Gradle wrapper + JUnit move (item 11), and the backend
"legacy" decision (item 10).
