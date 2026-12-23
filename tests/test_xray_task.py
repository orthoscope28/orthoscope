"""Tests for the versioned task specifications and the multi-view radiograph task.

Covers:
- task spec contract and architecture/dataset compatibility (fail-closed);
- the synthetic MURA-format fixture generator and its loading through the MURA adapter;
- study-level dataset membership, variable views and missing-label masking;
- a real bounded CPU training smoke test, checkpoint save/reload and prediction;
- task rejection (MRI runner refuses the X-ray task and vice versa).
"""
from __future__ import annotations

import json
import time
from pathlib import Path

import numpy as np
import pytest
import torch
import yaml

from research.config import CONFIGS_DIR, LABELS, load_dataset_config, load_run_config, normalize_run_config
from research.data.adapters import dataset_adapter
from research.data.mrnet import DatasetError, collate_exams
from research.data.mura import load_mura_index
from research.data.xray import XrayStudyDataset
from research.data.xray_synthetic import generate_xray_fixture
from research.models import build_model
from research.task_specs import (
    TASK_SPECS,
    TASK_SPEC_SCHEMA_VERSION,
    labels_for_architecture,
    spec_for_architecture,
    validate_architecture_task,
)
from research.tasks import (
    ARCHITECTURE_FAMILY,
    MODEL_FAMILIES,
    check_model_dataset_compatibility,
    model_compatibility,
)
from research.training.checkpoint import load_checkpoint
from research.training.xray import evaluate_xray_checkpoint, masked_bce_with_logits, train_xray_study


# --------------------------------------------------------------------------- fixtures
@pytest.fixture(scope="module")
def xray_fixture(tmp_path_factory):
    base = tmp_path_factory.mktemp("xray_task")
    root = base / "fx"
    prov = generate_xray_fixture(root, n_train=16, n_valid=8, size=32, seed=7)
    raw = yaml.safe_load((CONFIGS_DIR / "xray_demo.yaml").read_text(encoding="utf-8"))
    raw["dataset"]["root"] = str(root)
    ds_path = base / "xray_demo_tmp.yaml"
    ds_path.write_text(yaml.safe_dump(raw, sort_keys=False), encoding="utf-8")
    return {"base": base, "root": root, "provenance": prov, "ds_path": ds_path, "ds_cfg": load_dataset_config(ds_path)}


def _run_raw(ds_path: Path, *, epochs: int = 2, input_size: int = 32) -> dict:
    raw = yaml.safe_load((CONFIGS_DIR / "runs" / "xray_smoke.yaml").read_text(encoding="utf-8"))
    raw["dataset"]["config"] = str(ds_path)
    raw["model"]["input_size"] = input_size
    raw["training"]["epochs"] = epochs
    return raw


@pytest.fixture(scope="module")
def trained_xray(xray_fixture, tmp_path_factory):
    out = tmp_path_factory.mktemp("xray_model")
    t0 = time.perf_counter()
    res = train_xray_study(_run_raw(xray_fixture["ds_path"]), device="cpu", verbose=False, out_dir=out)
    elapsed = time.perf_counter() - t0
    return {"result": res, "out": out, "elapsed": elapsed}


