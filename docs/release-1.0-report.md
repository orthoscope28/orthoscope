# OrthoScope 1.0.0 — Final Professional Release report

**Release:** OrthoScope — Interactive Musculoskeletal Imaging, version **1.0.0**
**Date:** 2026-12-24 (UTC; current static build `2026-12-24T01:09:12Z`; initial 1.0.0 build `2026-12-24T00:07:14Z`)
**Creator:** Cole Kim
**Build:** `public-demo/education-build`, build ID **`2283f91c0759`** (contact-email rebuild of 1.0.0; initial 1.0.0 build was `43222fd5824d`), 250 files, 11,725,742 bytes
**Live site:** `https://orthoscope-education-y65uyy.freebuff.site` serves build `2283f91c0759` since 2026-12-24T01:14:49Z. The preview `https://orthoscope-education-y65uyy-preview.freebuff.site` serves it since 2026-12-24T01:14:19Z. Both report `published: true`. The public project email `orthoscope28@gmail.com` is shown on `/about/` and used by the `/feedback/` email fallback.
**Decision:** Released and deployed after explicit owner approval on 2026-12-24. The initial 1.0.0 build `43222fd5824d` was deployed at 00:47:21Z; the contact-email rebuild `2283f91c0759` was deployed at 01:14:49Z after the owner supplied the project email. Complete rollback snapshots are saved for `43222fd5824d` (`backups/rollback-43222fd5824d.tar.gz`) and `8b86287d5f97` (`backups/rollback-8b86287d5f97.tar.gz`). The owner chose **Option A** (host the full app for stored feedback and visitor counts) on 2026-12-24; the full app is not hosted yet (see [option-a-host-app.md](option-a-host-app.md)). Medical review, human accessibility testing, a human pilot, Option A hosting and owner secrets remain owner/external tasks.

This release keeps the public static educational edition, the synthetic-only model exercise, the public reference images and the visual identity. It adds the final public pages, a hardened reference viewer, the medical-review packet, complete inventories and release documentation. It does not invent medical review, credentials, endorsements, analytics, pilot results or feedback. It was deployed only after the owner approved it, and each previous live build was saved for rollback before deployment.

## Deliverables (20)

