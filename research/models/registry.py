"""Model registry: build a model from a normalized experiment config."""
from __future__ import annotations

import torch.nn as nn

from research.config import ARCHITECTURES
from research.models.baseline import BaselineSliceCNN
from research.models.experimental import AttentionResNet
from research.models.mrnet import MRNetStyle
from research.models.xray import XrayMultiViewCNN
from research.task_specs import spec_for_architecture, validate_architecture_task


def build_model(cfg: dict) -> nn.Module:
    """Build a model and validate the task/architecture contract.

    Labels come from the versioned task specification (recorded in ``cfg["task"]``
    when the config was normalized), so MRI models keep their three outputs and
    the multi-view radiograph model has one output. Unknown architectures,
    unsupported tasks and mismatched task labels fail with a clear ``ValueError``.
    """
    m = cfg.get("model") or {}
    arch = m.get("architecture")
    task = cfg.get("task")
    task_id = task.get("id") if isinstance(task, dict) else (task if isinstance(task, str) else None)
    spec = validate_architecture_task(arch, task_id)
    labels = list(spec["labels"])
    if isinstance(task, dict) and task.get("labels") is not None:
        declared = [str(x) for x in task.get("labels") or []]
        if declared != labels:
            raise ValueError(
                f"Task '{spec['id']}' labels {declared} do not match the versioned specification {labels}."
            )
    common = dict(
        planes=list(m.get("planes") or spec["input"]["default_planes"]),
        width=int(m.get("width", 24)),
        embed_dim=int(m.get("embed_dim", 64)),
        dropout=float(m.get("dropout", 0.15)),
        num_labels=len(labels),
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
    if arch == "xray_multiview_cnn":
        return XrayMultiViewCNN(
            aggregation=m.get("aggregation", "mean"),
            fusion="mean",
            **common,
        )
    raise ValueError(f"unknown architecture '{arch}'; expected one of {sorted(ARCHITECTURES)}")


def count_parameters(model: nn.Module) -> int:
    return int(sum(p.numel() for p in model.parameters() if p.requires_grad))


def describe_model(model: nn.Module, cfg: dict, params: int | None = None) -> dict:
    m = cfg.get("model") or {}
    arch = m.get("architecture")
    spec = spec_for_architecture(arch)
    task = cfg.get("task") if isinstance(cfg.get("task"), dict) else {}
    labels = list(task.get("labels") or (spec["labels"] if spec else []))
    return {
        "architecture": arch,
        "family": ARCHITECTURES.get(arch, {}).get("family", arch),
        "params": int(params if params is not None else count_parameters(model)),
        "planes": list(m.get("planes") or []),
        "aggregation": getattr(model, "aggregation", m.get("aggregation")),
        "fusion": getattr(model, "fusion", m.get("fusion")),
        "width": int(m.get("width", 24)),
        "embed_dim": int(m.get("embed_dim", 64)),
        "dropout": float(m.get("dropout", 0.15)),
        "attention_dim": int(m.get("attention_dim", 32)) if arch == "attention_resnet" else None,
        "input_size": int(m.get("input_size", 0) or 0),
        "num_labels": len(labels),
        "labels": labels,
        "task": task.get("id") or (spec["id"] if spec else None),
        "task_spec_version": task.get("spec_version") or (spec["spec_version"] if spec else None),
        "target_level": task.get("target_level") or (spec["target_level"] if spec else None),
    }