# --------------------------------------------------------------------------- task specs
def test_versioned_task_specs_cover_both_tasks():
    assert TASK_SPEC_SCHEMA_VERSION
    assert set(TASK_SPECS) >= {"knee_mri_multilabel", "xray_study_binary"}
    required = {
        "id", "spec_version", "labels", "target_level", "modality", "anatomy_region", "allowed_anatomy",
        "input", "normalization", "loss", "output", "supported_metrics", "explanation_methods",
        "architectures", "dataset_formats",
    }
    for spec in TASK_SPECS.values():
        assert required <= set(spec), spec.get("id")
        assert spec["spec_version"] == "1.0.0"
        assert spec["labels"] and spec["supported_metrics"] and spec["architectures"] and spec["dataset_formats"]
        assert spec["loss"]["missing_label_mask"] is True
        assert spec["output"]["activation"] == "sigmoid"

    knee = TASK_SPECS["knee_mri_multilabel"]
    assert knee["labels"] == LABELS and knee["target_level"] == "examination"
    assert knee["modality"] == "MRI" and knee["allowed_anatomy"] == ["knee"]
    assert set(knee["explanation_methods"]) == {"slice_gradcam", "slice_influence"}
    assert set(knee["architectures"]) == {"baseline_cnn", "mrnet_style", "attention_resnet"}

    xray = TASK_SPECS["xray_study_binary"]
    assert xray["labels"] == ["abnormal"] and xray["target_level"] == "study"
    assert xray["modality"] == "X-ray" and "upper_extremity" in xray["allowed_anatomy"]
    assert xray["explanation_methods"] == []
    assert xray["architectures"] == ["xray_multiview_cnn"]
    assert xray["output"]["shape"] == ["batch", 1]
    assert "not a fracture" in xray["output"]["semantics"]

    # Derived compatibility registry keeps its public shape.
    assert MODEL_FAMILIES["knee_mri_multilabel"]["modality"] == "MRI"
    assert MODEL_FAMILIES["knee_mri_multilabel"]["labels"] == LABELS
    assert MODEL_FAMILIES["xray_study_binary"]["modality"] == "X-ray"
    assert MODEL_FAMILIES["xray_study_binary"]["task_type"] == "binary_classification"
    assert ARCHITECTURE_FAMILY["attention_resnet"] == "knee_mri_multilabel"
    assert ARCHITECTURE_FAMILY["xray_multiview_cnn"] == "xray_study_binary"
    knee_compat = model_compatibility("baseline_cnn")
    assert knee_compat["task_type"] == "multilabel_classification" and knee_compat["compatible_dataset_id"] == "mrnet"
    xray_compat = model_compatibility("xray_multiview_cnn")
    assert xray_compat["task_type"] == "binary_classification" and xray_compat["compatible_dataset_id"] == "mura"
    assert xray_compat["compatible_dataset_formats"] == ["mura"] and xray_compat["compatibility_note"]
    assert spec_for_architecture("xray_multiview_cnn")["id"] == "xray_study_binary"
    assert labels_for_architecture("baseline_cnn") == LABELS


def test_model_dataset_compatibility_and_task_validation(xray_fixture):
    ds_cfg = xray_fixture["ds_cfg"]
    knee_cfg = load_dataset_config(CONFIGS_DIR / "synthetic_mrnet.yaml")
    ok, reason, details = check_model_dataset_compatibility("xray_multiview_cnn", ds_cfg)
    assert ok and reason is None and details["dataset_modality"] == "X-ray"
    # MRI model on radiographs and radiograph model on MRI are both refused.
    ok_bad, reason_bad, _ = check_model_dataset_compatibility("attention_resnet", ds_cfg)
    assert not ok_bad and "modality" in reason_bad.lower()
    ok_bad2, reason_bad2, _ = check_model_dataset_compatibility("xray_multiview_cnn", knee_cfg)
    assert not ok_bad2 and "modality" in reason_bad2.lower()
    # A knee config relabelled as X-ray is refused on format and labels.
    fake = dict(knee_cfg, modality="X-ray", anatomy="upper_extremity", labels=["abnormal"])
    ok_bad3, reason_bad3, _ = check_model_dataset_compatibility("xray_multiview_cnn", fake)
    assert not ok_bad3 and "format" in reason_bad3.lower()
    ok_bad4, reason_bad4, _ = check_model_dataset_compatibility("xray_multiview_cnn", dict(fake, format="mura", labels=["acl"]))
    assert not ok_bad4 and "label" in reason_bad4.lower()
    # Unknown architecture fails closed.
    ok_unknown, reason_unknown, _ = check_model_dataset_compatibility("mystery_net", ds_cfg)
    assert not ok_unknown and "task family" in reason_unknown

    # Task/architecture pairing is validated.
    assert validate_architecture_task("xray_multiview_cnn", "xray_study_binary")["id"] == "xray_study_binary"
    with pytest.raises(ValueError, match="does not support task"):
        validate_architecture_task("baseline_cnn", "xray_study_binary")
    with pytest.raises(ValueError, match="Unsupported task"):
        validate_architecture_task("xray_multiview_cnn", "mystery_task")
    with pytest.raises(ValueError, match="Unknown model architecture"):
        validate_architecture_task("mystery_net", None)

    # Normalized run configs record the task; bad pairings raise before training.
    knee_run = load_run_config(CONFIGS_DIR / "runs" / "baseline.yaml")
    assert knee_run["task"]["id"] == "knee_mri_multilabel" and knee_run["task"]["labels"] == LABELS
    xray_run = normalize_run_config(_run_raw(xray_fixture["ds_path"]))
    assert xray_run["task"] == {
        "id": "xray_study_binary", "spec_version": "1.0.0", "labels": ["abnormal"], "target_level": "study",
        "modality": "X-ray", "anatomy_region": "upper_extremity",
    }
    assert xray_run["model"]["planes"] == ["frontal"] and xray_run["eval"]["explain"]["enabled"] is False
    bad = _run_raw(xray_fixture["ds_path"])
    bad["task"] = {"id": "knee_mri_multilabel"}
    with pytest.raises(ValueError, match="does not support task"):
        normalize_run_config(bad)
    bad2 = _run_raw(xray_fixture["ds_path"])
    bad2["task"] = {"id": "not_a_task"}
    with pytest.raises(ValueError, match="Unsupported task"):
        normalize_run_config(bad2)
    # build_model also validates task labels.
    with pytest.raises(ValueError, match="labels"):
        build_model({"model": {"architecture": "xray_multiview_cnn", "planes": ["frontal"]}, "task": {"id": "xray_study_binary", "labels": ["abnormal", "acl"]}})


