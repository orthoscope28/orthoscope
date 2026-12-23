"""Research case browser, MRI slice-series service and radiograph study-image service.

Public demo: synthetic public-demo datasets only. Restricted datasets need research
access. Dataset formats advertise what they support through
``research.data.adapters.dataset_adapter`` (no ``hasattr`` probing).
"""
from __future__ import annotations

import base64
from pathlib import Path
from urllib.parse import quote

import numpy as np

from backend.config import Settings
from backend.errors import APIError
from backend.services.datasets import DatasetService
from research.config import DISCLAIMER, PLANE_DISPLAY, SPLIT_ALIASES
from research.data.adapters import dataset_adapter
from research.preprocessing.transforms import PreprocessingError, preprocess_plane

CASE_NOTE = "Research visualization only. Pixel data is served exclusively from authorized local research datasets."
IMAGE_NOTE = (
    "Radiograph study images in folder order. Image order does not imply a projection or body side. "
    "A study-level abnormal flag is a general label, not a fracture site or diagnosis."
)
DEFAULT_SPLIT_ORDER = ["test", "val", "train"]
IMAGE_MEDIA_TYPES = {
    ".png": "image/png",
    ".jpg": "image/jpeg",
    ".jpeg": "image/jpeg",
    ".bmp": "image/bmp",
    ".tif": "image/tiff",
    ".tiff": "image/tiff",
}


