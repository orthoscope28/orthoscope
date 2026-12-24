# OrthoScope 1.0.0 — test results

Date: 2026-12-23/24 UTC. Current static build: **`2283f91c0759`** (contact-email rebuild; `public-demo/education-build`, 250 files, 11,725,742 bytes, built 2026-12-24T01:09:12Z). It is **live** at `https://orthoscope-education-y65uyy.freebuff.site` and `https://orthoscope-education-y65uyy-preview.freebuff.site` since 2026-12-24T01:14:49Z / 01:14:19Z. Local preview: `http://127.0.0.1:3000`. The summary table below records the initial 1.0.0 build `43222fd5824d` (250 files, 11,726,338 bytes, built 2026-12-24T00:07:14Z; deployed 00:46:15Z / 00:47:21Z); the contact-email rebuild results follow it. The `2283f91c0759` build also passed the 22-scan axe suite (0 violations) during its local browser runs.

## Summary

| # | Check | Result | Notes / evidence |
| --- | --- | --- | --- |
| 1 | `bun run typecheck` | **PASS** — exit 0 | `tsc --noEmit`; log `.run/typecheck.log` |
| 2 | `bun test` | **PASS** — 84 pass, 0 fail, 398 expectations, 9 files | 66 ms in latest run; includes new search, static provider, review, tour and reference tests |
| 3 | Full Python test suite (`pytest`) | **PASS** — 133 passed, 0 failed | 184.57 s; covers data, API, alignment, reference images, medical review packet, atlas guard, static links and release invariants |
| 4 | Static build | **PASS** — exit 0 | `NEXT_PUBLIC_EDUCATION_STATIC=1 .venv/bin/python scripts/build_static_education.py --site-url https://orthoscope-education-y65uyy.freebuff.site`; build `43222fd5824d`; route allowlist pass; private scan pass; 250 files, 11,726,338 bytes |
| 5 | `scripts/check_links.py` (local build) | **PASS** | 12 HTML files, 683 internal links, 10 sitemap URLs |
| 6 | Local Worker (`wrangler dev` port 8799) — `uptime_check.py --expect-build 43222fd5824d` | **PASS** — 16/16 checks | 10 public routes (including `/search/` and `/educators/`), `version.json`, `robots.txt`, `sitemap.xml`, missing-route 404, `/admin` 404, `/api/owner/analytics` 404, build ID match. Does not check `/review/` (covered separately below). |
| 7 | Local Worker — `check_links.py --base-url http://127.0.0.1:8799` | **PASS** — 23 URLs | Local part: 12 HTML files, 683 internal links, 10 sitemap URLs. Remote part: 15 local Worker URLs (10 public routes, `/version.json`, 4 expected 404 routes) plus 8 production sitemap URLs read from the live robots.txt (all returned 200). Headers are checked on the responses. Plain port-3000 preview does not send Worker headers; header checks run against the local Worker. |
| 8 | Desktop Chromium suite (`.run/verify_release_1_0.py`, 1440×1000; dark context 1366×768) | **PASS** — 139/139 checks | All 19 reference selections, all 80 CT frames, zoom/reset/fullscreen/share/citation/bookmarks/filters/error recovery/rapid switching, deep links + refresh, search, educators, anatomy 38/54 + skull reference-only, all 12 lessons + quiz + worksheet, workspace mode switch + tour step 1→2 gating + exit, compare, about, feedback fallback/copy, metadata/sitemap/robots/version/private routes/source leakage, axe on 9 pages, zero console/page/failed-response errors |
| 9 | Mobile/responsive suite (`.run/verify_release_1_0_mobile.py`) | **PASS** — 70/70 checks | Mobile 390×844 for 10 pages, reference viewer compact layout and touch swipe, search and anatomy deep links, tablet 768×1024, widths 320–1920, 200% zoom equivalent, dark theme toggle + persistence, reduced motion, keyboard checks, skipped Firefox/WebKit, zero console/page/unexpected-response errors |
| 10 | `axe-core` WCAG 2.2 A/AA scans | **PASS** — 22 scans, 0 violations | 9 desktop light pages, 9 mobile 390 px pages, 4 desktop dark pages |
| 11 | Local Worker extra checks (curl) | **PASS** | `/review/orthoscope-medical-review-packet.md` (200, `text/markdown`, 10,613 bytes) and `/review/orthoscope-review-register.csv` (200, `text/csv`, 30,624 bytes); 17 private/source/unknown paths → 404 (including `/admin/`, `/atlas/`, `/api/health`, `/docs/`, `/experiments/`, `/models/`, `/registry/`, `/.env`, `/backend/main.py`); CSP/security headers, `Cache-Control: no-store` for `/version.json`, `public, max-age=86400` for `/reference-images/*`; see `docs/evidence/release-1.0/worker-extra-checks.txt` |
| 12 | Firefox / WebKit | **SKIPPED** | Browser binaries present, host libraries missing (`libxcb-shm.so.0`, `libX11-xcb.so.1`, GTK/Cairo/Pango for Firefox; GStreamer/GTK4 for WebKit). Not counted as passed. |
| 13 | Docker / full-app end-to-end suite | **NOT RERUN** | Out of scope for the static 1.0 release; unchanged backend from earlier cycles. Earlier full-app E2E was 40/40. |
| 14 | Sites deployment — preview and production (2026-12-24) | **PASS** | Preview deploy succeeded 00:46:15Z; production deploy succeeded 00:47:21Z; `sites inspect` reported `published: true` for both. Request IDs `orthoscope10preview20261224a1` and `orthoscope10production20261224a1`. |
| 15 | Deployed preview checks | **PASS** | `version.json` = `43222fd5824d`; `uptime_check.py --expect-build 43222fd5824d` PASS 16/16; `check_links.py --base-url` PASS 23 URLs; `/search/`, `/educators/` and both `/review/` files 200; `/atlas/`, `/admin`, `/api/feedback` 404; CSP/security headers present; Chromium smoke on 10 routes passed with 0 site errors / 0 failed responses. |
| 16 | Deployed live production checks | **PASS** | `version.json` = `43222fd5824d`; `uptime_check.py --expect-build 43222fd5824d` PASS 16/16; `check_links.py --base-url` PASS 25 URLs; `/search/`, `/educators/`, `/reference/`, both `/review/` files, `/version.json`, `/robots.txt`, `/sitemap.xml` 200; `/atlas/`, `/admin`, `/api/feedback`, `/atlas-data/x`, missing `_next` chunk 404; headers correct (`no-store` version, CSP, `X-Frame-Options: DENY`, cache `public, max-age=86400` for reference images); Chromium 1440×1000 smoke on all 10 public routes: one `h1` each, 0 non-beacon console/page errors, 0 failed responses; `/reference/` switched from Chest CT to Shoulder with 0 broken images; `/search/?q=MRI` showed matching text. |
| 17 | Host-injected Cloudflare beacon (deployed only) | **OBSERVED — blocked** | On Freebuff Sites, Cloudflare injects an Insights beacon script that the CSP blocks, producing one blocked-script console message per page. The script does not execute and no analytics request is sent. The previous live build showed the same message; local preview/Worker do not. |
| 18 | Rollback snapshot `8b86287d5f97` | **PASS** | Mirror of the pre-deploy live site: 219 files, 10,776,893 bytes; 72 education-data asset hashes and 97 reference hashes match, and `education-data/manifest.json` is included (73 files); archive `backups/rollback-8b86287d5f97.tar.gz` extracts identically; Chromium loaded all 8 routes on the restored copy with 0 console errors and 0 failed requests. |

