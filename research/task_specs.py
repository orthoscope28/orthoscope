"""Versioned task specifications for the research pipeline.

Each specification is a self-contained contract for one supported task: the
ordered labels, target level (examination or study), input modality and shape,
normalization, loss and missing-label masking, output semantics, supported
metrics and explanation methods, and the architectures / dataset formats that
belong to the task. Task specs are validated when a model is created, queued,
trained, loaded and used for prediction. Unsupported task or architecture
combinations raise ``ValueError`` with a clear message.

Two tasks are supported today:

``knee_mri_multilabel`` (spec 1.0.0)
    Knee MRI examination-level multi-label classification (abnormal, ACL tear,
    meniscal tear). This is the original MRNet-style pipeline; its defaults are
    unchanged.

``xray_study_binary`` (spec 1.0.0)
    Upper-extremity radiograph study-level binary classification (abnormal /
    normal) from one or more independent views per study. A study-level label
    is a general abnormality flag; it is not a fracture site and it is not a
    verified finding on every image. No explanation method is implemented for
    this task yet.

``configs/tasks.json`` is the public platform registry (features listed for
visitors); this module is the machine-readable contract used by the code.
"""
from __future__ import annotations

TASK_SPEC_SCHEMA_VERSION = "2.0.0"
SPEC_VERSION = "1.0.0"

MULTILABEL_METRICS = [
    "auroc",
    "auprc",
    "brier",
    "ece",
    "sensitivity",
    "specificity",
    "precision",
    "recall",
    "f1",
    "balanced_accuracy",
    "confusion_matrix",
    "auroc_ci",
]
BINARY_METRICS = [
    "auroc",
    "auprc",
    "brier",
    "ece",
    "sensitivity",
    "specificity",
    "precision",
    "recall",
    "f1",
    "balanced_accuracy",
    "confusion_matrix",
    "auroc_ci",
]

TASK_SPECS: dict[str, dict] = {
    "knee_mri_multilabel": {
        "id": "knee_mri_multilabel",
        "spec_version": SPEC_VERSION,
        "registry_task_type": "multilabel_classification",
        "display_name": "Knee MRI examination-level multi-label classification",
        "labels": ["abnormal", "acl", "meniscus"],
        "label_display": {"abnormal": "Abnormality", "acl": "ACL tear", "meniscus": "Meniscal tear"},
        "target_level": "examination",
        "modality": "MRI",
        "anatomy_region": "knee",
        "allowed_anatomy": ["knee"],
        "input": {
            "planes": ["axial", "coronal", "sagittal"],
            "unit": "single-channel 2D slices stacked into planes (MRNet-format .npy arrays)",
            "input_shape": ["batch", "planes", "slices", 1, "size", "size"],
            "default_input_size": 80,
            "default_planes": ["axial", "coronal", "sagittal"],
        },
        "normalization": {"intensity": "percentile", "percentile": [0.5, 99.5], "scale": [0.0, 1.0], "per": "slice"},
        "loss": {
            "name": "binary_cross_entropy_with_logits",
            "multi_label": True,
            "missing_label_mask": True,
            "masked_over": "labels",
            "class_weighting": "optional positive-class weights from the training split",
        },
        "output": {
            "semantics": "independent sigmoid probability per label for the examination",
            "activation": "sigmoid",
            "shape": ["batch", "n_labels"],
            "thresholds": "Youden's J on the validation split, plus the prespecified 0.5 threshold",
        },
        "supported_metrics": list(MULTILABEL_METRICS),
        "explanation_methods": ["slice_gradcam", "slice_influence"],
        "architectures": ["baseline_cnn", "mrnet_style", "attention_resnet"],
        "dataset_formats": ["mrnet"],
        "default_architecture": "attention_resnet",
        "description": "Knee MRI examination-level multi-label classifier (abnormality, ACL tear, meniscal tear).",
    },
    "xray_study_binary": {
        "id": "xray_study_binary",
        "spec_version": SPEC_VERSION,
        "registry_task_type": "binary_classification",
        "display_name": "Upper-extremity radiograph study-level binary classification (multi-view)",
        "labels": ["abnormal"],
        "label_display": {"abnormal": "Abnormal"},
        "target_level": "study",
        "modality": "X-ray",
        "anatomy_region": "upper_extremity",
        "allowed_anatomy": ["upper_extremity", "shoulder", "humerus", "elbow", "forearm", "wrist", "hand", "finger"],
        "input": {
            "planes": ["frontal"],
            "unit": "one or more independent radiograph images (views) per study; order carries no meaning",
            "input_shape": ["batch", 1, "views", 1, "size", "size"],
            "default_input_size": 64,
            "default_planes": ["frontal"],
            "variable_views": True,
        },
        "normalization": {"intensity": "percentile", "percentile": [0.5, 99.5], "scale": [0.0, 1.0], "per": "image"},
        "loss": {
            "name": "binary_cross_entropy_with_logits",
            "multi_label": False,
            "missing_label_mask": True,
            "masked_over": "labels",
            "class_weighting": "not implemented for this task",
        },
        "output": {
            "semantics": (
                "one sigmoid probability of the study-level abnormal flag; not a fracture location, "
                "not a per-image finding, and not a diagnosis"
            ),
            "activation": "sigmoid",
            "shape": ["batch", 1],
            "thresholds": "0.5 prespecified; validation-selected threshold stored alongside",
        },
        "supported_metrics": list(BINARY_METRICS),
        "explanation_methods": [],
        "architectures": ["xray_multiview_cnn"],
        "dataset_formats": ["mura"],
        "default_architecture": "xray_multiview_cnn",
        "description": (
            "Upper-extremity radiograph study-level binary classifier over one or more views. "
            "A study-level abnormal flag is a general label, not a fracture site or a verified finding on every image."
        ),
    },
}


