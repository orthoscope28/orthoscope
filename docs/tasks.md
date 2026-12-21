# Tasks, model compatibility and registries

OrthoScope Research separates five things that are often mixed together: anatomy, datasets, imaging modality, tasks and models. Each has its own registry. The API endpoint `GET /api/tasks` serves the task registry. The rule check lives in `research/tasks.py`.

## Why task types matter

A knee MRI model that predicts ACL, meniscus and abnormality cannot read a hand radiograph. Its input shape, modality, label schema and meaning are all different. The platform records what each model family was built for and refuses pairings that do not match.

## Task registry (`configs/tasks.json`)

Supported task types:

| Id | Name | Output | Status |
| --- | --- | --- | --- |
| `multilabel_classification` | Multilabel classification | One probability per label; labels can coexist | **supported** — the knee MRI pipeline trains and evaluates this |
| `binary_classification` | Binary classification | One probability for abnormal/normal | `adapter_only` — MURA adapter exists; training not wired |
| `multiclass_classification` | Multiclass classification | Probabilities over mutually exclusive classes | `planned` |
| `object_detection` | Object detection | Bounding boxes | `planned` |
| `anatomical_segmentation` | Anatomical segmentation | Pixel mask of structures (identifies anatomy, not pathology) | `planned` |
| `pathology_segmentation` | Pathology segmentation | Pixel mask of a finding (for example a fracture) | `planned` |
| `landmark_localization` | Landmark localization | Key point coordinates | `planned` |

Status meanings:

- `supported`: the research pipeline can train and evaluate this task today.
- `adapter_only`: a dataset adapter exists, but the training pipeline is not generalized for it yet.
- `planned`: described in the architecture and dataset registry; no working pipeline.

Each task entry lists typical metrics: AUROC, AUPRC, Brier, ECE, sensitivity, specificity, precision, recall, F1, balanced accuracy, confusion matrix and AUROC confidence interval for classification; Dice and IoU for segmentation; precision, recall, F1 and mAP for detection; mean distance error for landmarks. These are definitions of the task; they do **not** mean the pipeline computes all of them today. The pipeline currently computes the classification metrics listed in [evaluation.md](evaluation.md).

`GET /api/tasks` adds `adapter_implemented` per task (`true` for multilabel and binary classification).

## Model families and compatibility

`research/tasks.py` declares model families. Today there is one:

```json
{
  "knee_mri_multilabel": {
    "task_type": "multilabel_classification",
    "modality": "MRI",
    "anatomy_region": "knee",
    "labels": ["abnormal", "acl", "meniscus"],
    "dataset_formats": ["mrnet"]
  }
}
```

Every registered architecture is mapped to a family (`ARCHITECTURE_FAMILY`):

| Architecture id | Family |
| --- | --- |
| `baseline_cnn` | `knee_mri_multilabel` |
| `mrnet_style` | `knee_mri_multilabel` |
| `attention_resnet` | `knee_mri_multilabel` |

The API adds the compatibility record to each model in `GET /api/models` (`task_type`, `modality`, `anatomy_region`, `compatible_dataset_formats`, `compatible_dataset_id`, `compatibility_note`). The Anatomy Explorer uses the same record to match models to structures.

### The compatibility guard

When a researcher queues an experiment (`POST /api/experiments`), the backend validates the model–dataset pairing against the family rules. A pairing is accepted only when:

- the dataset config id or format belongs to the family's allowed dataset formats (`mrnet` or `synthetic-mrnet` today),
- the dataset `modality` matches (`MRI`),
- the dataset `labels` match the family's label schema (`abnormal`, `acl`, `meniscus`).

An incompatible pairing (for example a MURA radiograph dataset or a dataset with a different label set) is refused with `422 incompatible_model_dataset` before any record is written. The message names the mismatch. No experiment record is created for a refused request.

Adding a new model family therefore requires: a family entry in `research/tasks.py`, a mapping for each new architecture, and — for training — task-specific output heads and loss. Until then, other modalities stay `adapter_only` or `planned`, and the platform says so.

## Where this appears

- **Anatomy Explorer** `/anatomy`: task type and modality on each listed dataset and model.
- **Model Registry** `/registry`: architecture, task, modality, anatomy, dataset, version and compatibility note per registered model.
- **Dataset Library** `/datasets`: task types and integration status per registry dataset.
