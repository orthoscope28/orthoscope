# OrthoScope Research — HTTP API contract (v1)

This document is the single source of truth for the FastAPI backend (`backend/`) and the Next.js frontend (`frontend/`). The backend implements exactly these routes and shapes.

- Backend base URL: `http://127.0.0.1:8000` (FastAPI; OpenAPI UI at `/api/docs-ui`, schema at `/api/openapi.json`).
- Frontend calls the API through relative URLs `/api/...`. Next.js rewrites `/api/:path*` to `${BACKEND_URL}/api/:path*` (default `http://127.0.0.1:8000`).
- All JSON. UTF-8. Snake_case field names.
- Timestamps are ISO-8601 UTC strings like `2026-12-21T04:10:00Z`, or `null`.
- **For research and educational purposes only. This experimental platform is not intended for medical diagnosis, clinical decision-making, or treatment recommendations.**

## 1. Access model

Environment variables (backend):

| Variable | Default | Meaning |
|---|---|---|
| `ORTHOSCOPE_MODE` | `demo` | `demo` = public demonstration; `research` = local research environment |
| `ORTHOSCOPE_RESEARCH_TOKEN` | unset | Shared secret for the `X-Research-Token` header |
| `ORTHOSCOPE_CORS_ORIGINS` | `http://localhost:3000,http://127.0.0.1:3000` | Comma-separated allowed origins |
| `ORTHOSCOPE_DATA_DIR` | `data` | Base directory for dataset roots and the default SQLite location |
| `ORTHOSCOPE_DB_PATH` | `data/orthoscope.db` | SQLite file for feedback + aggregate usage events |
| `ORTHOSCOPE_EXPERIMENTS_DIR` | `experiments` | Experiment records, registry and artifacts |
| `ORTHOSCOPE_GITHUB_URL` | `https://github.com/your-org/orthoscope-research` | Shown on the About page |

**Research access** is granted when:
- the request carries a valid `X-Research-Token` header, **or**
- `ORTHOSCOPE_MODE=research` and the client is local (`127.0.0.1`, `::1` or `localhost`).

**Public requests** (no research access):
- Can read aggregate metadata, metrics, model cards, figures, exports (csv/json/pdf/config/figures), comparison results and docs.
- Can read research cases and slices **only for datasets with `public_demo: true`** (the synthetic development fixture).
- Can read explanation overlays **only for runs whose dataset has `public_demo: true`**.
- **Cannot** read cases/slices/summary/explanations/predictions of restricted datasets (real MRNet) → `403 {"error": {"code": "research_access_required", ...}}`.
- **Cannot** `POST /api/experiments` → `403 research_access_required`.
- There is **no image-upload or arbitrary-inference endpoint**. Inference only runs on stored research cases with registered models during the offline pipeline.

## 2. Error shape

Every non-2xx response is JSON:

```json
{ "error": { "code": "not_found", "message": "Experiment 'exp-9999' was not found.", "details": null } }
```

Codes: `validation_error` (400), `research_access_required` (403), `not_found` (404), `plane_unavailable` (404), `conflict` (409), `request_validation_error` (422), `internal_error` (500).

## 3. Common object shapes

### Label names
`["abnormal", "acl", "meniscus"]` — display names `Abnormality`, `ACL tear`, `Meniscal tear`. Planes: `["axial", "coronal", "sagittal"]`.

### Metrics per label (`LabelMetrics`) — from `metrics_<split>.json`
```json
{
  "n": 40, "positives": 15, "negatives": 25, "prevalence": 0.375,
  "auroc": 0.8812, "auroc_ci": [0.7712, 0.9622],
  "auprc": 0.8461, "auprc_ci": [0.7001, 0.9502],
  "brier": 0.1612, "brier_ci": [0.1102, 0.2131],
  "ece": 0.0812, "mce": 0.2103,
  "calibration_slope": 0.912, "calibration_intercept": -0.081,
  "mean_predicted": 0.3712,
  "thresholds": { "tuned": 0.4125, "default": 0.5 },
  "operating_points": {
    "tuned": {
      "threshold": 0.4125, "accuracy": 0.8, "balanced_accuracy": 0.8021,
      "sensitivity": 0.8, "specificity": 0.8042, "precision": 0.7123, "recall": 0.8, "f1": 0.7541,
      "confusion": { "tp": 12, "tn": 19, "fp": 6, "fn": 3 },
      "predicted_positive": 18, "selected_on": "val",
      "ci": { "balanced_accuracy": [0.66, 0.92], "sensitivity": [0.58, 1.0], "specificity": [0.64, 0.94], "f1": [0.58, 0.88] }
    },
    "default": { "threshold": 0.5, "accuracy": 0.78, "balanced_accuracy": 0.79, "sensitivity": 0.76, "specificity": 0.81, "precision": 0.70, "recall": 0.76, "f1": 0.73, "confusion": {"tp": 11, "tn": 20, "fp": 5, "fn": 4}, "predicted_positive": 16 }
  },
  "calibration": { "bins": [ { "lo": 0.0, "hi": 0.1, "count": 4, "mean_predicted": 0.05, "observed_frequency": 0.0 }, ... ], "ece": 0.0812, "mce": 0.2103, "n_bins": 10 },
  "bootstrap": { "n_boot": 400, "n_valid": 400, "level": 0.95, "seed": 42, "ci": { "auroc": [0.77, 0.96], "auprc": [0.7, 0.95], "brier": [0.11, 0.21], "balanced_accuracy": [0.66, 0.92], "sensitivity": [0.58, 1.0], "specificity": [0.64, 0.94], "f1": [0.58, 0.88] } },
  "roc": { "fpr": [0.0, 0.04, ...], "tpr": [0.0, 0.2, ...], "auroc": 0.8812 },
  "pr": { "recall": [0.0, 0.07, ...], "precision": [1.0, 0.94, ...], "auprc": 0.8461 },
  "curve_warnings": []
}
```
Any numeric value may be `null` when undefined (e.g. single-class split). `roc.fpr/tpr` and `pr.recall/precision` are downsampled to ≤ 80 points and are empty arrays when undefined. `auroc_ci`, `auprc_ci`, `brier_ci`, `operating_points.tuned.ci.*` are `[low, high]` or `null`.

