"""Stanford MURA (upper-extremity radiographs) adapter.

Official layout expected under the configured root (``data/mura``)::

    <root>/
      train_labeled_studies.csv      # study,label   (label 0 = normal, 1 = abnormal)
      valid_labeled_studies.csv
      train/study00001_shoulder/image00001.png  (one folder per study)
      valid/study00002_wrist/image00003.png

Header variants tolerated: ``study``, ``ImageID``, ``Image Path``, ``image``,
``path`` for the study column and ``label`` or ``abnormal`` for the label column.
Study names are matched on their numeric id plus region, so values such as
``study00001_shoulder``, ``MURA-TRAIN-00001_shoulder`` or a path ending in
``study00001_shoulder/image00001.png`` all resolve to the same study.

MURA labels are *study-level*: every image of a study carries the study label.
The label is a general abnormal/normal flag from radiologist consensus, not a
specific fracture or tear diagnosis.

This module never downloads MURA, never accepts its agreement, and only reads a
local directory that the researcher obtained under the dataset's own terms.
"""
from __future__ import annotations

import csv
import re
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any

import numpy as np

from research.data.mrnet import DatasetError
from research.utils import utc_now

MURA_REGIONS = ["shoulder", "humerus", "elbow", "forearm", "wrist", "hand", "finger"]
_STUDY_RE = re.compile(r"^(?:.*?)(\d+)[_-]?([a-zA-Z]+)$")
_ID_HEADERS = ("study", "imageid", "image path", "image", "path", "study_id", "studyid")
_LABEL_HEADERS = ("label", "abnormal")
_IMAGE_EXT = {".png", ".jpg", ".jpeg", ".bmp", ".tif", ".tiff"}


@dataclass
class MuraStudy:
    study_id: str
    study_key: str
    split: str
    region: str
    path: str
    label: int | None
    images: list[str] = field(default_factory=list)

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

    def all_studies(self) -> list[MuraStudy]:
        out: list[MuraStudy] = []
        for split in self.splits:
            out.extend(self.splits[split])
        return out


def _norm_study(value: Any) -> str:
    """Reduce a study identifier or image path to ``<number>_<region>`` where possible."""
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


def _label_file_candidates(root: Path, dir_name: str) -> list[Path]:
    names = [
        f"{dir_name}_labeled_studies.csv",
        f"{dir_name}-labeled_studies.csv",
        f"{dir_name}_labels.csv",
        f"{dir_name}-labels.csv",
    ]
    for n in names:
        p = root / n
        if p.is_file():
            return [p]
    lower = {f.name.lower(): f for f in root.glob("*.csv") if f.is_file()}
    for n in names:
        if n.lower() in lower:
            return [lower[n.lower()]]
    return []


def _parse_label_file(path: Path, split: str, issues: list[dict]) -> dict[str, dict]:
    rows: dict[str, dict] = {}
    try:
        with open(path, newline="", encoding="utf-8-sig") as fh:
            reader = csv.DictReader(fh)
            raw_fields = [str(f).strip() for f in (reader.fieldnames or [])]
            lower_map = {f.lower(): f for f in raw_fields}
            id_field = next((lower_map[h] for h in _ID_HEADERS if h in lower_map), None)
            label_field = next((lower_map[h] for h in _LABEL_HEADERS if h in lower_map), None)
            if id_field is None or label_field is None:
                issues.append(
                    {
                        "severity": "error",
                        "code": "label_columns_missing",
                        "split": split,
                        "message": f"{path.name}: expected a study column and a label column; found {raw_fields}",
                    }
                )
                return rows
            for lineno, raw in enumerate(reader, start=2):
                row = {k.strip(): v for k, v in raw.items() if k is not None}
                raw_id = (row.get(id_field) or "").strip()
                if not raw_id:
                    issues.append({"severity": "warning", "code": "label_row_without_id", "split": split, "message": f"{path.name}:{lineno} has no study id"})
                    continue
                val = _parse_label_value(row.get(label_field))
                if val is None:
                    issues.append(
                        {
                            "severity": "warning",
                            "code": "invalid_label_row",
                            "split": split,
                            "message": f"{path.name}:{lineno} study {raw_id}: label '{row.get(label_field)}' is not 0/1",
                        }
                    )
                    continue
                key = _norm_study(raw_id)
                if not key:
                    continue
                if key in rows:
                    issues.append({"severity": "warning", "code": "duplicate_label_row", "split": split, "message": f"{path.name}:{lineno} duplicate study {raw_id}; first row kept"})
                    continue
                rows[key] = {"study_id": raw_id, "label": val}
    except Exception as exc:  # unreadable CSV
        issues.append({"severity": "error", "code": "label_file_unreadable", "split": split, "message": f"{path.name}: {type(exc).__name__}: {exc}"})
    return rows


def _region_from_study(name: str) -> str:
    low = name.lower()
    for r in MURA_REGIONS:
        if low.endswith(r) or low.endswith(f"_{r}") or f"_{r}_" in low:
            return r
    return "unknown"


