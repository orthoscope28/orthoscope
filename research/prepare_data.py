"""Dataset preparation and integrity verification CLI.

Usage::

    python -m research.prepare_data --config configs/mrnet.yaml
    python -m research.prepare_data --config configs/synthetic_mrnet.yaml --full
    python -m research.prepare_data --config configs/mura.yaml

Reads the dataset directory described by the config, validates files and
labels, checks split disjointness, and writes a reproducible summary to
experiments/dataset_summaries/<dataset_id>_v<version>.json. It never
downloads data or accepts dataset agreements.

Supported formats: ``mrnet`` (knee MRI arrays, per-plane .npy stacks) and
``mura`` (upper-extremity radiographs, study folders with study-level labels).
"""
from __future__ import annotations

import argparse
import sys
from pathlib import Path

from research.config import CONFIGS_DIR, EXPERIMENTS_DIR, REPO_ROOT, load_dataset_config, load_yaml, resolve_path
from research.data.mrnet import DatasetError, load_dataset_index, summarize_index
from research.data.mura import load_mura_index, summarize_mura_index
from research.utils import read_json, write_json


def dataset_summary_path(dataset_id: str, version: str) -> Path:
    return EXPERIMENTS_DIR / "dataset_summaries" / f"{dataset_id}_v{version}.json"


def dataset_summaries_index() -> Path:
    return EXPERIMENTS_DIR / "dataset_summaries" / "index.json"


def save_summary(summary: dict, config_path: str | Path) -> Path:
    """Persist a dataset summary and update the summary index."""
    out_path = dataset_summary_path(summary["dataset_id"], summary["version"])
    write_json(out_path, summary)
    idx_path = dataset_summaries_index()
    reg: dict = {}
    if idx_path.exists():
        try:
            reg = read_json(idx_path)
        except Exception:
            reg = {}
    try:
        rel_path = str(out_path.relative_to(REPO_ROOT))
    except ValueError:
        # The experiments directory may be configured outside the repository.
        rel_path = str(out_path)
    reg[summary["dataset_id"]] = {
        "path": rel_path,
        "version": summary["version"],
        "generated_at": summary["generated_at"],
        "total_exams": summary["total_exams"],
        "synthetic": summary["synthetic"],
        "config": str(config_path),
    }
    write_json(idx_path, reg)
    return out_path


def run_prepare(config_path: str | Path, full: bool = False) -> dict:
    """Validate the dataset and persist its summary. Returns the summary dict."""
    ds_cfg = load_dataset_config(config_path)
    fmt = str(ds_cfg.get("format") or "mrnet").strip().lower()
    if fmt == "mrnet":
        index = load_dataset_index(ds_cfg, full_integrity=full)
        summary = summarize_index(index)
    elif fmt == "mura":
        # MURA is a study-level radiograph collection: one image per sample, study-level binary label.
        index = load_mura_index(ds_cfg, full_integrity=full)
        summary = summarize_mura_index(index)
    else:
        raise DatasetError(
            f"Unsupported dataset format '{fmt}' for config {config_path}. "
            "Supported formats: mrnet (knee MRI arrays) and mura (upper-extremity radiographs)."
        )
    pp_path = CONFIGS_DIR / "preprocessing.yaml"
    summary["preprocessing_preview"] = (load_yaml(pp_path) or {}).get("preprocessing", {}) if pp_path.exists() else {}
    summary["config_path"] = str(config_path)
    save_summary(summary, config_path)
    return summary


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Validate a research dataset and write a reproducible summary.")
    parser.add_argument("--config", required=True, help="Dataset config, e.g. configs/mrnet.yaml")
    parser.add_argument("--full", action="store_true", help="Load every file fully: finite-value check + SHA-256 + intensity stats")
    parser.add_argument("--quiet", action="store_true")
    args = parser.parse_args(argv)

    try:
        summary = run_prepare(args.config, full=args.full)
    except DatasetError as exc:
        print(f"DATASET ERROR: {exc}", file=sys.stderr)
        return 2

    if not args.quiet:
        print(f"Dataset: {summary['name']} ({summary['dataset_id']} v{summary['version']})")
        print(f"Root:    {summary['root']}")
        print(f"Kind:    {'SYNTHETIC development fixture (not patient data)' if summary['synthetic'] else 'Real research dataset'}")
        print(f"Exams:   {summary['total_exams']} usable | {summary['exams_missing_plane']} exam(s) with a missing plane")
        for split, info in summary["splits"].items():
            labs = info["label_counts"]
            if info["labels_available"]:
                lab_txt = " ".join(f"{k}={v['positive']}/{v['n']} ({v['prevalence']:.1%})" for k, v in labs.items() if v["n"])
            else:
                lab_txt = "no labels available"
            print(f"  {split:5s}: {info['n_exams']:4d} exams | {lab_txt}")
        integ = summary["integrity"]
        print(
            f"Files:   {integ['files_ok']} ok, {integ['files_missing']} missing, {integ['files_malformed']} malformed "
            f"(full content check: {integ['full_content_check']})"
        )
        dis = summary["disjointness"]
        print(f"Splits:  disjoint={dis['disjoint']} (exam overlaps={len(dis['exam_id_overlaps'])}, patient overlaps={len(dis['patient_id_overlaps'])})")
        counts = summary["issue_counts"]
        print(f"Issues:  {counts.get('error', 0)} error, {counts.get('warning', 0)} warning, {counts.get('info', 0)} info")
        print(f"Summary: {dataset_summary_path(summary['dataset_id'], summary['version'])}")

    if summary["issue_counts"].get("error", 0) > 0:
        print("Dataset prepared with errors; review the summary before training.", file=sys.stderr)
        return 1
    if not any(s["n_labeled"] > 0 for s in summary["splits"].values()):
        print("DATASET ERROR: no labeled exams found; training is not possible.", file=sys.stderr)
        return 1
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
