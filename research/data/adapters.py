"""Typed dataset adapter capabilities.

Backends should use :func:`dataset_adapter` instead of probing an index object
with ``hasattr(index, "find")``. The capability record says what a dataset
format supports so UI and API can hide unsupported controls.
"""
from __future__ import annotations

from dataclasses import asdict, dataclass


@dataclass(frozen=True)
class DatasetAdapter:
    format: str
    modality: str
    target_level: str  # "examination" (slice volumes) or "study" (radiograph views)
    supports_cases: bool
    supports_slice_series: bool  # plane/slice viewer: /slices?plane=...
    supports_study_images: bool  # original-resolution image files (multi-view radiographs)
    supports_training: bool
    planes: tuple[str, ...]
    note: str

    def as_dict(self) -> dict:
        out = asdict(self)
        out["planes"] = list(self.planes)
        return out


def dataset_adapter(cfg: dict | None) -> DatasetAdapter:
    """Return the capability record for a normalized dataset config."""
    cfg = cfg or {}
    fmt = str(cfg.get("format") or "mrnet").strip().lower()
    modality = str(cfg.get("modality") or ("X-ray" if fmt == "mura" else "MRI"))
    planes = tuple(str(p) for p in (cfg.get("planes") or (["frontal"] if fmt == "mura" else ["axial", "coronal", "sagittal"])))
    if fmt == "mrnet":
        return DatasetAdapter(
            format=fmt,
            modality=modality,
            target_level="examination",
            supports_cases=True,
            supports_slice_series=True,
            supports_study_images=False,
            supports_training=True,
            planes=planes,
            note="Knee MRI examination index: stacked per-plane slices (.npy) served by the slice-series viewer.",
        )
    if fmt == "mura":
        return DatasetAdapter(
            format=fmt,
            modality=modality,
            target_level="study",
            supports_cases=True,
            supports_slice_series=False,
            supports_study_images=True,
            supports_training=True,
            planes=planes,
            note=(
                "Upper-extremity radiograph study index: per-study multi-view PNG images with study-level labels. "
                "No slice stack, no plane controls; image order does not imply a view or side."
            ),
        )
    return DatasetAdapter(
        format=fmt,
        modality=modality,
        target_level="unknown",
        supports_cases=False,
        supports_slice_series=False,
        supports_study_images=False,
        supports_training=False,
        planes=planes,
        note=f"Dataset format '{fmt}' has no browsing adapter yet.",
    )
