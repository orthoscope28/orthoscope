> **OrthoScope 2.0 is live on production (2026-12-29; runtime commit `e558bd6`).** The owner approved the production launch; the full app at `https://orthoscope-web.onrender.com` and its API at `https://orthoscope-imi.onrender.com` now serve 2.0, including the optional **OrthoScope Classroom** at `/classroom`. 2.0 adds an **Explore** page with hover/tap identification on **13 annotated images** (**22 draft outlines on 3 X-rays** plus **92 draft landmark points on 10 images**; 114 draft annotations, all unreviewed), **2 labelled CT/MRI volumes** with 80 dataset labels and true three-plane MPR, **12 simplified 3D surfaces**, **42 public reference images**, **19 documented pathology cases (27 images)**, **22 Compare presets**, **24 lessons in 4 learning pathways**, a **five-question daily anatomy challenge**, educator assignments with QR codes, worksheets and classroom mode, an optional **OrthoScope Classroom** layer under Educators (six-digit join codes, anonymous participants, live competitions, adaptive practice and downloadable reports; no student accounts), a **156-row review workflow**, an **eight-step analytics funnel** and upgraded feedback triage. Primary navigation has six destinations (Explore, Compare, Cases, Learn, Research, About). Coverage targets of 150+ structures and 500+ label instances are **not met** (80 unique structures, 194 label instances), and **0 items are medically reviewed**. See [docs/release-2.0.md](docs/release-2.0.md), [LIMITATION_RESOLUTION.md](LIMITATION_RESOLUTION.md), [RESOURCE_REVIEW.md](RESOURCE_REVIEW.md) and [docs/reference-images.md](docs/reference-images.md). The 1.0 sections below describe the research workstation and the original reference data. Visitor analytics and the owner console are preserved; the API service `OrthoScope - IMI` keeps its disk and `ORTHOSCOPE_ANALYTICS_RETENTION_DAYS=36500`. The separate static education site on Freebuff Sites stays on release 1.0.0 and does not include Classroom.
>
# OrthoScope — Interactive Musculoskeletal Imaging

> **OrthoScope 1.0.0 — Final Professional Release (released and deployed 2026-12-24).** The current static build is `public-demo/education-build`, build ID `2283f91c0759` (contact-email rebuild of 1.0.0; initial 1.0.0 build `43222fd5824d`), built 2026-12-24T01:09:12Z, 250 files, 11,725,742 bytes. **The live site `https://orthoscope-education-y65uyy.freebuff.site` serves build `2283f91c0759`** since 2026-12-24T01:14:49Z (preview 01:14:19Z). It shows the public project email `orthoscope28@gmail.com` on `/about/` and in the `/feedback/` mail-app fallback. Rollback snapshots: `backups/rollback-43222fd5824d.tar.gz` (previous live build) and `backups/rollback-8b86287d5f97.tar.gz` (pre-1.0). The owner chose **Option A** (host the full app for stored feedback and visitor counts) and deployed it on Render on 2026-12-24: web interface `https://orthoscope-web.onrender.com`, API `https://orthoscope-imi.onrender.com`, source `https://github.com/orthoscope28/orthoscope` — see [docs/option-a-host-app.md](docs/option-a-host-app.md). Start with [docs/release-1.0-report.md](docs/release-1.0-report.md), which links all 20 release deliverables, then [docs/release-1.0-before-after.md](docs/release-1.0-before-after.md) and [docs/feature-status.md](docs/feature-status.md).
>
> **Public reality in release 1.0.0:** 14 of 15 prioritized regions have a viewable example: 3 synthetic knee MRI exams (the model exercise) plus public normal-anatomy reference images from Wikimedia Commons (15 X-rays — 13 CC0 1.0 and 2 public-domain cervical spine views — 2 unmodified CC BY-SA 4.0 knee MRI slices and 2 CC0 CT stacks of 40 slices each; 19 selections, 99 files, 3,844,075 bytes). 38 of 54 anatomy entries have a viewable example; only Skull and jaw is reference-only. 12 interactive lessons, 0 public bone models. Public reference images are not DICOM, not for diagnosis, have no measurements and are not medically reviewed by OrthoScope; the private atlas stays excluded. `/search/` and `/educators/` are new public pages, and `/review/` publishes the medical-review packet and register (85 rows, all not reviewed). Feedback offers copy fallback and prepares an email to the public address `orthoscope28@gmail.com` in the visitor's mail app (no server inbox; the page never claims automatic delivery). Owner analytics and the stored feedback inbox work in the full FastAPI app only; the owner hosts that full app on Render since 2026-12-24 at `https://orthoscope-web.onrender.com` ([docs/option-a-host-app.md](docs/option-a-host-app.md), [docs/analytics-access.md](docs/analytics-access.md)). The deployed static site stays tracking-free: the host-injected Cloudflare beacon is blocked by the CSP. Medical review is still pending; evidence guidance is in [docs/medical-review-evidence-guide.md](docs/medical-review-evidence-guide.md).

