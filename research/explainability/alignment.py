"""Verified slice and coordinate alignment for model inputs and Grad-CAM maps.

The generic workspace preview (``configs/preprocessing.yaml``) is a separate
visual aid. An explanation may only be drawn on top of the exact input stack the
model received. This module resolves that run-specific transform from the stored
experiment record, asks the shared Python sampler for the retained raw indices,
and builds a versioned manifest that ties together source image, input stack and
heatmap. A mismatch fails closed.
"""
from __future__ import annotations

import copy
import hashlib
import json
from pathlib import Path
from typing import Any

import numpy as np

from research.preprocessing.transforms import (
    PreprocessingError,
    preprocess_plane_with_indices,
    select_slice_indices,
)

ALIGNMENT_SCHEMA = "orthoscope-explanation-alignment/1"
ALIGNMENT_VERSION = 1


def sha256_bytes(data: bytes) -> str:
    return hashlib.sha256(data).hexdigest()


def sha256_file(path: str | Path) -> str:
    h = hashlib.sha256()
    with open(path, "rb") as fh:
        for chunk in iter(lambda: fh.read(1024 * 1024), b""):
            h.update(chunk)
    return h.hexdigest()


def canonical_digest(obj: Any) -> str:
    return hashlib.sha256(json.dumps(obj, sort_keys=True, separators=(",", ":"), ensure_ascii=True).encode("utf-8")).hexdigest()


def resolve_eval_transform(run_record: dict) -> tuple[dict, dict, str]:
    """Return (preprocessing cfg for preprocess_plane, public transform record, digest).

    Mirrors the evaluation dataset construction in research/training/runner.py:
    the run's preprocessing block plus the model's input_size, with training
    augmentation disabled.
    """
    # Accept both a stored run record ({"config": {...}, ...}) and a resolved config directly
    # (run_explainability receives the training config, not the run record).
    cfg = run_record.get("config") or run_record
    model_cfg = cfg.get("model") or run_record.get("model") or {}
    pp = copy.deepcopy(cfg.get("preprocessing") or {})
    input_size = int(model_cfg.get("input_size") or pp.get("input_size") or 64)
    pp["input_size"] = input_size
    if "augment" not in pp:
        pp["augment"] = {"enabled": False}
    else:
        pp["augment"] = {**dict(pp.get("augment") or {}), "enabled": False}
    transform = {
        "intensity": pp.get("intensity", "percentile"),
        "percentile": [float(x) for x in (pp.get("percentile") or [0.5, 99.5])[:2]],
        "max_slices": int(pp["max_slices"]) if pp.get("max_slices") is not None else None,
        "input_size": input_size,
        "training_augmentation": False,
    }
    digest = canonical_digest(transform)
    # Keep preprocess_plane strict about the same keys it uses in training/evaluation.
    pp_for_transform = {
        "intensity": transform["intensity"],
        "percentile": transform["percentile"],
        "max_slices": transform["max_slices"],
        "input_size": input_size,
        "augment": {"enabled": False},
    }
    return pp_for_transform, transform, digest


def load_raw_plane(raw_path: str | Path) -> np.ndarray:
    arr = np.asarray(np.load(raw_path, mmap_mode="r"), dtype=np.float32)
    if arr.ndim != 3:
        raise PreprocessingError(f"raw plane must be 3-D, got shape {arr.shape}")
    return arr


def build_model_input(raw_path: str | Path, run_record: dict) -> dict:
    """Apply the run's exact evaluation transform to one raw plane.

    Returns the float32 stack (S, H, W), the retained raw indices from the shared
    Python sampler, and digests of the source file and transform.
    """
    raw = load_raw_plane(raw_path)
    pp, transform, transform_digest = resolve_eval_transform(run_record)
    tensor, indices = preprocess_plane_with_indices(raw, pp, transform["input_size"])
    stack = np.ascontiguousarray(tensor[:, 0].detach().cpu().numpy().astype(np.float32))
    return {
        "stack": stack,
        "raw_shape": [int(x) for x in raw.shape],
        "input_shape": [int(x) for x in stack.shape],
        "retained_indices": [int(x) for x in indices.tolist()],
        "transform": transform,
        "transform_digest": transform_digest,
        "source_digest": sha256_file(raw_path),
        "source_slices": int(raw.shape[0]),
        "input_size": int(transform["input_size"]),
        "max_slices": transform["max_slices"],
    }