### Metrics for a split (`SplitMetrics`)
```json
{
  "split": "test", "labels": ["abnormal", "acl", "meniscus"], "n_exams": 40,
  "per_label": { "abnormal": LabelMetrics, "acl": LabelMetrics, "meniscus": LabelMetrics },
  "macro": { "auroc": 0.86, "auprc": 0.81, "brier": 0.18, "ece": 0.07, "accuracy": 0.74, "balanced_accuracy": 0.75, "sensitivity": 0.78, "specificity": 0.72, "precision": 0.66, "f1": 0.70 },
  "thresholds": { "abnormal": { "tuned": 0.567, "default": 0.5, "selected_on": "val", "criterion": "youden_j" }, "acl": {...}, "meniscus": {...} },
  "threshold_selection": { "abnormal": { "value": 0.567, "criterion": "youden_j", "youden_j": 0.62, "sensitivity": 0.9, "specificity": 0.72 }, ... },
  "bootstrap": { "n_boot": 400, "level": 0.95, "seed": 42, "unit": "examination", "method": "percentile" },
  "warnings": []
}
```
Macro values are the mean of available per-label values.

### Figure
```json
{ "id": "roc_test", "title": "ROC curves (test)", "description": "Examination-level ROC curves per label; AUROC in legend.", "split": "test",
  "png": "roc_test.png", "svg": "roc_test.svg",
  "png_url": "/api/experiments/exp-0004/figures/roc_test.png", "svg_url": "/api/experiments/exp-0004/figures/roc_test.svg" }
```
Figure IDs: `roc_<split>`, `pr_<split>`, `calibration_<split>`, `confusion_<split>`, `loss_curves`, `class_distribution`, `robustness`.

### Robustness
```json
{ "base_split": "test", "labels": ["abnormal", "acl", "meniscus"],
  "conditions": [ { "id": "clean", "label": "Clean (no corruption)", "corruption": null, "metrics": SplitMetrics }, { "id": "noise_0.12", "label": "Gaussian noise (std 0.12)", "corruption": { "gaussian_noise": 0.12, "seed": 11 }, "metrics": SplitMetrics }, ... ],
  "note": "Evaluation-time corruptions applied without retraining. ..." }
```

### Experiment summary (`ExperimentSummary` — list items) and full record
`GET /api/experiments` returns summaries; `GET /api/experiments/{id}` returns the full record.

Summary:
```json
{
  "id": "exp-0004", "name": "Attention-ResNet — gated attention (seed 42)", "status": "completed",
  "origin": "suite", "research_question": "...", "description": "...", "tags": ["attention"],
  "seed": 42, "created_at": "...", "started_at": "...", "completed_at": "...",
  "model": { "id": "attn-resnet-attention", "version": "v1", "architecture": "attention_resnet", "family": "Residual CNN with attention slice aggregation", "params": 94232, "aggregation": "attention", "fusion": "mean", "planes": ["axial","coronal","sagittal"], "input_size": 80 },
  "dataset": { "id": "synthetic-mrnet", "name": "...", "version": "1.0.0", "synthetic": true, "public_demo": true, "splits": { "train": 90, "val": 40, "test": 40 }, "train_n": 90, "eval_splits": ["val","test"], "labeled_splits": ["train","val","test"], "disjoint": true, "license": {...}, "source": {...}, "reference_metrics": {} },
  "summary": { "primary_split": "test", "primary_split_note": "...", "macro": { ... }, "per_label_auroc": { "abnormal": 0.9, "acl": 0.88, "meniscus": 0.82 }, "per_label_auroc_ci": { "abnormal": [..,..], ... }, "thresholds": { ... }, "n_eval_exams": 40, "synthetic": true },
  "limitations": ["...", "..."],
  "training": { "epochs_configured": 14, "epochs_run": 14, "best_epoch": 9, "monitor": "val_loss", "early_stopped": false, "optimizer": "adamw", "lr": 0.001, "scheduler": "cosine", "class_weighting": false, ... },
  "runtime": { "device": "cpu", "train_duration_s": 281.4, "inference_ms_per_exam": 6.2, "checkpoint_size_mb": 0.38, "peak_rss_mb": 420.1, ... },
  "artifacts": { "checkpoint": "models/attn-resnet-attention/v1/best.pt", "model_card": "models/.../MODEL_CARD.md", "figures": [ ... with png_url/svg_url ... ], "exports": { "csv": "exports/exp-0004_metrics.csv", "json": "...", "pdf": "...", "config": "...", "figures_zip": "...", "predictions_zip": "..." }, "explainability": "experiments/exp-0004/explainability/index.json", "explainability_entries": 34, "predictions": "experiments/exp-0004/predictions.csv", "checkpoint_sha256": "..." },
  "error": null,
  "has_explanations": true,
  "has_exports": true,
  "synthetic": true,
  "restricted": false
}
```
Full record = summary fields **plus**: `config` (full resolved configuration dict incl. `run`, `dataset`, `training`, `model`, `preprocessing`, `eval`), `metrics` (`{ "val": SplitMetrics, "test": SplitMetrics }`), `robustness` (Robustness), `config_hash`, and inside `artifacts`: `figures` (Figure[]), `metrics` map, `explainability`, `explainability_entries`, `checkpoint_sha256`, `exports`.
Status values: `queued`, `running`, `completed`, `failed`.