**An open education and research platform for musculoskeletal imaging and computational orthopedics.**

The sections below describe the full research workstation and API. The public static educational edition (`/`, `/workspace/`, `/learn/`, `/anatomy/`, `/reference/`, `/compare/`, `/about/`, `/feedback/`, `/search/`, `/educators/`) is a read-only subset built by `scripts/build_static_education.py` for the Freebuff Sites host (`scripts/sites/orthoscope-static-worker.mjs` adds CSP, security headers and caching).

> **For research and educational purposes only. This experimental platform is not intended for medical diagnosis, clinical decision-making, or treatment recommendations.**

OrthoScope Research is research and education software for orthopedic researchers, medical students, biomedical engineering students, sports medicine researchers, musculoskeletal imaging researchers, computational biomechanics researchers, and anyone learning about medical imaging and artificial intelligence.

It combines three independent parts:

- **`research/`** — a reproducible ML pipeline: data preparation, training, evaluation, robustness checks, Grad-CAM / slice-influence explanations, exports and model cards; plus the anatomy, dataset and task registries.
- **`backend/`** — a FastAPI service that exposes datasets, anatomy, cases, models, experiments, comparisons, exports, documentation, analytics and feedback from stored artifacts.
- **`frontend/`** — a Next.js web interface built like a research workstation: Overview, Anatomy Explorer, Imaging Workspace, Dataset Library, Experiments, Model Registry, Model Comparison, Validation, Research Documentation, About, Glossary, Feedback and the owner console.

## Research question

> Does attention-based aggregation of MRI slices improve examination-level classification compared with conventional pooling methods under identical experimental conditions?

The controlled suite (`configs/suites/attention_vs_pooling.yaml`) trains an attention-ResNet and encoder-matched mean-pooling controls (three seeds each) plus baseline, MRNet-style and ablation runs under the same splits, preprocessing, optimizer and evaluation code.

## Evidence status — read this first

| Data | In this repository | What its results mean |
| --- | --- | --- |
| **Synthetic fixture** (`synthetic-mrnet` v1.0.0) | Generated by `research/data/synthetic.py`; public demo | Computer-generated phantom knees with planted signals. Results validate the software pipeline only. **Not** evidence about real knee MRI or clinical performance. |
| **Stanford MRNet** (`mrnet` v1.0.0) | **Not included.** Restricted by the Stanford Research Use Agreement; request access from the data owners. | The only data here that can answer the research question on real examinations. Place an authorized copy under `data/mrnet/` and run the same commands. |

Every result in the platform is computed from stored runs; no metric is typed in by hand. Synthetic runs are labelled `synthetic` in API payloads, figures, exports and model cards.

No external validation and no demographic fairness analysis have been performed. No model in this repository is trained on real patient data, and every registered model is a knee MRI classifier. See [docs/validation.md](docs/validation.md).

## Feature overview