def load_mura_index(dataset_cfg: dict) -> MuraIndex:
    """Scan a MURA root directory and build a study-level index. Raises DatasetError when unusable."""
    cfg = dataset_cfg
    root = Path(cfg["root"])
    if not root.exists() or not root.is_dir():
        raise DatasetError(f"Dataset root not found: {root}")
    index = MuraIndex(cfg=cfg, provenance=None)
    splits = cfg.get("splits") or {"train": "train", "val": "valid"}
    for split, dir_name in splits.items():
        index.splits[split] = []
        index.labels_available[split] = False
        split_dir = root / dir_name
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
        if not split_dir.is_dir():
            index.issues.append(
                {
                    "severity": "error" if split in ("train", "val") else "warning",
                    "code": "missing_split_dir",
                    "split": split,
                    "message": f"split directory '{dir_name}' is missing under the dataset root",
                }
            )
            continue
        seen: set[str] = set()
        for study_dir in sorted(p for p in split_dir.iterdir() if p.is_dir() and not p.name.startswith(".")):
            key = _norm_study(study_dir.name)
            row = label_rows.get(key)
            if index.labels_available[split] and row is None:
                index.issues.append(
                    {
                        "severity": "warning",
                        "code": "unlabeled_study",
                        "split": split,
                        "message": f"study folder '{study_dir.name}' has no label row; skipped",
                    }
                )
                continue
            images = sorted(str(p) for p in study_dir.iterdir() if p.is_file() and p.suffix.lower() in _IMAGE_EXT and not p.name.startswith("."))
            if not images:
                index.issues.append(
                    {
                        "severity": "warning",
                        "code": "study_without_images",
                        "split": split,
                        "message": f"study folder '{study_dir.name}' contains no image files; skipped",
                    }
                )
                continue
            if key in seen:
                index.issues.append({"severity": "warning", "code": "duplicate_study", "split": split, "message": f"duplicate study '{study_dir.name}'; skipped"})
                continue
            seen.add(key)
            index.splits[split].append(
                MuraStudy(
                    study_id=study_dir.name,
                    study_key=key,
                    split=split,
                    region=_region_from_study(study_dir.name),
                    path=str(study_dir),
                    label=(int(row["label"]) if row else None),
                    images=images,
                )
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
    # Study-level disjointness across splits.
    keys = {s: {st.study_key for st in studies} for s, studies in index.splits.items()}
    overlaps: list[dict] = []
    names = list(keys.keys())
    for i, a in enumerate(names):
        for b in names[i + 1 :]:
            for k in sorted(keys[a] & keys[b]):
                overlaps.append({"splits": [a, b], "study_key": k})
    disjoint = not overlaps
    if not disjoint:
        msg = f"split overlap detected: {len(overlaps)} study overlap(s) between train and evaluation splits"
        if cfg.get("strict_splits", True):
            raise DatasetError(msg + "; refusing to continue because this would leak data between development and evaluation")
        index.issues.append({"severity": "error", "code": "split_overlap", "message": msg})
    index.provenance = {"disjointness": {"checked": ["study_id"], "overlaps": overlaps, "disjoint": disjoint}}
    prov_path = root / "PROVENANCE.json"
    if prov_path.exists():
        from research.utils import read_json

        try:
            index.provenance = {**index.provenance, "file": read_json(prov_path)}
        except Exception:
            index.issues.append({"severity": "warning", "code": "bad_provenance", "message": "PROVENANCE.json could not be parsed"})
    return index


def summarize_mura_index(index: MuraIndex) -> dict:
    """Build a dataset summary with the same top-level keys as the MRNet summarize_index output."""
    cfg = index.cfg
    labels = index.labels
    splits_summary: dict[str, dict] = {}
    totals = {"studies": 0}
    files_total = files_ok = files_missing = files_malformed = 0
    overall = {lab: {"positive": 0, "negative": 0, "n": 0} for lab in labels}
    region_counts: dict[str, int] = {}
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
        for s in studies:
            region_counts[s.region] = region_counts.get(s.region, 0) + 1
            files_total += len(s.images)
            for img in s.images:
                p = Path(img)
                if not p.is_file():
                    files_missing += 1
                    continue
                if p.stat().st_size == 0:
                    files_malformed += 1
                    malformed.append({"exam_id": s.study_id, "plane": "frontal", "error": f"{p.name}: empty file"})
                else:
                    files_ok += 1
        totals["studies"] += len(studies)
        splits_summary[split] = {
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
        }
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
    dis = prov.get("disjointness") or {"checked": ["study_id"], "overlaps": [], "disjoint": True}
    dis_out = {
        "checked": dis.get("checked", ["study_id"]),
        "exam_id_overlaps": dis.get("overlaps", []),
        "patient_id_overlaps": [],
        "disjoint": dis.get("disjoint", True),
    }
    return {
        "dataset_id": index.id,
        "name": index.name,
        "version": index.version,
        "root": str(cfg["root"]),
        "format": "mura",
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
            "full_content_check": False,
            "sha256_recorded": False,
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
    """Flat per-study table for the dataset explorer (no pixel data)."""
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
    """Minimal study-level dataset (one sample per study image) for future training recipes.

    Returns ``image`` as a float32 tensor in [0, 1] (grayscale, resized to ``input_size``),
    the binary abnormal label and the study id. Kept separate from the MRNet PyTorch
    dataset because MURA is single-view radiography, not multi-plane slice volumes.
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
