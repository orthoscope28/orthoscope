"""MRNet-format dataset loading, validation and PyTorch datasets.

Expected on-disk layout (the official Stanford MRNet v1.0 layout)::

    <root>/
      train-labels.csv            # exam_id,abnormal,acl,meniscus
      valid-labels.csv            # tuning split (optional, hidden test may lack labels)
      train/{axial,coronal,sagittal}/<exam_id>.npy    # float arrays (slices, H, W)
      valid/{axial,coronal,sagittal}/<exam_id>.npy
      test/{axial,coronal,sagittal}/<exam_id>.npy

The loader does not download data. It only reads a local directory that the
researcher obtained under the dataset's own terms of use.
"""
from __future__ import annotations

import csv
import re
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any

import numpy as np
import torch
from torch.utils.data import DataLoader, Dataset

from research.config import LABELS
from research.preprocessing.transforms import PreprocessingError, augment_plane, preprocess_plane
from research.utils import utc_now, write_json


class DatasetError(RuntimeError):
    """Raised when a dataset directory cannot be used as configured."""


@dataclass
class PlaneFile:
    plane: str
    path: str | None = None
    exists: bool = False
    slices: int | None = None
    height: int | None = None
    width: int | None = None
    dtype: str | None = None
    error: str | None = None
    sha256: str | None = None
    stats: dict | None = None

    @property
    def usable(self) -> bool:
        return bool(self.exists and not self.error)

    def as_dict(self) -> dict:
        return {
            "plane": self.plane,
            "exists": self.exists,
            "usable": self.usable,
            "slices": self.slices,
            "height": self.height,
            "width": self.width,
            "dtype": self.dtype,
            "error": self.error,
        }


@dataclass
class ExamRecord:
    exam_id: str
    exam_key: str
    split: str
    plane_dir_name: str
    labels: dict[str, int] | None
    planes: dict[str, PlaneFile] = field(default_factory=dict)
    patient_id: str | None = None

    @property
    def available_planes(self) -> list[str]:
        return [p for p, f in self.planes.items() if f.usable]

    @property
    def missing_planes(self) -> list[str]:
        return [p for p, f in self.planes.items() if not f.usable]

    def label_vector(self, label_names: list[str] | None = None) -> list[int] | None:
        if self.labels is None:
            return None
        names = label_names or list(self.labels.keys())
        return [int(self.labels[n]) for n in names]


@dataclass
class DatasetIndex:
    cfg: dict
    splits: dict[str, list[ExamRecord]] = field(default_factory=dict)
    labels_available: dict[str, bool] = field(default_factory=dict)
    issues: list[dict] = field(default_factory=list)
    disjointness: dict = field(default_factory=dict)
    provenance: dict | None = None
    full_integrity: bool = False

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
        return list(self.cfg["planes"])

    @property
    def labels(self) -> list[str]:
        return list(self.cfg["labels"])

    @property
    def synthetic(self) -> bool:
        return bool(self.cfg.get("synthetic", False))

    @property
    def public_demo(self) -> bool:
        return bool(self.cfg.get("public_demo", False))

    @property
    def root(self) -> str:
        return self.cfg["root"]

    def all_exams(self) -> list[ExamRecord]:
        out: list[ExamRecord] = []
        for split in self.splits:
            out.extend(self.splits[split])
        return out

    def labeled_splits(self) -> list[str]:
        return [s for s in self.splits if self.labels_available.get(s)]

    def find(self, split: str, exam_id: str) -> ExamRecord | None:
        key = _norm_key(exam_id)
        for exam in self.splits.get(split, []):
            if exam.exam_key == key or exam.exam_id == str(exam_id):
                return exam
        return None


def _norm_key(value: Any) -> str:
    s = str(value).strip()
    try:
        f = float(s)
        if f.is_integer():
            return str(int(f))
    except (TypeError, ValueError):
        pass
    return s.lower()


def _extract_labels(row: dict, labels: list[str]) -> tuple[dict[str, int] | None, str | None]:
    out: dict[str, int] = {}
    for name in labels:
        if name not in row or row[name] is None:
            return None, f"missing label column '{name}'"
        raw = str(row[name]).strip()
        try:
            val = int(float(raw))
        except ValueError:
            return None, f"label '{name}' has non-numeric value '{raw}'"
        if val not in (0, 1):
            return None, f"label '{name}' has value {val}; expected 0 or 1"
        out[name] = val
    return out, None