| # | Deliverable | Where |
| --- | --- | --- |
| 1 | Source ZIP | [`orthoscope-research-source.zip`](../orthoscope-research-source.zip); final size and SHA-256 are in [`RELEASE_1.0_CHECKSUMS.txt`](../RELEASE_1.0_CHECKSUMS.txt) (also summarised in [backup verification](release-1.0-backup-verification.md)) |
| 2 | Production static build | [`public-demo/education-build/`](../public-demo/education-build/) — build `2283f91c0759` (contact-email rebuild of 1.0.0), 250 files, 11,725,742 bytes; initial 1.0.0 build `43222fd5824d` was 250 files, 11,726,338 bytes |
| 3 | Working preview | Local preview server on `http://127.0.0.1:3000`; deployed preview `https://orthoscope-education-y65uyy-preview.freebuff.site` and live production `https://orthoscope-education-y65uyy.freebuff.site` both serve build `2283f91c0759`; shown in the Freebuff preview panel. |
| 4 | Desktop screenshots | [`screenshots/release-1.0/`](../screenshots/release-1.0/): `home-desktop.png`, `search-desktop.png`, `educators-desktop.png`, `reference-desktop.png`, `anatomy-desktop.png`, `learn-desktop.png`, `workspace-desktop.png`, `compare-desktop.png`, `about-desktop.png`, `feedback-desktop.png` — all **1440×1000** PNGs — plus `home-desktop-dark.png` at **1366×768** |
| 5 | Mobile and responsive screenshots | Same folder: `*-mobile.png` for home, search, reference, educators, anatomy, learn, workspace, compare, about and feedback — **780×1688** PNGs from a 390×844 CSS viewport at 2× device scale; `home-tablet.png`, `reference-tablet.png`, `anatomy-tablet.png` (768×1024 at 1×); 320 px shots `home-320.png`, `reference-320.png`, `educators-320.png`, `anatomy-320.png`, `learn-320.png`, `workspace-320.png`, `about-320.png` (320×568); `home-zoom200-mobile.png` (1366×768 PNG from a 683×384 CSS viewport at 2× for the 200% zoom equivalent) |
| 6 | Comprehensive development report | This document |
| 7 | Before/after comparison | [release-1.0-before-after.md](release-1.0-before-after.md) |
| 8 | Anatomy coverage matrix | [release-1.0-coverage-matrix.csv](release-1.0-coverage-matrix.csv) (54 structures) and [release-1.0-region-coverage.csv](release-1.0-region-coverage.csv) (15 regions) |
| 9 | Imaging inventory | [release-1.0-imaging-inventory.csv](release-1.0-imaging-inventory.csv) (19 selections) and [release-1.0-imaging-files.csv](release-1.0-imaging-files.csv) (99 files with bytes and SHA-256) |
| 10 | Lesson inventory | [release-1.0-lesson-inventory.csv](release-1.0-lesson-inventory.csv) (12 lessons) |
| 11 | Licence register | [release-1.0-licence-register.csv](release-1.0-licence-register.csv) (19 selections with source, licence URL, attribution and changes) |
| 12 | Medical review packet, register and evidence guide | [medical-review-packet.md](medical-review-packet.md) · [medical-review-evidence-guide.md](medical-review-evidence-guide.md) · public copy [`/review/`](../public-demo/education-build/review/orthoscope-medical-review-packet.md) · register [orthoscope-review-register.csv](../frontend/public/review/orthoscope-review-register.csv) (85 rows, all `not_reviewed`) |
| 13 | Analytics and feedback setup instructions | [release-1.0-analytics-feedback-setup.md](release-1.0-analytics-feedback-setup.md), with full detail in [analytics-access.md](analytics-access.md), [feedback.md](feedback.md) and [option-a-host-app.md](option-a-host-app.md) |
| 14 | Performance report | [release-1.0-performance.md](release-1.0-performance.md) |
| 15 | Accessibility report | [release-1.0-accessibility.md](release-1.0-accessibility.md) |
| 16 | Test results | [release-1.0-test-results.md](release-1.0-test-results.md); raw JSON evidence in [`docs/evidence/release-1.0/`](evidence/release-1.0/) |
| 17 | Security and privacy review | [release-1.0-security-privacy.md](release-1.0-security-privacy.md) |
| 18 | Backup and archive verification | [release-1.0-backup-verification.md](release-1.0-backup-verification.md) |
| 19 | Deployment and rollback guide | [release-1.0-deployment-rollback.md](release-1.0-deployment-rollback.md) |
| 20 | Owner-only checklist | [release-1.0-owner-checklist.md](release-1.0-owner-checklist.md) |

## 1. What changed in 1.0.0

- **Identity and home page.** Title is `OrthoScope — Interactive Musculoskeletal Imaging`, version `1.0.0`, last updated `2026-12-23`, tagline “Explore human anatomy, one image at a time.” The home page now has three primary buttons — “Explore medical imaging” (Reference images), “Learn anatomy” (Anatomy Explorer) and “Investigate imaging research” (guided Imaging Workspace) — with secondary links to Learn, Compare and Educators, dynamically computed honest counts and a real reference preview with selectable CT slices. It makes no API calls.
- **New public pages.** `/search/` provides local full-site search (pages, reference images, anatomy structures, lessons) with URL-synced query, type filters, counts and empty states. `/educators/` gives classroom sequences, copyable citations and links to the review packet and register. Sitemap now lists 10 public routes; the static export has 12 HTML files.
- **Reference images.** Added two public-domain cervical spine X-rays (anteroposterior and lateral) from UC San Diego Health via Bonepit on Wikimedia Commons (VRT ticket `2018030210000886`, Public Domain Mark). Coverage is now **14 of 15 prioritized regions** and **38 of 54 anatomy structures**; only **Skull and jaw** is reference-only. Totals: **17 single images** (15 X-rays: 13 CC0 1.0 + 2 public domain; 2 CC BY-SA 4.0 knee MRI slices) plus **2 CC0 CT stacks** (40 slices each); **19 selections**, **99 files**, **3,844,075 bytes**.
- **Reference viewer.** Adds view-only zoom and pan, fullscreen, reset, keyboard and touch controls, nearby-slice preload, share links, citations, bookmarks, failed-image fallback with a cache-keyed retry, deep links and a compact mobile layout where the selector starts collapsed and the image fits fully in the first 390×844 viewport. The label line states: “Normal-anatomy reference · not DICOM · no measurements · no model output or heatmap · not medically reviewed”.
- **Anatomy Explorer.** Fixed stale spine and cervical notes that still said no viewable image exists. Body-map marker positions were adjusted for touch target separation; active region filter counts pass dark-theme contrast. Structure links open matching reference images with clear teaching labels and disclaimers.
- **Medical review kit.** Generated `docs/medical-review-packet.md`, a public copy at `/review/orthoscope-medical-review-packet.md`, and an editable 85-row register at `/review/orthoscope-review-register.csv` covering 17 images, 2 stacks, 54 anatomy entries and 12 lessons. Every row is `not_reviewed`; reviewer fields are empty.
- **Accessibility and visual polish.** Fixed light and dark contrast tokens, sidebar label opacity, mode-toggle contrast, viewer key-hint contrast, focusable scroll regions for data tables, mobile header spacing and reference-viewer layout. Automated axe scans report zero violations on all tested pages in desktop light, mobile light and desktop dark contexts.
- **Documentation and release artifacts.** Updated stale counts in reference docs and status pages; added the 1.0 report, inventories, licences, performance, accessibility, test, security/privacy, backup, deployment/rollback and owner-checklist documents. Publication records now show the initial 1.0.0 build `43222fd5824d` deployed at 00:47:21Z and the contact-email rebuild `2283f91c0759` deployed at 01:14:49Z, with verified rollback snapshots. The contact-email rebuild adds `orthoscope28@gmail.com` to the About page and feedback email fallback, and changes the build ID derivation so non-empty public config values (contact email, collector endpoints) are part of the build ID.

