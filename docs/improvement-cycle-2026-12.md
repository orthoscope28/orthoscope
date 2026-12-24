# OrthoScope improvement cycle — December 2026

Date: 2026-12-23. Branch: `freebuff/7e0d8efd50ddd8dcab3f4cac`. Prepared for owner review, then published to the public static site on 2026-12-23 after owner approval (see **Publication update** below). **No source was pushed, no restricted store was published, and no third party was contacted.** Until that approval, the public site served the 2026-12-22 build.

**Publication update (2026-12-23):** The owner approved publishing the new version. Preview and production were deployed from root `deploy.json` with the default static build (`build_id 25a321e89c8d`, 135 files, 7,323,789 bytes) and `sites inspect` reported `published: true` for both. Live checks after propagation: `version.json` matched, `uptime_check.py --expect-build 25a321e89c8d` OK (13/13), `check_links.py --base-url` PASS (live: 19 URLs), and a Chromium smoke test passed on home, workspace, learn, anatomy, compare, about and feedback with no `/api` requests. `/admin/`, `/atlas/`, `/api/health` and `/atlas-data/manifest.json` still return 404. Still not public: the atlas owner preview, `/admin`, the full app, public analytics collection and stored feedback. Details and evidence: `docs/deployment.md` → Publication record (2026-12-23).

**Reference-images update (2026-12-23, later same day):** After this cycle was published, the owner asked to fix an Anatomy Explorer load error and add viewable imaging beyond the 3 synthetic knee exams. A follow-up build (`build_id 8b86287d5f97`, built 2026-12-23T22:13:27Z, 237 files, 11,168,731 bytes) fixes the stale-manifest cache bug and adds `/reference/` with public normal-anatomy X-ray, CT and MRI reference images from Wikimedia Commons. It has 36 of 54 anatomy structures and 13 of 15 regions viewable; the workspace still has the same 3 synthetic knee MRI cases. Preview and production were deployed on 2026-12-23 (22:14:54Z and 22:15:58Z UTC) after owner approval; `sites inspect` reported `published: true` for both, `version.json` matched `8b86287d5f97`, `uptime_check.py --expect-build 8b86287d5f97` passed (14/14), live link check passed (21 URLs), and Chromium smoke passed 30/30 on preview and production. See `docs/reference-images.md`, `docs/feature-status.md` and `docs/deployment.md`. The sections below record the earlier 2026-12-23 cycle and remain historical.

## 1. Before and after

