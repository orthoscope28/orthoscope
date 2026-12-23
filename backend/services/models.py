"""Registered models, model cards and precomputed Grad-CAM explanations."""
from __future__ import annotations

import base64
import copy
from pathlib import Path

import numpy as np

from backend.config import Settings
from backend.errors import APIError
from research.config import LABELS, PLANE_DISPLAY, PLANES, SPLIT_ALIASES
from research.explainability.alignment import (
    ALIGNMENT_SCHEMA,
    build_manifest,
    build_model_input,
    expected_indices_for,
    load_raw_plane,
    map_digest,
    sha256_file,
    verify_alignment_manifest,
)
from research.explainability.gradcam import EXPLAIN_DISCLAIMER, load_explanation_arrays
from research.model_card import build_model_card
from research.tasks import model_compatibility
from research.utils import read_json

PLANE_ORDER = {p: i for i, p in enumerate(PLANES)}


def _version_num(v: str | None) -> int:
    try:
        return int(str(v or "v0").lstrip("v") or 0)
    except ValueError:
        return 0


class ModelService:
    def __init__(self, settings: Settings, datasets=None):
        self.settings = settings
        self._datasets = datasets
        self._alignment_cache: dict[tuple[str, str], dict] = {}
        self._input_cache: dict[tuple, dict] = {}
        self._dataset_lookup_cache: dict[str, tuple[dict | None, object | None]] = {}
        self._raw_meta_cache: dict[str, tuple[list[int], str]] = {}

    # ------------------------------------------------------------------ storage
    def _models_dir(self) -> Path:
        return Path(self.settings.models_dir)

    def _experiments_dir(self) -> Path:
        return Path(self.settings.experiments_dir)

    def _registry(self) -> list[dict]:
        path = self._models_dir() / "registry.json"
        if not path.exists():
            return []
        try:
            doc = read_json(path)
            models = doc.get("models", []) if isinstance(doc, dict) else []
            return [m for m in models if isinstance(m, dict) and m.get("model_id")]
        except Exception:
            return []

    def _run(self, run_id: str | None) -> dict | None:
        if not run_id:
            return None
        p = self._experiments_dir() / str(run_id) / "run.json"
        if not p.exists():
            return None
        try:
            return read_json(p)
        except Exception:
            return None

    def _gallery(self, entry: dict) -> dict | None:
        p = self._experiments_dir() / str(entry.get("run_id")) / "explainability" / "index.json"
        if not p.exists():
            return None
        try:
            return read_json(p)
        except Exception:
            return None

    def _is_public_demo(self, entry: dict) -> bool:
        run = self._run(entry.get("run_id"))
        if run is not None:
            return bool((run.get("dataset") or {}).get("public_demo"))
        return bool((entry.get("dataset") or {}).get("synthetic"))

    def _has_explanations(self, entry: dict) -> bool:
        gallery = self._gallery(entry)
        return bool(gallery and gallery.get("entries"))

    # ------------------------------------------------------------------ listing
    def _info(self, entry: dict) -> dict:
        compat = model_compatibility(entry.get("architecture"))
        return {
            **compat,
            "model_id": entry.get("model_id"),
            "version": entry.get("version"),
            "run_id": entry.get("run_id"),
            "name": entry.get("name"),
            "architecture": entry.get("architecture"),
            "family": entry.get("family"),
            "params": entry.get("params"),
            "aggregation": entry.get("aggregation"),
            "fusion": entry.get("fusion"),
            "planes": entry.get("planes") or [],
            "input_size": entry.get("input_size"),
            "seed": entry.get("seed"),
            "dataset": entry.get("dataset") or {},
            "status": entry.get("status", "trained"),
            "trained_at": entry.get("trained_at"),
            "checkpoint": entry.get("checkpoint"),
            "checkpoint_sha256": entry.get("checkpoint_sha256"),
            "checkpoint_size_mb": entry.get("checkpoint_size_mb"),
            "metrics_summary": entry.get("metrics_summary") or {},
            "research_question": entry.get("research_question", ""),
            "tags": entry.get("tags") or [],
            "version_history": entry.get("version_history")
            or [{"version": entry.get("version"), "run_id": entry.get("run_id"), "trained_at": entry.get("trained_at"), "seed": entry.get("seed")}],
            "has_explanations": self._has_explanations(entry),
            "restricted": not self._is_public_demo(entry),
        }

    def list_models(self) -> list[dict]:
        entries = sorted(self._registry(), key=lambda m: (str(m.get("model_id")), -_version_num(m.get("version"))))
        return [self._info(m) for m in entries]

    def get(self, model_id: str, version: str | None = None) -> dict:
        entries = [m for m in self._registry() if m.get("model_id") == model_id]
        if not entries:
            raise APIError(404, "not_found", f"Model '{model_id}' was not found.")
        if version:
            for m in entries:
                if m.get("version") == version:
                    return m
            raise APIError(404, "not_found", f"Model '{model_id}' version '{version}' was not found.")
        return sorted(entries, key=lambda m: _version_num(m.get("version")))[-1]

    # ------------------------------------------------------------------ card
    def card(self, model_id: str, version: str | None = None) -> dict:
        entry = self.get(model_id, version)
        run = self._run(entry.get("run_id"))
        card_path = self._models_dir() / str(entry["model_id"]) / str(entry["version"]) / "MODEL_CARD.md"
        markdown = card_path.read_text(encoding="utf-8") if card_path.exists() else ""
        if run is not None:
            structured = build_model_card(run, version=entry["version"])["structured"]
        else:
            structured = {
                "model_id": entry["model_id"],
                "version": entry["version"],
                "run_id": entry.get("run_id"),
                "name": entry.get("name"),
                "purpose": "Research classifier. Not a medical device.",
                "research_question": entry.get("research_question", ""),
                "architecture": {
                    "architecture": entry.get("architecture"),
                    "family": entry.get("family"),
                    "params": entry.get("params"),
                    "planes": entry.get("planes"),
                    "aggregation": entry.get("aggregation"),
                    "fusion": entry.get("fusion"),
                    "input_size": entry.get("input_size"),
                },
                "training_data": {
                    "dataset_id": (entry.get("dataset") or {}).get("id"),
                    "version": (entry.get("dataset") or {}).get("version"),
                    "synthetic": (entry.get("dataset") or {}).get("synthetic"),
                },
                "performance": {},
                "robustness": {},
                "intended_use": ["Education and methods research on medical image classification."],
                "prohibited_uses": ["Clinical diagnosis, triage, treatment planning or processing personal patient scans."],
                "limitations": ["Model card was built from registry metadata only; the training record was not found."],
                "uncertainty": {},
                "explainability": {"available": self._has_explanations(entry)},
                "external_validation": {"performed": False, "note": "No external validation has been performed."},
                "version_history": entry.get("version_history") or [],
                "citations": [],
                "disclaimer": "For research and educational purposes only. Not for medical diagnosis or treatment decisions.",
                "ai_disclosure": "",
                "generated_at": None,
            }
        return {
            **structured,
            "model_id": entry["model_id"],
            "version": entry["version"],
            "run_id": entry.get("run_id"),
            "name": entry.get("name"),
            "has_explanations": self._has_explanations(entry),
            "markdown": markdown,
        }

    # ------------------------------------------------------------------ alignment
    def _datasets_service(self):
        if self._datasets is None:
            from backend.services.datasets import DatasetService

            self._datasets = DatasetService(self.settings)
        return self._datasets

    def _derived_manifest_path(self, run_id: str) -> Path:
        return self._experiments_dir() / "explanation_inputs" / "v1" / str(run_id) / "index.json"

    def _derived_manifest(self, run_id: str, explain_id: str) -> dict | None:
        p = self._derived_manifest_path(run_id)
        if not p.is_file():
            return None
        try:
            doc = read_json(p)
        except Exception:
            return None
        if not isinstance(doc, dict) or doc.get("schema") != ALIGNMENT_SCHEMA:
            return None
        for item in doc.get("entries") or []:
            if isinstance(item, dict) and item.get("explain_id") == explain_id and isinstance(item.get("manifest"), dict):
                return item["manifest"]
        return None

    def _resolve_case_source(self, run: dict, case_id: str | None, plane: str, research_access: bool) -> tuple[dict | None, str]:
        parts = str(case_id or "").split(":")
        if len(parts) < 3:
            return None, "case id is not valid"
        ds_id, split_raw, exam_id = parts[0], parts[1], ":".join(parts[2:])
        datasets = self._datasets_service()
        if ds_id in self._dataset_lookup_cache:
            cfg, index = self._dataset_lookup_cache[ds_id]
        else:
            cfg = datasets.get_config(ds_id)
            index = None
            if cfg is not None:
                try:
                    index, cfg = datasets.get_index(ds_id)
                except Exception:
                    index = None
            self._dataset_lookup_cache[ds_id] = (cfg, index)
        if cfg is None:
            return None, f"dataset '{ds_id}' is not configured"
        ds_run = run.get("dataset") or {}
        if str(ds_run.get("id") or "") != ds_id:
            return None, "dataset id does not match the model run"
        if str(ds_run.get("version") or "") != str(cfg.get("version") or ""):
            return None, "dataset version does not match the model run"
        if not cfg.get("public_demo") and not research_access:
            raise APIError(
                403,
                "research_access_required",
                f"Dataset '{ds_id}' is a restricted research dataset and requires the authorized research environment or a research token.",
            )
        if index is None:
            return None, "dataset is not available"
        split = SPLIT_ALIASES.get(str(split_raw).lower(), str(split_raw).lower())
        if split not in (getattr(index, "splits", {}) or {}):
            return None, f"split '{split}' is not in the dataset index"
        exam = None
        found_id = exam_id
        for cand in index.splits.get(split, []) or []:
            eid = str(getattr(cand, "exam_id", None) or getattr(cand, "study_id", "") or "")
            if eid == exam_id or str(getattr(cand, "study_id", "")) == exam_id:
                exam = cand
                found_id = eid
                break
        if exam is None:
            return None, f"exam '{exam_id}' is not in split '{split}'"
        model_planes = list((run.get("model") or {}).get("planes") or ((run.get("config") or {}).get("model") or {}).get("planes") or [])
        if model_planes and plane not in model_planes:
            return None, f"plane '{plane}' is not used by this model"
        pf = (getattr(exam, "planes", {}) or {}).get(plane)
        if pf is None or not getattr(pf, "usable", False) or not getattr(pf, "path", None):
            return None, f"plane '{plane}' is not available for this source case"
        raw_path = Path(pf.path)
        if not raw_path.is_file():
            return None, "raw source file is missing"
        return {
            "cfg": cfg, "index": index, "split": split, "exam": exam,
            "raw_path": raw_path, "exam_id": found_id,
        }, "ok"

    def _alignment(self, entry: dict, meta: dict, research_access: bool = False) -> dict:
        run_id = str(entry.get("run_id") or "")
        explain_id = str(meta.get("explain_id") or "")
        cache_key = (run_id, explain_id)
        if cache_key in self._alignment_cache:
            return self._alignment_cache[cache_key]
        result: dict = {"verified": False, "reason": "alignment has not been checked", "manifest": None, "source": None, "heatmaps": None}
        run = self._run(run_id)
        if run is None:
            result["reason"] = "training run record was not found"
            self._alignment_cache[cache_key] = result
            return result
        plane = str(meta.get("plane") or "").lower()
        source, reason = self._resolve_case_source(run, meta.get("case_id"), plane, research_access=True)
        if source is None:
            result["reason"] = reason
            self._alignment_cache[cache_key] = result
            return result
        exp_dir = self._experiments_dir() / run_id
        npz_name = str(meta.get("heatmap_file") or f"{explain_id}.npz")
        npz_path = exp_dir / "explainability" / Path(npz_name).name
        if not npz_path.is_file():
            result["reason"] = "stored heatmap file is missing"
            self._alignment_cache[cache_key] = result
            return result
        try:
            with np.load(npz_path) as data:
                if "heatmaps" not in data.files:
                    result["reason"] = "stored explanation has no heatmaps"
                    self._alignment_cache[cache_key] = result
                    return result
                heat = np.ascontiguousarray(data["heatmaps"].astype(np.uint8))
        except Exception:
            result["reason"] = "stored heatmap file could not be read"
            self._alignment_cache[cache_key] = result
            return result
        try:
            raw_key = str(source["raw_path"])
            if raw_key in self._raw_meta_cache:
                raw_shape, raw_digest = self._raw_meta_cache[raw_key]
            else:
                raw_shape = [int(x) for x in np.load(source["raw_path"], mmap_mode="r").shape]
                raw_digest = sha256_file(source["raw_path"])
                self._raw_meta_cache[raw_key] = (raw_shape, raw_digest)
            indices, transform, transform_digest = expected_indices_for(raw_shape[0], run)
            model = run.get("model") or {}
            computed = build_manifest(
                dataset_id=str((run.get("dataset") or {}).get("id") or ""),
                dataset_version=str((run.get("dataset") or {}).get("version") or ""),
                source_digest=raw_digest,
                case_id=str(meta.get("case_id") or ""),
                exam_id=str(meta.get("exam_id") or source["exam_id"]),
                split=source["split"],
                plane=plane,
                raw_shape=raw_shape,
                retained_indices=indices,
                transform=transform,
                transform_digest=transform_digest,
                input_shape=[len(indices), int(transform["input_size"]), int(transform["input_size"])],
                run_id=run_id,
                model_id=str(model.get("id") or entry.get("model_id") or ""),
                model_version=str(model.get("version") or entry.get("version") or ""),
                label=meta.get("label"),
                map_id=explain_id,
                map_shape=[int(x) for x in heat.shape],
                map_sha256=map_digest(heat),
            )
        except Exception as exc:
            result["reason"] = f"alignment inputs could not be resolved: {type(exc).__name__}"
            self._alignment_cache[cache_key] = result
            return result
        derived = self._derived_manifest(run_id, explain_id)
        candidate = derived if derived is not None else computed
        ok, why = verify_alignment_manifest(
            candidate,
            meta=meta,
            run=run,
            run_id=run_id,
            raw_path=source["raw_path"],
            heatmaps_shape=tuple(int(x) for x in heat.shape),
            map_sha256=map_digest(heat),
            raw_shape=raw_shape,
            source_digest=raw_digest,
        )
        if ok:
            manifest = copy.deepcopy(candidate)
            manifest["verification"] = {"verified": True, "reason": "verified"}
            result = {"verified": True, "reason": "verified", "manifest": manifest, "source": source, "heatmaps": heat, "run": run}
        else:
            result = {"verified": False, "reason": why, "manifest": None, "source": source, "heatmaps": None, "run": run}
        self._alignment_cache[cache_key] = result
        return result

    @staticmethod
    def _encode_stack(stack: np.ndarray) -> dict:
        arr = np.clip(np.asarray(stack, dtype=np.float32), 0.0, 1.0)
        quant = np.clip(np.rint(arr.astype(np.float64) * 65535.0), 0.0, 65535.0).astype("<u2")
        return {
            "n_slices": int(arr.shape[0]),
            "shape": [int(x) for x in arr.shape],
            "encoding": "uint16-le-base64",
            "scale": {"min": 0.0, "max": 1.0, "data_min": 0.0, "data_max": 1.0, "bits": 16},
            "data": base64.b64encode(np.ascontiguousarray(quant).tobytes()).decode("ascii"),
            "intensity": {
                "min": round(float(arr.min()), 5), "max": round(float(arr.max()), 5),
                "mean": round(float(arr.mean()), 5), "std": round(float(arr.std()), 5),
            },
        }

    def _model_input_payload(self, entry: dict, run: dict, source: dict, built: dict, manifest: dict, *, explain_id: str | None = None, label: str | None = None, map_shape: list[int] | None = None) -> dict:
        stack = built["stack"]
        encoded = self._encode_stack(stack)
        cfg = source["cfg"]
        exam = source["exam"]
        pre = {
            "intensity": manifest["transform"]["intensity"],
            "percentile": manifest["transform"]["percentile"],
            "max_slices": manifest["transform"]["max_slices"],
            "input_size": manifest["transform"]["input_size"],
            "applied_input_size": int(manifest["input_shape"][1]),
            "retained_indices": manifest["original_retained_indices"],
            "source_slices": manifest["raw_shape"][0],
            "model_specific": True,
            "training_augmentation": False,
            "description": (
                "Run-specific evaluation transform for " + str(entry.get("model_id")) + " " + str(entry.get("version")) + ": "
                f"{manifest['transform']['intensity']} intensity normalization (percentiles {manifest['transform']['percentile'][0]}-{manifest['transform']['percentile'][1]}), "
                f"even slice subsampling to at most {manifest['transform']['max_slices']} slices, bilinear resize to "
                f"{manifest['transform']['input_size']}×{manifest['transform']['input_size']}. Training augmentation is off. "
                "This stack is the exact input used for the stored explanation map."
            ),
        }
        return {
            "case_id": manifest["case_key"],
            "exam_id": source["exam_id"],
            "dataset_id": cfg["id"],
            "split": source["split"],
            "plane": manifest["plane"],
            "plane_display": PLANE_DISPLAY.get(manifest["plane"], manifest["plane"].title()),
            "view": "model",
            "model_id": entry["model_id"],
            "version": entry["version"],
            "run_id": entry.get("run_id"),
            "explain_id": explain_id,
            "label": label,
            "n_slices": encoded["n_slices"],
            "shape": encoded["shape"],
            "dtype": "float32",
            "encoding": encoded["encoding"],
            "scale": encoded["scale"],
            "data": encoded["data"],
            "intensity": encoded["intensity"],
            "retained_indices": manifest["original_retained_indices"],
            "source_slices": manifest["raw_shape"][0],
            "plane_available": True,
            "planes_available": list(getattr(exam, "available_planes", []) or []),
            "missing_planes": list(getattr(exam, "missing_planes", []) or []),
            "labels": getattr(exam, "labels", None),
            "synthetic": bool(cfg.get("synthetic")),
            "public_demo": bool(cfg.get("public_demo")),
            "preprocessing": pre,
            "verified": True,
            "model_input": {
                "verified": True,
                "manifest": manifest,
                "retained_indices": manifest["original_retained_indices"],
                "source_slices": manifest["raw_shape"][0],
                "input_shape": manifest["input_shape"],
                "map_shape": map_shape,
            },
            "note": "Exact run-specific model input. Original and model-input views are linked by the retained source indices in the alignment manifest.",
        }

    # ------------------------------------------------------------------ explanations
    def _require_gallery_access(self, entry: dict, research_access: bool) -> None:
        if not self._is_public_demo(entry) and not research_access:
            raise APIError(
                403,
                "research_access_required",
                f"Explanations for model '{entry['model_id']}' come from a restricted dataset. Access requires the authorized local research environment or a research token.",
            )

    def _entry_urls(self, entry: dict, explain_id: str, verified: bool = False) -> dict:
        base = f"/api/models/{entry['model_id']}/explanations/{explain_id}"
        ver = entry["version"]
        if not verified:
            return {"overlay_png_url": None, "overlay_svg_url": None, "heatmap_url": None}
        return {
            "overlay_png_url": f"{base}/figure?format=png&version={ver}",
            "overlay_svg_url": f"{base}/figure?format=svg&version={ver}",
            "heatmap_url": f"{base}/overlay?version={ver}",
            "input_url": f"{base}/input?version={ver}",
        }

    def explanations(
        self,
        model_id: str,
        *,
        version: str | None = None,
        split: str | None = None,
        label: str | None = None,
        case_id: str | None = None,
        plane: str | None = None,
        exam_id: str | None = None,
        research_access: bool = False,
    ) -> dict:
        entry = self.get(model_id, version)
        self._require_gallery_access(entry, research_access)
        gallery = self._gallery(entry)
        if not gallery:
            raise APIError(404, "not_found", f"No explanation gallery is available for model '{model_id}' {entry['version']}.")
        all_entries = [e for e in (gallery.get("entries") or []) if isinstance(e, dict)]
        filtered = all_entries
        if split:
            filtered = [e for e in filtered if e.get("split") == split]
        if label:
            filtered = [e for e in filtered if e.get("label") == label]
        if case_id:
            filtered = [e for e in filtered if e.get("case_id") == case_id]
        if plane:
            filtered = [e for e in filtered if e.get("plane") == str(plane).lower()]
        if exam_id:
            filtered = [e for e in filtered if str(e.get("exam_id")) == str(exam_id)]
        checked_all: list[dict] = []
        for e in all_entries:
            al = self._alignment(entry, e, research_access=research_access)
            ok = bool(al["verified"])
            checked_all.append(
                {
                    **e,
                    **self._entry_urls(entry, str(e.get("explain_id")), ok),
                    "verified": ok,
                    "overlay_available": ok,
                    "alignment_reason": al["reason"],
                    "alignment": al["manifest"],
                }
            )

        def _matches(e: dict) -> bool:
            if split and e.get("split") != split:
                return False
            if label and e.get("label") != label:
                return False
            if case_id and e.get("case_id") != case_id:
                return False
            if plane and e.get("plane") != str(plane).lower():
                return False
            if exam_id and str(e.get("exam_id")) != str(exam_id):
                return False
            return True

        # Unverifiable entries stay listed with their reason, but advertise no overlay, map or Figure link.
        out_entries = [e for e in checked_all if _matches(e)]
        verified_all = [e for e in checked_all if e["verified"]]
        avail_labels = [l for l in LABELS if any(e.get("label") == l for e in verified_all)]
        avail_planes = sorted({str(e.get("plane")) for e in verified_all if e.get("plane")}, key=lambda p: PLANE_ORDER.get(p, 99))
        seen: set[tuple] = set()
        avail_cases: list[dict] = []
        for e in verified_all:
            key = (e.get("case_id"), e.get("label"), e.get("plane"))
            if key in seen:
                continue
            seen.add(key)
            avail_cases.append(
                {
                    "case_id": e.get("case_id"),
                    "exam_id": e.get("exam_id"),
                    "label": e.get("label"),
                    "outcome": e.get("outcome"),
                    "prob": e.get("prob"),
                    "threshold": e.get("threshold"),
                    "plane": e.get("plane"),
                    "explain_id": e.get("explain_id"),
                }
            )
        return {
            "model_id": entry["model_id"],
            "version": entry["version"],
            "run_id": entry.get("run_id"),
            "split": gallery.get("split"),
            "disclaimer": gallery.get("disclaimer") or EXPLAIN_DISCLAIMER,
            "method_notes": gallery.get("method_notes", ""),
            "generated_at": gallery.get("generated_at"),
            "total": len(out_entries),
            "verified_total": len(verified_all),
            "unverified_total": len(checked_all) - len(verified_all),
            "gallery_total": len(all_entries),
            "available_labels": avail_labels,
            "available_planes": avail_planes,
            "available_cases": avail_cases,
            "entries": out_entries,
        }

    def _find_explanation(self, entry: dict, explain_id: str) -> dict:
        gallery = self._gallery(entry)
        if not gallery:
            raise APIError(404, "not_found", f"No explanation gallery is available for model '{entry['model_id']}' {entry['version']}.")
        for e in gallery.get("entries") or []:
            if e.get("explain_id") == explain_id:
                return e
        raise APIError(404, "not_found", f"Explanation '{explain_id}' was not found for model '{entry['model_id']}' {entry['version']}.")

    def explanation_overlay(self, model_id: str, explain_id: str, version: str | None = None, research_access: bool = False) -> dict:
        entry = self.get(model_id, version)
        self._require_gallery_access(entry, research_access)
        meta = self._find_explanation(entry, explain_id)
        al = self._alignment(entry, meta, research_access=research_access)
        if not al["verified"] or al["manifest"] is None:
            raise APIError(
                409,
                "overlay_alignment_failed",
                f"Overlay suppressed because the image, transform and map could not be verified together: {al['reason']}.",
                {"reason": al["reason"], "explain_id": explain_id, "verified": False},
            )
        heat = al.get("heatmaps")
        if heat is None:
            exp_dir = self._experiments_dir() / str(entry.get("run_id"))
            arrays = load_explanation_arrays(exp_dir, explain_id)
            if arrays is None or "heatmaps" not in arrays:
                raise APIError(404, "not_found", f"Stored heatmaps for explanation '{explain_id}' were not found.")
            heat = np.ascontiguousarray(arrays["heatmaps"].astype(np.uint8))
        manifest = al["manifest"]
        expected = tuple(int(x) for x in manifest["input_shape"])
        if tuple(int(x) for x in heat.shape) != expected:
            raise APIError(409, "overlay_alignment_failed", "Overlay suppressed because the map shape changed after verification.", {"verified": False})
        encoded = base64.b64encode(heat.tobytes()).decode("ascii")
        return {
            "explain_id": explain_id,
            "model_id": entry["model_id"],
            "version": entry["version"],
            "run_id": entry.get("run_id"),
            "exam_id": meta.get("exam_id"),
            "case_id": meta.get("case_id"),
            "split": meta.get("split"),
            "label": meta.get("label"),
            "plane": meta.get("plane"),
            "outcome": meta.get("outcome"),
            "prob": meta.get("prob"),
            "threshold": meta.get("threshold"),
            "method": meta.get("method"),
            "influence_source": meta.get("influence_source"),
            "target_slice": meta.get("target_slice"),
            "n_slices": int(heat.shape[0]),
            "input_shape": list(heat.shape[1:]) if len(heat.shape) == 3 else meta.get("input_shape"),
            "shape": [int(x) for x in heat.shape],
            "encoding": "uint8-base64",
            "heatmaps": encoded,
            "slice_influence": meta.get("slice_influence") or [],
            "verified": True,
            "alignment": manifest,
            "input_url": f"/api/models/{entry['model_id']}/explanations/{explain_id}/input?version={entry['version']}",
            "disclaimer": EXPLAIN_DISCLAIMER,
        }

    def explanation_input(self, model_id: str, explain_id: str, version: str | None = None, research_access: bool = False) -> dict:
        """Exact model-input stack paired with one verified explanation map."""
        entry = self.get(model_id, version)
        self._require_gallery_access(entry, research_access)
        meta = self._find_explanation(entry, explain_id)
        al = self._alignment(entry, meta, research_access=research_access)
        if not al["verified"] or al["manifest"] is None or al.get("run") is None or al.get("source") is None:
            raise APIError(409, "overlay_alignment_failed", f"Model input unavailable because alignment is not verified: {al['reason']}.", {"verified": False, "reason": al["reason"]})
        run = al["run"]
        source = al["source"]
        manifest = al["manifest"]
        built = build_model_input(source["raw_path"], run)
        if [int(x) for x in built["input_shape"]] != [int(x) for x in manifest["input_shape"]] or built["retained_indices"] != manifest["original_retained_indices"]:
            raise APIError(409, "overlay_alignment_failed", "Model input changed after verification.", {"verified": False})
        return self._model_input_payload(entry, run, source, built, manifest, explain_id=explain_id, label=meta.get("label"), map_shape=manifest.get("map_shape"))

    def model_input(self, model_id: str, case_id: str, plane: str, version: str | None = None, research_access: bool = False) -> dict:
        """Exact run-specific model input for a case and plane, without needing an explanation map."""
        entry = self.get(model_id, version)
        self._require_gallery_access(entry, research_access)
        run = self._run(entry.get("run_id"))
        if run is None:
            raise APIError(404, "not_found", f"Training run record for model '{model_id}' {entry['version']} was not found.")
        plane = str(plane or "").lower()
        if plane not in PLANES:
            raise APIError(400, "validation_error", f"Plane '{plane}' is not supported.", {"allowed": list(PLANES)})
        source, reason = self._resolve_case_source(run, case_id, plane, research_access)
        if source is None:
            raise APIError(404, "not_found", f"Model input is unavailable for this case and plane: {reason}.")
        built = build_model_input(source["raw_path"], run)
        manifest = build_manifest(
            dataset_id=str((run.get("dataset") or {}).get("id") or ""),
            dataset_version=str((run.get("dataset") or {}).get("version") or ""),
            source_digest=built["source_digest"],
            case_id=str(case_id),
            exam_id=str(source["exam_id"]),
            split=source["split"],
            plane=plane,
            raw_shape=built["raw_shape"],
            retained_indices=built["retained_indices"],
            transform=built["transform"],
            transform_digest=built["transform_digest"],
            input_shape=built["input_shape"],
            run_id=str(entry.get("run_id") or ""),
            model_id=str(entry["model_id"]),
            model_version=str(entry["version"]),
            label=None,
            map_id=None,
            map_shape=None,
            map_sha256=None,
        )
        manifest["verification"] = {"verified": True, "reason": "run-specific evaluation transform verified"}
        return self._model_input_payload(entry, run, source, built, manifest)

    def explanation_figure(self, model_id: str, explain_id: str, fmt: str = "png", version: str | None = None, research_access: bool = False) -> tuple[Path, str]:
        entry = self.get(model_id, version)
        self._require_gallery_access(entry, research_access)
        meta = self._find_explanation(entry, explain_id)
        al = self._alignment(entry, meta, research_access=research_access)
        if not al["verified"]:
            raise APIError(409, "overlay_alignment_failed", f"Figure suppressed because alignment is not verified: {al['reason']}.", {"verified": False})
        fmt = (fmt or "png").lower()
        if fmt not in ("png", "svg"):
            raise APIError(400, "validation_error", "Parameter 'format' must be 'png' or 'svg'.", {"allowed": ["png", "svg"]})
        filename = meta.get("overlay_png" if fmt == "png" else "overlay_svg")
        if not filename:
            raise APIError(404, "not_found", f"Figure for explanation '{explain_id}' was not found.")
        base = (self._experiments_dir() / str(entry.get("run_id")) / "explainability").resolve()
        path = (base / str(filename)).resolve()
        if base not in path.parents or not path.is_file():
            raise APIError(404, "not_found", f"Figure for explanation '{explain_id}' was not found.")
        return path, ("image/png" if fmt == "png" else "image/svg+xml")
