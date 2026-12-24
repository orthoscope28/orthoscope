# OrthoScope 1.0.0 — deployment and rollback guide

Date: 2026-12-24 (build `43222fd5824d`). **Deployment completed after owner approval.** The live site `https://orthoscope-education-y65uyy.freebuff.site` now serves release 1.0.0.

## Current state

| Environment | Build | Status |
| --- | --- | --- |
| Live public site `https://orthoscope-education-y65uyy.freebuff.site` (production) | `43222fd5824d` (built 2026-12-24T00:07:14Z), 250 files, 11,726,338 bytes | **Deployed and published** 2026-12-24T00:47:21Z; `sites inspect` reports `published: true` |
| Public preview `https://orthoscope-education-y65uyy-preview.freebuff.site` | `43222fd5824d` | **Deployed and published** 2026-12-24T00:46:15Z; `sites inspect` reports `published: true` |
| Local preview `http://127.0.0.1:3000` | `43222fd5824d` | Working; plain static server (no Worker headers) |
| Local Worker test `http://127.0.0.1:8799` | `43222fd5824d` | Verified earlier with `wrangler dev`; 16/16 uptime checks and 23-URL link check passed |
| Previous live build `8b86287d5f97` | `8b86287d5f97` (237 files, 11,168,731 bytes) | **Rollback snapshot saved and verified** before deploy: `backups/rollback-8b86287d5f97.tar.gz` |

Site ID: `6f5d2f5e-3a0f-4c4e-9d0b-2a7c9e1b3c4d`. Manifest: root `deploy.json` with Worker module `scripts/sites/orthoscope-static-worker.mjs` and assets directory `public-demo/education-build`.

## Publication record (2026-12-24)

Owner approval: the owner approved publication in the conversation on 2026-12-24. Only the default static education edition was uploaded; no source was pushed, no secret was uploaded and no external account, purchase, legal agreement or outside contact was made.

| Step | Result |
| --- | --- |
| Rollback snapshot of live `8b86287d5f97` | Mirror saved to `backups/rollback-8b86287d5f97/site`: 219 files, 10,776,893 bytes (8 pages, `_next` chunks, 73 education-data files = 72 assets + `manifest.json`, 97 reference files, metadata). Archive `backups/rollback-8b86287d5f97.tar.gz`: 7,713,381 bytes, SHA-256 `95367303443a0342b06726568ff0d86a106e97fbcc1e43922ac8c2c08d6cbb19`. Verified: archive extracts identically, 72 education-data assets and 97 reference hashes match, all 8 routes load in Chromium with 0 console errors and 0 failed requests (`docs/evidence/release-1.0/rollback-copy-8b86287d5f97.txt`). |
| Preview deploy | `sites deploy` with `environment: preview`, `manifestPath: deploy.json`, request ID `orthoscope10preview20261224a1`; succeeded 2026-12-24T00:46:15.167Z (operation `33a7415e-9b11-4e17-9eb6-49968c0d883a`); `published: true` |
| Preview checks | `version.json` = `43222fd5824d`; `uptime_check.py https://orthoscope-education-y65uyy-preview.freebuff.site --expect-build 43222fd5824d` PASS 16/16; `check_links.py --base-url` PASS (23 URLs); `/search/`, `/educators/` and `/review/` files return 200; `/atlas/`, `/admin`, `/api/feedback` return 404; CSP and security headers present; Chromium smoke on 10 routes and reference selector switch passed with 0 site errors and 0 failed responses (one host-injected Cloudflare beacon console message is described below) |
| Production deploy | `sites deploy` with `environment: production`, `manifestPath: deploy.json`, request ID `orthoscope10production20261224a1`; succeeded 2026-12-24T00:47:21.044Z (operation `52b20cca-e292-4197-83e2-f480b7832d02`); `sites inspect` reports `published: true` and `deployed_at: 2026-12-24T00:47:21.017Z` |
| Live production checks | `version.json` = `43222fd5824d`; `uptime_check.py https://orthoscope-education-y65uyy.freebuff.site --expect-build 43222fd5824d` PASS 16/16; `check_links.py --base-url` PASS (25 URLs); `/search/`, `/educators/`, `/reference/`, both `/review/` files, `/version.json`, `/robots.txt` and `/sitemap.xml` return 200 with expected content types; `/atlas/`, `/admin`, `/api/feedback`, `/atlas-data/x` and a missing `/_next/static/` chunk return 404; headers match the Worker (`no-store` for `version.json`, `public, max-age=86400` for reference images, CSP, `X-Frame-Options: DENY`, `nosniff`, referrer and permissions policies) |
| Live browser smoke (Chromium 1440×1000, 2026-12-24) | All 10 public routes return 200 with one `h1`, 0 page/console errors excluding the blocked host beacon and 0 failed responses; `/reference/` switched from Chest CT to Shoulder with 0 broken images; `/search/?q=MRI` returned the search page with matching text. Screenshots: `screenshots/release-1.0/deployed-live-home.png`, `deployed-live-home-page.png`, `deployed-preview-reference.png` |
| Evidence | `docs/evidence/release-1.0/deployed-preview-uptime.log`, `deployed-preview-links.log`, `deployed-live-uptime.log`, `deployed-live-links.log`, `deployed-live-checks.txt`, `deployed-live-smoke.txt`, `deployed-preview-smoke.txt`, `live-version.json`, `rollback-copy-8b86287d5f97.txt` |