def spec_for_task(task_id: str | None) -> dict | None:
    return TASK_SPECS.get(str(task_id or ""))


def spec_for_architecture(architecture: str | None) -> dict | None:
    """Return the task spec that owns an architecture, or ``None`` when unknown."""
    arch = str(architecture or "")
    for task_id, spec in TASK_SPECS.items():
        if arch in spec["architectures"]:
            return TASK_SPECS[task_id]
    return None


def task_id_for_architecture(architecture: str | None) -> str | None:
    spec = spec_for_architecture(architecture)
    return spec["id"] if spec else None


def labels_for_architecture(architecture: str | None) -> list[str]:
    spec = spec_for_architecture(architecture)
    return list(spec["labels"]) if spec else []


def validate_architecture_task(architecture: str | None, task_id: str | None = None) -> dict:
    """Validate an architecture/task pairing and return the task spec.

    Raises ``ValueError`` with an explicit message for an unknown architecture,
    an unknown task, or an architecture that does not belong to the task.
    """
    arch = str(architecture or "")
    spec = spec_for_architecture(arch)
    if spec is None:
        known = sorted({a for s in TASK_SPECS.values() for a in s["architectures"]})
        raise ValueError(f"Unknown model architecture '{arch}'. Supported architectures: {', '.join(known)}.")
    if task_id is None:
        return spec
    tid = str(task_id)
    if tid not in TASK_SPECS:
        raise ValueError(f"Unsupported task '{tid}'. Supported tasks: {', '.join(sorted(TASK_SPECS))}.")
    if arch not in TASK_SPECS[tid]["architectures"]:
        raise ValueError(
            f"Architecture '{arch}' does not support task '{tid}'. Supported architectures for '{tid}': "
            f"{', '.join(TASK_SPECS[tid]['architectures'])}."
        )
    return TASK_SPECS[tid]


def task_specs_public() -> dict:
    """Serializable view of all task specs (for tests, docs and API consumers)."""
    return {"schema_version": TASK_SPEC_SCHEMA_VERSION, "tasks": [dict(s, labels=list(s["labels"])) for s in TASK_SPECS.values()]}
