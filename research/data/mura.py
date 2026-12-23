"""Stanford MURA (upper-extremity radiographs) adapter.

Two directory layouts are supported under the configured root (``data/mura``).

1. Official MURA-v1.1 layout (nested folders, headerless label CSVs)::

    <root>/
      train_labeled_studies.csv          # headerless: MURA-v1.1/train/XR_WRIST/patient00001/study1_positive/,1
      valid_labeled_studies.csv
      MURA-v1.1/                         # optional; the root may also BE this folder
        train/XR_WRIST/patient00001/study1_positive/image00001.png
        valid/XR_FINGER/patient00003/study1_negative/image00001.png

   The optional ``MURA-v1.1`` prefix, the root location (the folder that
   contains ``MURA-v1.1`` or the ``MURA-v1.1`` folder itself), Windows path
   separators and blank CSV lines are all tolerated. The first CSV row is
   data, never a header. A study is identified by patient + projection +
   study number, so ``patient00001/study1_positive`` and
   ``patient00002/study1_positive`` are different studies.

2. Legacy flat layout (header-ful label CSV, one folder per study)::

    <root>/
      train_labeled_studies.csv          # study,label   (label 0 = normal, 1 = abnormal)
      valid_labeled_studies.csv
      train/study00001_shoulder/image00001.png
      valid/study00002_wrist/image00003.png

   Header variants tolerated: ``study``, ``ImageID``, ``Image Path``, ``image``,
   ``path`` for the study column and ``label`` or ``abnormal`` for the label
   column. Values such as ``study00001_shoulder``, ``MURA-TRAIN-00001_shoulder``
   or a path ending in ``study00001_shoulder/image00001.png`` all resolve to the
   same study.

Fail-closed rules
-----------------
- Unknown projections (anything other than ``XR_`` + one of the seven MURA
  regions) raise :class:`DatasetError`; the loader never guesses a region.
- Conflicting labels for the same study (duplicate rows with different labels,
  or a CSV label that contradicts the ``_positive``/``_negative`` folder name)
  raise :class:`DatasetError`.
- A patient that appears in more than one split raises :class:`DatasetError`
  when ``strict_splits`` is true (the default). Patient identity is checked
  before combining it with region or study number, so the same patient with a
  different projection or study number is still the same patient.
- Raw patient folder names stay internal to the loader; public study rows use
  the existing ``study_id`` / ``region`` fields only.

MURA labels are *study-level*: every image of a study carries the study label.
The label is a general abnormal/normal flag from radiologist consensus, not a
specific fracture or tear diagnosis, and image order does not imply a view or
a side.

This module never downloads MURA, never accepts its agreement, and only reads a
local directory that the researcher obtained under the dataset's own terms.
"""
from __future__ import annotations

import csv
import hashlib
import re
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any

import numpy as np

from research.data.mrnet import DatasetError
from research.utils import utc_now

MURA_REGIONS = ["shoulder", "humerus", "elbow", "forearm", "wrist", "hand", "finger"]
_STUDY_RE = re.compile(r"^(?:.*?)(\d+)[_-]?([a-zA-Z]+)$")
_PATIENT_RE = re.compile(r"^patient[_-]?(\d+)$", re.IGNORECASE)
_STUDY_FOLDER_RE = re.compile(r"^study(\d+)(?:_(positive|negative))?$", re.IGNORECASE)
_ID_HEADERS = ("study", "imageid", "image path", "image", "path", "study_id", "studyid")
_LABEL_HEADERS = ("label", "abnormal")
_IMAGE_EXT = {".png", ".jpg", ".jpeg", ".bmp", ".tif", ".tiff"}
_SPLIT_DIR_NAMES = ("train", "valid", "val", "test")


@dataclass
class MuraStudy:
    study_id: str
    study_key: str
    split: str
    region: str
    path: str
    label: int | None
    images: list[str] = field(default_factory=list)
    # Internal, normalized patient identity (e.g. ``p1``). Never a raw folder name.
    patient_key: str | None = None
    study_number: int | None = None
    study_folder: str | None = None
    layout: str = "legacy"

    @property
    def exam_id(self) -> str:
        return self.study_id

    @property
    def labels(self) -> dict[str, int] | None:
        return None if self.label is None else {"abnormal": int(self.label)}


