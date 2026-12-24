# OrthoScope 1.0.0 — deployment and rollback guide

Date: 2026-12-23 (final build `43222fd5824d`). **No deployment was performed for this release.** The live site still serves `8b86287d5f97`.

## Current state

| Environment | Build | Status |
| --- | --- | --- |
| Live public site `https://orthoscope-education-y65uyy.freebuff.site` | `8b86287d5f97` (built 2026-12-23T22:13:27Z) | Unchanged; still live |
| Candidate static build `public-demo/education-build` | `43222fd5824d` (built 2026-12-24T00:07:14Z), 250 files, 11,726,338 bytes | Built, verified locally, **not deployed** |
| Local preview `http://127.0.0.1:3000` | `43222fd5824d` | Working; plain static server |
| Local Worker test `http://127.0.0.1:8799` | `43222fd5824d` | Verified with `wrangler dev`; 16/16 uptime checks and 23-URL link check passed |

## Owner approval gate

Deploy only after the owner explicitly approves publication of release 1.0.0. The candidate adds two public pages (`/search/`, `/educators/`) and two public review files under `/review/`. Confirm that public release of the review packet and register is intended: both contain only normal-anatomy reference data, public anatomy entries and lesson titles, with every review status empty/`not_reviewed`.

## Pre-deploy verification (already done for `43222fd5824d`)

1. `NEXT_PUBLIC_EDUCATION_STATIC=1 .venv/bin/python scripts/build_static_education.py --site-url https://orthoscope-education-y65uyy.freebuff.site` — exit 0; route allowlist pass; no private routes in output.
2. `cd frontend && bun run typecheck` — exit 0; `bun test` — 84 pass, 0 fail.
3. `.venv/bin/python -m pytest -q` — 133 passed, 0 failed (see [release-1.0-test-results.md](release-1.0-test-results.md)).
4. `.venv/bin/python scripts/check_links.py` — PASS (12 HTML files, 683 internal links, 10 sitemap URLs).
5. Desktop Chromium suite — 139/139; mobile/responsive suite — 70/70; `axe-core` — 22 scans, 0 violations.
6. Local Worker (`npx --yes wrangler@4.177.0 dev --config scripts/sites/wrangler.jsonc --port 8799 --ip 127.0.0.1`): uptime 16/16 PASS, live-link check 23 URLs PASS, security headers present, `/admin/`, `/atlas/`, `/api/health`, `/docs/` return 404, `/review/` files return 200.

## Deployment procedure (requires owner approval)

1. **Save a complete rollback copy of the live build first.** The live site `https://orthoscope-education-y65uyy.freebuff.site` serves `8b86287d5f97` (237 files, 11,168,731 bytes). No complete copy of that live build is kept in the repository. The archive `backups/orthoscope-working-tree-20261223-221856.tar.gz` contains `public-demo/education-build` with `version.json` `8b86287d5f97`, HTML, JS and 97 reference assets (163 build files), but it deliberately omits the generated `education-data/assets/` payload, so it is **not** a complete static site on its own. Before deploying, save a complete copy of the current live build, including `/education-data/assets/`, outside the repository.
2. Confirm `public-demo/education-build/version.json` shows `"build_id": "43222fd5824d"` and `public-demo/education-build-report.json` shows route-allowlist pass and private-scan pass.
3. Do **not** upload the repository root, `.env`, `data/`, `experiments/`, `models/`, `atlas/packs/`, `backups/`, `screenshots/`, `.run/` or `orthoscope-research-source.zip`. Upload only `public-demo/education-build` through the Worker defined in `deploy.json` / `scripts/sites/orthoscope-static-worker.mjs`.
4. Publish to the Sites **preview** environment first, then run the live checks below against the preview origin. After a pass, publish to production through the Sites panel or the Sites deploy tool with `manifestPath: "deploy.json"`. No deploy command was run in this release.
5. **Post-deploy checks on the public origin:**
   - `curl https://orthoscope-education-y65uyy.freebuff.site/version.json` returns `43222fd5824d`.
   - `.venv/bin/python scripts/uptime_check.py https://orthoscope-education-y65uyy.freebuff.site --expect-build 43222fd5824d` — all checks pass.
   - `.venv/bin/python scripts/check_links.py --base-url https://orthoscope-education-y65uyy.freebuff.site` — PASS.
   - Open `/`, `/search/`, `/reference/` (including a CT stack and cervical-spine deep links), `/educators/`, `/anatomy/`, `/learn/`, `/workspace/`, `/compare/`, `/about/`, `/feedback/`, `/review/orthoscope-medical-review-packet.md` and `/review/orthoscope-review-register.csv`.
   - Confirm `/admin/`, `/atlas/`, `/api/health`, `/docs/` return 404, `version.json` has `Cache-Control: no-store`, CSP headers are present, and a mobile 390×844 home/reference check has no horizontal overflow.
   - Confirm no `/api` requests occur and the feedback page does not claim delivery.
6. **If a required runtime option is chosen before deploy** (optional, separate owner decision): set `NEXT_PUBLIC_CONTACT_EMAIL` for the feedback fallback, or set `NEXT_PUBLIC_ANALYTICS_ENDPOINT` / `NEXT_PUBLIC_FEEDBACK_ENDPOINT` and Worker `ANALYTICS_ORIGIN` for a collector (see [analytics-access.md](analytics-access.md)). That requires a rebuild, re-verification and a new build ID.

## Rollback

- **Before deployment completes:** the live site has not changed; nothing to roll back.
- **If a deployment is made and is wrong:** republish the complete live build copy saved before deploy (or use the Sites panel's previous deployment, if available). If only the 22:18 backup archive exists, restore it and regenerate the missing static payload before publishing. Verify `/version.json` shows `8b86287d5f97` and uptime passes. The static edition has no server database, user data or schema migration to restore.
- **Take it offline:** use the Sites panel to unpublish or delete the site. The local preview and local Worker are separate and are not affected.

## Host limits (checked)

- Freebuff Sites asset limits: single asset maximum 9,512,842 bytes; current largest is 408,549 bytes (`_next/static/chunks/349-17da4b83020290eb.js`); file count 250, far below 20,000.
- Do not point a Freebuff Sites Next target at the repository: this project uses Next 15.5.31 while the native Next target needs 16.4.1+; deploy the static asset directory with the Worker as configured.

## Further reading

- [deployment.md](deployment.md) — full installation, Docker, full-app hosting and previous publication records.
- [release-1.0-owner-checklist.md](release-1.0-owner-checklist.md)
- [release-1.0-backup-verification.md](release-1.0-backup-verification.md)