| Area | Public site before (deployed 2026-12-22) | New build (2026-12-23, published) |
| --- | --- | --- |
| Brand title | Knee-MRI wording | `OrthoScope \| Interactive Musculoskeletal Imaging` |
| Homepage headline | Knee-MRI exploration wording | `Explore anatomy, one slice at a time.` |
| Homepage description | Knee-specific | `Explore musculoskeletal imaging, discover anatomical structures and understand how medical imaging models work through interactive visualization.` |
| Homepage content | Knee hero and preview only | General platform hero with honest live counts: 1 viewable region, 3 synthetic MRI exams, 54 anatomy entries, 12 lessons; knee preview is labelled as the one available example |
| Imaging regions viewable | 1 (knee, simulated MRI) | **1 (knee, simulated MRI)** — no real imaging was cleared or added |
| Imaging cases in public build | 3 synthetic MRI exams | **3 synthetic MRI exams** (0 real CT, 0 real MRI, 0 X-ray, 0 bone models) |
| Anatomy Explorer | 54 structures; view links on 3; no availability filter | 54 structures; anterior/posterior schematic body map with zoom, search (common and scientific), region filters, prominent **Available imaging (3)** filter, related structures, direct study links, structured anatomy notes, review-status notice, collapsible research details |
| Explore / Research modes | Research-oriented workspace only | Mode switch preserving case, plane, slice and view; Explore simplifies controls and adds guidance, Research retains technical detail; Compare adapts its explanation and tables |
| Public Learn lessons | 1 (`overlay`) | **12** interactive lessons across beginner, intermediate and advanced, each with objective, activity, knowledge check, answer explanation, references, time estimate, next lesson and local completion |
| Optional learning tools | None | Anatomy quiz, randomized practice, missed-question review, bookmarks, printable worksheet, lesson hash links, local progress with v1/v2 migration |
| About page | Absent from public build | Present; creator Cole Kim; no invented credentials; AI-assisted development disclosed |
| Feedback page | Absent from public build | Present with structured questions, technical-problem flag, honeypot, minimum fill time and no-medical-data notice. **Static edition has no server inbox**; offers a copy fallback (email only when a contact address is configured); full app stores and shows feedback |
| Owner analytics | Earlier full-app dashboard, fewer metrics; not available publicly | Full app dashboard with 20 stat cards, five-stage funnel, date presets + custom range, trends, CSV/JSON exports, feedback inbox, 180-day retention, webdriver exclusion and owner opt-out. **Still not active on the public static site** |
| SEO | Minimal static metadata | Sitemap (7 public URLs), robots with sitemap reference and private disallows, canonicals, per-page metadata, Open Graph/Twitter, new 1200×630 `og.png`, JSON-LD, noindex admin |
| Security headers | Minimal / absent | CSP, Referrer-Policy, Permissions-Policy, X-Content-Type-Options, X-Frame-Options, COOP, no-store on `version.json` and 404s |
| Caching | Not tuned | Immutable 1-year for `/_next/static/*` and `/education-data/assets/*`; `no-cache` HTML/manifest; `no-store` version/404 |
| Version and error handling | No build identity; basic error boundary | `/version.json` with build id; client version check with refresh notice; error boundary/retry retained; missing-image handling |
| Deep links and refresh | Workspace URL could lose the slice on share/refresh | Slice now kept in URL; verified by unit test and browser refresh |
| Static build | 120 files, 6,829,316 bytes reported | 135 files, 7,323,789 bytes reported; largest file 408,549 bytes |
| Homepage initial transfer (local measurement) | 1,379,101 bytes in 28 requests | **691,716 bytes in 36 requests (−49.8%)**; JS 1,097,768 → **514,535 bytes (−53.2%)** |
| Screenshots | Old set | 34 new screenshots in `screenshots/cycle/` covering desktop, mobile and full-app owner features |

## 2. Discrepancies between development, private and public versions

1. **Knee-only homepage:** the deployed static copy had knee-specific hero text from the original release, while the full app was becoming a general platform. Fixed in the prepared build.
2. **One lesson public versus more in development:** the static exporter copied a capabilities file that listed only one lesson. All 12 lessons now export and were tested in the browser.
3. **Three exams public versus 170 in the full demo database:** the static exporter deliberately copies only the quick synthetic fixture (142, 148, 151) to keep the download small. The full app has 170 synthetic exams. The new build still shows 3 in the static edition, now stated plainly.
4. **54 anatomy entries but only 3 viewable:** the registry lists 54 structures; only the synthetic knee fixture has example slices. The new explorer shows availability prominently instead of implying full coverage.
5. **No public analytics or feedback inbox:** Freebuff Sites serves static files and a Worker only. The prior analytics and feedback features ran in the FastAPI + SQLite app and were never reachable on the public static site. The new build adds the honest static UI plus verified full-app analytics; public collection still needs an owner-chosen external host.
6. **Private atlas not public:** the atlas and its 14 non-knee reference regions remain private/owner-preview. No atlas pack, restricted dataset or real patient scan was added to the public build.

## 3. What was done, by phase

