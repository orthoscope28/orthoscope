"""Study-level multi-view radiograph dataset for the ``xray_study_binary`` task.

One dataset item is one *study*: all of its radiograph images (views) are
returned as a padded view stack with a boolean view mask. A study may have a
single image. View order carries no meaning, no projection or side is inferred,
and the study-level label is a general abnormal/normal flag. Missing labels are
returned with ``label_available=False`` so the training loss masks them.
"""
from __future__ import annotations

import numpy as np
import torch
from PIL import Image
from torch.utils.data import Dataset

from research.data.mrnet import DatasetError
from research.data.mura import MuraIndex

XRAY_TASK_ID = "xray_study_binary"


def preprocess_xray_image(
    path: str,
    input_size: int = 64,
    percentile: tuple[float, float] = (0.5, 99.5),
) -> np.ndarray:
    """Load one radiograph, resize to a square model input and percentile-normalize to [0, 1].

    Radiographs cover the full field of view, so no crop is applied. Resizing is
    for the model input only; the viewer serves images at original resolution.
    """
    with Image.open(path) as im:
        arr = np.asarray(im.convert("L").resize((int(input_size), int(input_size)), Image.BILINEAR), dtype=np.float32) / 255.0
    lo, hi = np.percentile(arr, [float(percentile[0]), float(percentile[1])])
    rng = float(hi - lo)
    if rng < 1e-6:
        rng = 1.0
    return np.clip((arr - float(lo)) / rng, 0.0, 1.0).astype(np.float32)


def describe_xray_preprocessing(pp: dict | None, input_size: int) -> dict:
    """Human- and machine-readable summary of radiograph preprocessing."""
    pp = pp or {}
    pct = pp.get("percentile") or [0.5, 99.5]
    return {
        "modality": "X-ray",
        "grayscale": True,
        "resize": [int(input_size), int(input_size)],
        "resize_method": "bilinear",
        "crop": "none (full radiograph field of view is kept)",
        "intensity": "percentile",
        "percentile": [float(pct[0]), float(pct[1])],
        "scale": [0.0, 1.0],
        "per": "image",
        "max_views": pp.get("max_views"),
        "augment_training_only": {
            "hflip_probability": 0.5,
            "gamma_range": [0.85, 1.15],
            "gaussian_noise_std": 0.01,
        },
        "description": (
            f"Grayscale radiograph resized to {int(input_size)}x{int(input_size)} (bilinear, no crop), "
            f"per-image percentile intensity normalization ({float(pct[0])}-{float(pct[1])}) scaled to [0, 1]. "
            "Training-time augmentation (horizontal flip, gamma, small noise) is not applied at evaluation."
        ),
    }


class XrayStudyDataset(Dataset):
    """Study-level dataset over a validated MURA index (one sample = one multi-view study)."""

    def __init__(
        self,
        index: MuraIndex,
        split: str,
        input_size: int = 64,
        preprocessing: dict | None = None,
        training: bool = False,
        seed: int = 42,
        include_unlabeled: bool = False,
        max_views: int | None = None,
    ):
        if split not in index.splits:
            raise DatasetError(f"split '{split}' is not part of dataset '{index.id}'")
        self.index = index
        self.split = split
        self.input_size = int(input_size)
        self.training = bool(training)
        self.seed = int(seed)
        self.pp = dict(preprocessing or {})
        pct = self.pp.get("percentile") or [0.5, 99.5]
        self.percentile = (float(pct[0]), float(pct[1]))
        self.exams = [s for s in index.splits[split] if include_unlabeled or s.label is not None]
        if not self.exams:
            raise DatasetError(f"split '{split}' has no {'studies' if include_unlabeled else 'labeled studies'}")
        observed = max((len(s.images) for s in self.exams), default=1)
        cap = max_views if max_views is not None else self.pp.get("max_views")
        self.max_views = int(max(1, min(int(cap), observed) if cap else observed))
        self.epoch = 0
        self._rng = np.random.default_rng(self.seed)

    def set_epoch(self, epoch: int) -> None:
        self.epoch = int(epoch)
        self._rng = np.random.default_rng(self.seed + 1009 * int(epoch))

    def __len__(self) -> int:
        return len(self.exams)

    def _augment(self, arr: np.ndarray) -> np.ndarray:
        if float(self._rng.random()) < 0.5:
            arr = np.ascontiguousarray(arr[:, ::-1])
        gamma = float(self._rng.uniform(0.85, 1.15))
        arr = np.clip(arr, 0.0, 1.0) ** gamma
        noise = self._rng.normal(0.0, 0.01, arr.shape).astype(np.float32)
        return np.clip(arr + noise, 0.0, 1.0).astype(np.float32)

    def __getitem__(self, idx: int) -> dict:
        study = self.exams[idx]
        paths = list(study.images)
        if self.training and len(paths) > 1:
            # Views are an unordered set: shuffle them during training only.
            order = self._rng.permutation(len(paths))
            paths = [paths[int(j)] for j in order]
        paths = paths[: self.max_views]
        views = torch.zeros((self.max_views, 1, self.input_size, self.input_size), dtype=torch.float32)
        mask = torch.zeros((self.max_views,), dtype=torch.bool)
        ok = 0
        for k, path in enumerate(paths):
            arr = preprocess_xray_image(path, self.input_size, self.percentile)
            if self.training:
                arr = self._augment(arr)
            views[k, 0] = torch.from_numpy(arr)
            mask[k] = True
            ok += 1
        if ok == 0:
            raise DatasetError(f"study '{study.study_id}' has no readable images")
        label = float(study.label) if study.label is not None else 0.0
        return {
            # Shape (1, V, 1, H, W) matches the MRI collate/forward convention with P = 1 frontal plane.
            "slices": views.unsqueeze(0),
            "plane_mask": torch.ones(1, dtype=torch.bool),
            "slice_mask": mask.unsqueeze(0),
            "labels": torch.tensor([label], dtype=torch.float32),
            "label_available": torch.tensor(study.label is not None, dtype=torch.bool),
            "exam_id": study.study_id,
        }


__all__ = [
    "XRAY_TASK_ID",
    "XrayStudyDataset",
    "preprocess_xray_image",
    "describe_xray_preprocessing",
]
