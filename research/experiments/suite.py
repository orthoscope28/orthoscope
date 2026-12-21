"""Run a controlled experiment suite and produce the cross-run comparison.

Usage::

    python -m research.experiments.suite --suite configs/suites/attention_vs_pooling.yaml

Each run in the suite is trained, evaluated, explained and exported with the
same pipeline as ``python -m research.train``. After all runs, a comparison
table (JSON + CSV), paired bootstrap tests, seed aggregates and a neutral
descriptive summary for the suite's research question are written to
``experiments/comparisons/``.
"""
from __future__ import annotations

import argparse
import sys
import time
import traceback
from pathlib import Path

import numpy as np

from research.config import CONFIGS_DIR, EXPERIMENTS_DIR, LABELS, deep_merge, load_dataset_config, load_yaml, normalize_run_config
from research.data.mrnet import load_dataset_index, summarize_index
from research.evaluation.compare import (
    build_comparison,
    comparison_row,
    load_run_records,
    markdown_table,
    paired_comparison,
    save_comparison,
)
from research.prepare_data import save_summary
from research.training.runner import run_training
from research.utils import read_json, utc_now, write_json


def _resolve_runs(suite_doc: dict) -> list[dict]:
    resolved: list[dict] = []
    for i, item in enumerate(suite_doc.get("runs", [])):
        base_path = item.get("config") or suite_doc["base_config"]
        base = load_yaml(base_path)
        overrides = item.get("overrides") or {}
        cfg = deep_merge(base, overrides)
        rr = cfg.setdefault("run", {})
        ov_run = overrides.get("run") or {}
        if item.get("name"):
            rr["name"] = item["name"]
        if item.get("seed") is not None:
            rr["seed"] = item["seed"]
        if item.get("tags"):
            rr["tags"] = list(item["tags"])
        if item.get("research_question") and "research_question" not in ov_run:
            rr["research_question"] = item["research_question"]
        if item.get("description") and "description" not in ov_run:
            rr["description"] = item["description"]
        cfg = normalize_run_config(cfg)
        resolved.append({"index": i, "item": item, "base": base_path, "cfg": cfg})
    return resolved


def analyze_research_question(records: list[dict], split: str, n_boot: int = 400, experiments_dir: str | Path = EXPERIMENTS_DIR) -> dict:
    """Neutral, descriptive paired analysis of gated attention vs mean pooling (encoder-matched runs)."""

    def is_primary(r: dict, agg: str) -> bool:
        m = r.get("model") or {}
        aug = ((r.get("config") or {}).get("preprocessing") or {}).get("augment") or {}
        return (
            m.get("architecture") == "attention_resnet"
            and m.get("aggregation") == agg
            and m.get("fusion") == "mean"
            and sorted(m.get("planes") or []) == ["axial", "coronal", "sagittal"]
            and bool(aug.get("enabled", True))
        )

    attn = [r for r in records if is_primary(r, "attention")]
    mean = [r for r in records if is_primary(r, "mean")]
    mean_by_seed = {int(r.get("seed")): r for r in mean}
    pairs: list[dict] = []
    for a in sorted(attn, key=lambda r: int(r.get("seed") or 0)):
        seed = int(a.get("seed"))
        b = mean_by_seed.get(seed)
        if b is None:
            continue
        pc = paired_comparison(a, b, split=split, experiments_dir=experiments_dir, n_boot=n_boot, seed=42 + seed)
        if pc is None:
            continue
        pairs.append(
            {
                "seed": seed,
                "attention_run": pc["a"],
                "mean_run": pc["b"],
                "n_common_exams": pc["n_common_exams"],
                "macro_auroc_attention": pc["macro_auroc_a"],
                "macro_auroc_mean": pc["macro_auroc_b"],
                "macro_diff": pc["macro_diff"],
                "per_label": pc["per_label"],
            }
        )

    def agg(group: list[dict]) -> dict:
        macro = [((r.get("summary") or {}).get("macro") or {}).get("auroc") for r in group]
        macro = [float(v) for v in macro if v is not None]
        out = {
            "n_runs": len(group),
            "runs": [r["id"] for r in group],
            "seeds": [r.get("seed") for r in group],
            "macro_auroc_mean": round(float(np.mean(macro)), 4) if macro else None,
            "macro_auroc_std": round(float(np.std(macro, ddof=1)), 4) if len(macro) > 1 else None,
            "macro_auroc_values": [round(v, 4) for v in macro],
            "per_label": {},
        }
        for label in LABELS:
            vals = []
            for r in group:
                e = (((r.get("metrics") or {}).get(split) or {}).get("per_label") or {}).get(label) or {}
                if e.get("auroc") is not None:
                    vals.append(float(e["auroc"]))
            out["per_label"][label] = {
                "auroc_mean": round(float(np.mean(vals)), 4) if vals else None,
                "auroc_std": round(float(np.std(vals, ddof=1)), 4) if len(vals) > 1 else None,
            }
        return out

    seeds_higher = sum(1 for p in pairs if p.get("macro_diff") is not None and p["macro_diff"] > 0)
    excl = {label: 0 for label in LABELS}
    for p in pairs:
        for label in LABELS:
            e = p["per_label"].get(label) or {}
            ci = e.get("ci")
            if ci and (ci[0] > 0 or ci[1] < 0):
                excl[label] += 1
    return {
        "comparison": "gated attention slice aggregation vs masked mean pooling, identical residual encoder, planes, fusion and training config",
        "by_seed": pairs,
        "seed_aggregate": {"attention": agg(attn), "mean": agg(mean)},
        "descriptive_summary": {
            "seeds_compared": len(pairs),
            "seeds_with_higher_macro_auroc_for_attention": seeds_higher,
            "seeds_with_paired_95ci_excluding_zero": excl,
            "note": (
                "Descriptive summary of measured paired differences only; this is not a scientific conclusion. "
                "With few seeds and a small evaluation split, intervals are wide and differences may not replicate. "
                "Interpret together with the per-seed intervals, calibration and robustness results."
            ),
        },
        "generated_at": utc_now(),
    }