def test_mri_defaults_preserved_and_xray_model_outputs():
    # MRI defaults: three labels, three planes, same as before the task specs.
    cfg = {"model": {"architecture": "baseline_cnn", "planes": ["axial", "coronal", "sagittal"], "width": 4, "embed_dim": 8, "dropout": 0.0}}
    model = build_model(cfg).eval()
    x = torch.rand(2, 3, 4, 1, 16, 16)
    logits = model(x, torch.ones(2, 3, dtype=torch.bool), torch.ones(2, 3, 4, dtype=torch.bool))
    assert tuple(logits.shape) == (2, 3)

    xcfg = {"model": {"architecture": "xray_multiview_cnn", "planes": ["frontal"], "width": 4, "embed_dim": 8, "dropout": 0.0}}
    xmodel = build_model(xcfg).eval()
    views = torch.rand(2, 1, 3, 1, 16, 16)
    pm = torch.ones(2, 1, dtype=torch.bool)
    vm = torch.tensor([[[True, True, False]], [[True, False, False]]])
    logits, details = xmodel(views, pm, vm, return_details=True)
    assert tuple(logits.shape) == (2, 1) and torch.isfinite(logits).all()
    assert details["aggregation"] == "mean" and details["view_weights"] is None
    # Missing views do not change the study score: only masked views contribute.
    views2 = views.clone()
    views2[0, 0, 2] = 99.0  # masked view
    logits2 = xmodel(views2, pm, vm)
    assert torch.allclose(logits, logits2, atol=1e-6)

    # Aggregation variants (attention exposes per-view weights).
    acfg = {"model": {"architecture": "xray_multiview_cnn", "planes": ["frontal"], "width": 4, "embed_dim": 8, "dropout": 0.0, "aggregation": "attention"}}
    amodel = build_model(acfg).eval()
    alogits, adetails = amodel(views, pm, vm, return_details=True)
    assert tuple(alogits.shape) == (2, 1)
    w = adetails["view_weights"]
    assert tuple(w.shape) == (2, 1, 3)
    assert float(w[0, 0, 2]) == pytest.approx(0.0, abs=1e-6)
    assert float(w[0, 0].sum()) == pytest.approx(1.0, abs=1e-5)
    assert float(w[1, 0, 1:].sum()) == pytest.approx(0.0, abs=1e-6)