## 2. Final build and routes

| Item | Value |
| --- | --- |
| Build directory | `public-demo/education-build` |
| Build ID / time | `2283f91c0759` / `2026-12-24T01:09:12Z` (initial 1.0.0 build `43222fd5824d` / `2026-12-24T00:07:14Z`) |
| Files / bytes | 250 files, 11,725,742 bytes (initial build: 250 files, 11,726,338 bytes) |
| Largest file | `_next/static/chunks/349-17da4b83020290eb.js`, 408,549 bytes |
| Public HTML routes | `/`, `/workspace/`, `/learn/`, `/anatomy/`, `/reference/`, `/compare/`, `/about/`, `/feedback/`, `/search/`, `/educators/`, `/404/`, `/404.html` |
| Sitemap | 10 public URLs; robots disallows `/admin`, `/api/`, `/atlas`, `/atlas-data/` |
| Review documents | `/review/orthoscope-medical-review-packet.md`, `/review/orthoscope-review-register.csv` |
| Site metadata | `/version.json`, `/sitemap.xml`, `/robots.txt`, `/og.png` (1200×630, 61,618 bytes) |
| Reference assets | 99 files, 3,844,075 bytes (15 X-rays, 2 MRI slices, 80 CT slices, 2 licence texts) |
| Private atlas | Absent; `atlas.enabled: false` in `public-demo/education-build-report.json` |
| Build checks | Route allowlist pass; runtime/private reference scan pass; `check_links.py` PASS (12 HTML files, 683 internal links, 10 sitemap URLs) |

## 3. Coverage: anatomy, regions and imaging

- **Regions:** 14 of 15 prioritized regions have a viewable example. **Skull and jaw** is the only reference-only region. Cervical spine now has 2 public-domain X-rays.
- **Structures:** 38 of 54 have a viewable example (public reference image and/or synthetic knee MRI example). The 16 reference-only structures are skull, mandible, coccyx, scaphoid, lunate, triquetrum, pisiform, trapezium, trapezoid, capitate, hamate, calcaneus, navicular, cuboid, cuneiforms and intervertebral discs. See [release-1.0-coverage-matrix.csv](release-1.0-coverage-matrix.csv).
- **Reference selections:** 19 (17 single images + 2 CT stacks). Each selection has author, source page, source file, original URL, changes, licence and caveat in [release-1.0-imaging-inventory.csv](release-1.0-imaging-inventory.csv). All 99 asset and licence files, with SHA-256 and build presence, are in [release-1.0-imaging-files.csv](release-1.0-imaging-files.csv).
- **Licences:** 13 CC0 1.0 X-rays, 2 public-domain cervical spine X-rays, 2 CC0 1.0 CT stacks, 2 CC BY-SA 4.0 knee MRI slices. Details are in [release-1.0-licence-register.csv](release-1.0-licence-register.csv); local licence texts are `CC0-1.0.txt` and `CC-BY-SA-4.0.txt`.
- **Public labels:** reference images are normal-anatomy examples, not DICOM, no measurements, no model output or heatmap, not medically reviewed. They are never mixed with synthetic model predictions.