@dataclass
class MuraIndex:
    cfg: dict
    splits: dict[str, list[MuraStudy]] = field(default_factory=dict)
    labels_available: dict[str, bool] = field(default_factory=dict)
    issues: list[dict] = field(default_factory=list)
    provenance: dict | None = None
    full_integrity: bool = False
    layout: str = "legacy"

    @property
    def id(self) -> str:
        return self.cfg["id"]

    @property
    def version(self) -> str:
        return str(self.cfg["version"])

    @property
    def name(self) -> str:
        return self.cfg["name"]

    @property
    def planes(self) -> list[str]:
        return list(self.cfg.get("planes") or ["frontal"])

    @property
    def labels(self) -> list[str]:
        return list(self.cfg.get("labels") or ["abnormal"])

    @property
    def synthetic(self) -> bool:
        return bool(self.cfg.get("synthetic", False))

    @property
    def public_demo(self) -> bool:
        return bool(self.cfg.get("public_demo", False))

    @property
    def has_patient_identities(self) -> bool:
        return any(s.patient_key for studies in self.splits.values() for s in studies)

    def all_studies(self) -> list[MuraStudy]:
        out: list[MuraStudy] = []
        for split in self.splits:
            out.extend(self.splits[split])
        return out


@dataclass(frozen=True)
class StudyRef:
    """Parsed reference to a study from a label CSV row or a folder path."""

    kind: str  # "official" | "legacy"
    key: str
    study_id: str
    region: str
    patient_key: str | None = None
    study_number: int | None = None
    study_folder: str | None = None
    label_hint: int | None = None
    split_hint: str | None = None


# --------------------------------------------------------------------------- helpers
def _norm_study(value: Any) -> str:
    """Reduce a legacy study identifier or image path to ``<number>_<region>`` where possible."""
    s = str(value or "").strip().replace("\\", "/").rstrip("/")
    if not s:
        return ""
    parts = [p for p in s.split("/") if p]
    # A path such as train/study00001_shoulder/image00001.png refers to its study folder.
    if len(parts) >= 2 and Path(parts[-1]).suffix.lower() in _IMAGE_EXT:
        s = parts[-2]
    else:
        s = parts[-1]
    low = s.lower()
    # Strip a leading dataset prefix such as "mura-train-" while keeping digits and region.
    compact = re.sub(r"^(?:mura|train|valid|val)[-_]", "", low)
    m = _STUDY_RE.match(compact)
    if m:
        digits, tail = m.group(1), m.group(2)
        region = tail if tail in MURA_REGIONS else ""
        # Handle identifiers like study00001_shoulder where the regex splits digits and region.
        if not region:
            for r in MURA_REGIONS:
                if tail.endswith(r) or compact.endswith(r):
                    region = r
                    break
        return f"{int(digits)}_{region}" if region else f"{int(digits)}_{tail}"
    return low


def _parse_label_value(raw: Any) -> int | None:
    s = str(raw if raw is not None else "").strip().lower()
    if s in ("1", "1.0", "positive", "abnormal", "true", "yes"):
        return 1
    if s in ("0", "0.0", "negative", "normal", "false", "no"):
        return 0
    try:
        f = float(s)
    except ValueError:
        return None
    if f == int(f) and int(f) in (0, 1):
        return int(f)
    return None


def _find_region(text: str) -> str | None:
    low = text.lower()
    for r in MURA_REGIONS:
        if low == r or low.endswith(r) or low.endswith(f"_{r}") or f"_{r}_" in low or low.startswith(f"xr_{r}"):
            return r
    return None


def _region_from_study(name: str) -> str:
    return _find_region(name) or "unknown"