def expected_indices_for(raw_slices: int, run_record: dict) -> tuple[list[int], dict, str]:
    _pp, transform, digest = resolve_eval_transform(run_record)
    indices = [int(x) for x in select_slice_indices(raw_slices, transform["max_slices"]).tolist()]
    return indices, transform, digest


def map_digest(heatmaps: np.ndarray) -> str:
    arr = np.ascontiguousarray(heatmaps.astype(np.uint8))
    h = hashlib.sha256()
    h.update(json.dumps({"shape": [int(x) for x in arr.shape], "dtype": "uint8"}).encode("ascii"))
    h.update(arr.tobytes())
    return h.hexdigest()


def coordinate_mapping(raw_shape: list[int], input_shape: list[int], retained_indices: list[int]) -> dict:
    raw_s, raw_h, raw_w = (int(x) for x in raw_shape)
    in_s, in_h, in_w = (int(x) for x in input_shape)
    return {
        "slice_axis": "zero-based model slice k maps to original slice original_retained_indices[k]; no positional pairing",
        "spatial_axis": (
            f"each retained {raw_h}x{raw_w} slice is resized bilinearly to {in_h}x{in_w} with align_corners=false, no crop or flip; "
            "image and heatmap use the same fit, zoom, pan and display rectangle"
        ),
        "source_axis_order": "slice, height, width",
        "model_axis_order": "slice, height, width",
        "display_indexing": "one-based labels are (model index + 1) and (original retained index + 1)",
        "raw_slices": raw_s,
        "model_slices": in_s,
        "retained_count": len(retained_indices),
        "resized_from": [raw_h, raw_w],
        "resized_to": [in_h, in_w],
    }


def build_manifest(
    *,
    dataset_id: str,
    dataset_version: str,
    source_digest: str,
    case_id: str,
    exam_id: str,
    split: str,
    plane: str,
    raw_shape: list[int],
    retained_indices: list[int],
    transform: dict,
    transform_digest: str,
    input_shape: list[int],
    run_id: str,
    model_id: str,
    model_version: str,
    label: str | None,
    map_id: str | None,
    map_shape: list[int] | None,
    map_sha256: str | None = None,
) -> dict:
    if len(retained_indices) != int(input_shape[0]):
        raise ValueError("retained index count does not match model input slice count")
    if len(input_shape) != 3:
        raise ValueError("model input shape must be [slices, height, width]")
    return {
        "schema": ALIGNMENT_SCHEMA,
        "manifest_version": ALIGNMENT_VERSION,
        "dataset_id": dataset_id,
        "dataset_version": str(dataset_version),
        "source_digest": source_digest,
        "case_key": case_id,
        "exam_id": str(exam_id),
        "split": split,
        "plane": str(plane).lower(),
        "original_retained_indices": [int(x) for x in retained_indices],
        "transform": transform,
        "transform_digest": transform_digest,
        "raw_shape": [int(x) for x in raw_shape],
        "input_shape": [int(x) for x in input_shape],
        "model_input_shape": [int(input_shape[1]), int(input_shape[2])],
        "run_id": run_id,
        "model_id": model_id,
        "model_version": str(model_version),
        "label": label,
        "map_id": map_id,
        "map_shape": [int(x) for x in map_shape] if map_shape is not None else None,
        "map_sha256": map_sha256,
        "coordinate_mapping": coordinate_mapping(raw_shape, input_shape, retained_indices),
        "verification": {
            "verified": False,
            "reason": "not checked yet",
        },
    }


