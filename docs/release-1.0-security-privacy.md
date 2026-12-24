# OrthoScope 1.0.0 — security and privacy review

Date: 2026-12-23/24 (current build `2283f91c0759` contact-email rebuild, deployed 2026-12-24T01:14:49Z; initial 1.0.0 build `43222fd5824d` was deployed 00:47:21Z). Scope: the **static public educational edition** (`public-demo/education-build`), its Worker headers, the deployed preview/production sites and the source/export hygiene around it. This is a release review, not a penetration test or formal certification.

## Public/private boundary checks (all passed)

| Check | Result | Evidence |
| --- | --- | --- |
| Private routes absent from static build, preview and live site | 404: `/admin/`, `/admin`, `/atlas/`, `/api/health`, `/api/owner/analytics`, `/docs/`, `/datasets/`, `/glossary/`, plus `/experiments/`, `/models/`, `/registry/`, `/validation/`, an unknown path and source paths | Desktop browser suite checks the first 8 private routes and 4 source/private file paths; extra local Worker curl checks cover the rest (`docs/evidence/release-1.0/worker-extra-checks.txt`); deployed live probes confirm `/atlas/`, `/admin`, `/api/feedback`, `/atlas-data/x` and a missing `_next` chunk return 404 (`docs/evidence/release-1.0/deployed-live-checks.txt`) |
| Source and secret files not in public build | `/.env`, `/backend/main.py`, `/RELEASE_REPORT.md`, `/docs/reference-images.md` absent; no owner token, database or backend URL in build | Desktop browser checks + build report `runtime_or_private_reference_scan: pass` |
| Public review copies present and correct | `/review/orthoscope-medical-review-packet.md` (200, `text/markdown`) and `/review/orthoscope-review-register.csv` (200, `text/csv`); 85 data rows; every row `not_reviewed` | Local Worker curl checks in `worker-extra-checks.txt`, deployed live probes in `deployed-live-checks.txt`, the shipped review-packet test and browser checks of the register content |
| No runtime API dependency | All browser suites ran against static files; no `/api` requests; pages work without Python, database or Docker | 141/141 desktop and 70/70 mobile on the contact-email rebuild (`2283f91c0759`); initial 1.0.0 build was 139/139 desktop and 70/70 mobile |
| Reference assets present in build | 99/99 files present with matching sizes and SHA-256; `check_links.py` passes | `docs/release-1.0-imaging-files.csv` (all 99 source and build files independently matched by SHA-256 and size) |
| Build allowlist | Route allowlist check pass; private/prototype routes moved out during build and restored in `finally` | `public-demo/education-build-report.json` |
| `robots.txt` | Disallows `/admin`, `/api/`, `/atlas`, `/atlas-data/`; points to sitemap | Desktop check |
| No secrets in source archive or backups | `.env`, `.venv`, `node_modules`, `data/`, `experiments/`, `models/`, `atlas/packs`, databases and `.run/` excluded by build scripts | `orthoscope-research-source.zip` and backup manifest (see backup verification) |

## Worker security headers (verified locally with Wrangler on `127.0.0.1:8799`, and on the deployed preview and production sites on 2026-12-24)