### Model info (`ModelInfo`)
```json
{
  "model_id": "attn-resnet-attention", "version": "v1", "run_id": "exp-0004", "name": "Attention-ResNet — gated attention (seed 42)",
  "architecture": "attention_resnet", "family": "Residual CNN with attention slice aggregation", "params": 94232,
  "aggregation": "attention", "fusion": "mean", "planes": ["axial","coronal","sagittal"], "input_size": 80, "seed": 42,
  "dataset": { "id": "synthetic-mrnet", "version": "1.0.0", "synthetic": true, "name": "..." },
  "status": "trained", "trained_at": "...", "checkpoint": "models/attn-resnet-attention/v1/best.pt", "checkpoint_sha256": "...", "checkpoint_size_mb": 0.38,
  "metrics_summary": { ...same as ExperimentSummary.summary... }, "research_question": "...", "tags": [...],
  "version_history": [ { "version": "v1", "run_id": "exp-0004", "trained_at": "...", "seed": 42 } ],
  "has_explanations": true, "restricted": false
}
```

### Explanation entry
```json
{
  "explain_id": "231_abnormal_sagittal", "case_id": "synthetic-mrnet:test:231", "exam_id": "231", "split": "test",
  "label": "abnormal", "label_index": 0, "plane": "sagittal", "outcome": "TP", "y_true": 1, "prob": 0.91, "threshold": 0.567,
  "method": "grad-cam + gated-attention slice weights", "influence_source": "attention_weight",
  "target_slice": 4, "n_slices": 9,
  "slice_influence": [ { "slice": 0, "influence": 0.08, "raw_score": 0.42 }, ... ],
  "plane_weights": null,
  "input_shape": [80, 80],
  "overlay_png": "231_abnormal_sagittal.png", "overlay_svg": "231_abnormal_sagittal.svg", "heatmap_file": "231_abnormal_sagittal.npz",
  "overlay_png_url": "/api/models/attn-resnet-attention/explanations/231_abnormal_sagittal/figure?format=png",
  "overlay_svg_url": "/api/models/attn-resnet-attention/explanations/231_abnormal_sagittal/figure?format=svg",
  "heatmap_url": "/api/models/attn-resnet-attention/explanations/231_abnormal_sagittal/overlay"
}
```
`outcome` ∈ `TP | FP | FN | TN` at the validation-tuned threshold. `influence_source` ∈ `attention_weight | gradcam_energy`.

## 4. Endpoints

### 4.1 `GET /api/health` (public)
```json
{ "status": "ok", "service": "orthoscope-research-api", "version": "1.0.0", "mode": "demo", "research_access": false, "research_access_configured": false, "synthetic": true, "time": "...", "uptime_s": 12.3, "uptime_seconds": 12.3, "datasets_available": 1, "experiments_completed": 15 }
```

### 4.2 `GET /api/overview` (public)
Dashboard aggregate. Everything is computed from stored data; counts are never invented.
```json
{
  "disclaimer": "For research and educational purposes only. ...",
  "stats": { "authorized_research_examinations": 170, "datasets_available": 1, "datasets_configured": 2, "synthetic_datasets": 1, "experiments_completed": 15, "experiments_running": 0, "experiments_queued": 0, "experiments_failed": 0, "models_available": 12 },
  "data_status": { "has_real_dataset": false, "has_synthetic_dataset": true, "has_trained_models": true, "has_completed_experiments": true, "messages": ["Only the SYNTHETIC development fixture is available. ...", "Real MRNet data is not present. ..."] },
  "latest_evaluation": { "experiment_id": "exp-0004", "name": "...", "model_id": "attn-resnet-attention", "version": "v1", "split": "test", "split_note": "...", "completed_at": "...", "n_eval_exams": 40, "synthetic": true, "macro": { ... }, "per_label": { "abnormal": { "auroc": 0.9, "auroc_ci": [..,..], "auprc": 0.85, "brier": 0.15, "ece": 0.07 }, ... } },
  "latest_evaluation_note": "Most recently completed experiment (highest experiment ID). Not a ranking of models.",
  "training_status": [ { "experiment_id": "exp-0004", "name": "...", "status": "completed", "model_id": "...", "architecture": "...", "started_at": "...", "completed_at": "...", "primary_split": "test", "macro_auroc": 0.86, "error": null } ],
  "recent_activity": [ { "at": "...", "type": "experiment_completed", "experiment_id": "exp-0004", "name": "...", "message": "Completed — macro AUROC 0.860 on test" } ],
  "dataset_distribution": [ { "dataset_id": "synthetic-mrnet", "name": "...", "synthetic": true, "splits": { "train": { "n_exams": 90, "n_labeled": 90, "label_counts": { "abnormal": { "positive": 54, "negative": 36, "prevalence": 0.6 }, ... } }, ... } } ],
  "announcements": [ { "id": "ann-003", "date": "2026-12-21", "title": "...", "body": "...", "tag": "feedback" } ]
}
```
`latest_evaluation` is `null` when no completed experiment exists. `training_status` holds up to 8 newest records. `recent_activity` up to 10 newest events derived from experiment records. `dataset_distribution` lists available datasets only (possibly empty). When nothing is available, `data_status.messages` explains the state.

### 4.3 `GET /api/datasets` (public)
```json
{ "datasets": [ {
  "id": "synthetic-mrnet", "name": "Synthetic MRNet-style Knee MRI Fixture", "version": "1.0.0", "modality": "MRI", "anatomy": "knee",
  "planes": ["axial","coronal","sagittal"], "labels": ["abnormal","acl","meniscus"],
  "synthetic": true, "public_demo": true, "status": "available", "access": "public_demo", "restricted": false,
  "access_note": "Synthetic development fixture; no patient data. Publicly viewable in the demonstration.",
  "status_message": null,
  "description": "...", "notes": "...",
  "license": { "name": "...", "redistribution": "...", "terms": "...", "url": null },
  "source": { "name": "...", "page": "...", "doi": "...", "paper": "...", "citation": "...", ... },
  "reference_metrics": { ... },
  "counts": { "total_exams": 170, "labeled_exams": 170, "splits": { "train": 90, "val": 40, "test": 40 } },
  "integrity": { "files_ok": 501, "files_missing": 9, "files_malformed": 0, "full_content_check": false },
  "disjoint": true,
  "summary_available": true,
  "preprocessing_preview": { "intensity": "percentile", ... } | null
} ] }
```
- `status` ∈ `available | not_available | error`. Real MRNet without local files: `status: "not_available"`, `access: "registration_required"`, `restricted: true`, `counts.total_exams: 0`, `summary_available: false`, `status_message` explains how to request access (never downloads anything).
- `access` ∈ `public_demo | restricted_local | registration_required`.

