# Research overview

**OrthoScope Research** is an open-source, research-only platform for studying how knee MRI slices are aggregated into an examination-level classification. It combines a transparent ML pipeline (`research/`), a read-mostly API (`backend/`), and a web interface (`frontend/`).

> For research and educational purposes only. This experimental platform is not intended for medical diagnosis, clinical decision-making, or treatment recommendations.

## Research question

> Does attention-based aggregation of MRI slices improve examination-level classification compared with conventional pooling methods under identical experimental conditions?

The question is tested by training an attention-pooling model and encoder-matched conventional pooling controls (mean pooling, max pooling) on the same splits, preprocessing, optimizer and evaluation code. The Study Comparison page and the suite `configs/suites/attention_vs_pooling.yaml` implement this design.

## Evidence status

Results shown in the platform are **computed from stored runs, never typed in by hand**. Two kinds of data can exist:

| Data | Status | What results mean |
| --- | --- | --- |
| Synthetic fixture (`synthetic-mrnet` v1.0.0) | Public demonstration; computer-generated phantom knees | They validate that the software, protocol and reporting work end to end. They are **not** evidence about real knee MRI or clinical performance. |
| Stanford MRNet (`mrnet` v1.0.0) | Restricted: requires registration and a signed research use agreement; not redistributed | The only data that can answer the research question about real examinations. Not present by default. |

When only the synthetic fixture is loaded, the Overview page, dataset cards, model cards and exports state that clearly. Real-data results appear only after an authorized researcher places MRNet locally and runs the same commands.

## What the platform does

- **Reproducible pipeline**: configuration-driven preprocessing, training, evaluation, robustness checks, explainability, export and model registration.
- **Controlled comparisons**: baseline slice-CNN (mean pooling), MRNet-style multi-plane CNN (max pooling), attention-ResNet (gated attention multiple-instance learning) and encoder-matched pooling controls, plus seed replicates and ablations.
- **Explainability**: per-slice Grad-CAM maps and attention-style slice-influence weights for selected cases, aligned with the preprocessed slice view in the Imaging Workspace.
- **Error analysis**: false positives, false negatives and borderline scores per label and experiment.
- **Exports**: CSV, JSON, PDF, PNG, SVG, resolved YAML configuration and prediction archives.
- **Model cards**: generated from measured metrics with intended use, prohibited uses and limitations.
- **Privacy safeguards**: no uploads, no patient-identifiable data, no diagnosis output, research-token gate for restricted data and training.

## What the platform does not do

- It does not accept uploads of personal medical images.
- It does not produce diagnoses or treatment advice.
- It does not redistribute MRNet or any restricted data.
- It does not claim clinical validity, fairness across demographic groups, or external generalisability.
