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
| `ORTHOSCOPE_MODE` | `demo` | `demo`: only synthetic public data and read-only. `research`: enables research access for local requests. |
| `ORTHOSCOPE_RESEARCH_TOKEN` | unset | Shared secret for the `X-Research-Token` header. Required for research access from non-local clients. |
| `ORTHOSCOPE_CORS_ORIGINS` | `http://localhost:3000,http://127.0.0.1:3000` | Comma-separated allowed origins. |
| `ORTHOSCOPE_DATA_DIR` | `data` | Data directory (SQLite file lives here by default). |
| `ORTHOSCOPE_DB_PATH` | `data/orthoscope.db` | SQLite file for feedback and anonymous event counters. |
| `ORTHOSCOPE_EXPERIMENTS_DIR` | `experiments` | Experiment records and artifacts. |
| `ORTHOSCOPE_GITHUB_URL` | placeholder | Repository URL shown on the About page. |

## 2. Web interface (Next.js)

```bash
cd frontend
bun install        # or: npm install
bun run build && bun run start   # production, port 3000
# or for development:
bun run dev
```

The frontend rewrites `/api/*` to the backend. Set `BACKEND_URL` if the API is not at `http://127.0.0.1:8000`:

```bash
BACKEND_URL=http://127.0.0.1:8000 bun run start
```

## 3. Docker

```bash
docker compose up --build
```

This starts the API on `http://localhost:8000` and the web interface on `http://localhost:3000`. The compose file mounts `data/`, `experiments/`, `models/` and `configs/` so the containers can show datasets and experiments you generated on the host. Demo mode is the default. For research mode see the comments in `docker-compose.yml`.

## 4. Tests

```bash
pytest
```

The test suite covers metrics, dataset loading (including the official MRNet per-condition label files), preprocessing, model forward passes, the API endpoints and the synthetic CLI with isolated temporary fixtures. Checks on real suite artifacts (explainability overlays, exports, figures, model cards, comparison) live in `tests/test_api_artifacts.py`; they skip when no completed experiment artifacts exist locally.

## 5. First run checklist

1. `python -m research.data.synthetic --config configs/synthetic_mrnet.yaml --train 90 --val 40 --test 40 --slices 12 --size 128 --seed 7 --missing-plane-rate 0.07 --force`
2. `python -m research.prepare_data --config configs/synthetic_mrnet.yaml --full`
3. `python -m research.train --config configs/runs/baseline.yaml`
4. Start the API and frontend, open `http://localhost:3000`.
