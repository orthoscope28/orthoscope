"""Compare completed experiments on an equivalent split.

Usage::

    python -m research.compare --runs experiments/ --split test
    python -m research.compare --runs experiments/ --ids exp-0001,exp-0002,exp-0003
"""
from __future__ import annotations

import argparse
import sys
from pathlib import Path

from research.config import EXPERIMENTS_DIR
from research.evaluation.compare import build_comparison, load_run_records, markdown_table, save_comparison


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Compare completed OrthoScope Research experiments on equivalent splits.")
    parser.add_argument("--runs", default=str(EXPERIMENTS_DIR), help="Experiments directory (default: experiments/)")
    parser.add_argument("--ids", default=None, help="Comma-separated experiment IDs (default: all completed)")
    parser.add_argument("--split", default=None, help="Evaluation split (default: primary split of each experiment)")
    parser.add_argument("--out", default=str(EXPERIMENTS_DIR / "comparisons"))
    parser.add_argument("--name", default=None, help="Output file stem")
    parser.add_argument("--n-boot", type=int, default=400)
    parser.add_argument("--seed", type=int, default=42)
    parser.add_argument("--no-save", action="store_true")
    args = parser.parse_args(argv)

    records = load_run_records(args.runs)
    if args.ids:
        wanted = [x.strip() for x in args.ids.split(",") if x.strip()]
        by_id = {r["id"]: r for r in records}
        missing = [w for w in wanted if w not in by_id]
        if missing:
            print(f"Unknown or incomplete experiment ID(s): {', '.join(missing)}", file=sys.stderr)
            return 2
        records = [by_id[w] for w in wanted]
    if not records:
        print("No completed experiments found.", file=sys.stderr)
        return 1
    comparison = build_comparison(records, split=args.split, experiments_dir=args.runs, n_boot=args.n_boot, seed=args.seed)
    print(f"Split: {comparison['split']} | experiments: {comparison['n_experiments']} | aligned: {comparison['aligned']}")
    for w in comparison["warnings"]:
        print(f"WARNING: {w}", file=sys.stderr)
    print(markdown_table(comparison["rows"], comparison["split"]))
    if comparison["pairwise"]:
        print("\nPaired bootstrap AUROC differences (A - B, same exams):")
        for p in comparison["pairwise"]:
            print(f"  {p['label']:8s} {p['a']} - {p['b']}: {p['diff']:+.3f} CI {p['ci']} p={p['p_value']}")
    if comparison["seed_aggregates"]:
        print("\nSeed aggregates:")
        for g in comparison["seed_aggregates"]:
            print(f"  {g['group']}: n={g['n_runs']} macro AUROC mean={g['macro_auroc_mean']} std={g['macro_auroc_std']}")
    if not args.no_save:
        name = args.name or f"comparison_{comparison['split']}"
        paths = save_comparison(comparison, name, args.out)
        print(f"Saved: {paths['json']} and {paths['csv']}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