# --------------------------------------------------------------------------- fixture + adapter
def test_synthetic_xray_fixture_layout_and_adapter_loading(xray_fixture):
    root, prov = xray_fixture["root"], xray_fixture["provenance"]
    assert prov["synthetic"] is True and prov["studies"] == 24 and prov["patients"] == 24
    assert prov["splits"]["train"] == {"studies": 16, "abnormal": 8, "normal": 8}
    assert prov["splits"]["val"] == {"studies": 8, "abnormal": 4, "normal": 4}
    assert prov["multi_view_studies"] == 9
    # Headerless CSVs: first row is data.
    train_lines = (root / "train_labeled_studies.csv").read_text(encoding="utf-8").strip().splitlines()
    valid_lines = (root / "valid_labeled_studies.csv").read_text(encoding="utf-8").strip().splitlines()
    assert len(train_lines) == 16 and len(valid_lines) == 8
    assert train_lines[0].startswith("MURA-v1.1/train/XR_")
    assert all(not line.lower().startswith("study,") for line in train_lines)
    pngs = list((root / "MURA-v1.1").rglob("*.png"))
    assert len(pngs) == 33  # 24 studies + 9 second views
    assert all(p.name not in {"train_labeled_studies.csv"} for p in pngs)

    index = load_mura_index(xray_fixture["ds_cfg"])
    assert index.layout == "official"
    assert len(index.splits["train"]) == 16 and len(index.splits["val"]) == 8
    assert sum(len(s.images) for s in index.all_studies()) == 33
    assert {s.region for s in index.all_studies()} == {"wrist", "hand", "finger"}
    assert index.has_patient_identities is True
    assert sorted(len(s.images) for s in index.all_studies()).count(2) == 9
    prov_dis = (index.provenance or {}).get("disjointness") or {}
    assert prov_dis["disjoint"] is True and "patient_id" in prov_dis["checked"]
    # View order / single-view studies: every study has at least one image, labels are study-level 0/1.
    assert all(s.label in (0, 1) for s in index.all_studies())
    # The MURA adapter works on this synthetic fixture, and the adapter reports radiograph capabilities.
    adapter = dataset_adapter(xray_fixture["ds_cfg"])
    assert adapter.supports_cases and adapter.supports_study_images and not adapter.supports_slice_series
    assert adapter.target_level == "study" and adapter.modality == "X-ray"
    # Generating again without force is idempotent (no overwrite of existing fixture).
    again = generate_xray_fixture(root, n_train=16, n_valid=8, size=32, seed=7)
    assert again["studies"] == 24


def test_xray_dataset_membership_views_and_missing_label_mask(xray_fixture):
    index = load_mura_index(xray_fixture["ds_cfg"])
    pp = {"percentile": [0.5, 99.5], "max_views": 4}
    train_ds = XrayStudyDataset(index, "train", input_size=32, preprocessing=pp, training=True, seed=7)
    val_ds = XrayStudyDataset(index, "val", input_size=32, preprocessing=pp, training=False, seed=7)
    assert len(train_ds) == 16 and len(val_ds) == 8

    # Study membership: one item per study, every labeled study once, all images of a multi-view study stay together.
    train_ids = {train_ds[i]["exam_id"] for i in range(len(train_ds))}
    val_ids = {val_ds[i]["exam_id"] for i in range(len(val_ds))}
    assert len(train_ids) == 16 and len(val_ids) == 8 and not (train_ids & val_ids)
    by_id = {s.study_id: s for s in index.all_studies()}
    multi = [s for s in index.splits["train"] if len(s.images) == 2]
    assert multi, "fixture should contain a multi-view training study"
    item = next(train_ds[i] for i in range(len(train_ds)) if train_ds[i]["exam_id"] == multi[0].study_id)
    assert tuple(item["slices"].shape) == (1, 2, 1, 32, 32)  # max observed views in this split = 2
    assert int(item["slice_mask"].sum()) == 2  # both views of the same study, in one item
    assert float(item["labels"][0]) == float(multi[0].label) and bool(item["label_available"]) is True
    single = next(s for s in index.splits["val"] if len(s.images) == 1)
    s_item = next(val_ds[i] for i in range(len(val_ds)) if val_ds[i]["exam_id"] == single.study_id)
    assert int(s_item["slice_mask"].sum()) == 1 and tuple(s_item["labels"].shape) == (1,)
    # Pixel values are normalized to [0, 1] and masked views stay zero.
    assert float(item["slices"].min()) >= 0.0 and float(item["slices"].max()) <= 1.0
    assert float(s_item["slices"][0, 1].abs().sum()) == 0.0  # padded / masked view of the single-view study
    # View order carries no meaning: shuffling views does not change the model score.
    model = build_model({"model": {"architecture": "xray_multiview_cnn", "planes": ["frontal"], "width": 4, "embed_dim": 8, "dropout": 0.0, "aggregation": "mean"}}).eval()
    batch = collate_exams([item, s_item])
    assert tuple(batch["slices"].shape)[:3] == (2, 1, 2) and tuple(batch["labels"].shape) == (2, 1)
    assert tuple(batch["plane_mask"].shape) == (2, 1) and tuple(batch["slice_mask"].shape) == (2, 1, 2)
    with torch.no_grad():
        logits_a = model(batch["slices"], batch["plane_mask"], batch["slice_mask"])
        # Swap the two valid views of the first item: same study, same score.
        swapped = batch["slices"].clone()
        swapped[0, 0, 0], swapped[0, 0, 1] = batch["slices"][0, 0, 1].clone(), batch["slices"][0, 0, 0].clone()
        logits_b = model(swapped, batch["plane_mask"], batch["slice_mask"])
    assert torch.allclose(logits_a, logits_b, atol=1e-5)

    # Missing label: a dataset without a train label file has studies with unknown labels (never guessed as 0).
    import copy
    import shutil

    unl_root = xray_fixture["base"] / "unlabeled"
    shutil.copytree(xray_fixture["root"], unl_root)
    (unl_root / "train_labeled_studies.csv").unlink()
    raw = yaml.safe_load((CONFIGS_DIR / "xray_demo.yaml").read_text(encoding="utf-8"))
    raw["dataset"]["root"] = str(unl_root)
    unl_cfg = load_dataset_config(raw)
    unl_index = load_mura_index(unl_cfg)
    assert unl_index.labels_available["train"] is False
    assert all(s.label is None for s in unl_index.splits["train"])
    unl_ds = XrayStudyDataset(unl_index, "train", input_size=32, preprocessing=pp, include_unlabeled=True, seed=7)
    assert len(unl_ds) == 16 and bool(unl_ds[0]["label_available"]) is False
    with pytest.raises(DatasetError):
        XrayStudyDataset(unl_index, "train", input_size=32, preprocessing=pp, include_unlabeled=False)

    # Masked loss: unavailable labels contribute nothing; a fully masked batch has zero loss.
    logits = torch.tensor([[0.7], [-1.2], [0.3], [2.0]])
    labels = torch.tensor([[1.0], [0.0], [1.0], [1.0]])
    mask_none = torch.tensor([False, False, False, False])
    loss_none = masked_bce_with_logits(logits, labels, mask_none)
    assert float(loss_none) == 0.0
    full = masked_bce_with_logits(logits, labels, torch.tensor([True, True, True, True]))
    masked_first_two = masked_bce_with_logits(logits, labels, torch.tensor([True, True, False, False]))
    expected = torch.nn.functional.binary_cross_entropy_with_logits(logits[:2], labels[:2])
    assert float(masked_first_two) == pytest.approx(float(expected), abs=1e-6)
    assert float(full) != pytest.approx(float(masked_first_two), abs=1e-4)


