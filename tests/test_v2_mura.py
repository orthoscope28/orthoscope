"""v2 tests: MURA adapter (official layout, header variants, errors)."""
from __future__ import annotations

import copy
from pathlib import Path

import pytest
from PIL import Image

from research.config import CONFIGS_DIR, load_dataset_config
from research.data.mrnet import DatasetError
from research.data.mura import (
    MURA_REGIONS,
    MuraImageDataset,
    _norm_study,
    load_mura_index,
    mura_exam_rows,
    summarize_mura_index,
)
from research.datasets_registry import load_registry, validate_registry
from research.tasks import MODEL_FAMILIES, check_model_dataset_compatibility


def _png(path: Path, size: tuple[int, int] = (24, 20)) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    Image.new("L", size, color=128).save(path)


def _mura_config(root: Path, **overrides) -> dict:
    cfg = load_dataset_config(CONFIGS_DIR / "mura.yaml")
    cfg = copy.deepcopy(cfg)
    cfg["root"] = str(root)
    cfg.update(overrides)
    return cfg


@pytest.fixture()
def mura_root(tmp_path) -> Path:
    root = tmp_path / "mura"
    _png(root / "train" / "study00001_shoulder" / "image00001.png")
    _png(root / "train" / "study00001_shoulder" / "image00002.png")
    _png(root / "train" / "study00002_wrist" / "image00001.png")
    _png(root / "train" / "study00005_finger" / "image00001.png")  # intentionally unlabeled -> skipped
    _png(root / "valid" / "study00003_elbow" / "image00001.png")
    _png(root / "valid" / "study00004_hand" / "image00001.png")
    (root / "train_labeled_studies.csv").write_text(
        "study,label\nstudy00001_shoulder,1\nstudy00002_wrist,0\n", encoding="utf-8"
    )
    # Official-style Image Path rows and a text label (positive/negative) are tolerated.
    (root / "valid_labeled_studies.csv").write_text(
        "Image Path,label\nvalid/study00003_elbow/image00001.png,negative\nstudy00004_hand,positive\n", encoding="utf-8"
    )
    return root


def test_norm_study_variants():
    assert _norm_study("study00001_shoulder") == "1_shoulder"
    assert _norm_study("MURA-TRAIN-00001_shoulder") == "1_shoulder"
    assert _norm_study("train/study00001_shoulder/image00001.png") == "1_shoulder"
    assert _norm_study("valid/study00004_hand/") == "4_hand"
    assert set(MURA_REGIONS) == {"shoulder", "humerus", "elbow", "forearm", "wrist", "hand", "finger"}


def test_mura_index_and_summary(mura_root):
    cfg = _mura_config(mura_root)
    index = load_mura_index(cfg)
    assert index.id == "mura" and index.synthetic is False and index.public_demo is False
    assert len(index.splits["train"]) == 2 and len(index.splits["val"]) == 2
    by_id = {s.study_id: s for s in index.all_studies()}
    assert by_id["study00001_shoulder"].label == 1 and by_id["study00001_shoulder"].region == "shoulder"
    assert len(by_id["study00001_shoulder"].images) == 2  # study label applies to every image of the study
    assert by_id["study00002_wrist"].label == 0 and by_id["study00002_wrist"].region == "wrist"
    assert by_id["study00003_elbow"].label == 0  # label given as negative with an Image Path row
    assert by_id["study00004_hand"].label == 1 and by_id["study00004_hand"].region == "hand"
    assert any(i["code"] == "unlabeled_study" for i in index.issues)

    summary = summarize_mura_index(index)
    assert summary["dataset_id"] == "mura" and summary["format"] == "mura"
    assert summary["modality"] == "X-ray" and summary["anatomy"] == "upper_extremity"
    assert summary["total_exams"] == 4
    assert summary["overall_label_counts"]["abnormal"] == {"positive": 2, "negative": 2, "n": 4, "prevalence": 0.5}
    assert summary["integrity"]["files_ok"] == 5 and summary["integrity"]["files_malformed"] == 0
    assert summary["image_counts"]["total"] == 5
    assert summary["region_counts"] == {"shoulder": 1, "wrist": 1, "elbow": 1, "hand": 1}
    assert summary["disjointness"]["disjoint"] is True
    assert summary["splits"]["train"]["n_labeled"] == 2 and summary["splits"]["val"]["n_labeled"] == 2
    assert summary["license"]["redistribution"].startswith("Not permitted")

    rows = mura_exam_rows(index)
    assert len(rows) == 4
    assert {r["region"] for r in rows} == {"shoulder", "wrist", "elbow", "hand"}
    assert rows[0]["labels"] == {"abnormal": 1} and rows[0]["n_images"] in (1, 2)


