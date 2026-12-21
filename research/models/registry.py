"""Model registry: build a model from a normalized experiment config."""
from __future__ import annotations

import torch.nn as nn

from research.config import ARCHITECTURES, LABELS
from research.models.baseline import BaselineSliceCNN
from research.models.experimental import AttentionResNet
from research.models.mrnet import MRNetStyle


def build_model(cfg: dict) -> nn.Module:
    m = cfg["model"]
    arch = m["architecture"]
    common = dict(
        planes=list(m["planes"]),
        width=int(m["width"]),
        embed_dim=int(m["embed_dim"]),
        dropout=float(m["dropout"]),
        num_labels=len(LABELS),
    )
    if arch == "baseline_cnn":
        return BaselineSliceCNN(aggregation=m.get("aggregation", "mean"), **common)
    if arch == "mrnet_style":
        return MRNetStyle(fusion=m.get("fusion", "concat"), **common)
    if arch == "attention_resnet":
        return AttentionResNet(
            aggregation=m.get("aggregation", "attention"),
            fusion=m.get("fusion", "mean"),
            attention_dim=int(m.get("attention_dim", 32)),
            **common,
        )
    raise ValueError(f"unknown architecture '{arch}'; expected one of {sorted(ARCHITECTURES)}")


def count_parameters(model: nn.Module) -> int:
    return int(sum(p.numel() for p in model.parameters() if p.requires_grad))


def describe_model(model: nn.Module, cfg: dict, params: int | None = None) -> dict:
    m = cfg["model"]
    arch = m["architecture"]
    return {
        "architecture": arch,
        "family": ARCHITECTURES.get(arch, {}).get("family", arch),
        "params": int(params if params is not None else count_parameters(model)),
        "planes": list(m["planes"]),
        "aggregation": getattr(model, "aggregation", m.get("aggregation")),
        "fusion": getattr(model, "fusion", m.get("fusion")),
        "width": int(m["width"]),
        "embed_dim": int(m["embed_dim"]),
        "dropout": float(m["dropout"]),
        "attention_dim": int(m.get("attention_dim", 32)) if arch == "attention_resnet" else None,
        "input_size": int(m["input_size"]),
        "num_labels": len(LABELS),
        "labels": list(LABELS),
    }
