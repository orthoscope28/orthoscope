# Changelog

All notable changes to OrthoScope Research are recorded here. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and the project uses [semantic versioning](https://semver.org/).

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
