# Store Auto-Publish Setup (GitHub Actions)

`.github/workflows/store-publish.yml` uploads approved `v*` releases to **Firefox AMO**, **Chrome Web Store**, and **Microsoft Edge Add-ons**. Each store job runs with `continue-on-error: true` so one store failure never fails the GitHub Release, and every job prints its status and dashboard link to the workflow summary.

> **Security:** Never paste secrets into chat, PRs, or committed files. Add them only in **GitHub Repository Settings → Secrets and variables → Actions**.

## 1. Version Discipline
- Tag (`vX.Y.Z`) must equal `extension/manifest.json` `version` (`X.Y.Z`). The workflow aborts before any upload on mismatch.

## 2. Firefox AMO (updates the existing approved listing)
Required **Secrets**:
- `AMO_JWT_ISSUER`
- `AMO_JWT_SECRET`

One-time steps:
1. Open https://addons.mozilla.org/developers/addon/api/key/
2. Generate API credentials (JWT issuer and secret).
3. Save them as `AMO_JWT_ISSUER` and `AMO_JWT_SECRET` in GitHub Actions secrets.

## 3. Chrome Web Store (first listing & v2 follow-up)
Upload the **first** listing manually in the Chrome Web Store Developer Dashboard (screenshots, privacy practices matching `docs/PRIVACY.md`, permissions justification). Note: Chrome Web Store API v1.1 is closed to new publishers and `trustedTesters` is **not** Unlisted; automated publishing will be migrated to the v2 API in a follow-up PR.

Visibility (**Repository Variable**, NOT a secret):
- Default is **Unlisted**.
- To flip to **Public**, Mohamed sets Repository Variable `CWS_PUBLISH_PUBLIC` = `true`.

## 4. Microsoft Edge Add-ons
Uploads the package to the existing product's draft (`POST /submissions/draft/package`), polls the operation status (bounded timeout: 3 minutes), and publishes with `POST /submissions` (never creates a second product). In `dry_run=true`, validates credentials with an authenticated read call without uploading.

Required **Secrets**:
- `EDGE_PRODUCT_ID`
- `EDGE_CLIENT_ID`
- `EDGE_API_KEY`

One-time steps:
1. Create the listing in Partner Center: https://partner.microsoft.com/dashboard/microsoftedge/overview
2. Enable the Publish API under Partner Center → Edge Add-ons API settings to obtain Client ID and API Key.
3. If API credentials are not configured, the workflow skips cleanly and links to the manual Partner Center fallback.

## 5. Dry-Run & Re-Run Procedure
- Open **Actions → Store Auto-Publish → Run workflow**.
- Enter the release tag (e.g., `v0.4.0`) and leave **`dry_run: true`** to validate the version, tests, builds, and packages without publishing.
- Uncheck `dry_run` only when intentionally pushing an update.
- Re-running the same version is safe: failures are isolated per store and reported in the job summary (review times are controlled by each store).