# --------------------------------------------------------------------------- real training smoke
def test_xray_training_smoke_checkpoint_reload_and_predict(xray_fixture, trained_xray):
    res, out = trained_xray["result"], trained_xray["out"]
    assert trained_xray["elapsed"] < 90, "the bounded smoke run should stay well under 90 CPU seconds"
    assert res["task"]["id"] == "xray_study_binary" and res["task"]["spec_version"] == "1.0.0"
    assert res["model"]["architecture"] == "xray_multiview_cnn" and res["model"]["num_labels"] == 1
    assert res["model"]["labels"] == ["abnormal"] and res["model"]["params"] > 0
    assert res["dataset"]["id"] == "synthetic-xray" and res["dataset"]["synthetic"] is True
    assert res["preprocessing"]["crop"].startswith("none") and res["preprocessing"]["resize"] == [32, 32]
    assert res["training"]["epochs"] == 2 and 1 <= len(res["history"]) <= 2
    for entry in res["history"]:
        assert np.isfinite(entry["train_loss"]) and np.isfinite(entry["val_loss"])
        assert entry["val_auroc"] is None or 0.0 <= entry["val_auroc"] <= 1.0

    # Evaluation: one output per study, metrics recorded with clear denominators and unit.
    m = res["metrics"]["val"]
    assert m["split"] == "val" and m["labels"] == ["abnormal"] and m["n_exams"] == 8
    assert m["bootstrap"]["unit"] == "study"
    per = m["per_label"]["abnormal"]
    for key in ("auroc", "auprc", "brier", "ece", "thresholds", "operating_points", "calibration", "auroc_ci"):
        assert key in per, key
    assert per["auroc"] is None or 0.0 <= per["auroc"] <= 1.0
    assert res["summary"]["labels"] == ["abnormal"] and res["summary"]["target_level"] == "study"
    assert res["summary"]["n_eval_exams"] == 8 and res["summary"]["per_label_auroc"].keys() == {"abnormal"}
    assert res["summary"]["synthetic"] is True
    assert any("synthetic" in lim.lower() for lim in res["limitations"])
    assert any("not a fracture site" in lim.lower() for lim in res["limitations"])

    # Artifacts and checkpoint round trip.
    for name in ("best.pt", "config.yaml", "history.json", "metrics_val.json", "predictions_val.npz", "run.json"):
        assert (out / name).is_file(), name
    record = json.loads((out / "run.json").read_text(encoding="utf-8"))
    assert record["task"]["id"] == "xray_study_binary" and record["checkpoint"] == "best.pt"
    assert record["summary"]["n_eval_exams"] == 8
    saved = np.load(out / "predictions_val.npz")
    assert saved["probs"].shape == (8, 1) and saved["labels"].shape == (8, 1)
    assert float(saved["probs"].min()) >= 0.0 and float(saved["probs"].max()) <= 1.0

    reloaded = evaluate_xray_checkpoint(out / "best.pt", split="val", device="cpu")
    assert reloaded["bundle"]["class_names"] == ["abnormal"]
    assert reloaded["bundle"]["task"]["id"] == "xray_study_binary"
    assert reloaded["cfg"]["task"]["id"] == "xray_study_binary"
    assert reloaded["probs"].shape == (8, 1)
    assert np.allclose(reloaded["probs"], saved["probs"].astype(np.float64), atol=1e-4)
    assert list(reloaded["exam_ids"]) == list(saved["exam_ids"].tolist())
    # Reloaded model produces one finite logit per study.
    model = reloaded["model"]
    batch = next(iter(__import__("research.training.xray", fromlist=["make_xray_loader"]).make_xray_loader(
        XrayStudyDataset(load_mura_index(xray_fixture["ds_cfg"]), "val", input_size=32, preprocessing={"percentile": [0.5, 99.5]}, seed=7), batch_size=8
    )))
    with torch.no_grad():
        logits = model(batch["slices"], batch["plane_mask"], batch["slice_mask"])
    assert tuple(logits.shape) == (8, 1) and torch.isfinite(logits).all()


