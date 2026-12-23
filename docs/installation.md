# Installation and running

Requirements: Python 3.12, Node.js 20+ (or Bun), about 8 GB RAM for CPU training of the synthetic suite. Docker files are included for containerised use.

## 1. Research pipeline and API (Python)

```bash
python3.12 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
```

`requirements.txt` includes the runtime and research dependencies: PyTorch (CPU build works), NumPy, pandas, scikit-learn, matplotlib, ReportLab, PyYAML, FastAPI, Uvicorn, Pydantic, pytest, httpx and Pillow.

Start the API:

```bash
# Public demonstration (default): synthetic cases only, read-only
uvicorn backend.main:app --host 0.0.0.0 --port 8000

# Authorized research environment on a local machine
ORTHOSCOPE_MODE=research uvicorn backend.main:app --host 0.0.0.0 --port 8000
```

Useful endpoints: `GET /api/health`, interactive schema at `/api/docs-ui`.

Environment variables:

| Variable | Default | Meaning |
| --- | --- | --- |
| `ORTHOSCOPE_MODE` | `demo` | `demo`: only synthetic public data and read-only. `research`: enables research access for direct local requests. |
| `ORTHOSCOPE_RESEARCH_TOKEN` | unset | Shared secret for the `X-Research-Token` header. Required for research access from non-local clients and for any request that arrives through a reverse proxy. |
| `ORTHOSCOPE_OWNER_TOKEN` | unset | Secret for the `X-Owner-Token` header that unlocks the owner console `/admin` and `/api/owner/*`. When unset, the owner area is closed. |
| `ORTHOSCOPE_CORS_ORIGINS` | `http://localhost:3000,http://127.0.0.1:3000` | Comma-separated allowed origins. |
| `ORTHOSCOPE_DATA_DIR` | `data` | Data directory (SQLite file lives here by default). |
| `ORTHOSCOPE_DB_PATH` | `data/orthoscope.db` | SQLite file for feedback and anonymous analytics. |
| `ORTHOSCOPE_EXPERIMENTS_DIR` | `experiments` | Experiment records and artifacts. |
| `ORTHOSCOPE_MODELS_DIR` | `models` | Registered model cards and registry. |
| `ORTHOSCOPE_GITHUB_URL` | placeholder | Repository URL shown on the About page. |
| `ORTHOSCOPE_RATE_LIMIT_EVENTS_PER_MIN` | `300` | Analytics events accepted per minute per client address. |
| `ORTHOSCOPE_RATE_LIMIT_FEEDBACK_PER_HOUR` | `20` | Feedback submissions accepted per hour per client address. |

Generate tokens with a password manager or `openssl rand -hex 32`. Put them in the server environment or a local `.env` file (gitignored). Never commit them.

To use the owner console locally:

```bash
ORTHOSCOPE_OWNER_TOKEN="$(openssl rand -hex 32)" uvicorn backend.main:app --host 0.0.0.0 --port 8000
# copy the value, open http://localhost:3000/admin and paste it there
```

The token is kept only in the browser tab's `sessionStorage`.

## 2. Web interface (Next.js)

```bash
cd frontend
bun install        # or: npm install
bun run build && bun run start   # production, port 3000
# or for development:
bun run dev
```

The frontend forwards `/api/*` to the backend at request time. Set `BACKEND_URL` if the API is not at `http://127.0.0.1:8000`:

```bash
BACKEND_URL=http://127.0.0.1:8000 bun run start
```

Optional: set `SITE_URL=https://your.domain` to pin the origin used for canonical links, Open Graph, `robots.txt` and `sitemap.xml`. Without it, the request host is used.

## 3. Docker

```bash
docker compose up --build
```

This starts the API on `http://localhost:8000` and the web interface on `http://localhost:3000`. The compose file mounts `data/`, `experiments/`, `models/` and `configs/` so the containers can show datasets and experiments you generated on the host. Demo mode is the default. For research mode see the comments in `docker-compose.yml`. For a public deployment behind HTTPS, see [deployment.md](deployment.md).

## 4. Clean clone and repository hygiene

The private artifact rules in `.gitignore` and `.dockerignore` are anchored to the repository root: `/data/`, `/experiments/*`, `/models/*`. The Python package `research/data/` is tracked (`research/data/**/*.py`), so a clean clone imports the backend and runs the tests. Synthetic images, experiment records, checkpoints and the SQLite database are **not** tracked. After a clone:

```bash
python -m research.data.synthetic --config configs/synthetic_mrnet.yaml --train 90 --val 40 --test 40 --slices 12 --size 128 --seed 7 --missing-plane-rate 0.07 --force
python -m research.prepare_data --config configs/synthetic_mrnet.yaml --full
```

The API starts without these steps, but the demo shows an empty state until the fixture exists.

## 5. Tests

```bash
pytest
```

The test suite covers metrics, dataset loading (including the official MRNet per-condition label files), the MURA adapter on fixture files, the anatomy, dataset and task registries, preprocessing, model forward passes, the API endpoints, the compatibility guard, analytics deduplication and owner-token protection, and the synthetic CLI with isolated temporary fixtures. Checks on real suite artifacts (explainability overlays, exports, figures, model cards, comparison) live in `tests/test_api_artifacts.py`; they skip when no completed experiment artifacts exist locally.

Frontend checks:

```bash
cd frontend && bun test && bun run typecheck && bun run build
```

## 6. First run checklist

Fast path (synthetic demo, no restricted data):

```bash
python scripts/bootstrap_demo.py --profile quick
# starts the API and web app (see sections 1 and 2), then:
python scripts/verify_release.py --profile release --api http://127.0.0.1:8000
```

`scripts/bootstrap_demo.py` is cross-platform, stdlib-only and idempotent. `--profile quick` (default) reuses the 90/40/40 synthetic fixture (or generates it with the documented parameters), ensures the separate quick fixture `data/synthetic/mrnet_quick_v1` (30/12/12, 8 slices, 64 px, seed 7), and trains the matched quick pair only when absent (`exp-0018` `quick-attn-resnet-mean`, `exp-0019` `quick-attn-resnet-gated`, separate dataset `synthetic-mrnet-quick`). In a quick-profile-only checkout (no full-suite runs), `synthetic-mrnet-quick` is added to the browsable dataset list, so its cases, slices and overlay lesson work; when full-suite runs exist it stays out of the public demo list. `--profile full` runs the 15-run full suite only when no suite runs exist and never overwrites a partial suite. `--verify` runs the verification matrix afterwards. `scripts/verify_release.py` prints a PASS/FAIL/SKIP matrix (compileall, pytest, Bun install/test/typecheck/build, artifact inventory, optional live API checks) and exits non-zero on FAIL.

Manual steps for the full suite:

1. `python -m research.data.synthetic --config configs/synthetic_mrnet.yaml --train 90 --val 40 --test 40 --slices 12 --size 128 --seed 7 --missing-plane-rate 0.07 --force`
2. `python -m research.prepare_data --config configs/synthetic_mrnet.yaml --full`
3. `python -m research.train --config configs/runs/baseline.yaml` (or `python scripts/bootstrap_demo.py --profile full` for the 15-run suite)
4. Start the API and frontend, open `http://localhost:3000`.
5. Optional: start the API with `ORTHOSCOPE_OWNER_TOKEN` set, open `/admin` and enter the token to see analytics and feedback.
6. Optional Docker/public hosting bundle: `python scripts/prepare_public_demo.py` (synthetic-only, hash-verified manifest v2, about 94 MB for 17 experiments).
