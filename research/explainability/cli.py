"""Ad-hoc Grad-CAM CLI for a registered checkpoint and a stored research case.

Usage::

    python -m research.explainability.cli --checkpoint models/baseline-slicecnn/v1/best.pt \
        --split test --exam-id 205 --label acl --out experiments/explanations
"""
from __future__ import annotations

import argparse
import sys
from pathlib import Path

import numpy as np

from research.config import LABEL_DISPLAY, LABELS, REPO_ROOT, load_dataset_config
from research.data.mrnet import MRNetExamDataset, collate_exams, load_dataset_index
from research.explainability.gradcam import EXPLAIN_DISCLAIMER, compute_gradcam_for_exam
from research.evaluation.figures import heatmap_overlay, plot_explanation
from research.training.checkpoint import load_checkpoint
from research.utils import write_json


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Generate Grad-CAM maps for one research exam and one label.")
    parser.add_argument("--checkpoint", required=True, help="Path to a registered model checkpoint (best.pt)")
    parser.add_argument("--split", default="test", help="Dataset split to read the exam from (default: test if labeled, else val)")
    parser.add_argument("--exam-id", required=True)
    parser.add_argument("--label", required=True, choices=LABELS)
    parser.add_argument("--out", default="experiments/explanations")
    parser.add_argument("--device", default="cpu")
    args = parser.parse_args(argv)

    ckpt_path = Path(args.checkpoint)
    if not ckpt_path.exists():
        print(f"Checkpoint not found: {ckpt_path}", file=sys.stderr)
        return 2
    model, cfg, bundle = load_checkpoint(ckpt_path, device=args.device)
    ds_cfg = load_dataset_config(cfg["dataset"]["config"])
    try:
        index = load_dataset_index(ds_cfg)
    except Exception as exc:
        print(f"DATASET ERROR: {exc}", file=sys.stderr)
        return 2
    split = args.split
    if split not in index.splits:
        split = "val" if "val" in index.splits else sorted(index.splits)[0]
    planes = list(cfg["model"]["planes"])
    ds = MRNetExamDataset(index, split, planes, cfg["preprocessing"], int(cfg["model"]["input_size"]), training=False)
    ids = [e.exam_id for e in ds.exams]
    if args.exam_id not in ids:
        print(f"Exam '{args.exam_id}' not found in split '{split}'. Available: {', '.join(ids[:20])}...", file=sys.stderr)
        return 2
    item = ds[ids.index(args.exam_id)]
    batch = collate_exams([item])
    label_index = LABELS.index(args.label)
    result = compute_gradcam_for_exam(model, batch, label_index, device=args.device)
    out_dir = Path(args.out)
    if not out_dir.is_absolute():
        out_dir = REPO_ROOT / out_dir
    out_dir.mkdir(parents=True, exist_ok=True)
    saved = []
    for plane in planes:
        info = result["planes"].get(plane)
        if info is None:
            continue
        heat = info["heatmaps"]
        k = int(np.argmax(info["influence"]))
        p_idx = planes.index(plane)
        original = batch["slices"][0, p_idx, k, 0].numpy().astype(np.float32)
        hm = heat[k].astype(np.float32) / 255.0
        stem = f"{args.exam_id}_{args.label}_{plane}"
        plot_explanation(
            original, hm, heatmap_overlay(original, hm, 0.45),
            f"{LABEL_DISPLAY[args.label]} | exam {args.exam_id} | {plane} slice {k + 1}/{info['n_slices']} | research explanation only",
            out_dir / f"{stem}.png", out_dir / f"{stem}.svg",
        )
        np.savez_compressed(out_dir / f"{stem}.npz", heatmaps=heat, slice_scores=info["slice_scores"], influence=info["influence"])
        saved.append({"plane": plane, "target_slice": k, "n_slices": info["n_slices"], "influence_source": info["influence_source"], "png": f"{stem}.png", "npz": f"{stem}.npz"})
        print(f"{plane}: target slice {k + 1}/{info['n_slices']} ({info['influence_source']}) -> {out_dir / (stem + '.png')}")
    write_json(out_dir / f"{args.exam_id}_{args.label}_metadata.json", {
        "checkpoint": str(args.checkpoint), "run_id": bundle.get("meta", {}).get("run_id"), "exam_id": args.exam_id, "split": split,
        "label": args.label, "probability": round(result["prob"], 5), "method": "grad-cam", "disclaimer": EXPLAIN_DISCLAIMER, "planes": saved,
    })
    print(f"p({args.label}) = {result['prob']:.4f} | {EXPLAIN_DISCLAIMER}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
