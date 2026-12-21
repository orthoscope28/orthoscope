"""Execute experiments that were queued through the research API.

Usage::

    python -m research.experiments.queue

The backend ``POST /api/experiments`` endpoint only creates a queued record
from a pre-approved preset (it never runs training inside the web server).
This command picks up queued records from the registry and runs them with the
standard training pipeline.
"""
from __future__ import annotations

import argparse
import sys

from research.config import normalize_run_config
from research.registry import get_experiment, load_experiments, update_experiment
from research.training.runner import run_training


def run_pending(verbose: bool = True, exp_id: str | None = None) -> list[dict]:
    reg = load_experiments()
    pending = [e for e in reg["experiments"] if e.get("status") == "queued"]
    if exp_id:
        pending = [e for e in pending if e.get("id") == exp_id]
    results: list[dict] = []
    for rec in pending:
        if rec.get("origin") != "api":
            continue
        cfg = normalize_run_config(rec["config"])
        if verbose:
            print(f"Running queued experiment {rec['id']} — {rec.get('name')}")
        out = run_training(cfg, record=rec, origin=rec.get("origin", "api"), verbose=verbose)
        results.append(out)
    return results


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Run experiments queued via the research API.")
    parser.add_argument("--id", default=None, help="Only run this experiment ID")
    parser.add_argument("--quiet", action="store_true")
    args = parser.parse_args(argv)
    results = run_pending(verbose=not args.quiet, exp_id=args.id)
    if not results:
        print("No queued API experiments found.")
        return 0
    failed = [r for r in results if r.get("status") != "completed"]
    for r in results:
        print(f"{r.get('id')}: {r.get('status')} {r.get('error') or ''}")
    return 1 if failed else 0


if __name__ == "__main__":
    raise SystemExit(main())