- `Content-Security-Policy`: `default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self' data:; connect-src 'self'; worker-src 'self' blob:; object-src 'none'; base-uri 'self'; form-action 'self' mailto:; frame-ancestors 'none'`.
- `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy` disabling camera, microphone, geolocation, payment, USB, magnetometer and gyroscope.
- `Cache-Control: no-store` for `/version.json` and error responses; HTML uses revalidation; reference assets use `public, max-age=86400`.
- `connect-src` stays `'self'` unless the owner sets the Worker variable `ANALYTICS_ORIGIN` at deploy time; the build has no collector endpoint by default.
- `check_links.py --base-url http://127.0.0.1:8799` passed 23 URLs: 15 local Worker URLs (10 public routes, `/version.json`, 4 expected 404 routes) plus 8 production sitemap URLs read from the live `robots.txt` (all 200), and it checks response headers.
- After deployment on 2026-12-24, the same headers were confirmed on `https://orthoscope-education-y65uyy.freebuff.site`: CSP, `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, referrer and permissions policies, COOP, `Cache-Control: no-store` for `/version.json`, `public, max-age=86400` for reference images, and 404 responses use `no-store`. The live link check passed 25 URLs (`docs/evidence/release-1.0/deployed-live-checks.txt`, repeated for the contact-email rebuild in `deployed-email-live-links.log`); live probes on the contact-email rebuild also confirmed `/admin`, `/atlas/`, `/api/feedback` and `/atlas-data/x` return 404. The CSP `form-action` directive permits `mailto:` for the feedback email fallback.
- `uptime_check.py` passed 16/16 checks at the local Worker: 10 public routes, `version.json`, `robots.txt`, `sitemap.xml`, a missing path and two private paths (404). It does not check `/review/`; that is covered by the extra curl checks in `docs/evidence/release-1.0/worker-extra-checks.txt`, which also confirm 17 private/source/unknown paths return 404 and that `/version.json` is `no-store` and `/reference-images/*` is `public, max-age=86400`.

## Privacy posture

- No cookies, no persistent visitor identifier, no fingerprinting, no advertising and no allowed third-party scripts. The only browser storage used by the public site is local display preference and local learning/reference state (`localStorage`/`sessionStorage`), described on `/about#privacy`.
- On Freebuff Sites, Cloudflare injects an Insights beacon script into HTML responses. The CSP blocks that script, so it does not execute and sends no analytics request. This produces one blocked-script console message per deployed page; the previous live build had the same blocked beacon. Local preview and the local Worker do not inject it. No Cloudflare analytics is enabled.
- **Public visitor analytics and stored feedback are not active.** If no collector endpoint is configured at build time, the analytics client sends nothing. The feedback page explains that a server inbox is not configured and offers a copy fallback plus an email fallback that opens the visitor's own mail app addressed to the public project email `orthoscope28@gmail.com` (set via `NEXT_PUBLIC_CONTACT_EMAIL` in build `2283f91c0759`). `/about/` shows the same public address. Visitors are warned not to send patient or private data. The owner chose Option A (host the full app), not hosted yet; see [option-a-host-app.md](option-a-host-app.md).
- Reference images are normal-anatomy examples from Wikimedia Commons. No DICOM, measurements, patient identifiers, model predictions, heatmaps, private atlas packs or restricted datasets are shipped.
- The medical-review packet states that no content has qualified medical review. No reviewer names, credentials or endorsements are invented.
- The site is educational and makes no diagnostic claim. `/about` includes AI disclosure, methods, limitations, credits, privacy and accessibility sections.

## Residual risks and limits

- **Weaker CSP than a nonce/hash policy.** Next.js static export needs inline hydration scripts and styles, so the Worker allows `'unsafe-inline'` for scripts and styles. There is no user-generated HTML in the static edition, and no third-party scripts are allowed; a strict CSP requires a server-rendered build.
- A static site has no server-side access control. Protection of private material relies on the build allowlist and on never uploading the repository, `.env`, `data/`, `experiments/`, `models/` or `atlas/packs/`.
- The local preview server on port 3000 is a plain Python static server without the Worker headers; header checks were run against the local Worker on port 8799 and against the deployed preview/production sites.
- Firefox/WebKit were not launched; only Chromium was tested. No external penetration test, dependency CVE audit or formal privacy impact assessment was done.
- The deployed site on Freebuff Sites has a host-injected Cloudflare beacon that the CSP blocks. Enabling it would require a CSP change, an owner privacy decision and a privacy-notice update. The live site now serves build `2283f91c0759` (contact-email rebuild; initial 1.0.0 build `43222fd5824d`); rollback snapshots `backups/rollback-43222fd5824d.tar.gz` and `backups/rollback-8b86287d5f97.tar.gz` are saved locally. The public email `orthoscope28@gmail.com` is shown on `/about/` and in the feedback mail-app fallback; it is public and should not receive patient or private data.

See also [security.md](security.md), [privacy.md](privacy.md), [analytics-access.md](analytics-access.md) and [feedback.md](feedback.md).
