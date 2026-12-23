# Tasks, model compatibility and registries

OrthoScope Research separates five things that are often mixed together: anatomy, datasets, imaging modality, tasks and models. Each has its own registry. The API endpoint `GET /api/tasks` serves the task registry. The rule check lives in `research/tasks.py`.

## Why task types matter

A knee MRI model that predicts ACL, meniscus and abnormality cannot read a hand radiograph. Its input shape, modality, label schema and meaning are all different. The platform records what each model family was built for and refuses pairings that do not match.

## Task registry (`configs/tasks.json`)

Supported task types:

| Id | Name | Output | Status |
| --- | --- | --- | --- |
| `multilabel_classification` | Multilabel classification | One probability per label; labels can coexist | **supported** — the knee MRI pipeline trains and evaluates this |
| `binary_classification` | Binary classification | One probability for abnormal/normal | `adapter_only` in the registry — MURA official-layout adapter and a synthetic-only multi-view X-ray training smoke path exist; no real MURA data or validation is available, so the public product does not advertise it as supported |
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

## Versioned task specifications

`research/task_specs.py` (schema `2.0.0`) holds the versioned specifications used by the research pipeline. Each spec fixes the ordered labels, target level, modality, allowed anatomy, input shape, normalization, loss and missing-label masking, output semantics, compatible dataset formats, architectures and known limitations.

| Spec id | Spec version | Registry task type | Target level | Labels | Compatible formats | Status in this repository |
| --- | --- | --- | --- | --- | --- | --- |
| `knee_mri_multilabel` | 1.0.0 | `multilabel_classification` | examination | `abnormal`, `acl`, `meniscus` | `mrnet`, `synthetic-mrnet` | Supported and used by the full synthetic suite (15 runs) and quick profile (2 runs) |
| `xray_study_binary` | 1.0.0 | `binary_classification` | study (one or more views) | `abnormal` | `mura`, `synthetic-xray` | Adapter and synthetic smoke path only; no real MURA files are included or validated |

## X-ray task and MURA path

- **MURA adapter** (`research/data/mura.py`, `configs/mura.yaml`): reads the official MURA-v1.1 nested folder layout (`train/valid` → `XR_<BODY_PART>/patient<id>/study<id>_<label>/image<k>.png`) with the headerless labeled-studies CSVs. It keeps the first CSV row category (for example `XR_WRIST`) as the anatomical category, distinguishes the two folder names that both end in `study1_positive` across body parts by their full path, flags the same patient appearing in more than one split, and fails closed on conflicting labels. Legacy flat fixtures remain readable.
- **Typed dataset adapters** (`research/data/adapters.py`): `dataset_adapter(cfg)` selects the MRI or radiograph adapter; the case service uses it for both `slices` and radiograph `images` browsing.
- **Model** (`research/models/xray.py`): `XrayMultiViewCNN` (architecture id `xray_multiview_cnn`) encodes each radiograph view and pools across views into one study-level sigmoid output. The score is an abnormality flag for the study; it is not a fracture location or diagnosis.
- **Synthetic MURA-format fixture and smoke run**: `research/data/xray_synthetic.py` writes computer-generated phantom radiographs with fictional patient IDs in the official nested layout; `configs/xray_demo.yaml` (dataset `synthetic-xray`) and `configs/runs/xray_smoke.yaml` train and evaluate the smoke path. The public demo bundle does **not** include this fixture: no radiograph studies are advertised (`capabilities.radiographs.available` is false). Tests: `tests/test_mura_official.py` (official layout, two `study1_positive` folders, patient overlap detection, fail-closed conflicts, legacy compatibility) and `tests/test_xray_task.py` (shapes, loss mask, membership, model reload, smoke path). No real MURA data is downloaded or used.

## Model families and compatibility

`research/tasks.py` derives model families from the versioned task specifications (`MODEL_FAMILIES`, `ARCHITECTURE_FAMILY`):

| Family | Task type | Modality | Labels | Dataset formats | Architectures |
| --- | --- | --- | --- | --- | --- |
| `knee_mri_multilabel` | `multilabel_classification` | MRI | `abnormal`, `acl`, `meniscus` | `mrnet`, `synthetic-mrnet` | `baseline_cnn`, `mrnet_style`, `attention_resnet` |
| `xray_study_binary` | `binary_classification` | X-ray | `abnormal` | `mura`, `synthetic-xray` | `xray_multiview_cnn` |

The API adds the compatibility record to each model in `GET /api/models` (`task_type`, `modality`, `anatomy_region`, `compatible_dataset_formats`, `compatible_dataset_id`, `compatibility_note`). The Anatomy Explorer uses the same record to match models to structures.

### The compatibility guard

When a researcher queues an experiment (`POST /api/experiments`), the backend validates the model–dataset pairing against the family rules. A pairing is accepted only when:

- the dataset config id or format belongs to the family's allowed dataset formats (`mrnet` / `synthetic-mrnet` for the knee MRI family; `mura` / `synthetic-xray` for the X-ray family),
- the dataset `modality` matches (`MRI` or `X-ray`),
- the dataset `labels` match the family's label schema (`abnormal`, `acl`, `meniscus` or `abnormal`).

An incompatible pairing (for example a knee MRI model with a MURA radiograph dataset, an X-ray model with knee MRI, or a dataset with a different label set) is refused with `422 incompatible_model_dataset` before any record is written. The message names the mismatch. No experiment record is created for a refused request.

Adding a new model family therefore requires: a spec entry in `research/task_specs.py`, a mapping for each new architecture, and — for training — task-specific output heads and loss. Until then, other modalities stay `adapter_only` or `planned`, and the platform says so.

## Where this appears

- **Anatomy Explorer** `/anatomy`: task type and modality on each listed dataset and model.
- **Model Registry** `/registry`: architecture, task, modality, anatomy, dataset, version and compatibility note per registered model.
- **Dataset Library** `/datasets`: task types and integration status per registry dataset.