def run_suite(suite_path: str | Path, verbose: bool = True, only: list[str] | None = None) -> dict:
    doc = load_yaml(suite_path)
    suite = doc.get("suite", doc)
    suite_id = suite.get("id", "suite")
    resolved = _resolve_runs(suite)
    results: list[dict] = []
    summary_cache = None
    summary_dataset_id = None
    t0 = time.perf_counter()
    print(f"=== Suite '{suite_id}': {len(resolved)} run(s) ===", flush=True)
    for entry in resolved:
        cfg = entry["cfg"]
        name = cfg["run"]["name"]
        if only and name not in only and str(entry["index"]) not in only:
            continue
        ds_cfg = load_dataset_config(cfg["dataset"]["config"])
        if summary_cache is None or ds_cfg["id"] != summary_dataset_id:
            index = load_dataset_index(ds_cfg)
            summary_cache = summarize_index(index)
            summary_cache["preprocessing_preview"] = (load_yaml(CONFIGS_DIR / "preprocessing.yaml") or {}).get("preprocessing", {})
            summary_cache["config_path"] = str(cfg["dataset"]["config"])
            save_summary(summary_cache, cfg["dataset"]["config"])
            summary_dataset_id = ds_cfg["id"]
        print(f"\n--- Run {entry['index'] + 1}/{len(resolved)}: {name} ---", flush=True)
        try:
            rec = run_training(cfg, origin="suite", verbose=verbose, dataset_summary=summary_cache)
        except Exception as exc:  # defensive: run_training already catches most failures
            rec = {"id": None, "name": name, "status": "failed", "error": f"{type(exc).__name__}: {exc}"}
            traceback.print_exc()
        results.append(
            {
                "index": entry["index"],
                "name": name,
                "experiment_id": rec.get("id"),
                "status": rec.get("status"),
                "error": rec.get("error"),
                "summary": rec.get("summary"),
            }
        )
        print(f"--- Run {entry['index'] + 1} {'completed' if rec.get('status') == 'completed' else 'FAILED'}: {rec.get('id')} {rec.get('error') or ''} ---", flush=True)

    # Collect final records for all completed runs (from disk to include everything)
    by_id = {r["id"]: r for r in load_run_records(EXPERIMENTS_DIR)}
    completed = [by_id[r["experiment_id"]] for r in results if r.get("status") == "completed" and r.get("experiment_id") in by_id]
    payload: dict = {
        "suite": {"id": suite_id, "title": suite.get("title"), "research_question": suite.get("research_question"), "description": suite.get("description")},
        "finished_at": utc_now(),
        "seconds": round(time.perf_counter() - t0, 1),
        "runs": results,
        "paths": None,
        "comparison": None,
        "research_question_analysis": None,
    }
    if completed:
        comparison = build_comparison(completed, split=None, experiments_dir=EXPERIMENTS_DIR)
        split = comparison["split"]
        # full pairwise table among suite runs (replaces the <=8 limit of build_comparison)
        pairwise: list[dict] = []
        for i in range(len(completed)):
            for j in range(i + 1, len(completed)):
                ra, rb = completed[i], completed[j]
                pc = paired_comparison(ra, rb, split=split, experiments_dir=EXPERIMENTS_DIR, n_boot=400, seed=42 + i * 31 + j)
                if not pc:
                    continue
                for label in LABELS:
                    res = pc["per_label"].get(label) or {}
                    if res.get("diff") is None:
                        continue
                    pairwise.append(
                        {
                            "a": pc["a"], "b": pc["b"], "a_name": ra.get("name"), "b_name": rb.get("name"),
                            "seed_a": ra.get("seed"), "seed_b": rb.get("seed"), "label": label, "n_common_exams": pc["n_common_exams"],
                            "auroc_a": res.get("auroc_a"), "auroc_b": res.get("auroc_b"), "diff": res.get("diff"), "ci": res.get("ci"), "p_value": res.get("p_value"),
                        }
                    )
        comparison["pairwise"] = pairwise
        comparison["pairwise_note"] = "All pairs of suite runs on identical exams; per-label paired bootstrap (A - B), approximate two-sided p-value, no multiplicity correction. Exploratory."
        comparison["suite"] = payload["suite"]
        rq = analyze_research_question(completed, split, experiments_dir=EXPERIMENTS_DIR)
        comparison["research_question_analysis"] = rq
        paths = save_comparison(comparison, f"{suite_id}_{split}")
        payload["paths"] = paths
        payload["comparison"] = {k: comparison[k] for k in ("split", "n_experiments", "aligned", "alignment_note", "warnings", "seed_aggregates", "bootstrap")}
        payload["research_question_analysis"] = rq
        standalone = {**comparison, "paths": paths}
        write_json(EXPERIMENTS_DIR / "comparisons" / f"{suite_id}_latest.json", standalone)
        print("\n=== Suite comparison (" + split + " split) ===")
        print(markdown_table(comparison["rows"], split))
        print(f"\nAligned: {comparison['aligned']} | warnings: {len(comparison['warnings'])}")
        if rq.get("by_seed"):
            print("\nPrimary question — gated attention vs mean pooling (encoder-matched, paired by seed):")
            for p in rq["by_seed"]:
                parts = []
                for label in LABELS:
                    e = p["per_label"].get(label) or {}
                    parts.append(f"{label}: d={e.get('diff')} CI={e.get('ci')} p={e.get('p_value')}")
                print(f"  seed {p['seed']}: macro diff={p['macro_diff']} | " + " | ".join(parts))
            print("  descriptive:", rq["descriptive_summary"])
        print(f"Saved comparison: {paths['json']} and {paths['csv']}")
    else:
        print("Suite finished with no completed runs.", file=sys.stderr)
    return payload


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Run a controlled suite of experiments and build the comparison.")
    parser.add_argument("--suite", required=True, help="Suite YAML, e.g. configs/suites/attention_vs_pooling.yaml")
    parser.add_argument("--only", nargs="*", default=None, help="Only run entries with these names or indices")
    parser.add_argument("--quiet", action="store_true")
    args = parser.parse_args(argv)
    payload = run_suite(args.suite, verbose=not args.quiet, only=args.only)
    failed = [r for r in payload.get("runs", []) if r.get("status") != "completed"]
    if failed:
        print(f"{len(failed)} suite run(s) failed.", file=sys.stderr)
        return 1
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
