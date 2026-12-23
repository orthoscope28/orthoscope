# Dataset registry and library

OrthoScope Research keeps a machine-readable registry of musculoskeletal research datasets in `configs/dataset_registry.json`. The API serves it at `GET /api/dataset-registry`. The loader and validation live in `research/datasets_registry.py`. The web view is the Dataset Library at `/datasets` (a dataset can be linked directly, for example `/datasets?dataset=synthetic-mrnet`).

The registry describes data that is relevant to the platform. It does **not** mean the data is installed. Only the synthetic fixture is present in a default checkout, and it is generated locally. Every real dataset must be obtained by the researcher from its owners under their terms.

> **Licence check: 2026-12-21.** Licence and access fields for the seven real datasets were checked against official pages and records on that date. Each entry stores `verified_on` and `verification_sources` (the pages used). Terms can change: confirm with the dataset owners before use. Nothing in this repository downloads a dataset or accepts an agreement for you.

## Registry entry fields

Each entry in `configs/dataset_registry.json` contains:

| Field | Meaning |
| --- | --- |
| `id` | Stable identifier (`mrnet`, `mura`, …) |
| `name`, `version` | Dataset title and registry entry revision (all entries are revision 1.0.0). This is **not** the dataset release; the release described is stated in `provenance`. |
| `authors` | Original authors, as cited |
| `url` | Official dataset page |
| `publication`, `doi` | Paper reference and DOI when one exists |
| `modality` | `MRI`, `X-ray`, `CT`, `CT and MRI` |
| `task_types` | Task ids from `configs/tasks.json` that the dataset can support |
| `anatomy_regions`, `anatomy_structures`, `anatomy_labels` | Region names, ids from `configs/anatomy.json`, and the label names the data carries |
| `annotation_definition` | What the label or annotation actually means (careful wording matters, see MURA below) |
| `provenance` | Where the images come from and how they are organized |
| `license` | Name, URL, access, redistribution, commercial-use posture and attribution note |
| `redistribution_restrictions` | Plain statement of what may not be shared |
| `public_demo_eligible` | Whether images may be shown in the public demo (only the synthetic fixture is `true`) |
| `known_limitations` | Honest limits, including "data not installed" |
| `verified_on`, `verification_sources` | Date the licence and access fields were last checked, and the official pages used (real datasets only) |
| `adapter` | Path to the adapter module, or `null` when none exists |
| `config` | Dataset config path (for example `configs/mrnet.yaml`) |
| `dataset_ids` | Dataset config ids that satisfy this registry entry when installed |
| `reported_scale` | Size reported in the publication or official record. **Not** an installed count. An optional `note` states the exact unit (per-plane series, annotated vertebrae, CT scans and so on). |
| `splits_available` | Splits the dataset provides |

At request time the API adds, from real local state:

| Added field | Meaning |
| --- | --- |
| `installed` | `true` when a matching dataset is available locally |
| `examinations`, `images`, `count_unit` | Installed counts, or `null` when not installed |
| `synthetic_fixture` | `true` only for the installed synthetic fixture |
| `integration_status` | `installed`, `installed_synthetic_fixture`, `adapter_implemented_data_not_installed` or `identified_integration_pending` |
| `access_note` | One-line note on what the state means for a visitor |

`reported_scale` values come from the dataset publications or official records. They are never shown as installed counts.

## Coverage at a glance

| Dataset | Anatomy | Modality | Task type | Adapter | State in this repository |
| --- | --- | --- | --- | --- | --- |
| Synthetic MRNet-format fixture | Knee | MRI-like arrays | Multilabel classification | `research/data/synthetic.py` | Generated locally (gitignored). Public demo only. **Synthetic.** |
| Stanford MRNet | Knee (ACL, meniscus, abnormality) | MRI | Multilabel classification | `research/data/mrnet.py` | Adapter implemented. Data **not included** (restricted). |
| Stanford MURA | Shoulder, humerus, elbow, forearm, wrist, hand, finger | X-ray | Binary classification (general abnormality) | `research/data/mura.py` | Adapter and `prepare_data` support implemented. Data **not installed**, adapter **not yet exercised on real MURA files**. |
| FracAtlas | Hand, leg, hip, shoulder | X-ray | Binary classification, object detection, pathology segmentation | none | Dataset identified. Integration pending. |
| VerSe | Cervical, thoracic, lumbar vertebrae | CT | Anatomical segmentation, landmark localization | none | Dataset identified. Integration pending. |
| RibFrac | Ribs | CT | Object detection, pathology segmentation | none | Dataset identified. Integration pending. |
| GRAZPEDWRI-DX | Pediatric wrist | X-ray | Object detection, multilabel classification | none | Dataset identified. Integration pending. Pediatric only. |
| TotalSegmentator | Many structures including bones | CT and MRI | Anatomical segmentation | none | Dataset identified. Integration pending. Segmentation, not pathology. |

