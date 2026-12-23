"""Grad-CAM and slice-influence explanations for supported slice-CNN models.

Grad-CAM (Selvaraju et al., ICCV 2017): the gradient of a target output with
respect to the last convolutional feature map is globally average-pooled to
obtain channel weights; a ReLU-weighted sum gives a coarse spatial map. For
attention-pooling models, slice influence weights are taken from the gated
attention distribution; for other pooling types, slice influence is derived
from the mean positive Grad-CAM energy per slice.

These maps illustrate model sensitivity for a given output. They do not
establish anatomical injury location and do not prove that the model detected
a particular tissue abnormality. They are not for clinical use.
"""
from __future__ import annotations

import re
import time
from pathlib import Path
from typing import Any

import numpy as np
import torch
import torch.nn.functional as F

from research.config import LABEL_DISPLAY, LABELS
from research.data.mrnet import MRNetExamDataset, collate_exams
from research.evaluation.figures import heatmap_overlay, plot_explanation
from research.explainability.alignment import (
    build_manifest,
    expected_indices_for,
    load_raw_plane,
    map_digest,
    sha256_file,
)
from research.utils import read_json, utc_now, write_json

EXPLAIN_DISCLAIMER = (
    "Explanation maps illustrate model sensitivity for a given output. They do not establish anatomical "
    "injury location, do not prove that the model detected a specific tissue abnormality, and are not "
    "for clinical decision-making."
)


def classify_outcome(y_true: int, prob: float, threshold: float) -> str:
    pred = int(prob >= threshold)
    if y_true == 1 and pred == 1:
        return "TP"
    if y_true == 0 and pred == 1:
        return "FP"
    if y_true == 1 and pred == 0:
        return "FN"
    return "TN"


@torch.no_grad()
def _unused():  # pragma: no cover - guard to keep torch import used by linters
    return None