def parse_study_reference(value: Any) -> StudyRef | None:
    """Parse an official nested MURA reference or a legacy study id/path.

    Official paths look like ``MURA-v1.1/train/XR_WRIST/patient00001/study1_positive/``
    (prefix, separators and trailing slash optional). Returns ``None`` for an
    empty value. Raises :class:`DatasetError` for an official-looking path with
    an unknown projection, patient folder or study folder.
    """
    raw = str(value or "").strip()
    if not raw:
        return None
    s = raw.replace("\\", "/").strip().strip('"').strip("'").rstrip("/")
    while s.startswith("./"):
        s = s[2:]
    parts = [p for p in s.split("/") if p and p != "."]
    if not parts:
        return None
    xr_idx = next((i for i, p in enumerate(parts) if p.lower().startswith("xr_")), None)
    if xr_idx is not None:
        region_dir = parts[xr_idx]
        region = region_dir[3:].strip().lower()
        if region not in MURA_REGIONS:
            raise DatasetError(
                f"Unknown MURA projection '{region_dir}'. Expected one of: " + ", ".join(f"XR_{r.upper()}" for r in MURA_REGIONS) + "."
            )
        if xr_idx + 2 >= len(parts):
            raise DatasetError(f"Malformed MURA study path '{raw}': expected XR_<REGION>/patient<ID>/study<K>[_positive|_negative].")
        patient_part = parts[xr_idx + 1]
        pm = _PATIENT_RE.match(patient_part)
        if not pm:
            raise DatasetError(f"Malformed MURA study path '{raw}': '{patient_part}' is not a patient<ID> folder.")
        study_folder = parts[xr_idx + 2]
        sm = _STUDY_FOLDER_RE.match(study_folder)
        if not sm:
            raise DatasetError(f"Malformed MURA study path '{raw}': '{study_folder}' is not a study<K>[_positive|_negative] folder.")
        patient_key = f"p{int(pm.group(1))}"
        study_number = int(sm.group(1))
        suffix = (sm.group(2) or "").lower()
        label_hint = 1 if suffix == "positive" else 0 if suffix == "negative" else None
        split_hint = None
        if xr_idx >= 1 and parts[xr_idx - 1].lower() in _SPLIT_DIR_NAMES:
            split_hint = parts[xr_idx - 1].lower()
        return StudyRef(
            kind="official",
            key=f"{patient_key}:{region}:study{study_number}",
            study_id=f"{region_dir.upper()}/{patient_part}/{study_folder}",
            region=region,
            patient_key=patient_key,
            study_number=study_number,
            study_folder=study_folder,
            label_hint=label_hint,
            split_hint=split_hint,
        )
    # Legacy identifiers / paths: study00001_shoulder, MURA-TRAIN-00001_shoulder,
    # train/study00001_shoulder/image00001.png
    key = _norm_study(raw)
    if not key:
        return None
    return StudyRef(kind="legacy", key=key, study_id=key, region=_region_from_study(key))


def _norm_study_key(value: Any) -> str:
    ref = parse_study_reference(value)
    return ref.key if ref is not None else ""


# Backward-compatible private helper used by older tests.
def _norm_study_any(value: Any) -> str:
    ref = parse_study_reference(value)
    return ref.key if ref is not None else ""


# --------------------------------------------------------------------------- label files
def _content_roots(root: Path) -> list[Path]:
    """Candidate directories that hold label CSVs / split folders (root, optional MURA* subfolder)."""
    bases: list[Path] = [root]
    try:
        for child in sorted(root.iterdir()):
            if child.is_dir() and child.name.lower().startswith("mura"):
                bases.append(child)
    except OSError:
        pass
    return bases


def _label_file_candidates(root: Path, dir_name: str) -> list[Path]:
    names = [
        f"{dir_name}_labeled_studies.csv",
        f"{dir_name}-labeled_studies.csv",
        f"{dir_name}_labels.csv",
        f"{dir_name}-labels.csv",
    ]
    alias = []
    if dir_name in ("val", "valid"):
        alias = ["valid_labeled_studies.csv", "valid-labeled_studies.csv", "val_labeled_studies.csv"]
    elif dir_name == "train":
        alias = ["train_labeled_studies.csv"]
    for base in _content_roots(root):
        for n in names + alias:
            p = base / n
            if p.is_file():
                return [p]
        lower = {f.name.lower(): f for f in base.glob("*.csv") if f.is_file()}
        for n in names + alias:
            if n.lower() in lower:
                return [lower[n.lower()]]
    return []