def _inspect_header(pf: PlaneFile) -> None:
    if not pf.path:
        return
    try:
        arr = np.load(pf.path, mmap_mode="r")
        if not isinstance(arr, np.ndarray) or arr.ndim != 3:
            pf.error = f"expected a 3D array (slices, height, width); got shape {getattr(arr, 'shape', '?')}"
            return
        s, h, w = (int(x) for x in arr.shape)
        pf.slices, pf.height, pf.width, pf.dtype = s, h, w, str(arr.dtype)
        if arr.dtype.kind not in "fiu":
            pf.error = f"unsupported dtype {arr.dtype}"
        elif s < 2:
            pf.error = f"only {s} slice(s); at least 2 are required"
        elif h < 16 or w < 16:
            pf.error = f"spatial size {h}x{w} is too small"
    except Exception as exc:  # corrupt / truncated npy file
        pf.error = f"could not read array: {type(exc).__name__}: {exc}"


def _inspect_full(pf: PlaneFile) -> None:
    from research.utils import sha256_file

    if not pf.path or pf.error:
        return
    try:
        arr = np.load(pf.path, mmap_mode="r")
        finite = True
        mins, maxs, sums, count = float("inf"), float("-inf"), 0.0, 0
        for i in range(arr.shape[0]):
            sl = np.asarray(arr[i], dtype=np.float64)
            if not np.isfinite(sl).all():
                finite = False
                break
            mins = min(mins, float(sl.min()))
            maxs = max(maxs, float(sl.max()))
            sums += float(sl.sum())
            count += sl.size
        if not finite:
            pf.error = "array contains NaN or infinite intensities"
            return
        pf.stats = {
            "min": round(mins, 4),
            "max": round(maxs, 4),
            "mean": round(sums / max(count, 1), 4),
        }
        pf.sha256 = sha256_file(pf.path)
    except Exception as exc:
        pf.error = f"integrity check failed: {type(exc).__name__}: {exc}"


def check_split_disjointness(splits: dict[str, list[ExamRecord]]) -> dict:
    """Verify that no exam ID or patient ID appears in two different splits."""
    exam_overlaps: list[dict] = []
    patient_overlaps: list[dict] = []
    names = list(splits.keys())
    for i, a in enumerate(names):
        for b in names[i + 1 :]:
            keys_a = {e.exam_key for e in splits[a]}
            keys_b = {e.exam_key for e in splits[b]}
            for k in sorted(keys_a & keys_b):
                exam_overlaps.append({"splits": [a, b], "exam_key": k})
            pats_a = {e.patient_id for e in splits[a] if e.patient_id}
            pats_b = {e.patient_id for e in splits[b] if e.patient_id}
            for p in sorted(pats_a & pats_b):
                patient_overlaps.append({"splits": [a, b], "patient_id": p})
    return {
        "checked": ["exam_id", "patient_id (when provided in labels CSV)"],
        "exam_id_overlaps": exam_overlaps,
        "patient_id_overlaps": patient_overlaps,
        "disjoint": not exam_overlaps and not patient_overlaps,
    }


def _label_file_candidates(root: Path, dir_name: str, label: str) -> list[Path]:
    """Locate a per-condition label CSV such as ``train-abnormal.csv`` or ``train_abnormal.csv``."""
    names = [f"{dir_name}-{label}.csv", f"{dir_name}_{label}.csv"]
    for n in names:
        p = root / n
        if p.is_file():
            return [p]
    lower = {f.name.lower(): f for f in root.glob("*.csv") if f.is_file()}
    for n in names:
        if n.lower() in lower:
            return [lower[n.lower()]]
    return []