1. **Preservation:** full working-tree and Git-history backups in `backups/`; local checkpoint commits; exclusions for `.env`, databases, virtualenvs, `node_modules`, build caches, restricted data and screenshots; source-availability, repository-setup and deployed-baseline docs.
2. **Rebranding:** title, headline, description, navigation, metadata, footer, onboarding, lessons, documentation, accessibility labels, loading and empty states, help text. Counts come from build data, not hard-coded coverage claims.
3. **Multi-region imaging:** 15-region availability register across six categories; 16-entry dataset permissions tracker (8 ready, 4 needs_review, 4 permission_required); verified viewer controls; licensing investigation and docs. Public reality remains one simulated region and three synthetic MRI cases. External permissions and qualified review block more.
4. **Anatomy Explorer:** body map, filters, search, availability, study links, related structures and educational fields; technical registry moved into collapsible research details. Content marked not medically reviewed.
5. **Explore/Research modes:** context-preserving switch; simplified versus technical workspace and comparison views; no advanced feature removed.
6. **Education:** 12 substantive lessons; interactive activities; knowledge checks with explanations; references; local progress; practice, quiz, bookmarks, missed-answer review, worksheet, deep links. No lesson teaches anatomy identification from abstract phantoms.
7. **Visual refinement:** retained warm neutral/dark sidebar/muted teal/serif editorial identity; reduced redundant borders, badges and disclaimers; improved hierarchy and spacing; viewer remains central; focus-visible styles, reduced motion and print sheet added.
8. **About, contact, feedback:** honest About page and AI disclosure; structured feedback with optional questions; spam and personal-data protections; configurable contact email; no invented credentials or contact details.
9. **Owner analytics:** privacy-preserving event model, aggregated dashboard, date filters, exports, five-stage funnel, feedback inbox, retention purge, webdriver and owner exclusion, token protection. Full-app flow verified end-to-end. Public static activation documented as an owner setup task.
10. **Search discovery:** static sitemap/robots/canonicals/OG/Twitter/JSON-LD; new social image; private routes blocked and disallowed; no keyword stuffing or medical claims.
11. **Performance and reliability:** caching policy in Worker, size-aware static export, lazy viewer assets, version/refresh handling, broken-link and uptime tooling. Local before/after transfer measurement below; no speed claim for load timing.
12. **Security and accessibility:** Worker headers, CSP-compatible build, server-side validation, feedback controls, rate limits, no frontend secrets; automated basic accessibility and responsive checks; human WCAG 2.2 AA review still required.
13. **Pilot kit:** rewritten `docs/pilot-kit.md` v2.0 with introduction, five tasks, questionnaire, optional knowledge check, recording templates, issue log, summary report, version history and improvement process. No participants or results invented.
14. **Verification:** see section 5; Firefox and WebKit were unavailable in this environment, and no human review was done at the time of the local checks. The owner approved publication, and the static build was deployed on 2026-12-23 with live checks recorded below.

## 4. Before/after performance measurement

Method: local Chromium, 1440×1000 viewport, three fresh contexts per page, median reported (runs were identical for byte counts). The old build was restored from the Phase 1 backup with its original `education-data` bundle restored (the backup excluded generated data, so restoring it made the old page fully functional). Old build served by `python -m http.server` on port 8798; new build served by the new Worker via Wrangler dev on port 8799. Neither used a CDN or compression layer, so this measures application payloads, not production network latency. Raw data: `.run/perf_compare.json`.

| Page (median of 3) | Requests before → after | Transfer bytes before → after | JS bytes before → after | Education asset requests | LCP ms before → after (local) |
| --- | --- | --- | --- | --- | --- |
| Home `/` | 28 → 36 | 1,379,101 → 691,716 (−49.8%) | 1,097,768 → 514,535 (−53.2%) | 3 → 4 | 80 → 200 |
| Workspace `/workspace/` | 31 → 38 | 1,374,779 → 669,118 (−51.3%) | 1,097,768 → 514,535 (−53.2%) | 6 → 6 | 56 → 212 |

What this shows: the new build sends about half the bytes on first load despite adding pages and lessons, and the homepage does not download the imaging library (4 small preview assets). What it does **not** show: a speedup. Local load/LCP times were slower in this dev-server measurement (more requests, Wrangler dev overhead, larger rendered home page); real hosted timings were not measured. Repeat visits gain from immutable caching for hashed assets, which the old Python test server did not send.

Deterministic build totals: old 120 files / 6,829,316 bytes / JS 1,561,694 bytes across 31 files; new 135 files / 7,323,789 bytes / JS 1,774,055 bytes across 39 files. `education-build-report.json` records the exact final totals.

## 5. Verification results