def test_mura_errors(tmp_path):
    # Missing root.
    with pytest.raises(DatasetError):
        load_mura_index(_mura_config(tmp_path / "does_not_exist"))

    # Missing label file.
    root = tmp_path / "nolabels"
    _png(root / "train" / "study00001_shoulder" / "image00001.png")
    _png(root / "valid" / "study00002_wrist" / "image00001.png")
    index = load_mura_index(_mura_config(root))
    assert index.labels_available["train"] is False
    assert any(i["code"] == "label_file_missing" for i in index.issues)
    # Studies are indexed without labels (label None) and reported as unlabeled, never silently treated as labeled.
    assert [s.label for s in index.splits["train"]] == [None]
    assert summarize_mura_index(index)["splits"]["train"]["n_labeled"] == 0

    # Study-level split overlap is refused (leakage guard).
    root2 = tmp_path / "overlap"
    _png(root2 / "train" / "study00009_hand" / "image00001.png")
    _png(root2 / "valid" / "study00009_hand" / "image00001.png")
    (root2 / "train_labeled_studies.csv").write_text("study,label\nstudy00009_hand,1\n", encoding="utf-8")
    (root2 / "valid_labeled_studies.csv").write_text("study,label\nstudy00009_hand,0\n", encoding="utf-8")
    with pytest.raises(DatasetError, match="overlap"):
        load_mura_index(_mura_config(root2))

    # Invalid label value is reported and skipped.
    root3 = tmp_path / "badlabel"
    _png(root3 / "train" / "study00001_shoulder" / "image00001.png")
    _png(root3 / "train" / "study00002_shoulder" / "image00001.png")
    _png(root3 / "valid" / "study00003_hand" / "image00001.png")
    (root3 / "train_labeled_studies.csv").write_text("study,label\nstudy00001_shoulder,7\nstudy00002_shoulder,1\n", encoding="utf-8")
    (root3 / "valid_labeled_studies.csv").write_text("study,label\nstudy00003_hand,0\n", encoding="utf-8")
    idx3 = load_mura_index(_mura_config(root3))
    assert any(i["code"] == "invalid_label_row" for i in idx3.issues)
    assert [s.study_id for s in idx3.splits["train"]] == ["study00002_shoulder"]


def test_mura_image_dataset_and_registry_entry(mura_root):
    index = load_mura_index(_mura_config(mura_root))
    ds = MuraImageDataset(index, "train", input_size=16)
    # study00001 has two images, study00002 one image.
    assert len(ds) == 3
    item = ds[0]
    assert tuple(item["image"].shape) == (1, 16, 16)
    assert float(item["image"].max()) <= 1.0 and float(item["image"].min()) >= 0.0
    assert item["label"] in (0.0, 1.0) and item["study_id"]

    reg = load_registry()
    assert validate_registry(reg) == []
    entries = {d["id"]: d for d in reg["datasets"]}
    assert set(entries) == {"synthetic_mrnet", "mrnet", "mura", "fracatlas", "verse", "ribfrac", "grazpedwri_dx", "totalsegmentator"}
    mura = entries["mura"]
    assert mura["adapter"] == "research/data/mura.py"
    assert mura["modality"] == "X-ray" and mura["public_demo_eligible"] is False
    assert "shoulder" in mura["anatomy_labels"] or "shoulder" in mura["anatomy_regions"]
    # Only knee MRI configs are compatible with the current knee models.
    knee_cfg = load_dataset_config(CONFIGS_DIR / "synthetic_mrnet.yaml")
    ok, reason, _ = check_model_dataset_compatibility("baseline_cnn", knee_cfg)
    assert ok and reason is None
    cfg = _mura_config(mura_root)
    ok, reason, details = check_model_dataset_compatibility("baseline_cnn", cfg)
    assert not ok and "modality" in reason.lower()
    assert details["dataset_modality"] == "X-ray"
    assert MODEL_FAMILIES["knee_mri_multilabel"]["modality"] == "MRI"
