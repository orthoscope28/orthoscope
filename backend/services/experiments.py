"""Experiments: listing, metrics, figures, exports, error analysis, comparison and queuing."""
from __future__ import annotations

import copy
import threading
from pathlib import Path

import numpy as np

from backend.config import Settings
from backend.errors import APIError
from backend.schemas import ExperimentCreate
from research.config import LABELS, deep_merge, load_dataset_config, load_yaml, normalize_run_config
from research.tasks import check_model_dataset_compatibility
from research.evaluation.compare import build_comparison, comparison_csv_rows
from research.export.report import export_from_dir
from research.registry import create_experiment
from research.utils import read_json

EXPORT_FORMATS = [
    ("csv", "Metrics table (CSV)"),
    ("json", "Full results (JSON)"),
    ("pdf", "Research summary (PDF)"),
    ("config", "Resolved configuration (YAML)"),
    ("figures", "Figures archive (PNG + SVG, ZIP)"),
    ("predictions", "Per-exam predictions (CSV + NPZ, ZIP)"),
]
EXPORT_KEYS = {"csv": "csv", "json": "json", "pdf": "pdf", "config": "config", "figures": "figures_zip", "predictions": "predictions_zip"}
ALLOWED_EXPORT_FORMATS = [f[0] for f in EXPORT_FORMATS]
MEDIA_TYPES = {
    "csv": "text/csv; charset=utf-8",
    "json": "application/json",
    "pdf": "application/pdf",
    "config": "text/yaml; charset=utf-8",
    "figures": "application/zip",
    "predictions": "application/zip",
    "png": "image/png",
    "svg": "image/svg+xml",
}

ERROR_ANALYSIS_NOTES = [
    "Thresholds were selected on the validation split (Youden's J) and applied unchanged to this split.",
    "Scores close to the threshold have |probability - threshold| <= 0.10 and are the most sensitive to threshold choice.",
    "Demographic subgroup fairness cannot be assessed: the dataset contains no demographic attributes, and no fairness claim is made.",
    "These are research classification errors, not clinical misdiagnoses. Inspect any case in the Imaging Workspace using its case_id.",
]


def _exp_num(exp_id: str) -> int:
    try:
        return int(str(exp_id).rsplit("-", 1)[-1])
    except (ValueError, IndexError):
        return 0