def test_wrong_runner_rejected_before_any_training(xray_fixture):
    # The bounded radiograph runner refuses knee MRI configs and a wrong task.
    knee_raw = yaml.safe_load((CONFIGS_DIR / "runs" / "baseline.yaml").read_text(encoding="utf-8"))
    with pytest.raises(ValueError, match="Unsupported task"):
        train_xray_study(knee_raw, device="cpu", out_dir=xray_fixture["base"] / "should_not_exist")
    assert not (xray_fixture["base"] / "should_not_exist").exists()
    bad = _run_raw(xray_fixture["ds_path"])
    bad["model"]["architecture"] = "baseline_cnn"
    with pytest.raises(ValueError, match="does not support task"):
        train_xray_study(bad, device="cpu")
    # The MRI runner refuses the radiograph task before creating an experiment record.
    import research.training.runner as runner_mod

    cfg = normalize_run_config(_run_raw(xray_fixture["ds_path"]))
    before = runner_mod.create_experiment
    called = {"n": 0}

    def _sentinel(*args, **kwargs):  # pragma: no cover - must never run
        called["n"] += 1
        raise AssertionError("an experiment record must not be created for an unsupported task")

    runner_mod.create_experiment = _sentinel
    try:
        with pytest.raises(ValueError, match="Unsupported task"):
            runner_mod.run_training(cfg, origin="test", verbose=False)
    finally:
        runner_mod.create_experiment = before
    assert called["n"] == 0
    # Reloading a checkpoint refuses a task other than xray_study_binary.
    knee_cfg = normalize_run_config({"model": {"architecture": "baseline_cnn", "planes": ["axial"], "width": 4, "embed_dim": 8}, "dataset": {"config": "configs/synthetic_mrnet.yaml"}})
    import torch as _torch
    import research.training.checkpoint as ckpt_mod
    from research.models import build_model as _bm

    tmp_ckpt = xray_fixture["base"] / "knee_fake.pt"
    _torch.save({"format_version": 1, "model_state_dict": _bm(knee_cfg).state_dict(), "config": knee_cfg, "meta": {}, "class_names": LABELS}, tmp_ckpt)
    with pytest.raises(ValueError, match="xray_study_binary"):
        evaluate_xray_checkpoint(tmp_ckpt, split="val")
