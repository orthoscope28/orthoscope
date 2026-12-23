"""Experiments: listing, metrics, figures, exports, error analysis, comparison and queuing."""
from __future__ import annotations

import copy
import threading
from pathlib import Path

import numpy as np

from urllib.parse import quote

from backend.config import Settings
from backend.errors import APIError
from backend.schemas import ExperimentCreate
from backend.services.csvsafe import sanitize_csv_cell
from research.config import DISCLAIMER, LABELS, deep_merge, load_dataset_config, load_yaml, normalize_run_config
from research.tasks import check_model_dataset_compatibility
from research.evaluation.compare import build_comparison, comparison_csv_rows
from research.export.report import export_from_dir
from research.registry import create_experiment
from research.utils import read_json, utc_now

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

    # ------------------------------------------------------------------ reproducibility views (Step 5)
    def _require_public_or_research(self, records: list[dict], research_access: bool, what: str) -> None:
        if any(not self._is_public_demo(r) for r in records) and not research_access:
            raise APIError(
                403,
                "research_access_required",
                f"{what} for restricted dataset experiments requires the authorized research environment or a research token.",
            )

    def _git_info(self) -> dict:
        import subprocess

        try:
            rev = subprocess.run(["git", "rev-parse", "--short", "HEAD"], cwd=str(self.settings.repo_root), capture_output=True, text=True, timeout=5)
            dirty = subprocess.run(["git", "status", "--porcelain"], cwd=str(self.settings.repo_root), capture_output=True, text=True, timeout=5)
            return {
                "git_revision": rev.stdout.strip() or None,
                "working_tree_dirty": bool(dirty.stdout.strip()) if dirty.returncode == 0 else None,
            }
        except Exception:
            return {"git_revision": None, "working_tree_dirty": None}

    @staticmethod
    def _settings_view(rec: dict) -> dict:
        cfg = rec.get("config") or {}
        m = rec.get("model") or {}
        pre = cfg.get("preprocessing") or {}
        tr = cfg.get("training") or {}
        aug = pre.get("augment") or {}
        return {
            "dataset_id": (rec.get("dataset") or {}).get("id"),
            "dataset_version": (rec.get("dataset") or {}).get("version"),
            "seed": rec.get("seed"),
            "architecture": m.get("architecture"),
            "fusion": m.get("fusion"),
            "planes": sorted(m.get("planes") or []),
            "input_size": m.get("input_size"),
            "width": m.get("width"),
            "embed_dim": m.get("embed_dim"),
            "dropout": m.get("dropout"),
            "preprocessing_intensity": pre.get("intensity"),
            "percentile": pre.get("percentile"),
            "max_slices": pre.get("max_slices"),
            "augmentation_enabled": aug.get("enabled"),
            "optimizer": tr.get("optimizer"),
            "lr": tr.get("lr"),
            "weight_decay": tr.get("weight_decay"),
            "batch_size": tr.get("batch_size"),
            "epochs": tr.get("epochs"),
            "early_stopping_patience": (tr.get("early_stopping") or {}).get("patience"),
            "class_weighting": tr.get("class_weighting"),
            "threshold_tuning_split": (cfg.get("eval") or {}).get("tune_thresholds_on"),
        }

    def comparison_plan(self, ids: list[str], split: str | None = None, research_access: bool = False) -> dict:
        """Retrospective analysis plan and matched-pair checks for a selected comparison."""
        records = self._completed_for_comparison(ids)
        self._require_public_or_research(records, research_access, "A comparison plan")
        comparison = self.comparison([r["id"] for r in records], split=split)
        actual_split = comparison.get("split")
        rows = {str(r.get("run_id")): r for r in (comparison.get("rows") or [])}
        mean_rec = attn_rec = None
        for r in records:
            m = r.get("model") or {}
            if m.get("architecture") == "attention_resnet" and m.get("fusion") == "mean":
                if m.get("aggregation") == "mean":
                    mean_rec = mean_rec or r
                elif m.get("aggregation") == "attention":
                    attn_rec = attn_rec or r
        pair = [mean_rec, attn_rec] if mean_rec is not None and attn_rec is not None else records[:2]
        fixed: list[dict] = []
        if len(pair) == 2:
            va, vb = self._settings_view(pair[0]), self._settings_view(pair[1])
            for key in va:
                fixed.append({"factor": key, "control": va[key], "experiment": vb[key], "same": va[key] == vb[key]})
        reasons: list[str] = []
        if len(records) != 2 or mean_rec is None or attn_rec is None:
            reasons.append("A matched pair requires exactly two completed runs with the same attention_resnet encoder, fusion=mean: one mean pooling, one gated attention.")
        reasons.extend(f"{f['factor']} differs ({f['control']!r} vs {f['experiment']!r})" for f in fixed if not f["same"])
        matched = len(records) == 2 and mean_rec is not None and attn_rec is not None and all(f["same"] for f in fixed)

        labels = list((records[0].get("model") or {}).get("labels") or LABELS) if records else list(LABELS)
        primary_label = "acl" if "acl" in labels else (labels[0] if labels else None)
        contrast = None
        # Only an encoder-matched two-run pair has a primary outcome; other selections are descriptive only.
        if matched and mean_rec is not None and attn_rec is not None and primary_label:
            mean_row, attn_row = rows.get(mean_rec["id"]) or {}, rows.get(attn_rec["id"]) or {}
            a_mean = ((mean_row.get("per_label") or {}).get(primary_label) or {}).get("auroc")
            a_attn = ((attn_row.get("per_label") or {}).get(primary_label) or {}).get("auroc")
            observed = round(float(a_attn) - float(a_mean), 4) if a_mean is not None and a_attn is not None else None
            match = next(
                (p for p in (comparison.get("pairwise") or []) if {p.get("a"), p.get("b")} == {mean_rec["id"], attn_rec["id"]} and p.get("label") == primary_label),
                None,
            )
            ci = None
            if match and match.get("ci"):
                sign = 1.0 if match.get("a") == attn_rec["id"] else -1.0
                lo, hi = float(match["ci"][0]), float(match["ci"][1])
                ci = [round(min(sign * lo, sign * hi), 4), round(max(sign * lo, sign * hi), 4)]
            contrast = {
                "label": primary_label,
                "metric": "AUROC",
                "target": "examination",
                "contrast": "gated attention minus mean pooling (encoder-matched, same seed)",
                "intent": "primary",
                "auroc_attention": a_attn,
                "auroc_mean": a_mean,
                "observed_difference": observed,
                "ci": ci,
                "ci_unit": "examination-level percentile bootstrap",
                "n_common_exams": match.get("n_common_exams") if match else None,
                "n_boot": match.get("n_boot") if match else None,
                "n_boot_valid": match.get("n_boot_valid") if match else None,
                "bootstrap_seed": match.get("seed") if match else None,
                "p_value": match.get("p_value") if match else None,
                "p_value_note": "Approximate two-sided bootstrap p-value; exploratory only, no multiplicity correction.",
            }
        secondary = [{"label": lab, "metric": "AUROC", "intent": "secondary"} for lab in labels if lab != primary_label]
        secondary += [
            {"label": primary_label, "metric": m, "intent": "secondary"}
            for m in ("AUPRC", "Brier score", "ECE", "sensitivity and specificity at the validation-tuned threshold")
        ]
        ds = (records[0].get("dataset") or {}) if records else {}
        synthetic = bool(ds.get("synthetic"))
        warnings = list(comparison.get("warnings") or [])
        return {
            "experiment_ids": [r["id"] for r in records],
            "split": actual_split,
            "dataset": {"id": ds.get("id"), "version": ds.get("version"), "synthetic": synthetic, "splits": ds.get("splits")},
            "task": {"id": "knee_mri_multilabel", "target": "examination", "labels": labels},
            "primary_outcome": contrast,
            "secondary_outcomes": secondary,
            "matched": matched,
            "matched_pair": {
                "control_experiment_id": mean_rec["id"] if mean_rec else None,
                "experiment_experiment_id": attn_rec["id"] if attn_rec else None,
                "control_label": "mean pooling",
                "experiment_label": "gated attention",
            },
            "matched_reasons": reasons,
            "fixed_factors": fixed,
            "changed_factors": [{"factor": "slice aggregation", "control": "masked mean pooling over slices", "experiment": "gated attention pooling over slices (Ilse et al., 2018)"}],
            "tuned_hyperparameters": "No hyperparameter was tuned for this comparison: both runs share the suite defaults for the residual encoder, preprocessing, optimizer and schedule. Classification thresholds are selected on the validation split only (Youden's J) and applied unchanged to the evaluation split.",
            "prospective_registration": False,
            "plan_note": "Retrospective analysis plan written after the runs existed. It is not a prospectively registered protocol and was not preregistered.",
            "cannot_establish": [
                "Clinical performance or safety: the results come from a synthetic fixture with planted signals.",
                "External validity: one synthetic dataset, one site (none), no external evaluation.",
                "Fairness across demographic subgroups: the fixture has no demographic attributes.",
                "A general causal advantage of attention over pooling: one dataset and one seed per arm in this pair; seed-replicate runs are separate.",
                "Injury location: Grad-CAM maps show model sensitivity, not verified pathology.",
            ],
            "seed_note": "Each arm in the matched pair uses the same single training seed. Variation across training seeds is a different quantity from sampling uncertainty, and repeated seeds are not independent patients.",
            "evaluation": {"n_common_exams": (comparison.get("pairwise") or [{}])[0].get("n_common_exams") if comparison.get("pairwise") else None, "warnings": warnings},
            "limitations": list(records[0].get("limitations") or []) if records else [],
            "data_disclaimer": DISCLAIMER,
        }

    def disagreement(self, ids: list[str], label: str = "acl", split: str | None = None, research_access: bool = False) -> dict:
        """Deterministic held-out example where two models give different answers (a lesson activity)."""
        label = str(label or "acl").lower()
        if label not in LABELS:
            raise APIError(400, "validation_error", f"Label '{label}' is not defined for the knee MRI task.", {"allowed": list(LABELS)})
        records = self._completed_for_comparison(ids)
        if len(records) != 2:
            raise APIError(400, "validation_error", "Exactly two completed experiment IDs are required for the disagreement activity.", {"received": len(records)})
        self._require_public_or_research(records, research_access, "The disagreement activity")
        split = split or (records[0].get("summary") or {}).get("primary_split") or "test"
        li = LABELS.index(label)
        loaded = []
        for rec in records:
            p = self._exp_dir(rec["id"]) / f"predictions_{split}.npz"
            if not p.is_file():
                raise APIError(404, "not_found", f"No stored predictions for experiment '{rec['id']}' on split '{split}'.")
            with np.load(p) as data:
                exam_ids = [str(x) for x in data["exam_ids"].tolist()]
                probs = data["probs"].astype(float)
                labels = data["labels"].astype(int)
                avail = data["label_available"].astype(bool) if "label_available" in data.files else np.ones(len(exam_ids), dtype=bool)
            metrics = (rec.get("metrics") or {}).get(split) or {}
            try:
                thr = float(metrics["per_label"][label]["thresholds"]["tuned"])
            except Exception:
                try:
                    thr = float(((rec.get("config") or {}).get("eval") or {}).get("threshold", 0.5))
                except Exception:
                    thr = 0.5
            loaded.append({"rec": rec, "index": {eid: i for i, eid in enumerate(exam_ids)}, "probs": probs, "labels": labels, "avail": avail, "thr": thr})
        common = sorted(set(loaded[0]["index"]) & set(loaded[1]["index"]))
        disagreements: list[dict] = []
        for eid in common:
            i0, i1 = loaded[0]["index"][eid], loaded[1]["index"][eid]
            if not (loaded[0]["avail"][i0] and loaded[1]["avail"][i1]):
                continue
            p0, p1 = float(loaded[0]["probs"][i0, li]), float(loaded[1]["probs"][i1, li])
            t0, t1 = loaded[0]["thr"], loaded[1]["thr"]
            d0, d1 = int(p0 >= t0), int(p1 >= t1)
            if d0 != d1:
                yt = int(loaded[0]["labels"][i0, li])
                disagreements.append(
                    {
                        "exam_id": eid,
                        "probs": [round(p0, 4), round(p1, 4)],
                        "thresholds": [round(t0, 4), round(t1, 4)],
                        "predictions": [bool(d0), bool(d1)],
                        "y_true": yt,
                        "correct": [bool(d0) == bool(yt), bool(d1) == bool(yt)],
                    }
                )
        synthetic = bool((records[0].get("dataset") or {}).get("synthetic"))
        rule = (
            "Deterministic rule: among common evaluation examinations with a stored label, in ascending exam_id order, "
            "pick the first where the two thresholded decisions differ (probability >= validation-tuned threshold). "
            "No case is cherry-picked."
        )
        base = {
            "found": bool(disagreements),
            "label": label,
            "split": split,
            "rule": rule,
            "n_common_exams": len(common),
            "n_disagreements": len(disagreements),
            "experiments": [
                {"id": r["id"], "name": r.get("name"), "model_id": (r.get("model") or {}).get("id"), "version": (r.get("model") or {}).get("version")}
                for r in records
            ],
            "labels": list(LABELS),
            "synthetic": synthetic,
            "label_source": "synthetic generator label (planted signal; not radiology)" if synthetic else "dataset label",
            "teaching_note": (
                "A model score is not a probability of disease. Both models can be wrong: source labels can be noisy and thresholds are chosen on a small validation split. "
                "The example is chosen by a fixed rule, not hand-picked."
            ),
            "disclaimer": DISCLAIMER,
        }
        if not disagreements:
            base["note"] = "The two models agree at their validation-tuned thresholds on every common labelled examination on this split."
            return base
        pick = disagreements[0]
        dataset_id = (records[0].get("dataset") or {}).get("id")
        case_id = f"{dataset_id}:{split}:{pick['exam_id']}"
        base.update(pick)
        base["case_id"] = case_id
        base["workspace_url"] = f"/workspace?case={quote(case_id, safe='')}"
        return base

    def repro_package(self, exp_id: str, research_access: bool) -> dict:
        """Sanitised reproducibility package from stored artifacts (no weights, no local paths)."""
        rec = self._record(exp_id)
        if rec.get("status") != "completed":
            raise APIError(409, "conflict", f"Experiment '{exp_id}' has not completed; a reproducibility package is unavailable.", {"status": rec.get("status")})
        if not self._is_public_demo(rec) and not research_access:
            raise APIError(403, "research_access_required", "A reproducibility package for a restricted dataset experiment requires the authorized research environment or a research token.")
        exp_dir = self._exp_dir(exp_id)
        config_obj = None
        try:
            path = export_from_dir(exp_dir, "config")
            if path and Path(path).is_file():
                import yaml

                config_obj = yaml.safe_load(Path(path).read_text(encoding="utf-8"))
        except Exception:
            config_obj = None

        def scrub(v, key: str = ""):
            if isinstance(v, dict):
                return {k: scrub(val, str(k)) for k, val in v.items()}
            if isinstance(v, list):
                return [scrub(x, key) for x in v]
            if isinstance(v, str):
                low = key.lower()
                if low in ("root", "path", "paths", "checkpoint", "file") or str(self.settings.repo_root) in v or "/workspace/" in v or v.startswith("/home/"):
                    return "<local path removed>"
            return v

        model = rec.get("model") or {}
        card_md = None
        cp = Path(self.settings.models_dir) / str(model.get("id") or "") / str(model.get("version") or "") / "MODEL_CARD.md"
        if cp.is_file():
            try:
                card_md = cp.read_text(encoding="utf-8")
            except Exception:
                card_md = None
        ds = rec.get("dataset") or {}
        summary = rec.get("summary") or {}
        compact_metrics: dict = {}
        for sp, m in (rec.get("metrics") or {}).items():
            if not isinstance(m, dict):
                continue
            per_label = {}
            for lab, v in (m.get("per_label") or {}).items():
                if isinstance(v, dict):
                    per_label[lab] = {
                        k: v.get(k)
                        for k in ("auroc", "auroc_ci", "auprc", "brier", "ece", "thresholds", "counts", "sensitivity", "specificity", "calibration_slope", "calibration_intercept")
                    }
            compact_metrics[sp] = {"n_exams": m.get("n_exams"), "macro": m.get("macro"), "per_label": per_label, "warnings": m.get("warnings") or []}
        exports = [e["format"] for e in self.exports(rec) if e.get("available")]
        return {
            "schema": "orthoscope-repro-package/1.0",
            "generated_at": utc_now(),
            "experiment": {
                "id": rec.get("id"),
                "name": rec.get("name"),
                "status": rec.get("status"),
                "created_at": rec.get("created_at"),
                "completed_at": rec.get("completed_at"),
                "tags": rec.get("tags") or [],
                "research_question": rec.get("research_question"),
                "seed": rec.get("seed"),
                "config_hash": rec.get("config_hash"),
            },
            "code": {**self._git_info(), "note": "Git revision of the checkout that built this package; run commands from the repository root."},
            "environment": rec.get("runtime") or {},
            "dataset": ds,
            "task": {"id": "knee_mri_multilabel", "target": "examination", "labels": list(LABELS)},
            "resolved_config": scrub(config_obj) if config_obj is not None else None,
            "evaluation": {
                "primary_split": summary.get("primary_split") or "test",
                "primary_split_note": summary.get("primary_split_note"),
                "n_eval_exams": summary.get("n_eval_exams"),
                "threshold_selection": "Validation split only (Youden's J); thresholds applied unchanged to the evaluation split.",
                "bootstrap": ((rec.get("config") or {}).get("eval") or {}).get("bootstrap"),
            },
            "metrics": compact_metrics,
            "model_card": {"model_id": model.get("id"), "version": model.get("version"), "included": bool(card_md), "markdown": card_md},
            "limitations": rec.get("limitations") or [],
            "license_credits": {"dataset_license": ds.get("license"), "dataset_source": ds.get("source"), "platform_license": "MIT"},
            "artifacts": {
                "figures": [f.get("id") for f in ((rec.get("artifacts") or {}).get("figures") or []) if isinstance(f, dict)],
                "exports_available": exports,
                "weights_included": False,
                "note": "Model weights are not part of the public package. Checkpoints stay in the research environment.",
            },
            "rerun": {
                "bootstrap_command": "python scripts/bootstrap_demo.py --profile quick",
                "train_command": "python -m research.train --config <resolved-config.yaml>",
                "note": "Local paths are removed from the resolved configuration. On a new machine run scripts/bootstrap_demo.py first (synthetic fixture), then the full suite python -m research.experiments.suite --suite configs/suites/attention_vs_pooling.yaml or a single run config.",
            },
            "reporting_checklist": {"document": "docs/reporting-checklist.md", "frameworks": ["CLAIM 2024", "TRIPOD+AI"], "note": "Reporting aids, not certifications."},
            "prohibited_uses": [
                "Medical diagnosis, clinical decision-making or treatment recommendations.",
                "Claims about real patient performance from synthetic-fixture results.",
            ],
        }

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
                writer.writerow({k: sanitize_csv_cell("" if r.get(k) is None else (str(r[k]).lower() if isinstance(r.get(k), bool) else r[k])) for k in cols})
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
