"""Preprocessing and training-only augmentation for MRNet-style MRI arrays.

All functions are deterministic given their inputs (and an explicit torch
Generator for augmentation), so preprocessing decisions can be logged and
reproduced from the configuration files.

Design choices (documented in docs/methodology.md):
- Intensity: per-slice percentile clipping (default 0.5-99.5) followed by
  scaling to [0, 1]. This removes scanner-level intensity drift without
  discarding bright fluid signal that can indicate tears.
- Geometry: bilinear resize of each slice to a fixed square input size.
  No cropping and no laterality flips by default, because flipping is not
  anatomically neutral for left/right knees (it is available as an opt-in).
- Augmentation is applied to the training split only: one in-plane affine
  transform shared by all slices of a plane (so slice-to-slice anatomy stays
  consistent), followed by mild gamma / contrast / noise perturbations.
- Missing planes are represented by a plane mask; they are never replaced by
  synthetic pixels.
"""
from __future__ import annotations

from typing import Any

import numpy as np
import torch
import torch.nn.functional as F


class PreprocessingError(ValueError):
    """Raised when an input array does not meet the preprocessing contract."""


def validate_plane_array(array: Any, plane_name: str = "") -> np.ndarray:
    """Validate an MRNet-style plane array of shape (slices, height, width)."""
    label = f"plane '{plane_name}'" if plane_name else "array"
    if not isinstance(array, np.ndarray):
        raise PreprocessingError(f"{label}: expected a NumPy array, got {type(array).__name__}")
    if array.ndim != 3:
        raise PreprocessingError(f"{label}: expected 3 dimensions (slices, height, width), got shape {array.shape}")
    if array.dtype.kind not in "fiu":
        raise PreprocessingError(f"{label}: unsupported dtype {array.dtype}; expected float or integer intensities")
    s, h, w = array.shape
    if s < 2:
        raise PreprocessingError(f"{label}: at least 2 slices are required, got {s}")
    if h < 16 or w < 16:
        raise PreprocessingError(f"{label}: spatial size {h}x{w} is too small (minimum 16x16)")
    if h > 4096 or w > 4096:
        raise PreprocessingError(f"{label}: spatial size {h}x{w} exceeds the 4096x4096 limit")
    return array


def normalize_plane(array: np.ndarray, mode: str = "percentile", low: float = 0.5, high: float = 99.5) -> np.ndarray:
    """Intensity-normalize every slice of a (slices, height, width) array to [0, 1]."""
    arr = np.asarray(array, dtype=np.float32)
    if not np.isfinite(arr).all():
        raise PreprocessingError("array contains NaN or infinite intensities")
    out = np.empty_like(arr, dtype=np.float32)
    if mode == "percentile":
        for i in range(arr.shape[0]):
            sl = arr[i]
            lo, hi = np.percentile(sl, [low, high])
            if hi - lo < 1e-6:
                out[i] = np.clip(sl - lo, 0.0, 1.0)
            else:
                out[i] = np.clip((sl - lo) / (hi - lo), 0.0, 1.0)
    elif mode == "minmax":
        for i in range(arr.shape[0]):
            sl = arr[i]
            lo, hi = float(sl.min()), float(sl.max())
            out[i] = np.clip((sl - lo) / (hi - lo), 0.0, 1.0) if hi - lo > 1e-6 else np.zeros_like(sl)
    elif mode == "zscore":
        for i in range(arr.shape[0]):
            sl = arr[i]
            mean, std = float(sl.mean()), float(sl.std())
            z = (sl - mean) / (std if std > 1e-6 else 1.0)
            out[i] = np.clip(z / 6.0 + 0.5, 0.0, 1.0)
    else:
        raise PreprocessingError(f"unknown intensity normalization mode '{mode}'")
    return out


def resize_plane(tensor: torch.Tensor, size: int) -> torch.Tensor:
    """Bilinearly resize a (slices, 1, H, W) tensor to (slices, 1, size, size)."""
    if tensor.shape[-2:] == (size, size):
        return tensor
    return F.interpolate(tensor, size=(size, size), mode="bilinear", align_corners=False)


def select_slice_indices(n_slices: int, max_slices: int | None) -> np.ndarray:
    """Return the original 0-based slice indices kept by the deterministic sampler.

    This is the single source of truth for slice subsampling. Every consumer
    (dataset input, explanation exporter, alignment manifest and API) must ask
    this function instead of reimplementing the rounding rule.
    """
    n = int(n_slices)
    if n <= 0:
        return np.zeros((0,), dtype=int)
    k = int(max_slices or 0)
    if k <= 0 or n <= k:
        return np.arange(n, dtype=int)
    return np.unique(np.round(np.linspace(0, n - 1, k)).astype(int))


def select_slices(array: np.ndarray, max_slices: int | None) -> np.ndarray:
    """Evenly subsample a slice stack to at most ``max_slices`` slices (keeps endpoints)."""
    idx = select_slice_indices(int(array.shape[0]), max_slices)
    if len(idx) == int(array.shape[0]):
        return array
    return array[idx]


def preprocess_plane_with_indices(
    array: np.ndarray, cfg: dict, input_size: int | None = None
) -> tuple[torch.Tensor, np.ndarray]:
    """Preprocess one raw plane and return the tensor plus retained source indices."""
    validate_plane_array(array)
    cfg = cfg or {}
    mode = cfg.get("intensity", "percentile")
    low, high = (cfg.get("percentile") or [0.5, 99.5])[:2]
    indices = select_slice_indices(int(array.shape[0]), cfg.get("max_slices"))
    selected = array[indices]
    norm = normalize_plane(selected, mode=mode, low=float(low), high=float(high))
    t = torch.from_numpy(np.ascontiguousarray(norm)).unsqueeze(1).float()
    size = int(input_size or cfg.get("input_size", 96))
    return resize_plane(t, size).contiguous(), indices