### 4.4 `GET /api/datasets/{dataset_id}/summary`
- 404 if dataset id is unknown.
- If the dataset is configured but its files are not present locally → 200 with `available: false` and `access: "registration_required"`, **for every request** (the response contains no case or slice data, so no access check is needed):
```json
{ "dataset_id": "mrnet", "name": "Stanford MRNet Knee MRI", "version": "1.0.0", "available": false, "status": "not_available", "access": "registration_required", "synthetic": false, "public_demo": false, "message": "Dataset files were not found. Request access from Stanford AIMI and place the extracted MRNet-v1.0 contents (train/, valid/ and the label CSV files) at data/mrnet.", "description": "...", "notes": "...", "license": {...}, "source": {...}, "reference_metrics": {...} }
```
- 403 `research_access_required` only when a restricted dataset (not `public_demo`) is present locally and the request has no research access.
- If available → 200: the persisted/refreshed dataset summary plus access fields and exam table:
```json
{
  "available": true, "status": "available", "access": "public_demo" | "restricted_local", "restricted": false,
  "dataset_id": "synthetic-mrnet", "name": "...", "version": "1.0.0", "root": "data/synthetic/mrnet_synthetic_v1", "format": "mrnet", "modality": "MRI", "anatomy": "knee",
  "planes": [...], "labels": [...], "label_display": { "abnormal": "Abnormality", ... }, "synthetic": true, "public_demo": true,
  "description": "...", "notes": "...", "license": {...}, "source": {...}, "reference_metrics": {...},
  "total_exams": 170, "exams_with_all_planes": 161, "exams_missing_plane": 9,
  "overall_label_counts": { "abnormal": { "positive": 99, "negative": 71, "n": 170, "prevalence": 0.5824 }, ... },
  "splits": { "train": { "dir": "train", "labels_available": true, "n_exams": 90, "n_labeled": 90, "label_counts": { "abnormal": { "positive": 54, "negative": 36, "n": 90, "prevalence": 0.6 }, ... }, "co_occurrence": { "acl_and_meniscus": 8 }, "planes_available": { "axial": 84, "coronal": 86, "sagittal": 85 }, "missing_plane_counts": { "axial": 2, ... }, "exams_missing_any_plane": 4, "slice_stats": { "min": 10, "median": 12.0, "mean": 12.0, "max": 14, "total": 3180, "n": 265 }, "malformed_files": [] }, "val": {...}, "test": {...} },
  "integrity": { "files_checked": 510, "files_present": 510, "files_ok": 501, "files_missing": 9, "files_malformed": 0, "full_content_check": true, "sha256_recorded": true },
  "slice_stats": { ... }, "disjointness": { "checked": ["exam_id", "patient_id (when provided in labels CSV)"], "exam_id_overlaps": [], "patient_id_overlaps": [], "disjoint": true },
  "provenance": { "synthetic": true, "generator": "research.data.synthetic", "seed": 7, "notice": "SYNTHETIC DEVELOPMENT FIXTURE...", "signal_model": "...", ... } | null,
  "issues": [ { "severity": "info", "code": "missing_plane", "split": "train", "message": "exam 7 is missing plane(s): coronal" } ],
  "issue_counts": { "error": 0, "warning": 0, "info": 9 },
  "preprocessing_preview": { "intensity": "percentile", "percentile": [0.5, 99.5], "input_size": 80, "max_slices": 9, "augment": {...} },
  "generated_at": "...",
  "exams": [ { "exam_id": "1", "split": "train", "labels": { "abnormal": 1, "acl": 0, "meniscus": 1 }, "patient_id": null, "planes": { "axial": { "plane": "axial", "exists": true, "usable": true, "slices": 12, "height": 128, "width": 128, "dtype": "float32", "error": null }, ... }, "missing_planes": [], "n_slices_total": 36, "status": "complete" } ],
  "exams_note": "Per-exam table for authorized research use; no pixel data or patient identifiers are included."
}
```

### 4.5 `GET /api/research-cases`
Query: `dataset_id` (optional; default = first available public-demo dataset, else first available), `split` (optional: `train|val|test`), `label` (optional label name → only positive cases), `plane` (optional → only cases where that plane is usable), `limit` (1–500, default 100), `offset` (default 0).
- 404 unknown dataset; 409 dataset not available; 403 `research_access_required` if restricted dataset and no research access.
- Public requests to a public-demo dataset return only that dataset's cases.
```json
{ "dataset_id": "synthetic-mrnet", "synthetic": true, "public_demo": true, "total": 170, "limit": 100, "offset": 0,
  "access_note": "Showing public demonstration cases (synthetic fixture).",
  "cases": [ { "case_id": "synthetic-mrnet:test:231", "dataset_id": "synthetic-mrnet", "exam_id": "231", "split": "test", "labels": { "abnormal": 1, "acl": 0, "meniscus": 1 }, "planes_available": ["axial","coronal","sagittal"], "missing_planes": [], "slices": { "axial": 13, "coronal": 13, "sagittal": 13 }, "synthetic": true, "public_demo": true, "n_slices_total": 39, "status": "complete" } ] }
```
`case_id` = `{dataset_id}:{split}:{exam_id}`.

