# Contributing

Contributions are welcome: bug reports, documentation fixes, new pooled/attention aggregation strategies, evaluation improvements, registry entries, and real-data results reported with enough detail to be checked.

## Ground rules

1. **Research-only framing.** Every user-facing addition must keep the research-only disclaimer and must not present outputs as diagnosis or treatment advice.
2. **No fabricated results.** Never hard-code metrics, figures or claims. Everything shown must come from stored artifacts produced by code in this repository.
3. **No restricted data.** Do not commit MRNet or MURA files, derived images, checkpoints trained on restricted data, or per-exam predictions from restricted data. Do not add scripts that download restricted datasets automatically or accept their agreements.
4. **No patient uploads.** Do not add endpoints or forms that accept medical images.
5. **Label synthetic results.** Any result obtained on the synthetic fixture must be marked as synthetic in the API payload, UI and exports.
6. **Coverage is computed, not claimed.** Do not add a status field to the anatomy registry or a count to the dataset registry. Status comes from installed state.

## Development setup

```bash
python3.12 -m venv .venv && source .venv/bin/activate
pip install -r requirements.txt
cd frontend && bun install && cd ..
pytest
cd frontend && bun test && bun run typecheck && bun run build
```

## Adding an anatomy, dataset or task entry

- **Anatomy:** edit `configs/anatomy.json` (id, name, kind, region, parent, aliases, laterality, description). Run `pytest`; the validator checks parents, regions and allowed values. Do not add status fields. See [anatomy.md](anatomy.md).
- **Dataset:** add an adapter in `research/data/`, a config in `configs/<name>.yaml`, and an entry in `configs/dataset_registry.json` with every field listed in `research/datasets_registry.py`. Set `public_demo_eligible: false` for restricted data. See [datasets.md](datasets.md).
- **Task:** edit `configs/tasks.json` and, for a new model family, `research/tasks.py` (family entry and architecture mapping). See [tasks.md](tasks.md).

## Adding an experiment

1. Add or edit a run config under `configs/runs/`, or an entry in `configs/suites/attention_vs_pooling.yaml`.
2. Keep the comparison fair: same splits, preprocessing, optimizer, epochs and evaluation code as the runs you compare with.
3. Run the experiment with `python -m research.train --config ...` or the suite runner.
4. Confirm the model card, exports and explanations were written.

## Adding a model or aggregation

- Implement it in `research/models/` and register it in `research/models/registry.py`.
- Map its architecture to a family in `research/tasks.py`. A model that targets another modality or anatomy needs a new family entry and a task-specific output head; until then the compatibility guard refuses it.
- Make sure it returns the structure expected by the training and explainability code (logits plus aggregation metadata where available).
- Add a focused test in `tests/`.

## Adding an API endpoint

- Document it in `docs/API.md` first.
- Respect the access model: restricted data and training require research access; owner routes under `/api/owner/*` require `ORTHOSCOPE_OWNER_TOKEN`; no endpoint may run training in the web server.
- Do not leak server paths in error messages. Use the `APIError` envelope.
- Add an API test with isolated temporary directories.

## Changing the interface

- Follow [design.md](design.md): semantic colour tokens, small radii, thin dividers, serif display headings and mono metadata. Do not add a second accent colour or a new card style.
- Keep the synthetic label visible wherever synthetic data is shown.
- Check keyboard focus, labels and the mobile drawer.

## Feedback, analytics and privacy

- Do not add third-party tracking scripts or personal-data fields.
- New analytics events must be added to the allow-list in `backend/schemas/__init__.py` and documented in [analytics.md](analytics.md).
- Never log tokens, headers or feedback text.

## Code style

- Python: type hints, small functions, no silent exception swallowing in new code, keep the existing module layout.
- TypeScript: strict mode, typed calls through `frontend/lib/api.ts`.
- Keep documentation in plain language and accurate to the implementation. Update `CHANGELOG.md` for user-visible changes.

## Reporting problems

Use the feedback form (`/feedback`) or open an issue with steps to reproduce, the command run, and the relevant log lines. Do not paste restricted data, tokens or patient information into issues.
