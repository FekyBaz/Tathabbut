# Ownership and Licensing Audit

**Audit date:** 2026-11-01  
**Scope:** Ownership, license history, contribution terms, trademark, and proposed local-only Stable 1.0 distribution.  
**Decision:** The repository is unified under the **MIT License** (root `LICENSE`, `README.md`, and `android/LICENSE`). Earlier drafts explored other licensing models; those proposals are withdrawn and no license migration is planned or authorized. Stable 1.0 can be scoped to local classification, with optional Ajr Layanqate3 integration disclosed transparently.

This is an evidence audit, not legal advice. Git metadata and repository inspection do not establish copyright title. No legal file, source behavior, branch, history, or V7 data was changed in this audit.

## 1. Executive assessment

The public Git repository contains an MIT license from the initial project commits through current branches. The remote exposes `main`, `fix/dom-reveal-lifecycle`, and `feat/text-filter-engine`; there are no Git tags and GitHub reports no published releases. This is evidence that project source was publicly available under MIT, but it does not establish whether a separate ZIP, browser-store package, or other artifact was distributed or downloaded.

All 160 recorded commits use three author identities that appear associated with the same GitHub username (`FekyBaz` / the `97516177+FekyBaz` noreply address). This is useful provenance evidence, not proof that a single legal person owns every contribution. An uncommitted V7 patch set is present in the checkout and has no committed author attribution. No CLA, DCO process, third-party source notice, or tracked icon/logo asset was found. Dataset and experiment provenance is mixed: the MARBERT experiment names its upstream model and says its evaluation set is synthetic, but no complete file-by-file rights inventory exists.

Under the unified MIT license, anyone may use, copy, modify, merge, publish, distribute, sublicense, and sell the software, subject to preserving the copyright and permission notice. Provenance questions still matter for accurate attribution and for confirming that all included material may be distributed under MIT. No relicense to a non-MIT or source-available license is proposed.

For a local-only Stable 1.0, the current `extension/dist` build does not include the backend directory. The extension classifies locally, keeps a `background.js` service worker for optional Ajr Layanqate3 cache prefetching and opt-in anonymous aggregate view counts, and sends no post or comment text over the network. Retain backend source in the repository as separate experimental/developer code if desired.

## 2. Repository baseline and contribution ownership inventory

### Git evidence

- **Branch and commit:** `fix/dom-reveal-lifecycle` at `75daf7ae3ca46b2bd00fefc63ea832be820cf353`; upstream `origin/fix/dom-reveal-lifecycle` is the same commit.
- **Remote branches:** `main` at `97cba12ae0870abbbc17582f75bd0d48025703d5`, `feat/text-filter-engine` at `bc1823d367100bf8e69e4282f7b1b5bfecf8d1c6`, and the current fix branch. Current HEAD is 112 commits beyond `origin/main` (`git rev-list --left-right --count origin/main...HEAD` => `0 112`).
- **Tags/releases:** `git ls-remote --tags origin` returned no tags; GitHub Releases API returned zero releases. These observations do not rule out other distribution channels.
- **Recorded author identities:** `git shortlog -sne --all` shows 126 commits by `Mohamed Elfeky <97516177+FekyBaz@users.noreply.github.com>`, 33 by `FekyBaz <fekybaz@gmail.com>`, and 1 by `FekyBaz <FekyBaz@users.noreply.github.com>`. GitHub-style noreply identity and username suggest an account association. They do not verify the legal identity, employment/assignment status, or copyright ownership of the person who made the work.
- **License introduction:** commit `888e9c3` (“chore: add MIT license”, 2026-10-10) adds the MIT license. Initial project documentation is in `b14c483`; repository history from these commits is the earliest inspected history, not proof that no prior code existed elsewhere.
- **Remote refs and working tree:** current branch tracks the same remote SHA. The current V7 changes are uncommitted: modifications in `eval/RULE_ENGINE_EVALUATION.md`, `extension/smoke/lab.py`, and `extension/src/{content.ts,diagnostics.test.ts,diagnostics.ts,harassment.test.ts,i18n.ts,policy.test.ts,policy.ts,popup.test.ts}`; untracked `eval/RULE_ENGINE_V7_CYCLE_REPORT.md`, `eval/RULE_ENGINE_V7_METHODOLOGY.md`, `eval/rule-engine-v7-{dev,test}.json`, and `extension/src/rule-engine-v7-eval.test.ts`. These changes were preserved. Their legal author/ownership status cannot be established from Git because they are not committed.

### File and material inventory