def compute_gradcam_for_exam(
    model: torch.nn.Module,
    batch: dict,
    label_index: int,
    device: str | torch.device = "cpu",
) -> dict[str, Any]:
    """Compute per-slice Grad-CAM maps for one exam (batch size 1) and one label.

    Returns ``{"planes": {plane: None | {"heatmaps", "slice_scores", "influence",
    "attention", "influence_source", "n_slices"}}, "prob", "label_index",
    "plane_weights"}``. ``heatmaps`` is a uint8 array (S, H, W) in [0, 255].
    """
    model.eval()
    model.zero_grad(set_to_none=True)
    slices = batch["slices"].to(device).float()
    pm = batch["plane_mask"].to(device)
    sm = batch["slice_mask"].to(device)
    planes = list(model.planes)
    n_planes = len(planes)
    n_slices = int(slices.shape[2])
    h, w = int(slices.shape[-2]), int(slices.shape[-1])

    acts: dict[int, torch.Tensor] = {}
    grads: dict[int, torch.Tensor] = {}
    handles = []
    for p in range(n_planes):
        target = model.encoder_for_plane(p).target_layer

        def _fwd(_m, _inp, out, p=p):
            acts[p] = out

        def _bwd(_m, _gin, gout, p=p):
            grads[p] = gout[0]

        handles.append(target.register_forward_hook(_fwd))
        handles.append(target.register_full_backward_hook(_bwd))
    try:
        logits, details = model(slices, pm, sm, return_details=True)
        score = logits[0, int(label_index)]
        score.backward()
    finally:
        for handle in handles:
            handle.remove()

    prob = float(torch.sigmoid(score.detach()).cpu().item())
    out_planes: dict[str, Any] = {}
    for p, plane in enumerate(planes):
        if not bool(pm[0, p].item()) or p not in acts or p not in grads:
            out_planes[plane] = None
            continue
        a_map, g_map = acts[p].detach(), grads[p].detach()
        n_act = a_map.shape[0]
        if n_act == n_slices * n_planes and n_act != n_slices:
            # shared encoder processed every slice of every plane in one call
            a_map = a_map.reshape(1, n_planes, n_slices, *a_map.shape[1:])[0, p]
            g_map = g_map.reshape(1, n_planes, n_slices, *g_map.shape[1:])[0, p]
        else:
            # per-plane encoder (MRNet-style): activations only for this plane
            a_map = a_map.reshape(n_slices, *a_map.shape[1:])
            g_map = g_map.reshape(n_slices, *g_map.shape[1:])
        weights = g_map.mean(dim=(2, 3), keepdim=True)  # (S, C, 1, 1)
        cam = F.relu((weights * a_map).sum(dim=1))  # (S, h, w)
        cam_up = F.interpolate(cam.unsqueeze(1), size=(h, w), mode="bilinear", align_corners=False).squeeze(1)
        cam_up = cam_up.detach().cpu().numpy().astype(np.float32)
        raw = cam.flatten(1).mean(dim=1).detach().cpu().numpy().astype(np.float32)
        valid = int(sm[0, p].sum().item())
        valid = max(valid, 1)
        cam_valid = cam_up[:valid]
        raw_valid = raw[:valid]
        heat = np.zeros((valid, h, w), dtype=np.uint8)
        for k in range(valid):
            mx = float(cam_valid[k].max())
            if mx > 1e-8:
                heat[k] = np.clip(cam_valid[k] / mx * 255.0, 0, 255).astype(np.uint8)
        attention = None
        sw = details.get("slice_weights")
        if sw is not None:
            attention = sw[0, p, :valid].detach().cpu().numpy().astype(np.float32)
        if attention is not None and float(attention.sum()) > 0:
            influence = attention / float(attention.sum())
            source = "attention_weight"
        else:
            energy = np.clip(raw_valid, 0.0, None)
            total = float(energy.sum())
            influence = (energy / total) if total > 1e-8 else np.full(valid, 1.0 / valid, dtype=np.float32)
            source = "gradcam_energy"
        out_planes[plane] = {
            "heatmaps": heat,
            "slice_scores": raw_valid,
            "influence": influence.astype(np.float32),
            "attention": attention,
            "influence_source": source,
            "n_slices": valid,
            "input_shape": [h, w],
        }
    plane_weights = None
    pw = details.get("plane_weights")
    if pw is not None:
        plane_weights = [round(float(v), 5) for v in pw[0].detach().cpu().numpy().tolist()]
    return {"planes": out_planes, "prob": prob, "label_index": int(label_index), "plane_weights": plane_weights}


def select_gallery_cases(preds: dict, thresholds: list[float], labels: list[str] | None = None, cases_per_label: int = 2) -> list[dict]:
    """Pick informative evaluation exams per label: high-confidence positives and hard negatives/positives."""
    labels = list(labels or LABELS)
    y = np.asarray(preds["labels"]).astype(int)
    p = np.asarray(preds["probs"]).astype(float)
    ids = list(preds["exam_ids"])
    entries: list[dict] = []
    for li, label in enumerate(labels):
        thr = float(thresholds[li])
        pos = [i for i in range(len(ids)) if y[i, li] == 1]
        neg = [i for i in range(len(ids)) if y[i, li] == 0]
        chosen: list[int] = []
        for i in sorted(pos, key=lambda i: -p[i, li])[: max(1, cases_per_label)]:
            chosen.append(i)
        if neg:
            hardest_neg = max(neg, key=lambda i: p[i, li])
            if hardest_neg not in chosen:
                chosen.append(hardest_neg)
        if pos:
            hardest_pos = min(pos, key=lambda i: p[i, li])
            if hardest_pos not in chosen:
                chosen.append(hardest_pos)
        for i in chosen:
            entries.append(
                {
                    "exam_id": ids[i],
                    "label": label,
                    "label_index": li,
                    "prob": round(float(p[i, li]), 4),
                    "threshold": thr,
                    "y_true": int(y[i, li]),
                    "outcome": classify_outcome(int(y[i, li]), float(p[i, li]), thr),
                }
            )
    return entries


