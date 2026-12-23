"""Regression tests for model-input / Grad-CAM alignment and public-beta invariants."""
from __future__ import annotations

import copy
import json
from pathlib import Path

import numpy as np
import pytest
import torch

from backend.config import Settings
from backend.errors import APIError
from backend.services.datasets import DatasetService
from backend.services.models import ModelService
from research.explainability.alignment import (
    build_manifest,
    build_model_input,
    coordinate_mapping,
    expected_indices_for,
    load_raw_plane,
    map_digest,
    resolve_eval_transform,
    verify_alignment_manifest,
)
from research.preprocessing.transforms import (
    preprocess_plane,
    preprocess_plane_with_indices,
    select_slice_indices,
)

ROOT = Path(__file__).resolve().parents[1]
QUICK_RUN = ROOT / "experiments" / "exp-0018" / "run.json"
QUICK_RAW = ROOT / "data" / "synthetic" / "mrnet_quick_v1" / "test" / "coronal" / "0150.npy"
QUICK_GALLERY = ROOT / "experiments" / "exp-0018" / "explainability" / "index.json"
QUICK_MODEL = "quick-attn-resnet-mean"
FULL_RUN = ROOT / "experiments" / "exp-0003" / "run.json"


def _quick_config() -> dict:
    return {"intensity": "percentile", "percentile": [0.5, 99.5], "max_slices": 6, "input_size": 64}


def _quantize(stack: np.ndarray) -> np.ndarray:
    arr = np.clip(np.asarray(stack, dtype=np.float32), 0.0, 1.0)
    return np.rint(arr.astype(np.float64) * 65535.0).astype(np.int64)


def _one_slice(raw_slice: np.ndarray, cfg: dict, size: int) -> np.ndarray:
    # The transform requires at least two slices; duplicate the slice and disable subsampling for a single-frame reference.
    pair = np.stack([raw_slice, raw_slice], axis=0).astype(np.float32)
    return preprocess_plane(pair, {**cfg, "max_slices": None}, size)[0, 0].numpy()


def test_ten_slice_example_second_model_frame_matches_raw_index_2():
    # Synthetic asymmetric pattern so swapping slices is detectable.
    yy, xx = np.mgrid[0:64, 0:64]
    raw = np.stack(
        [((s + 1) * 0.07 + 0.4 * ((xx == 8 + s * 5) & (yy == 11 + s * 3)) + 0.01 * s) for s in range(10)],
        axis=0,
    ).astype(np.float32)
    cfg = _quick_config()
    preview_indices = select_slice_indices(10, 9)
    assert preview_indices.tolist() == [0, 1, 2, 3, 4, 6, 7, 8, 9]
    assert select_slice_indices(10, 6).tolist() == [0, 2, 4, 5, 7, 9]

    preview = preprocess_plane(raw, {"intensity": "percentile", "percentile": [0.5, 99.5], "max_slices": 9, "input_size": 80}, 80)
    model, retained = preprocess_plane_with_indices(raw, cfg, 64)
    assert retained.tolist() == [0, 2, 4, 5, 7, 9]
    assert tuple(model.shape) == (6, 1, 64, 64)
    assert tuple(preview.shape) == (9, 1, 80, 80)

    # Displayed second frame of the preview is raw index 1; displayed second frame of the model input is raw index 2.
    model_frame = model[1, 0].numpy()
    raw_1 = _one_slice(raw[1], cfg, 64)
    raw_2 = _one_slice(raw[2], cfg, 64)
    assert np.max(np.abs(model_frame - raw_2)) < 1e-6
    assert np.max(np.abs(model_frame - raw_1)) > 0.01
    # The preview at 80 px and the model input at 64 px differ in shape, slice count and retained indices.
    assert tuple(model.shape) != tuple(preview.shape)

    # Every model frame equals the transform of its retained raw slice, not the same-position preview slice.
    for k, original in enumerate(retained.tolist()):
        expected = _one_slice(raw[original], cfg, 64)
        assert np.max(np.abs(model[k, 0].numpy() - expected)) < 1e-6

    manifest = build_manifest(
        dataset_id="synthetic", dataset_version="1.0.0", source_digest="abc", case_id="synthetic:test:150",
        exam_id="150", split="test", plane="coronal", raw_shape=list(raw.shape), retained_indices=retained.tolist(),
        transform={"intensity": "percentile", "percentile": [0.5, 99.5], "max_slices": 6, "input_size": 64, "training_augmentation": False},
        transform_digest="t", input_shape=[6, 64, 64], run_id="exp-test", model_id="m", model_version="v1",
        label="abnormal", map_id="m1", map_shape=[6, 64, 64], map_sha256="x",
    )
    assert manifest["original_retained_indices"] == [0, 2, 4, 5, 7, 9]
    assert manifest["coordinate_mapping"]["raw_slices"] == 10
    assert manifest["coordinate_mapping"]["display_indexing"].startswith("one-based")