- **Anatomy Explorer** (`/anatomy`): 54 musculoskeletal structures across the axial skeleton, upper extremity, lower extremity and soft tissues, with hierarchy, aliases and laterality. Coverage per structure is computed from installed state: simulated knee MRI, public reference image, labelled volume, research imaging, model available, adapter implemented, dataset identified, or anatomy reference only. In the 2.0 release candidate, 53 of 54 structures and 15 of 15 prioritized regions have a viewable example; 1 entry remains reference-only. The map is an original schematic navigation aid, not an anatomical atlas.
- **Reference images** (`/reference`): 42 reference images (33 X-ray, 6 MRI slices, 3 CT slices) and 2 CC0 1.0 CT slice stacks (40 evenly spaced axial slices each, 80 total) from Wikimedia Commons. Every image shows its author, source, changes and licence. A per-asset snapshot is in [docs/release-2.0-licence-register.csv](docs/release-2.0-licence-register.csv). These are normal-anatomy examples, separate from the simulated knee MRI exercise, not DICOM, not for diagnosis, with no measurements or model output, and not medically reviewed by OrthoScope. See [docs/reference-images.md](docs/reference-images.md).
- **Slice atlas (private owner preview, `/atlas/`)**: separate read-only layer with two public reference CT volumes (chest/shoulders, lower spine/pelvis) and five bone shape models (four finger models, one foot model), each with linked plane views, shared crosshair and exact deep links. Every entry is private and unreviewed; the atlas is enabled in the full app and in the opt-in `--atlas-preview` static build, and excluded from the default public build. The synthetic knee MRI exercise stays separate. See [docs/atlas.md](docs/atlas.md).
- **Imaging Workspace** (`/workspace`): dark workstation viewer with zoom, pan, window and level, invert, slice navigation, raw versus preprocessed views, Grad-CAM overlays, slice-influence weights, case search and a guided demonstration.
- **Dataset Library** (`/datasets`): the dataset registry plus available datasets, integrity counts and coverage status.
- **Experiments and Model Comparison**: stored metrics, calibration, robustness, paired differences and exports.
- **Model Registry** (`/registry`): every registered model version with architecture, task, modality, dataset and compatibility note.
- **Validation** (`/validation`): TRIPOD+AI-oriented transparency checklist computed from stored runs.
- **Owner console** (`/admin`): private analytics and feedback review, protected by `ORTHOSCOPE_OWNER_TOKEN`. Shows stat cards, the eight-stage funnel (with share of stage 1), median engaged time, time to first interaction, quiz accuracy, top structures, top lessons, content versions, date ranges, trends, top pages/regions/cases/devices/referrals, errors, feedback search/status/priority and CSV/JSON exports. See [docs/analytics-access.md](docs/analytics-access.md) and [docs/analytics.md](docs/analytics.md).
- **Feedback** (`/feedback`): anonymous review form with private owner-only handling. See [docs/feedback.md](docs/feedback.md).
- **Glossary** (`/glossary`) and **Research Documentation** (`/docs`).

## Data licensing and integration status

The registry (`configs/dataset_registry.json`, served at `GET /api/dataset-registry`) describes eight datasets. Only the synthetic fixture is present by default. Nothing downloads data or accepts an agreement for you. Licence and access fields were checked against official pages on 2026-12-21 (see `verified_on` and `verification_sources` in each entry); terms can change, so verify with each dataset owner before use.

| Dataset | Anatomy | Modality | Licence (checked 2026-12-21) | State in this repository |
| --- | --- | --- | --- | --- |
| Synthetic MRNet-format fixture | Knee | MRI-like arrays | Project-generated | Generated locally (gitignored). Public demo. Synthetic. |
| Stanford MRNet | Knee | MRI | Stanford Research Use Agreement: non-commercial, no redistribution | Adapter implemented; data not included. |
| Stanford MURA | Upper extremity (7 regions) | X-ray | Stanford Research Use Agreement: non-commercial, no redistribution | Adapter and `prepare_data` support implemented; data not installed; not yet run on real files. |
| FracAtlas | Hand, leg, hip, shoulder | X-ray | CC BY 4.0 | Identified; integration pending. |
| VerSe | Spine vertebrae | CT | CC BY-SA 4.0 (data), MIT (code) | Identified; integration pending. |
| RibFrac | Ribs | CT | CC BY-NC 4.0 | Identified; integration pending. |
| GRAZPEDWRI-DX | Pediatric wrist | X-ray | CC BY 4.0 | Identified; integration pending. Pediatric only. |
| TotalSegmentator | Many structures incl. bones | CT and MRI | Dataset CC BY 4.0, code Apache-2.0; some model tasks need a separate licence | Identified; integration pending. Segmentation, not pathology. |

Details, limitations and labels are in [docs/datasets.md](docs/datasets.md). The pipeline trains classification only (knee MRI multilabel); see [docs/tasks.md](docs/tasks.md).

## Quick start

```bash
# 1. Python environment
python3.12 -m venv .venv && source .venv/bin/activate
pip install --index-url https://download.pytorch.org/whl/cpu torch
pip install -r requirements.txt

# 2. Synthetic data + integrity summary
python -m research.data.synthetic --config configs/synthetic_mrnet.yaml --train 90 --val 40 --test 40 --slices 12 --size 128 --seed 7 --missing-plane-rate 0.07 --force
python -m research.prepare_data --config configs/synthetic_mrnet.yaml --full

# 3. One training run (or the whole 15-run suite)
python -m research.train --config configs/runs/baseline.yaml
python -m research.experiments.suite --suite configs/suites/attention_vs_pooling.yaml

# 4. API (demo mode: synthetic cases only, read-only)
uvicorn backend.main:app --host 0.0.0.0 --port 8000

# 5. Web interface (second terminal)
cd frontend && bun install && bun run build && bun run start   # http://localhost:3000
```