def _safe_id(text: str) -> str:
    return re.sub(r"[^A-Za-z0-9_.-]+", "-", str(text))


def run_explainability(
    *,
    model: torch.nn.Module,
    cfg: dict,
    eval_dataset: MRNetExamDataset,
    preds: dict,
    thresholds: list[float],
    exp_dir: Path,
    run_id: str,
    model_id: str,
    split: str = "test",
    labels: list[str] | None = None,
    device: str | torch.device = "cpu",
    verbose: bool = True,
) -> dict:
    """Generate and persist the explanation gallery for one trained model."""
    labels = list(labels or LABELS)
    explain_cfg = (cfg.get("eval") or {}).get("explain") or {}
    cases_per_label = int(explain_cfg.get("cases_per_label", 2))
    explain_planes = list(explain_cfg.get("planes") or model.planes)
    explain_planes = [p for p in explain_planes if p in model.planes]
    explain_dir = exp_dir / "explainability"
    explain_dir.mkdir(parents=True, exist_ok=True)

    cases = select_gallery_cases(preds, thresholds, labels, cases_per_label)
    exam_index = {e.exam_id: i for i, e in enumerate(eval_dataset.exams)}
    entries: list[dict] = []
    skipped: list[dict] = []
    t0 = time.perf_counter()
    for case in cases:
        idx = exam_index.get(case["exam_id"])
        if idx is None:
            skipped.append({"exam_id": case["exam_id"], "reason": "exam not in evaluation dataset"})
            continue
        item = eval_dataset[idx]
        batch = collate_exams([item])
        result = compute_gradcam_for_exam(model, batch, case["label_index"], device=device)
        batch_slices = batch["slices"][0]  # (P, S, 1, H, W)
        for plane in explain_planes:
            p_idx = model.planes.index(plane)
            info = result["planes"].get(plane)
            if info is None:
                skipped.append({"exam_id": case["exam_id"], "label": case["label"], "plane": plane, "reason": "plane missing for this exam"})
                continue
            explain_id = _safe_id(f"{case['exam_id']}_{case['label']}_{plane}")
            heat = info["heatmaps"]  # (S, H, W) uint8
            n = info["n_slices"]
            exam = eval_dataset.exams[idx]
            pf = exam.planes.get(plane)
            if pf is None or not pf.path:
                skipped.append({"exam_id": case["exam_id"], "label": case["label"], "plane": plane, "reason": "raw source plane missing"})
                continue
            raw_arr = load_raw_plane(pf.path)
            raw_shape = [int(x) for x in raw_arr.shape]
            retained, transform_record, transform_digest = expected_indices_for(raw_shape[0], cfg)
            expected_shape = (len(retained), int(transform_record["input_size"]), int(transform_record["input_size"]))
            if (
                len(retained) != n
                or tuple(int(x) for x in heat.shape) != expected_shape
                or int(eval_dataset.input_size) != int(transform_record["input_size"])
                or (eval_dataset.pp.get("max_slices") is not None and int(eval_dataset.pp.get("max_slices")) != int(transform_record["max_slices"]))
            ):
                skipped.append({
                    "exam_id": case["exam_id"], "label": case["label"], "plane": plane,
                    "reason": f"model input shape {expected_shape} does not match stored map {tuple(int(x) for x in heat.shape)}",
                })
                continue
            manifest = build_manifest(
                dataset_id=str(eval_dataset.index.id),
                dataset_version=str(eval_dataset.index.version),
                source_digest=sha256_file(pf.path),
                case_id=f"{eval_dataset.index.id}:{split}:{case['exam_id']}",
                exam_id=str(case["exam_id"]),
                split=split,
                plane=plane,
                raw_shape=raw_shape,
                retained_indices=retained,
                transform=transform_record,
                transform_digest=transform_digest,
                input_shape=[int(x) for x in expected_shape],
                run_id=run_id,
                model_id=model_id,
                model_version=str((cfg.get("model") or {}).get("version") or "v1"),
                label=case["label"],
                map_id=explain_id,
                map_shape=[int(x) for x in heat.shape],
                map_sha256=map_digest(heat),
            )
            manifest["verification"] = {"verified": True, "reason": "verified during export"}
            influence = info["influence"]
            target_slice = int(np.argmax(influence)) if n > 0 else 0
            original = batch_slices[p_idx, target_slice, 0].detach().cpu().numpy().astype(np.float32)
            hm = heat[target_slice].astype(np.float32) / 255.0
            overlay = heatmap_overlay(original, hm, alpha=0.45)
            png_path = explain_dir / f"{explain_id}.png"
            svg_path = explain_dir / f"{explain_id}.svg"
            title = (
                f"{LABEL_DISPLAY.get(case['label'], case['label'])} | exam {case['exam_id']} | {plane} slice {target_slice + 1}/{n} | "
                f"p={case['prob']:.2f} (thr {case['threshold']:.2f}, {case['outcome']}) | research explanation only"
            )
            plot_explanation(original, hm, overlay, title, png_path, svg_path)
            arrays = {"heatmaps": heat, "slice_scores": info["slice_scores"], "influence": influence}
            if info["attention"] is not None:
                arrays["attention"] = info["attention"]
            np.savez_compressed(explain_dir / f"{explain_id}.npz", **arrays)
            method = "grad-cam"
            if info["influence_source"] == "attention_weight":
                method = "grad-cam + gated-attention slice weights"
            entries.append(
                {
                    "explain_id": explain_id,
                    "case_id": f"{eval_dataset.index.id}:{split}:{case['exam_id']}",
                    "exam_id": case["exam_id"],
                    "split": split,
                    "label": case["label"],
                    "label_index": case["label_index"],
                    "plane": plane,
                    "outcome": case["outcome"],
                    "y_true": case["y_true"],
                    "prob": case["prob"],
                    "threshold": case["threshold"],
                    "method": method,
                    "influence_source": info["influence_source"],
                    "target_slice": target_slice,
                    "n_slices": n,
                    "slice_influence": [
                        {"slice": i, "influence": round(float(influence[i]), 4), "raw_score": round(float(info["slice_scores"][i]), 5)}
                        for i in range(n)
                    ],
                    "plane_weights": result["plane_weights"],
                    "input_shape": info["input_shape"],
                    "alignment": manifest,
                    "overlay_png": f"{explain_id}.png",
                    "overlay_svg": f"{explain_id}.svg",
                    "heatmap_file": f"{explain_id}.npz",
                }
            )
            if verbose:
                print(f"  explanation {explain_id}: slice {target_slice + 1}/{n}, influence source={info['influence_source']}")
    index = {
        "run_id": run_id,
        "model_id": model_id,
        "split": split,
        "method_notes": (
            "Grad-CAM highlights spatial regions that contributed to the target output logit of each slice. "
            "Slice influence ranks which slices drove the exam-level output: attention weights for gated-attention "
            "models, or mean positive Grad-CAM energy otherwise."
        ),
        "disclaimer": EXPLAIN_DISCLAIMER,
        "generated_at": utc_now(),
        "seconds": round(time.perf_counter() - t0, 1),
        "entries": entries,
        "skipped": skipped,
    }
    write_json(explain_dir / "index.json", index)
    if verbose:
        print(f"Explainability: {len(entries)} explanation entries across {len({e['exam_id'] for e in entries})} exam(s)")
    return index


def load_explanation_arrays(exp_dir: Path, explain_id: str) -> dict[str, np.ndarray] | None:
    path = exp_dir / "explainability" / f"{explain_id}.npz"
    if not path.exists():
        return None
    with np.load(path) as data:
        return {k: data[k] for k in data.files}


def main(argv: list[str] | None = None) -> int:  # pragma: no cover - CLI wrapper
    import argparse

    from research.data.mrnet import load_dataset_index
    from research.config import load_dataset_config
    from research.explainability import cli as _cli  # type: ignore

    return _cli.main(argv)
