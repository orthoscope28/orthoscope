"""Configuration loading, defaults and shared constants."""
from __future__ import annotations

import copy
import hashlib
import json
from pathlib import Path
from typing import Any

import yaml

REPO_ROOT = Path(__file__).resolve().parent.parent
CONFIGS_DIR = REPO_ROOT / "configs"
DATA_DIR = REPO_ROOT / "data"
EXPERIMENTS_DIR = REPO_ROOT / "experiments"
MODELS_DIR = REPO_ROOT / "models"
DOCS_DIR = REPO_ROOT / "docs"

DISCLAIMER = (
    "For research and educational purposes only. This experimental platform is not "
    "intended for medical diagnosis, clinical decision-making, or treatment recommendations."
)

LABELS = ["abnormal", "acl", "meniscus"]
PLANES = ["axial", "coronal", "sagittal"]
LABEL_DISPLAY = {"abnormal": "Abnormality", "acl": "ACL tear", "meniscus": "Meniscal tear"}
PLANE_DISPLAY = {"axial": "Axial", "coronal": "Coronal", "sagittal": "Sagittal"}

ARCHITECTURES = {
    "baseline_cnn": {
        "family": "Baseline slice CNN",
        "description": "Shared 2D slice CNN with global pooling across slices and planes.",
    },
    "mrnet_style": {
        "family": "MRNet-style multi-plane CNN",
        "description": "Separate per-plane slice CNN encoders, max pooling over slices, learned plane fusion.",
    },
    "attention_resnet": {
        "family": "Residual CNN with attention slice aggregation",
        "description": "Residual slice encoder with gated attention (or mean/max/logsumexp) slice aggregation and configurable plane fusion.",
    },
    "xray_multiview_cnn": {
        "family": "Multi-view radiograph CNN",
        "description": "Shared small CNN per radiograph view with masked mean/max/attention pooling over views and a single binary study-level output.",
    },
}

AGGREGATIONS = ["mean", "max", "logsumexp", "attention"]
FUSIONS = ["mean", "max", "concat", "attention"]
OPTIMIZERS = ["adam", "adamw", "sgd"]
SPLIT_ALIASES = {"train": "train", "training": "train", "val": "val", "valid": "val", "validation": "val", "tuning": "val", "test": "test"}


def resolve_path(path: str | Path) -> Path:
    p = Path(path)
    return p if p.is_absolute() else (REPO_ROOT / p)


def load_yaml(path: str | Path) -> Any:
    return yaml.safe_load(resolve_path(path).read_text(encoding="utf-8"))


def save_yaml(path: str | Path, obj: Any) -> None:
    p = resolve_path(path)
    p.parent.mkdir(parents=True, exist_ok=True)
    p.write_text(yaml.safe_dump(obj, sort_keys=False), encoding="utf-8")


def deep_merge(base: dict, override: dict) -> dict:
    """Recursively merge ``override`` into a copy of ``base``."""
    out = copy.deepcopy(base)
    for key, value in (override or {}).items():
        if isinstance(value, dict) and isinstance(out.get(key), dict):
            out[key] = deep_merge(out[key], value)
        else:
            out[key] = copy.deepcopy(value)
    return out


def config_hash(cfg: dict) -> str:
    payload = json.dumps(cfg, sort_keys=True, default=str)
    return hashlib.sha256(payload.encode("utf-8")).hexdigest()


# ---------------------------------------------------------------------------
# Dataset configuration
# ---------------------------------------------------------------------------

DATASET_DEFAULTS: dict[str, Any] = {
    "format": "mrnet",
    "anatomy": "knee",
    "modality": "MRI",
    "planes": list(PLANES),
    "labels": list(LABELS),
    "splits": {"train": "train", "val": "valid", "test": "test"},
    "label_file": "{split}-labels.csv",
    "strict_splits": True,
    "require_complete_planes": False,
    "synthetic": False,
    "public_demo": False,
    "version": "1.0.0",
    "license": {"name": "Unknown", "redistribution": "not permitted without written permission"},
    "source": {},
    "reference_metrics": {},
    "notes": "",
    "description": "",
}


def normalize_dataset_config(raw: dict) -> dict:
    if "dataset" in raw and isinstance(raw["dataset"], dict):
        raw = raw["dataset"]
    cfg = copy.deepcopy(DATASET_DEFAULTS)
    cfg.update(copy.deepcopy(raw))
    cfg["root"] = str(resolve_path(cfg["root"]).resolve())
    cfg["planes"] = list(cfg.get("planes") or PLANES)
    cfg["labels"] = list(cfg.get("labels") or LABELS)
    cfg["splits"] = {SPLIT_ALIASES.get(k, k): v for k, v in (cfg.get("splits") or DATASET_DEFAULTS["splits"]).items()}
    return cfg


def load_dataset_config(path_or_dict: str | Path | dict) -> dict:
    if isinstance(path_or_dict, dict):
        return normalize_dataset_config(path_or_dict)
    return normalize_dataset_config(load_yaml(path_or_dict))


# ---------------------------------------------------------------------------
# Run (experiment) configuration
# ---------------------------------------------------------------------------

