# Changelog

All notable changes to OrthoScope Research are recorded here. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and the project uses [semantic versioning](https://semver.org/).

## [2.0.0] — 2026-12-21

Version 2 expands OrthoScope from a knee MRI experiment demo into a full-body musculoskeletal imaging research platform. The research pipeline, the 15-run attention-versus-pooling suite and the existing imaging tools are preserved.

### Added

- **Anatomy registry and explorer.** `configs/anatomy.json` and `research/anatomy.py` describe 54 musculoskeletal structures (axial skeleton, upper extremity, lower extremity and soft tissues) with hierarchy, aliases and laterality. The new `/anatomy` page shows a schematic body map, search, region filters and computed coverage per structure. API: `GET /api/anatomy`, `GET /api/anatomy/{id}`.
- **Dataset registry and library.** `configs/dataset_registry.json` and `research/datasets_registry.py` describe eight datasets (synthetic fixture, Stanford MRNet, Stanford MURA, FracAtlas, VerSe, RibFrac, GRAZPEDWRI-DX, TotalSegmentator) with license, modality, anatomy, annotation definition, limits and installed state. API: `GET /api/dataset-registry`. The `/datasets` page was rebuilt as the Dataset Library.
- **Stanford MURA adapter.** `research/data/mura.py` and `configs/mura.yaml` read the official study-folder layout and study-level `abnormal` labels. Data is not installed and the adapter has not been run on real MURA files.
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

### Fixed

- **Missing `research/data` package in clones and source archives.** The unanchored `data/` rule in `.gitignore` and `.dockerignore` excluded `research/data/`, so importing the backend from a fresh clone failed with `ModuleNotFoundError: No module named 'research.data'`. The rules are now root-anchored (`/data/`, `/experiments/*`, `/models/*`), and `research/data/**/*.py` is tracked. Local datasets and artifacts stay private.

### Security

- Owner-only endpoints require `ORTHOSCOPE_OWNER_TOKEN`; when unset they return `403 owner_token_not_configured`.
- Rate limits on public event and feedback endpoints (`429 rate_limited`).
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
