"""Model checkpoint save/load with embedded configuration."""
from __future__ import annotations

from pathlib import Path

import torch
import torch.nn as nn

from research.config import normalize_run_config
from research.models import build_model

CHECKPOINT_FORMAT_VERSION = 1


def save_checkpoint(path: str | Path, model: nn.Module, cfg: dict, meta: dict | None = None) -> Path:
    path = Path(path)
    path.parent.mkdir(parents=True, exist_ok=True)
    bundle = {
        "format_version": CHECKPOINT_FORMAT_VERSION,
        "model_state_dict": model.state_dict(),
        "config": cfg,
        "meta": meta or {},
        "class_names": ["abnormal", "acl", "meniscus"],
        "disclaimer": "Research checkpoint. Not a medical device. Not for clinical diagnosis or treatment decisions.",
    }
    torch.save(bundle, path)
    return path


def load_checkpoint(path: str | Path, device: str | torch.device = "cpu") -> tuple[nn.Module, dict, dict]:
    bundle = torch.load(str(path), map_location=device, weights_only=False)
    cfg = normalize_run_config(bundle["config"])
    model = build_model(cfg)
    model.load_state_dict(bundle["model_state_dict"])
    model.to(device)
    model.eval()
    return model, cfg, bundle
