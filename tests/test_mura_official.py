"""Regression tests for the official MURA-v1.1 nested, headerless layout.

All identifiers are fictional and all pixels are generated PNGs. No patient
data and no network access are involved.
"""
from __future__ import annotations

import copy
from pathlib import Path

import pytest
from PIL import Image

from research.config import CONFIGS_DIR, load_dataset_config
from research.data.adapters import dataset_adapter
from research.data.mrnet import DatasetError
from research.data.mura import load_mura_index, mura_exam_rows, parse_study_reference, summarize_mura_index


def _png(path: Path, value: int = 120, size: tuple[int, int] = (24, 20)) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    Image.new("L", size, color=value).save(path)


def _cfg(root: Path, **overrides) -> dict:
    cfg = copy.deepcopy(load_dataset_config(CONFIGS_DIR / "mura.yaml"))
    cfg["root"] = str(root)
    cfg.update(overrides)
    return cfg


def _official_fixture(root: Path) -> Path:
    """The acceptance fixture from the brief: 3 studies, 4 images, 2 regions."""
    base = root / "MURA-v1.1"
    _png(base / "train" / "XR_WRIST" / "patient00001" / "study1_positive" / "image00001.png", 100)
    _png(base / "train" / "XR_WRIST" / "patient00001" / "study1_positive" / "image00002.png", 140)
    _png(base / "train" / "XR_WRIST" / "patient00002" / "study1_positive" / "image00001.png", 80)
    _png(base / "valid" / "XR_FINGER" / "patient00003" / "study1_negative" / "image00001.png", 160)
    (root / "train_labeled_studies.csv").write_text(
        "MURA-v1.1/train/XR_WRIST/patient00001/study1_positive/,1\n"
        "MURA-v1.1/train/XR_WRIST/patient00002/study1_positive/,1\n",
        encoding="utf-8",
    )
    (root / "valid_labeled_studies.csv").write_text(
        "MURA-v1.1/valid/XR_FINGER/patient00003/study1_negative/,0\n",
        encoding="utf-8",
    )
    return root


# --------------------------------------------------------------------------- acceptance
def test_official_nested_headerless_fixture(tmp_path):
    root = _official_fixture(tmp_path / "mura")
    index = load_mura_index(_cfg(root))
    assert index.layout == "official"

    train = index.splits["train"]
    val = index.splits["val"]
    assert len(train) == 2 and len(val) == 1
    assert len(index.all_studies()) == 3

    studies = {s.study_id: s for s in index.all_studies()}
    # Two different IDs for the two study1_positive folders (patient + region + study number).
    assert "XR_WRIST/patient00001/study1_positive" in studies
    assert "XR_WRIST/patient00002/study1_positive" in studies
    assert studies["XR_WRIST/patient00001/study1_positive"].study_key != studies["XR_WRIST/patient00002/study1_positive"].study_key
    assert len(studies["XR_WRIST/patient00001/study1_positive"].images) == 2
    assert studies["XR_WRIST/patient00001/study1_positive"].label == 1
    assert studies["XR_WRIST/patient00003/study1_negative".replace("XR_WRIST", "XR_FINGER")].label == 0
    assert studies["XR_WRIST/patient00001/study1_positive"].region == "wrist"
    assert studies["XR_FINGER/patient00003/study1_negative"].region == "finger"

    # First CSV row is data, never a header: 2 train rows retained.
    assert all(s.label == 1 for s in train)
    assert [s.region for s in train] == ["wrist", "wrist"]

    total_images = sum(len(s.images) for s in index.all_studies())
    assert total_images == 4
    assert index.has_patient_identities is True

    summary = summarize_mura_index(index)
    assert summary["format"] == "mura" and summary["layout"] == "official"
    assert summary["total_exams"] == 3
    assert summary["image_counts"]["total"] == 4
    assert summary["splits"]["train"]["n_labeled"] == 2 and summary["splits"]["val"]["n_labeled"] == 1
    assert summary["splits"]["train"]["label_counts"]["abnormal"] == {"positive": 2, "negative": 0, "n": 2, "prevalence": 1.0}
    assert summary["splits"]["val"]["label_counts"]["abnormal"] == {"positive": 0, "negative": 1, "n": 1, "prevalence": 0.0}
    assert summary["region_counts"] == {"wrist": 2, "finger": 1}
    assert summary["overall_label_counts"]["abnormal"] == {"positive": 2, "negative": 1, "n": 3, "prevalence": 0.6667}
    assert summary["integrity"]["files_ok"] == 4 and summary["integrity"]["files_missing"] == 0
    assert summary["disjointness"]["disjoint"] is True
    assert summary["disjointness"]["patient_check_available"] is True
    assert "patient_id" in summary["disjointness"]["checked"]
    assert summary["issue_counts"]["error"] == 0

    rows = mura_exam_rows(index)
    assert len(rows) == 3
    assert all(r["patient_id"] is None for r in rows)  # raw patient folder names stay internal
    assert {r["region"] for r in rows} == {"wrist", "finger"}


