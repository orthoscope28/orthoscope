# Model cards

Every trained model version has a generated model card. Cards are built by `research/model_card.py` from the stored experiment record; no numbers are edited by hand.

## Where cards live

- Markdown file: `models/<model_id>/<version>/MODEL_CARD.md`
- Structured JSON inside `build_model_card(run, version)["structured"]`, served by `GET /api/models/{model_id}/card?version=<version>`
- The web interface renders the structured fields and the Markdown on model detail views.

## Versions

A model id such as `baseline-slicecnn` or `attn-resnet-attention` can have several versions. Each training run that registers a checkpoint creates a new version (`v1`, `v2`, ...) with its own checkpoint, SHA-256 and run id. `models/registry.json` keeps the version history (version, run id, seed, training date, metrics summary). The latest version is the default when no version is specified.

## Sections of a card

| Section | Content |
| --- | --- |
| Purpose / research question | What the model is for (research classification of examination-level labels) and the question of its run. |
| Architecture | Architecture id, family, parameter count, planes, aggregation, fusion, input size. |
| Training data | Dataset id, name, version, synthetic flag, split sizes, labels, split role note. |
| Dataset restrictions | License and redistribution terms; for restricted data a reminder that derived artifacts must not be redistributed. |
| Performance | Measured metrics for the primary split (per label and macro, with confidence intervals), and other recorded splits. |
| Robustness | Perturbed-condition metrics for the same split. |
| Uncertainty | Bootstrap settings; whether repeated-seed variance is available in the same run. |
| Explainability | Whether Grad-CAM / slice-influence maps exist, the method, and the disclaimer that maps show sensitivity, not injury location. |
| Intended use / prohibited uses | Education and methods research only; no diagnosis, triage, treatment planning or processing of personal scans. |
| Limitations | Synthetic-data warnings, split limitations, missing subgroup analysis, no external validation. |
| External validation | Always `performed: false` in the current release. |
| Version history | Previous versions of the same model id with their run ids and dates. |
| Citations / disclaimer / AI disclosure | References and the research-only notice. |

## Reading synthetic model cards

Cards built on the synthetic fixture state `synthetic: true` and include a limitation that performance is measured on computer-generated phantoms and is not evidence about real knee MRI. Do not cite these metrics as clinical findings.
