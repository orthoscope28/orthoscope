"""Task registry and model-dataset compatibility rules.

Every model architecture belongs to a model family that declares the task, modality,
anatomical region, label schema and supported dataset formats it was built for.
The API uses these rules to refuse incompatible pairings, for example a knee MRI
model applied to upper-extremity radiographs.
"""
from __future__ import annotations

import json
from pathlib import Path

from research.config import CONFIGS_DIR

TASKS_PATH = CONFIGS_DIR / "tasks.json"

# Model families. All architectures currently in the pipeline are knee MRI multi-label classifiers.
MODEL_FAMILIES: dict[str, dict] = {
    "knee_mri_multilabel": {
        "task_type": "multilabel_classification",
        "modality": "MRI",
        "anatomy_region": "knee",
        "labels": ["abnormal", "acl", "meniscus"],
        "dataset_formats": ["mrnet"],
        "description": "Knee MRI examination-level multi-label classifier (abnormality, ACL tear, meniscal tear).",
    }
}

ARCHITECTURE_FAMILY: dict[str, str] = {
    "baseline_cnn": "knee_mri_multilabel",
    "mrnet_style": "knee_mri_multilabel",
    "attention_resnet": "knee_mri_multilabel",
}

COMPATIBILITY_NOTE = (
    "Knee MRI multi-label model. Compatible with MRNet-format knee MRI datasets that use the labels "
    "abnormal, acl and meniscus (synthetic-mrnet or an authorized local copy of Stanford MRNet). "
    "Not compatible with other modalities, anatomical regions or label schemas."
)


def load_tasks(path: str | Path | None = None) -> dict:
    p = Path(path) if path else TASKS_PATH
    if not p.exists():
        return {"schema_version": 2, "tasks": [], "note": "Task registry file not found."}
    return json.loads(p.read_text(encoding="utf-8"))


def family_for_architecture(architecture: str | None) -> str | None:
    return ARCHITECTURE_FAMILY.get(str(architecture or ""))


def model_compatibility(architecture: str | None) -> dict:
    """Compatibility metadata for a registered knee model entry (backward compatible)."""
    fam = family_for_architecture(architecture) or "knee_mri_multilabel"
    spec = MODEL_FAMILIES[fam]
    return {
        "task_type": spec["task_type"],
        "modality": spec["modality"],
        "anatomy_region": spec["anatomy_region"],
        "compatible_dataset_formats": list(spec["dataset_formats"]),
        "compatible_dataset_id": "mrnet",
        "compatibility_note": COMPATIBILITY_NOTE,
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
        "model_labels": list(spec["labels"]),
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
            "A knee MRI model cannot be applied to other modalities."
        ), details
    if ds_anatomy != spec["anatomy_region"]:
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