Research access for restricted data and queuing: run the API with `ORTHOSCOPE_MODE=research` on a local machine, or send the header `X-Research-Token: $ORTHOSCOPE_RESEARCH_TOKEN`. Requests that arrive through a reverse proxy need the token.

Owner console: set `ORTHOSCOPE_OWNER_TOKEN` on the server, open `/admin` and enter the same value. When it is unset the console is closed.

Quick synthetic demo without Docker: `python scripts/bootstrap_demo.py --profile quick` generates the small synthetic fixture and trains the two quick-profile runs (about 30 s on CPU; idempotent). `python scripts/bootstrap_demo.py --profile full` runs the 15-run full suite only when it is absent. Check a checkout with `python scripts/verify_release.py --profile release --api http://127.0.0.1:8000`; see [docs/installation.md](docs/installation.md).

Docker: `python scripts/prepare_public_demo.py` (synthetic-only demo bundle: 17 experiments = 15 full-suite + 2 quick-profile, 1513 files with SHA-256 hashes, about 94 MB) then `docker compose up --build` (API on :8000, web on :3000). Public hosting guide for Docker hosts and Render, with the demo bundle, environment variables and a launch checklist: [docs/deployment.md](docs/deployment.md).

## Repository layout

```
research/     ML pipeline and CLI (train, prepare_data, compare, experiments.suite, experiments.queue, explainability.cli); anatomy, dataset and task registries
scripts/      bootstrap_demo.py (quick/full demo setup), prepare_public_demo.py (hashed synthetic-only demo bundle), seed_public_demo.py (verified seeding), verify_release.py (PASS/FAIL/SKIP checks)
public-demo/  generated demo bundle (gitignored; only README.md is tracked)
backend/      FastAPI API (see backend/README.md and docs/API.md)
frontend/     Next.js 15 web interface (see frontend/README.md and docs/design.md)
configs/      datasets, anatomy, tasks, preprocessing, run, suite, preset and announcement configuration
docs/         documentation pages served at /docs, the API contract and this project's guides
tests/        pytest suite
data/         local datasets and SQLite state (gitignored; synthetic data can be regenerated)
experiments/  experiment records and artifacts (gitignored)
models/       registered checkpoints, model cards and model registry (gitignored)
```

## Pipeline commands

| Command | Purpose |
| --- | --- |
| `python -m research.data.synthetic --config configs/synthetic_mrnet.yaml ...` | Generate the synthetic MRNet-format fixture. |
| `python -m research.prepare_data --config <dataset.yaml> --full` | Verify dataset structure, labels, files, disjointness; write summary. |
| `python -m research.train --config configs/runs/<run>.yaml` | Train, evaluate, explain, export and register one model. |
| `python -m research.experiments.suite --suite configs/suites/attention_vs_pooling.yaml` | Run the controlled comparison suite. |
| `python -m research.experiments.queue --id exp-0001` | Execute experiments queued from the API. |
| `python -m research.compare --ids exp-0001,exp-0002 --name my_comparison` | Rebuild comparison tables. |
| `python -m research.explainability.cli --checkpoint <best.pt> --exam-id <id> --label acl` | Explain a single examination. |
| `pytest` | Run the test suite. |

## API and web pages

- API contract: [docs/API.md](docs/API.md). Interactive schema at `/api/docs-ui` when the server runs.
- Pages: Overview `/`, Anatomy Explorer `/anatomy`, Imaging Workspace `/workspace`, Dataset Library `/datasets`, Experiments `/experiments`, Model Registry `/registry`, Model Comparison `/compare`, Validation `/validation`, Research Documentation `/docs`, About `/about`, Glossary `/glossary`, Feedback `/feedback`, owner console `/admin`.
- Exports per completed experiment: metrics CSV, results JSON, PDF summary, resolved YAML config, figure archive (PNG + SVG), prediction archive (CSV + NPZ); comparison export as CSV or JSON; owner analytics and feedback export as CSV or JSON.

## Configuration