| Material | Evidence and likely provenance | Ownership status / action |
|---|---|---|
| Extension TypeScript, popup, CSS, tests, build scripts | History includes feature commits for the extension, e.g. `afeb44f` (reversible filtering), `0dc4387` (content discovery), `4320b34` (permissioned remote routing), and later rule/lifecycle work. Recorded Git authors are the identities above. | **Authorship evidence only.** Maintainer must confirm who wrote each contribution, whether any work was made for an employer/client, and whether any copied snippets exist. |
| Backend package and tests | Added in commits including `c825655`, `83c324f`, and `9cabc79`; same recorded author identities. | **Authorship evidence only.** No separate contributor/assignment records checked. Backend is intended to remain outside the Stable 1.0 browser package. |
| Evaluation corpora and V7 datasets | Tracked under `eval/`, `extension/src/*eval*`, and current dirty V7 files. V7 methodology describes small single-author synthetic examples; other corpora have their own reports/methods. | Synthetic wording does not establish who authored every example or whether quoted real content exists. Review corpora and annotation/source notes before packaging or redistribution. V7 remains uncommitted and must be preserved. |
| MARBERT experiment | `experiments/arabic-classifier/README.md` identifies `IbrahimAmin/marbertv2-finetuned-egyptian-hate-speech-classification`, a revision, and states weights stay in a local Hugging Face cache and are not in Git. The experiment is labeled evaluation-only. | **Upstream model is referenced, not included in the tracked tree per the experiment docs.** Verify that no weights or copied model code are included in any future archive; separately check the upstream model/dataset terms before redistributing their artifacts. |
| Smoke fixtures and screenshots | `extension/smoke/fixture.html`, `scenarios.html`, Python harnesses are tracked. A failing screenshot exists only as ignored local output under `extension/smoke/artifacts/`. | Fixture authorship follows repository history only; inspect embedded text/image sources if packaging them. Ignored screenshots are not part of the tracked release source and should not be included automatically. |
| Third-party code/assets | No tracked logo/icon/font/image asset, `NOTICE`, vendor directory, copied source attribution, or third-party source license file was found outside `node_modules`. The package lock covers development dependencies, not code shipped as vendored source. | **Not a complete provenance proof.** Run source/license scanning and review historical imports/snippets and any future artwork before public distribution. Retain third-party notices required by their own licenses. |
| Project name and identity | Name appears in README, manifest, docs and UI. No tracked logo asset or trademark policy/registration evidence was found. | Separate trademark and copyright from software licensing. Do not claim the name/logo is registered. Decide who controls project identity and who can approve its use. |

No non-FekyBaz Git author identity appears in the inspected commit history. This does **not** prove there are no external contributions: pull-request patches, copied code, private branches, employer-owned work, AI-assisted work, and unrecorded design/data sources require maintainer review. Git author attribution is never treated here as proof of title.

## 3. Existing MIT license and public availability implications

`LICENSE` contains the standard MIT grant, including rights to use, copy, modify, merge, publish, distribute, sublicense, and sell, subject to preserving the copyright and permission notice. It says `Copyright (c) 2026 Tathabbut contributors`. README identifies the project as “open-source” and says `License: MIT` (`README.md`); no other project license file or `NOTICE` exists.

The public remote has branches containing the shared history where `LICENSE` was introduced. Thus source in those commits was made publicly available with an MIT grant. No Git tags or GitHub releases were found, so no versioned release package is evidenced in those channels. The exact set of external copies/downloads and whether an unpacked extension was separately distributed cannot be established from repository metadata.

A future license change can set terms for future releases and for newly authored material the maintainer is authorized to license. It does not retroactively remove the MIT permissions already granted to recipients of copies bearing that license. Existing recipients may continue using, modifying, and redistributing those MIT-licensed versions under the MIT conditions. A new release may have different terms for its new/copyrightable contents, but whether the entire modified work can be relicensed depends on ownership and permissions for every incorporated contribution and component. Keep old MIT releases/notices identifiable; do not replace the terms in a way that suggests old copies lost their grant. Seek counsel on mixed-version notices, branches, and downstream forks.

**Verified:** MIT text is in current tree and in public branch history from commit `888e9c3`; public branches exist.  
**Not verified:** binary/extension-store distribution, download counts, every downstream copy, sole ownership, and rights in all embedded data/code.

## 4. Unified MIT license

The repository uses one license: **MIT**. `LICENSE` at the repository root contains the standard MIT grant, `README.md` states `License: MIT`, and `android/LICENSE` carries the same MIT terms for the Android app under `android/`. There is no `NOTICE` file and no separate non-MIT project license.