def _parse_label_file(path: Path, split: str, issues: list[dict]) -> dict[str, dict]:
    """Parse a MURA labeled-studies CSV.

    Supports headerless official rows (``<path>,<label>``, first row is data)
    and header-ful legacy rows (``study,label`` / ``Image Path,label`` ...).
    Conflicting duplicate study keys raise :class:`DatasetError`.
    """
    rows: dict[str, dict] = {}
    try:
        with open(path, newline="", encoding="utf-8-sig") as fh:
            raw_rows = [[(c or "").strip() for c in row] for row in csv.reader(fh)]
    except Exception as exc:  # unreadable CSV
        issues.append({"severity": "error", "code": "label_file_unreadable", "split": split, "message": f"{path.name}: {type(exc).__name__}: {exc}"})
        return rows

    nonblank = [(lineno, row) for lineno, row in enumerate(raw_rows, start=1) if any(c for c in row)]
    if not nonblank:
        issues.append({"severity": "warning", "code": "label_file_empty", "split": split, "message": f"{path.name}: no data rows"})
        return rows

    first_lineno, first_row = nonblank[0]
    lower_first = [c.lower() for c in first_row]
    header_map: dict[str, int] | None = None
    if any(c in _ID_HEADERS for c in lower_first) and any(c in _LABEL_HEADERS for c in lower_first):
        id_idx = next(i for i, c in enumerate(lower_first) if c in _ID_HEADERS)
        label_idx = next(i for i, c in enumerate(lower_first) if c in _LABEL_HEADERS)
        header_map = {"id": id_idx, "label": label_idx}
        data_rows = nonblank[1:]
    elif any(c in _ID_HEADERS for c in lower_first) or any(c in _LABEL_HEADERS for c in lower_first):
        # Header found but one of the required columns is missing.
        issues.append(
            {
                "severity": "error",
                "code": "label_columns_missing",
                "split": split,
                "message": f"{path.name}: expected a study column and a label column; found {first_row}",
            }
        )
        return rows
    else:
        # Headerless: official MURA format. Every non-blank row is data (the first row is retained).
        if len(first_row) < 2:
            issues.append(
                {
                    "severity": "error",
                    "code": "label_columns_missing",
                    "split": split,
                    "message": f"{path.name}: expected at least two columns (study reference, label); found {first_row}",
                }
            )
            return rows
        header_map = {"id": 0, "label": len(first_row) - 1 if len(first_row) > 2 else 1}
        data_rows = nonblank

    for lineno, row in data_rows:
        if len(row) <= max(header_map["id"], header_map["label"]):
            issues.append({"severity": "warning", "code": "malformed_label_row", "split": split, "message": f"{path.name}:{lineno} has too few columns; skipped"})
            continue
        raw_id = row[header_map["id"]].strip()
        raw_label = row[header_map["label"]].strip()
        if not raw_id:
            issues.append({"severity": "warning", "code": "label_row_without_id", "split": split, "message": f"{path.name}:{lineno} has no study id"})
            continue
        val = _parse_label_value(raw_label)
        if val is None:
            issues.append(
                {
                    "severity": "warning",
                    "code": "invalid_label_row",
                    "split": split,
                    "message": f"{path.name}:{lineno} study {raw_id}: label '{raw_label}' is not 0/1",
                }
            )
            continue
        # Structural errors (unknown projection, malformed official path) fail closed.
        ref = parse_study_reference(raw_id)
        if ref is None:
            continue
        if ref.split_hint and ref.split_hint != split and not (ref.split_hint in ("val", "valid") and split in ("val", "valid")):
            issues.append(
                {
                    "severity": "warning",
                    "code": "row_split_mismatch",
                    "split": split,
                    "message": f"{path.name}:{lineno} study path names split '{ref.split_hint}' but the row is in the '{split}' label file; the label file split is used",
                }
            )
        if ref.kind == "official" and ref.label_hint is not None and ref.label_hint != val:
            raise DatasetError(
                f"Conflicting labels for study '{ref.study_id}': CSV row {path.name}:{lineno} says {val} but the folder name says "
                f"{'positive' if ref.label_hint else 'negative'}. Refusing to guess; fix the label file or the folder name."
            )
        prev = rows.get(ref.key)
        if prev is not None:
            if int(prev["label"]) != int(val):
                raise DatasetError(
                    f"Conflicting labels for study '{prev['study_id']}': {path.name}:{lineno} gives {val} after {prev['label']}. Refusing to guess."
                )
            issues.append(
                {
                    "severity": "warning",
                    "code": "duplicate_label_row",
                    "split": split,
                    "message": f"{path.name}:{lineno} duplicate study {raw_id}; first row kept",
                }
            )
            continue
        rows[ref.key] = {"study_id": ref.study_id, "label": val, "ref": ref}
    return rows


# --------------------------------------------------------------------------- filesystem scan
def _image_files(folder: Path) -> list[str]:
    try:
        return sorted(
            str(p) for p in folder.iterdir() if p.is_file() and p.suffix.lower() in _IMAGE_EXT and not p.name.startswith(".")
        )
    except OSError:
        return []


def _split_dir_for(root: Path, dir_name: str) -> Path | None:
    for base in _content_roots(root):
        cand = base / dir_name
        if cand.is_dir():
            return cand
    return None


