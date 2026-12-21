# Validation and TRIPOD+AI

This page describes what has been validated in this repository and what has not. The Validation page in the web interface shows the same information computed from the stored datasets and runs, so it updates as new experiments complete.

> For research and educational purposes only. Not intended for medical diagnosis, clinical decision-making, or treatment recommendations.

## Summary of validation status

| Area | Status | Notes |
| --- | --- | --- |
| Software pipeline (synthetic fixture) | Validated | Data generation, integrity check, training, evaluation, robustness, explainability, export, API and UI were exercised end to end on the synthetic fixture. |
| Real-data performance (MRNet) | Not available by default | Requires authorized access and local execution. No real-data metrics are claimed here. |
| External validation | Not performed | No independent institution, scanner or dataset has been evaluated. |
| Subgroup fairness | Not assessable | Labels contain no demographic attributes. No fairness claim is made. |
| Calibration | Reported | Brier score, ECE, MCE, calibration slope and intercept are stored per experiment; there is no post-hoc recalibration. |
| Threshold selection | Validation split only | Youden's J per label on `val`, applied unchanged to `test`; 0.5 threshold also reported. |
| Uncertainty | Reported | Bootstrap confidence intervals for AUROC and other metrics per label. |

## Data validation checks

`python -m research.prepare_data --config <dataset.yaml> --full` and every training run verify:

- expected split directories and label files,
- per-plane `.npy` shape (3D slices × height × width), finite values and dtype,
- missing planes (recorded per exam; handled with masks, never imputed with fake images),
- exam-ID and patient-ID disjointness between splits,
- label counts and co-occurrence per split,
- SHA-256 of files when full checking is enabled.

The results appear in the Dataset Explorer (integrity counts, issues, disjointness, split distributions).

## TRIPOD+AI oriented checklist

TRIPOD+AI (Collins et al., BMJ 2024) is aimed at clinical prediction model studies. This platform is a research testbed, not a clinical study, so the checklist is used here as a transparency guide. The Validation page renders the current status of each item with evidence from stored runs. Typical statuses are:

- **Addressed**: research-only framing and disclaimer; dataset provenance and licensing; split disjointness checks; preprocessing and augmentation documented and stored; architecture and training recorded in model cards; discrimination, calibration and operating-point metrics; bootstrap confidence intervals; validation-only threshold selection; intended use, prohibited uses and limitations; code, configs and results stored; cautious interpretation of explanation maps.
- **Partial**: evidence from real patient data (depends on whether real datasets are present).
- **Missing**: external validation; demographic subgroup fairness (data not available).

## Software testing versus scientific evaluation

Two kinds of work happen here and they answer different questions:

| | Software testing on synthetic fixtures | Scientific evaluation on authentic research data |
| --- | --- | --- |
| Question | Does the code run end to end and report correctly? | Does the method work on real examinations? |
| Data | Procedurally generated phantom knees (no patient data) | Authorized real data (for example Stanford MRNet under its agreement) |
| What a result can support | Bug reports, regression checks, protocol checks | Evidence about the research question, with limits |
| Status in this repository | Done: the 15-run suite ran on the synthetic fixture | **Not done:** no real dataset is installed and no real-data metric exists here |

## How to read synthetic results

Synthetic results show that the pipeline learns the planted phantom signals and reports them honestly with uncertainty. They say nothing about whether attention pooling helps on real knee MRI. Any comparison of attention versus pooling on the synthetic fixture is a software test, not a scientific answer to the research question.

## Recommended future experiments

1. **Real MRNet under the research use agreement.** Run the same 15-run suite on MRNet `train` / `valid`. Report tuning-split estimates with the explicit note, seed variance and paired bootstrap intervals. Report the outcome whatever it is.
2. **MURA upper-extremity general-abnormality study.** After binary-classification training is wired in, evaluate the MURA adapter on an authorized local copy. Report per-region AUROC. Never describe the label as a fracture diagnosis.
3. **Calibration and robustness.** Post-hoc calibration (temperature scaling) and robustness to intensity shift and noise on real data, reported next to the clean condition.
4. **External validation.** An independent labeled dataset from another institution, scanner or population before any generalisability claim.
5. **Preprocessing ablation on real data.** Does `input_size` or `max_slices` change the attention-versus-mean difference?

## Limitations that always apply

- Small evaluation sets (40 synthetic examinations, or 120 MRNet validation examinations when no labeled test split exists) give wide confidence intervals. The wide intervals in the synthetic comparison are expected and are reported as they are.
- Single-split evaluation with threshold tuning on the validation split.
- Labels come from the original dataset (for MRNet, derived from clinical reports via NLP), not from a fresh adjudicated read.
- Explanation maps show model sensitivity, not anatomical injury localisation.
- Bootstrapped paired p-values are exploratory and not corrected for multiple comparisons.