- **Rights granted:** use, copy, modify, merge, publish, distribute, sublicense, and sell the software, subject to including the copyright notice and permission notice in all copies or substantial portions of the software.
- **No field-of-use restriction:** MIT is an OSI-approved open-source license and permits every lawful use, including commercial use.
- **No proposed migration:** Earlier drafts explored other licensing models; those proposals are withdrawn. The project remains MIT.
- **Dependency notices:** third-party development dependencies keep their own licenses; review their notices for any distributed artifact that bundles them.
- **Attribution:** distributions should preserve the root `LICENSE` and copyright notice. Do not imply endorsement by the Tathabbut maintainers.

This is a plain-language summary, not a substitute for the license text.

## 5. Contributions, ownership, and relicensing

`CONTRIBUTING.md` describes principles, tests, privacy, and pull-request expectations. No CLA or DCO sign-off is currently required. Contributions submitted to the project are accepted under the repository's MIT License, and contributors retain copyright in their own work.

Git history is provenance evidence, not proof of legal title. The maintainer should still confirm that included code, datasets, and assets were authored or licensed in a way that permits MIT distribution. If a future relicensing question ever arises, it would require confirming the rights of every contributor and preserving the MIT rights already granted for existing copies; no such relicensing is currently planned or authorized.

A CLA or DCO would only become relevant if the project later decided to pursue a different licensing model. Because the project is unified under MIT, no commercial relicensing agreement or separate commercial license is currently offered.

## 6. Trademark, attribution, and identity

No `TRADEMARKS.md`, trademark registration evidence, or tracked logo/icon asset was found. The existing `LICENSE` copyright notice says “Tathabbut contributors”; Git history contains the author labels listed above, but neither identifies a confirmed legal licensor.

Recommended separate `TRADEMARKS.md` policy (not drafted/implemented here):

- State who controls the Tathabbut name, Arabic name, domain, and any future logos; do not claim registration absent evidence.
- Permit truthful nominative references to identify compatibility while reserving use of the name/logo for forks, modified products, endorsements, and commercial offerings.
- Explain that software license permission does not grant trademark rights.
- Include a clear Meta/Facebook non-affiliation statement where the extension is listed or distributed; those marks belong to their respective owners.
- Define how derivative forks should rename themselves and where the policy applies to package IDs/store listings.

Before choosing any copyright notice, ask the maintainer to confirm the legal licensor name/entity and year convention. Do not substitute an individual’s name, company, or “contributors” phrase based only on Git metadata.

## 7. Stable 1.0 local-only distribution scope

### Current behavior and scope gap

- `extension/manifest.json` declares `optional_host_permissions: ["http://*/*", "https://*/*"]`, plus Facebook host permissions and a `background.service_worker` entry.
- `extension/src/popup.html` exposes an API URL field; `extension/src/popup.ts` requests optional origin permission and saves `apiUrl` in Chrome sync settings.
- `extension/src/content.ts` sends extracted text to the service worker when `apiUrl` is configured; `extension/src/background.ts` performs a `fetch` to `/v1/classify` after validating URL and permission. The body contains the selected text and enabled categories.
- `extension/src/policy.ts` includes `apiUrl` in settings. `extension/vite.config.ts` builds `background.js`; the manifest loads it. `extension/src/remote-api.ts` is the URL/permission helper.
- `backend/` is separate in the repository and is not copied into `extension/dist` by `extension/scripts/copy-extension-files.mjs`. That keeps backend source out of the unpacked extension artifact today, but the extension still has a remote API feature.
- The only extension network `fetch` found in `extension/src` is in `background.ts`; no second outbound comment-text path was identified in the inspected sources.

### Minimum local-only Stable 1.0 work (planning only)

1. Remove remote API controls and status claims from the Stable 1.0 popup and localization strings; remove the remote branch from content classification and the remote API URL from release settings/schema. Decide a safe migration for existing stored API URLs so users do not assume they still work.
2. Remove `optional_host_permissions` from the Stable manifest and release artifact. Remove the background service worker if it has no remaining local purpose; it currently exists for remote fetch only. Remove the remote build input/helper from the Stable package as applicable. Keep the backend source in the repository under a plainly marked experimental/developer scope; do not delete it.
3. Ensure Stable 1.0 artifact does not include remote API code/configuration or broad optional HTTP/HTTPS permissions. Preserve only Facebook host access plus necessary storage permission. Make the release manifest/verifier assert the permission and file allowlist.
4. Add regression coverage that local classification does not call `fetch`, send text through runtime messaging, request optional origins, or include API URL UI/settings; verify the packaged artifact’s manifest and file inventory. Do not alter classification patterns or decisions as part of this scope change.
5. Update README, privacy docs, backend docs, store listing, and installation instructions to state local classification is the supported 1.0 mode; no backend is required; no comment text is transmitted by the extension. Separately disclose Chrome `storage.sync` settings behavior: preferences may sync through the user’s browser account when sync is enabled, but that is distinct from comment-text transfer.
6. Keep backend development instructions available only as a separate, clearly labeled experimental service. Avoid packaging backend dependencies, deployment instructions, or API configuration into the Stable 1.0 user flow.