## 4. Lessons

All **12 lessons** render and work with an activity and a knowledge check: 4 Beginner, 4 Intermediate and 4 Advanced, 4–6 minutes each, each with 4 quiz options, 4 activity steps and 2–3 references. Lesson ids and deep links are in [release-1.0-lesson-inventory.csv](release-1.0-lesson-inventory.csv). The public Learn area also includes anatomy quiz, randomized practice, missed-question review, bookmarks, printable worksheet and local progress. No lesson uses real patient images or teaches anatomical identification from the synthetic phantom.

## 5. Medical review packet

The packet explains what OrthoScope is and is not, lists the 19 reference selections, 54 anatomy entries and 12 lessons, explains how to review, and records that no content has qualified medical review yet. The editable register has **85 data rows** and columns for reviewer name, qualifications, date, status and notes; every row is `not_reviewed` and blank. No reviewer, qualification, endorsement or affiliation is invented. See [medical-review-packet.md](medical-review-packet.md).

## 6. Analytics and feedback

Public persistent analytics and a stored feedback inbox are **not active** on the static site. The analytics client sends nothing while no endpoint is configured. The feedback page prepares an email to the public project address **`orthoscope28@gmail.com`** in the visitor's mail app, keeps the copy fallback and never claims delivery. The About page shows the same address. The repository has a tested local full-app owner dashboard and supports an owner-hosted collector. The owner chose **Option A** (host the full app) on 2026-12-24; the full app source is in `backend/` and `frontend/` with `docker-compose.yml`, but it is not hosted yet. Host requirements and next steps are in [option-a-host-app.md](option-a-host-app.md); setup details are in [release-1.0-analytics-feedback-setup.md](release-1.0-analytics-feedback-setup.md).

## 7. Performance (local lab)

Measured on the initial 1.0.0 build `43222fd5824d` in fresh Chromium contexts by `(.run/measure_release_1_0.py)`. The current contact-email rebuild `2283f91c0759` differs only by contact-email text/config and was not re-measured. Lab-only numbers, not field Core Web Vitals. Desktop 1366×768: FCP 52–112 ms, LCP 52–192 ms, load 58–129 ms, zero CLS on home, search, reference, educators, about and feedback; CLS 0.123–0.272 on workspace, compare, anatomy and learn during hydration; uncompressed local page weight 1.61–1.79 MB including visible-link prefetches. Mobile 390×844: FCP 32–64 ms, LCP 40–176 ms, CLS 0 on all 10 pages, page weight 0.75–1.79 MB. Home and reference load only 3 reference image files initially (40-slice CT stacks are not all downloaded up front). One scripted interaction was handled in 16–24 ms (INP proxy, not field INP). Full tables and limits: [release-1.0-performance.md](release-1.0-performance.md).

## 8. Accessibility

`axe-core` WCAG 2.2 A/AA scans returned **0 violations** in 22 scans (9 desktop pages, 9 mobile 390 px pages, 4 dark pages). Scripted checks cover skip link, focus indicator, tab order, Enter activation, touch swipe on the CT viewer, reduced motion, dark theme persistence, widths 320–1920 px without horizontal overflow and a 200% zoom equivalent. **No human screen-reader or real-device testing was done.** Firefox and WebKit were skipped because the host lacks their required libraries. Details and limits: [release-1.0-accessibility.md](release-1.0-accessibility.md).

## 9. Tests