The checks in the table below ran on the local build before deployment. After the 2026-12-23 deployment, these live checks also passed: `version.json` returned `build_id 25a321e89c8d`; `uptime_check.py --expect-build 25a321e89c8d` OK (13/13); `check_links.py --base-url` PASS (live: 19 URLs checked); and a Chromium smoke test loaded home, workspace (canvas rendered), learn (12 lessons), anatomy (54 structures, 3 of 54 viewable), compare, about and feedback, with `/admin/` and `/atlas/` returning 404 and no `/api` requests. The only console error was the CSP violation from the host-injected Cloudflare Insights beacon; no page failed. Evidence: `.run/prod_deploy_uptime.log`, `.run/prod_deploy_links.log`.

| Check | Result | Evidence |
| --- | --- | --- |
| Python test suite (owner working tree, private atlas packs present) | **126 tests passed** (`pytest -o addopts="" -q`, exit 0) | `.run/full_pytest.log` |
| Python tests in a clean source extraction (no private atlas packs) | **110 passed, 16 skipped, 0 failed**; 8 atlas pack tests skip because private packs are excluded from the source ZIP, 8 full-suite-only/quick-only checks skip by design; guards that need no packs still run | `.run/clean_verify.log`, `/tmp/ortho-clean/pytest.log`; clean quick bootstrap, export smoke (72 files, 12 verified explanations), API capabilities and static checks all passed (`clean_failed=0`) |
| Frontend unit tests | **77 passed, 0 failed** (`bun test`) | `.run/bun_test.log` |
| TypeScript typecheck | Exit 0 (`bun run typecheck`) | `.run/typecheck.log` |
| Static production build + validation | Passed; 135 files, 7,323,789 bytes; 12 lessons in capabilities/manifest; allowlist only public routes | `public-demo/education-build-report.json`, `public-demo/education-build/version.json` |
| Static browser suite (Chromium, Wrangler Worker) | **96/96 passed** | `.run/cycle_static_verification.json` |
| Full-app end-to-end (FastAPI + Next dev, fresh SQLite, Chromium) | **40/40 passed**; real events and structured feedback persisted and visible in `/admin`; automated visits produced 0 events; CSV export and date presets verified | `.run/full_e2e_verification.json` |
| Broken-link check (local static) | PASS — 9 HTML files, 361 internal links, 7 sitemap URLs | `scripts/check_links.py` |
| Uptime smoke (local Worker, expected build id) | OK — all route/header/404 checks passed | `scripts/uptime_check.py` |
| Live post-deploy checks (2026-12-23) | `version.json` matched `25a321e89c8d`; uptime OK (13/13); live link check PASS (19 URLs); Chromium smoke passed on all public pages; `/admin/` and `/atlas/` 404 | `.run/prod_deploy_uptime.log`, `.run/prod_deploy_links.log`, `.run/preview_deploy_uptime.log` |
| Worker header/cache checks | CSP and security headers present; immutable hashed assets; no-cache HTML/manifest; no-store version/404; raw-asset 404 passthrough verified | Wrangler dev on 8799 + curl; `docs/deployment.md` |
| Browser engines | Chromium only (headless). Firefox and WebKit are not installed here. | Limitation |
| Real devices/human review | Not done | Limitation |

Screenshots (34 PNG files, `screenshots/cycle/`):

- Static edition, desktop 1440×1000: `01-home-desktop.png`, `02-home-availability.png`, `03-anatomy-desktop.png`, `04-anatomy-filtered.png`, `05-workspace-explore.png`, `06-workspace-explore-mode.png`, `07-workspace-research-mode.png`, `08-workspace-heatmap.png`, `09-learn-desktop.png`, `10-learn-lesson-completed.png`, `11-learn-practice.png`, `12-learn-overlay-lesson.png`, `13-compare-explore.png`, `14-compare-research.png`, `15-about.png`, `16-feedback.png`, `17-404.png`.
- Static edition, mobile 390×844: `18-home-mobile.png`, `19-mobile-nav.png`, `20-anatomy-mobile.png`, `21-workspace-mobile.png`, `22-learn-mobile.png`, `23-compare-mobile.png`, `24-about-mobile.png`, `25-feedback-mobile.png`, `26-workspace-mobile-view.png`.
- Full local app with FastAPI data: `30-full-home.png`, `31-full-workspace-heatmap.png`, `32-full-learn-completed.png`, `33-full-feedback-stored.png`, `34-full-admin-dashboard.png`, `35-full-admin-mobile.png`, `36-full-anatomy.png`, `37-full-admin-feedback.png`.

