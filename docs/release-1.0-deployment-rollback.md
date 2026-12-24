# OrthoScope 1.0.0 — deployment and rollback guide

Date: 2026-12-24 (current build `2283f91c0759`). **Deployments completed after owner approval.** The live site `https://orthoscope-education-y65uyy.freebuff.site` serves release 1.0.0 including the public project email.

## Current state

| Environment | Build | Status |
| --- | --- | --- |
| Live public site `https://orthoscope-education-y65uyy.freebuff.site` (production) | `2283f91c0759` (contact-email rebuild; built 2026-12-24T01:09:12Z), 250 files, 11,725,742 bytes | **Deployed and published** 2026-12-24T01:14:49Z; `sites inspect` reported `published: true` for the environment |
| Public preview `https://orthoscope-education-y65uyy-preview.freebuff.site` | `2283f91c0759` | **Deployed and published** 2026-12-24T01:14:19Z |
| Local preview `http://127.0.0.1:3000` | `2283f91c0759` | Working; plain static server (no Worker headers) |
| Local Worker test `http://127.0.0.1:8799` | `43222fd5824d` (initial 1.0.0 build) | Verified earlier with `wrangler dev`; Worker script and config unchanged since; live Worker checks passed on both builds |
| Previous live build `43222fd5824d` | 250 files, 11,726,338 bytes (built 2026-12-24T00:07:14Z) | **Rollback snapshot saved and verified** before the contact-email deploy: `backups/rollback-43222fd5824d.tar.gz` (8,053,770 bytes, SHA-256 `02a3c6d4d8cebd9a24eec2b23e82f682fb3ba03b5dc869faa09a07178c1b7dcf`) |
| Older live build `8b86287d5f97` | 219-file complete mirror, 10,776,893 bytes | Rollback snapshot `backups/rollback-8b86287d5f97.tar.gz` (7,713,381 bytes, SHA-256 `95367303443a0342b06726568ff0d86a106e97fbcc1e43922ac8c2c08d6cbb19`) |

Site ID: `6f5d2f5e-3a0f-4c4e-9d0b-2a7c9e1b3c4d`. Manifest: root `deploy.json` with Worker module `scripts/sites/orthoscope-static-worker.mjs` and assets directory `public-demo/education-build`.

## Publication record — contact-email rebuild (2026-12-24T01:14Z)

After the initial 1.0.0 deploy, the owner created the project email `orthoscope28@gmail.com` and chose Option A for the full app. The public email was added to the static site with `NEXT_PUBLIC_CONTACT_EMAIL=orthoscope28@gmail.com`. The build ID now includes non-empty public config values, so the new build is `2283f91c0759` (built 2026-12-24T01:09:12Z, 250 files, 11,725,742 bytes).

| Step | Result |
| --- | --- |
| Rollback snapshot of live `43222fd5824d` | Before rebuilding, `public-demo/education-build` (250 files, 11,726,338 bytes) and its report were saved to `backups/rollback-43222fd5824d/site` and archived as `backups/rollback-43222fd5824d.tar.gz` (8,053,770 bytes, SHA-256 `02a3c6d4d8cebd9a24eec2b23e82f682fb3ba03b5dc869faa09a07178c1b7dcf`; extraction matched the saved folder). Record: `docs/evidence/release-1.0/rollback-copy-43222fd5824d.txt`. |
| Build and tests | `NEXT_PUBLIC_EDUCATION_STATIC=1 NEXT_PUBLIC_CONTACT_EMAIL=orthoscope28@gmail.com .venv/bin/python scripts/build_static_education.py --site-url https://orthoscope-education-y65uyy.freebuff.site` exit 0; `bun run typecheck` exit 0; `bun test` 84 pass; local links PASS; desktop Chromium suite **141/141**; mobile/responsive suite **70/70**; zero axe violations; live Worker checks earlier 16/16. |
| Preview deploy | Request ID `orthoscope10emailpreview20261224a1`; succeeded 2026-12-24T01:14:19.433Z (operation `001456d1-d6e5-4e45-8ede-435e51b2a881`). `version.json` = `2283f91c0759`; uptime 16/16 PASS; links PASS 24 URLs; `/feedback/` shows email and mailto behavior; `/about/` shows `orthoscope28@gmail.com`; `/review/` files 200; `/admin`, `/atlas/`, `/api/feedback` 404. |
| Production deploy | Request ID `orthoscope10emailproduction20261224a1`; succeeded 2026-12-24T01:14:49.036Z (operation `df3691df-9283-4c81-81b6-04c242b8fdc4`). `version.json` = `2283f91c0759`; uptime 16/16 PASS; links PASS 25 URLs; `/admin`, `/atlas/`, `/api/feedback`, `/atlas-data/x` 404; `/review/` files 200; email visible on `/about/`; `/feedback/` creates `mailto:orthoscope28@gmail.com` and does not claim delivery; live Chromium smoke on 10 routes passed with 0 site errors and 0 failed responses (one blocked host beacon message per page, as before). |
| Evidence | `docs/evidence/release-1.0/contact-email-build.log`, `contact-email-desktop-suite.log`, `contact-email-mobile-suite.log`, `deployed-email-preview-uptime.log`, `deployed-email-preview-links.log`, `deployed-email-live-uptime.log`, `deployed-email-live-links.log`, `deployed-email-live-smoke.log`, `live-version.json`, `rollback-copy-43222fd5824d.txt`; screenshot `screenshots/release-1.0/deployed-live-feedback-email.png` |
| Option A | The owner chose Option A. The full app is in `backend/` + `frontend/` with `docker-compose.yml`; it is not hosted yet. See [option-a-host-app.md](option-a-host-app.md). |

