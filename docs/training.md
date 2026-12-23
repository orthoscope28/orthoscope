# Training experiments

Every training run is defined by a YAML configuration and recorded under `experiments/<experiment_id>/`. Experiment IDs are sequential (`exp-0001`, `exp-0002`, ...).

## Run configurations

| File | Model | Purpose |
| --- | --- | --- |
| `configs/runs/baseline.yaml` | `baseline-slicecnn` | Reference slice-CNN with masked mean pooling and mean plane fusion. |
| `configs/runs/mrnet_style.yaml` | `mrnet-style` | Per-plane encoders, max pooling over slices, concatenated plane features. |
| `configs/runs/attention_resnet.yaml` | `attn-resnet-attention` | Residual encoder with gated attention slice pooling; change `model.aggregation` to `mean` for the encoder-matched control. |

A run config sets the dataset, model, training, evaluation, explainability and export sections. `research/config.py` validates and normalises it and computes a `config_hash` that is stored in the experiment record.

## Single runs

```bash
python -m research.train --config configs/runs/baseline.yaml
python -m research.train --config configs/runs/mrnet_style.yaml
python -m research.train --config configs/runs/attention_resnet.yaml
```

The training command:

1. Loads and verifies the dataset (split disjointness, labels, plane availability).
2. Trains with early stopping on validation loss and restores the best checkpoint.
3. Selects per-label thresholds on the validation split.
4. Evaluates on the primary split (`test` when labeled, otherwise `val`) and writes metrics, curves, calibration and bootstrap intervals.
5. Runs robustness conditions on the same split.
6. Generates Grad-CAM / slice-influence explanations for a sample of evaluation examinations.
7. Exports metrics (CSV), results (JSON), a PDF summary, the resolved YAML config, a figure archive and a prediction archive.
8. Registers the model checkpoint under `models/<model_id>/<version>/best.pt` and appends a version entry to `models/registry.json`.
9. Writes the model card (`MODEL_CARD.md`). Only `best.pt` and `MODEL_CARD.md` are stored under `models/<model_id>/<version>/`; the structured model card returned by the API and UI is computed on demand from the experiment record and the card.

Fix the seed in the config (`run.seed`) for reproducibility. Setting `run.tags` helps filtering in the Experiments page.

## Suites

A suite is a list of runs that share the protocol. The main suite is `configs/suites/attention_vs_pooling.yaml`:

```bash
python -m research.experiments.suite --suite configs/suites/attention_vs_pooling.yaml
```

It contains 15 runs: baseline, MRNet-style, attention-ResNet (attention and encoder-matched mean pooling, three seeds each), single-plane ablations (sagittal, coronal, axial), max pooling, concatenation fusion, a no-augmentation ablation and a class-weighted baseline. A separate 2-run quick profile (`scripts/bootstrap_demo.py --profile quick`, configs `configs/synthetic_mrnet_quick.yaml` and `configs/runs/quick_attention_*.yaml`) uses its own dataset id `synthetic-mrnet-quick` and is not part of this suite or of the matched comparison. After all runs complete, the suite writes:

- `experiments/comparisons/attention_vs_pooling_test.json` and `.csv` (all runs, primary split)
- `experiments/comparisons/attention_vs_pooling_latest.json`

Use `--only <name-or-index> ...` to run a subset.

## Queued runs from the web API

`POST /api/experiments` accepts only pre-approved presets from `configs/presets.json` and requires research access. It creates an experiment entry with status `queued`; it never starts training inside the web server. Execute queued runs in the authorized research environment:

```bash
python -m research.experiments.queue --id exp-0016
# or run every queued experiment:
python -m research.experiments.queue
```

## What is stored per experiment

| Artifact | Path under `experiments/<id>/` |
| --- | --- |
| Run record | `run.json` (status, config hash, summary, metrics, robustness, artifacts, runtime) |
| Resolved config | `config.yaml` |
| History | `history.json` (per-epoch losses, validation AUROC, learning rate, seconds) |
| Metrics | `metrics_<split>.json` |
| Predictions | `predictions_<split>.npz` |
| Figures | `figures/*.png`, `figures/*.svg`, `figures/index.json` |
| Explanations | `explainability/index.json`, per-case `.npz` heatmaps, PNG/SVG overlays |
| Exports | `exports/<id>_metrics.csv`, `_results.json`, `_summary.pdf`, `_config.yaml`, `_figures.zip`, `_predictions.zip` |

`experiments/registry.json` indexes all runs. In a public deployment these directories are not committed; run `python -m research.experiments.suite` to regenerate results locally.

## Synthetic results are not clinical evidence

When the dataset is the synthetic fixture, every record sets `dataset.synthetic: true`, `summary.synthetic: true`, and limitation text that repeats in the UI and exports. Do not cite synthetic metrics as evidence about knee MRI.