Every major feature has at least one desktop and one mobile screenshot. Screenshots were generated by Playwright and spot-checked by the agent; no human visual review was done.

## 6. Actual counts and licensing tracker

- **Viewable imaging regions:** 1 — knee, simulated MRI only. Fourteen other prioritised regions (shoulder, elbow, wrist, hand/fingers, cervical/thoracic/lumbar spine, pelvis, hip, ankle, foot/toes, ribs/sternum, skull/jaw, remaining extremity structures) are reference-only.
- **Imaging cases by modality:** 3 synthetic MRI examinations (quick fixture 142, 148, 151). 0 real CT, 0 real MRI, 0 X-ray, 0 anatomical bone models. The prepared full local demo exposes 170 synthetic exams from the same fixture (a clean quick-bootstrapped checkout lists 224 when the 54-exam quick fixture is also generated); it adds no new region or real modality.
- **Anatomy structures:** 54 total, 3 with view links (all knee/simulated MRI), 51 reference-only.
- **Functional public lessons:** 12 (`mri_basics`, `planes`, `slices`, `modalities`, `anatomy_basics`, `joints`, `perspectives`, `preprocessing`, `model_basics`, `aggregation`, `overlay`, `validation`).
- **Dataset permissions tracker:** 16 entries — 8 ready (synthetic/owned fixtures or already-cleared open assets), 4 need review, 4 require permission. See `docs/dataset-permissions.md` and `configs/dataset_permissions.json`. Nothing marked “ready” is newly published in this cycle.

## 7. Honest public-release readiness

| Status | Items |
| --- | --- |
| Implemented and tested locally | Rebranding; 12 lessons and study tools; anatomy explorer redesign; modes; About; static feedback fallback UI; full-app analytics/feedback/dashboard; headers and caching; sitemap/robots/canonical/OG; deep-link slice persistence; link/uptime tools |
| Prepared | Source ZIP and local backup; pilot kit; analytics access/deployment instructions; repository setup; uptime monitor configuration; dataset tracker |
| Externally blocked | Real multi-region imaging (licences, de-identification, qualified review); public persistent analytics and inbox on Freebuff Sites; medical content review; human accessibility audit; real pilot; deployment approval |
| Publicly deployed | The 2026-12-23 static build at https://orthoscope-education-y65uyy.freebuff.site (`build_id 25a321e89c8d`), deployed after owner approval. Not public: the atlas owner preview, `/admin`, the full app, and public analytics/feedback storage. |

**Assessment:** the 2026-12-23 build is published to the static Freebuff site after owner approval, with these stated limits: one simulated knee region, three synthetic MRI cases, no public server inbox, no public visitor counts, no medical review and no human pilot. It is **not** a complete multi-region imaging platform, not clinically validated, not accessibility-certified, and its public analytics requirement remains unmet on the static host until an external collector is configured. Do not advertise full anatomical coverage, real imaging, public analytics or feedback storage.

## 8. External tasks for the owner

1. Completed 2026-12-23: the owner approved publication, and the new static build replaced the previous live build. Future releases still need owner approval.
2. Choose an analytics path (`docs/analytics-access.md`): host the full app publicly, or host an API collector and rebuild static with `NEXT_PUBLIC_ANALYTICS_ENDPOINT` / `NEXT_PUBLIC_FEEDBACK_ENDPOINT` and Worker `ANALYTICS_ORIGIN`. Set secrets in the host, never in the repository.
3. Decide on and configure the project contact email (`NEXT_PUBLIC_CONTACT_EMAIL`), and a feedback privacy notice/consent wording if required in your jurisdiction.
4. Arrange qualified medical/anatomical review of the 54 anatomy entries and 12 lessons before describing them as verified.
5. Resolve permissions and de-identification for any real imaging dataset in the tracker; only then integrate and publish.
6. Arrange human accessibility testing (keyboard, screen reader, contrast, 200% zoom) and a real pilot with students/educators using `docs/pilot-kit.md`.
7. If an external repository is wanted, create a private repository and follow `docs/repository-setup.md`; no remote or push was made.
8. Approve an external uptime monitor if wanted (`docs/uptime-monitoring.md`); no account was created.