def _parse_combined_label_file(path: Path, labels: list[str], split: str, issues: list[dict]) -> dict[str, dict] | None:
    """Parse a combined labels CSV with an ID column (``exam_id``, ``Case`` or ``id``) and one column per label."""
    rows: dict[str, dict] = {}
    try:
        with open(path, newline="", encoding="utf-8-sig") as fh:
            reader = csv.DictReader(fh)
            raw_fields = [f.strip() for f in (reader.fieldnames or [])]
            lower_map = {f.lower(): f for f in raw_fields}
            id_field = next((lower_map[c] for c in ("exam_id", "case", "id") if c in lower_map), None)
            label_fields = {lab: lower_map.get(lab.lower()) for lab in labels}
            missing_cols = ([id_field] if id_field is None else []) + [lab for lab, f in label_fields.items() if f is None]
            if id_field is None or missing_cols:
                issues.append(
                    {
                        "severity": "error",
                        "code": "label_columns_missing",
                        "split": split,
                        "message": f"{path.name}: missing columns {missing_cols}",
                    }
                )
                return None
            for lineno, raw in enumerate(reader, start=2):
                row = {k.strip(): v for k, v in raw.items() if k is not None}
                raw_id = (row.get(id_field) or "").strip()
                if not raw_id:
                    issues.append(
                        {"severity": "warning", "code": "label_row_without_id", "split": split, "message": f"{path.name}:{lineno} has no exam id"}
                    )
                    continue
                values = {lab: row.get(label_fields[lab]) for lab in labels}
                vec, err = _extract_labels(values, labels)
                if err:
                    issues.append(
                        {"severity": "warning", "code": "invalid_label_row", "split": split, "message": f"{path.name}:{lineno} exam {raw_id}: {err}"}
                    )
                    continue
                key = _norm_key(raw_id)
                if key in rows:
                    issues.append(
                        {"severity": "warning", "code": "duplicate_label_row", "split": split, "message": f"{path.name}:{lineno} duplicate exam_id {raw_id}; first row kept"}
                    )
                    continue
                patient = (row.get("patient_id") or "").strip() or None
                rows[key] = {"exam_id": raw_id, "labels": vec, "patient_id": patient}
    except Exception as exc:
        issues.append({"severity": "error", "code": "label_file_unreadable", "split": split, "message": f"{path.name}: {exc}"})
        return None
    return rows


def _parse_per_condition_label_files(
    root: Path, dir_name: str, labels: list[str], split: str, issues: list[dict]
) -> tuple[dict[str, dict], bool, bool]:
    """Load official MRNet-style per-condition label CSV files (e.g. ``train-abnormal.csv``, ``train-acl.csv``, ``train-meniscus.csv``).

    Each file has two columns: exam identifier and a 0/1 label value. The official archive ships these files without a
    header; an optional header row such as ``Case,Abnormal`` is tolerated.
    Returns ``(rows, labels_available, found_any)``.
    """
    files: dict[str, Path | None] = {}
    for lab in labels:
        cands = _label_file_candidates(root, dir_name, lab)
        files[lab] = cands[0] if cands else None
    found = [lab for lab, p in files.items() if p is not None]
    if not found:
        return {}, False, False
    missing = [lab for lab in labels if files[lab] is None]
    if missing:
        issues.append(
            {
                "severity": "error",
                "code": "label_files_incomplete",
                "split": split,
                "message": f"per-condition label files found for {found} but missing for {missing}; expected '{dir_name}-<label>.csv' for every label",
            }
        )
        return {}, False, True
    merged: dict[str, dict] = {}
    ok = True
    for lab in labels:
        path = files[lab]
        if path is None:  # pragma: no cover - guarded by the missing check above
            continue
        try:
            with open(path, newline="", encoding="utf-8-sig") as fh:
                for lineno, raw in enumerate(csv.reader(fh), start=1):
                    cells = [c.strip() for c in raw]
                    if not cells or all(not c for c in cells):
                        continue
                    if len(cells) < 2:
                        issues.append(
                            {"severity": "warning", "code": "invalid_label_row", "split": split, "message": f"{path.name}:{lineno} expected 2 columns (exam_id, label)"}
                        )
                        continue
                    raw_id, raw_val = cells[0], cells[1]
                    try:
                        val = float(raw_val)
                    except ValueError:
                        if lineno == 1:
                            continue  # tolerate a header row such as "Case,Abnormal"
                        issues.append(
                            {
                                "severity": "warning",
                                "code": "invalid_label_row",
                                "split": split,
                                "message": f"{path.name}:{lineno} exam {raw_id}: label '{lab}' has non-numeric value '{raw_val}'",
                            }
                        )
                        continue
                    ival = int(val)
                    if val != ival or ival not in (0, 1):
                        issues.append(
                            {
                                "severity": "warning",
                                "code": "invalid_label_row",
                                "split": split,
                                "message": f"{path.name}:{lineno} exam {raw_id}: label '{lab}' has value {raw_val}; expected 0 or 1",
                            }
                        )
                        continue
                    key = _norm_key(raw_id)
                    ent = merged.setdefault(key, {"exam_id": raw_id, "labels": {}, "patient_id": None})
                    if lab in ent["labels"]:
                        if ent["labels"][lab] != ival:
                            issues.append(
                                {"severity": "warning", "code": "duplicate_label_row", "split": split, "message": f"{path.name}:{lineno} duplicate exam_id {raw_id}; first row kept"}
                            )
                        continue
                    ent["labels"][lab] = ival
        except Exception as exc:
            ok = False
            issues.append({"severity": "error", "code": "label_file_unreadable", "split": split, "message": f"{path.name}: {exc}"})
    complete = {k: v for k, v in merged.items() if len(v["labels"]) == len(labels)}
    incomplete = len(merged) - len(complete)
    if incomplete:
        issues.append(
            {
                "severity": "warning",
                "code": "incomplete_label_rows",
                "split": split,
                "message": f"{incomplete} exam(s) are missing from at least one per-condition label file and were skipped",
            }
        )
    return complete, ok and bool(complete), True