### 4.6 `GET /api/research-cases/{case_id}/slices`
`case_id` is URL-encoded `dataset_id:split:exam_id` (colons are fine unencoded). Query: `plane` (required; default `sagittal` if omitted? — **required**, 400 if missing/unknown), `view` ∈ `raw` (default) | `preprocessed`.
- 404 `not_found` unknown case id or dataset not available; 403 `research_access_required` when the dataset is not `public_demo` and no research access; 404 `plane_unavailable` when the plane is missing/malformed for this exam (details: `{ "missing_planes": [...] }`).
- `view=preprocessed` applies the dataset's documented preprocessing (percentile normalization, optional slice cap, resize to preview size) and returns the processed tensor for visual comparison; it does not modify stored data.
```json
{
  "case_id": "synthetic-mrnet:test:231", "exam_id": "231", "dataset_id": "synthetic-mrnet", "split": "test",
  "plane": "sagittal", "plane_display": "Sagittal", "view": "raw",
  "n_slices": 13, "shape": [13, 128, 128], "dtype": "float32",
  "encoding": "uint16-le-base64", "scale": { "min": 0.0, "max": 0.9812, "data_min": 0.0, "data_max": 0.9812, "bits": 16 },
  "data": "<base64 of little-endian uint16 array with shape [n_slices, H, W]>",
  "intensity": { "min": 0.0, "max": 0.9812, "mean": 0.3421, "std": 0.2891 },
  "plane_available": true, "planes_available": ["axial","coronal","sagittal"], "missing_planes": [],
  "labels": { "abnormal": 1, "acl": 0, "meniscus": 1 },
  "synthetic": true, "public_demo": true,
  "preprocessing": null,
  "note": "Research visualization only. Pixel data is served exclusively from authorized local research datasets."
}
```
Decoding in the browser: `u16 = new Uint16Array(decodedArrayBuffer)` is little-endian on all common platforms; to be safe read with `DataView.getUint16(i*2, true)`. Intensity of pixel = `data_min + (u16 / 65535) * (data_max - data_min)`. For `view=preprocessed`: `dtype` is `"float32"` (after preprocessing), `data_min = 0`, `data_max = 1`, `shape` = `[n_slices_after_cap, input_size, input_size]`, and:
```json
"preprocessing": { "intensity": "percentile", "percentile": [0.5, 99.5], "max_slices": 9, "input_size": 80, "applied_input_size": 80, "description": "Per-slice percentile normalization (0.5-99.5) → scale to [0,1]; even subsampling to at most 9 slices per plane; bilinear resize to 80×80 (configs/preprocessing.yaml, shared by experiments and the workspace preview)." }
```
(Fields may also be `null` when not configured.)

### 4.7 `GET /api/models`
```json
{ "models": [ ModelInfo, ... ] }
```
Newest version first within each model id; list ordered by `model_id`, then version descending. `has_explanations` is true when the run has at least one explanation entry. `restricted` is true when the run's dataset is not `public_demo`.

### 4.7.1 `GET /api/models/{model_id}/card`
Query: `version` (optional; default = latest version). 404 if unknown.
```json
{
  "model_id": "attn-resnet-attention", "version": "v1", "run_id": "exp-0004", "name": "...",
  "purpose": "...", "research_question": "...",
  "architecture": { "architecture": "attention_resnet", "family": "...", "params": 94232, "planes": [...], "aggregation": "attention", "fusion": "mean", "input_size": 80 },
  "training_data": { "dataset_id": "synthetic-mrnet", "dataset_name": "...", "version": "1.0.0", "synthetic": true, "splits": { "train": 90, "val": 40, "test": 40 }, "labels": ["abnormal","acl","meniscus"], "split_role_note": "..." },
  "dataset_restrictions": { "name": "...", "redistribution": "...", ... },
  "performance": { "val": { "per_label": { "abnormal": { "auroc": ..., "auroc_ci": [...], "auprc": ..., "brier": ..., "ece": ..., "operating_point": { ... } }, ... }, "macro": { ... }, "thresholds": { ... } }, "test": { ... } },
  "robustness": Robustness,
  "intended_use": ["..."], "prohibited_uses": ["..."],
  "limitations": ["..."],
  "uncertainty": { "bootstrap": "...", "repeated_seed_variance_in_this_run": false, "note": "..." },
  "explainability": { "available": true, "method": "...", "disclaimer": "..." },
  "external_validation": { "performed": false, "note": "..." },
  "version_history": [ { "version": "v1", "run_id": "exp-0004", "trained_at": "...", "seed": 42 } ],
  "citations": ["..."], "disclaimer": "...", "ai_disclosure": "...", "generated_at": "...",
  "markdown": "# Model Card — ..."
}
```

### 4.7.2 `GET /api/models/{model_id}/explanations`
Query: `version` (optional), `split` (optional; default = run primary split), `label` (optional label name), `case_id` (optional), `plane` (optional), `exam_id` (optional).
- 404 unknown model/version; 404 `not_found` when the run has no explanation gallery; 403 `research_access_required` when the run's dataset is not `public_demo` and no research access.
```json
{
  "model_id": "attn-resnet-attention", "version": "v1", "run_id": "exp-0004", "split": "test",
  "disclaimer": "Explanation maps illustrate model sensitivity for a given output. ...",
  "method_notes": "Grad-CAM highlights spatial regions ...",
  "generated_at": "...", "total": 34,
  "available_labels": ["abnormal", "acl", "meniscus"],
  "available_cases": [ { "explain_id": "231_abnormal_sagittal", "case_id": "synthetic-mrnet:test:231", "exam_id": "231", "label": "abnormal", "plane": "sagittal", "outcome": "TP", "prob": 0.93, "threshold": 0.567 } ],
  "available_planes": ["axial", "coronal", "sagittal"],
  "entries": [ ExplanationEntry, ... ]
}
```
`entries` are filtered by the query parameters; `available_*` describe the unfiltered gallery.