## Publication record — initial release 1.0.0 (2026-12-24T00:47Z)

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

The latest rollback snapshot is `backups/rollback-43222fd5824d.tar.gz` (8,053,770 bytes, SHA-256 `02a3c6d4d8cebd9a24eec2b23e82f682fb3ba03b5dc869faa09a07178c1b7dcf`, workspace-only and not in the source ZIP). It holds the complete previous live build `43222fd5824d` (250 files, 11,726,338 bytes, without the contact email). The older `backups/rollback-8b86287d5f97.tar.gz` is kept too and holds the full build before 1.0.0.

### Roll back from `2283f91c0759` to `43222fd5824d`

1. Extract: `mkdir -p /tmp/orthoscope-rollback && tar -xzf backups/rollback-43222fd5824d.tar.gz -C /tmp/orthoscope-rollback`. The site directory is `/tmp/orthoscope-rollback/site`; `version.json` must show build `43222fd5824d`.
2. Keep the current build safe first (it is in the source ZIP, local backup and local Git history; see `RELEASE_1.0_CHECKSUMS.txt`). Then use the tested `deploy.json` route: move `public-demo/education-build` aside, copy `/tmp/orthoscope-rollback/site` to `public-demo/education-build`, and deploy preview then production. Alternatively use a temporary root manifest with `assetsDirectory` set to `backups/rollback-43222fd5824d/site` and `manifestPath` pointing to it.
3. Deploy preview first, then production, and confirm `sites inspect` reports `published: true`.
4. Verify the old build live: `curl https://orthoscope-education-y65uyy.freebuff.site/version.json` shows `43222fd5824d`; `python scripts/uptime_check.py https://orthoscope-education-y65uyy.freebuff.site --expect-build 43222fd5824d` passes 16/16 (this build already has `/search/`, `/educators/` and the 1.0 home tagline); `python scripts/check_links.py --base-url https://orthoscope-education-y65uyy.freebuff.site` passes 25 URLs. The contact email will disappear from `/about/` and `/feedback/`.
5. Do not restore `43222fd5824d` if the owner wants to keep the public email; restore `2283f91c0759` instead or fix forward.

### Roll back to the pre-1.0.0 build `8b86287d5f97` (older snapshot)

The complete rollback snapshot is `backups/rollback-8b86287d5f97.tar.gz` (workspace-only, git-ignored, not in the source ZIP). It holds the full static site as served before release 1.0.0, including `education-data/assets/` and all 97 reference files.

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

### Shared rollback facts

The static edition has no server database, user data or schema migration to restore.

Rollback was **not** needed for the 2026-12-24 deployment. The archive is kept for future incidents.

## Rebuild and redeploy later (optional changes)

The public email is currently `orthoscope28@gmail.com`. Further owner choices that would change the build: change the contact email (`NEXT_PUBLIC_CONTACT_EMAIL` at build time), or configure an external analytics/feedback collector (`NEXT_PUBLIC_ANALYTICS_ENDPOINT`, `NEXT_PUBLIC_FEEDBACK_ENDPOINT`, Worker variable `ANALYTICS_ORIGIN`). Each choice needs a rebuild, full checks, a new build ID, a fresh rollback copy of the current live build and a new owner approval.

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