def test_official_root_variants_and_backslashes(tmp_path):
    # Root can be the MURA-v1.1 folder itself, with CSVs inside it.
    root = _official_fixture(tmp_path / "outer")
    direct = root / "MURA-v1.1"
    (direct / "train_labeled_studies.csv").write_text(
        "MURA-v1.1\\train\\XR_WRIST\\patient00001\\study1_positive\\,1\n\nMURA-v1.1\\train\\XR_WRIST\\patient00002\\study1_positive\\,1\n",
        encoding="utf-8",
    )
    (direct / "valid_labeled_studies.csv").write_text(
        "MURA-v1.1/valid/XR_FINGER/patient00003/study1_negative/,0\n",
        encoding="utf-8",
    )
    for r in (direct, root):
        index = load_mura_index(_cfg(r))
        assert len(index.splits["train"]) == 2 and len(index.splits["val"]) == 1
        assert sum(len(s.images) for s in index.all_studies()) == 4
        s = summarize_mura_index(index)
        assert s["issue_counts"]["error"] == 0 and s["region_counts"] == {"wrist": 2, "finger": 1}

    # Optional version prefix omitted; CSVs sit at the root next to train/valid.
    root2 = tmp_path / "noprefix"
    _png(root2 / "train" / "XR_WRIST" / "patient00001" / "study1_positive" / "image00001.png")
    _png(root2 / "train" / "XR_WRIST" / "patient00002" / "study1_positive" / "image00001.png")
    _png(root2 / "valid" / "XR_FINGER" / "patient00003" / "study1_negative" / "image00001.png")
    (root2 / "train_labeled_studies.csv").write_text("train/XR_WRIST/patient00001/study1_positive/,1\ntrain/XR_WRIST/patient00002/study1_positive/,1\n", encoding="utf-8")
    (root2 / "valid_labeled_studies.csv").write_text("valid/XR_FINGER/patient00003/study1_negative/,0\n", encoding="utf-8")
    idx2 = load_mura_index(_cfg(root2))
    assert len(idx2.all_studies()) == 3 and summarize_mura_index(idx2)["issue_counts"]["error"] == 0


# --------------------------------------------------------------------------- error handling
def test_duplicate_patient_across_splits_even_with_different_region_or_study(tmp_path):
    root = tmp_path / "mura"
    _png(root / "MURA-v1.1" / "train" / "XR_WRIST" / "patient00007" / "study1_positive" / "image00001.png")
    _png(root / "MURA-v1.1" / "valid" / "XR_ELBOW" / "patient00007" / "study2_negative" / "image00001.png")
    (root / "train_labeled_studies.csv").write_text("MURA-v1.1/train/XR_WRIST/patient00007/study1_positive/,1\n", encoding="utf-8")
    (root / "valid_labeled_studies.csv").write_text("MURA-v1.1/valid/XR_ELBOW/patient00007/study2_negative/,0\n", encoding="utf-8")
    with pytest.raises(DatasetError, match="patient overlap"):
        load_mura_index(_cfg(root))
    # Non-strict mode records the overlap instead of raising.
    idx = load_mura_index(_cfg(root, strict_splits=False))
    s = summarize_mura_index(idx)
    assert s["disjointness"]["disjoint"] is False
    assert s["disjointness"]["patient_id_overlaps"] == [{"splits": ["train", "val"], "patient_count": 1}]
    assert any(i["code"] == "patient_overlap" for i in idx.issues)
    # The same patient with two studies inside ONE split is allowed (no leakage).
    root_ok = tmp_path / "same_split"
    _png(root_ok / "MURA-v1.1" / "train" / "XR_WRIST" / "patient00007" / "study1_positive" / "image00001.png")
    _png(root_ok / "MURA-v1.1" / "train" / "XR_ELBOW" / "patient00007" / "study2_negative" / "image00001.png")
    _png(root_ok / "MURA-v1.1" / "valid" / "XR_HAND" / "patient00008" / "study1_negative" / "image00001.png")
    (root_ok / "train_labeled_studies.csv").write_text(
        "MURA-v1.1/train/XR_WRIST/patient00007/study1_positive/,1\nMURA-v1.1/train/XR_ELBOW/patient00007/study2_negative/,0\n", encoding="utf-8"
    )
    (root_ok / "valid_labeled_studies.csv").write_text("MURA-v1.1/valid/XR_HAND/patient00008/study1_negative/,0\n", encoding="utf-8")
    idx_ok = load_mura_index(_cfg(root_ok))
    assert len(idx_ok.splits["train"]) == 2 and len(idx_ok.splits["val"]) == 1


