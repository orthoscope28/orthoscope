"""Model checkpoint save/load with embedded configuration."""
from __future__ import annotations

from pathlib import Path

import torch
import torch.nn as nn

from research.config import LABELS, normalize_run_config
from research.models import build_model
from research.task_specs import spec_for_architecture

CHECKPOINT_FORMAT_VERSION = 1


def save_checkpoint(path: str | Path, model: nn.Module, cfg: dict, meta: dict | None = None) -> Path:
    path = Path(path)
    path.parent.mkdir(parents=True, exist_ok=True)
    task = cfg.get("task") if isinstance(cfg.get("task"), dict) else {}
    spec = spec_for_architecture((cfg.get("model") or {}).get("architecture"))
    class_names = list(task.get("labels") or (spec["labels"] if spec else LABELS))
    bundle = {
        "format_version": CHECKPOINT_FORMAT_VERSION,
        "model_state_dict": model.state_dict(),
        "config": cfg,
        "meta": meta or {},
        "class_names": class_names,
        "task": {"id": task.get("id") or (spec["id"] if spec else None), "spec_version": task.get("spec_version") or (spec["spec_version"] if spec else None)},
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