def _scan_official_split(index: MuraIndex, split: str, split_dir: Path, label_rows: dict[str, dict], issues: list[dict]) -> tuple[dict[str, list[MuraStudy]], set[str]]:
    studies: list[MuraStudy] = []
    seen: set[str] = set()
    labels_ok = bool(index.labels_available.get(split))
    entries = sorted((p for p in split_dir.iterdir() if p.is_dir() and not p.name.startswith(".")), key=lambda p: p.name.lower())
    for region_dir in entries:
        if not region_dir.name.lower().startswith("xr_"):
            issues.append({"severity": "warning", "code": "unexpected_directory", "split": split, "message": f"unexpected directory '{region_dir.name}' in official MURA split; skipped"})
            continue
        region = region_dir.name[3:].strip().lower()
        if region not in MURA_REGIONS:
            raise DatasetError(
                f"Unknown MURA projection '{region_dir.name}' in the {split} split. Expected one of: "
                + ", ".join(f"XR_{r.upper()}" for r in MURA_REGIONS)
                + "."
            )
        for patient_dir in sorted((p for p in region_dir.iterdir() if p.is_dir() and not p.name.startswith(".")), key=lambda p: p.name.lower()):
            pm = _PATIENT_RE.match(patient_dir.name)
            if not pm:
                issues.append({"severity": "warning", "code": "unexpected_directory", "split": split, "message": f"unexpected folder '{patient_dir.name}' under {region_dir.name}; skipped"})
                continue
            patient_key = f"p{int(pm.group(1))}"
            for study_dir in sorted((p for p in patient_dir.iterdir() if p.is_dir() and not p.name.startswith(".")), key=lambda p: p.name.lower()):
                sm = _STUDY_FOLDER_RE.match(study_dir.name)
                if not sm:
                    issues.append({"severity": "warning", "code": "unexpected_study_folder", "split": split, "message": f"folder '{patient_dir.name}/{study_dir.name}' is not named study<K>[_positive|_negative]; skipped"})
                    continue
                study_number = int(sm.group(1))
                suffix = (sm.group(2) or "").lower()
                hint = 1 if suffix == "positive" else 0 if suffix == "negative" else None
                study_key = f"{patient_key}:{region}:study{study_number}"
                study_id = f"{region_dir.name.upper()}/{patient_dir.name}/{study_dir.name}"
                row = label_rows.get(study_key)
                if labels_ok and row is None:
                    issues.append({"severity": "warning", "code": "unlabeled_study", "split": split, "message": f"study folder '{study_id}' has no label row; skipped"})
                    continue
                if row is not None and hint is not None and int(row["label"]) != hint:
                    raise DatasetError(
                        f"Conflicting labels for study '{study_id}': CSV says {row['label']} but the folder name says "
                        f"{'positive' if hint else 'negative'}. Refusing to guess; fix the label file or the folder name."
                    )
                images = _image_files(study_dir)
                if not images:
                    issues.append({"severity": "warning", "code": "study_without_images", "split": split, "message": f"study folder '{study_id}' contains no image files; skipped"})
                    continue
                if study_key in seen:
                    issues.append({"severity": "warning", "code": "duplicate_study", "split": split, "message": f"duplicate study '{study_id}'; skipped"})
                    continue
                seen.add(study_key)
                studies.append(
                    MuraStudy(
                        study_id=study_id,
                        study_key=study_key,
                        split=split,
                        region=region,
                        path=str(study_dir),
                        label=(int(row["label"]) if row is not None else None),
                        images=images,
                        patient_key=patient_key,
                        study_number=study_number,
                        study_folder=study_dir.name,
                        layout="official",
                    )
                )
    return {split: studies}, seen


def _scan_legacy_split(index: MuraIndex, split: str, split_dir: Path, label_rows: dict[str, dict], issues: list[dict]) -> tuple[dict[str, list[MuraStudy]], set[str]]:
    studies: list[MuraStudy] = []
    seen: set[str] = set()
    labels_ok = bool(index.labels_available.get(split))
    for study_dir in sorted((p for p in split_dir.iterdir() if p.is_dir() and not p.name.startswith(".")), key=lambda p: p.name.lower()):
        key = _norm_study(study_dir.name)
        row = label_rows.get(key)
        if labels_ok and row is None:
            issues.append({"severity": "warning", "code": "unlabeled_study", "split": split, "message": f"study folder '{study_dir.name}' has no label row; skipped"})
            continue
        images = _image_files(study_dir)
        if not images:
            issues.append({"severity": "warning", "code": "study_without_images", "split": split, "message": f"study folder '{study_dir.name}' contains no image files; skipped"})
            continue
        if key in seen:
            issues.append({"severity": "warning", "code": "duplicate_study", "split": split, "message": f"duplicate study '{study_dir.name}'; skipped"})
            continue
        seen.add(key)
        studies.append(
            MuraStudy(
                study_id=study_dir.name,
                study_key=key,
                split=split,
                region=_region_from_study(study_dir.name),
                path=str(study_dir),
                label=(int(row["label"]) if row else None),
                images=images,
                patient_key=None,
                study_number=None,
                study_folder=study_dir.name,
                layout="legacy",
            )
        )
    return {split: studies}, seen