class CaseService:
    def __init__(self, settings: Settings, datasets: DatasetService):
        self.settings = settings
        self.datasets = datasets

    @staticmethod
    def _token(exam_id: str) -> str:
        """URL-safe exam token for case IDs: path separators become '~' (never valid in a study folder name)."""
        return str(exam_id).replace("\\", "/").replace("/", "~")

    @classmethod
    def case_id(cls, dataset_id: str, split: str, exam_id: str) -> str:
        return f"{dataset_id}:{split}:{cls._token(exam_id)}"

    # ------------------------------------------------------------------ helpers
    @staticmethod
    def _exam_id(exam) -> str:
        return str(getattr(exam, "exam_id", None) or getattr(exam, "study_id", "") or "")

    @classmethod
    def _find_exam(cls, index, split: str, exam_id: str):
        wanted = {str(exam_id), str(exam_id).replace("~", "/")}
        if hasattr(index, "find"):
            for w in wanted:
                exam = index.find(split, w)
                if exam is not None:
                    return exam
            return None
        for exam in (getattr(index, "splits", {}) or {}).get(split, []) or []:
            eid = cls._exam_id(exam)
            if eid in wanted or cls._token(eid) in wanted or str(getattr(exam, "study_id", "")) in wanted:
                return exam
        return None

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
        adapter = dataset_adapter(cfg)
        if not adapter.supports_cases:
            raise APIError(409, "not_supported", f"Case browsing is not implemented for dataset format '{cfg.get('format', 'mrnet')}' yet.")
        split = SPLIT_ALIASES.get(str(split_raw).lower(), str(split_raw).lower())
        exam = self._find_exam(index, split, exam_id)
        if exam is None:
            raise APIError(404, "not_found", f"Research case '{case_id}' was not found.")
        return cfg, index, split, exam, adapter

    @staticmethod
    def _check_access(cfg: dict, research_access: bool) -> None:
        if not cfg.get("public_demo") and not research_access:
            raise APIError(
                403,
                "research_access_required",
                f"Dataset '{cfg['id']}' is a restricted research dataset. Case data requires the authorized local research environment or a research token.",
            )

    def _case_dict(self, cfg: dict, index, split: str, exam, adapter) -> dict:
        labels = getattr(exam, "labels", None)
        base = {
            "case_id": self.case_id(cfg["id"], split, self._exam_id(exam)),
            "dataset_id": cfg["id"],
            "exam_id": self._exam_id(exam),
            "split": split,
            "labels": labels,
            "modality": adapter.modality,
            "target_level": adapter.target_level,
            "synthetic": bool(cfg.get("synthetic")),
            "public_demo": bool(cfg.get("public_demo")),
        }
        if adapter.supports_study_images:
            images = list(getattr(exam, "images", []) or [])
            return {
                **base,
                "viewer": "radiograph",
                "planes_available": [],
                "missing_planes": [],
                "slices": {},
                "n_slices_total": 0,
                "n_images": len(images),
                "images_available": True,
                "region": getattr(exam, "region", None),
                "status": "complete" if images else "no_images",
            }
        planes = getattr(exam, "planes", {}) or {}
        available = list(getattr(exam, "available_planes", []) or [])
        missing = list(getattr(exam, "missing_planes", []) or [])
        return {
            **base,
            "viewer": "slice_series",
            "planes_available": available,
            "missing_planes": missing,
            "slices": {p: int(getattr(planes.get(p), "slices", 0) or 0) for p in index.planes if p in planes},
            "n_slices_total": int(sum(getattr(planes.get(p), "slices", 0) or 0 for p in available)),
            "status": "complete" if not missing else "missing_plane",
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
        adapter = dataset_adapter(cfg)
        if not adapter.supports_cases:
            raise APIError(409, "not_supported", f"Case browsing is not implemented for dataset format '{cfg.get('format', 'mrnet')}' yet.")

        if split:
            split = SPLIT_ALIASES.get(str(split).lower(), str(split).lower())
            if split not in index.splits:
                raise APIError(400, "validation_error", f"Split '{split}' is not defined for dataset '{dataset_id}'.", {"allowed": sorted(index.splits)})
        if label and label not in index.labels:
            raise APIError(400, "validation_error", f"Label '{label}' is not defined for dataset '{dataset_id}'.", {"allowed": list(index.labels)})
        if plane:
            if not adapter.supports_slice_series:
                raise APIError(
                    400,
                    "validation_error",
                    f"Dataset '{dataset_id}' ({adapter.modality}) has no slice planes. Use the study images endpoint for radiographs.",
                    {"supported": "study_images" if adapter.supports_study_images else "none"},
                )
            if plane.lower() not in index.planes:
                raise APIError(400, "validation_error", f"Plane '{plane}' is not defined for dataset '{dataset_id}'.", {"allowed": list(index.planes)})
        plane = plane.lower() if plane else None
        query = (q or "").strip().lower() or None

        order = [split] if split else [s for s in DEFAULT_SPLIT_ORDER if s in index.splits] + [s for s in index.splits if s not in DEFAULT_SPLIT_ORDER]
        # Filter over the lightweight exam records and materialise case dictionaries only
        # for the requested page (total is the filtered count).
        total = 0
        page: list[dict] = []
        end = offset + limit
        for s in order:
            for exam in index.splits.get(s, []) or []:
                if label:
                    labels = getattr(exam, "labels", None)
                    if labels is None or int(labels.get(label, 0)) != 1:
                        continue
                if plane and plane not in (getattr(exam, "available_planes", []) or []):
                    continue
                if query:
                    eid = self._exam_id(exam).lower()
                    if query not in eid and query not in f"{dataset_id}:{s}:{eid}":
                        continue
                if offset <= total < end:
                    page.append(self._case_dict(cfg, index, s, exam, adapter))
                total += 1
        return {
            "dataset_id": dataset_id,
            "modality": adapter.modality,
            "target_level": adapter.target_level,
            "synthetic": bool(cfg.get("synthetic")),
            "public_demo": bool(cfg.get("public_demo")),
            "total": total,
            "limit": limit,
            "offset": offset,
            "access_note": "Showing public demonstration cases (synthetic fixture; no patient data)."
            if cfg.get("public_demo")
            else "Showing cases from the authorized research environment.",
            "cases": page,
        }

    # ------------------------------------------------------------------ slices (slice-series formats)
    def get_slices(self, case_id: str, plane: str | None, view: str | None, research_access: bool) -> dict:
        cfg, index, split, exam, adapter = self._parse(case_id)
        self._check_access(cfg, research_access)
        if not adapter.supports_slice_series:
            raise APIError(
                409,
                "not_supported",
                f"Dataset '{cfg['id']}' ({adapter.modality}) has no slice stack. Use /api/research-cases/{{case_id}}/images for study images.",
                {"dataset_id": cfg["id"], "modality": adapter.modality, "supported": "study_images" if adapter.supports_study_images else "none"},
            )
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

    # ------------------------------------------------------------------ study images (radiographs)
    def _study_images(self, cfg: dict, exam, adapter) -> list[Path]:
        study_dir = Path(str(getattr(exam, "path", "") or "")).resolve()
        out: list[Path] = []
        for raw in getattr(exam, "images", []) or []:
            p = Path(str(raw)).resolve()
            if study_dir not in p.parents or p.suffix.lower() not in IMAGE_MEDIA_TYPES or not p.is_file():
                continue
            out.append(p)
        return out

    def list_images(self, case_id: str, research_access: bool) -> dict:
        cfg, index, split, exam, adapter = self._parse(case_id)
        self._check_access(cfg, research_access)
        if not adapter.supports_study_images:
            raise APIError(
                409,
                "not_supported",
                f"Dataset '{cfg['id']}' ({adapter.modality}) does not use multi-view study images. Use the slice-series endpoint.",
                {"dataset_id": cfg["id"], "modality": adapter.modality},
            )
        images = self._study_images(cfg, exam, adapter)
        if not images:
            raise APIError(404, "case_images_unavailable", f"No readable study images were found for case '{case_id}'.")
        cid = self.case_id(cfg["id"], split, self._exam_id(exam))
        base = f"/api/research-cases/{quote(cid, safe=':')}/images"
        items = []
        for i, p in enumerate(images):
            width = height = None
            try:
                from PIL import Image

                with Image.open(p) as im:
                    width, height = int(im.size[0]), int(im.size[1])
            except Exception:
                width = height = None
            items.append(
                {
                    "index": i,
                    "label": f"Image {i + 1}",
                    "url": f"{base}/{i}",
                    "width": width,
                    "height": height,
                    "format": p.suffix.lower().lstrip("."),
                    "bytes": int(p.stat().st_size),
                    "note": "Folder order only. Projection and side are not inferred.",
                }
            )
        return {
            "case_id": cid,
            "exam_id": self._exam_id(exam),
            "dataset_id": cfg["id"],
            "split": split,
            "modality": adapter.modality,
            "target_level": adapter.target_level,
            "viewer": "radiograph",
            "region": getattr(exam, "region", None),
            "n_images": len(items),
            "images": items,
            "labels": getattr(exam, "labels", None),
            "synthetic": bool(cfg.get("synthetic")),
            "public_demo": bool(cfg.get("public_demo")),
            "plane_controls": False,
            "note": IMAGE_NOTE,
            "disclaimer": DISCLAIMER,
        }

    def image_file(self, case_id: str, image_index: int, research_access: bool) -> tuple[Path, str]:
        cfg, index, split, exam, adapter = self._parse(case_id)
        self._check_access(cfg, research_access)
        if not adapter.supports_study_images:
            raise APIError(
                409,
                "not_supported",
                f"Dataset '{cfg['id']}' ({adapter.modality}) does not use multi-view study images.",
                {"dataset_id": cfg["id"], "modality": adapter.modality},
            )
        images = self._study_images(cfg, exam, adapter)
        if image_index < 0 or image_index >= len(images):
            raise APIError(404, "not_found", f"Image {image_index} was not found for case '{case_id}'.", {"n_images": len(images)})
        p = images[image_index]
        return p, IMAGE_MEDIA_TYPES[p.suffix.lower()]