def preprocess_plane(array: np.ndarray, cfg: dict, input_size: int | None = None) -> torch.Tensor:
    """Convert a raw (slices, H, W) array into a (slices, 1, size, size) float32 tensor."""
    tensor, _indices = preprocess_plane_with_indices(array, cfg, input_size)
    return tensor


def _sample_augmentation(aug: dict, gen: torch.Generator) -> dict:
    def u(low: float, high: float) -> float:
        return float(torch.empty(1).uniform_(low, high, generator=gen).item())

    rot = u(-1, 1) * float(aug.get("rotation_deg", 8.0))
    trans = float(aug.get("translate_frac", 0.05))
    scale_rng = aug.get("scale") or [0.95, 1.05]
    gamma_rng = aug.get("gamma") or [0.8, 1.25]
    hflip = bool(aug.get("hflip", False)) and bool(torch.rand(1, generator=gen).item() < 0.5)
    return {
        "rotation_deg": rot,
        "tx": u(-trans, trans),
        "ty": u(-trans, trans),
        "scale": u(float(scale_rng[0]), float(scale_rng[1])),
        "gamma": u(float(gamma_rng[0]), float(gamma_rng[1])),
        "contrast": u(0.9, 1.1),
        "brightness": u(-0.05, 0.05),
        "noise_std": float(aug.get("noise_std", 0.02)),
        "hflip": hflip,
    }


def augment_plane(tensor: torch.Tensor, aug: dict, gen: torch.Generator) -> torch.Tensor:
    """Apply training-only augmentation to a (slices, 1, H, W) tensor in [0, 1]."""
    if not aug or not aug.get("enabled", False):
        return tensor
    params = _sample_augmentation(aug, gen)
    s, _, h, w = tensor.shape
    angle = torch.tensor(params["rotation_deg"] * np.pi / 180.0)
    cos_a, sin_a = float(torch.cos(angle)), float(torch.sin(angle))
    sx = params["scale"] * (-1.0 if params["hflip"] else 1.0)
    sy = params["scale"]
    theta = torch.tensor(
        [[cos_a * sx, -sin_a * sy, params["tx"]], [sin_a * sx, cos_a * sy, params["ty"]]], dtype=torch.float32
    ).unsqueeze(0)
    grid = F.affine_grid(theta.expand(s, -1, -1), size=(s, 1, h, w), align_corners=False)
    out = F.grid_sample(tensor, grid, mode="bilinear", padding_mode="zeros", align_corners=False)
    out = out.clamp(0.0, 1.0) ** params["gamma"]
    out = (out - 0.5) * params["contrast"] + 0.5 + params["brightness"]
    if params["noise_std"] > 0:
        noise = torch.randn(out.shape, generator=gen, dtype=out.dtype) * params["noise_std"]
        out = out + noise
    return out.clamp(0.0, 1.0).contiguous()


def apply_inference_corruptions(
    tensor: torch.Tensor,
    plane_mask: torch.Tensor,
    slice_mask: torch.Tensor,
    corruption: dict | None,
    gen: torch.Generator | None = None,
) -> tuple[torch.Tensor, torch.Tensor, torch.Tensor]:
    """Deterministic robustness corruptions used only at evaluation time.

    ``tensor`` has shape (B, P, S, 1, H, W). Supported corruptions:
    - gaussian_noise: add zero-mean noise with a fixed standard deviation
    - slice_dropout: zero a fraction of slices and clear their slice mask
    - drop_plane: remove one plane and clear its plane/slice mask
    """
    if not corruption:
        return tensor, plane_mask, slice_mask
    out, pm, sm = tensor.clone(), plane_mask.clone(), slice_mask.clone()
    if corruption.get("gaussian_noise"):
        std = float(corruption["gaussian_noise"])
        g = gen or torch.Generator().manual_seed(0)
        out = (out + torch.randn(out.shape, generator=g, dtype=out.dtype) * std).clamp(0.0, 1.0)
    if corruption.get("slice_dropout"):
        frac = float(corruption["slice_dropout"])
        g = torch.Generator().manual_seed(int(corruption.get("seed", 0)))
        keep = (torch.rand(sm.shape, generator=g) >= frac) & sm
        # Keep at least one slice per available plane so masks stay valid.
        for b in range(sm.shape[0]):
            for p in range(sm.shape[1]):
                if sm[b, p].any() and not keep[b, p].any():
                    keep[b, p, int(torch.argmax(sm[b, p].long()))] = True
        sm = sm & keep
        out = out * sm[:, :, :, None, None, None].to(out.dtype)
    if corruption.get("drop_plane"):
        plane = corruption["drop_plane"]
        return out, pm, sm, plane  # handled by caller which knows the plane order
    return out, pm, sm


def describe_preprocessing(pp: dict | None, input_size: int | None = None) -> dict:
    pp = pp or {}
    aug = pp.get("augment") or {}
    return {
        "intensity": pp.get("intensity", "percentile"),
        "percentile": list(pp.get("percentile") or [0.5, 99.5]),
        "input_size": int(input_size or pp.get("input_size", 96)),
        "max_slices": pp.get("max_slices"),
        "augment": {
            "enabled": bool(aug.get("enabled", False)),
            "rotation_deg": aug.get("rotation_deg", 8.0),
            "translate_frac": aug.get("translate_frac", 0.05),
            "scale": list(aug.get("scale") or [0.95, 1.05]),
            "gamma": list(aug.get("gamma") or [0.8, 1.25]),
            "noise_std": aug.get("noise_std", 0.02),
            "hflip": bool(aug.get("hflip", False)),
        },
        "missing_plane_policy": "plane mask; never imputed with synthetic pixels",
    }