def load_mura_index(dataset_cfg: dict, full_integrity: bool = False) -> MuraIndex:
    """Scan a MURA root directory and build a study-level index. Raises DatasetError when unusable.

    Accepts the official nested MURA-v1.1 layout (headerless label CSVs) and the
    legacy flat layout. With ``full_integrity=True`` (``prepare_data --full``)
    every image is decoded and a per-split SHA-256 digest is recorded by
    :func:`summarize_mura_index`.
    """
    cfg = dataset_cfg
    root = Path(cfg["root"])
    if not root.exists() or not root.is_dir():
        raise DatasetError(f"Dataset root not found: {root}")
    index = MuraIndex(cfg=cfg, provenance=None, full_integrity=full_integrity)
    splits = cfg.get("splits") or {"train": "train", "val": "valid"}
    layouts: list[str] = []
    for split, dir_name in splits.items():
        index.splits[split] = []
        index.labels_available[split] = False
        candidates = _label_file_candidates(root, dir_name)
        label_rows: dict[str, dict] = {}
        if not candidates:
            index.issues.append(
                {
                    "severity": "error",
                    "code": "label_file_missing",
                    "split": split,
                    "message": f"no MURA label file (for example '{dir_name}_labeled_studies.csv') for split '{split}'",
                }
            )
        else:
            label_rows = _parse_label_file(candidates[0], split, index.issues)
            labels_ok = bool(label_rows) and not any(i["severity"] == "error" and i.get("split") == split for i in index.issues)
            index.labels_available[split] = labels_ok
        split_dir = _split_dir_for(root, dir_name)
        if split_dir is None:
            index.issues.append(
                {
                    "severity": "error" if split in ("train", "val") else "warning",
                    "code": "missing_split_dir",
                    "split": split,
                    "message": f"split directory '{dir_name}' is missing under the dataset root",
                }
            )
            continue
        entries = [p for p in split_dir.iterdir() if p.is_dir() and not p.name.startswith(".")]
        official = any(p.name.lower().startswith("xr_") for p in entries)
        layouts.append("official" if official else "legacy")
        if official:
            scanned, seen = _scan_official_split(index, split, split_dir, label_rows, index.issues)
        else:
            scanned, seen = _scan_legacy_split(index, split, split_dir, label_rows, index.issues)
        index.splits[split] = scanned[split]
        # Label rows that point to missing / empty study folders are reported (never silently dropped).
        for key, row in label_rows.items():
            if key not in seen:
                index.issues.append(
                    {
                        "severity": "error",
                        "code": "labeled_study_missing",
                        "split": split,
                        "message": f"labeled study '{row['study_id']}' has no study folder with images in split '{split}'",
                    }
                )
        if not index.splits[split]:
            index.issues.append(
                {
                    "severity": "error" if split in ("train", "val") else "warning",
                    "code": "empty_split",
                    "split": split,
                    "message": f"split '{split}' has no usable studies under '{dir_name}'",
                }
            )
    index.layout = "official" if layouts and all(l == "official" for l in layouts) else ("mixed" if "official" in layouts else "legacy")

    # Disjointness: study keys within splits, and patient identity across splits.
    keys = {s: {st.study_key for st in studies} for s, studies in index.splits.items()}
    overlaps: list[dict] = []
    names = list(keys.keys())
    for i, a in enumerate(names):
        for b in names[i + 1 :]:
            for k in sorted(keys[a] & keys[b]):
                overlaps.append({"splits": [a, b], "study_key": k})

    patient_splits: dict[str, set[str]] = {}
    for split, studies in index.splits.items():
        for st in studies:
            if st.patient_key:
                patient_splits.setdefault(st.patient_key, set()).add(split)
    patient_overlaps: list[dict] = []
    for i, a in enumerate(names):
        for b in names[i + 1 :]:
            shared = sorted(pk for pk, sp in patient_splits.items() if a in sp and b in sp)
            if shared:
                patient_overlaps.append({"splits": [a, b], "patient_count": len(shared)})

    disjoint = not overlaps and not patient_overlaps
    strict = bool(cfg.get("strict_splits", True))
    if overlaps:
        msg = f"split overlap detected: {len(overlaps)} study overlap(s) between development and evaluation splits"
        if strict:
            raise DatasetError(msg + "; refusing to continue because this would leak data between development and evaluation")
        index.issues.append({"severity": "error", "code": "split_overlap", "message": msg})
    if patient_overlaps:
        pairs = ", ".join("/".join(o["splits"]) for o in patient_overlaps)
        msg = f"patient overlap detected across splits ({pairs}): {sum(o['patient_count'] for o in patient_overlaps)} patient(s) appear in more than one split"
        if strict:
            raise DatasetError(msg + "; refusing to continue because this would leak patients between development and evaluation")
        index.issues.append({"severity": "error", "code": "patient_overlap", "message": msg})

    patient_check = bool(patient_splits)
    index.provenance = {
        "disjointness": {
            "checked": ["study_id"] + (["patient_id"] if patient_check else []),
            "overlaps": overlaps,
            "patient_overlaps": patient_overlaps,
            "patient_check_available": patient_check,
            "disjoint": disjoint,
        },
        "layout": index.layout,
    }
    prov_path = root / "PROVENANCE.json"
    if not prov_path.exists():
        alt = root / "MURA-v1.1" / "PROVENANCE.json"
        prov_path = alt if alt.exists() else prov_path
    if prov_path.exists():
        from research.utils import read_json

        try:
            index.provenance = {**index.provenance, "file": read_json(prov_path)}
        except Exception:
            index.issues.append({"severity": "warning", "code": "bad_provenance", "message": "PROVENANCE.json could not be parsed"})
    return index