| Check | Result |
| --- | --- |
| `bun run typecheck` | exit 0 |
| `bun test` | 84 pass, 0 fail (9 files, 398 expectations) |
| Full `pytest` | 133 passed, 0 failed |
| Static build (`build_static_education.py --site-url …`) | exit 0, build `43222fd5824d`, 250 files, 11,726,338 bytes |
| `scripts/check_links.py` (local) | PASS — 12 HTML files, 683 internal links, 10 sitemap URLs |
| Desktop Chromium suite (`.run/verify_release_1_0.py`, 1440×1000; dark 1366×768) | **139/139** checks passed |
| Mobile/responsive suite (`.run/verify_release_1_0_mobile.py`) | **70/70** checks passed |
| Local Worker (`wrangler dev`, port 8799) | `uptime_check.py` 16/16 PASS; `check_links.py --base-url` PASS for 23 URLs (15 local Worker URLs + 8 live production sitemap URLs); extra curl checks confirm `/review/` files return 200 and 17 private/source/unknown paths return 404; headers present |
| Initial preview and production deployment (Sites, 2026-12-24) | Build `43222fd5824d`: preview deployed 00:46:15Z, production 00:47:21Z; both `published: true`; live `version.json` = `43222fd5824d`; preview uptime 16/16 PASS; live uptime 16/16 PASS; live link check PASS (25 URLs); `/search/`, `/educators/` and `/review/` files 200; `/atlas/`, `/admin`, `/api/feedback`, `/atlas-data/x` and missing `_next` chunk 404; Chromium smoke of 10 live routes, reference selector switch and search passed with 0 site errors and 0 failed responses |
| Contact-email rebuild `2283f91c0759` (2026-12-24) | `NEXT_PUBLIC_CONTACT_EMAIL=orthoscope28@gmail.com` build: exit 0, 250 files, 11,725,742 bytes. `bun run typecheck` exit 0; `bun test` 84 pass; full `pytest` 133 passed after the config-aware build-ID script change; local `check_links.py` PASS (683 links, 10 sitemap URLs). Updated desktop suite **141/141** (adds contact-email and mailto fallback checks); mobile/responsive suite **70/70**; axe scans still 0 violations. Preview deployed 01:14:19Z; production 01:14:49Z; live `version.json` = `2283f91c0759`; preview and live uptime 16/16 PASS; live link check PASS 25 URLs; email visible on `/about/`; `/feedback/` produces `mailto:orthoscope28@gmail.com` and copy fallback without claiming auto-send; Chromium live smoke of 10 routes passed with 0 site errors and 0 failed responses. Rollback snapshot of `43222fd5824d` saved (`backups/rollback-43222fd5824d.tar.gz`). |
| Console / page / failed-response errors | 0 in desktop and mobile suites and in the deployed live smoke (the intentional aborted image in the retry test is recorded separately). On the deployed host only, Cloudflare injects an Insights beacon that the CSP blocks, giving one blocked-script console message per page; no beacon runs and no request is sent (the previous live build had the same message). |
| Firefox / WebKit | Skipped — host libraries missing |
| Docker / full-app E2E | Not rerun in this pass; not needed for the static release |

Rerun commands and evidence files: [release-1.0-test-results.md](release-1.0-test-results.md).

## 10. Security and privacy

Private routes and source/secret files are absent from the public build; review copies return 200; no runtime API or allowed third-party script is loaded; the Worker sends CSP, `nosniff`, `X-Frame-Options: DENY`, referrer and permissions headers and `no-store` for `/version.json` on the deployed site. On Freebuff Sites, Cloudflare injects an Insights beacon script that the CSP blocks; the script does not run and no analytics request is sent. No cookies or persistent identifiers are used; public analytics and stored feedback are off unless the owner configures a collector. The public contact email `orthoscope28@gmail.com` is deliberately published on `/about/` and in the feedback fallback. Residual risk: static Next export needs `'unsafe-inline'` for scripts and styles. Full review: [release-1.0-security-privacy.md](release-1.0-security-privacy.md).

## 11. Backup, archive and deployment

- Local source backup, Git history bundle and manifest (with a per-file SHA-256 list) were created and verified by extraction and hash checks; the source ZIP was rebuilt and verified by clean extraction. Exact sizes, checksums and restore results are in [release-1.0-backup-verification.md](release-1.0-backup-verification.md) and [`RELEASE_1.0_CHECKSUMS.txt`](../RELEASE_1.0_CHECKSUMS.txt).
- Deployment **was performed on 2026-12-24** after explicit owner approval. Initial build `43222fd5824d`: preview 00:46:15Z, production 00:47:21Z. Contact-email rebuild `2283f91c0759`: preview 01:14:19Z, production 01:14:49Z. The live site serves `2283f91c0759`; live checks passed (uptime 16/16, link check 25 URLs, route/header probes, Chromium smoke including email fallback).
- Rollback snapshots were saved before each deploy: `backups/rollback-43222fd5824d.tar.gz` (previous live build: 250 files, 11,726,338 bytes; SHA-256 `02a3c6d4d8cebd9a24eec2b23e82f682fb3ba03b5dc869faa09a07178c1b7dcf`; verified extraction) and `backups/rollback-8b86287d5f97.tar.gz` (219 files, 10,776,893 bytes; SHA-256 `95367303443a0342b06726568ff0d86a106e97fbcc1e43922ac8c2c08d6cbb19`; all 8 routes verified in Chromium). Rollback steps and the full deployment record are in [release-1.0-deployment-rollback.md](release-1.0-deployment-rollback.md).
- External dependencies are listed in [release-1.0-external-dependencies.md](release-1.0-external-dependencies.md).