def _load_split_labels(root: Path, dir_name: str, label_pattern: str, labels: list[str], split: str) -> tuple[dict[str, dict], bool, list[dict]]:
    """Load labels for one split: first a combined ``{split}-labels.csv``, else official per-condition CSV files."""
    issues: list[dict] = []
    combined = root / label_pattern.format(split=dir_name)
    if combined.is_file():
        rows = _parse_combined_label_file(combined, labels, split, issues)
        if rows is None:
            return {}, False, issues
        return rows, True, issues
    rows, available, found_any = _parse_per_condition_label_files(root, dir_name, labels, split, issues)
    if found_any:
        return rows, available, issues
    issues.append(
        {
            "severity": "info",
            "code": "no_label_file",
            "split": split,
            "message": f"no label file '{combined.name}' or per-condition files '{dir_name}-<label>.csv' for split '{split}'; exams are indexed without labels",
        }
    )
    return {}, False, issues


def load_dataset_index(dataset_cfg: dict, full_integrity: bool = False) -> DatasetIndex:
    """Scan a dataset root, validate files, and build a split/exam index.

    Missing individual plane files are tolerated and recorded (handled with
    masks downstream). Missing split directories, unreadable files and label
    errors are recorded as issues. Overlapping splits raise ``DatasetError``
    when ``strict_splits`` is enabled.
    """
    cfg = dataset_cfg
    root = Path(cfg["root"])
    planes: list[str] = list(cfg["planes"])
    labels: list[str] = list(cfg["labels"])
    label_pattern: str = cfg.get("label_file", "{split}-labels.csv")

    index = DatasetIndex(cfg=cfg, provenance=None, full_integrity=full_integrity)
    if not root.exists():
        raise DatasetError(f"Dataset root not found: {root}")

    prov_path = root / "PROVENANCE.json"
    if prov_path.exists():
        from research.utils import read_json

        try:
            index.provenance = read_json(prov_path)
        except Exception:
            index.issues.append({"severity": "warning", "code": "bad_provenance", "message": "PROVENANCE.json could not be parsed"})

    for split, dir_name in cfg["splits"].items():
        split_dir = root / dir_name
        index.splits[split] = []
        index.labels_available[split] = False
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

        # --- labels ------------------------------------------------------
        # Accepts either a combined ``{split}-labels.csv`` (columns exam_id|Case, labels...) or the official
        # MRNet per-condition files ``train-abnormal.csv``, ``train-acl.csv``, ``train-meniscus.csv`` (and valid-*).
        label_rows, labels_ok, label_issues = _load_split_labels(root, dir_name, label_pattern, labels, split)
        index.labels_available[split] = labels_ok
        index.issues.extend(label_issues)

        # --- plane files -------------------------------------------------
        file_maps: dict[str, dict[str, Path]] = {p: {} for p in planes}
        for plane in planes:
            pdir = split_dir / plane
            if not pdir.is_dir():
                index.issues.append(
                    {
                        "severity": "warning",
                        "code": "missing_plane_dir",
                        "split": split,
                        "plane": plane,
                        "message": f"plane directory '{dir_name}/{plane}' is missing; all exams in '{split}' lack this plane",
                    }
                )
                continue
            for f in sorted(pdir.glob("*.npy")):
                if f.name.startswith("."):
                    continue
                file_maps[plane][_norm_key(f.stem)] = f

        all_keys: set[str] = set()
        for plane in planes:
            all_keys.update(file_maps[plane].keys())
        if index.labels_available[split]:
            all_keys.update(label_rows.keys())

        def sort_key(k: str):
            return (0, int(k), "") if re.fullmatch(r"-?\d+", k) else (1, 0, k)

        for key in sorted(all_keys, key=sort_key):
            row = label_rows.get(key)
            if index.labels_available[split] and row is None:
                index.issues.append(
                    {"severity": "warning", "code": "unlabeled_exam", "split": split, "message": f"exam files for '{key}' have no label row; exam skipped"}
                )
                continue
            exam = ExamRecord(
                exam_id=(row["exam_id"] if row else next((fm[key].stem for fm in file_maps.values() if key in fm), key)),
                exam_key=key,
                split=split,
                plane_dir_name=dir_name,
                labels=(dict(row["labels"]) if row else None),
                patient_id=(row.get("patient_id") if row else None),
            )
            for plane in planes:
                path = file_maps[plane].get(key)
                pf = PlaneFile(plane=plane, path=(str(path) if path else None), exists=path is not None)
                if path is not None:
                    _inspect_header(pf)
                    if full_integrity:
                        _inspect_full(pf)
                exam.planes[plane] = pf
            if not exam.available_planes:
                index.issues.append(
                    {"severity": "warning", "code": "exam_without_usable_plane", "split": split, "message": f"exam {exam.exam_id} has no usable plane file; exam skipped"}
                )
                continue
            if exam.missing_planes:
                index.issues.append(
                    {
                        "severity": "info",
                        "code": "missing_plane",
                        "split": split,
                        "message": f"exam {exam.exam_id} is missing plane(s): {', '.join(exam.missing_planes)}",
                    }
                )
            index.splits[split].append(exam)

    index.disjointness = check_split_disjointness(index.splits)
    if not index.disjointness["disjoint"]:
        msg = (
            f"split overlap detected: {len(index.disjointness['exam_id_overlaps'])} exam-ID overlap(s), "
            f"{len(index.disjointness['patient_id_overlaps'])} patient-ID overlap(s)"
        )
        if cfg.get("strict_splits", True):
            raise DatasetError(msg + "; refusing to continue because this would leak data between development and evaluation")
        index.issues.append({"severity": "error", "code": "split_overlap", "message": msg})
    return index