def verify_alignment_manifest(manifest: dict, *, meta: dict, run: dict, run_id: str, raw_path: str | Path, heatmaps_shape: tuple[int, ...] | None = None, map_sha256: str | None = None, raw_shape: list[int] | None = None, source_digest: str | None = None) -> tuple[bool, str]:
    """Compare a computed or stored manifest against the actual run, raw file and map."""
    if not isinstance(manifest, dict) or manifest.get("schema") != ALIGNMENT_SCHEMA:
        return False, "missing or unsupported alignment manifest"
    required = (
        "dataset_version", "source_digest", "case_key", "plane", "original_retained_indices",
        "transform_digest", "input_shape", "run_id", "model_id", "model_version",
    )
    missing = [k for k in required if manifest.get(k) in (None, "")]
    if missing:
        return False, f"manifest is missing {', '.join(missing)}"
    if raw_shape is None:
        raw_shape = [int(x) for x in np.load(raw_path, mmap_mode="r").shape]
    else:
        raw_shape = [int(x) for x in raw_shape]
    if source_digest is None:
        source_digest = sha256_file(raw_path)
    expected_idx, transform, transform_digest = expected_indices_for(raw_shape[0], run)
    if manifest.get("dataset_version") != str((run.get("dataset") or {}).get("version")):
        return False, "dataset version does not match the run record"
    if manifest.get("dataset_id") != (run.get("dataset") or {}).get("id"):
        return False, "dataset id does not match the run record"
    if manifest.get("run_id") != str(run_id):
        return False, "run id does not match the registry entry"
    if manifest.get("case_key") != meta.get("case_id") or manifest.get("plane") != meta.get("plane"):
        return False, "manifest case or plane does not match the explanation entry"
    if manifest.get("label") != meta.get("label") or manifest.get("map_id") != meta.get("explain_id"):
        return False, "manifest label or map id does not match the explanation entry"
    if manifest.get("model_id") != (run.get("model") or {}).get("id") or manifest.get("model_version") != str((run.get("model") or {}).get("version")):
        return False, "manifest model or version does not match the run record"
    if manifest.get("transform_digest") != transform_digest or manifest.get("transform") != transform:
        return False, "transform configuration does not match the run's resolved evaluation transform"
    if [int(x) for x in manifest.get("original_retained_indices") or []] != expected_idx:
        return False, "retained source indices do not match the Python sampler for this run"
    if manifest.get("source_digest") != source_digest:
        return False, "raw source file digest does not match the manifest"
    if [int(x) for x in manifest.get("raw_shape") or []] != raw_shape:
        return False, "raw source shape does not match the manifest"
    expected_input_shape = [len(expected_idx), int(transform["input_size"]), int(transform["input_size"])]
    if [int(x) for x in manifest.get("input_shape") or []] != expected_input_shape:
        return False, "manifest input shape does not match the resolved transform"
    if heatmaps_shape is None:
        return False, "stored heatmap is missing"
    if tuple(int(x) for x in heatmaps_shape) != tuple(expected_input_shape):
        return False, f"heatmap shape {tuple(heatmaps_shape)} does not match model input {tuple(expected_input_shape)}"
    if list(manifest.get("map_shape") or []) != expected_input_shape:
        return False, "manifest map shape does not match the verified input shape"
    if map_sha256 is not None and manifest.get("map_sha256") and manifest.get("map_sha256") != map_sha256:
        return False, "stored heatmap digest does not match the alignment manifest"
    if meta.get("n_slices") is not None and int(meta.get("n_slices")) != len(expected_idx):
        return False, "explanation slice count does not match the model input"
    if meta.get("input_shape") is not None and [int(x) for x in meta.get("input_shape")] != [expected_input_shape[1], expected_input_shape[2]]:
        return False, "explanation input shape does not match the run transform"
    target = meta.get("target_slice")
    if target is not None and not (0 <= int(target) < len(expected_idx)):
        return False, "target slice index is outside the retained input stack"
    return True, "verified"
