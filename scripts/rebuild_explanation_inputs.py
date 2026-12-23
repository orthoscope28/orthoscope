#!/usr/bin/env python3
"""Rebuild verified alignment manifests for existing public explanation galleries.

Original experiment directories are never modified. The script writes a new,
versioned derived directory (default: experiments/explanation_inputs/v1) with
one manifest per stored explanation. The API can serve exact model inputs from
the run's resolved evaluation transform and uses these manifests to confirm
that raw source, input stack and stored heatmap still agree.
"""
from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

from backend.config import Settings  # noqa: E402
from backend.services.datasets import DatasetService  # noqa: E402
from research.config import SPLIT_ALIASES, load_dataset_config  # noqa: E402
from research.data.mrnet import load_dataset_index  # noqa: E402
from research.explainability.alignment import (  # noqa: E402
    ALIGNMENT_SCHEMA,
    ALIGNMENT_VERSION,
    build_manifest,
    build_model_input,
    load_raw_plane,
    map_digest,
    sha256_file,
    verify_alignment_manifest,
)
from research.utils import read_json, utc_now  # noqa: E402


def _exam_for(index, split: str, exam_id: str):
    for exam in (getattr(index, "splits", {}) or {}).get(split, []) or []:
        if str(getattr(exam, "exam_id", "")) == str(exam_id):
            return exam
    return None


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument("--experiments", default=str(ROOT / "experiments"))
    ap.add_argument("--out", default=str(ROOT / "experiments" / "explanation_inputs" / "v1"))
    ap.add_argument("--check", action="store_true", help="Verify only; write nothing.")
    args = ap.parse_args(argv)

    settings = Settings.from_env()
    datasets = DatasetService(settings)
    exp_dir = Path(args.experiments)
    out_dir = Path(args.out)
    data_dir = exp_dir.parent
    # Resolve dataset roots relative to the repository root so --experiments can point at a disposable copy.
    if data_dir != ROOT and not args.check:
        pass

    summary: dict = {
        "schema": ALIGNMENT_SCHEMA,
        "manifest_version": ALIGNMENT_VERSION,
        "generated_at": utc_now(),
        "experiments": 0,
        "entries": 0,
        "verified": 0,
        "failed": 0,
        "failures": [],
    }
    for run_path in sorted(exp_dir.glob("exp-*/run.json")):
        try:
            run = read_json(run_path)
        except Exception:
            continue
        if run.get("status") != "completed":
            continue
        ds = run.get("dataset") or {}
        if not (ds.get("public_demo") and ds.get("synthetic")):
            continue
        run_id = str(run.get("id"))
        gal_path = run_path.parent / "explainability" / "index.json"
        if not gal_path.is_file():
            continue
        try:
            gallery = read_json(gal_path)
        except Exception:
            continue
        entries_out: list[dict] = []
        dataset_id = str(ds.get("id") or "")
        cfg = datasets.get_config(dataset_id)
        index = None
        if cfg is not None:
            try:
                index, cfg = datasets.get_index(dataset_id)
            except Exception:
                index = None
        if index is None:
            # A profile-only fixture (for example synthetic-mrnet-quick) stays out of the full public demo list
            # but its own run record still names the dataset config that produced it.
            cfg_rel = str(((run.get("config") or {}).get("dataset") or {}).get("config") or "")
            cfg_path = Path(cfg_rel)
            if cfg_rel and not cfg_path.is_absolute():
                cfg_path = ROOT / cfg_rel
            try:
                if cfg_path.is_file():
                    cfg = load_dataset_config(cfg_path)
                    cfg["root"] = str((ROOT / str(cfg["root"])).resolve()) if not Path(str(cfg["root"])).is_absolute() else cfg["root"]
                    index = load_dataset_index(cfg, full_integrity=False)
            except Exception:
                index = None
        if cfg is None or index is None:
            summary["failures"].append({"run_id": run_id, "reason": "dataset index unavailable for derived manifest rebuild"})
            summary["failed"] += 1
            continue
        summary["experiments"] += 1
        model = run.get("model") or {}
        for meta in gallery.get("entries") or []:
            if not isinstance(meta, dict):
                continue
            explain_id = str(meta.get("explain_id") or "")
            split = SPLIT_ALIASES.get(str(meta.get("split") or "").lower(), str(meta.get("split") or "").lower())
            plane = str(meta.get("plane") or "").lower()
            exam = _exam_for(index, split, str(meta.get("exam_id") or ""))
            pf = exam.planes.get(plane) if exam is not None else None
            if exam is None or pf is None or not pf.path:
                summary["failures"].append({"run_id": run_id, "explain_id": explain_id, "reason": "raw source plane not found"})
                summary["failed"] += 1
                continue
            try:
                raw = load_raw_plane(pf.path)
                built = build_model_input(pf.path, run)
                raw_shape = [int(x) for x in raw.shape]
                heatmaps = None
                npz_path = run_path.parent / "explainability" / str(meta.get("heatmap_file") or f"{explain_id}.npz")
                if npz_path.is_file():
                    import numpy as np

                    with np.load(npz_path) as data:
                        if "heatmaps" in data.files:
                            heatmaps = np.ascontiguousarray(data["heatmaps"].astype(np.uint8))
                manifest = build_manifest(
                    dataset_id=dataset_id,
                    dataset_version=str(ds.get("version") or ""),
                    source_digest=sha256_file(pf.path),
                    case_id=str(meta.get("case_id") or ""),
                    exam_id=str(meta.get("exam_id") or ""),
                    split=split,
                    plane=plane,
                    raw_shape=raw_shape,
                    retained_indices=built["retained_indices"],
                    transform=built["transform"],
                    transform_digest=built["transform_digest"],
                    input_shape=built["input_shape"],
                    run_id=run_id,
                    model_id=str(model.get("id") or ""),
                    model_version=str(model.get("version") or ""),
                    label=meta.get("label"),
                    map_id=explain_id,
                    map_shape=list(heatmaps.shape) if heatmaps is not None else None,
                    map_sha256=map_digest(heatmaps) if heatmaps is not None else None,
                )
                ok, reason = verify_alignment_manifest(
                    manifest,
                    meta=meta,
                    run=run,
                    run_id=run_id,
                    raw_path=pf.path,
                    heatmaps_shape=tuple(int(x) for x in heatmaps.shape) if heatmaps is not None else None,
                    map_sha256=map_digest(heatmaps) if heatmaps is not None else None,
                )
                manifest["verification"] = {"verified": ok, "reason": reason}
                entries_out.append({"explain_id": explain_id, "manifest": manifest})
                summary["entries"] += 1
                if ok:
                    summary["verified"] += 1
                else:
                    summary["failed"] += 1
                    summary["failures"].append({"run_id": run_id, "explain_id": explain_id, "reason": reason})
            except Exception as exc:
                summary["failed"] += 1
                summary["failures"].append({"run_id": run_id, "explain_id": explain_id, "reason": f"{type(exc).__name__}: {exc}"})
        derived = {
            "schema": ALIGNMENT_SCHEMA,
            "manifest_version": ALIGNMENT_VERSION,
            "run_id": run_id,
            "model_id": model.get("id"),
            "model_version": model.get("version"),
            "generated_at": utc_now(),
            "entries": entries_out,
        }
        if not args.check:
            target_dir = out_dir / run_id
            target_dir.mkdir(parents=True, exist_ok=True)
            (target_dir / "index.json").write_text(json.dumps(derived, indent=2) + "\n", encoding="utf-8")
    if not args.check:
        out_dir.mkdir(parents=True, exist_ok=True)
        (out_dir / "index.json").write_text(json.dumps(summary, indent=2) + "\n", encoding="utf-8")
    print(json.dumps({k: v for k, v in summary.items() if k != "failures"}, indent=2))
    if summary["failures"]:
        for f in summary["failures"][:10]:
            print("FAIL:", f, file=sys.stderr)
    return 1 if summary["failed"] else 0


if __name__ == "__main__":
    raise SystemExit(main())