def test_same_sized_stacks_with_different_original_indices_are_not_paired_by_position():
    # Both model inputs have shape (6, 64, 64) but come from stacks of 8 and 10 slices with different retained indices.
    yy, xx = np.mgrid[0:64, 0:64]
    raw_a = np.stack([(s + 1) * 0.1 + 0.3 * ((xx == 5 + s * 4) & (yy == 9 + s * 2)) for s in range(8)], axis=0).astype(np.float32)
    raw_b = np.stack([(s + 1) * 0.1 + 0.3 * ((xx == 5 + s * 4) & (yy == 9 + s * 2)) for s in range(10)], axis=0).astype(np.float32)
    cfg = _quick_config()
    ia = select_slice_indices(raw_a.shape[0], 6)
    ib = select_slice_indices(raw_b.shape[0], 6)
    assert ia.tolist() == [0, 1, 3, 4, 6, 7]
    assert ib.tolist() == [0, 2, 4, 5, 7, 9]
    assert ia.tolist() != ib.tolist()
    ta, _ = preprocess_plane_with_indices(raw_a, cfg, 64)
    tb, _ = preprocess_plane_with_indices(raw_b, cfg, 64)
    assert tuple(ta.shape) == tuple(tb.shape) == (6, 1, 64, 64)
    # Same display slot 2 means raw index 3 in stack A and raw index 4 in stack B: maps cannot be paired by slot.
    ra = _one_slice(raw_a[3], cfg, 64)
    rb = _one_slice(raw_b[4], cfg, 64)
    assert np.max(np.abs(ta[2, 0].numpy() - ra)) < 1e-6
    assert np.max(np.abs(tb[2, 0].numpy() - rb)) < 1e-6
    assert np.max(np.abs(ta[2, 0].numpy() - tb[2, 0].numpy())) > 0.005


def test_asymmetric_landmark_resize_coordinate_mapping():
    # Bright asymmetric landmark at raw (y=9, x=47) on a 64x64 phantom; resize to 80x80 must keep it at the same normalized position.
    raw = np.zeros((3, 64, 64), dtype=np.float32)
    raw[:, 9:12, 46:49] = 1.0
    raw[:, 0:4, 0:4] = 0.2
    cfg = {"intensity": "percentile", "percentile": [0.0, 100.0], "max_slices": None, "input_size": 80}
    resized, idx = preprocess_plane_with_indices(raw, cfg, 80)
    assert idx.tolist() == [0, 1, 2]
    arr = resized[:, 0].numpy()
    assert tuple(arr.shape) == (3, 80, 80)
    # Landmark center at raw (y=10, x=47) maps with align_corners=false: dst = (src + 0.5) * 80/64 - 0.5.
    region = arr[1, 8:18, 54:64]
    yy, xx = np.unravel_index(int(np.argmax(region)), region.shape)
    cy, cx = 8 + yy, 54 + xx
    assert abs(cy - ((10 + 0.5) * 80 / 64 - 0.5)) <= 1.5
    assert abs(cx - ((47 + 0.5) * 80 / 64 - 0.5)) <= 1.5
    # The same pixel coordinates in normalized image space map to the same display position under zoom, pan and resize.
    mapping = coordinate_mapping([3, 64, 64], [3, 80, 80], [0, 1, 2])
    assert mapping["resized_from"] == [64, 64] and mapping["resized_to"] == [80, 80]
    assert mapping["retained_count"] == 3


