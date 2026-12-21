"""Registered models, model cards and precomputed Grad-CAM explanations."""
from __future__ import annotations

import base64
import copy
from pathlib import Path

import numpy as np

from backend.config import Settings
from backend.errors import APIError
from research.config import LABELS, PLANES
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
    def __init__(self, settings: Settings):
        self.settings = settings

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

    # ------------------------------------------------------------------ explanations
    def _require_gallery_access(self, entry: dict, research_access: bool) -> None:
        if not self._is_public_demo(entry) and not research_access:
            raise APIError(
                403,
                "research_access_required",
                f"Explanations for model '{entry['model_id']}' come from a restricted dataset. Access requires the authorized local research environment or a research token.",
            )

    def _entry_urls(self, entry: dict, explain_id: str) -> dict:
        base = f"/api/models/{entry['model_id']}/explanations/{explain_id}"
        ver = entry["version"]
        return {
            "overlay_png_url": f"{base}/figure?format=png&version={ver}",
            "overlay_svg_url": f"{base}/figure?format=svg&version={ver}",
            "heatmap_url": f"{base}/overlay?version={ver}",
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
        out_entries = [{**e, **self._entry_urls(entry, str(e.get("explain_id")))} for e in filtered]
        avail_labels = [l for l in LABELS if any(e.get("label") == l for e in all_entries)]
        avail_planes = sorted({str(e.get("plane")) for e in all_entries if e.get("plane")}, key=lambda p: PLANE_ORDER.get(p, 99))
        seen: set[tuple] = set()
        avail_cases: list[dict] = []
        for e in all_entries:
            key = (e.get("case_id"), e.get("label"))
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
        exp_dir = self._experiments_dir() / str(entry.get("run_id"))
        arrays = load_explanation_arrays(exp_dir, explain_id)
        if arrays is None or "heatmaps" not in arrays:
            raise APIError(404, "not_found", f"Stored heatmaps for explanation '{explain_id}' were not found.")
        heat = np.ascontiguousarray(arrays["heatmaps"].astype(np.uint8))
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
            "disclaimer": EXPLAIN_DISCLAIMER,
        }

    def explanation_figure(self, model_id: str, explain_id: str, fmt: str = "png", version: str | None = None, research_access: bool = False) -> tuple[Path, str]:
        entry = self.get(model_id, version)
        self._require_gallery_access(entry, research_access)
        meta = self._find_explanation(entry, explain_id)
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
