"""Research case browser and MRI slice service (public demo: synthetic fixture only)."""
from __future__ import annotations

import base64
from pathlib import Path

import numpy as np

from backend.config import Settings
from backend.errors import APIError
from backend.services.datasets import DatasetService
from research.config import PLANE_DISPLAY, SPLIT_ALIASES
from research.preprocessing.transforms import PreprocessingError, preprocess_plane

CASE_NOTE = "Research visualization only. Pixel data is served exclusively from authorized local research datasets."
DEFAULT_SPLIT_ORDER = ["test", "val", "train"]


class CaseService:
    def __init__(self, settings: Settings, datasets: DatasetService):
        self.settings = settings
        self.datasets = datasets

    @staticmethod
    def case_id(dataset_id: str, split: str, exam_id: str) -> str:
        return f"{dataset_id}:{split}:{exam_id}"

    # ------------------------------------------------------------------ helpers
    def _parse(self, case_id: str):
        parts = str(case_id).split(":")
        if len(parts) < 3:
            raise APIError(404, "not_found", f"Research case '{case_id}' was not found.")
        dataset_id, split_raw, exam_id = parts[0], parts[1], ":".join(parts[2:])
        cfg = self.datasets.get_config(dataset_id)
        if cfg is None:
            raise APIError(404, "not_found", f"Research case '{case_id}' was not found.")
        index, cfg = self.datasets.get_index(dataset_id)
        if index is None:
            raise APIError(409, "conflict", f"Dataset '{dataset_id}' is not available in this environment.")
        if not hasattr(index, "find"):
            raise APIError(409, "not_supported", f"Slice viewing is not implemented for dataset format '{cfg.get('format', 'mrnet')}' yet.")
        split = SPLIT_ALIASES.get(str(split_raw).lower(), str(split_raw).lower())
        exam = index.find(split, exam_id)
        if exam is None:
            raise APIError(404, "not_found", f"Research case '{case_id}' was not found.")
        return cfg, index, split, exam

    @staticmethod
    def _check_access(cfg: dict, research_access: bool) -> None:
        if not cfg.get("public_demo") and not research_access:
            raise APIError(
                403,
                "research_access_required",
                f"Dataset '{cfg['id']}' is a restricted research dataset. Case data requires the authorized local research environment or a research token.",
            )

    def _case_dict(self, cfg: dict, index, split: str, exam) -> dict:
        return {
            "case_id": self.case_id(cfg["id"], split, exam.exam_id),
            "dataset_id": cfg["id"],
            "exam_id": exam.exam_id,
            "split": split,
            "labels": exam.labels,
            "planes_available": exam.available_planes,
            "missing_planes": exam.missing_planes,
            "slices": {p: int(exam.planes[p].slices or 0) for p in index.planes if p in exam.planes},
            "synthetic": bool(cfg.get("synthetic")),
            "public_demo": bool(cfg.get("public_demo")),
            "n_slices_total": int(sum(exam.planes[p].slices or 0 for p in exam.available_planes)),
            "status": "complete" if not exam.missing_planes else "missing_plane",
        }

    # ------------------------------------------------------------------ list
    def list_cases(
        self,
        *,
        dataset_id: str | None,
        split: str | None,
        label: str | None,
        plane: str | None,
        q: str | None = None,
        limit: int,
        offset: int,
        research_access: bool,
    ) -> dict:
        if not dataset_id:
            cards = self.datasets.list_cards()
            available = [c for c in cards if c["status"] == "available"]
            pool = [c for c in available if c["access"] == "public_demo"] or available
            if not pool:
                raise APIError(404, "not_found", "No research dataset is available in this environment.")
            dataset_id = pool[0]["id"]
        cfg = self.datasets.get_config(dataset_id)
        if cfg is None:
            raise APIError(404, "not_found", f"Dataset '{dataset_id}' was not found.")
        self._check_access(cfg, research_access)
        index, cfg = self.datasets.get_index(dataset_id)
        if index is None:
            raise APIError(409, "conflict", f"Dataset '{dataset_id}' is not available in this environment.")
        if not hasattr(index, "find"):
            raise APIError(409, "not_supported", f"Case browsing is not implemented for dataset format '{cfg.get('format', 'mrnet')}' yet.")

        if split:
            split = SPLIT_ALIASES.get(str(split).lower(), str(split).lower())
            if split not in index.splits:
                raise APIError(400, "validation_error", f"Split '{split}' is not defined for dataset '{dataset_id}'.", {"allowed": sorted(index.splits)})
        if label and label not in index.labels:
            raise APIError(400, "validation_error", f"Label '{label}' is not defined for dataset '{dataset_id}'.", {"allowed": list(index.labels)})
        if plane and plane.lower() not in index.planes:
            raise APIError(400, "validation_error", f"Plane '{plane}' is not defined for dataset '{dataset_id}'.", {"allowed": list(index.planes)})
        plane = plane.lower() if plane else None
        query = (q or "").strip().lower() or None

        order = [split] if split else [s for s in DEFAULT_SPLIT_ORDER if s in index.splits] + [s for s in index.splits if s not in DEFAULT_SPLIT_ORDER]
        cases: list[dict] = []
        for s in order:
            for exam in index.splits.get(s, []):
                if label and (exam.labels is None or int(exam.labels.get(label, 0)) != 1):
                    continue
                if plane and plane not in exam.available_planes:
                    continue
                case = self._case_dict(cfg, index, s, exam)
                if query and query not in str(exam.exam_id).lower() and query not in case["case_id"].lower():
                    continue
                cases.append(case)
        total = len(cases)
        return {
            "dataset_id": dataset_id,
            "synthetic": bool(cfg.get("synthetic")),
            "public_demo": bool(cfg.get("public_demo")),
            "total": total,
            "limit": limit,
            "offset": offset,
            "access_note": "Showing public demonstration cases (synthetic fixture; no patient data)."
            if cfg.get("public_demo")
            else "Showing cases from the authorized research environment.",
            "cases": cases[offset : offset + limit],
        }

    # ------------------------------------------------------------------ slices
    def get_slices(self, case_id: str, plane: str | None, view: str | None, research_access: bool) -> dict:
        cfg, index, split, exam = self._parse(case_id)
        self._check_access(cfg, research_access)
        view = (view or "raw").lower()
        if view not in ("raw", "preprocessed"):
            raise APIError(400, "validation_error", "Parameter 'view' must be 'raw' or 'preprocessed'.", {"allowed": ["raw", "preprocessed"]})
        if not plane:
            raise APIError(400, "validation_error", "Query parameter 'plane' is required.", {"allowed": list(index.planes)})
        plane = str(plane).lower()
        if plane not in index.planes:
            raise APIError(400, "validation_error", f"Plane '{plane}' is not defined for dataset '{cfg['id']}'.", {"allowed": list(index.planes)})
        pf = exam.planes.get(plane)
        if pf is None or not pf.usable or not pf.path:
            raise APIError(
                404,
                "plane_unavailable",
                f"Plane '{plane}' is not available for exam {exam.exam_id}.",
                {"plane": plane, "missing_planes": exam.missing_planes, "available_planes": exam.available_planes},
            )
        try:
            arr = np.asarray(np.load(pf.path, mmap_mode="r"), dtype=np.float32)
        except Exception as exc:
            raise APIError(404, "plane_unavailable", f"Plane '{plane}' could not be read: {type(exc).__name__}", {"plane": plane, "missing_planes": exam.missing_planes})
        if arr.ndim != 3 or arr.shape[0] < 1 or arr.shape[1] < 2 or arr.shape[2] < 2:
            raise APIError(404, "plane_unavailable", f"Plane '{plane}' has an unsupported array shape.", {"plane": plane, "missing_planes": exam.missing_planes})
        if not np.isfinite(arr).all():
            raise APIError(404, "plane_unavailable", f"Plane '{plane}' contains non-finite intensities and was rejected.", {"plane": plane, "missing_planes": exam.missing_planes})

        preprocessing_payload = None
        if view == "preprocessed":
            ent = self.datasets._scan(cfg)
            pp = (ent["summary"] or {}).get("preprocessing_preview") or self.datasets._preprocessing_defaults()
            preview_size = int(pp.get("input_size", 80))
            try:
                tensor = preprocess_plane(arr, pp, preview_size)
            except PreprocessingError as exc:
                raise APIError(404, "plane_unavailable", f"Plane '{plane}' could not be preprocessed: {exc}", {"plane": plane, "missing_planes": exam.missing_planes})
            values = np.ascontiguousarray(tensor[:, 0].detach().cpu().numpy().astype(np.float32))
            data_min, data_max = 0.0, 1.0
            pct = pp.get("percentile") or [0.5, 99.5]
            cap = pp.get("max_slices")
            cap_txt = f"even subsampling to at most {int(cap)} slices per plane; " if cap else ""
            preprocessing_payload = {
                "intensity": pp.get("intensity", "percentile"),
                "percentile": list(pct),
                "max_slices": cap,
                "input_size": preview_size,
                "applied_input_size": int(values.shape[-1]),
                "description": (
                    f"Per-slice {pp.get('intensity', 'percentile')} intensity normalization (percentiles {pct[0]}-{pct[1]}) scaled to [0, 1]; "
                    f"{cap_txt}bilinear resize to {values.shape[-1]}×{values.shape[-1]}. This mirrors the preprocessing protocol used by the "
                    "experiment configurations and by the model explanation maps, so slices align with Grad-CAM overlays. "
                    "Training-time augmentation is never applied here."
                ),
            }
            dtype_out = "float32"
        else:
            values = np.ascontiguousarray(arr.astype(np.float32))
            data_min, data_max = float(values.min()), float(values.max())
            dtype_out = "float32"

        s, h, w = (int(x) for x in values.shape)
        dmin = float(values.min())
        dmax = float(values.max())
        span = data_max - data_min
        if span <= 1e-12:
            span = 1.0
        quant = np.clip(np.rint((values.astype(np.float64) - data_min) / span * 65535.0), 0.0, 65535.0).astype("<u2")
        encoded = base64.b64encode(quant.tobytes()).decode("ascii")
        return {
            "case_id": self.case_id(cfg["id"], split, exam.exam_id),
            "exam_id": exam.exam_id,
            "dataset_id": cfg["id"],
            "split": split,
            "plane": plane,
            "plane_display": PLANE_DISPLAY.get(plane, plane.title()),
            "view": view,
            "n_slices": s,
            "shape": [s, h, w],
            "dtype": dtype_out,
            "encoding": "uint16-le-base64",
            "scale": {
                "min": round(data_min, 6),
                "max": round(data_max, 6),
                "data_min": round(data_min, 6),
                "data_max": round(data_max, 6),
                "bits": 16,
            },
            "data": encoded,
            "intensity": {
                "min": round(dmin, 5),
                "max": round(dmax, 5),
                "mean": round(float(values.mean()), 5),
                "std": round(float(values.std()), 5),
            },
            "plane_available": True,
            "planes_available": exam.available_planes,
            "missing_planes": exam.missing_planes,
            "labels": exam.labels,
            "synthetic": bool(cfg.get("synthetic")),
            "public_demo": bool(cfg.get("public_demo")),
            "preprocessing": preprocessing_payload,
            "note": CASE_NOTE,
        }