# --------------------------------------------------------------------------- summary
def summarize_mura_index(index: MuraIndex) -> dict:
    """Build a dataset summary with the same top-level keys as the MRNet summarize_index output."""
    cfg = index.cfg
    labels = index.labels
    splits_summary: dict[str, dict] = {}
    totals = {"studies": 0}
    files_total = files_ok = files_missing = files_malformed = 0
    overall = {lab: {"positive": 0, "negative": 0, "n": 0} for lab in labels}
    region_counts: dict[str, int] = {}
    if index.full_integrity:
        from PIL import Image

        from research.utils import sha256_file

    for split, studies in index.splits.items():
        labeled = [s for s in studies if s.label is not None]
        counts = {}
        for lab in labels:
            pos = sum(int(s.label or 0) for s in labeled)
            n = len(labeled)
            counts[lab] = {"positive": pos, "negative": n - pos, "n": n, "prevalence": round(pos / n, 4) if n else None}
            overall[lab]["positive"] += pos
            overall[lab]["n"] += n
        for lab in labels:
            overall[lab]["negative"] = overall[lab]["n"] - overall[lab]["positive"]
        malformed = []
        digest = hashlib.sha256() if index.full_integrity else None
        split_regions: dict[str, int] = {}
        n_images = 0
        for s in studies:
            region_counts[s.region] = region_counts.get(s.region, 0) + 1
            split_regions[s.region] = split_regions.get(s.region, 0) + 1
            files_total += len(s.images)
            n_images += len(s.images)
            for img in s.images:
                p = Path(img)
                if not p.is_file():
                    files_missing += 1
                    continue
                if p.stat().st_size == 0:
                    files_malformed += 1
                    malformed.append({"exam_id": s.study_id, "plane": "frontal", "error": f"{p.name}: empty file"})
                    continue
                if index.full_integrity:
                    # --full: decode the image and fingerprint it. A file that cannot be decoded is malformed.
                    try:
                        with Image.open(p) as im:
                            im.load()
                        file_digest = sha256_file(p)
                    except Exception as exc:
                        files_malformed += 1
                        malformed.append({"exam_id": s.study_id, "plane": "frontal", "error": f"{p.name}: {type(exc).__name__}: {exc}"})
                        continue
                    assert digest is not None
                    digest.update(f"{s.study_id}/{p.name}:{file_digest}\n".encode("utf-8"))
                files_ok += 1
        totals["studies"] += len(studies)
        split_out = {
            "dir": cfg["splits"].get(split, split),
            "labels_available": bool(index.labels_available.get(split)),
            "n_exams": len(studies),
            "n_labeled": len(labeled),
            "label_counts": counts,
            "co_occurrence": None,
            "planes_available": {"frontal": len(studies)},
            "missing_plane_counts": {"frontal": 0},
            "exams_missing_any_plane": 0,
            "slice_stats": {"min": 1, "median": 1.0, "mean": 1.0, "max": 1, "total": len(studies), "n": len(studies)} if studies else None,
            "malformed_files": malformed[:50],
            "region_counts": split_regions,
            "image_counts": {"total": n_images},
        }
        if digest is not None:
            split_out["sha256_digest"] = digest.hexdigest()
        splits_summary[split] = split_out
    overall_out = {}
    for lab in labels:
        n = overall[lab]["n"]
        overall_out[lab] = {
            "positive": overall[lab]["positive"],
            "negative": overall[lab]["negative"],
            "n": n,
            "prevalence": round(overall[lab]["positive"] / n, 4) if n else None,
        }
    prov = index.provenance or {}
    dis = prov.get("disjointness") or {"checked": ["study_id"], "overlaps": [], "patient_overlaps": [], "disjoint": True}
    dis_out = {
        "checked": dis.get("checked", ["study_id"]),
        "exam_id_overlaps": dis.get("overlaps", []),
        "patient_id_overlaps": dis.get("patient_overlaps", []),
        "patient_check_available": bool(dis.get("patient_check_available", False)),
        "disjoint": dis.get("disjoint", True),
    }
    return {
        "dataset_id": index.id,
        "name": index.name,
        "version": index.version,
        "root": str(cfg["root"]),
        "format": "mura",
        "layout": index.layout,
        "modality": cfg.get("modality", "X-ray"),
        "anatomy": cfg.get("anatomy", "upper_extremity"),
        "planes": index.planes,
        "labels": labels,
        "label_display": {k: v for k, v in (cfg.get("label_display") or {}).items()},
        "synthetic": index.synthetic,
        "public_demo": index.public_demo,
        "description": cfg.get("description", ""),
        "notes": cfg.get("notes", ""),
        "license": cfg.get("license", {}),
        "source": cfg.get("source", {}),
        "reference_metrics": cfg.get("reference_metrics", {}),
        "total_exams": totals["studies"],
        "exams_with_all_planes": totals["studies"],
        "exams_missing_plane": 0,
        "overall_label_counts": overall_out,
        "splits": splits_summary,
        "integrity": {
            "files_checked": files_ok + files_malformed,
            "files_present": files_ok + files_malformed,
            "files_ok": files_ok,
            "files_missing": files_missing,
            "files_malformed": files_malformed,
            "full_content_check": bool(index.full_integrity),
            "sha256_recorded": bool(index.full_integrity),
            "sha256_scope": "per-split SHA-256 digest over sorted '<study>/<image>:<sha256>' lines" if index.full_integrity else None,
        },
        "slice_stats": {"min": 1, "median": 1.0, "mean": 1.0, "max": 1, "total": files_ok, "n": totals["studies"]} if totals["studies"] else None,
        "disjointness": dis_out,
        "region_counts": region_counts,
        "image_counts": {"total": files_ok},
        "provenance": prov.get("file"),
        "issues": index.issues[:500],
        "issue_counts": _count_issues(index.issues),
        "generated_at": utc_now(),
    }


