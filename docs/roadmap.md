# Roadmap and open problems

This is a research platform in active development. The list below separates what is done from what still needs work.

## Done in version 2.0.0

- **Identity and design system:** research-platform identity, paper/charcoal/teal palette, serif display headings, compact grouped navigation, redesigned home page.
- **Anatomy registry and explorer:** 54 musculoskeletal structures with hierarchy, aliases and laterality; schematic explorer with computed coverage per structure.
- **Dataset registry and library:** eight datasets with license, modality, task types, limits and installed state; Stanford MURA adapter (data not installed); Dataset Library page.
- **Task registry and compatibility guard:** seven task types, model families, per-model compatibility metadata and refusal of incompatible model–dataset pairs.
- **Model Registry page**, case search in the workspace, guided demonstration steps and glossary. The tour starts in Anatomy Explorer; when “Show overlay” is enabled on a case with no stored explanation, the workspace switches to the first case that has one and says so. Workspace links keep the case, plane, view and overlay settings.
- **Analytics v2 and owner console:** anonymous sessions, event deduplication, rate limits, date-filtered analytics with exports, feedback review with statuses; owner-only access with `ORTHOSCOPE_OWNER_TOKEN`.
- **Security and documentation:** reverse-proxy rule for the local research bypass, security, deployment, analytics, feedback, glossary, design and demo-script docs, changelog.
- **Fix:** ignore rules root-anchored so `research/data/` is tracked and a clean clone imports the backend.
- **Licence check, MURA prepare step and analytics filtering:** licence and access fields for the seven real datasets were checked against official pages on 2026-12-21 (sources stored in the registry); `research.prepare_data` now supports the MURA layout; automated browsers and opted-out owner browsers send no analytics events; Dataset Library links keep the selected dataset.

- **Public launch readiness:** per-page canonical/Open Graph metadata and JSON-LD, `robots.txt` and `sitemap.xml`, runtime `/api/*` proxy, synthetic-only public demo bundle for container hosting, visitor opt-out on the About page, owner console auto-refresh and mobile overflow fixes.

## Done in version 1.0.0 (preserved)

- Independent, configuration-driven pipeline: data preparation, training, evaluation, robustness checks, explainability, exports and model registry.
- Models: slice-CNN baseline (mean pooling), MRNet-style multi-plane CNN (max pooling, concatenation fusion), attention-ResNet (gated attention multiple-instance pooling) and encoder-matched mean-pooling controls.
- Controlled suite (`attention_vs_pooling`) with seed replicates, single-plane ablations, fusion ablation, no-augmentation ablation and class-weighting ablation, run on the synthetic fixture.
- Evaluation with bootstrap intervals, calibration metrics, validation-only threshold selection, robustness conditions, error analysis and paired bootstrap comparison.
- Grad-CAM and slice-influence explanations aligned with the preprocessed view in the Imaging Workspace.
- FastAPI backend with research-token gating, Next.js web interface with all pages, exports in CSV/JSON/PDF/PNG/SVG/YAML/ZIP, model cards, documentation, tests, Docker and CI files.
- Synthetic MRNet-format fixture so that the whole platform can be demonstrated without patient data.

## Next: real-data evaluation

1. Obtain authorized access to Stanford MRNet and run `prepare_data` with full integrity checking.
2. Run the controlled suite on MRNet's `train` / `valid` splits. Because the public `test` split has no labels, validation-split estimates will be reported with an explicit tuning-split note.
3. Report the attention-versus-mean-pooling difference with seed variance and bootstrap intervals, and update the Evidence section with the outcome, whatever it is.

## Recommended future research experiments

1. **Real MRNet attention-versus-pooling study** under the research use agreement, with the same 15-run protocol.
2. **Upper-extremity radiograph study on MURA** after binary-classification training is wired in; report per-region AUROC for general abnormality only.
3. **Calibration and robustness on real data:** temperature scaling, intensity shift and noise conditions.
4. **External validation** on an independent institution, scanner or population before any generalisability claim.
5. **Preprocessing sensitivity:** how `input_size` and `max_slices` change the attention-versus-mean difference.

## Open methodological problems

- **External validation**: an independent labeled dataset (different scanner, institution or population) is needed before any generalisability claim.
- **Fairness**: demographic attributes (age, sex, scanner/site) are not part of the MRNet labels, so subgroup performance cannot be estimated from it.
- **Threshold-free comparison**: tuned thresholds depend on the validation split; decision-curve or net-benefit analyses could complement the current metrics.
- **Calibration**: post-hoc calibration (temperature scaling, isotonic regression) is not implemented; calibration drift under domain shift is untested.
- **Spatial interpretability**: Grad-CAM at 80 × 80 resolution shows coarse sensitivity only; slice-level attention weights are not localisation ground truth.
- **Cross-validation**: repeated stratified splitting on the training data would give more stable estimates than a single split.
- **Bigger robustness battery**: scanner-like intensity transformations, slice dropout and plane dropout are candidates beyond the current simple perturbations.
- **Test-time aggregation variants**: attention over all slices from all planes jointly, versus per-plane attention followed by fusion.

## Engineering work

- Binary-classification training and evaluation for MURA (`adapter_only` today).
- Dataset adapters for FracAtlas, VerSe, RibFrac, GRAZPEDWRI-DX and TotalSegmentator; task pipelines for detection, segmentation and landmarks.
- CT window/level display in the workspace and radiograph projection metadata for X-ray cases.
- Multi-worker-safe rate limiting (behind a reverse proxy today; see [deployment.md](deployment.md)).
- Background job or file-watcher to refresh dataset caches without restart.
- Export of the full comparison page as a standalone report.
- Expanded test coverage for UI components (TypeScript) alongside the Python tests.
- Run the GitHub Actions CI workflow on GitHub and record the result.
