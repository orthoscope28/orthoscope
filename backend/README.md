# OrthoScope Research — Backend API

FastAPI service that serves datasets, research cases, models, experiments, comparisons, exports, documentation and anonymous usage counters from stored artifacts. The full endpoint contract is in [../docs/API.md](../docs/API.md); an interactive schema is available at `/api/docs-ui` while the server runs.

> For research and educational purposes only. Not intended for medical diagnosis, clinical decision-making, or treatment recommendations.

## Run

```bash
# demo mode (default): synthetic cases only, read-only, no training
uvicorn backend.main:app --host 0.0.0.0 --port 8000

# authorized local research environment
ORTHOSCOPE_MODE=research uvicorn backend.main:app --host 0.0.0.0 --port 8000
```

## Environment variables

| Variable | Default | Meaning |
| --- | --- | --- |
| `ORTHOSCOPE_MODE` | `demo` | `demo` or `research`. Research mode grants research access to local requests. |
| `ORTHOSCOPE_RESEARCH_TOKEN` | unset | Shared secret for the `X-Research-Token` header (constant-time comparison). |
| `ORTHOSCOPE_CORS_ORIGINS` | `http://localhost:3000,http://127.0.0.1:3000` | Comma-separated allowed origins. |
| `ORTHOSCOPE_DATA_DIR` | `data` | Data directory. |
| `ORTHOSCOPE_DB_PATH` | `<data>/orthoscope.db` | SQLite file for feedback and anonymous event counters. |
| `ORTHOSCOPE_EXPERIMENTS_DIR` | `experiments` | Experiment records and artifacts. |
| `ORTHOSCOPE_GITHUB_URL` | placeholder | Repository URL shown on the About page. |

## Layout

```
backend/
  main.py            create_app() factory, service container, CORS, error handlers
  config.py          Settings (environment variables)
  errors.py          APIError + structured error handlers: {"error": {"code", "message", "details"}}
  db.py              SQLite tables feedback + usage_events and aggregate summary
  schemas/           Pydantic request models (feedback, analytics event, experiment queue request)
  api/deps.py        research-access check and service accessor
  api/routes.py      all /api routes
  services/
    datasets.py      dataset cards, cached index/summary, access checks
    cases.py         case listing and slice decoding (raw + preprocessed views)
    models.py        model registry, model cards, explanation gallery, overlays, figures
    experiments.py   experiments, metrics, figures, exports, errors, comparison, presets, queuing
    overview.py      overview dashboard, validation summary, announcements
    docs.py          documentation manifest and markdown pages
    analytics.py     feedback, events, analytics summary
```

## Access model

- **Public demo**: dataset cards and summaries for `public_demo: true` datasets only (the synthetic fixture); cases and slices from those datasets; models, experiments, documentation and aggregate analytics. Queuing experiments, restricted data, restricted explanations/error lists and restricted prediction exports are refused with `403 research_access_required`.
- **Research access**: valid `X-Research-Token` header equal to `ORTHOSCOPE_RESEARCH_TOKEN`, or `ORTHOSCOPE_MODE=research` with a local client address.
- **No training in the web server**: `POST /api/experiments` only accepts presets from `configs/presets.json` and writes a `queued` record. Run it in the research environment with `python -m research.experiments.queue --id <experiment_id>`.
- **No uploads**: there is no endpoint that accepts images or files.

## Tests

```bash
pytest tests/test_api.py tests/test_api_artifacts.py
```

The API tests build an isolated environment (tiny generated synthetic dataset, temporary experiments/models directories, temporary SQLite database). Artifact tests use copies of real suite outputs and are skipped when those are not present.
