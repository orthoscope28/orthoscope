# Roadmap and open problems

This is a research platform in active development. The list below separates what is done from what still needs work.

## Done in this release

- Independent, configuration-driven pipeline: data preparation, training, evaluation, robustness checks, explainability, exports and model registry.
- Models: slice-CNN baseline (mean pooling), MRNet-style multi-plane CNN (max pooling, concatenation fusion), attention-ResNet (gated attention multiple-instance pooling) and encoder-matched mean-pooling controls.
- Controlled suite (`attention_vs_pooling`) with seed replicates, single-plane ablations, fusion ablation, no-augmentation ablation and class-weighting ablation.
- Evaluation with bootstrap intervals, calibration metrics, validation-only threshold selection, robustness conditions, error analysis and paired bootstrap comparison.
- Grad-CAM and slice-influence explanations aligned with the preprocessed view in the Imaging Workspace.
- FastAPI backend with research-token gating, Next.js web interface with all pages, exports in CSV/JSON/PDF/PNG/SVG/YAML/ZIP, model cards, documentation, tests, Docker and CI files.
- Synthetic MRNet-format fixture so that the whole platform can be demonstrated without patient data.

## Next: real-data evaluation

1. Obtain authorized access to Stanford MRNet and run `prepare_data` with full integrity checking.
2. Run the controlled suite on MRNet's `train` / `valid` splits. Because the public `test` split has no labels, validation-split estimates will be reported with an explicit tuning-split note.
3. Report the attention-versus-mean-pooling difference with seed variance and bootstrap intervals, and update the Evidence section with the outcome, whatever it is.

## Open methodological problems

- **External validation**: an independent labeled dataset (different scanner, institution or population) is needed before any generalisability claim.
- **Fairness**: demographic attributes (age, sex, scanner/site) are not part of the MRNet labels, so subgroup performance cannot be estimated from it.
- **Threshold-free comparison**: tuned thresholds depend on the validation split; decision-curve or net-benefit analyses could complement the current metrics.
- **Calibration**: post-hoc calibration (temperature scaling, isotonic regression) is not implemented; calibration drift under domain shift is untested.
- **Spatial interpretability**: Grad-CAM at 80 × 80 resolution shows coarse sensitivity only; slice-level attention weights are not localisation ground truth.
- **Cross-validation**: repeated stratified splitting on the training data would give more stable estimates than a single split.
- **Bigger robustness battery**: scanner-like intensity transformations, slice dropout and plane dropout are candidates beyond the current simple perturbations.
- **Test-time aggregation variants**: attention over all slices from all planes jointly, versus per-plane attention followed by fusion.

## Engineering improvements

- Periodic background job or file-watcher to refresh dataset caches without restart.
- Optional multi-user deployment notes with a reverse proxy for TLS and token handling.
- Export of the full comparison page as a standalone report.
- Expanded test coverage for UI components (TypeScript) alongside the Python tests.