## 9. Final deliverables index

| # | Deliverable | Where it is |
| --- | --- | --- |
| 1 | Complete summary of improvements | This document; phase table in `docs/feature-status.md`; `CHANGELOG.md` entry for 2026-12-23 |
| 2 | Before-and-after comparison | Section 1 table; screenshot pairs in `screenshots/cycle/`; performance table in section 4 |
| 3 | Updated source ZIP | `orthoscope-research-source.zip` in the repository root (about 13.3 MB; exact file count and SHA-256 are reported with delivery; excludes `.env`, databases, checkpoints, `backups/`, `screenshots/`, `.run/`, `.wrangler/`, `atlas/packs/`, `node_modules`, `.venv`; includes the final static build, docs and tests) |
| 4 | Updated local backup | `backups/orthoscope-working-tree-<UTC>.tar.gz` (~9.6 MB), `backups/orthoscope-git-history-<UTC>.bundle` (~52 MB, includes commits `55b83a8` and `083035f`), and `backups/orthoscope-backup-<UTC>.json` (manifest, SHA-256, exclusions, restore steps). Latest files carry the newest timestamp and the git bundle includes all local commits through the final checkpoint; earlier backup sets are kept. Generated `education-data/` payloads and derived artifacts are excluded; rebuild with `scripts/bootstrap_demo.py` / `scripts/export_education_demo.py` on restore. |
| 5 | Test results | Section 5 plus raw logs `.run/full_pytest.log` (`126 passed`), `.run/bun_test.log` (`77 pass, 0 fail`), `.run/typecheck.log` (exit 0), `.run/cycle_static_verification.json` (96/96), `.run/full_e2e_verification.json` (40/40), `.run/clean_verify.log` (clean source-ZIP extraction, quick bootstrap, tests, export smoke and API capabilities), `.run/link_check.log`, `.run/uptime_check.log`, `.run/prod_deploy_uptime.log`, `.run/prod_deploy_links.log` |
| 6 | Screenshots | 34 PNG files in `screenshots/cycle/` listed in section 5 |
| 7 | Actual viewable imaging regions | **1** (knee, simulated MRI) |
| 8 | Actual imaging cases by modality | **3 synthetic MRI exams**; 0 real CT, 0 real MRI, 0 X-ray, 0 anatomical bone models |
| 9 | Actual functional public lessons | **12** |
| 10 | Analytics access instructions | `docs/analytics-access.md` (owner token, `/admin`, CSV exports, privacy, static-host limits, Option A/B external collector setup) |
| 11 | Dataset licensing and permissions tracker | `docs/dataset-permissions.md`, `configs/dataset_permissions.json` (16 entries: 8 ready, 4 needs_review, 4 permission_required), `configs/imaging_availability.json` (15 regions, 1 viewable) |
| 12 | Remaining technical limitations | Section 7; `docs/feature-status.md`; CSP inline-script residual noted in `docs/security.md` |
| 13 | External tasks requiring owner involvement | Section 8 |
| 14 | Honest public-release readiness assessment | Section 7 |

**Source ZIP verification:** `.run/clean_verify.sh` extracts `orthoscope-research-source.zip` to a clean directory and checks forbidden artifacts, quick bootstrap, pytest, static export, atlas guards and API capabilities; the result is recorded in `.run/clean_verify.log` and summarized in section 5.

**Post-audit corrections applied after the first local commit:** static sitemap trailing slashes were aligned with canonicals; the link checker now compares sitemap URLs with `rel=canonical` and `og:url`; the screenshot count, evidence filename, stale pilot write-up and CSP limitation were corrected. No human or external review was done after these corrections.