def normalize_run_config(raw: dict) -> dict:
    """Fill documented defaults for an experiment configuration."""
    cfg = copy.deepcopy(raw)

    run = cfg.setdefault("run", {})
    run.setdefault("name", "experiment")
    run.setdefault("seed", 42)
    run.setdefault("tags", [])
    run.setdefault("description", "")
    run.setdefault("research_question", "")

    ds = cfg.setdefault("dataset", {})
    ds.setdefault("config", "configs/synthetic_mrnet.yaml")
    ds.setdefault("eval_splits", ["val", "test"])

    tr = cfg.setdefault("training", {})
    tr.setdefault("epochs", 15)
    tr.setdefault("batch_size", 8)
    tr.setdefault("optimizer", "adamw")
    tr.setdefault("lr", 1e-3)
    tr.setdefault("momentum", 0.9)
    tr.setdefault("weight_decay", 1e-4)
    tr.setdefault("class_weighting", False)
    tr.setdefault("grad_clip_norm", 0.0)
    tr.setdefault("num_workers", 0)
    es = tr.setdefault("early_stopping", {})
    es.setdefault("enabled", True)
    es.setdefault("monitor", "val_loss")
    es.setdefault("patience", 6)
    es.setdefault("min_delta", 1e-3)
    sch = tr.setdefault("scheduler", {})
    sch.setdefault("name", "cosine")
    sch.setdefault("eta_min", 1e-5)

    model = cfg.setdefault("model", {})
    model.setdefault("architecture", "baseline_cnn")
    _requested_arch = model["architecture"]
    _is_xray = _requested_arch == "xray_multiview_cnn"
    model.setdefault("id", None)
    model.setdefault("planes", ["frontal"] if _is_xray else list(PLANES))
    model.setdefault("input_size", 64 if _is_xray else 96)
    model.setdefault("width", 24)
    model.setdefault("embed_dim", 64)
    model.setdefault("dropout", 0.15)
    model.setdefault("aggregation", "mean")
    model.setdefault("fusion", "mean")
    model.setdefault("attention_dim", 32)

    pp = cfg.setdefault("preprocessing", {})
    pp.setdefault("intensity", "percentile")
    pp.setdefault("percentile", [0.5, 99.5])
    pp.setdefault("max_slices", None)
    aug = pp.setdefault("augment", {})
    aug.setdefault("enabled", True)
    aug.setdefault("rotation_deg", 8.0)
    aug.setdefault("translate_frac", 0.05)
    aug.setdefault("scale", [0.95, 1.05])
    aug.setdefault("gamma", [0.8, 1.25])
    aug.setdefault("noise_std", 0.02)
    aug.setdefault("hflip", False)

    ev = cfg.setdefault("eval", {})
    ev.setdefault("threshold", 0.5)
    ev.setdefault("tune_thresholds_on", "val")
    bs = ev.setdefault("bootstrap", {})
    bs.setdefault("n", 400)
    bs.setdefault("seed", 42)
    bs.setdefault("level", 0.95)
    ex = ev.setdefault("explain", {})
    ex.setdefault("enabled", not _is_xray)  # no explanation method is implemented for xray_study_binary yet
    ex.setdefault("cases_per_label", 2)
    ex.setdefault("planes", None)  # None -> all model planes
    rb = ev.setdefault("robustness", {})
    rb.setdefault("enabled", not _is_xray)
    rb.setdefault("noise_std", 0.12)
    rb.setdefault("slice_dropout", 0.3)
    rb.setdefault("drop_plane", model["planes"][-1] if model["planes"] else None)

    # Architecture-specific rules
    arch = model["architecture"]
    if arch == "baseline_cnn":
        model["aggregation"] = model["aggregation"] if model["aggregation"] in ("mean", "max") else "mean"
        model["fusion"] = "mean"
    elif arch == "mrnet_style":
        model["aggregation"] = "max"
        model["fusion"] = model["fusion"] if model["fusion"] in ("concat", "mean", "attention") else "concat"
    elif arch == "attention_resnet":
        model["aggregation"] = model["aggregation"] if model["aggregation"] in AGGREGATIONS else "attention"
        model["fusion"] = model["fusion"] if model["fusion"] in FUSIONS else "mean"
    elif arch == "xray_multiview_cnn":
        model["aggregation"] = model["aggregation"] if model["aggregation"] in AGGREGATIONS else "mean"
        model["fusion"] = "mean"

    # Versioned task specification: validate architecture/task pairing and record the labels.
    # Imported lazily to keep research.config free of import cycles at module load.
    from research.task_specs import TASK_SPECS, spec_for_architecture

    spec = spec_for_architecture(arch)
    if spec is None:
        raise ValueError(f"Unknown model architecture '{arch}'. Supported architectures: {', '.join(sorted(ARCHITECTURES))}.")
    raw_task = cfg.get("task")
    if isinstance(raw_task, str):
        task_id = raw_task
    elif isinstance(raw_task, dict):
        task_id = raw_task.get("id")
    else:
        task_id = None
    task_id = task_id or spec["id"]
    if task_id not in TASK_SPECS:
        raise ValueError(f"Unsupported task '{task_id}'. Supported tasks: {', '.join(sorted(TASK_SPECS))}.")
    if arch not in TASK_SPECS[task_id]["architectures"]:
        raise ValueError(
            f"Architecture '{arch}' does not support task '{task_id}'. Supported architectures for '{task_id}': "
            f"{', '.join(TASK_SPECS[task_id]['architectures'])}."
        )
    chosen = TASK_SPECS[task_id]
    cfg["task"] = {
        "id": chosen["id"],
        "spec_version": chosen["spec_version"],
        "labels": list(chosen["labels"]),
        "target_level": chosen["target_level"],
        "modality": chosen["modality"],
        "anatomy_region": chosen["anatomy_region"],
    }

    if not model["id"]:
        model["id"] = arch.replace("_", "-")
    return cfg


def load_run_config(path: str | Path) -> dict:
    return normalize_run_config(load_yaml(path))


def dataset_config_path(cfg: dict) -> Path:
    return resolve_path(cfg["dataset"]["config"])
