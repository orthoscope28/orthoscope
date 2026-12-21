# Research overview

**OrthoScope Research** is an open research platform for musculoskeletal imaging and computational orthopedics. It is research and education software. It combines a transparent ML pipeline (`research/`), a read-mostly API (`backend/`) and a web interface (`frontend/`).

> For research and educational purposes only. This experimental platform is not intended for medical diagnosis, clinical decision-making, or treatment recommendations.

## Who it is for

Orthopedic researchers, medical students, biomedical engineering students, sports medicine researchers, musculoskeletal imaging researchers, computational biomechanics researchers, and anyone learning about medical imaging and artificial intelligence.

## Research question

> Does attention-based aggregation of MRI slices improve examination-level classification compared with conventional pooling methods under identical experimental conditions?

The question is tested by training an attention-pooling model and encoder-matched conventional pooling controls (mean pooling, max pooling) on the same splits, preprocessing, optimizer and evaluation code. The suite `configs/suites/attention_vs_pooling.yaml` and the Model Comparison page implement this design.

## What you can do on the platform

- **Explore anatomy.** The Anatomy Explorer (`/anatomy`) shows a full-body musculoskeletal hierarchy and, for each structure, its computed coverage: installed research imaging, registered models, adapter implemented, dataset identified, or anatomy reference only.
- **Study imaging.** The Imaging Workspace (`/workspace`) shows cases and slices in a dark workstation view with zoom, pan, window and level, raw versus preprocessed comparison, Grad-CAM overlays and slice influence.
- **Check dataset coverage.** The Dataset Library (`/datasets`) lists the registry of musculoskeletal datasets with licenses, modality, task types and honest integration status.
- **Inspect models.** The Model Registry (`/registry`) lists every registered model version with architecture, task, modality, dataset and limits.
- **Compare runs.** The Experiments and Model Comparison pages show stored results, confidence intervals and paired differences.
- **Learn the terms.** The Glossary (`/glossary`) defines imaging and machine-learning terms in plain words.
- **Give feedback.** The Feedback page (`/feedback`) invites review from researchers, students and clinicians.

## Evidence status

Results shown in the platform are **computed from stored runs, never typed in by hand**. Two kinds of data can exist:

| Data | Status | What results mean |
| --- | --- | --- |
| Synthetic fixture (`synthetic-mrnet` v1.0.0) | Public demonstration; computer-generated phantom knees | They validate that the software, protocol and reporting work end to end. They are **not** evidence about real knee MRI or clinical performance. |
| Stanford MRNet (`mrnet` v1.0.0) | Restricted: requires registration and a signed research use agreement; not redistributed | The only data that can answer the research question about real examinations. Not present by default. |

When only the synthetic fixture is loaded, the Overview page, dataset cards, model cards and exports state that clearly. Real-data results appear only after an authorized researcher places MRNet locally and runs the same commands.

Other datasets in the registry (MURA, FracAtlas, VerSe, RibFrac, GRAZPEDWRI-DX, TotalSegmentator) are **not installed**. MURA has an adapter; the rest are identified with integration pending. See [datasets.md](datasets.md).

## Capability versus coverage

Anatomy entries and dataset entries describe scope. They do not mean a model exists. Today every registered model is a knee MRI classifier trained on the synthetic fixture. No model in this repository is trained on real patient data, and no model covers another modality or body region. The platform distinguishes these states on screen.

## What the platform does not do

- It does not accept uploads of personal medical images.
- It does not produce diagnoses or treatment advice.
- It does not redistribute MRNet, MURA or any restricted data.
- It does not claim clinical validity, fairness across demographic groups, or external generalisability.