### 4.7.3 `GET /api/models/{model_id}/explanations/{explain_id}/overlay`
Query: `version` (optional). 404 unknown; 403 when restricted. Public requests allowed only for public-demo datasets.
```json
{ "explain_id": "231_abnormal_sagittal", "model_id": "attn-resnet-attention", "version": "v1", "run_id": "exp-0004", "exam_id": "231", "case_id": "synthetic-mrnet:test:231", "split": "test", "label": "abnormal", "plane": "sagittal", "outcome": "TP", "prob": 0.93, "threshold": 0.567, "method": "grad-cam + gated-attention slice weights", "influence_source": "attention_weight", "target_slice": 4, "n_slices": 9, "input_shape": [80, 80], "shape": [9, 80, 80], "encoding": "uint8-base64", "heatmaps": "<base64 of uint8 array [S,H,W] in 0..255>", "slice_influence": [ { "slice": 0, "influence": 0.08, "raw_score": 0.42 }, ... ], "disclaimer": "..." }
```
The viewer scales `heatmaps` to its canvas dimensions and overlays them on the slice at the selected opacity. For slices beyond `n_slices` show the base slice without overlay.

### 4.7.4 `GET /api/models/{model_id}/explanations/{explain_id}/figure`
Query: `version` (optional), `format` ∈ `png` (default) | `svg`. Returns the stored three-panel overlay figure (FileResponse, `image/png` or `image/svg+xml`). Same access rules.

### 4.8 `GET /api/experiments`
Query: `status` (optional), `tag` (optional), `dataset_id` (optional), `synthetic` (optional bool), `limit` (optional, default 200).
Returns `{ "experiments": [ExperimentSummary...] }` ordered by experiment number descending (newest ID first).

### 4.8.1 `POST /api/experiments` (research access required)
Request body:
```json
{ "preset_id": "attention_resnet", "name": "My optional run name", "research_question": "optional override", "seed": 123 }
```
- `preset_id` required; must be one of the presets listed in `GET /api/experiments/presets` (below). Unknown → 400 `validation_error` with `details: { "allowed": ["baseline", "mrnet_style", "attention_resnet", "attention_resnet_mean"] }`.
- `name` optional ≤ 120 chars; `research_question` optional ≤ 500 chars; `seed` optional integer 0..2147483647.
- Creates a **queued** experiment record from the preset config + overrides (it does **not** start training inside the web server).
- 201 response:
```json
{ "experiment": ExperimentSummary, "execute_command": "python -m research.experiments.queue --id exp-0016", "note": "Experiment queued. Training does not run inside the web server: execute the command in the authorized research environment to run it." }
```
- Queued experiments appear in lists with `status: "queued"`.

### 4.8.2 `GET /api/experiments/presets` (public)
```json
{ "presets": [ { "id": "baseline", "title": "Baseline slice-CNN (mean pooling, 3 planes)", "config": "configs/runs/baseline.yaml", "research_question": "...", "description": "...", "tags": ["baseline"], "estimated_minutes": 4 } ], "requires_research_access": true, "note": "POST /api/experiments accepts only these pre-approved presets in demo mode; local research mode allows queuing." }
```

### 4.8.3 `GET /api/experiments/{id}`
404 if unknown. Returns the full record (see §3, `ExperimentSummary` + `config`, `metrics`, `robustness`, `config_hash`, full `artifacts.figures` with URLs). `runtime.checkpoint_size_mb` is always present for completed runs; records written by older pipeline versions that stored `runtime.model_checkpoint_size_mb` are normalized to both keys. Adds:
```json
"links": { "self": "/api/experiments/exp-0004", "metrics": "/api/experiments/exp-0004/metrics", "figures": "/api/experiments/exp-0004/figures", "errors": "/api/experiments/exp-0004/errors", "export_csv": "/api/experiments/exp-0004/export?format=csv", "export_json": "...", "export_pdf": "/api/experiments/exp-0004/export?format=pdf", "export_config": "...", "export_figures": "...", "export_predictions": "..." },
"exports": [ { "format": "csv", "label": "Metrics table (CSV)", "href": "/api/experiments/exp-0004/export?format=csv", "available": true }, { "format": "json", "label": "Full results (JSON)", ... }, { "format": "pdf", "label": "Research summary (PDF)", ... }, { "format": "config", "label": "Resolved configuration (YAML)", ... }, { "format": "figures", "label": "Figures archive (PNG + SVG, ZIP)", ... }, { "format": "predictions", "label": "Per-exam predictions (CSV + NPZ, ZIP)", ... } ]
```
For a `failed`/`queued`/`running` experiment, `metrics` may be `{}` and `exports` entries have `available: false`.

### 4.8.4 `GET /api/experiments/{id}/metrics`
```json
{ "experiment_id": "exp-0004", "name": "...", "model_id": "attn-resnet-attention", "version": "v1", "status": "completed",
  "primary_split": "test", "primary_split_note": "...", "available_splits": ["val", "test"],
  "summary": { ...ExperimentSummary.summary... }, "training": { ... }, "threshold_selection": { "abnormal": {...}, ... },
  "splits": { "val": SplitMetrics, "test": SplitMetrics },
  "robustness": Robustness, "history": [ { "epoch": 1, "train_loss": 0.63, "val_loss": 0.66, "val_auroc": { "abnormal": 0.93, "acl": 0.56, "meniscus": 0.63 }, "val_macro_auroc": 0.71, "lr": 0.001, "seconds": 21.6, "improved": true }, ... ],
  "warnings": [] }
```
404 unknown; for non-completed experiments returns 200 with `status` and `splits: {}` (and a `message`).

### 4.8.5 `GET /api/experiments/{id}/figures`
```json
{ "experiment_id": "exp-0004", "figures": [ Figure, ... ] }
```
`png_url` / `svg_url` are relative API URLs (see Figure). 404 unknown experiment.

### 4.8.6 `GET /api/experiments/{id}/figures/{filename}`
Serves a stored figure by file name (e.g. `roc_test.png`, `roc_test.svg`). Only file names listed in the experiment's figure index are served. 404 otherwise. Media type `image/png` or `image/svg+xml`.

