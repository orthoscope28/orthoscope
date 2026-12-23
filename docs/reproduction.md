# Reproduction guide

All commands run from the repository root with the virtual environment active.

## Full reproduction on the synthetic fixture

```bash
# 1. Environment
python3.12 -m venv .venv && source .venv/bin/activate
pip install -r requirements.txt

# 2. Data (synthetic MRNet-format fixture; deterministic given the seed)
python -m research.data.synthetic --config configs/synthetic_mrnet.yaml --train 90 --val 40 --test 40 --slices 12 --size 128 --seed 7 --missing-plane-rate 0.07 --force

# 3. Integrity check and dataset summary
python -m research.prepare_data --config configs/synthetic_mrnet.yaml --full

# 4. Controlled suite (15 runs; `python scripts/bootstrap_demo.py --profile full` runs it when absent)
#    Separate quick demo, not part of the 15-run suite: `python scripts/bootstrap_demo.py --profile quick` (exp-0018/exp-0019)
python -m research.experiments.suite --suite configs/suites/attention_vs_pooling.yaml

# 5. Tests
pytest
```

The suite writes experiments `exp-0001` onward, model checkpoints under `models/`, and comparison tables under `experiments/comparisons/`.

## Reproduce a subset

```bash
# Run one configuration only
python -m research.train --config configs/runs/baseline.yaml

# Rebuild the comparison for chosen experiments
python -m research.compare --ids exp-0001,exp-0004,exp-0007 --name my_comparison

# Single-case explanation with a registered checkpoint
python -m research.explainability.cli --checkpoint models/attn-resnet-attention/v1/best.pt --exam-id 230 --label acl --split test --out experiments/explanations
```

## Determinism and sources of variation

- Seeds are stored per run (`run.seed`). The synthetic generator is deterministic for a given seed and parameters.
- Runs use PyTorch CPU kernels; small numerical differences between PyTorch versions or hardware are possible.
- Attention runs use seeds 42, 123 and 2026 to expose seed variance; baseline and MRNet-style runs use seed 42. The suite definition in `configs/suites/attention_vs_pooling.yaml` lists every run with its overrides.
- Each run stores `config.yaml`, `config_hash`, runtime information (torch version, Python version, platform, duration, peak memory) and the checkpoint SHA-256.

## Real MRNet data

After receiving authorized access (see Dataset setup) and placing the data under `data/mrnet/`:

```bash
python -m research.prepare_data --config configs/mrnet.yaml --full
# copy a run config, change its `dataset.config` to configs/mrnet.yaml, then train with it
cp configs/runs/baseline.yaml configs/runs/baseline_mrnet.yaml
# edit configs/runs/baseline_mrnet.yaml: dataset.config: configs/mrnet.yaml
python -m research.train --config configs/runs/baseline_mrnet.yaml
```

If the dataset loader records a labeled `test` split, metrics are reported on `test`; otherwise the platform reports `val` metrics with an explicit tuning-split note. Keep the MRNet-trained artifacts out of public version control.

## What to check in the outputs

1. `experiments/dataset_summaries/<dataset>.json`: counts, missing planes, disjointness, integrity issues.
2. `experiments/<id>/run.json`: status, split roles, summary, limitations.
3. `experiments/comparisons/attention_vs_pooling_test.csv`: side-by-side metrics, seed aggregates available in the JSON.
4. Model cards in `models/<model_id>/<version>/MODEL_CARD.md`.