## Contact-email rebuild `2283f91c0759` (2026-12-24T01:14Z)

Built with `NEXT_PUBLIC_EDUCATION_STATIC=1 NEXT_PUBLIC_CONTACT_EMAIL='orthoscope28@gmail.com' .venv/bin/python scripts/build_static_education.py --site-url https://orthoscope-education-y65uyy.freebuff.site`. Report: `public-demo/education-build-report.json` (build_id `2283f91c0759`; route allowlist pass; private scan pass; atlas absent). `scripts/build_static_education.py` was changed only to include non-empty public config values in the build-ID hash; with empty config the build ID is unchanged. Evidence files are under `docs/evidence/release-1.0/` with the names shown.

| Check | Result | Notes / evidence |
| --- | --- | --- |
| Static build | **PASS** — exit 0 | 250 files, 11,725,742 bytes; build `2283f91c0759`; email baked into `/about/`, `/feedback/` and 9 shared JS chunks; `contact-email-build.log` |
| `bun run typecheck` | **PASS** — exit 0 | Unchanged frontend code; run after build-script change |
| `bun test` | **PASS** — 84 pass, 0 fail | 147 ms; unchanged frontend code |
| Local `scripts/check_links.py` | **PASS** | 12 HTML files, 683 internal links, 10 sitemap URLs |
| Desktop Chromium suite (`.run/verify_release_1_0.py`) | **PASS** — 141/141 checks | Updated assertions: public email visible on `/about/`; `/feedback/` prepares `mailto:orthoscope28@gmail.com` and says it opens the visitor's own mail app; copy fallback; no claim of automatic send; zero axe violations; screenshots refreshed. `contact-email-desktop-suite.log`, `desktop-verification.json` |
| Mobile/responsive suite (`.run/verify_release_1_0_mobile.py`) | **PASS** — 70/70 checks | `contact-email-mobile-suite.log`, `mobile-verification.json` |
| Preview deploy and checks | **PASS** | Request ID `orthoscope10emailpreview20261224a1`; succeeded 2026-12-24T01:14:19.433Z (operation `001456d1-d6e5-4e45-8ede-435e51b2a881`); `version.json` = `2283f91c0759`; uptime 16/16 PASS; links PASS 24 URLs; email visible on `/about/`; feedback email behavior verified; `/review/` files 200; private paths 404. `deployed-email-preview-uptime.log`, `deployed-email-preview-links.log` |
| Production deploy and checks | **PASS** | Request ID `orthoscope10emailproduction20261224a1`; succeeded 2026-12-24T01:14:49.036Z (operation `df3691df-9283-4c81-81b6-04c242b8fdc4`); live `version.json` = `2283f91c0759`; uptime 16/16 PASS; links PASS 25 URLs; `/review/*` 200; `/admin`, `/atlas/`, `/api/feedback`, `/atlas-data/x` 404; live Chromium smoke of 10 routes passed with 0 site errors and 0 failed responses (one blocked host beacon message per page, as before); `/about/` mailto and `/feedback/` submit-to-mailto verified. `deployed-email-live-uptime.log`, `deployed-email-live-links.log`, `deployed-email-live-smoke.log`, `live-version.json`; screenshot `screenshots/release-1.0/deployed-live-feedback-email.png` |
| Rollback snapshot of previous live build `43222fd5824d` | **PASS** | Saved before rebuild (`backups/rollback-43222fd5824d/site`, `backups/rollback-43222fd5824d.tar.gz`): 250 files, 11,726,338 bytes; archive 8,053,770 bytes, SHA-256 `02a3c6d4d8cebd9a24eec2b23e82f682fb3ba03b5dc869faa09a07178c1b7dcf`; extraction matched with `diff -qr`; `rollback-copy-43222fd5824d.txt` |
| Full `pytest` after script change | **PASS** — 133 passed, 0 failed | Rerun after the config-aware build-ID script change, exit 0; covers data, API, alignment, reference images, medical review packet, atlas guard, static links and release invariants. |
| Docker / full-app E2E | **NOT RERUN** | Not needed for the static contact-email rebuild. `frontend/Dockerfile` now accepts `NEXT_PUBLIC_CONTACT_EMAIL` as a build arg (default `orthoscope28@gmail.com`) and `docker-compose.yml` passes it; Docker was not run here, so the first host build checks this. |