The pipeline currently trains and evaluates **classification only** (knee MRI multilabel). See [tasks.md](tasks.md).

## Stanford MRNet

- **What it is:** 1,370 knee MRI examinations (1,130 training exams from 1,088 patients, 120 validation/tuning exams from 111 patients, 120 hidden test exams from 113 patients), collected at Stanford University Medical Center (2001–2012). Labels come from clinical reports. The public release has no labels for the hidden test split.
- **Access and licence (checked 2026-12-21):** Stanford MRNet Research Use Agreement. Apply for access on Stanford Redivis (<https://stanford.redivis.com/datasets/4a2c-4cpkzrn2c>) and accept the terms; each user registers individually. The agreement grants personal, **non-commercial research use only** and prohibits distributing, publishing or reproducing any portion of the dataset (or sharing the download link) without prior written permission. It also prohibits derivative works. Commercial use needs a separate licence from Stanford AIMI (<https://aimi.stanford.edu/datasets/mrnet-knee-mris>). Not redistributed here and never downloaded by any script.
- **Citation:** Bien N, Rajpurkar P, Ball RL, et al. *PLoS Medicine* 15(11):e1002699 (2018), DOI 10.1371/journal.pmed.1002699. Stanford AIMI also asks users to cite DOI 10.71718/rcbp-8c35.
- **Task:** multilabel classification (`abnormal`, `acl`, `meniscus`). This is the only dataset that can answer the platform's research question on real examinations.
- **What the adapter supports:** the official layout (`train/`, `valid/`, per-plane `.npy` arrays) and both label formats: per-condition CSVs (`train-abnormal.csv`, `train-acl.csv`, `train-meniscus.csv`, `valid-*`) or a combined `{split}-labels.csv`. Missing label files produce an explicit error. Missing planes are recorded and masked, never filled with fake images.
- **Limits:** the public release has no labels for the 120-examination test split. Evaluation usually runs on the 120-examination tuning split (`valid`) and must be labelled as a tuning-split estimate. The hidden test split is not available and its labels are not invented.
- **Setup:** see [dataset-setup.md](dataset-setup.md).

## Stanford MURA

- **What it is:** upper-extremity musculoskeletal radiographs across seven regions: shoulder, humerus, elbow, forearm, wrist, hand and finger. Each study has a binary label from radiologist consensus. The original publication reports **14,863 studies, 12,173 patients and 40,561 images** (train: 13,457 studies / 36,808 images; valid: 1,199 studies / 3,197 images; test: 207 studies / 556 images; the competition test labels are hidden).
- **Access and licence (checked 2026-12-21):** Stanford MURA Research Use Agreement. Apply for access on Stanford Redivis (<https://stanford.redivis.com/datasets/cv1a-apytk3j44>) and accept the terms; each user registers individually. Non-commercial research only; no distribution or reproduction of any portion of the dataset without prior written permission. Commercial use needs a separate licence from Stanford AIMI (<https://aimi.stanford.edu/datasets/mura-msk-xrays>).
- **Citation:** Rajpurkar P, Irvin J, Bagul A, et al. *MURA: Large Dataset for Abnormality Detection in Musculoskeletal Radiographs*, arXiv:1712.06957 (2017), DOI 10.48550/arXiv.1712.06957. Stanford AIMI also asks users to cite DOI 10.71718/cwh3-0p32.
- **Labels:** **study-level general abnormality** (`normal` 0, `abnormal` 1). It is **not** a fracture, tear or disease diagnosis. The platform and the adapter call it "abnormal" everywhere.
- **What the adapter supports (`research/data/mura.py`):** the official folder layout (`train/study00001_shoulder/image00001.png`, `valid/…`) and label files `train_labeled_studies.csv` / `valid_labeled_studies.csv`. It tolerates common column-name variants (`study`, `ImageID`, `Image Path`, `label`, `abnormal`). Every image in a study folder receives the study label. Study names are normalized on the numeric id plus region, so prefixed names resolve to the same study.
- **Dataset preparation:** `python -m research.prepare_data --config configs/mura.yaml` validates a MURA-format directory and writes a summary (`research/prepare_data.py` dispatches on `format: mura`). Add `--full` to decode every image, mark undecodable files as malformed and record a per-split SHA-256 digest (also used by `tests/test_v2_mura.py` on a synthetic MURA-format folder; not yet run on real MURA files). `configs/mura.yaml` sets `format: mura`, `root: data/mura`, modality `X-ray`, label `abnormal`.
- **Honest status:** the adapter, its loader and the prepare step are implemented and covered by fixture-based tests. **It has not been run on real MURA data in this project**, and no MURA results exist. Training for binary classification is not yet wired into the training pipeline (`adapter_only` in the task registry).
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

- **What it is:** musculoskeletal fracture radiographs (JPG X-ray images) covering hand, leg, hip and shoulder. The current Figshare record (version 7, posted 2026-06-13) lists **4,073 images**; the Scientific Data paper reports 4,083 images, 717 fractured images and 922 fracture instances, and the record notes that counts can differ from the paper after updates. The paper reports an age range of 8 months to 78 years.
- **Annotations:** an image-level global fracture label (fractured / not fractured), a bounding box for each fracture instance and a polygon mask for each fracture instance. Annotations are supplied in COCO, VGG, YOLO and Pascal VOC formats plus CSV labels. These are distinct annotation levels and must not be mixed.
- **Access and licence (checked 2026-12-21):** Figshare record <https://doi.org/10.6084/m9.figshare.22363012>, **CC BY 4.0**. The paper states it can be downloaded without registration. Redistribution and commercial use are permitted with attribution.
- **Citation:** Abedeen et al. *Scientific Data* 10, 521 (2023), DOI 10.1038/s41597-023-02432-4.
- **Task types:** binary classification, object detection and pathology segmentation (planned).
- **Adapter:** none yet. Integration is pending.

## VerSe

- **What it is:** multi-centre, multi-vendor spine CT with per-vertebra voxel masks, per-vertebra labels (cervical through lumbar, including variants such as T13 and L6) and centroid coordinates in JSON. Sacrum and coccyx are not labelled. **374 CT scans from 355 patients with 4,505 annotated vertebrae** (VerSe'19: 160 scans; VerSe'20: 319 scans; overlapping patients). Adult population: VerSe'20 included subjects older than 18 years; benchmark mean age about 59 years.
- **Access and licence (checked 2026-12-21):** public downloads through <https://github.com/anjany/verse> and OSF (VerSe'19 and VerSe'20 releases). Data is **CC BY-SA 4.0**; repository code is MIT. No registration on the maintained route. OSF asks users to cite the papers. The legacy VerSe'19 OSF wiki still says CC BY-SA 2.0, so confirm the licence of the release you download.
- **Citation:** Sekuboyina A, Husseini M, Bayat A, et al. *Medical Image Analysis* 73:102166 (2021), DOI 10.1016/j.media.2021.102166. OSF also asks users to cite Löffler et al. (DOI 10.1148/ryai.2020190138) and Liebl et al. (DOI 10.1038/s41597-021-01060-0).
- **Task types:** anatomical segmentation and landmark localization (planned). Spine coverage is listed under the axial skeleton groups (cervical, thoracic, lumbar).
- **Adapter:** none yet. Integration is pending.

## RibFrac

- **What it is:** chest-abdomen CT scans with voxel-level rib fracture instance masks and a fracture type label (buckle, nondisplaced, displaced or segmental; some records use -1 for undefined or unclassifiable fractures). The public challenge benchmark has **660 CT scans** (420 training, 80 validation, 160 evaluation) with about 5,000 rib fractures; evaluation labels are not public. Adult population (mean age 55.1 years, range 21–94).
- **Access and licence (checked 2026-12-21):** <https://ribfrac.grand-challenge.org/> — **CC BY-NC 4.0**. Join the challenge (free registration) to access the official dataset; some training parts are also posted on Zenodo by the creators (<https://zenodo.org/records/3893508>). NonCommercial: no commercial use. The dataset page is login-gated, so confirm its terms after joining.
- **Citation:** Yang et al., *IEEE TMI* 44(8):3410–3427 (2025), DOI 10.1109/TMI.2025.3565514; Jin L, et al. *EBioMedicine* 62:103106 (2020), DOI 10.1016/j.ebiom.2020.103106.
- **Task types:** object detection and pathology segmentation (planned).
- **Adapter:** none yet. Integration is pending.

## GRAZPEDWRI-DX

- **What it is:** **20,327 pediatric wrist radiographs, 10,643 studies from 6,091 patients** (16-bit grayscale PNG; typically posteroanterior and lateral projections), released on Figshare (version 2, posted 2022-05-06). Annotations: 74,459 image-level tags/classifications and 67,771 labelled objects marked as bounding boxes, polygons or two-point lines (including 18,090 fracture boxes). There are no dense pixel segmentation masks.
- **Access and licence (checked 2026-12-21):** Figshare record <https://figshare.com/articles/dataset/GRAZPEDWRI-DX/14825193>, **CC BY 4.0**. The paper states free access without user registration. Redistribution and commercial use are permitted with attribution.
- **Citation:** Nagy et al. *Scientific Data* 9, 222 (2022), DOI 10.1038/s41597-022-01328-z.
- **Population:** **children and adolescents only** (mean age 10.9 years, range 0.2–19). Findings from this dataset must not be generalized to adults.
- **Task types:** object detection and multilabel classification (planned).
- **Adapter:** none yet. Integration is pending.

## TotalSegmentator

- **What it is:** CT (and a separate MRI dataset) segmented into anatomical structures, including bones and intervertebral discs. The current CT dataset (v3.0.0) has **1,939 CT images and 117 structures** (37.4 GB, DOI 10.5281/zenodo.22688904) and adds 291 pediatric CT images to the earlier release. The companion MRI dataset (v3.0.0) has 1,296 MR images and 50 structures (DOI 10.5281/zenodo.22688334). The earlier v2 CT release had 1,228 CT images (DOI 10.5281/zenodo.10047292).
- **Access and licence (checked 2026-12-21):** layered. The dataset is **CC BY 4.0** on Zenodo; the repository code is **Apache-2.0**. Default tasks such as the 117-class `total` CT task and the 50-class `total_mr` task are openly available. Some additional tasks (for example `appendicular_bones`) need a free academic non-commercial licence or a commercial licence from the author, and that agreement forbids redistribution of those model weights. Check which component you use.
- **Citation:** Wasserthal J, et al. *Radiology: Artificial Intelligence* 5(5):e230024 (2023), DOI 10.1148/ryai.230024.
- **Task types:** anatomical segmentation (planned). Segmentation identifies normal anatomy; it does **not** identify pathology. A bone mask is not a fracture finding.
- **Adapter:** none yet. Integration is pending.

## Adding a dataset

1. Obtain the data lawfully and keep it under `data/<name>/` (gitignored).
2. Write an adapter in `research/data/<name>.py` and a config `configs/<name>.yaml`.
3. Add a `format` branch to `research/prepare_data.py` (`mrnet` and `mura` are supported today).
4. Add a registry entry to `configs/dataset_registry.json` with all `REQUIRED_FIELDS` listed in `research/datasets_registry.py`, plus `verified_on` and `verification_sources` for a real dataset.
5. Add its structures to the matching anatomy entries where they are missing.
6. Run `pytest`. Validation checks required fields, unique ids and task ids.

Do not set `public_demo_eligible: true` for restricted data. Only the synthetic fixture is public.
