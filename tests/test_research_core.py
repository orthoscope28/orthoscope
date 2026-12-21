"""Unit tests for the research core: metrics, preprocessing, models and dataset loading."""
from __future__ import annotations

import json
from pathlib import Path

import numpy as np
import pytest
import torch
import yaml

from research.config import CONFIGS_DIR, load_dataset_config
from research.data.mrnet import MRNetExamDataset, exam_rows, load_dataset_index, summarize_index
from research.data.synthetic import main as synthetic_main
from research.evaluation.metrics import (
    bootstrap_ci,
    calibration_bins,
    evaluate_matrix,
    paired_bootstrap_auroc_diff,
    safe_auroc,
    select_threshold_youden,
)
from research.models.registry import build_model, count_parameters
from research.preprocessing.transforms import (
    PreprocessingError,
    augment_plane,
    normalize_plane,
    preprocess_plane,
    select_slices,
)

LABELS = ["abnormal", "acl", "meniscus"]


# --------------------------------------------------------------------------- metrics
def test_safe_auroc_perfect_and_single_class():
    y = np.array([0, 0, 1, 1])
    p = np.array([0.1, 0.2, 0.8, 0.9])
    assert safe_auroc(y, p) == pytest.approx(1.0)
    assert safe_auroc(np.array([1, 1, 1]), np.array([0.2, 0.5, 0.9])) is None


def test_select_threshold_youden_separable():
    y = np.array([0, 0, 0, 1, 1, 1])
    p = np.array([0.05, 0.1, 0.2, 0.7, 0.8, 0.95])
    sel = select_threshold_youden(y, p)
    assert sel["criterion"] == "youden_j"
    assert 0.2 <= sel["value"] <= 0.7
    assert sel["youden_j"] == pytest.approx(1.0)
    single = select_threshold_youden(np.zeros(4, dtype=int), np.array([0.1, 0.2, 0.3, 0.4]))
    assert single["value"] == 0.5


def test_calibration_bins_perfect_predictions():
    y = np.array([0, 0, 1, 1, 1, 1, 0, 0])
    p = y.astype(float)
    cal = calibration_bins(y, p)
    assert cal["ece"] == pytest.approx(0.0)
    assert cal["mce"] == pytest.approx(0.0)
    assert sum(b["count"] for b in cal["bins"]) == len(y)


def test_bootstrap_ci_is_deterministic_and_bounded():
    rng = np.random.default_rng(0)
    y = np.array([0, 1] * 12)
    p = np.clip(0.5 + 0.3 * (y - 0.5) + rng.normal(0, 0.15, 24), 0.01, 0.99)
    a = bootstrap_ci(y, p, threshold=0.5, n_boot=60, seed=7)
    b = bootstrap_ci(y, p, threshold=0.5, n_boot=60, seed=7)
    assert a == b
    lo, hi = a["ci"]["auroc"]
    assert 0.0 <= lo <= hi <= 1.0
    assert a["n_valid"] <= 60


def test_evaluate_matrix_structure():
    rng = np.random.default_rng(1)
    n = 20
    y_true = np.stack([rng.integers(0, 2, n) for _ in LABELS], axis=1)
    y_true[0] = [1, 1, 0]
    y_true[1] = [0, 0, 1]
    y_prob = np.clip(0.5 * y_true + 0.2 + rng.normal(0, 0.1, (n, 3)), 0.01, 0.99)
    out = evaluate_matrix(y_true, y_prob, LABELS, {"abnormal": 0.4, "acl": 0.45, "meniscus": 0.5}, n_boot=50, seed=3, tuned_on="val")
    assert out["labels"] == LABELS
    assert out["n_exams"] == n
    assert set(out["per_label"]) == set(LABELS)
    for label in LABELS:
        entry = out["per_label"][label]
        assert entry["n"] == n
        assert entry["thresholds"] == {"tuned": entry["thresholds"]["tuned"], "default": 0.5}
        assert "tuned" in entry["operating_points"] and "default" in entry["operating_points"]
        conf = entry["operating_points"]["tuned"]["confusion"]
        assert sum(conf.values()) == n
        assert "bins" in entry["calibration"]
        assert isinstance(entry["roc"]["fpr"], list) and isinstance(entry["pr"]["recall"], list)
        assert entry["auroc"] is None or 0.0 <= entry["auroc"] <= 1.0
    for key in ("auroc", "auprc", "brier", "ece", "f1", "balanced_accuracy"):
        assert key in out["macro"]
    assert out["thresholds"]["acl"]["tuned"] == 0.45
    assert out["bootstrap"]["unit"] == "examination"
    assert isinstance(out["warnings"], list)


