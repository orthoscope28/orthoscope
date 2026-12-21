# Dataset registry and library

OrthoScope Research keeps a machine-readable registry of musculoskeletal research datasets in `configs/dataset_registry.json`. The API serves it at `GET /api/dataset-registry`. The loader and validation live in `research/datasets_registry.py`. The web view is the Dataset Library at `/datasets`.

The registry describes data that is relevant to the platform. It does **not** mean the data is installed. Only the synthetic fixture is present in a default checkout, and it is generated locally. Every real dataset must be obtained by the researcher from its owners under their terms.

> Verify current license terms and access requirements with the dataset owners before use. Terms can change. Nothing in this repository downloads a dataset or accepts an agreement for you.

## Registry entry fields

Each entry in `configs/dataset_registry.json` contains:

| Field | Meaning |
| --- | --- |
| `id` | Stable identifier (`mrnet`, `mura`, …) |
| `name`, `version` | Dataset title and registry version |
| `authors` | Original authors, as cited |
| `url` | Official dataset page |
| `publication`, `doi` | Paper reference and DOI when one exists |
| `modality` | `MRI`, `X-ray`, `CT`, `CT and MRI` |
| `task_types` | Task ids from `configs/tasks.json` that the dataset can support |
| `anatomy_regions`, `anatomy_structures`, `anatomy_labels` | Region names, ids from `configs/anatomy.json`, and the label names the data carries |
| `annotation_definition` | What the label or annotation actually means (careful wording matters, see MURA below) |
| `provenance` | Where the images come from and how they are organized |
| `license` | Name, URL, access, redistribution and commercial-use posture |
| `redistribution_restrictions` | Plain statement of what may not be shared |
| `public_demo_eligible` | Whether images may be shown in the public demo (only the synthetic fixture is `true`) |
| `known_limitations` | Honest limits, including "data not installed" |
| `adapter` | Path to the adapter module, or `null` when none exists |
| `config` | Dataset config path (for example `configs/mrnet.yaml`) |
| `dataset_ids` | Dataset config ids that satisfy this registry entry when installed |
| `reported_scale` | Size reported in the publication. **Not** an installed count |
| `splits_available` | Splits the dataset provides |

At request time the API adds, from real local state:

| Added field | Meaning |
| --- | --- |
| `installed` | `true` when a matching dataset is available locally |
| `examinations`, `images`, `count_unit` | Installed counts, or `null` when not installed |
| `synthetic_fixture` | `true` only for the installed synthetic fixture |
| `integration_status` | `installed`, `installed_synthetic_fixture`, `adapter_implemented_data_not_installed` or `identified_integration_pending` |
| `access_note` | One-line note on what the state means for a visitor |

`reported_scale` values come from the dataset publications. They are never shown as installed counts.

## Coverage at a glance

| Dataset | Anatomy | Modality | Task type | Adapter | State in this repository |
| --- | --- | --- | --- | --- | --- |
| Synthetic MRNet-format fixture | Knee | MRI-like arrays | Multilabel classification | `research/data/synthetic.py` | Generated locally (gitignored). Public demo only. **Synthetic.** |
| Stanford MRNet | Knee (ACL, meniscus, abnormality) | MRI | Multilabel classification | `research/data/mrnet.py` | Adapter implemented. Data **not included** (restricted). |
| Stanford MURA | Shoulder, humerus, elbow, forearm, wrist, hand, finger | X-ray | Binary classification (general abnormality) | `research/data/mura.py` | Adapter implemented. Data **not installed**, adapter **not yet exercised on real MURA files**. |
| FracAtlas | Hand, leg, hip, shoulder | X-ray | Object detection, pathology segmentation (image-level fracture label also present) | none | Dataset identified. Integration pending. |
| VerSe | Cervical, thoracic, lumbar vertebrae | CT | Anatomical segmentation, landmark localization | none | Dataset identified. Integration pending. |
| RibFrac | Ribs | CT | Object detection, pathology segmentation | none | Dataset identified. Integration pending. |
| GRAZPEDWRI-DX | Pediatric wrist | X-ray | Object detection, binary classification | none | Dataset identified. Integration pending. Pediatric only. |
| TotalSegmentator | Many structures including bones | CT and MRI | Anatomical segmentation | none | Dataset identified. Integration pending. Segmentation, not pathology. |

The pipeline currently trains and evaluates **classification only** (knee MRI multilabel). See [tasks.md](tasks.md).

## Stanford MRNet

- **What it is:** 1,370 knee MRI examinations (1,104 abnormal, 319 ACL tear, 508 meniscal tear), collected at Stanford University Medical Center (2001–2012). Labels come from clinical reports.
- **Access:** registration and a signed Stanford Research Use Agreement. Not redistributed here and never downloaded by any script.
- **Task:** multilabel classification (`abnormal`, `acl`, `meniscus`). This is the only dataset that can answer the platform's research question on real examinations.
- **What the adapter supports:** the official layout (`train/`, `valid/`, per-plane `.npy` arrays) and both label formats: per-condition CSVs (`train-abnormal.csv`, `train-acl.csv`, `train-meniscus.csv`, `valid-*`) or a combined `{split}-labels.csv`. Missing label files produce an explicit error. Missing planes are recorded and masked, never filled with fake images.
- **Limits:** the public release has no labels for the 120-examination test split. Evaluation usually runs on the 120-examination tuning split (`valid`) and must be labelled as a tuning-split estimate. The hidden test split is not available and its labels are not invented.
- **Setup:** see [dataset-setup.md](dataset-setup.md).

