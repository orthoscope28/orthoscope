"""Train one experiment from a YAML configuration.

Usage::

    python -m research.train --config configs/runs/baseline.yaml

The command validates the dataset, trains the configured model, evaluates it on
every labeled split, generates figures and explanations, writes a model card,
registers the model and exports results. All artifacts are written under
``experiments/<experiment_id>/`` and ``models/<model_id>/<version>/``.
"""
from __future__ import annotations

import argparse
import sys
from pathlib import Path

from research.config import load_run_config
from research.training.runner import run_training


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Train an OrthoScope Research experiment (research use only).")
    parser.add_argument("--config", required=True, help="Run config YAML, e.g. configs/runs/baseline.yaml")
    parser.add_argument("--device", default=None, help="cpu | cuda (default: auto)")
    parser.add_argument("--quiet", action="store_true")
    args = parser.parse_args(argv)
    try:
        cfg = load_run_config(args.config)
    except Exception as exc:
        print(f"CONFIG ERROR: {exc}", file=sys.stderr)
        return 2
    record = run_training(cfg, origin="cli", device=args.device, verbose=not args.quiet)
    status = record.get("status")
    if status != "completed":
        print(f"Experiment {record.get('id')} failed: {record.get('error')}", file=sys.stderr)
        return 1
    summary = record.get("summary", {})
    macro = summary.get("macro", {})
    print(f"Experiment {record['id']} completed. Model {record['model']['id']} {record['model']['version']} (run {record['id']}).")
    print(f"Primary split: {summary.get('primary_split')} | macro AUROC={macro.get('auroc')} | macro Brier={macro.get('brier')}")
    for label, auroc in (summary.get("per_label_auroc") or {}).items():
        print(f"  {label}: AUROC={auroc} CI={(summary.get('per_label_auroc_ci') or {}).get(label)}")
    print(f"Artifacts: experiments/{record['id']}/ | Model card: {record['artifacts'].get('model_card')}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