def test_paired_bootstrap_identical_models():
    y = np.array([0, 1, 0, 1, 1, 0, 1, 0, 0, 1, 1, 0])
    p = np.array([0.1, 0.8, 0.3, 0.6, 0.7, 0.2, 0.9, 0.4, 0.35, 0.75, 0.65, 0.15])
    res = paired_bootstrap_auroc_diff(y, p, p, n_boot=50, seed=5)
    assert res is not None
    assert res["diff"] == pytest.approx(0.0)
    assert res["p_value"] == pytest.approx(1.0)
    assert res["ci"] == [0.0, 0.0]


# --------------------------------------------------------------------------- preprocessing
def test_preprocess_plane_shape_and_range():
    rng = np.random.default_rng(2)
    arr = rng.normal(0.5, 0.2, (12, 24, 24)).astype(np.float32)
    cfg = {"intensity": "percentile", "percentile": [0.5, 99.5], "max_slices": 5}
    t = preprocess_plane(arr, cfg, input_size=16)
    assert tuple(t.shape) == (5, 1, 16, 16)
    assert t.dtype == torch.float32
    assert float(t.min()) >= 0.0 and float(t.max()) <= 1.0
    assert torch.isfinite(t).all()


def test_select_slices_keeps_endpoints_and_cap():
    arr = np.arange(10 * 2 * 2).reshape(10, 2, 2)
    sel = select_slices(arr, 4)
    assert sel.shape[0] == 4
    assert np.array_equal(sel[0], arr[0]) and np.array_equal(sel[-1], arr[-1])
    assert select_slices(arr, None).shape[0] == 10
    assert select_slices(arr, 50).shape[0] == 10


def test_normalize_plane_rejects_non_finite_and_unknown_mode():
    arr = np.zeros((3, 4, 4), dtype=np.float32)
    arr[0, 0, 0] = np.nan
    with pytest.raises(PreprocessingError):
        normalize_plane(arr)
    with pytest.raises(PreprocessingError):
        normalize_plane(np.zeros((3, 4, 4), dtype=np.float32), mode="does-not-exist")


def test_augment_plane_deterministic_and_disabled():
    t = torch.rand(4, 1, 16, 16)
    aug = {"enabled": True, "rotation_deg": 8.0, "translate_frac": 0.05, "noise_std": 0.02}
    g1 = torch.Generator().manual_seed(123)
    g2 = torch.Generator().manual_seed(123)
    a = augment_plane(t.clone(), aug, g1)
    b = augment_plane(t.clone(), aug, g2)
    assert torch.allclose(a, b)
    assert tuple(a.shape) == tuple(t.shape)
    assert float(a.min()) >= 0.0 and float(a.max()) <= 1.0
    same = augment_plane(t, {"enabled": False}, g1)
    assert torch.equal(same, t)


# --------------------------------------------------------------------------- models
MODEL_CASES = [
    ({"architecture": "baseline_cnn", "aggregation": "mean"}, ["axial", "coronal", "sagittal"]),
    ({"architecture": "baseline_cnn", "aggregation": "max"}, ["axial", "coronal", "sagittal"]),
    ({"architecture": "mrnet_style", "aggregation": "max", "fusion": "concat"}, ["axial", "coronal", "sagittal"]),
    ({"architecture": "attention_resnet", "aggregation": "attention", "fusion": "mean"}, ["axial", "coronal", "sagittal"]),
    ({"architecture": "attention_resnet", "aggregation": "mean", "fusion": "mean"}, ["axial", "coronal", "sagittal"]),
    ({"architecture": "attention_resnet", "aggregation": "attention", "fusion": "concat"}, ["axial", "coronal", "sagittal"]),
    ({"architecture": "attention_resnet", "aggregation": "attention", "fusion": "attention"}, ["axial", "coronal", "sagittal"]),
    ({"architecture": "baseline_cnn", "aggregation": "mean"}, ["sagittal"]),
]