## Stanford MURA

- **What it is:** upper-extremity musculoskeletal radiographs across seven regions: shoulder, humerus, elbow, forearm, wrist, hand and finger. Each study has a binary label from radiologist consensus. The original publication reports about 14,863 studies and 40,895 radiographs from 12,173 patients; check the official page for current numbers.
- **Access:** registration with Stanford AIMI and acceptance of the MURA data use agreement. Non-commercial research. Verify current terms with the owners.
- **Labels:** **study-level general abnormality** (`normal` 0, `abnormal` 1). It is **not** a fracture, tear or disease diagnosis. The platform and the adapter call it "abnormal" everywhere.
- **What the adapter supports (`research/data/mura.py`):** the official folder layout (`train/study00001_shoulder/image00001.png`, `valid/…`) and label files `train_labeled_studies.csv` / `valid_labeled_studies.csv`. It tolerates common column-name variants (`study`, `ImageID`, `Image Path`, `label`, `abnormal`). Every image in a study folder receives the study label. Study names are normalized on the numeric id plus region, so prefixed names resolve to the same study.
- **Config:** `configs/mura.yaml` sets `format: mura`, `root: data/mura`, modality `X-ray`, label `abnormal`.
- **Honest status:** the adapter and its loader are implemented and covered by fixture-based tests. **It has not been run on real MURA data in this project**, and no MURA results exist. Training for binary classification is not yet wired into the training pipeline (`adapter_only` in the task registry).
- **Limits:** MURA has no pediatric patients; do not generalize to children. Study folders can hold more than one image; all inherit the study label. Prevalence is roughly balanced by design of the original split.

Placing the data (after you obtain it under MURA's terms):

```
data/mura/
  train_labeled_studies.csv
  valid_labeled_studies.csv
  train/study00001_shoulder/image00001.png
  valid/study00002_wrist/image00003.png
```

## FracAtlas

- **What it is:** musculoskeletal fracture radiographs with image-level fracture labels, bounding boxes for fracture regions and segmentation masks. Regions covered include hand, leg, hip and shoulder.
- **Access:** Figshare record <https://doi.org/10.6084/m9.figshare.22363012>, listed as CC BY 4.0. Verify current terms with the dataset owners before use.
- **Task types:** object detection and pathology segmentation (planned). Image-level labels could also support binary classification.
- **Adapter:** none yet. Integration is pending. The registry keeps the three annotation levels separate: image label, bounding box, and mask.

## VerSe

- **What it is:** spine CT with vertebral labelling and segmentation, including vertebral level and instance masks.
- **Access:** VerSe challenge releases (<https://github.com/anjany/verse>). Research use terms apply; verify current terms with the dataset owners before use.
- **Task types:** anatomical segmentation and landmark localization (planned). Spine coverage is listed under the axial skeleton groups (cervical, thoracic, lumbar).
- **Adapter:** none yet. Integration is pending. Individual vertebral levels can be supported when the dataset provides reliable labels.

## RibFrac

- **What it is:** chest CT with rib fracture annotations (rib instance and fracture region).
- **Access:** RibFrac grand-challenge data use agreement with registration (<https://ribfrac.grand-challenge.org/>). Verify current terms with the dataset owners before use.
- **Task types:** object detection and pathology segmentation (planned).
- **Adapter:** none yet. Integration is pending.

## GRAZPEDWRI-DX

- **What it is:** pediatric wrist radiographs with fracture annotations (bounding boxes and segmentation masks) and other findings.
- **Access:** Figshare record <https://figshare.com/articles/dataset/GRAZPEDWRI-DX/14825193>, listed as CC BY 4.0. Verify current terms with the dataset owners before use.
- **Population:** **children and adolescents only.** Findings from this dataset must not be generalized to adults.
- **Task types:** object detection and binary classification (planned).
- **Adapter:** none yet. Integration is pending.

## TotalSegmentator

- **What it is:** CT (and MRI in newer releases) segmented into many anatomical structures, including bones and muscle groups.
- **Access:** code under Apache-2.0 (<https://github.com/wasserth/TotalSegmentator>); dataset on Zenodo listed as CC BY 4.0. Verify current terms with the dataset owners before use.
- **Task types:** anatomical segmentation (planned). Segmentation identifies anatomy; it does **not** identify pathology. A bone mask is not a fracture finding.
- **Adapter:** none yet. Integration is pending.

## Adding a dataset

1. Obtain the data lawfully and keep it under `data/<name>/` (gitignored).
2. Write an adapter in `research/data/<name>.py` and a config `configs/<name>.yaml`.
3. Add a registry entry to `configs/dataset_registry.json` with all `REQUIRED_FIELDS` listed in `research/datasets_registry.py`.
4. Add its structures to the matching anatomy entries where they are missing.
5. Run `pytest`. Validation checks required fields, unique ids and task ids.

Do not set `public_demo_eligible: true` for restricted data. Only the synthetic fixture is public.
