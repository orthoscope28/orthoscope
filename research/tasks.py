"""Task registry and model-dataset compatibility rules.

Task specifications live in :mod:`research.task_specs` (versioned contract:
labels, target level, modality, input shape, normalization, loss, output
semantics, metrics, explanation methods, architectures and dataset formats).
This module keeps the public compatibility API used by the backend:
``MODEL_FAMILIES``, ``ARCHITECTURE_FAMILY``, ``model_compatibility`` and
``check_model_dataset_compatibility``. Those values are derived from the task
specifications so the registry and the pipeline cannot drift apart.

``configs/tasks.json`` remains the platform's public task registry (what the
website lists as supported, adapter-only or planned). It is loaded by
:func:`load_tasks` for the backend; it is not the training contract.
"""
from __future__ import annotations

import json
from pathlib import Path

from research.config import CONFIGS_DIR
from research.task_specs import (  # noqa: E402
    TASK_SPECS,
    TASK_SPEC_SCHEMA_VERSION,
    labels_for_architecture,
    spec_for_architecture,
    spec_for_task,
    task_id_for_architecture,
    validate_architecture_task,
)

TASKS_PATH = CONFIGS_DIR / "tasks.json"

# Model families derived from the versioned task specs.
MODEL_FAMILIES: dict[str, dict] = {
    task_id: {
        "task_type": spec["registry_task_type"],
        "modality": spec["modality"],
        "anatomy_region": spec["anatomy_region"],
        "allowed_anatomy": list(spec["allowed_anatomy"]),
        "labels": list(spec["labels"]),
        "dataset_formats": list(spec["dataset_formats"]),
        "target_level": spec["target_level"],
        "spec_version": spec["spec_version"],
        "description": spec["description"],
    }
    for task_id, spec in TASK_SPECS.items()
}

ARCHITECTURE_FAMILY: dict[str, str] = {
    arch: task_id for task_id, spec in TASK_SPECS.items() for arch in spec["architectures"]
}

COMPATIBILITY_NOTE = (
    "Knee MRI multi-label model. Compatible with MRNet-format knee MRI datasets that use the labels "
    "abnormal, acl and meniscus (synthetic-mrnet or an authorized local copy of Stanford MRNet). "
    "Not compatible with other modalities, anatomical regions or label schemas."
)
XRAY_COMPATIBILITY_NOTE = (
    "Upper-extremity radiograph study-level binary model (abnormal / normal). Compatible with MURA-format "
    "radiograph datasets that use the single label abnormal (a synthetic MURA-format fixture or an authorized "
    "local copy of Stanford MURA). A study-level abnormal flag is not a fracture site. Not compatible with "
    "knee MRI data, other modalities or other label schemas."
)
FAMILY_NOTES = {
    "knee_mri_multilabel": COMPATIBILITY_NOTE,
    "xray_study_binary": XRAY_COMPATIBILITY_NOTE,
}
FAMILY_DATASET_ID = {
    "knee_mri_multilabel": "mrnet",
    "xray_study_binary": "mura",
}


def load_tasks(path: str | Path | None = None) -> dict:
    p = Path(path) if path else TASKS_PATH
    if not p.exists():
        return {"schema_version": 2, "tasks": [], "note": "Task registry file not found."}
    return json.loads(p.read_text(encoding="utf-8"))


def family_for_architecture(architecture: str | None) -> str | None:
    return ARCHITECTURE_FAMILY.get(str(architecture or ""))


def model_compatibility(architecture: str | None) -> dict:
    """Compatibility metadata for a registered model entry (backward compatible keys)."""
    fam = family_for_architecture(architecture) or "knee_mri_multilabel"
    spec = MODEL_FAMILIES[fam]
    return {
        "task_type": spec["task_type"],
        "modality": spec["modality"],
        "anatomy_region": spec["anatomy_region"],
        "compatible_dataset_formats": list(spec["dataset_formats"]),
        "compatible_dataset_id": FAMILY_DATASET_ID.get(fam, "mrnet"),
        "compatibility_note": FAMILY_NOTES.get(fam, COMPATIBILITY_NOTE),
        "target_level": spec["target_level"],
        "task_family": fam,
        "task_spec_version": spec["spec_version"],
    }


def check_model_dataset_compatibility(architecture: str | None, dataset_cfg: dict | None) -> tuple[bool, str | None, dict]:
    """Return ``(ok, reason, details)`` for pairing a model architecture with a dataset config."""
    fam = family_for_architecture(architecture)
    if fam is None:
        return False, f"Model architecture '{architecture}' has no declared task family.", {"architecture": architecture}
    spec = MODEL_FAMILIES[fam]
    if not dataset_cfg:
        return False, "The dataset configuration for this experiment could not be loaded, so compatibility cannot be verified.", {"model_family": fam}
    ds_modality = str(dataset_cfg.get("modality", "")).strip()
    ds_anatomy = str(dataset_cfg.get("anatomy", "")).strip().lower()
    ds_format = str(dataset_cfg.get("format", "mrnet")).strip().lower()
    ds_labels = [str(x) for x in (dataset_cfg.get("labels") or [])]
    details = {
        "model_family": fam,
        "model_task_type": spec["task_type"],
        "model_modality": spec["modality"],
        "model_anatomy_region": spec["anatomy_region"],
        "model_allowed_anatomy": list(spec["allowed_anatomy"]),
        "model_labels": list(spec["labels"]),
        "model_target_level": spec["target_level"],
        "task_spec_version": spec["spec_version"],
        "dataset_id": dataset_cfg.get("id"),
        "dataset_modality": ds_modality,
        "dataset_anatomy": ds_anatomy,
        "dataset_format": ds_format,
        "dataset_labels": ds_labels,
    }
    if ds_modality.lower() != spec["modality"].lower():
        return False, (
            f"Incompatible model and dataset: this model is a {spec['modality']} {spec['anatomy_region']} classifier, "
            f"but dataset '{dataset_cfg.get('id')}' has modality '{ds_modality or 'unknown'}'. "
            f"A {spec['modality']} model cannot be applied to other modalities."
        ), details
    allowed = [str(a).lower() for a in spec["allowed_anatomy"]]
    if ds_anatomy not in allowed:
        return False, (
            f"Incompatible model and dataset: this model targets the {spec['anatomy_region']}, "
            f"but dataset '{dataset_cfg.get('id')}' targets '{ds_anatomy or 'unknown'}'. "
            "Select a model and dataset that cover the same anatomy."
        ), details
    if ds_format not in spec["dataset_formats"]:
        return False, (
            f"Incompatible model and dataset: dataset '{dataset_cfg.get('id')}' uses format '{ds_format}', "
            f"which this model does not support ({', '.join(spec['dataset_formats'])})."
        ), details
    missing = [lab for lab in spec["labels"] if lab not in ds_labels]
    if missing:
        return False, (
            f"Incompatible model and dataset: dataset '{dataset_cfg.get('id')}' is missing label(s) {missing} "
            f"required by this model's label schema {spec['labels']}."
        ), details
    return True, None, details


__all__ = [
    "TASKS_PATH",
    "TASK_SPECS",
    "TASK_SPEC_SCHEMA_VERSION",
    "MODEL_FAMILIES",
    "ARCHITECTURE_FAMILY",
    "COMPATIBILITY_NOTE",
    "XRAY_COMPATIBILITY_NOTE",
    "load_tasks",
    "family_for_architecture",
    "model_compatibility",
    "check_model_dataset_compatibility",
    "spec_for_architecture",
    "spec_for_task",
    "task_id_for_architecture",
    "labels_for_architecture",
    "validate_architecture_task",
]