@pytest.mark.parametrize("model_spec,planes", MODEL_CASES)
def test_model_forward_with_masks_and_missing_plane(model_spec, planes):
    torch.manual_seed(0)
    m_cfg = {"planes": planes, "width": 4, "embed_dim": 8, "dropout": 0.0, "input_size": 32, "attention_dim": 8, **model_spec}
    cfg = {"model": m_cfg}
    model = build_model(cfg).eval()
    assert count_parameters(model) > 0
    b, p, s, size = 2, len(planes), 4, 32
    slices = torch.rand(b, p, s, 1, size, size)
    plane_mask = torch.ones(b, p, dtype=torch.bool)
    plane_mask[1, 0] = False
    slice_mask = torch.ones(b, p, s, dtype=torch.bool)
    slice_mask[0, 0, 3] = False
    row = 1 if p > 1 else 0
    if p > 1:
        slice_mask[1, 1, :2] = False
    logits, details = model(slices, plane_mask, slice_mask, return_details=True)
    assert tuple(logits.shape) == (b, 3)
    assert torch.isfinite(logits).all()
    weights = details["slice_weights"]
    if model_spec["aggregation"] == "attention":
        assert weights is not None and tuple(weights.shape) == (b, p, s)
        weights = weights.detach()
        # masked plane contributes zero weight; valid slices within an available plane sum to one
        assert torch.allclose(weights[1, 0], torch.zeros(s), atol=1e-6)
        assert float(weights[0, 0, 3]) == pytest.approx(0.0, abs=1e-6)
        if p > 1:
            assert float(weights[1, 1].sum()) == pytest.approx(1.0, abs=1e-5)
            assert float(weights[1, 1, :2].sum()) == pytest.approx(0.0, abs=1e-6)
        assert float(weights[1, row].sum()) == pytest.approx(1.0, abs=1e-5)
    else:
        assert weights is None
    assert details["aggregation"] == model_spec["aggregation"]


def test_attention_weights_invariant_to_slice_permutation():
    torch.manual_seed(1)
    m_cfg = {"planes": ["sagittal"], "width": 4, "embed_dim": 8, "dropout": 0.0, "input_size": 32, "attention_dim": 8,
             "architecture": "attention_resnet", "aggregation": "attention", "fusion": "mean"}
    model = build_model({"model": m_cfg}).eval()
    slices = torch.rand(1, 1, 5, 1, 32, 32)
    plane_mask = torch.ones(1, 1, dtype=torch.bool)
    slice_mask = torch.ones(1, 1, 5, dtype=torch.bool)
    logits_a, _ = model(slices, plane_mask, slice_mask, return_details=True)
    perm = torch.tensor([4, 2, 0, 3, 1])
    logits_b, _ = model(slices[:, :, perm], plane_mask, slice_mask, return_details=True)
    assert torch.allclose(logits_a, logits_b, atol=1e-5)


# --------------------------------------------------------------------------- dataset
def test_dataset_index_and_summary(tiny_configs):
    cfg = load_dataset_config(tiny_configs.public)
    index = load_dataset_index(cfg, full_integrity=False)
    assert len(index.splits["train"]) == 10
    assert len(index.splits["val"]) == 6
    assert len(index.splits["test"]) == 6
    assert index.synthetic is True
    summary = summarize_index(index)
    assert summary["total_exams"] == 22
    # missing planes are reported as missing files; no file is malformed
    assert summary["integrity"]["files_malformed"] == 0
    assert summary["integrity"]["files_ok"] + summary["integrity"]["files_missing"] == 22 * 3
    assert summary["exams_missing_plane"] == summary["integrity"]["files_missing"]
    assert summary["disjointness"]["disjoint"] is True
    for name, info in summary["splits"].items():
        assert info["n_labeled"] == info["n_exams"], name
        assert info["labels_available"] is True
        assert sum(c["positive"] for c in info["label_counts"].values()) >= 0
    rows = exam_rows(index)
    assert len(rows) == 22
    assert {"exam_id", "split", "labels", "planes", "missing_planes", "status"} <= set(rows[0])