## 12. Limits and external blockers

- No qualified medical or anatomy review exists yet; reviewer fields stay empty until a real review is documented.
- No human accessibility testing, screen-reader testing, real touch-device testing or pilot with real participants has been done. No participant data, quotes or analytics counts are claimed.
- Firefox and WebKit could not launch in this environment; only Chromium was tested.
- Public persistent analytics and a stored feedback inbox require the full app (Option A, chosen by the owner) or an external collector. The full app is not hosted yet; hosting needs an external account, a code delivery path and owner secrets. See [option-a-host-app.md](option-a-host-app.md).
- Private atlas packs, restricted datasets, cleared diagnostic multi-region imaging and bone models are not published. Future expansion needs rights clearance and qualified review.
- The static export's CSP allows inline scripts and styles; a strict nonce/hash CSP needs a server-rendered build.
- Local performance and CLS figures are lab measurements, not field data; hydration-related CLS on four pages is reported honestly.
- Freebuff Sites injects a Cloudflare Insights beacon into HTML; the CSP blocks it, giving one blocked-script console message on deployed pages. No analytics data is collected. Removing the message would require either allowing Cloudflare analytics (an owner privacy decision) or host-level control not available here.
- The public project email `orthoscope28@gmail.com` is now shown on `/about/` and used by the `/feedback/` mail-app fallback. It is a public address; do not send patient data or private records to it, and monitor it for spam.
- Known technical debt (no user-facing change in this release): `/reference/page.tsx` is a large single client component; `frontend/lib/imagingAvailability.ts` mirrors `configs/imaging_availability.json` by hand; the home page re-declares two site constants instead of importing them; and two Python generators parse `lessons.data.ts` with regex readers. These are candidates for a future refactor.
- Docker and the full-app end-to-end suite were not rerun in this pass.

## 13. File guide

```
docs/release-1.0-report.md                  this report
docs/release-1.0-before-after.md            before/after comparison
docs/release-1.0-coverage-matrix.csv        54 anatomy structures
docs/release-1.0-region-coverage.csv        15 prioritized regions
docs/release-1.0-imaging-inventory.csv      19 reference selections
docs/release-1.0-imaging-files.csv          99 files, bytes, SHA-256
docs/release-1.0-licence-register.csv       licences and attribution
docs/release-1.0-lesson-inventory.csv       12 lessons
docs/release-1.0-performance.md             lab measurements
docs/release-1.0-accessibility.md           automated accessibility results
docs/release-1.0-test-results.md            checks and rerun commands
docs/release-1.0-security-privacy.md        security and privacy review
docs/release-1.0-backup-verification.md     backup and ZIP verification
docs/release-1.0-deployment-rollback.md     deploy and rollback steps
docs/option-a-host-app.md                   where the full app is; Option A hosting needs
docs/release-1.0-external-dependencies.md   runtime/build/data dependencies
docs/release-1.0-owner-checklist.md         owner-only tasks
docs/release-1.0-analytics-feedback-setup.md analytics/feedback setup
RELEASE_1.0_CHECKSUMS.txt                   final ZIP, backup and build checksums
docs/medical-review-packet.md               medical review packet
docs/medical-review-evidence-guide.md      how to obtain and keep review evidence
frontend/public/review/                     public packet and register copies
docs/evidence/release-1.0/                  raw verification JSON/logs and deployed checks
screenshots/release-1.0/                    desktop, mobile, tablet, 320, zoom and live-site screenshots
public-demo/education-build/                deployed static build (live 2026-12-24)
orthoscope-research-source.zip              clean source archive
scripts/build_release_1_0_inventories.py    regenerates the inventory CSVs
```