def test_unknown_projection_fails_closed(tmp_path):
    root = tmp_path / "mura"
    _png(root / "MURA-v1.1" / "train" / "XR_KNEE" / "patient00001" / "study1_positive" / "image00001.png")
    _png(root / "MURA-v1.1" / "valid" / "XR_HAND" / "patient00002" / "study1_negative" / "image00001.png")
    (root / "train_labeled_studies.csv").write_text("MURA-v1.1/train/XR_KNEE/patient00001/study1_positive/,1\n", encoding="utf-8")
    (root / "valid_labeled_studies.csv").write_text("MURA-v1.1/valid/XR_HAND/patient00002/study1_negative/,0\n", encoding="utf-8")
    with pytest.raises(DatasetError, match="Unknown MURA projection"):
        load_mura_index(_cfg(root))
    with pytest.raises(DatasetError, match="XR_"):
        parse_study_reference("MURA-v1.1/train/XR_SKULL/patient00001/study1_positive/,1")


def test_conflicting_and_duplicate_labels(tmp_path):
    def build(name: str, csv_text: str, folder_label: str = "positive", patient: str = "patient00001") -> Path:
        root = tmp_path / name
        _png(root / "MURA-v1.1" / "train" / "XR_WRIST" / patient / "study1_positive" / "image00001.png")
        _png(root / "MURA-v1.1" / "train" / "XR_WRIST" / "patient00002" / "study1_positive" / "image00001.png")
        _png(root / "MURA-v1.1" / "valid" / "XR_HAND" / "patient00003" / "study1_negative" / "image00001.png")
        (root / "train_labeled_studies.csv").write_text(csv_text, encoding="utf-8")
        (root / "valid_labeled_studies.csv").write_text("MURA-v1.1/valid/XR_HAND/patient00003/study1_negative/,0\n", encoding="utf-8")
        return root

    # CSV says 0 but folder says study1_positive -> fail closed.
    root = build(
        "conflict_folder",
        "MURA-v1.1/train/XR_WRIST/patient00001/study1_positive/,0\nMURA-v1.1/train/XR_WRIST/patient00002/study1_positive/,1\n",
    )
    with pytest.raises(DatasetError, match="Conflicting labels"):
        load_mura_index(_cfg(root))

    # Two rows for the same study with different labels -> fail closed.
    root2 = build(
        "conflict_rows",
        "MURA-v1.1/train/XR_WRIST/patient00001/study1_positive/,1\nMURA-v1.1/train/XR_WRIST/patient00001/study1_positive/,0\nMURA-v1.1/train/XR_WRIST/patient00002/study1_positive/,1\n",
    )
    with pytest.raises(DatasetError, match="Conflicting labels"):
        load_mura_index(_cfg(root2))

    # Duplicate row with the same label: first row kept, warning recorded.
    root3 = build(
        "duplicate_rows",
        "MURA-v1.1/train/XR_WRIST/patient00001/study1_positive/,1\nMURA-v1.1/train/XR_WRIST/patient00001/study1_positive/,1\nMURA-v1.1/train/XR_WRIST/patient00002/study1_positive/,1\n",
    )
    idx3 = load_mura_index(_cfg(root3))
    assert len(idx3.splits["train"]) == 2
    assert any(i["code"] == "duplicate_label_row" for i in idx3.issues)

    # Malformed label value is reported and skipped; the study is not guessed.
    root4 = build(
        "malformed_label",
        "MURA-v1.1/train/XR_WRIST/patient00001/study1_positive/,maybe\nMURA-v1.1/train/XR_WRIST/patient00002/study1_positive/,1\n",
    )
    idx4 = load_mura_index(_cfg(root4))
    assert [s.study_id for s in idx4.splits["train"]] == ["XR_WRIST/patient00002/study1_positive"]
    assert any(i["code"] == "invalid_label_row" for i in idx4.issues)