This is a minimum change plan, not implementation authorization. Confirm exact package and permission behavior against the generated artifact before publication.

## 8. Outstanding legal and provenance questions

1. Who is the intended legal licensor (individual or entity), and who owns the project name/domain/identity?
2. Are all commits under the Git identities in §2 authored by the maintainer, and were any created for an employer, client, university, or other entity that may own the rights?
3. Does any source file contain copied/adapted code, snippets, generated output, or text from an external project beyond the named dependencies? What are the sources and applicable terms?
4. Who authored each tracked and uncommitted evaluation example/dataset? Does any dataset contain real user or social media text, and if so, what permissions/consent apply?
5. Are there contributions outside Git history (issues, pull-request patches, email, private branches), and were they incorporated? If so, obtain written permissions or exclude them from the future license until resolved.
6. Has any packaged extension been uploaded to a browser store, sent to testers, or distributed through a drive/site? Identify exact archive/version, date, included license, and recipients if possible. MIT rights in copies already provided must be honored.
7. Is any of the existing code already offered to the public by an employer/third party or under another license? Check `origin` and repository administration/ownership.
8. Does the maintainer have authority to distribute all included material under the MIT License?
9. Are any third-party notices or attribution requirements needed in a packaged distribution?
10. What attribution, name, logo, and fork-renaming policy does the maintainer want? Is the name/logo registered anywhere? No evidence of registration was found in this repository audit.
11. Will the V7 uncommitted work be included in the next MIT release? Resolve its authorship and provenance before staging/committing/releasing it.
12. Which jurisdictions govern the MIT License and any trademark policy, and should counsel review consumer, education, nonprofit, employer, and browser-store implications?

## 9. Prioritized implementation checklist

### P0 — resolve before Stable 1.0

- [ ] Confirm authorship/provenance for all existing work, including employer/contractor obligations and imported/copied content, so it can be distributed under MIT.
- [ ] Inventory past external contributions, artifacts, and user-facing releases. Preserve MIT notices; document any past ZIP/store distributions.
- [ ] Decide how the uncommitted V7 work is owned and whether it belongs in the next MIT release; do not assume a Git identity for it.
- [ ] Confirm the unified MIT License is included with any packaged distribution and that README/android licensing statements stay aligned with the root `LICENSE`.
- [ ] Agree Stable 1.0 release scope is local-only, then implement and verify the remote-classifier removal and privacy disclosures described in §7. Preserve `backend/` as experimental/developer source outside the Stable extension distribution.
- [ ] Keep README’s open-source and MIT statements accurate; do not describe the project as source-available or otherwise restricted.

### P1 — strongly recommended before public Stable 1.0

- [ ] Add the separate `TRADEMARKS.md` policy and Meta/Facebook non-affiliation statement; confirm brand control and attribution language.
- [ ] Document contributor expectations under MIT; check each PR’s provenance, employer authority, third-party compatibility, and license notice requirements.
- [ ] Produce a per-file/dependency/data provenance inventory; run a source and license scan on the exact release commit and final extension archive.
- [ ] Update privacy/README/store materials to state local-only classification, synced preferences, required permissions, what does not leave the device, and backend exclusion.
- [ ] Verify release artifact contents and add automated checks forbidding remote API UI, `optional_host_permissions`, text-transmitting fetch code, backend files, and undeclared third-party assets.

### P2 — can continue after the release gate is clear

- [ ] Publish contributor guidance that reflects the unified MIT License.
- [ ] Keep independent V8 annotation/evaluation moving under documented provenance and consent, without changing frozen data or using evaluation examples as product user content.
- [ ] Maintain an SBOM/dependency notice inventory for future packaged dependencies and update it when shipped materials change.
- [ ] If community contributions expand, periodically reconcile Git authors, attributions, and release contents under MIT.

## 10. Final finding

**Unified MIT licensing: current repository state.** Root `LICENSE`, `README.md`, and `android/LICENSE` all state MIT, and the public branches have carried MIT terms from the initial license commit. Contributors retain copyright in their contributions, and distributed copies must preserve the MIT copyright and permission notice. Provenance review remains useful to confirm that all included material may be distributed under MIT, but no relicensing is proposed.

**Stable 1.0 local-only: achievable with focused packaging and UI cleanup.** The extension classifies locally and sends no post or comment text over the network. Optional Ajr Layanqate3 integration is disclosed separately: locally cached 24-hour reminder cards and opt-in, default-off anonymous aggregate view counts. Keep backend code separate from the extension package and verify no outbound comment-text transfer in tests and the final artifact.

**No license migration is authorized or performed by this audit.**