The historical commands below use the initial build ID `43222fd5824d`; for the current build substitute `--expect-build 2283f91c0759`.

## Commands and logs

```bash
# Shipped tests
cd frontend && bun run typecheck && bun test && cd ..
.venv/bin/python -m pytest -q

# Static build and link check
NEXT_PUBLIC_EDUCATION_STATIC=1 .venv/bin/python scripts/build_static_education.py \
  --site-url https://orthoscope-education-y65uyy.freebuff.site
.venv/bin/python scripts/check_links.py

# Local Worker and header/live checks
npx --yes wrangler@4.177.0 dev --config scripts/sites/wrangler.jsonc --port 8799 --ip 127.0.0.1
.venv/bin/python scripts/uptime_check.py http://127.0.0.1:8799 --expect-build 43222fd5824d
.venv/bin/python scripts/check_links.py --base-url http://127.0.0.1:8799
```

The browser and performance suites use workspace-only tooling under `.run/` (not shipped in the source ZIP):

```bash
export LD_LIBRARY_PATH=/tmp/pwlibs/usr/lib/x86_64-linux-gnu:/tmp/pwlibs/usr/lib:/tmp/pwlibs/lib/x86_64-linux-gnu
export FONTCONFIG_FILE=$PWD/.run/fonts.conf
.venv/bin/python .run/verify_release_1_0.py
.venv/bin/python .run/verify_release_1_0_mobile.py
.venv/bin/python .run/measure_release_1_0.py
```

Raw evidence copied to `docs/evidence/release-1.0/`:

- `desktop-verification.json` — 139 checks, axe results, console/page/response error counts, browser availability, lab timings.
- `mobile-verification.json` — 70 checks, mobile/dark axe results, widths, keyboard, reduced-motion, browser availability.
- `performance.json` — fresh-context LCP/CLS/resource measurements for 10 pages at desktop and mobile widths.
- `worker-uptime.log`, `worker-links.log`, `worker-headers.txt`, `worker-extra-checks.txt` — local Worker checks, including `/review/` copies, 404 paths, cache and security headers.
- `pytest-full.log`, `bun-test.log`, `typecheck.log`, `check-links.log` — shipped test outputs.
- `deployed-preview-uptime.log`, `deployed-preview-links.log`, `deployed-preview-smoke.txt`, `deployed-live-uptime.log`, `deployed-live-links.log`, `deployed-live-checks.txt`, `deployed-live-smoke.txt`, `live-version.json` — post-deploy checks from 2026-12-24.
- `rollback-copy-8b86287d5f97.txt` — rollback snapshot verification record.

## Test gaps and honest limits

- Only Chromium was exercised. Firefox and WebKit were skipped because of host libraries.
- Human accessibility, screen-reader and physical touch-device testing were not done.
- Browser suites and axe-core are workspace tooling, not shipped in the source archive; the source archive carries the application, tests, docs, scripts and generated static build, and its shipped tests were rerun from a clean extraction (see [release-1.0-backup-verification.md](release-1.0-backup-verification.md)).
- No Docker build, no real-user pilot and no qualified medical review were performed. Deployment and post-deploy checks were performed on 2026-12-24; the deployed host injects a CSP-blocked Cloudflare beacon (benign console message, no data sent).
- The desktop suite includes one intentional aborted image request to test retry; it is recorded separately and is not an unexpected failure.