def test_exam_dataset_item_and_missing_plane(tiny_configs, tiny_index):
    index = tiny_index.index
    ds = MRNetExamDataset(index, "test", planes=["axial", "coronal", "sagittal"], preprocessing={"intensity": "percentile", "max_slices": 4, "augment": {"enabled": False}}, input_size=16)
    item = ds[0]
    assert set(item) == {"exam_id", "exam_key", "slices", "labels", "label_available"}
    assert item["label_available"] is True
    assert len(item["slices"]) == 3
    for t in item["slices"]:
        if t is not None:
            assert t.dim() == 4 and t.shape[0] <= 4 and t.shape[-2:] == (16, 16)
            assert float(t.min()) >= 0.0 and float(t.max()) <= 1.0
    # at least one exam in the tiny fixture is missing a plane; masked planes must be None
    missing_exams = [i for i, e in enumerate(ds.exams) if e.missing_planes]
    assert missing_exams, "tiny fixture should contain at least one exam with a missing plane"
    idx = missing_exams[0]
    missing_plane = ds.exams[idx].missing_planes[0]
    plane_pos = ["axial", "coronal", "sagittal"].index(missing_plane)
    assert ds[idx]["slices"][plane_pos] is None
    # index lookup round-trip
    exam = ds.exams[0]
    assert index.find("test", exam.exam_id) is not None
    assert index.find("test", "no-such-exam") is None


# --------------------------------------------------------------------------- synthetic CLI and MRNet label layouts
def test_synthetic_cli_with_config(tmp_path, tiny_configs):
    src = yaml.safe_load(Path(tiny_configs.public).read_text(encoding="utf-8"))
    out = tmp_path / "cli_data" / "mrnet_synthetic"
    src["dataset"]["root"] = str(out)
    src["dataset"]["id"] = "cli-synth"
    cfg_path = tmp_path / "cli_synth.yaml"
    cfg_path.write_text(yaml.safe_dump(src, sort_keys=False), encoding="utf-8")

    rc = synthetic_main(["--config", str(cfg_path), "--train", "5", "--val", "3", "--test", "3", "--slices", "8", "--size", "24", "--seed", "5", "--force"])
    assert rc == 0
    prov = json.loads((out / "PROVENANCE.json").read_text(encoding="utf-8"))
    assert prov["synthetic"] is True and prov["dataset_id"] == "cli-synth"
    for split_file in ("train-labels.csv", "valid-labels.csv", "test-labels.csv"):
        assert (out / split_file).is_file(), split_file
    # the generated fixture loads through the normal dataset loader
    index = load_dataset_index(load_dataset_config(cfg_path), full_integrity=False)
    assert len(index.splits["train"]) == 5 and len(index.splits["val"]) == 3 and len(index.splits["test"]) == 3
    assert index.labels_available == {"train": True, "val": True, "test": True}


def test_synthetic_cli_refuses_restricted_config(tmp_path, capsys):
    from research.config import REPO_ROOT

    restricted_cfg = yaml.safe_load((CONFIGS_DIR / "mrnet.yaml").read_text(encoding="utf-8"))
    assert restricted_cfg["dataset"]["synthetic"] is False
    target_root = Path(restricted_cfg["dataset"]["root"])
    if not target_root.is_absolute():
        target_root = REPO_ROOT / target_root
    existed = target_root.exists()
    rc = synthetic_main(["--config", str(CONFIGS_DIR / "mrnet.yaml")])
    assert rc == 2
    err = capsys.readouterr().err
    assert "Refusing" in err and "mrnet" in err
    if not existed:
        assert not target_root.exists()


def _write_mrnet_planes(root, split_dir: str, exam: str, *, seed: int) -> None:
    rng = np.random.default_rng(seed)
    for plane in ("axial", "coronal", "sagittal"):
        pdir = root / split_dir / plane
        pdir.mkdir(parents=True, exist_ok=True)
        np.save(pdir / f"{exam}.npy", rng.normal(0.5, 0.2, size=(4, 20, 20)).astype(np.float32))


def _write_mrnet_layout_config(tmp_path, root):
    cfg = {
        "dataset": {
            "id": "mrnet-layout-fixture",
            "name": "MRNet layout fixture",
            "version": "0.1.0",
            "format": "mrnet",
            "root": str(root),
            "anatomy": "knee",
            "modality": "MRI",
            "planes": ["axial", "coronal", "sagittal"],
            "labels": LABELS,
            "splits": {"train": "train", "val": "valid", "test": "test"},
            "label_file": "{split}-labels.csv",
            "strict_splits": True,
            "require_complete_planes": False,
            "synthetic": True,
            "public_demo": False,
            "description": "Layout fixture with no test directory.",
            "notes": "",
            "license": {"name": "fixture", "redistribution": "allowed"},
            "source": {"name": "fixture"},
            "reference_metrics": {},
        }
    }
    path = tmp_path / "mrnet_layout.yaml"
    path.write_text(yaml.safe_dump(cfg, sort_keys=False), encoding="utf-8")
    return path


