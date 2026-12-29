# Changelog

All notable changes to OrthoScope Research are recorded here. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and the project uses [semantic versioning](https://semver.org/).

## [2.0.0] — 2026-12-29 — OrthoScope 2.0 and OrthoScope Classroom launched on production

- `main` fast-forwarded from `e2a12e5` to `e558bd6` and was pushed to `origin/main`; `orthoscope-2.0` is at the same commit. Render production now serves 2.0: web `https://orthoscope-web.onrender.com` (auto-deploy `dep-dcpvpqs9v7es73csn2e0`, live 2026-12-29T18:34:25Z) and API `https://orthoscope-imi.onrender.com` (manual deploy `dep-dcpvpumtlv9c73fubbb0`, live 2026-12-29T18:34:16Z). No env var, disk or plan was changed.
- **OrthoScope Classroom** is live at `https://orthoscope-web.onrender.com/classroom`: teacher classrooms with six-digit codes, anonymous student seats, class/live/practice/adaptive modes, optional leaderboard, teacher reports, CSV/Markdown downloads, close and delete. No student accounts or personal data. The static education site on Freebuff Sites stays on release 1.0.0 and excludes Classroom.
- Launch checks: 19 public routes return 200 (including `/classroom` and `/educators` with the classroom card); `/api/health` returns `version: 2.0.0`, `mode: demo`; the production classroom API flow (create, join, state, answer, report, live start/end, practice after end, delete, deleted code 404) passed through the web origin; a public-browser run (teacher create, QR, live, student join/answer, teacher stats, live lock, delete) passed and the test classroom was deleted. Full `pytest` 154 passed, 16 skipped; `bun test` 106 passed; `tsc --noEmit` and `next build` exit 0.
- Rollback candidates are the previous live deploys `dep-dcmccfnlk1mc7387di5g` (web) and `dep-dcpf1irtqb8s73al20h0` (API) at `e2a12e5`. A docs-only follow-up commit records this launch and changes no runtime code.

## [1.0.0] — 2026-12-24 — Final Professional Release (released and deployed)

Current static build: `public-demo/education-build`, `build_id` `2283f91c0759` (contact-email rebuild), `built_at` `2026-12-24T01:09:12Z`, 250 files, 11,725,742 bytes. **Published** to preview and production on 2026-12-24 (preview 01:14:19Z, production 01:14:49Z). The live site serves `2283f91c0759` and shows the public project email `orthoscope28@gmail.com` on `/about/` and in the `/feedback/` mail-app fallback. Rollback copies: `backups/rollback-43222fd5824d.tar.gz` (previous live build, 250 files, 11,726,338 bytes) and `backups/rollback-8b86287d5f97.tar.gz` (pre-1.0). Initial 1.0.0 build `43222fd5824d` (built 2026-12-24T00:07:14Z, 250 files, 11,726,338 bytes) was published at 00:46:15Z / 00:47:21Z. Release report: [docs/release-1.0-report.md](docs/release-1.0-report.md); deployment record: [docs/release-1.0-deployment-rollback.md](docs/release-1.0-deployment-rollback.md); Option A full-app hosting notes: [docs/option-a-host-app.md](docs/option-a-host-app.md).

### Changed after initial 1.0.0 deploy — contact-email rebuild (2026-12-24T01:14Z)

- Added the public project email `orthoscope28@gmail.com` to `/about/` and to the `/feedback/` mail-app fallback, built with `NEXT_PUBLIC_CONTACT_EMAIL=orthoscope28@gmail.com`. The feedback page still never claims automatic delivery.
- `scripts/build_static_education.py` now includes non-empty public config values (`NEXT_PUBLIC_CONTACT_EMAIL`, `NEXT_PUBLIC_ANALYTICS_ENDPOINT`, `NEXT_PUBLIC_FEEDBACK_ENDPOINT`) in the build ID hash, so config changes produce a new build ID. With all values empty the build ID is unchanged from before.
- `frontend/Dockerfile` now accepts build args `NEXT_PUBLIC_CONTACT_EMAIL` (default `orthoscope28@gmail.com`), `NEXT_PUBLIC_ANALYTICS_ENDPOINT` and `NEXT_PUBLIC_FEEDBACK_ENDPOINT`, and `docker-compose.yml` passes them as build args. Runtime-only `NEXT_PUBLIC_CONTACT_EMAIL` would not change the built browser bundle. Docker was not run in this environment; the first image build on the host is the first real Docker check.
- Verified on build `2283f91c0759`: `bun run typecheck` exit 0; `bun test` 84 pass; local `check_links.py` PASS; desktop Chromium suite **141/141** (adds email and mailto checks); mobile/responsive suite **70/70**; axe 22 scans 0 violations; preview and live uptime 16/16 PASS; live links PASS 25 URLs; email visible on `/about/`; `/feedback/` opens `mailto:orthoscope28@gmail.com` and keeps copy fallback; live Chromium smoke 10 routes with 0 site errors and 0 failed responses. Full `pytest` 133 passed after the config-aware build-ID script change (exit 0).
- The owner chose **Option A** (host the full app for visitor counts and stored feedback). See [docs/option-a-host-app.md](docs/option-a-host-app.md).

### Added after 1.0.0 deploy — Option A full app hosted on Render (2026-12-24)

- The full app is deployed on Render: web interface `https://orthoscope-web.onrender.com` (Docker, root directory `frontend`) and API `https://orthoscope-imi.onrender.com` (Docker, repository root, mode `demo`, persistent disk at `/app/data`, paid 0.5 CPU / 512 MB). Source: `https://github.com/orthoscope28/orthoscope`, branch `main`, commit `4807436`. The owner created the Render account, set the secrets in Render and paid the API fee; no account was created by the assistant.
- Live checks by the assistant: API `/api/health` returns `status: ok`, `mode: demo` (direct and through the web proxy); `/`, `/about`, `/feedback`, `/workspace`, `/anatomy`, `/glossary`, `/learn`, `/admin` return 200; `/about` contains `mailto:orthoscope28@gmail.com`; `/api/owner/analytics` and `/api/owner/feedback` return 403 without a token; `/api/analytics/summary` showed 1 recorded page view; invalid `POST /api/feedback` returns 422 through the proxy. Not verified: `/admin` sign-in with the owner token, a stored feedback message, disk persistence across restarts.
- `frontend/Dockerfile` now declares `ARG SITE_URL` (and sets `ENV SITE_URL` before `RUN bun run build`), and `docker-compose.yml` passes `SITE_URL` as a frontend build arg. Reason: `robots.txt` and `sitemap.xml` are generated at build time and showed `http://localhost:3000` because `SITE_URL` was not set in the web build. On Render, service environment variables reach the Docker build as build args.
- Known gaps on the full-app deployment: `robots.txt`/`sitemap.xml` stay on `localhost` until `SITE_URL` is set and the web service is redeployed; the public summary shows the placeholder GitHub URL until `ORTHOSCOPE_GITHUB_URL` is set on the API; the Next.js app does not send the static Worker's CSP and other security headers. Docker is still not run in the assistant's environment.

### Added

- **Home page rewrite:** exact identity `OrthoScope — Interactive Musculoskeletal Imaging`, version `1.0.0`, tagline “Explore human anatomy, one image at a time.”, three entry points (Reference images, Anatomy Explorer, Learn), dynamic honest counts and a live reference preview with selectable CT slices. No API hooks.
- **Public search (`/search/`):** local static search over pages, reference images, anatomy structures and 12 lessons, with URL-synced query, type filters, counts and empty states.
- **Educator area (`/educators/`):** classroom sequence, copyable citations and links, and access to the medical-review packet and register.
- **Medical review kit:** `docs/medical-review-packet.md`, public `/review/orthoscope-medical-review-packet.md` and an editable 85-row `/review/orthoscope-review-register.csv` (17 images, 2 stacks, 54 anatomy entries, 12 lessons), all `not_reviewed`; generator `scripts/build_review_packet.py` and tests; [docs/medical-review-evidence-guide.md](docs/medical-review-evidence-guide.md) explains how to obtain and keep real review evidence.
- **Reference images:** two public-domain cervical spine X-rays (AP and lateral) from UC San Diego Health via Bonepit, Wikimedia VRT ticket `2018030210000886`. Coverage is now 14 of 15 regions and 38 of 54 structures; only Skull and jaw is reference-only. Totals: 17 single images (15 X-rays: 13 CC0 + 2 public domain; 2 CC BY-SA 4.0 knee MRI slices), 2 CC0 CT stacks (40 slices each), 19 selections, 99 files, 3,844,075 bytes.
- **Reference viewer:** view-only zoom and pan, fullscreen, reset, keyboard/touch controls, nearby-slice preload, share links, citations, bookmarks, cache-keyed retry after a failed image, deep links, compact mobile layout with collapsed selector and image fully visible in the first 390×844 viewport, explicit label line (“not DICOM · no measurements · no model output or heatmap · not medically reviewed”) and public-domain licence helper.
- **Release artifacts:** before/after, coverage matrix, region coverage, imaging inventory and file hashes, licence register, lesson inventory, performance, accessibility, test results, security/privacy review, backup verification, deployment/rollback, external dependencies, analytics/feedback setup and owner-only checklist under `docs/`.

### Fixed

- Stale anatomy notes for the spine and cervical spine that still said “no viewable … image yet (reference only)”; regression test added in `tests/test_reference_images.py`.
- Reference viewer: pointer capture no longer swallows Retry clicks; failed images retry with a new cache key; choosing a mobile image collapses the selector and scrolls the viewer into view.
- Accessibility: light `--text-faint` now `#626964`; dark `--sidebar-muted` now `#808b85`; sidebar group labels at full opacity; active mode-toggle contrast; viewer key-hint contrast; body-map marker overlaps; dark contrast of active anatomy filter counts; compare and lesson tables are focusable scroll regions; mobile page-header eyebrow hidden.

### Changed

- Site version `2.1.0` → `1.0.0`; title, tagline, description and Open Graph alt text updated in `frontend/lib/site.ts`, `layout.tsx`, page metadata, About page and `og.png` metadata.
- About page covers methods, limitations, accessibility statement, credits, privacy and AI disclosure; reference-only region count is now 1.
- Static routing allowlist includes `/search/` and `/educators/`; sitemap lists 10 public URLs; Worker passes `/review/` with revalidation; `check_links.py`, `uptime_check.py` and static browser suites updated.
- Documentation and stale counts updated in README, reference images, dataset permissions, pilot kit, feature status, deployment and source availability.

### Verified

- `bun run typecheck` exit 0; `bun test` 84 pass, 0 fail (9 files, 398 expectations); full `pytest` 133 passed in 184.57 s.
- Desktop Chromium suite 139/139; mobile/responsive suite 70/70; axe-core 22 scans, 0 WCAG 2.2 A/AA violations; widths 320–1920 px and 200% zoom equivalent without horizontal overflow; keyboard, dark theme, reduced motion and touch swipe checks pass.
- Static build 250 files / 11,726,338 bytes; `check_links.py` PASS (12 HTML files, 683 links, 10 sitemap URLs); local Worker `uptime_check` 16/16 PASS and `check_links.py --base-url` 23 URLs PASS; Firefox/WebKit skipped (host libraries missing).
- Deployed 2026-12-24: live `version.json` = `43222fd5824d`; preview uptime 16/16 PASS; live uptime 16/16 PASS; live link check PASS 25 URLs; `/search/`, `/educators/` and `/review/` files return 200; private paths 404; live Chromium smoke passed on 10 routes, reference switch and search with 0 site errors and 0 failed responses. Rollback snapshot of `8b86287d5f97` verified on all 8 routes. On the deployed host, Cloudflare's injected Insights beacon is blocked by CSP (one blocked-script console message; no data sent; local tests show zero console errors).

### Limits

- Deployment completed 2026-12-24 after owner approval; live site serves `2283f91c0759` (initial 1.0.0 build was `43222fd5824d`). The previous `43222fd5824d` and older `8b86287d5f97` rollback copies are kept locally. The host-injected Cloudflare beacon is blocked by CSP; enabling analytics remains an owner decision.
- Public persistent analytics and stored feedback remain unavailable on the static host; the owner chose Option A (host the full app), not hosted yet. Setup is prepared in `docs/analytics-access.md` and `docs/option-a-host-app.md`.
- No qualified medical review, no human accessibility testing, no real touch-device testing, no human pilot; no reviewer, participant, analytics or feedback data invented.
- Workspace still has only 3 synthetic knee MRI exams; private atlas and restricted datasets remain excluded.

## [Unreleased] — 2026-12-23 reference images update

Published to the public static site on 2026-12-23 after owner approval (build `8b86287d5f97`, `built_at 2026-12-23T22:13:27Z`; 237 files, 11,168,731 bytes, largest file 408,549 bytes; 10 HTML route entries, 8 sitemap URLs); preview and production both deployed and live checks passed. The earlier `25a321e89c8d` cycle is recorded below.

### Added

- **Public Reference images page (`/reference/`):** 15 normal-anatomy still images and 2 scrollable CT slice stacks from Wikimedia Commons, each with author, source page, source file, changes and licence: 13 CC0 1.0 X-rays by Mikael Häggström across chest, shoulder, elbow, wrist, hand, knee, ankle and foot; 2 unmodified CC BY-SA 4.0 knee MRI slices by Ptrump16; 2 CC0 1.0 CT stacks (40 evenly spaced axial slices each) from the 118-slice chest series and 320-slice abdomen/pelvis series, with scanner overlay/localizer insets cropped. Deep links use `?image=` and `?stack=`.
- **Anatomy Explorer reference links:** 36 of 54 structures now have a viewable example and 13 of 15 prioritized regions have viewable imaging; cervical spine and skull/jaw remain reference only. Added `frontend/lib/referenceImages.ts`, generated `frontend/lib/referenceImagesData.json`, asset generation script `scripts/build_reference_images.py`, local licence texts and `docs/reference-images.md`.
- **Links and checks:** Reference images linked from the home page, workspace callout, navigation/footer, lessons, About page and `sitemap.xml` (8 public URLs). Worker passthrough/cache rules for `/reference-images/`; `check_links.py`, `uptime_check.py` and `verify_atlas.py` public-output guards updated.

### Fixed

- **Anatomy Explorer `education_asset_missing · HTTP 404`:** `frontend/lib/staticProvider.ts` requested `manifest.json` with `cache: "force-cache"`, so after a deploy a browser could reuse a stale manifest that pointed to a removed hashed asset. It now uses `cache: "no-store"` and refreshes the manifest once before retrying on `education_asset_missing` or `education_asset_unlisted`. Unit tests added in `frontend/lib/staticProvider.test.ts`; 78 Bun tests pass.
- Home page availability note spacing; display copy and counts updated from 3/54 to 36/54 viewable structures and 1/15 to 13/15 regions.

### Changed

- `configs/imaging_availability.json` and availability components now list public reference X-rays, CT stacks and MRI slices as available normal-anatomy reference material, separate from the simulated knee MRI model exercise.
- Public copy in home, anatomy, workspace, About, lessons and anatomy education notes now names the reference gallery and its limits (not DICOM, no measurements, no diagnosis, not medically reviewed by OrthoScope).
- Build output grows from 135 files / 7,323,789 bytes to 237 files / 11,168,731 bytes to carry 97 reference asset and licence files (3,677,581 bytes).

### Limits

- The model exercise and Imaging Workspace remain **3 synthetic knee MRI exams** (142, 148, 151) with the same synthetic-only heatmaps. Reference images have no model output, no measurements and are not DICOM.
- Public reference images are normal-anatomy examples from open Wikimedia Commons sources, not a diagnostic case library, not reviewed by a qualified clinician and not a substitute for professional review.
- Private atlas packs remain excluded. No public analytics collection or stored feedback inbox on the static host.

## [Unreleased] — 2026-12-23 improvement cycle

Published to the public static site on 2026-12-23 after owner approval (`build_id 25a321e89c8d`, 135 files, 7,323,789 bytes); preview and production both deployed and live checks passed. Not pushed to a Git remote. Owner analytics and stored feedback remain full-app only; the static site has no database.

### Added

- **General musculoskeletal branding:** title `OrthoScope | Interactive Musculoskeletal Imaging`, headline `Explore anatomy, one slice at a time.`, general description, neutral navigation/footer/loading/empty/help text, honest dynamic counts. Knee-specific descriptions remain only where scientifically appropriate.
- **Anatomy Explorer redesign:** anterior/posterior schematic body map with zoom, clickable structures, common and scientific-name search, region filters, prominent **Available imaging (3)** filter, visible availability per structure, direct study links, related structures, anatomy notes (name, common name, location, function, articulations, biomechanics, imaging example, learning activity, references), medical-review notice and collapsible research details.
- **Explore and Research modes:** context-preserving switch across the workspace and comparison; Explore simplifies terms and controls, Research retains model, preprocessing, architecture, comparison, validation and provenance detail.
- **Twelve public lessons:** `mri_basics`, `planes`, `slices`, `modalities`, `anatomy_basics`, `joints`, `perspectives`, `preprocessing`, `model_basics`, `aggregation`, `overlay`, `validation`. Each has an objective, accessible explanation, hands-on activity, knowledge check, answer explanation, references, time estimate, completion tracking and next lesson. Added anatomy quiz, randomized practice, missed-question review, bookmarks, printable worksheet, lesson hash links and progress migration from v1/v2.
- **Public About and Feedback pages** in the static build. About discloses AI-assisted development, names Cole Kim as creator and invents no credentials. Feedback adds optional structured questions and a technical-problem flag; the static build offers an honest copy fallback (email only when a contact address is configured).
- **Owner analytics v3:** 20 stat cards, five-stage visitor funnel, presets Today/Last 7 days/Last 30 days/Last 90 days/All time/Custom, daily/weekly/monthly trends, top pages, regions, cases, devices and referral categories, lessons started/completed, tutorial completion, quiz participation, engagement metrics, application errors, feedback summary and inbox, aggregate CSV/JSON exports and event exports. Returning visitors is **Not measured** rather than fabricated.
- **Static platform features:** `scripts/sites/orthoscope-static-worker.mjs` adds CSP, Referrer-Policy, Permissions-Policy, X-Content-Type-Options, X-Frame-Options, COOP, immutable caching for hashed assets, no-cache HTML/manifest, no-store `version.json`/404s, HTML 404 fallback and raw-asset 404 passthrough; `wrangler.jsonc` enables `run_worker_first`. Added `/version.json`, client version-mismatch handling, sitemap, robots, canonicals, Open Graph/Twitter, JSON-LD and a new 1200×630 `og.png`.
- **Multi-region availability and licensing preparation:** `configs/imaging_availability.json` (15 regions, 6 categories), `configs/dataset_permissions.json` (16 entries: 8 ready, 4 needs_review, 4 permission_required) and `docs/dataset-permissions.md`.
- **Tools and docs:** `scripts/check_links.py`, `scripts/uptime_check.py`, `docs/uptime-monitoring.md`, `docs/analytics-access.md`, `docs/improvement-cycle-2026-12.md`, rewritten `docs/feature-status.md` and `docs/pilot-kit.md` v2.0.

### Changed

- Deep links and browser refresh now keep the workspace slice (`slice` query parameter; unit test added).
- Static capabilities and export manifest list all 12 lessons; static allowlist now includes `/about/` and `/feedback/`.
- Static homepage initial transfer fell from 1,379,101 to 691,716 bytes in local before/after measurement (−49.8%); JS bytes 1,097,768 → 514,535 (−53.2%). Local load timing was slower in dev-server measurement; no speedup is claimed.
- `RELEASE_REPORT.md`, README, deployment, security, privacy and feature-status docs updated for the new edition.

### Fixed

- Analytics `case_key` was sent in the metadata argument instead of the `extra` argument in four workspace calls and eight lesson calls, so top cases were not recorded; it now lands in `extra` and is also stripped from free-form meta. Verified end-to-end.
- Static export failed validation on the new general headline; `scripts/verify_atlas.py` forbidden-substring list updated. `sitemap.ts` and `robots.ts` now force static output.
- Workspace shared links and refreshes lost the slice index; fixed and tested.
- Static sitemap URLs omitted the trailing slash used by canonicals and og:url, causing 307 redirects on the Worker; sitemap now emits trailing-slash URLs for the static edition and `scripts/check_links.py` fails when a sitemap URL differs from the page canonical or og:url.
- Audit corrections: screenshot count (34, not 35), the static-verification evidence path, the historical pilot write-up, and an explicit residual-CSP limitation for inline static-export scripts.

### Security

- Static Worker security headers and CSP verified with Wrangler; hashed assets cached immutably, HTML/manifest revalidate, version/404 no-store.
- Feedback keeps honeypot, minimum fill time, server-side schema validation and rate limits; analytics keeps webdriver exclusion, owner opt-out and 180-day retention. No owner token or secret enters the static bundle.

### Limits (unchanged public reality)

- Still **1 viewable region** (knee, simulated MRI), **3 synthetic MRI exams** in the public build, **0 real CT/MRI/X-ray**, **0 bone models**, **54 anatomy entries with 3 viewable**, **12 lessons**. Public persistent analytics and stored feedback remain unavailable on Freebuff Sites without an external collector; no medical review, human accessibility audit, real pilot, Firefox/WebKit run or deployment was done.

## [2.0.0] — 2026-12-21

Version 2 expands OrthoScope from a knee MRI experiment demo into a full-body musculoskeletal imaging research platform. The research pipeline, the 15-run attention-versus-pooling suite and the existing imaging tools are preserved.

### Added

- **Public-ready website.** Per-page canonical links, Open Graph/Twitter cards and JSON-LD (`frontend/lib/site.ts`, `frontend/lib/siteUrl.ts`), plus `robots.txt` and `sitemap.xml` that follow `SITE_URL` or the request host; `/admin` is excluded from robots and marked `noindex`. The homepage has a "Start here" section with three guided entry points (demo case with overlay, anatomy explorer, model comparison) and a feedback link; the About page was rewritten as the public trust page (what this is and is not, live status, data credit, privacy in plain words, citation, AI-assistance disclosure) and the duplicate feedback form was removed. Footer links and a custom 404 page were added.
- **Runtime API proxy for hosting.** `frontend/app/api/[...path]/route.ts` forwards `/api/*` to `BACKEND_URL` at request time instead of a build-time Next.js rewrite, so one web image works with any API origin. Containers honour `PORT`. `scripts/prepare_public_demo.py` builds a synthetic-only `public-demo/` bundle (15 experiments, model cards, comparisons and stored explanations, without weights or datasets; about 86 MB, gitignored) so container hosts can show the full demo; the API image seeds it on first start. `ORTHOSCOPE_MODELS_DIR` was added. `docs/deployment.md` was rewritten with public hosting steps (Docker hosts, Render, verification commands, launch checklist) and `tests/test_public_demo_bundle.py` checks the bundle rules.
- **Visitor privacy control and live owner analytics.** Any visitor can turn counting off for their browser with **Do not count my visits** on the About page (same local switch as **Exclude my visits** in the owner console). The owner console now auto-refreshes every 60 s on the analytics tab (switchable) so **Active sessions (5 min)** stays current while watching traffic from a video or post. Mobile horizontal overflow was fixed on the Dataset Library, Experiments and Model Comparison pages, and the shared `Panel` and form-field components now shrink correctly on narrow screens.
- **Anatomy registry and explorer.** `configs/anatomy.json` and `research/anatomy.py` describe 54 musculoskeletal structures (axial skeleton, upper extremity, lower extremity and soft tissues) with hierarchy, aliases and laterality. The new `/anatomy` page shows a schematic body map, search, region filters and computed coverage per structure. API: `GET /api/anatomy`, `GET /api/anatomy/{id}`.
- **Dataset registry and library.** `configs/dataset_registry.json` and `research/datasets_registry.py` describe eight datasets (synthetic fixture, Stanford MRNet, Stanford MURA, FracAtlas, VerSe, RibFrac, GRAZPEDWRI-DX, TotalSegmentator) with license, modality, anatomy, annotation definition, limits and installed state. API: `GET /api/dataset-registry`. The `/datasets` page was rebuilt as the Dataset Library.
- **Stanford MURA adapter.** `research/data/mura.py` and `configs/mura.yaml` read the official study-folder layout and study-level `abnormal` labels. Data is not installed and the adapter has not been run on real MURA files.
- **MURA dataset preparation.** `python -m research.prepare_data --config configs/mura.yaml` now validates a MURA-format directory and writes its summary. `prepare_data` dispatches on the dataset `format` (`mrnet` or `mura`) and rejects unknown formats with a clear error. With `--full` it decodes every image, marks undecodable files as malformed and records a per-split SHA-256 digest. Tested on a synthetic MURA-format folder.
- **Verified dataset licences and access terms.** Licence, access, redistribution and attribution fields for the seven real datasets were checked against official pages on 2026-12-21 and stored with `verified_on` and `verification_sources` in `configs/dataset_registry.json`. The MURA image count was corrected to 40,561 (from the original publication); FracAtlas (CC BY 4.0), VerSe (CC BY-SA 4.0 data, MIT code), RibFrac (CC BY-NC 4.0), GRAZPEDWRI-DX (CC BY 4.0) and TotalSegmentator (dataset CC BY 4.0, code Apache-2.0, some tasks separately licensed) terms are recorded. Registry-only datasets still have no adapter.
- **Analytics filtering and opt-out.** Automated browsers (`navigator.webdriver`) send no analytics events and create no session. The owner console has an **Exclude my visits** toggle stored in the browser's localStorage; earlier visits stay counted. Documented in `docs/analytics.md` and `docs/privacy.md`.
- **Shareable Dataset Library links.** `/datasets?dataset=<id>` opens an installed dataset, or the matching registry entry (with its licence check) when the dataset is not installed; an open entry stays in the address bar. Reported sizes in registry entries now carry a note when the number is not a plain image count (per-plane series, annotated vertebrae, CT scans). A small `bun test` suite covers the link rule (`frontend/lib/datasetLinks.test.ts`).
- **Task registry and compatibility guard.** `configs/tasks.json` and `research/tasks.py` declare seven task types and model families. Each model in `GET /api/models` carries its task, modality and anatomy. Queuing an incompatible model–dataset pair returns `422 incompatible_model_dataset`. API: `GET /api/tasks`.
- **Model Registry page** `/registry`.
- **Case search.** `GET /api/research-cases` accepts `q` to filter by case or exam id. The workspace has a search field.
- **Analytics v2.** Anonymous `session_id` (sessionStorage), client `event_id` with server-side deduplication, allow-listed events and surfaces, optional path, region, dataset, campaign, engagement flag and duration. In-memory rate limiting for events and feedback. Added `GET /api/owner/analytics`, `GET /api/owner/analytics/export`, `GET /api/owner/events/export`.
- **Feedback workflow.** Optional `background` field, statuses `received`, `under_review`, `implemented`, `declined`, and owner review endpoints `GET /api/owner/feedback`, `PATCH /api/owner/feedback/{id}`, `GET /api/owner/feedback/export`. New `/feedback` page.
- **Owner console** `/admin`, protected by `ORTHOSCOPE_OWNER_TOKEN` (`X-Owner-Token` header). No localhost bypass. Shows totals, trends, sessions, active sessions in the last 5 minutes, engaged sessions, top pages, regions and datasets, feedback and exports.
- **Glossary** `/glossary` and documentation pages: anatomy, datasets, tasks, analytics, feedback, glossary, security, deployment, design, demo script, changelog.
- **Guided demonstration** steps and tooltips in the workspace, with `demo_step` and `demo_completed` events.
- **Design system v2** (`docs/design.md`): paper, charcoal and slate palette with a restrained teal accent; serif display headings; monospaced metadata; 4–6 px radii; thin dividers; compact grouped navigation. New shared components and a redesigned home page.
- **SEO and identity.** Per-page titles and descriptions, Open Graph and Twitter metadata, updated favicon and wordmark.
- **Documentation.** New `docs/security.md`, `docs/deployment.md`, `docs/changelog` (this file) and updated `docs/API.md` (version 2.0.0).

### Changed

- **Identity.** "OrthoScope Research — an open research platform for musculoskeletal imaging and computational orthopedics." Audiences and disclaimer updated in the interface, docs and README.
- **Navigation.** Overview, Anatomy Explorer, Imaging Workspace, Dataset Library, Experiments, Model Registry, Model Comparison, Validation, Research Documentation, About; Glossary and Feedback in the sidebar footer.
- **Imaging workspace.** Restyled around a dark canvas; case search; guided steps; unchanged zoom, pan, window and level, invert, raw versus preprocessed, Grad-CAM overlay and slice influence.
- **SQLite schema version 2.** Additive migration adds analytics columns and feedback `background`, `status`, `updated_at`. Existing rows are preserved. `PRAGMA user_version` records the version.
- **Reverse-proxy safety.** The research-mode local bypass does not apply to requests that carry forwarded headers (`X-Forwarded-For`, `X-Forwarded-Host`, `Forwarded`); a token is required for those requests.
- **README and docs manifest** restructured around the new modules and pages.
- **Proxy client identity, rate limits and preview metadata.** The `/api/*` proxy now sets `X-Forwarded-For`, `X-Forwarded-Host` and `X-Forwarded-Proto` on forwarded requests, so requests that arrive through the web server never get the local research bypass, and rate limits count per visitor (the forwarded address is trusted only when the connection comes from loopback). `frontend/.dockerignore` keeps local `node_modules` and `.next` out of the web image build context. Page titles carry one site suffix in `<title>`, Open Graph and Twitter tags, and `/admin` no longer inherits the home page canonical link or preview tags.

### Fixed

- **Missing `research/data` package in clones and source archives.** The unanchored `data/` rule in `.gitignore` and `.dockerignore` excluded `research/data/`, so importing the backend from a fresh clone failed with `ModuleNotFoundError: No module named 'research.data'`. The rules are now root-anchored (`/data/`, `/experiments/*`, `/models/*`), and `research/data/**/*.py` is tracked. Local datasets and artifacts stay private.
- **Workspace overlay dead end on the default case.** Exam 230 (the first test case) has no stored explanation for any registered model, so “Show overlay” opened a “No explanation entry” message. The workspace now switches to the first case that has a stored explanation for the chosen model, label and plane, shows a notice that explains the switch, and respects a later manual choice of a case without an explanation. Workspace links now also preserve the case, plane, raw or preprocessed view and overlay settings.
- **Guided demonstration order.** The tour now starts with selecting an anatomical region in Anatomy Explorer and has eight steps, matching the onboarding sequence in the Version 2.0 instructions.
- **Corner radii.** Remaining cards and the viewer used a 12 px radius; they now use the 6 px design token.

### Security

- Owner-only endpoints require `ORTHOSCOPE_OWNER_TOKEN`; when unset they return `403 owner_token_not_configured`.
- Rate limits on public event and feedback endpoints (`429 rate_limited`). Through the bundled web proxy the limit key is the visitor address from `X-Forwarded-For`; that header is ignored from any non-loopback peer.
- Requests forwarded by the bundled web proxy always carry forwarding headers, so they cannot use the research-mode local bypass.
- Stored analytics paths have query strings and fragments stripped, so tokens in links are never stored.
- Release notes list no secrets; environment variables are documented, never committed.

## [1.0.0] — 2026-12-20

### Added

- Research-only platform for the question: does attention-based aggregation of MRI slices improve examination-level classification compared with conventional pooling methods under identical experimental conditions?
- `research/` pipeline: MRNet-format loader and synthetic fixture generator; preprocessing; baseline slice-CNN, MRNet-style, attention-ResNet and encoder-matched mean-pooling models; training runner; evaluation with bootstrap intervals, calibration, robustness, error analysis and paired comparison; Grad-CAM and slice-influence explainability; CSV, JSON, PDF, PNG, SVG, YAML and prediction exports; generated model cards; experiment registry.
- Controlled 15-run suite `configs/suites/attention_vs_pooling.yaml` with seed replicates and ablations, run on the synthetic fixture.
- FastAPI backend with datasets, cases, slices, models, experiments, comparison, feedback, anonymous event counters, docs and validation endpoints; research-token access gate.
- Next.js 15 web interface: Overview, Imaging Workspace, Experiments, Model Comparison, Dataset Explorer, Validation, Research Documentation, About.
- Documentation, pytest suite (48 tests), Docker files and GitHub Actions CI workflow. MIT license.

[2.0.0]: #200--2026-12-21
[1.0.0]: #100--2026-12-20