### Host-injected beacon

On the deployed Freebuff Sites host, Cloudflare adds a Cloudflare Insights beacon script (`https://static.cloudflareinsights.com/beacon.min.js/...`) to HTML responses. The Worker CSP allows scripts only from `'self'`, so the browser blocks that script. This produces one blocked-script console message per page on the deployed host. The script does not run and no analytics request is sent. The previous live build had the same blocked beacon. Local preview and the local Worker do not inject it and showed zero console errors. Do not relax the CSP for that domain unless the owner deliberately enables Cloudflare analytics.

## Rollback (ready now)

The complete rollback snapshot is `backups/rollback-8b86287d5f97.tar.gz` (workspace-only, git-ignored, not in the source ZIP). It holds the full static site as served before deployment, including `education-data/assets/` and all 97 reference files.

1. Extract it into a temporary directory:
   `mkdir -p /tmp/orthoscope-rollback && tar -xzf backups/rollback-8b86287d5f97.tar.gz -C /tmp/orthoscope-rollback`
   The site directory is `/tmp/orthoscope-rollback/site`; its `version.json` must show `8b86287d5f97`.
2. Keep the 1.0.0 build safe first: it is in `orthoscope-research-source.zip`, in `backups/` and in local Git history (see `RELEASE_1.0_CHECKSUMS.txt`; rebuild with `scripts/build_static_education.py` if needed). Then choose one rollback path:
   - **Recommended, uses the tested `deploy.json`:** move `public-demo/education-build` aside (for example to `public-demo/education-build-1.0.0`), copy `/tmp/orthoscope-rollback/site` to `public-demo/education-build`, and deploy `deploy.json` (same Worker `scripts/sites/orthoscope-static-worker.mjs`) to preview, then production. After the incident, restore the 1.0.0 directory and deploy again.
   - **Without moving the build directory:** save this exact manifest at the repository root as `rollback.deploy.json` and pass it as `manifestPath`:
     ```json
     {
       "entrypoint": "orthoscope-static-worker.mjs",
       "compatibilityDate": "2026-12-22",
       "modules": [
         {
           "name": "orthoscope-static-worker.mjs",
           "type": "esm",
           "path": "scripts/sites/orthoscope-static-worker.mjs"
         }
       ],
       "assetsDirectory": "backups/rollback-8b86287d5f97/site",
       "spa": false
     }
     ```
     Paths are relative to the repository root. The assets directory is git-ignored, so keep this manifest only for the incident and remove it afterwards.