def _slice_stats(values: list[int]) -> dict | None:
    if not values:
        return None
    arr = np.asarray(values, dtype=float)
    return {
        "min": int(arr.min()),
        "median": float(np.median(arr)),
        "mean": round(float(arr.mean()), 2),
        "max": int(arr.max()),
        "total": int(arr.sum()),
        "n": int(arr.size),
    }


def summarize_index(index: DatasetIndex) -> dict:
    """Build a reproducible dataset summary from an index (no fabricated numbers)."""
    cfg = index.cfg
    labels = index.labels
    splits_summary: dict[str, dict] = {}
    totals = {"exams": 0, "all_planes": 0, "missing_plane": 0}
    slice_counts: list[int] = []
    files_total = files_ok = files_missing = files_malformed = 0
    overall = {lab: {"positive": 0, "negative": 0, "n": 0} for lab in labels}

    for split, exams in index.splits.items():
        labeled = [e for e in exams if e.labels is not None]
        counts = {}
        for lab in labels:
            pos = sum(int(e.labels[lab]) for e in labeled)
            n = len(labeled)
            counts[lab] = {
                "positive": pos,
                "negative": n - pos,
                "n": n,
                "prevalence": round(pos / n, 4) if n else None,
            }
            overall[lab]["positive"] += pos
            overall[lab]["n"] += n
        for lab in labels:
            overall[lab]["negative"] = overall[lab]["n"] - overall[lab]["positive"]
        co = None
        if labeled and "acl" in labels and "meniscus" in labels:
            both = sum(int(e.labels["acl"] and e.labels["meniscus"]) for e in labeled)
            co = {"acl_and_meniscus": both}
        planes_available = {p: 0 for p in index.planes}
        missing_counts = {p: 0 for p in index.planes}
        malformed = []
        split_slices: list[int] = []
        for e in exams:
            for p in index.planes:
                pf = e.planes.get(p)
                if pf is None:
                    continue
                files_total += 1
                if pf.usable:
                    files_ok += 1
                    planes_available[p] += 1
                    if pf.slices:
                        split_slices.append(pf.slices)
                else:
                    if pf.exists and pf.error:
                        files_malformed += 1
                        pdir_name = cfg["splits"].get(split, split)
                        malformed.append({"exam_id": e.exam_id, "plane": p, "error": pf.error})
                    else:
                        files_missing += 1
                        missing_counts[p] += 1
            if e.missing_planes:
                totals["missing_plane"] += 1
            else:
                totals["all_planes"] += 1
        totals["exams"] += len(exams)
        slice_counts.extend(split_slices)
        splits_summary[split] = {
            "dir": cfg["splits"].get(split, split),
            "labels_available": bool(index.labels_available.get(split)),
            "n_exams": len(exams),
            "n_labeled": len(labeled),
            "label_counts": counts,
            "co_occurrence": co,
            "planes_available": planes_available,
            "missing_plane_counts": missing_counts,
            "exams_missing_any_plane": sum(1 for e in exams if e.missing_planes),
            "slice_stats": _slice_stats(split_slices),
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

    return {
        "dataset_id": index.id,
        "name": index.name,
        "version": index.version,
        "root": str(cfg["root"]),
        "format": cfg.get("format", "mrnet"),
        "modality": cfg.get("modality", "MRI"),
        "anatomy": cfg.get("anatomy", "knee"),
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
        "total_exams": totals["exams"],
        "exams_with_all_planes": totals["all_planes"],
        "exams_missing_plane": totals["missing_plane"],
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
        },
        "slice_stats": _slice_stats(slice_counts),
        "disjointness": index.disjointness,
        "provenance": index.provenance,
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


def exam_rows(index: DatasetIndex) -> list[dict]:
    """Flat per-exam table for the dataset explorer (restricted for real data)."""
    rows: list[dict] = []
    for split, exams in index.splits.items():
        for e in exams:
            rows.append(
                {
                    "exam_id": e.exam_id,
                    "split": split,
                    "labels": e.labels,
                    "patient_id": e.patient_id,
                    "planes": {p: e.planes[p].as_dict() for p in index.planes if p in e.planes},
                    "missing_planes": e.missing_planes,
                    "n_slices_total": sum(e.planes[p].slices or 0 for p in e.available_planes),
                    "status": "complete" if not e.missing_planes else "missing_plane",
                }
            )
    return rows


# ---------------------------------------------------------------------------
# PyTorch datasets
# ---------------------------------------------------------------------------

def collate_exams(batch: list[dict]) -> dict:
    """Pad variable-length slice stacks and build masks.

    Returns ``slices`` of shape (B, P, S_max, 1, H, W), boolean ``plane_mask``
    (B, P) and ``slice_mask`` (B, P, S_max), float ``labels`` (B, L) and exam IDs.
    """
    b = len(batch)
    planes = len(batch[0]["slices"])
    labels = torch.stack([item["labels"] for item in batch], dim=0)
    label_available = torch.tensor([item["label_available"] for item in batch], dtype=torch.bool)
    exam_ids = [item["exam_id"] for item in batch]

    hw = None
    for item in batch:
        for t in item["slices"]:
            if t is not None and t.numel() > 0:
                hw = t.shape[-2:]
                break
        if hw:
            break
    if hw is None:
        hw = (1, 1)
    s_max = 1
    for item in batch:
        for t in item["slices"]:
            if t is not None and t.numel() > 0:
                s_max = max(s_max, int(t.shape[0]))

    slices = torch.zeros((b, planes, s_max, 1, int(hw[0]), int(hw[1])), dtype=torch.float32)
    plane_mask = torch.zeros((b, planes), dtype=torch.bool)
    slice_mask = torch.zeros((b, planes, s_max), dtype=torch.bool)
    for i, item in enumerate(batch):
        for p, t in enumerate(item["slices"]):
            if t is None or t.numel() == 0:
                continue
            n = int(t.shape[0])
            slices[i, p, :n, 0] = t[:, 0]
            plane_mask[i, p] = True
            slice_mask[i, p, :n] = True
    return {
        "slices": slices,
        "plane_mask": plane_mask,
        "slice_mask": slice_mask,
        "labels": labels,
        "label_available": label_available,
        "exam_ids": exam_ids,
    }


class MRNetExamDataset(Dataset):
    """Exam-level multi-label dataset over a validated MRNet index."""

    def __init__(
        self,
        index: DatasetIndex,
        split: str,
        planes: list[str] | None = None,
        preprocessing: dict | None = None,
        input_size: int = 96,
        training: bool = False,
        seed: int = 42,
        cache_max_mb: float = 600.0,
    ):
        if split not in index.splits:
            raise DatasetError(f"split '{split}' is not part of dataset '{index.id}'")
        self.index = index
        self.split = split
        self.planes = list(planes or index.planes)
        unknown = [p for p in self.planes if p not in index.planes]
        if unknown:
            raise DatasetError(f"model requests plane(s) {unknown} that dataset '{index.id}' does not provide ({index.planes})")
        self.exams = [e for e in index.splits[split] if any(p in e.available_planes for p in self.planes)]
        self.pp = dict(preprocessing or {})
        self.input_size = int(input_size)
        self.training = bool(training)
        self.augment_cfg = dict((self.pp.get("augment") or {}) if self.training else {})
        self.augment_cfg.setdefault("enabled", False)
        self.seed = int(seed)
        self.epoch = 0
        self.generator = torch.Generator()
        self.generator.manual_seed(self.seed)

        est_bytes = 0
        for e in self.exams:
            for p in self.planes:
                pf = e.planes.get(p)
                if pf is not None and pf.usable and pf.slices:
                    est_bytes += pf.slices * self.input_size * self.input_size * 4
        self.cache_enabled = est_bytes <= cache_max_mb * 1024 * 1024
        self._cache: dict[int, list[torch.Tensor | None]] = {}
        self.skipped_missing_plane_exams = sum(1 for e in index.splits[split] if not any(p in e.available_planes for p in self.planes))

    def __len__(self) -> int:
        return len(self.exams)

    def set_epoch(self, epoch: int) -> None:
        self.epoch = int(epoch)
        self.generator.manual_seed(self.seed * 1000 + self.epoch)

    def _base_planes(self, idx: int) -> list[torch.Tensor | None]:
        if idx in self._cache:
            return self._cache[idx]
        exam = self.exams[idx]
        out: list[torch.Tensor | None] = []
        for plane in self.planes:
            pf = exam.planes.get(plane)
            t = None
            if pf is not None and pf.usable and pf.path:
                try:
                    arr = np.load(pf.path, mmap_mode="r")
                    t = preprocess_plane(np.asarray(arr), self.pp, self.input_size)
                except (PreprocessingError, ValueError, OSError):
                    t = None
            out.append(t)
        if self.cache_enabled:
            self._cache[idx] = out
        return out

    def __getitem__(self, idx: int) -> dict:
        exam = self.exams[idx]
        base = self._base_planes(idx)
        tensors: list[torch.Tensor | None] = []
        for t in base:
            if t is None:
                tensors.append(None)
                continue
            if self.training and self.augment_cfg.get("enabled", False):
                tensors.append(augment_plane(t.clone(), self.augment_cfg, self.generator))
            else:
                tensors.append(t)
        vec = exam.label_vector(self.index.labels)
        return {
            "exam_id": exam.exam_id,
            "exam_key": exam.exam_key,
            "slices": tensors,
            "labels": torch.tensor(vec if vec is not None else [0.0] * len(self.index.labels), dtype=torch.float32),
            "label_available": vec is not None,
        }


def make_loader(
    dataset: MRNetExamDataset,
    batch_size: int = 8,
    shuffle: bool = False,
    num_workers: int = 0,
    seed: int = 42,
) -> DataLoader:
    gen = torch.Generator()
    gen.manual_seed(seed)
    return DataLoader(
        dataset,
        batch_size=batch_size,
        shuffle=shuffle,
        num_workers=int(num_workers),
        collate_fn=collate_exams,
        generator=gen,
        drop_last=False,
    )


__all__ = [
    "DatasetError",
    "DatasetIndex",
    "ExamRecord",
    "PlaneFile",
    "MRNetExamDataset",
    "check_split_disjointness",
    "collate_exams",
    "exam_rows",
    "load_dataset_index",
    "make_loader",
    "summarize_index",
    "write_json",
]
