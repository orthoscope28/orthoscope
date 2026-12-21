# Methodology

## Current scope

The working pipeline trains and evaluates **multi-label examination-level classification of knee MRI** with three labels (`abnormal`, `acl`, `meniscus`) and up to three planes (axial, coronal, sagittal). Every registered model belongs to the `knee_mri_multilabel` family and is trained on MRNet-format data (the synthetic fixture, or authorized MRNet).

The platform describes a wider musculoskeletal scope (anatomy, dataset registry, task registry) so that other regions and tasks can be added. It does **not** yet train models for them. See [tasks.md](tasks.md).

## Task

Multi-label examination-level classification of knee MRI. Each examination has three binary labels derived from the MRNet annotation scheme: `abnormal` (any abnormality), `acl` (anterior cruciate ligament tear) and `meniscus` (meniscal tear). Three anatomical planes are available per examination: axial, coronal and sagittal.

## Preprocessing (`configs/preprocessing.yaml`)

- **Intensity**: per-slice percentile normalization (0.5th–99.5th percentile) scaled to [0, 1].
- **Slice selection**: deterministic even subsampling to at most `max_slices` slices per plane (9 for the standard protocol), so that every slice carries roughly equal anatomical coverage.
- **Spatial size**: bilinear resize to `input_size × input_size` (80 × 80) per slice.
- **Missing planes**: masked. A missing plane contributes nothing to pooling, and plane fusion averages only over available planes. Missing-plane rates are reported in dataset summaries.
- **Augmentation** (training only): small random affine transforms and intensity noise when enabled in the run configuration. Augmentation is never applied during evaluation or in the workspace preview. The `no_aug` ablated run disables it to measure sensitivity.

The same preprocessing function (`research/preprocessing/transforms.preprocess_plane`) is used for training tensors, Grad-CAM inputs and the **Preprocessed** slice view in the Imaging Workspace. This keeps overlays aligned with what the model actually sees.

## Models

| Model id | Aggregation | Plane fusion | Idea |
| --- | --- | --- | --- |
| `baseline-slicecnn` | Masked mean pooling over slices | Mean over available planes | Compact shared 2D slice encoder with stride-2 stem and a linear multi-label head. Reference point. |
| `mrnet-style` | Masked max pooling over slices | Concatenation of plane features + shared MLP | One slice encoder per plane, similar in spirit to the MRNet architecture. |
| `attn-resnet-attention` | Gated attention multiple-instance pooling (Ilse et al., 2018) over slices | Mean over available planes | Residual slice encoder; attention weights give a per-slice influence score. |
| `attn-resnet-mean` | Masked mean pooling over slices | Mean over available planes | Encoder-matched control for the primary question: identical residual encoder, no attention. |
| Single-plane and fusion controls (suite runs) | Same encoder family with restricted planes or alternate fusion | Sagittal-only, coronal-only, axial-only, concatenation fusion | Show how much each plane and fusion choice contributes under the same protocol. |
| `baseline-slicecnn` class-weighted | Mean pooling | Mean | Tests sensitivity to class imbalance weighting. |

All models output three logits (one per label). Parameters, receptive-field-relevant settings and aggregation type are stored per run in `run.json` and model cards. Each architecture is mapped to the `knee_mri_multilabel` family in `research/tasks.py`, which declares its task, modality, anatomy and label schema.

## Training protocol

- Optimizer: AdamW, learning rate 1e-3, weight decay from the run config, cosine learning-rate schedule.
- Loss: multi-label binary cross-entropy with logits, on examinations with available labels only.
- Batch size 10, up to 14 epochs, early stopping on validation loss with patience 4. The best validation-loss checkpoint is kept.
- Seeds: 42 for baseline, MRNet-style and main ablations; seeds 42, 123 and 2026 for the attention-ResNet and encoder-matched mean-pooling controls (repeated-seed comparison).
- Device: CPU by default (`cpu | cuda` selectable). Runs used in this repository were trained on CPU.

## Split roles

- `train`: model fitting only.
- `val` (MRNet directory name `valid`): tuning, early stopping, threshold selection and robustness checks. **Not** an unbiased evaluation split.
- `test`: held-out evaluation with labels, when labels are present in the local dataset directory. Primary split for reported metrics.
- `train` metrics are recorded for diagnostics (fit/overfit checks) and are never presented as performance evidence.

Thresholds are chosen on `val` by Youden's J per label and applied unchanged to `test`. The fixed 0.5 threshold is also reported.

## Evaluation

Per label and split: AUROC, AUPRC, Brier score, expected and maximum calibration error (ECE, MCE), calibration slope and intercept, and at tuned and default thresholds: accuracy, balanced accuracy, sensitivity, specificity, precision, recall, F1, confusion counts. Uncertainty uses examination-level percentile bootstrap confidence intervals (400 resamples by default, seed 42). Macro averages across the three labels are stored alongside per-label values.

Robustness checks re-evaluate the trained model on perturbed copies of the evaluation split (for example intensity shift or noise), reported as paired conditions next to the clean condition.

Paired comparisons between two runs use bootstrapping over examinations common to both runs; the p-value is an approximate two-sided bootstrap p-value and is exploratory (no multiplicity correction).

## Explainability

For a sample of evaluation examinations, the pipeline computes Grad-CAM maps on every preprocessed slice and, for attention models, the attention weight of each slice. Slice influence is normalized to sum to 1. Maps are stored as `uint8` arrays with rendered PNG and SVG overlays. They show where and on which slices the model is sensitive; they do **not** localise injury or prove that a tissue abnormality was detected.