def test_negative_tampered_manifest_is_rejected():
    if not (QUICK_RUN.is_file() and QUICK_GALLERY.is_file() and QUICK_RAW.is_file()):
        pytest.skip("quick-profile fixture and run artifacts are not present")
    run = json.loads(QUICK_RUN.read_text())
    gallery = json.loads(QUICK_GALLERY.read_text())
    meta = next(e for e in gallery["entries"] if e["case_id"] == "synthetic-mrnet-quick:test:150" and e["plane"] == "coronal" and e["label"] == "abnormal")
    with np.load(QUICK_RUN.parent / "explainability" / meta["heatmap_file"]) as data:
        heat = np.ascontiguousarray(data["heatmaps"].astype(np.uint8))
    built = build_model_input(QUICK_RAW, run)
    manifest = build_manifest(
        dataset_id="synthetic-mrnet-quick", dataset_version=str(run["dataset"]["version"]), source_digest=built["source_digest"],
        case_id=meta["case_id"], exam_id=meta["exam_id"], split=meta["split"], plane=meta["plane"],
        raw_shape=built["raw_shape"], retained_indices=built["retained_indices"], transform=built["transform"],
        transform_digest=built["transform_digest"], input_shape=built["input_shape"], run_id="exp-0018",
        model_id=run["model"]["id"], model_version=run["model"]["version"], label=meta["label"],
        map_id=meta["explain_id"], map_shape=list(heat.shape), map_sha256=map_digest(heat),
    )
    ok, reason = verify_alignment_manifest(manifest, meta=meta, run=run, run_id="exp-0018", raw_path=QUICK_RAW, heatmaps_shape=tuple(heat.shape), map_sha256=map_digest(heat), raw_shape=built["raw_shape"], source_digest=built["source_digest"])
    assert ok, reason
    tampered = copy.deepcopy(manifest)
    tampered["original_retained_indices"] = [0, 1, 2, 3, 4, 5]
    ok, reason = verify_alignment_manifest(tampered, meta=meta, run=run, run_id="exp-0018", raw_path=QUICK_RAW, heatmaps_shape=tuple(heat.shape), map_sha256=map_digest(heat), raw_shape=built["raw_shape"], source_digest=built["source_digest"])
    assert not ok and "retained" in reason
    bad_shape = copy.deepcopy(manifest)
    bad_shape["map_shape"] = [5, 64, 64]
    ok, reason = verify_alignment_manifest(bad_shape, meta=meta, run=run, run_id="exp-0018", raw_path=QUICK_RAW, heatmaps_shape=(5, 64, 64), map_sha256=map_digest(heat), raw_shape=built["raw_shape"], source_digest=built["source_digest"])
    assert not ok and "shape" in reason


def test_api_model_input_matches_every_slice_of_stored_quick_explanation():
    if not (QUICK_RUN.is_file() and QUICK_GALLERY.is_file() and QUICK_RAW.is_file()):
        pytest.skip("quick-profile fixture and run artifacts are not present")
    from fastapi.testclient import TestClient
    from backend.main import create_app

    settings = Settings.from_env()
    settings.mode = "demo"
    settings.owner_token = None
    # Pin the quick fixture config so this test works in both quick-only and full-suite checkouts.
    settings.dataset_configs = [ROOT / "configs" / "synthetic_mrnet_quick.yaml"]
    app = create_app(settings)
    with TestClient(app) as client:
        r = client.get(f"/api/models/{QUICK_MODEL}/explanations", params={"version": "v1", "case_id": "synthetic-mrnet-quick:test:150", "plane": "coronal", "label": "abnormal"})
        assert r.status_code == 200, r.text
        entries = r.json()["entries"]
        assert entries, "quick explanation entry was not listed"
        entry = entries[0]
        assert entry["verified"] is True and entry["alignment"]["original_retained_indices"] == [0, 2, 4, 5, 7, 9]
        mi = client.get(f"/api/models/{QUICK_MODEL}/explanations/{entry['explain_id']}/input", params={"version": "v1"})
        assert mi.status_code == 200, mi.text
        payload = mi.json()
        assert payload["shape"] == [6, 64, 64]
        assert payload["model_input"]["retained_indices"] == [0, 2, 4, 5, 7, 9]
        ov = client.get(f"/api/models/{QUICK_MODEL}/explanations/{entry['explain_id']}/overlay", params={"version": "v1"})
        assert ov.status_code == 200, ov.text
        assert ov.json()["shape"] == payload["shape"]
        assert ov.json()["verified"] is True
        assert ov.json()["alignment"]["original_retained_indices"] == [0, 2, 4, 5, 7, 9]
        # Compare the returned API stack (uint16) with the independent transform of each retained raw index.
        import base64

        raw = load_raw_plane(QUICK_RAW)
        quant = np.frombuffer(base64.b64decode(payload["data"]), dtype="<u2").reshape(6, 64, 64)
        approx = quant.astype(np.float64) / 65535.0
        run = json.loads(QUICK_RUN.read_text())
        built = build_model_input(QUICK_RAW, run)
        assert np.max(np.abs(approx - built["stack"])) <= 1.0 / 65535.0 + 1e-6
        cfg = {"intensity": "percentile", "percentile": [0.5, 99.5], "max_slices": None, "input_size": 64}
        for k, original in enumerate([0, 2, 4, 5, 7, 9]):
            expected = _one_slice(raw[original], cfg, 64)
            assert np.max(np.abs(approx[k] - expected)) <= 1.0 / 65535.0 + 1e-6