### 4.8.7 `GET /api/experiments/{id}/export`
Query: `format` ∈ `csv | json | pdf | config | figures | predictions` (default `csv`).
- 200 FileResponse with `Content-Disposition: attachment`. Media types: csv `text/csv`, json `application/json`, pdf `application/pdf`, config `text/yaml`, figures/predictions `application/zip`.
- The CSV contains one row per split × label (plus robustness rows with `split` = `test|noise_0.12` etc.; see `research/export/report.py` columns).
- 404 `not_found` if the experiment is unknown or the export file is missing (e.g. not completed yet). `format=predictions` on a restricted run (non-public dataset) requires research access → 403.
- Invalid format → 400 `validation_error`.

### 4.8.8 `GET /api/experiments/{id}/errors`
Query: `split` (optional; default primary split, fallback `val`). 404 unknown experiment or no stored predictions for that split. 403 when the run's dataset is not `public_demo` and no research access. 409 if the experiment is not completed.
```json
{
  "experiment_id": "exp-0004", "name": "...", "model_id": "attn-resnet-attention", "version": "v1", "split": "test",
  "dataset_id": "synthetic-mrnet", "synthetic": true, "public_demo": true, "available_splits": ["val", "test"], "n_exams": 40, "labels": ["abnormal", "acl", "meniscus"],
  "per_label": {
    "abnormal": {
      "threshold": 0.567, "counts": { "TP": 18, "TN": 12, "FP": 5, "FN": 5 },
      "false_positives": [ { "case_id": "synthetic-mrnet:test:236", "exam_id": "236", "prob": 0.93, "y_true": 0, "threshold": 0.567, "margin": 0.363 } ],
      "false_negatives": [ { ... } ], "true_positives": [ ... ], "true_negatives": [ ... ],
      "close_to_threshold": [ { "case_id": "...", "exam_id": "245", "prob": 0.571, "y_true": 1, "threshold": 0.567, "margin": 0.004, "outcome": "TP" } ]
    }, "acl": {...}, "meniscus": {...}
  },
  "notes": [ "Thresholds were selected on the validation split (Youden's J).", "Demographic subgroup fairness cannot be assessed: the dataset contains no demographic attributes; no fairness claim is made.", "Inspect any case in the Imaging Workspace using its case_id." ]
}
```
List ordering: FP/FN by probability descending; TP by probability descending; TN by probability ascending; close_to_threshold by margin ascending (|prob − threshold| ≤ 0.10). Each list ≤ 20 items. Displayed counts are for the full split.

### 4.9 `GET /api/comparison`
Query: `ids` = comma-separated completed experiment IDs (required, 1–8; e.g. `ids=exp-0001,exp-0003,exp-0004,exp-0006`); `split` optional (default = most common primary split); `n_boot` optional 50–1000 (default 400).
- 400 `validation_error` if `ids` missing/empty; 404 if any id is unknown or not completed (details lists them).
- Returns the comparison payload built by `research.evaluation.compare.build_comparison`:
```json
{
  "generated_at": "...", "split": "test", "n_experiments": 4, "aligned": true,
  "alignment_note": "Experiments share the same dataset version and identical evaluation exam IDs for this split.",
  "warnings": [],
  "rows": [ { "run_id": "exp-0004", "name": "...", "status": "completed", "model_id": "attn-resnet-attention", "version": "v1", "architecture": "attention_resnet", "family": "...", "aggregation": "attention", "fusion": "mean", "planes": ["axial","coronal","sagittal"], "seed": 42, "params": 94232, "input_size": 80, "tags": ["attention"], "split": "test", "dataset_id": "synthetic-mrnet", "dataset_version": "1.0.0", "synthetic": true, "n_eval_exams": 40, "epochs_configured": 14, "epochs_run": 14, "best_epoch": 9, "class_weighting": false, "train_duration_s": 280.1, "inference_ms_per_exam": 6.1, "checkpoint_size_mb": 0.38, "peak_rss_mb": 410.0, "macro_auroc": 0.86, "macro_auprc": 0.81, "macro_brier": 0.18, "macro_ece": 0.07, "macro_f1": 0.70, "macro_balanced_accuracy": 0.75, "per_label": { "abnormal": { "auroc": 0.9, "auroc_ci": [..,..], "auroc_ci_low": .., "auroc_ci_high": .., "auprc": 0.85, "brier": 0.15, "ece": 0.07, "sensitivity": 0.8, "specificity": 0.8, "precision": 0.7, "f1": 0.75, "balanced_accuracy": 0.8, "threshold": 0.567 }, ... }, "robustness": { "noise_0.12": { "abnormal": 0.87, "acl": 0.83, "meniscus": 0.80 }, "slice_dropout_0.3": {...}, "drop_plane_sagittal": {...} }, "has_explanations": true }, ... ],
  "curves": { "exp-0004": { "name": "...", "model_id": "...", "labels": { "abnormal": { "roc": { "fpr": [...], "tpr": [...], "auroc": 0.9 }, "pr": { "recall": [...], "precision": [...], "auprc": 0.85 }, "calibration": [ { "lo": 0.0, "hi": 0.1, "count": 4, "mean_predicted": 0.05, "observed_frequency": 0.0 }, ... ], "auroc": 0.9 }, ... } }, ... },
  "pairwise": [ { "a": "exp-0004", "b": "exp-0003", "label": "abnormal", "n_common_exams": 40, "auroc_a": 0.91, "auroc_b": 0.88, "diff": 0.03, "ci": [-0.08, 0.14], "level": 0.95, "p_value": 0.61, "note": "..." } ],
  "pairwise_note": "...",
  "seed_aggregates": [ { "group": "attn-resnet-attention|attention|mean|axial+coronal+sagittal", "model_id": "attn-resnet-attention", "aggregation": "attention", "fusion": "mean", "planes": ["axial","coronal","sagittal"], "runs": ["exp-0004","exp-0005"], "seeds": [42, 123], "n_runs": 2, "macro_auroc_mean": 0.86, "macro_auroc_std": 0.02, "macro_auroc_min": 0.85, "macro_auroc_max": 0.87, "per_label_auroc_mean": { "abnormal": 0.9, ... }, "per_label_auroc_std": { "abnormal": 0.01, ... } } ],
  "bootstrap": { "n_boot": 400, "seed": 42, "level": 0.95, "unit": "examination", "method": "paired percentile bootstrap" },
  "suite": { ... } | null,
  "research_question_analysis": { "by_seed": [...], "comparison": {...}, "seed_aggregate": {...}, "descriptive_summary": {...} } | null
}
```
`pairwise` may be empty when > 8 experiments or unaligned. `warnings` explains alignment issues. Show the `aligned` flag prominently in the UI. `suite` and `research_question_analysis` are non-null only when every selected run belongs to the stored controlled suite (`experiments/comparisons/attention_vs_pooling_latest.json`) on the same split; the analysis is a neutral description of measured paired differences for encoder-matched gated-attention vs mean-pooling runs (it is not computed for arbitrary selections).