class ExperimentService:
    def __init__(self, settings: Settings):
        self.settings = settings
        # Completed experiments are immutable, so comparison payloads can be cached by (ids, split, n_boot, record signature).
        self._cmp_cache: dict[tuple, dict] = {}
        self._cmp_lock = threading.Lock()

    # ------------------------------------------------------------------ storage
    def _dir(self) -> Path:
        return Path(self.settings.experiments_dir)

    def _exp_dir(self, exp_id: str) -> Path:
        return self._dir() / exp_id

    def records(self) -> list[dict]:
        d = self._dir()
        by_id: dict[str, dict] = {}
        reg_path = d / "registry.json"
        if reg_path.exists():
            try:
                reg = read_json(reg_path)
                for rec in reg.get("experiments", []) or []:
                    if isinstance(rec, dict) and rec.get("id"):
                        by_id[rec["id"]] = rec
            except Exception:
                pass
        if d.is_dir():
            for child in d.iterdir():
                if not child.is_dir():
                    continue
                rp = child / "run.json"
                if not rp.exists():
                    continue
                try:
                    rec = read_json(rp)
                except Exception:
                    continue
                if isinstance(rec, dict) and rec.get("id"):
                    by_id[rec["id"]] = rec
        records = sorted(by_id.values(), key=lambda r: (_exp_num(r.get("id", "")), str(r.get("created_at") or "")), reverse=True)
        for rec in records:
            # Backward compatibility: earlier runs stored the checkpoint size as runtime.model_checkpoint_size_mb.
            rt = rec.get("runtime")
            if isinstance(rt, dict) and "checkpoint_size_mb" not in rt and "model_checkpoint_size_mb" in rt:
                rt = dict(rt)
                rt["checkpoint_size_mb"] = rt.get("model_checkpoint_size_mb")
                rec["runtime"] = rt
        return records

    def _record(self, exp_id: str) -> dict:
        for rec in self.records():
            if rec.get("id") == exp_id:
                return rec
        raise APIError(404, "not_found", f"Experiment '{exp_id}' was not found.")

    # ------------------------------------------------------------------ views
    def _figures(self, rec: dict) -> list[dict]:
        exp_id = rec["id"]
        out: list[dict] = []
        for f in ((rec.get("artifacts") or {}).get("figures") or []):
            if not isinstance(f, dict):
                continue
            item = dict(f)
            item["png_url"] = f"/api/experiments/{exp_id}/figures/{f['png']}" if f.get("png") else None
            item["svg_url"] = f"/api/experiments/{exp_id}/figures/{f['svg']}" if f.get("svg") else None
            out.append(item)
        return out

    def exports(self, rec: dict) -> list[dict]:
        exp_id = rec["id"]
        exp_dir = self._exp_dir(exp_id)
        ex = (rec.get("artifacts") or {}).get("exports") or {}
        out: list[dict] = []
        for fmt, label in EXPORT_FORMATS:
            rel = ex.get(EXPORT_KEYS[fmt])
            available = bool(rel) and (exp_dir / str(rel)).is_file()
            out.append({"format": fmt, "label": label, "href": f"/api/experiments/{exp_id}/export?format={fmt}", "available": available})
        return out

    def _is_public_demo(self, rec: dict) -> bool:
        return bool((rec.get("dataset") or {}).get("public_demo"))

    def _summary(self, rec: dict) -> dict:
        s = copy.deepcopy(rec)
        for key in ("config", "metrics", "robustness"):
            s.pop(key, None)
        arts = dict(s.get("artifacts") or {})
        arts.pop("figures", None)
        s["artifacts"] = arts
        s["exports"] = self.exports(rec)
        s["has_exports"] = any(e["available"] for e in s["exports"])
        s["has_explanations"] = bool((rec.get("artifacts") or {}).get("explainability")) and bool((rec.get("artifacts") or {}).get("explainability_entries") or 0) > 0
        s["synthetic"] = bool((rec.get("dataset") or {}).get("synthetic"))
        s["public_demo"] = self._is_public_demo(rec)
        s["restricted"] = not s["public_demo"]
        return s

    def list(self, status: str | None = None, tag: str | None = None, dataset_id: str | None = None, synthetic: bool | None = None, limit: int = 200) -> list[dict]:
        out: list[dict] = []
        for rec in self.records():
            if status and rec.get("status") != status:
                continue
            if tag and tag not in (rec.get("tags") or []):
                continue
            if dataset_id and (rec.get("dataset") or {}).get("id") != dataset_id:
                continue
            if synthetic is not None:
                ds = rec.get("dataset") or {}
                # queued records have no dataset yet: they match neither synthetic=true nor synthetic=false
                if not ds or bool(ds.get("synthetic")) != synthetic:
                    continue
            out.append(self._summary(rec))
            if len(out) >= limit:
                break
        return out

    def get(self, exp_id: str) -> dict:
        rec = self._record(exp_id)
        out = copy.deepcopy(rec)
        out.setdefault("metrics", {})
        out.setdefault("robustness", {})
        arts = dict(out.get("artifacts") or {})
        arts["figures"] = self._figures(rec)
        out["artifacts"] = arts
        out["exports"] = self.exports(rec)
        out["has_exports"] = any(e["available"] for e in out["exports"])
        out["has_explanations"] = bool(arts.get("explainability")) and bool(arts.get("explainability_entries") or 0) > 0
        out["synthetic"] = bool((rec.get("dataset") or {}).get("synthetic"))
        out["public_demo"] = self._is_public_demo(rec)
        out["restricted"] = not out["public_demo"]
        out["links"] = {
            "self": f"/api/experiments/{exp_id}",
            "metrics": f"/api/experiments/{exp_id}/metrics",
            "figures": f"/api/experiments/{exp_id}/figures",
            "errors": f"/api/experiments/{exp_id}/errors",
            "export_csv": f"/api/experiments/{exp_id}/export?format=csv",
            "export_json": f"/api/experiments/{exp_id}/export?format=json",
            "export_pdf": f"/api/experiments/{exp_id}/export?format=pdf",
            "export_config": f"/api/experiments/{exp_id}/export?format=config",
            "export_figures": f"/api/experiments/{exp_id}/export?format=figures",
            "export_predictions": f"/api/experiments/{exp_id}/export?format=predictions",
        }
        return out

    # ------------------------------------------------------------------ metrics / figures
    def metrics(self, exp_id: str) -> dict:
        rec = self._record(exp_id)
        summary = rec.get("summary") or {}
        out: dict = {
            "experiment_id": exp_id,
            "name": rec.get("name"),
            "model_id": (rec.get("model") or {}).get("id"),
            "version": (rec.get("model") or {}).get("version"),
            "status": rec.get("status"),
            "primary_split": summary.get("primary_split"),
            "primary_split_note": summary.get("primary_split_note"),
            "available_splits": [],
            "summary": summary,
            "training": rec.get("training") or {},
            "threshold_selection": {},
            "splits": {},
            "robustness": rec.get("robustness") or {},
            "history": [],
            "warnings": [],
        }
        if rec.get("status") != "completed":
            out["message"] = "Metrics are recorded after the experiment completes."
            return out
        exp_dir = self._exp_dir(exp_id)
        splits: dict[str, dict] = {}
        for split in ("val", "test", "train"):
            p = exp_dir / f"metrics_{split}.json"
            if p.exists():
                try:
                    splits[split] = read_json(p)
                    out["available_splits"].append(split)
                except Exception:
                    continue
        out["splits"] = splits
        for split, m in splits.items():
            if not out["threshold_selection"] and m.get("threshold_selection"):
                out["threshold_selection"] = m["threshold_selection"]
            for w in m.get("warnings") or []:
                out["warnings"].append(f"{split}: {w}")
        hist = exp_dir / "history.json"
        if hist.exists():
            try:
                out["history"] = read_json(hist)
            except Exception:
                out["history"] = []
        return out

    def figures(self, exp_id: str) -> dict:
        rec = self._record(exp_id)
        return {"experiment_id": exp_id, "figures": self._figures(rec)}

    def figure_file(self, exp_id: str, filename: str) -> tuple[Path, str]:
        rec = self._record(exp_id)
        name = Path(str(filename)).name
        if name != str(filename) or ".." in str(filename):
            raise APIError(404, "not_found", f"Figure '{filename}' was not found.")
        allowed: dict[str, str] = {}
        for f in self._figures(rec):
            if f.get("png"):
                allowed[f["png"]] = "image/png"
            if f.get("svg"):
                allowed[f["svg"]] = "image/svg+xml"
        if name not in allowed:
            raise APIError(404, "not_found", f"Figure '{filename}' was not found for experiment '{exp_id}'.")
        base = (self._exp_dir(exp_id) / "figures").resolve()
        path = (base / name).resolve()
        if base not in path.parents or not path.is_file():
            raise APIError(404, "not_found", f"Figure '{filename}' was not found for experiment '{exp_id}'.")
        return path, allowed[name]

    # ------------------------------------------------------------------ exports
    def export_file(self, exp_id: str, fmt: str | None, research_access: bool) -> tuple[Path, str, str]:
        fmt = (fmt or "csv").lower()
        if fmt not in ALLOWED_EXPORT_FORMATS:
            raise APIError(400, "validation_error", f"Unsupported export format '{fmt}'.", {"allowed": ALLOWED_EXPORT_FORMATS})
        rec = self._record(exp_id)
        if fmt == "predictions" and not self._is_public_demo(rec) and not research_access:
            raise APIError(403, "research_access_required", "Per-exam predictions of a restricted dataset require the authorized research environment or a research token.")
        path = export_from_dir(self._exp_dir(exp_id), fmt)
        if path is None or not Path(path).is_file():
            raise APIError(404, "not_found", f"Export '{fmt}' is not available for experiment '{exp_id}'. The experiment may not be completed yet.")
        return Path(path), MEDIA_TYPES[fmt], Path(path).name

    # ------------------------------------------------------------------ error analysis
    def errors(self, exp_id: str, split: str | None, research_access: bool) -> dict:
        rec = self._record(exp_id)
        if rec.get("status") != "completed":
            raise APIError(409, "conflict", f"Experiment '{exp_id}' has not completed; error analysis is unavailable.", {"status": rec.get("status")})
        if not self._is_public_demo(rec) and not research_access:
            raise APIError(403, "research_access_required", "Per-exam error analysis of a restricted dataset requires the authorized research environment or a research token.")
        exp_dir = self._exp_dir(exp_id)
        avail = sorted(p.name[len("predictions_") : -len(".npz")] for p in exp_dir.glob("predictions_*.npz"))
        primary = (rec.get("summary") or {}).get("primary_split")
        split = (split or primary or ("test" if "test" in avail else (avail[0] if avail else None)))
        if not split or split not in avail:
            raise APIError(404, "not_found", f"No stored predictions are available for experiment '{exp_id}' on split '{split}'.", {"available_splits": avail})
        with np.load(exp_dir / f"predictions_{split}.npz") as data:
            exam_ids = [str(x) for x in data["exam_ids"].tolist()]
            probs = data["probs"].astype(float)
            labels = data["labels"].astype(int)
            avail_mask = data["label_available"].astype(bool) if "label_available" in data.files else np.ones(len(exam_ids), dtype=bool)
        dataset_id = (rec.get("dataset") or {}).get("id")
        metrics = (rec.get("metrics") or {}).get(split) or {}
        per_label: dict[str, dict] = {}
        for li, label in enumerate(LABELS):
            thr = None
            try:
                thr = float(metrics["per_label"][label]["thresholds"]["tuned"])
            except Exception:
                thr = None
            if thr is None:
                try:
                    thr = float((rec.get("config") or {}).get("eval", {}).get("threshold", 0.5))
                except Exception:
                    thr = 0.5
            buckets: dict[str, list[dict]] = {"TP": [], "TN": [], "FP": [], "FN": []}
            close: list[dict] = []
            for r, exam_id in enumerate(exam_ids):
                if not avail_mask[r]:
                    continue
                prob = float(probs[r, li])
                yt = int(labels[r, li])
                pred = int(prob >= thr)
                outcome = "TP" if (yt == 1 and pred == 1) else "FP" if pred == 1 else "FN" if yt == 1 else "TN"
                item = {
                    "case_id": f"{dataset_id}:{split}:{exam_id}",
                    "exam_id": exam_id,
                    "prob": round(prob, 4),
                    "y_true": yt,
                    "threshold": round(thr, 4),
                    "margin": round(abs(prob - thr), 4),
                    "outcome": outcome,
                }
                buckets[outcome].append(item)
                if abs(prob - thr) <= 0.10:
                    close.append(item)
            fp = sorted(buckets["FP"], key=lambda x: -x["prob"])
            fn = sorted(buckets["FN"], key=lambda x: -x["prob"])
            tp = sorted(buckets["TP"], key=lambda x: -x["prob"])
            tn = sorted(buckets["TN"], key=lambda x: x["prob"])
            close = sorted(close, key=lambda x: x["margin"])
            per_label[label] = {
                "threshold": round(thr, 4),
                "counts": {"TP": len(buckets["TP"]), "TN": len(buckets["TN"]), "FP": len(buckets["FP"]), "FN": len(buckets["FN"])},
                "false_positives": fp[:20],
                "false_negatives": fn[:20],
                "true_positives": tp[:20],
                "true_negatives": tn[:20],
                "close_to_threshold": close[:20],
            }
        return {
            "experiment_id": exp_id,
            "name": rec.get("name"),
            "model_id": (rec.get("model") or {}).get("id"),
            "version": (rec.get("model") or {}).get("version"),
            "split": split,
            "dataset_id": dataset_id,
            "synthetic": bool((rec.get("dataset") or {}).get("synthetic")),
            "public_demo": self._is_public_demo(rec),
            "available_splits": avail,
            "n_exams": int(avail_mask.sum()),
            "labels": list(LABELS),
            "per_label": per_label,
            "notes": list(ERROR_ANALYSIS_NOTES),
        }

    # ------------------------------------------------------------------ comparison
    def _completed_for_comparison(self, ids: list[str]) -> list[dict]:
        unique: list[str] = []
        for i in ids:
            if i and i not in unique:
                unique.append(i)
        if not unique:
            raise APIError(400, "validation_error", "Query parameter 'ids' must list at least one completed experiment ID.", {"example": "/api/comparison?ids=exp-0001,exp-0002"})
        if len(unique) > 8:
            raise APIError(400, "validation_error", "At most 8 experiments can be compared at once.", {"requested": len(unique)})
        by_id = {r["id"]: r for r in self.records()}
        missing = [i for i in unique if i not in by_id]
        not_done = [i for i in unique if i in by_id and by_id[i].get("status") != "completed"]
        if missing or not_done:
            raise APIError(404, "not_found", "Some experiments are unknown or not completed.", {"missing": missing, "not_completed": not_done})
        return [by_id[i] for i in unique]

    def comparison(self, ids: list[str], split: str | None = None, n_boot: int = 400) -> dict:
        n_boot = max(50, min(1000, int(n_boot)))
        records = self._completed_for_comparison(ids)
        cache_key = (
            tuple(str(r.get("id")) for r in records),
            split,
            n_boot,
            tuple((str(r.get("id")), str(r.get("completed_at")), str(r.get("config_hash"))) for r in records),
        )
        with self._cmp_lock:
            cached = self._cmp_cache.get(cache_key)
        if cached is not None:
            return copy.deepcopy(cached)
        payload = build_comparison(records, split=split, experiments_dir=self._dir(), n_boot=n_boot)
        payload["suite"] = None
        payload["research_question_analysis"] = None
        # Attach suite metadata and the descriptive attention-vs-mean analysis only when every selected run belongs
        # to the stored suite comparison on the same split. Nothing is extrapolated to other runs.
        latest = self._dir() / "comparisons" / "attention_vs_pooling_latest.json"
        if latest.exists() and payload.get("split"):
            try:
                sdoc = read_json(latest)
                suite_ids = {r.get("run_id") for r in (sdoc.get("rows") or []) if isinstance(r, dict)}
                selected_ids = {r.get("id") for r in records}
                if selected_ids and selected_ids <= suite_ids and sdoc.get("split") == payload.get("split"):
                    payload["suite"] = sdoc.get("suite")
                    from research.experiments.suite import analyze_research_question

                    rq = analyze_research_question(records, str(payload.get("split")), n_boot=min(n_boot, 400), experiments_dir=self._dir())
                    payload["research_question_analysis"] = rq if rq.get("by_seed") else None
            except Exception:
                payload["research_question_analysis"] = None
        with self._cmp_lock:
            if len(self._cmp_cache) >= 24:
                self._cmp_cache.pop(next(iter(self._cmp_cache)))
            self._cmp_cache[cache_key] = copy.deepcopy(payload)
        return payload

    def comparison_export(self, ids: list[str], split: str | None, fmt: str | None) -> tuple[str, str, str]:
        fmt = (fmt or "csv").lower()
        if fmt not in ("csv", "json"):
            raise APIError(400, "validation_error", "Parameter 'format' must be 'csv' or 'json'.", {"allowed": ["csv", "json"]})
        payload = self.comparison(ids, split=split)
        if fmt == "csv":
            import csv as _csv
            import io

            cols, rows = comparison_csv_rows(payload)
            buf = io.StringIO()
            writer = _csv.DictWriter(buf, fieldnames=cols)
            writer.writeheader()
            for r in rows:
                writer.writerow({k: ("" if r.get(k) is None else (str(r[k]).lower() if isinstance(r.get(k), bool) else r[k])) for k in cols})
            return buf.getvalue(), f"exp-comparison_{payload['split']}.csv", "text/csv; charset=utf-8"
        import json as _json

        return _json.dumps(payload, indent=2), f"exp-comparison_{payload['split']}.json", "application/json"

    # ------------------------------------------------------------------ presets / queuing
    def presets(self) -> dict:
        path = self.settings.resolve_presets()
        presets: list[dict] = []
        if path.exists():
            try:
                doc = read_json(path)
                for p in doc.get("presets", []) or []:
                    if not isinstance(p, dict) or not p.get("id"):
                        continue
                    presets.append(
                        {
                            "id": p.get("id"),
                            "title": p.get("title", p.get("id")),
                            "config": p.get("config"),
                            "research_question": p.get("research_question", ""),
                            "description": p.get("description", ""),
                            "tags": p.get("tags") or [],
                            "estimated_minutes": p.get("estimated_minutes"),
                        }
                    )
            except Exception:
                presets = []
        return {
            "presets": presets,
            "requires_research_access": True,
            "note": (
                "POST /api/experiments accepts only these pre-approved presets. A queued experiment is executed in the authorized "
                "research environment with: python -m research.experiments.queue --id <experiment_id>. Training never runs inside the web server."
            ),
        }

    def create(self, body: ExperimentCreate, research_access: bool) -> dict:
        if not research_access:
            raise APIError(403, "research_access_required", "Queuing experiments requires the authorized local research environment (ORTHOSCOPE_MODE=research) or a valid X-Research-Token header.")
        path = self.settings.resolve_presets()
        preset_list: list[dict] = []
        if path.exists():
            try:
                preset_list = read_json(path).get("presets", []) or []
            except Exception:
                preset_list = []
        preset = next((p for p in preset_list if isinstance(p, dict) and p.get("id") == body.preset_id), None)
        if preset is None:
            raise APIError(400, "validation_error", f"Unknown preset '{body.preset_id}'.", {"allowed": [p.get("id") for p in preset_list if isinstance(p, dict)]})
        try:
            base = load_yaml(preset["config"])
        except Exception as exc:
            raise APIError(500, "internal_error", f"Preset '{body.preset_id}' could not be loaded: {type(exc).__name__}")
        cfg = deep_merge(base, preset.get("overrides") or {})
        run = cfg.setdefault("run", {})
        run["name"] = body.name or f"{preset.get('title', preset['id'])} (queued request)"
        if body.seed is not None:
            run["seed"] = int(body.seed)
        if body.research_question:
            run["research_question"] = body.research_question
        elif not run.get("research_question"):
            run["research_question"] = preset.get("research_question", "")
        if not run.get("description"):
            run["description"] = preset.get("description", "")
        tags = list(dict.fromkeys(list(preset.get("tags") or []) + list(run.get("tags") or []) + ["api-queued"]))
        run["tags"] = tags
        cfg = normalize_run_config(cfg)
        # Model-dataset compatibility: refuse pairings that mix modality, anatomy or label schema.
        ds_cfg = None
        try:
            ds_cfg = load_dataset_config(cfg.get("dataset", {}).get("config", ""))
        except Exception:
            ds_cfg = None
        ok, reason, compat_details = check_model_dataset_compatibility((cfg.get("model") or {}).get("architecture"), ds_cfg)
        if not ok:
            raise APIError(422, "incompatible_model_dataset", reason or "The selected model is not compatible with the selected dataset.", compat_details)
        # Single writer for experiment records (research.registry.create_experiment), scoped to this service's directory.
        record = create_experiment(
            cfg,
            origin="api",
            status="queued",
            name=run["name"],
            research_question=run.get("research_question", ""),
            description=run.get("description", ""),
            tags=tags,
            experiments_dir=self._dir(),
        )
        exp_id = record["id"]
        return {
            "experiment": self._summary(record),
            "execute_command": f"python -m research.experiments.queue --id {exp_id}",
            "note": "Experiment queued. Training does not run inside the web server: execute the command in the authorized research environment to run it.",
        }