def test_mrnet_official_per_condition_label_files(tmp_path):
    root = tmp_path / "mrnet_data"
    _write_mrnet_planes(root, "train", "0001", seed=1)
    _write_mrnet_planes(root, "train", "0002", seed=2)
    _write_mrnet_planes(root, "valid", "0003", seed=3)
    # official per-condition CSVs: exam id, 0/1, no header (one header row is tolerated here on purpose)
    (root / "train-abnormal.csv").write_text("0001,1\n0002,0\n", encoding="utf-8")
    (root / "train-acl.csv").write_text("Case,ACL\n0001,1\n0002,0\n", encoding="utf-8")
    (root / "train-meniscus.csv").write_text("0001,0\n0002,1\n", encoding="utf-8")
    (root / "valid-abnormal.csv").write_text("0003,1\n", encoding="utf-8")
    (root / "valid-acl.csv").write_text("0003,0\n", encoding="utf-8")
    (root / "valid-meniscus.csv").write_text("0003,1\n", encoding="utf-8")

    index = load_dataset_index(load_dataset_config(_write_mrnet_layout_config(tmp_path, root)), full_integrity=False)
    summary = summarize_index(index)
    assert index.labels_available["train"] is True and index.labels_available["val"] is True
    assert summary["splits"]["train"]["n_exams"] == 2 and summary["splits"]["val"]["n_exams"] == 1
    assert summary["splits"]["train"]["n_labeled"] == 2 and summary["splits"]["val"]["n_labeled"] == 1
    exam1, exam2, exam3 = index.find("train", "0001"), index.find("train", "0002"), index.find("val", "0003")
    assert exam1 is not None and exam1.label_vector(LABELS) == [1, 1, 0]
    assert exam2 is not None and exam2.label_vector(LABELS) == [0, 0, 1]
    assert exam3 is not None and exam3.label_vector(LABELS) == [1, 0, 1]
    # the official archive has no test directory and no test labels: that is a warning, not an error
    assert index.splits["test"] == [] and index.labels_available["test"] is False
    codes = [(i["severity"], i["code"], i.get("split")) for i in index.issues]
    assert ("warning", "missing_split_dir", "test") in codes
    assert [i for i in index.issues if i["severity"] == "error"] == []
    assert summary["disjointness"]["disjoint"] is True


def test_combined_label_file_with_case_header_and_per_condition_fallback(tmp_path):
    root = tmp_path / "mrnet_data"
    _write_mrnet_planes(root, "train", "0001", seed=1)
    _write_mrnet_planes(root, "train", "0002", seed=2)
    _write_mrnet_planes(root, "valid", "0003", seed=3)
    # combined CSV with the official "Case" column name and mixed-case label headers takes precedence
    (root / "train-labels.csv").write_text("Case,Abnormal,ACL,Meniscus\n0001,1,1,0\n0002,0,0,1\n", encoding="utf-8")
    (root / "valid-labels.csv").write_text("Case,Abnormal,ACL,Meniscus\n0003,1,0,1\n", encoding="utf-8")
    # per-condition files that contradict the combined file must be ignored while the combined file exists
    (root / "train-abnormal.csv").write_text("0001,0\n0002,1\n", encoding="utf-8")
    index = load_dataset_index(load_dataset_config(_write_mrnet_layout_config(tmp_path, root)), full_integrity=False)
    exam1, exam2 = index.find("train", "0001"), index.find("train", "0002")
    assert exam1 is not None and exam1.label_vector(LABELS) == [1, 1, 0]
    assert exam2 is not None and exam2.label_vector(LABELS) == [0, 0, 1]
    assert [i for i in index.issues if i["severity"] == "error"] == []


def test_incomplete_per_condition_label_files_report_error(tmp_path):
    root = tmp_path / "mrnet_data"
    _write_mrnet_planes(root, "train", "0001", seed=1)
    (root / "train-abnormal.csv").write_text("0001,1\n", encoding="utf-8")
    index = load_dataset_index(load_dataset_config(_write_mrnet_layout_config(tmp_path, root)), full_integrity=False)
    assert index.labels_available["train"] is False
    assert any(i["severity"] == "error" and i["code"] == "label_files_incomplete" and i.get("split") == "train" for i in index.issues)
