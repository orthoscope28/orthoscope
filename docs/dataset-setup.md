# Dataset setup

This page gives the steps to place datasets locally. For the full registry (licenses, modality, task types, limitations and honest integration status of all eight datasets) see [datasets.md](datasets.md) and the Dataset Library at `/datasets`.

## Synthetic development fixture (public demo)

The repository ships a generator for a synthetic MRNet-format fixture. It creates phantom knee-like images with planted signals and distractor streaks, splits, labels and a realistic rate of missing planes. No patient data is involved.

```bash
# Generate the fixture (defaults: 90 train / 30 val / 30 test; the shipped config uses 90/40/40)
python -m research.data.synthetic --config configs/synthetic_mrnet.yaml --train 90 --val 40 --test 40 --slices 12 --size 128 --seed 7 --missing-plane-rate 0.07 --force

# Verify structure, labels, check disjointness and (optionally) read every file fully
python -m research.prepare_data --config configs/synthetic_mrnet.yaml --full
```

The last command writes `experiments/dataset_summaries/synthetic-mrnet_v1.0.0.json`, which the Dataset Explorer reads. The synthetic dataset is marked `public_demo: true` in `configs/synthetic_mrnet.yaml`, so its cases and slices are available in the public demonstration.

All results measured on this fixture are labelled **synthetic** throughout the API, exports, figures and model cards. They validate the software pipeline only.

## Real Stanford MRNet dataset (restricted)

MRNet is the Stanford knee MRI dataset introduced by Bien et al. (2018). It contains 1,370 knee MRI examinations: 1,104 abnormal, 319 with ACL tear and 508 with meniscal tear. The original split is 1,130 training examinations, 120 tuning examinations (directory `valid`) and 120 hidden test examinations.

### Key facts

- **Access**: requires registration and a signed Stanford Research Use Agreement. The data is **not** redistributed with this repository and is never downloaded by any script here.
- **Request page**: <https://stanfordmlgroup.github.io/projects/mrnet/> (follow the instructions there; access is granted or refused by the data owners).
- **Split sizes**: the public release provides labels for `train` and `valid`; the 120-examination `test` split has no public labels. This means the largest locally labeled evaluation in a typical authorized copy is the 120-examination tuning split.
- **Splits in this platform**: the loader uses MRNet's own `train`, `valid` (split name `val` in this platform) and `test` directories unchanged. It checks that exam IDs and patient IDs do not overlap between splits.

### Placing the data

1. Request access and download the dataset from the official page above.
2. Extract it so that the directory structure is:

```
data/mrnet/
  train/
    axial/      *.npy
    coronal/    *.npy
    sagittal/   *.npy
  valid/
    axial/      *.npy
    coronal/    *.npy
    sagittal/   *.npy
  train-abnormal.csv     # official per-condition files: exam id, 0/1 (no header row)
  train-acl.csv
  train-meniscus.csv
  valid-abnormal.csv
  valid-acl.csv
  valid-meniscus.csv
  test/                  # optional: the official archive has no test directory and no test labels
```

The extracted contents of `MRNet-v1.0` go directly into `data/mrnet` (`configs/mrnet.yaml` sets `root: data/mrnet`).

Label files: for each split the loader first looks for a combined `{split}-labels.csv` (for example `train-labels.csv`) with an `exam_id` (or `Case`) column and the columns `abnormal`, `acl` and `meniscus`. If that file is absent, it reads the official per-condition files listed above (`train-abnormal.csv`, `train-acl.csv`, `train-meniscus.csv`, `valid-*`). A missing `test/` directory is recorded as a warning only, so the 120-examination tuning split (`valid`) can be used for evaluation without a test set.

3. Run the integrity check and summary:

```bash
python -m research.prepare_data --config configs/mrnet.yaml --full
```

A missing dataset root is not an error for the web application: dataset cards show status `not_available`, access `registration_required`, and a message that explains what is missing. Nothing is generated or downloaded automatically.

### Split roles on MRNet

| Directory | Platform split name | Role |
| --- | --- | --- |
| `train` (1,130) | `train` | Fitting only |
| `valid` (120) | `val` | Tuning, early stopping, threshold selection (not an unbiased test) |
| `test` (120) | `test` | Only used when labels exist locally; otherwise reports are clearly marked as tuning-split metrics |

When no labeled test split exists, the platform reports validation-split metrics with a prominent note that they are tuning-split estimates. There is no hidden test evaluation and no external validation.

### What is not allowed

- Do not commit MRNet files, derived images, checkpoints trained on MRNet, or per-exam predictions from MRNet to a public repository. The `.gitignore` excludes `/data/`, `/experiments/` and `/models/` for this reason.
- Do not serve restricted cases to unauthenticated users. Dataset cases, slices, explanations, error lists and prediction exports from restricted datasets require research access (see Architecture).

## Stanford MURA (restricted, adapter only)

MURA contains upper-extremity radiographs (shoulder, humerus, elbow, forearm, wrist, hand, finger) with a study-level `abnormal` label. The label is a general abnormality flag, **not** a specific fracture or tear diagnosis.

- **Access**: request the data from Stanford AIMI and accept the MURA data use agreement; verify current terms with the owners.
- **Adapter**: `research/data/mura.py`, config `configs/mura.yaml` (root `data/mura`). It reads the official study folders and the `train_labeled_studies.csv` / `valid_labeled_studies.csv` label files.
- **Expected layout** (after you obtain the data under MURA's terms):

```
data/mura/
  train_labeled_studies.csv
  valid_labeled_studies.csv
  train/study00001_shoulder/image00001.png   # one folder per study
  valid/study00002_wrist/image00003.png
```

- **Status**: the adapter is implemented and covered by fixture-based tests. It has **not** been run on real MURA files in this project, MURA is not installed, and binary-classification training is not yet wired into the pipeline. The Dataset Library reports `adapter_implemented_data_not_installed`.
- Do not commit MURA images or derived pixel data. MURA has no pediatric patients; do not generalize to children.

## Other registry datasets

FracAtlas, VerSe, RibFrac, GRAZPEDWRI-DX and TotalSegmentator are identified in the registry with integration pending and no adapter. Their license posture and task types are listed in [datasets.md](datasets.md). Nothing downloads them.