def _count_issues(issues: list[dict]) -> dict:
    counts = {"error": 0, "warning": 0, "info": 0}
    for it in issues:
        sev = it.get("severity", "info")
        counts[sev] = counts.get(sev, 0) + 1
    return counts


def mura_exam_rows(index: MuraIndex) -> list[dict]:
    """Flat per-study table for the dataset explorer (no pixel data, no raw patient folder names)."""
    rows: list[dict] = []
    for split, studies in index.splits.items():
        for s in studies:
            rows.append(
                {
                    "exam_id": s.study_id,
                    "split": split,
                    "labels": s.labels,
                    "patient_id": None,
                    "planes": {
                        "frontal": {
                            "plane": "frontal",
                            "exists": True,
                            "usable": True,
                            "slices": 1,
                            "height": None,
                            "width": None,
                            "dtype": "image",
                            "error": None,
                        }
                    },
                    "missing_planes": [],
                    "n_slices_total": len(s.images),
                    "region": s.region,
                    "n_images": len(s.images),
                    "status": "complete",
                }
            )
    return rows


class MuraImageDataset:
    """Minimal image-level dataset (one sample per study image) for radiograph tasks.

    Returns ``image`` as a float32 tensor in [0, 1] (grayscale, resized to ``input_size``),
    the binary abnormal label and the study id. Kept separate from the MRNet PyTorch
    dataset because MURA is single-view radiography, not multi-plane slice volumes.
    For study-level multi-view training see :class:`research.data.xray.XrayStudyDataset`.
    """

    def __init__(self, index: MuraIndex, split: str, input_size: int = 224):
        if split not in index.splits:
            raise DatasetError(f"split '{split}' is not part of dataset '{index.id}'")
        self.index = index
        self.split = split
        self.input_size = int(input_size)
        self.items: list[tuple[MuraStudy, str]] = []
        for s in index.splits[split]:
            if s.label is None:
                continue
            for img in s.images:
                self.items.append((s, img))
        if not self.items:
            raise DatasetError(f"split '{split}' has no labeled images")

    def __len__(self) -> int:
        return len(self.items)

    def __getitem__(self, i: int) -> dict:
        import torch
        from PIL import Image

        study, path = self.items[i]
        with Image.open(path) as im:
            im = im.convert("L").resize((self.input_size, self.input_size))
            arr = np.asarray(im, dtype=np.float32) / 255.0
        return {
            "image": torch.from_numpy(arr)[None, :, :],
            "label": torch.tensor(float(study.label or 0), dtype=torch.float32),
            "study_id": study.study_id,
            "region": study.region,
        }
