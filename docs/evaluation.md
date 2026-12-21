# Evaluation, comparison and error analysis

## Metrics

For each split and label the pipeline computes:

- **Discrimination**: AUROC and AUPRC with examination-level bootstrap confidence intervals.
- **Calibration**: Brier score, expected calibration error (ECE), maximum calibration error (MCE), calibration slope and intercept, mean predicted probability.
- **Operating points**: as tuned threshold (Youden's J on the validation split, applied unchanged) and the fixed default threshold 0.5. Each reports accuracy, balanced accuracy, sensitivity, specificity, precision, recall, F1 and confusion counts, with bootstrap intervals where available.
- **Curves**: ROC and precision-recall points, reliability bins.
- **Macro averages** across the three labels.

Bootstrap settings (400 resamples, seed 42, percentile intervals, resampling examinations) are recorded with the metrics. With 40 synthetic or 120 MRNet validation examinations the intervals are wide; read differences between models together with their intervals and seed replicates.

The `train` metrics are diagnostics only and are not shown as evidence of performance.

## Robustness checks

Each completed experiment stores a `robustness` block: the evaluation split is re-scored under a small set of deterministic perturbations of the input tensors (for example intensity shift or added noise). Each condition reports the same metric structure as the clean condition. The robustness table is shown in Validation and in the experiment detail page. These are simple sensitivity checks, not a full stress test.

## Error analysis

`GET /api/experiments/{id}/errors?split=test` lists, per label:

- false positives and false negatives (up to 20 each, sorted by confidence),
- true positives and true negatives (samples),
- examinations with `|probability - threshold| <= 0.10` (borderline),
- confusion counts and the threshold used.

Every entry carries the `case_id`, which opens the examination directly in the Imaging Workspace. Notes attached to the response state that thresholds come from validation, that borderline cases are sensitive to threshold choice, that no demographic subgroup analysis is possible with these labels, and that these are research errors, not clinical misdiagnoses.

## Comparing experiments

The Comparison page and `GET /api/comparison?ids=exp-0001,exp-0002,...` (at most 8 experiments) build a joint view:

- **Rows**: one per experiment with model, seed, split, dataset, macro metrics, per-label metrics, robustness, runtime and size.
- **Aligned curves**: ROC, PR and calibration curves for experiments evaluated on the same split and dataset.
- **Paired comparisons**: for each pair of runs and each label, the AUROC difference (A − B), a bootstrap confidence interval and an approximate two-sided p-value computed on the examinations common to both runs. These are exploratory and not corrected for multiple comparisons.
- **Seed aggregates**: mean, standard deviation, minimum and maximum of macro and per-label AUROC across runs that share model, aggregation, fusion and planes.
- **CSV / JSON export** of the comparison (`GET /api/comparison/export?ids=...&format=csv`).

Alignment matters: comparing runs trained on different datasets or split definitions produces warnings, not silent pooling. Always check that compared runs share dataset version, preprocessing and split.

## Interpreting the research question

The primary question is answered by the attention-ResNet versus encoder-matched mean-pooling comparison. The suite provides three seeds of each so that seed variance is visible. A difference smaller than the seed-to-seed variation or with a confidence interval that spans zero is not evidence of an effect. Single-plane and fusion ablations from the same suite provide context on how much the slice aggregation choice matters compared with the choice of planes or fusion.

## Current limitations

- Synthetic fixture results do not estimate real clinical performance.
- No external validation has been done.
- No demographic attributes exist in the labels; fairness cannot be assessed.
- Threshold tuning and robustness checks use the validation split; test metrics are reported with tuned thresholds, so they are not threshold-independent.
- Confidence intervals and p-values are approximate and depend on the bootstrap settings.
