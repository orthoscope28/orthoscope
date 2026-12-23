# Reporting checklist (CLAIM 2024 and TRIPOD+AI)

This is a reporting aid, not a certification, registration or peer review. It maps the platform's current evidence to the domains of **CLAIM 2024** (Checklist for Artificial Intelligence in Medical Imaging, Mongan J, Moy L, Kahn CE Jr, *Radiol Artif Intell* 2024, doi:10.1148/ryai.240300) and the **TRIPOD+AI** statement (Collins GS, Moons KGM, Dhiman P, et al., *BMJ* 2024;385:e078378, doi:10.1136/bmj-2023-078378). Item wording is paraphrased; consult the publications for exact wording. Status values: **addressed**, **partial**, **missing**, **not applicable**.

The `/validation` page shows the TRIPOD+AI-oriented items computed from stored runs; this file adds the machine-learning and reporting context.

## Current scope statement

- Evidence is from a **synthetic development fixture** (computer-generated phantoms, 90/40/40 exams, seed 7) plus a smaller quick-profile fixture. Results check the software and protocol only. They are not evidence about real knee MRI or clinical performance.
- No model is trained on real patient data in this release. No external validation, no prospective evaluation, no fairness/subgroup analysis, no human reader study, no clinical trial.
- No clinical claim is made. Every page carries the research-only disclaimer.

## CLAIM 2024 domains

| Domain | Item (paraphrased) | Status | Evidence and gaps |
| --- | --- | --- | --- |
| Title / abstract | Identify as a study of AI; state intended use and data source | addressed | Site title, About, model cards and exports state research/education use and synthetic data. |
| Introduction | Scientific background and rationale; study question; current evidence | addressed | `docs/methodology.md`, research question in `configs/suites/attention_vs_pooling.yaml`, `/docs`. |
| Methods — study design | Prospective/retrospective, eligibility, blinding, data collection | partial | Software protocol is deterministic and documented (`docs/training.md`); no clinical study design exists. Not a patient study. |
| Methods — data sources | Source, dates, institution, licence, preprocessing, annotation | addressed for synthetic; missing for real | Synthetic fixture provenance is generated (`PROVENANCE.json`, dataset registry, `docs/provenance-ledger.json`). Real MRNet/MURA data are not included; access is blocked. |
| Methods — participants / cases | Inclusion/exclusion, how cases were selected, overlap check | partial | Synthetic splits are deterministic and checked for exam/patient overlap (`research/data/mrnet.py`, dataset summaries). No real participant selection. Patient IDs are synthetic. |
| Methods — AI algorithm | Architecture, inputs, outputs, training, hyperparameters, open code | addressed | Model cards, resolved `config.yaml`, `research/models/`, `docs/architecture.md`, code in repository. |
| Methods — training and tuning | Splits for training/tuning/evaluation, thresholds chosen without the test split | addressed | Train/val/test split; thresholds tuned on validation (Youden J) and applied unchanged to test; documented in model cards and `/validation`. Test split is a synthetic proxy, not a hidden test set. |
| Methods — evaluation | Independent test set, evaluation metrics, comparison methods, statistics | partial | Held-out synthetic test split with AUROC, AUPRC, Brier, ECE, confusion counts, paired bootstrap intervals (400 resamples). Evaluation set is small (40 exams); repeated seeds are not independent patients. |
| Methods — explainability | Type of explanation and how it was validated | partial | Grad-CAM and slice-influence weights are described in `/workspace` and `docs/methodology.md`. They are **not** clinically validated and must not be read as injury location. |
| Results — participants | Flow of cases, baseline characteristics | partial | Dataset summaries show counts, label distribution and missing planes. No demographics exist in the labels; fairness analysis is missing. |
| Results — model performance | Discrimination, calibration, uncertainty, operating points | addressed for synthetic | Computed from stored predictions: per-label AUROC/AUPRC with bootstrap CIs, Brier, ECE, confusion matrix, sensitivity/specificity, robustness probes (noise, slice dropout, plane removal). |
| Results — error analysis | Error examples, subgroup performance | partial | Per-experiment error analysis endpoint and "where models disagree" activity work on synthetic cases. No subgroup analysis (demographic labels absent). |
| Discussion — limitations | Limitations, generalizability, biases, harms | addressed | Model cards, `/validation`, About, `docs/roadmap.md`; honest synthetic-only, single-symptom fixture, no external validation. |
| Discussion — clinical applicability | Clinical role and intended benefit | not applicable | No clinical use is authorized. |
| Other — registration / protocol | Protocol registration or analysis plan | partial | Analysis plan is described in `/compare` (reproduce comparison) and docs, but was written after existing results were seen; it is **not** a prospectively registered protocol. |
| Other — code and data availability | Code, trained model, data availability | partial | MIT-licensed source; synthetic fixture generator and locked environment; demo artifacts for synthetic runs; real data remain restricted, no weights of real-data models. |
| Other — funding / conflicts | Funding, conflicts of interest, role of funders | missing | No funding statement exists. Add one before any formal submission. |
| Other — human review | Reader study or expert review | missing | Pilot review kit exists (`docs/pilot-kit.md`); no real reviewer evidence has been collected. Feedback is usability input, not validation. |

## TRIPOD+AI key items

| Area | Item (paraphrased) | Status | Evidence and gaps |
| --- | --- | --- | --- |
| Title and abstract | Identify prediction-model study, AI use, intended use | addressed | Title, disclaimer, `/validation`. |
| Background | Rationale, objectives, existing evidence | addressed | Research question in `/docs` and suite config. |
| Methods — data | Source of data, eligibility, outcome definition, predictors | addressed (synthetic) / missing (real) | Dataset registry, summaries, `docs/datasets.md`. Real datasets not installed. |
| Methods — sample size | How sample size was decided | partial | Fixture size chosen for CPU software testing, not power. Stated in fixture notes. |
| Methods — missing data | How missing planes/labels are handled | addressed | Missing-plane handling in `research/data/mrnet.py`, masked loss and masked pooling; documented. |
| Methods — model development | Preprocessing, feature selection, hyperparameters, tuning, threshold selection | addressed | Resolved configs, training code, threshold protocol on validation. |
| Methods — performance | Metrics, calibration, uncertainty, model comparison | addressed | AUROC/AUPRC, Brier, ECE, bootstrap CIs, paired comparisons with resample counts. |
| Methods — fairness / subgroups | Subgroup performance | missing | Labels have no demographic attributes; explicitly stated in `/validation`. |
| Results | Participants, model performance, uncertainty, comparison | addressed (synthetic) | Stored runs, comparison page, exports. |
| Discussion | Limitations, interpretation, generalizability | addressed | Every model card and `/validation`. |
| Other — code and data | Availability of code, data, model, protocol | partial | Source zip and bundle builder; restricted data not included; no analysis plan registration. |
| Other — AI disclosure | Role of AI tools | addressed | `docs/ai-disclosure.md`, About page. |

## Minimum additions before any real-data or clinical submission

1. Authorized real data (MRNet with agreement; any authentic teaching images with review and rights).
2. External validation on an independent site/scanner or explicit statement that none exists.
3. Pre-specified analysis plan (before looking at outcomes) or clear retrospective labeling.
4. Sample-size/power justification for the intended claim.
5. Fairness/subgroup plan where demographic data are lawfully available.
6. Real human review evidence (educator/clinician) with permission for any attribution.
7. Funding/conflict-of-interest statement.
8. Full citation of the exact dataset release, version and access date.

Reporting checklists do not certify the software. The synthetic educational beta can be shown as a research and education demo only when all public labels stay honest.