def test_full_profile_maps_are_verified_separately_when_present():
    if not FULL_RUN.is_file():
        pytest.skip("full-suite artifacts are not present")
    settings = Settings.from_env()
    settings.mode = "demo"
    ds = DatasetService(settings)
    models = ModelService(settings, ds)
    checked = 0
    for m in models.list_models():
        ds_id = str((m.get("dataset") or {}).get("id") or "")
        if not ds_id.startswith("synthetic-mrnet") or ds_id.endswith("-quick") or not m.get("has_explanations") or m.get("restricted"):
            continue
        gal = models.explanations(str(m["model_id"]), version=str(m["version"]), research_access=False)
        for entry in gal["entries"]:
            assert entry["verified"] is True, f"{entry['explain_id']}: {entry.get('alignment_reason')}"
            manifest = entry["alignment"]
            assert manifest["input_shape"] == manifest["map_shape"]
            assert len(manifest["original_retained_indices"]) == manifest["input_shape"][0]
            checked += 1
    if checked == 0:
        pytest.skip("no full-suite public explanation gallery found")


def test_resolve_eval_transform_accepts_a_resolved_config_directly():
    # run_explainability receives the training config directly, while the API/rebuild path passes the stored run record.
    cfg = {
        "model": {"id": "quick-attn-resnet-mean", "input_size": 64, "version": "v1"},
        "preprocessing": {"intensity": "percentile", "percentile": [0.5, 99.5], "max_slices": 6, "augment": {"enabled": True, "rotation_deg": 8.0}},
    }
    pp_direct, transform_direct, digest_direct = resolve_eval_transform(cfg)
    pp_stored, transform_stored, digest_stored = resolve_eval_transform({"config": copy.deepcopy(cfg), "model": cfg["model"]})
    assert transform_direct["max_slices"] == 6 and transform_direct["input_size"] == 64
    assert transform_direct["training_augmentation"] is False
    assert pp_direct["augment"] == {"enabled": False}
    assert (pp_direct, transform_direct, digest_direct) == (pp_stored, transform_stored, digest_stored)
    indices, transform, _ = expected_indices_for(10, cfg)
    assert indices == [0, 2, 4, 5, 7, 9] and transform["max_slices"] == 6


def test_unverified_entry_suppresses_overlay_and_links():
    settings = Settings.from_env()
    settings.mode = "demo"
    ds = DatasetService(settings)
    models = ModelService(settings, ds)
    target = None
    for m in models.list_models():
        if not m.get("has_explanations") or m.get("restricted"):
            continue
        gal = models.explanations(str(m["model_id"]), version=str(m["version"]), research_access=False)
        if gal["entries"]:
            target = (m, gal["entries"][0])
            break
    if target is None:
        pytest.skip("no public explanation gallery is installed")
    m, entry = target
    orig = models._derived_manifest

    def tampered(run_id: str, explain_id: str):
        d = orig(run_id, explain_id)
        if d is None and explain_id == entry["explain_id"]:
            # Fresh quick runs store their verified manifest inline instead of under explanation_inputs/v1.
            d = copy.deepcopy(entry.get("alignment"))
        if d is not None and explain_id == entry["explain_id"]:
            d = copy.deepcopy(d)
            d["original_retained_indices"] = [0] * len(d["original_retained_indices"])
            return d
        return d

    models._alignment_cache.clear()
    models._derived_manifest = tampered  # type: ignore[method-assign]
    gal = models.explanations(str(m["model_id"]), version=str(m["version"]), research_access=False)
    bad = next(e for e in gal["entries"] if e["explain_id"] == entry["explain_id"])
    assert bad["verified"] is False and bad["overlay_available"] is False
    assert bad["overlay_png_url"] is None and bad["heatmap_url"] is None
    with pytest.raises(APIError) as exc:
        models.explanation_overlay(str(m["model_id"]), entry["explain_id"], version=str(m["version"]), research_access=False)
    assert exc.value.code == "overlay_alignment_failed"
    with pytest.raises(APIError) as exc2:
        models.explanation_input(str(m["model_id"]), entry["explain_id"], version=str(m["version"]), research_access=False)
    assert exc2.value.code == "overlay_alignment_failed"


def test_demo_mode_isolation_precedes_research_credentials():
    from fastapi.testclient import TestClient
    from backend.main import create_app

    settings = Settings.from_env()
    settings.mode = "demo"
    settings.research_token = "test-research-token-not-real"
    settings.owner_token = None
    app = create_app(settings)
    with TestClient(app) as client:
        health = client.get("/api/health", headers={"X-Research-Token": "test-research-token-not-real"})
        assert health.status_code == 200
        assert health.json()["research_access"] is False
        r = client.get("/api/experiments/presets")
        assert r.status_code == 200
        # Demo mode must not accept research credentials even when a token is configured.
        r2 = client.post("/api/experiments", headers={"X-Research-Token": "test-research-token-not-real"}, json={"preset_id": "baseline"})
        assert r2.status_code == 403
        assert r2.json()["error"]["code"] == "research_access_required"
        # Refresh is research-only too.
        r3 = client.post("/api/datasets/synthetic-mrnet/refresh", headers={"X-Research-Token": "test-research-token-not-real"})
        assert r3.status_code == 403