3. Deploy preview first, then production, and confirm `sites inspect` reports `published: true` for both.
4. Verify the old build live with these **legacy-build** checks:
   ```bash
   B=https://orthoscope-education-y65uyy.freebuff.site
   curl -s "$B/version.json"   # must show build_id 8b86287d5f97
   for p in / /workspace/ /anatomy/ /reference/ /learn/ /compare/ /about/ /feedback/; do
     curl -s -o /dev/null -w "$p %{http_code}\n" "$B$p"   # all must be 200
   done
   for p in /search/ /educators/ /review/orthoscope-medical-review-packet.md /admin /atlas/ /api/health; do
     curl -s -o /dev/null -w "$p %{http_code}\n" "$B$p"   # all must be 404
   done
   ```
   Do **not** use the current `scripts/uptime_check.py --expect-build 8b86287d5f97` for this verification: it is built for release 1.0.0 and expects `/search/`, `/educators/` and the 1.0 home marker, so it fails on the old build even when rollback is correct. Re-run it only after 1.0.0 is restored.
5. The static edition has no server database, user data or schema migration to restore.

Rollback was **not** needed for the 2026-12-24 deployment. The archive is kept for future incidents.

## Rebuild and redeploy later (optional changes)

Optional owner choices that would change the build: set `NEXT_PUBLIC_CONTACT_EMAIL` for a feedback fallback email address, or configure an external analytics/feedback collector (`NEXT_PUBLIC_ANALYTICS_ENDPOINT`, `NEXT_PUBLIC_FEEDBACK_ENDPOINT`, Worker variable `ANALYTICS_ORIGIN`). Each choice needs a rebuild, full checks, a new build ID, a fresh rollback copy of the current live build and a new owner approval.

1. Save a complete copy of the current live build before changing it.
2. Confirm `public-demo/education-build/version.json` shows the expected new `build_id` and the report shows route-allowlist and private-scan pass.
3. Do **not** upload the repository root, `.env`, `data/`, `experiments/`, `models/`, `atlas/packs/`, `backups/`, `screenshots/`, `.run/` or `orthoscope-research-source.zip`. Upload only `public-demo/education-build` through `deploy.json`.
4. Deploy preview, run the checks below against the preview origin, then deploy production.
5. Post-deploy checks on the public origin:
   - `curl https://orthoscope-education-y65uyy.freebuff.site/version.json` returns the new build ID.
   - `.venv/bin/python scripts/uptime_check.py https://orthoscope-education-y65uyy.freebuff.site --expect-build <build_id>` — all checks pass.
   - `.venv/bin/python scripts/check_links.py --base-url https://orthoscope-education-y65uyy.freebuff.site` — PASS.
   - Open `/`, `/search/`, `/reference/` (including a CT stack and the cervical-spine deep links), `/educators/`, `/anatomy/`, `/learn/`, `/workspace/`, `/compare/`, `/about/`, `/feedback/`, and both `/review/` files.
   - Confirm `/admin/`, `/atlas/`, `/api/health`, `/docs/` return 404, `version.json` has `Cache-Control: no-store`, and CSP headers are present.
   - Confirm no `/api` requests occur and the feedback page does not claim delivery.

## Take offline

Use the Sites panel to unpublish or set `published=false`. Unpublishing keeps the code and URL. The local preview and local Worker are separate and are not affected.

## Host limits (checked)

- Freebuff Sites asset limits: single asset maximum 9,512,842 bytes; current largest is 408,549 bytes (`_next/static/chunks/349-17da4b83020290eb.js`); file count 250, far below 20,000.
- Do not point a Freebuff Sites Next target at the repository: this project uses Next 15.5.31 while the native Next target needs 16.4.1+; deploy the static asset directory with the Worker as configured.

## Further reading

- [deployment.md](deployment.md) — full installation, Docker, full-app hosting and all publication records.
- [release-1.0-owner-checklist.md](release-1.0-owner-checklist.md)
- [release-1.0-backup-verification.md](release-1.0-backup-verification.md)