def test_missing_image_missing_labeled_study_and_unlabeled_folder(tmp_path):
    root = tmp_path / "mura"
    _png(root / "MURA-v1.1" / "train" / "XR_WRIST" / "patient00001" / "study1_positive" / "image00001.png")
    # study folder with no images
    (root / "MURA-v1.1" / "train" / "XR_WRIST" / "patient00002" / "study1_positive").mkdir(parents=True)
    # unlabeled folder
    _png(root / "MURA-v1.1" / "train" / "XR_WRIST" / "patient00009" / "study9_negative" / "image00001.png")
    _png(root / "MURA-v1.1" / "valid" / "XR_HAND" / "patient00003" / "study1_negative" / "image00001.png")
    (root / "train_labeled_studies.csv").write_text(
        "MURA-v1.1/train/XR_WRIST/patient00001/study1_positive/,1\n"
        "MURA-v1.1/train/XR_WRIST/patient00002/study1_positive/,1\n"
        "MURA-v1.1/train/XR_WRIST/patient00004/study1_positive/,1\n",
        encoding="utf-8",
    )
    (root / "valid_labeled_studies.csv").write_text("MURA-v1.1/valid/XR_HAND/patient00003/study1_negative/,0\n", encoding="utf-8")
    idx = load_mura_index(_cfg(root))
    codes = [i["code"] for i in idx.issues]
    assert "study_without_images" in codes
    assert "unlabeled_study" in codes
    assert "labeled_study_missing" in codes
    assert len(idx.splits["train"]) == 1 and len(idx.splits["val"]) == 1
    assert summarize_mura_index(idx)["issue_counts"]["error"] == 2  # missing labeled folder + folder without images

    # --full marks an unreadable image as malformed.
    bad = tmp_path / "corrupt"
    (bad / "MURA-v1.1" / "train" / "XR_WRIST" / "patient00001" / "study1_positive").mkdir(parents=True)
    (bad / "MURA-v1.1" / "train" / "XR_WRIST" / "patient00001" / "study1_positive" / "image00001.png").write_bytes(b"not a png")
    _png(bad / "MURA-v1.1" / "valid" / "XR_HAND" / "patient00002" / "study1_negative" / "image00001.png")
    (bad / "train_labeled_studies.csv").write_text("MURA-v1.1/train/XR_WRIST/patient00001/study1_positive/,1\n", encoding="utf-8")
    (bad / "valid_labeled_studies.csv").write_text("MURA-v1.1/valid/XR_HAND/patient00002/study1_negative/,0\n", encoding="utf-8")
    summary = summarize_mura_index(load_mura_index(_cfg(bad), full_integrity=True))
    assert summary["integrity"]["files_malformed"] == 1 and summary["integrity"]["files_ok"] == 1


def test_label_paths_do_not_infer_views_or_side():
    ref_a = parse_study_reference("MURA-v1.1/train/XR_WRIST/patient00001/study1_positive/")
    ref_b = parse_study_reference("MURA-v1.1/train/XR_WRIST/patient00001/study1_positive/image00002.png")
    assert ref_a is not None and ref_b is not None
    assert ref_a.key == ref_b.key and ref_a.study_id == ref_b.study_id
    assert ref_a.label_hint == 1 and ref_a.region == "wrist"
    assert not hasattr(ref_a, "side") and not hasattr(ref_a, "view")


def test_typed_adapter_capabilities(tmp_path):
    knee = load_dataset_config(CONFIGS_DIR / "synthetic_mrnet.yaml")
    a = dataset_adapter(knee)
    assert a.format == "mrnet" and a.supports_slice_series is True and a.supports_study_images is False
    assert a.target_level == "examination"
    mura = dataset_adapter(_cfg(_official_fixture(tmp_path / "mura")))
    assert mura.format == "mura" and mura.modality == "X-ray" and mura.target_level == "study"
    assert mura.supports_cases is True and mura.supports_slice_series is False and mura.supports_study_images is True
    unknown = dataset_adapter({"format": "dicom", "modality": "CT"})
    assert unknown.supports_cases is False and unknown.supports_slice_series is False
    assert dataset_adapter(knee).as_dict()["planes"] == ["axial", "coronal", "sagittal"]


def test_legacy_headerful_rows_still_load_alongside_official(tmp_path):
    # Legacy path rows with a header still resolve (backward compatibility).
    root = tmp_path / "legacy"
    _png(root / "train" / "study00001_shoulder" / "image00001.png")
    _png(root / "valid" / "study00002_wrist" / "image00001.png")
    (root / "train_labeled_studies.csv").write_text("Image Path,label\ntrain/study00001_shoulder/image00001.png,1\n", encoding="utf-8")
    (root / "valid_labeled_studies.csv").write_text("study,label\nstudy00002_wrist,0\n", encoding="utf-8")
    idx = load_mura_index(_cfg(root))
    assert idx.layout == "legacy"
    assert [s.study_id for s in idx.splits["train"]] == ["study00001_shoulder"]
    assert [s.label for s in idx.splits["train"]] == [1]
    assert idx.labels_available == {"train": True, "val": True}