- `configs/preprocessing.yaml`: per-slice percentile normalization (0.5–99.5), `input_size: 80`, `max_slices: 9`. Shared by training, Grad-CAM and the workspace preprocessed view.
- `configs/runs/{baseline,mrnet_style,attention_resnet}.yaml`: model and training settings (AdamW, lr 1e-3, cosine schedule, batch 10, ≤14 epochs, early stopping patience 4 on validation loss).
- `configs/suites/attention_vs_pooling.yaml`: the 15-run controlled suite.
- `configs/datasets.yaml`, `configs/{synthetic_mrnet,mrnet,mura}.yaml`: dataset registry and cards.
- `configs/anatomy.json`: musculoskeletal anatomy registry.
- `configs/dataset_registry.json`: machine-readable dataset registry.
- `configs/tasks.json`: task registry.
- `configs/presets.json`, `configs/announcements.json`: API presets and overview announcements.
- Environment variables: `ORTHOSCOPE_MODE`, `ORTHOSCOPE_RESEARCH_TOKEN`, `ORTHOSCOPE_OWNER_TOKEN`, `ORTHOSCOPE_CORS_ORIGINS`, `ORTHOSCOPE_DATA_DIR`, `ORTHOSCOPE_DB_PATH`, `ORTHOSCOPE_EXPERIMENTS_DIR`, `ORTHOSCOPE_MODELS_DIR`, `ORTHOSCOPE_GITHUB_URL`, `ORTHOSCOPE_AUTO_SYNTHETIC`, `ORTHOSCOPE_RATE_LIMIT_EVENTS_PER_MIN`, `ORTHOSCOPE_RATE_LIMIT_FEEDBACK_PER_HOUR`, plus `BACKEND_URL`, `PORT` and optional `SITE_URL` for the frontend. See [docs/installation.md](docs/installation.md).

## Privacy and safety

- No uploads of medical images; no diagnosis or treatment output.
- The public demo exposes only the synthetic fixture (`public_demo: true`). Restricted datasets stay behind research access; prediction exports of restricted data require research access.
- No accounts, cookies, IP logging or third-party tracking. SQLite stores voluntary feedback and anonymous events (event name, surface, small metadata, random anonymous session id, optional context, time). Any visitor can switch counting off for their browser on the About page; automated browsers are never counted. Owner analytics and feedback review need `ORTHOSCOPE_OWNER_TOKEN`.
- `.gitignore` anchors `/data/`, `/experiments/*` and `/models/*` to the repository root so restricted data, derived images and checkpoints are never committed, while the `research/data/` Python package stays tracked.

Details: [docs/privacy.md](docs/privacy.md), [docs/security.md](docs/security.md), [docs/analytics.md](docs/analytics.md).

## Documentation

Documentation pages (served at `/docs`): overview, methodology, anatomy, dataset setup, dataset registry, tasks, installation, deployment, training, evaluation, reproduction, validation and TRIPOD+AI, model cards, architecture, analytics, feedback, security, privacy, design, glossary, demo script, citations, AI assistance disclosure, contributing, roadmap. Source files are in `docs/`. Changes are recorded in [CHANGELOG.md](CHANGELOG.md).

## Testing and continuous integration

```bash
pytest                       # research + API tests (isolated temporary fixtures)
cd frontend && bun test      # frontend helper unit tests
cd frontend && bun run build # type-check and production build
```

`.github/workflows/ci.yml` runs both jobs on push and pull request.

## Limitations

- Synthetic results do not estimate clinical performance.
- MRNet is not redistributed; the public release of MRNet has no labels for its 120-examination test split, so authorized local runs usually report tuning-split (`valid`) estimates with an explicit note.
- MURA is not installed and its adapter has not been run on real MURA files. The MURA label is a general abnormality flag, not a fracture diagnosis. GRAZPEDWRI-DX is pediatric only.
- No external validation; no subgroup fairness analysis (labels lack demographic attributes).
- Explanation maps indicate model sensitivity, not anatomical injury location.
- Bootstrap p-values in paired comparisons are exploratory and not corrected for multiple comparisons.
- Analytics sessions are anonymous browser-tab estimates, not verified people.

## Contributing, AI disclosure and license

See [docs/contributing.md](docs/contributing.md), [docs/citations.md](docs/citations.md) and [docs/ai-disclosure.md](docs/ai-disclosure.md). In short: AI coding assistants were used to help build the platform; the research pipeline computes every metric, AI tools do not write results, and the people who deploy an instance remain responsible for it.

MIT License (see [LICENSE](LICENSE)). Dataset access and use are governed by the respective data owners' agreements, which are not changed by this license.
