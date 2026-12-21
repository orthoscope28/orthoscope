# Contributing

Contributions are welcome: bug reports, documentation fixes, new pooled/attention aggregation strategies, evaluation improvements, and real-data results reported with enough detail to be checked.

## Ground rules

1. **Research-only framing.** Every user-facing addition must keep the research-only disclaimer and must not present outputs as diagnosis or treatment advice.
2. **No fabricated results.** Never hard-code metrics, figures or claims. Everything shown must come from stored artifacts produced by code in this repository.
3. **No restricted data.** Do not commit MRNet files, derived images, checkpoints trained on restricted data, or per-exam predictions from restricted data. Do not add scripts that download restricted datasets automatically.
4. **No patient uploads.** Do not add endpoints or forms that accept medical images.
5. **Label synthetic results.** Any result obtained on the synthetic fixture must be marked as synthetic in the API payload, UI and exports.

## Development setup

```bash
python3.12 -m venv .venv && source .venv/bin/activate
pip install -r requirements.txt
cd frontend && bun install && cd ..
pytest
cd frontend && bun run build
```

## Adding an experiment

1. Add or edit a run config under `configs/runs/`, or an entry in `configs/suites/attention_vs_pooling.yaml`.
2. Keep the comparison fair: same splits, preprocessing, optimizer, epochs and evaluation code as the runs you compare with.
3. Run the experiment with `python -m research.train --config ...` or the suite runner.
4. Confirm the model card, exports and explanations were written.

## Adding a model or aggregation

- Implement it in `research/models/` and register it in `research/models/registry.py`.
- Make sure it returns the structure expected by the training and explainability code (logits plus aggregation metadata where available).
- Add a focused test in `tests/`.

## Adding an API endpoint

- Document it in `docs/API.md` first.
- Respect the access model: restricted data and training require research access; no endpoint may run training in the web server.
- Add an API test with isolated temporary directories.

## Code style

- Python: type hints, small functions, no silent exception swallowing in new code, keep the existing module layout.
- TypeScript: strict mode, typed calls through `frontend/lib/api.ts`.
- Keep documentation in plain language and accurate to the implementation.

## Reporting problems

Use the feedback form in the About page or open an issue with steps to reproduce, the command run, and the relevant log lines. Do not paste restricted data into issues.
