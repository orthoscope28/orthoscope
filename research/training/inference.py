"""Inference and robustness helpers shared by training, evaluation and explainability."""
from __future__ import annotations

from typing import Any

import numpy as np
import torch
from torch.utils.data import DataLoader


def corrupt_batch(
    slices: torch.Tensor,
    plane_mask: torch.Tensor,
    slice_mask: torch.Tensor,
    planes: list[str],
    corruption: dict | None,
) -> tuple[torch.Tensor, torch.Tensor, torch.Tensor]:
    """Apply deterministic evaluation-time corruptions to a collated batch.

    Supported keys:
    - ``gaussian_noise``: std of additive Gaussian noise (clipped to [0, 1])
    - ``slice_dropout``: fraction of slices to zero out and mask
    - ``drop_plane``: name of a plane to remove for every exam
    - ``seed``: integer seed for deterministic randomness
    """
    if not corruption:
        return slices, plane_mask, slice_mask
    out, pm, sm = slices, plane_mask, slice_mask
    if corruption.get("gaussian_noise"):
        g = torch.Generator().manual_seed(int(corruption.get("seed", 0)))
        out = (out + torch.randn(out.shape, generator=g, dtype=out.dtype) * float(corruption["gaussian_noise"])).clamp(0.0, 1.0)
    if corruption.get("slice_dropout"):
        frac = float(corruption["slice_dropout"])
        g = torch.Generator().manual_seed(int(corruption.get("seed", 0)) + 1)
        keep = (torch.rand(sm.shape, generator=g) >= frac) & sm
        for b in range(sm.shape[0]):
            for p in range(sm.shape[1]):
                if sm[b, p].any() and not keep[b, p].any():
                    keep[b, p, int(torch.argmax(sm[b, p].long()))] = True
        sm = sm & keep
        out = out * sm[:, :, :, None, None, None].to(out.dtype)
    drop = corruption.get("drop_plane")
    if drop and drop in planes:
        pi = planes.index(drop)
        out, pm, sm = out.clone(), pm.clone(), sm.clone()
        pm[:, pi] = False
        sm[:, pi] = False
        out[:, pi] = 0.0
    return out, pm, sm


@torch.no_grad()
def predict(
    model: torch.nn.Module,
    loader: Any,
    device: torch.device | str = "cpu",
    corruption: dict | None = None,
    planes: list[str] | None = None,
) -> dict[str, Any]:
    """Run inference and return probabilities, labels and exam IDs.

    ``loader`` yields collated batches (see ``collate_exams``).
    """
    model.eval()
    plane_list = list(planes or getattr(model, "planes", []))
    probs, labels, avail, ids = [], [], [], []
    for batch in loader:
        slices = batch["slices"].to(device).float()
        pm = batch["plane_mask"].to(device)
        sm = batch["slice_mask"].to(device)
        slices, pm, sm = corrupt_batch(slices, pm, sm, plane_list, corruption)
        logits = model(slices, pm, sm)
        probs.append(torch.sigmoid(logits).cpu().numpy())
        labels.append(batch["labels"].numpy())
        avail.append(batch["label_available"].numpy())
        ids.extend(list(batch["exam_ids"]))
    if not probs:
        return {
            "exam_ids": [],
            "probs": np.zeros((0, 3), dtype=np.float64),
            "labels": np.zeros((0, 3), dtype=int),
            "label_available": np.zeros((0,), dtype=bool),
        }
    return {
        "exam_ids": ids,
        "probs": np.concatenate(probs, axis=0).astype(np.float64),
        "labels": np.concatenate(labels, axis=0).astype(int),
        "label_available": np.concatenate(avail, axis=0).astype(bool),
    }


def single_batch_loader(batch: dict):
    """Wrap one collated batch as a one-batch iterable (for explainability helpers)."""

    class _One:
        def __iter__(self):
            yield batch

        def __len__(self):
            return 1

    return _One()