### 4.9.1 `GET /api/comparison/export`
Query: same `ids`, `split`, plus `format` ∈ `csv` (default) | `json`. Returns a downloadable file (`exp-comparison_<split>.csv` or `.json`). 400/404 as above.

### 4.10 `POST /api/feedback` (public)
Body: `{ "category": "feature" | "scientific" | "usability" | "evaluation" | "application" | "other", "message": "10..4000 characters", "role": "optional ≤ 60 chars", "contact": "optional ≤ 120 chars (voluntary; stored as provided)" }`
201: `{ "ok": true, "id": 1, "message": "Thank you. Your feedback was stored for review." }`
Validation errors → 422 `request_validation_error` (FastAPI default is converted into the standard error shape).

### 4.11 `POST /api/analytics/events` (public)
Body: `{ "event": "page_view" | "docs_view" | "workspace_interaction" | "demo_interaction" | "download", "surface": "overview" | "workspace" | "experiments" | "compare" | "datasets" | "validation" | "docs" | "about" | "download", "meta": { optional flat object of strings/numbers/bools ≤ 8 keys } }`
202: `{ "ok": true }`. No identifiers, cookies or IP addresses are stored. Invalid event/surface → 422.

### 4.12 `GET /api/analytics/summary` (public)
```json
{ "totals": { "page_views": 12, "docs_views": 4, "workspace_interactions": 9, "demo_interactions": 3, "downloads": 2, "feedback_count": 1 },
  "by_event": { "page_view": 12, "docs_view": 4, ... },
  "by_surface": { "overview": 5, "workspace": 9, ... },
  "daily": [ { "date": "2026-12-21", "count": 30 } ],
  "feedback_by_category": { "feature": 1 },
  "note": "Aggregate counts only. They do not identify people and do not represent verified researchers, adoption or clinical use.",
  "github": { "url": "https://github.com/your-org/orthoscope-research", "note": "GitHub contributions are tracked on GitHub, not here." } }
```

### 4.13 `GET /api/docs` and `GET /api/docs/{slug}` (public)
Docs are read from `docs/docs.json` + markdown files.
`GET /api/docs`:
```json
{ "docs": [ { "slug": "overview", "title": "Research overview", "description": "...", "order": 1, "filename": "overview.md" }, ... ] }
```
`GET /api/docs/{slug}`:
```json
{ "slug": "methodology", "title": "Research methodology", "description": "...", "order": 5, "markdown": "# ...", "updated_at": "..." }
```
404 for unknown slug.

### 4.14 `GET /api/validation/summary` (public)
For the Validation page: TRIPOD+AI-oriented transparency checklist, calibration summary, robustness summary, subgroup statement, error-analysis index.
```json
{
  "generated_at": "...",
  "data_status": { "has_completed_experiments": true, "has_real_dataset": false, "synthetic_only": true, "message": "..." },
  "tripod_ai": [ { "id": "T1", "item": "Clearly identify the study as the development and/or validation of a prediction model using AI", "status": "addressed", "evidence": "..." }, ... ],
  "external_validation": { "performed": false, "note": "No external dataset, scanner or institution has been evaluated yet." },
  "calibration_summary": [ { "experiment_id": "exp-0004", "name": "...", "model_id": "attn-resnet-attention", "version": "v1", "split": "test", "n_eval_exams": 40, "synthetic": true, "macro_brier": 0.18, "macro_ece": 0.07, "per_label": { "abnormal": { "brier": 0.15, "ece": 0.07, "calibration_slope": 0.91, "calibration_intercept": -0.08 }, ... } } ],
  "robustness_summary": [ { "experiment_id": "exp-0004", "name": "...", "model_id": "attn-resnet-attention", "split": "test", "conditions": [ { "id": "noise_0.12", "label": "Gaussian noise (std 0.12)", "macro_auroc": 0.83, "per_label": { "abnormal": 0.87, "acl": 0.83, "meniscus": 0.80 } }, ... ] } ],
  "subgroups": { "available": false, "note": "The dataset labels contain no demographic attributes (age, sex, ethnicity, scanner). Performance variation across demographic subgroups cannot be estimated from this data, and no fairness claim is made." },
  "limitations_overview": [ "Results currently come from the synthetic development fixture ...", "No external validation ...", "..." ],
  "error_analysis": { "endpoint": "/api/experiments/{id}/errors", "experiments": [ { "experiment_id": "exp-0004", "name": "...", "primary_split": "test" } ] }
}
```
`tripod_ai` items are generated by the backend from the actual state (e.g. calibration item = `addressed` when completed experiments exist, external validation = `missing`). Status ∈ `addressed | partial | missing | not_applicable`.

### 4.15 Static disclaimer
Every page/API documents: `For research and educational purposes only. This experimental platform is not intended for medical diagnosis, clinical decision-making, or treatment recommendations.`
