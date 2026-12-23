# Public demo artifacts (generated folder)

This folder lets a container build ship the synthetic demonstration results without
committing large or restricted artifacts to Git.

- **Tracked:** only this `README.md`.
- **Generated and gitignored:** `experiments/`, `models/` and `MANIFEST.json`.

## How to fill it

From the repository root, after the synthetic fixture and the experiment suite exist locally:

```bash
python scripts/prepare_public_demo.py
```

The script copies only experiments whose `run.json` marks them as synthetic
(`dataset.synthetic: true`), strips checkpoints, weight files and SVG duplicates of
explainability figures, and never copies `data/`, databases or secrets. It stops with an
error when no synthetic experiment exists. See `docs/deployment.md`.

Docker builds copy this folder to `/app/public-demo/`. On first start, the API
entrypoint copies missing files into `/app/experiments` and `/app/models`, so mounted
volumes and pre-existing artifacts take priority.
