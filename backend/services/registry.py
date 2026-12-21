"""Anatomy explorer, dataset registry and task registry services.

Coverage is computed from real state at request time: installed dataset configs and
summaries, the model registry and the checked-in dataset registry. No coverage status
is hard-coded as "installed".
"""
from __future__ import annotations

from pathlib import Path

from backend.config import Settings
from backend.errors import APIError
from backend.services.datasets import DatasetService
from backend.services.models import ModelService
from research.anatomy import (
    ancestors_of,
    children_of,
    load_anatomy as _load_anatomy,
    structures_by_id,
    validate_registry as validate_anatomy,
)
from research.config import DISCLAIMER
from research.datasets_registry import (
    INTEGRATION_ADAPTER_READY,
    INTEGRATION_IDENTIFIED,
    integration_status_for,
    load_registry,
    validate_registry as validate_dataset_registry,
)
from research.tasks import load_tasks, model_compatibility

ANATOMY_NOTE = (
    "Anatomy entries describe structures for orientation. Coverage status is computed from the datasets "
    "and models installed in this deployment. A synthetic fixture counts as installed imaging for software "
    "testing only and is labelled as such. Absence of a status never implies clinical capability."
)

COVERAGE_SUMMARY = {
    "research_imaging": "Research imaging is installed locally for this structure.",
    "model_available": "Registered research models target this structure, but no installed dataset covers it yet.",
    "dataset_adapter_ready": "A dataset adapter is implemented in the codebase; the data is not installed.",
    "dataset_identified": "A public research dataset is listed in the registry; integration is pending.",
    "anatomy_reference_only": "Anatomy reference only: no dataset or model in OrthoScope covers this structure.",
}


class RegistryService:
    def __init__(self, settings: Settings, datasets: DatasetService, models: ModelService):
        self.settings = settings
        self.datasets = datasets
        self.models = models

    # ------------------------------------------------------------------ files
    def _config_file(self, name: str) -> Path | None:
        p = Path(self.settings.configs_dir) / name
        return p if p.exists() else None

    # ------------------------------------------------------------------ dataset registry
    def _cards_by_id(self) -> dict[str, dict]:
        return {c["id"]: c for c in self.datasets.list_cards()}

    def _registry_entries(self) -> list[dict]:
        doc = load_registry(self._config_file("dataset_registry.json"))
        cards = self._cards_by_id()
        out: list[dict] = []
        for raw in doc.get("datasets", []) or []:
            entry = dict(raw)
            installed_card = None
            for did in entry.get("dataset_ids") or []:
                card = cards.get(did)
                if card and card.get("status") == "available":
                    installed_card = card
                    break
            installed = installed_card is not None
            synthetic_fixture = bool(entry["id"] == "synthetic_mrnet" and installed and (installed_card or {}).get("synthetic"))
            examinations: int | None = None
            images: int | None = None
            count_unit = "image files (radiographs) or plane volumes (MRI)"
            if installed and installed_card is not None:
                examinations = int((installed_card.get("counts") or {}).get("total_exams") or 0)
                images = int((installed_card.get("integrity") or {}).get("files_ok") or 0)
                ent = self.datasets._scan(self.datasets.get_config(installed_card["id"]))  # cached scan
                summary = ent.get("summary") or {}
                if entry["id"] == "mura":
                    images = int(((summary.get("image_counts") or {}).get("total")) or images)
                    count_unit = "radiograph image files"
                else:
                    count_unit = "plane volumes (one array file per plane per exam)"
            status = integration_status_for(entry, installed, synthetic_fixture)
            entry.update(
                {
                    "installed": installed,
                    "examinations": examinations,
                    "images": images,
                    "count_unit": count_unit,
                    "source": "local" if installed else "none",
                    "synthetic_fixture": synthetic_fixture,
                    "integration_status": status,
                    "installed_dataset_config_id": installed_card["id"] if installed_card else None,
                    "access_note": self._access_note(entry, installed),
                }
            )
            out.append(entry)
        return out

    @staticmethod
    def _access_note(entry: dict, installed: bool) -> str:
        if installed:
            if entry["id"] == "synthetic_mrnet":
                return "Synthetic fixture present locally. No patient data. Publicly viewable, always labelled synthetic."
            return "Installed locally in the authorized research environment. Restricted: served only to authorized research access."
        if entry.get("adapter"):
            return "Adapter implemented; data not installed. Request access from the dataset owners and place the files at the configured path. Nothing is downloaded automatically."
        return "Dataset identified; integration pending. Verify the license and request access from the dataset owners."

    def dataset_registry(self) -> dict:
        return {
            "schema_version": 2,
            "note": (
                "Installed state and counts are computed from local datasets. 'reported_scale' numbers come from the "
                "dataset publications and are not installed counts. Nothing is downloaded automatically; verify "
                "licenses with the dataset owners before use."
            ),
            "datasets": self._registry_entries(),
        }

    # ------------------------------------------------------------------ tasks
    def tasks(self) -> dict:
        doc = load_tasks(self._config_file("tasks.json"))
        tasks = []
        for t in doc.get("tasks", []) or []:
            item = dict(t)
            item["adapter_implemented"] = bool(
                t.get("id") in ("multilabel_classification", "binary_classification")
            )
            tasks.append(item)
        return {
            "schema_version": 2,
            "note": doc.get("note", ""),
            "tasks": tasks,
        }

    # ------------------------------------------------------------------ anatomy
    def _public_example_cases(self, limit: int = 2) -> list[dict]:
        """Example cases from an installed public demonstration dataset, if one exists."""
        out: list[dict] = []
        try:
            cards = self.datasets.list_cards()
        except Exception:
            return out
        for card in cards:
            if card.get("status") != "available" or not card.get("public_demo"):
                continue
            try:
                index, cfg = self.datasets.get_index(card["id"])
            except Exception:
                continue
            if index is None or not hasattr(index, "splits"):
                continue
            label_names = list(getattr(index, "labels", []) or [])
            order = [s for s in ("test", "val", "train") if s in index.splits] + [s for s in index.splits if s not in ("test", "val", "train")]
            for split in order:
                for exam in index.splits.get(split, []):
                    labels = getattr(exam, "labels", None) or {}
                    pos = next((k for k in label_names if int(labels.get(k, 0)) == 1), None)
                    label = pos or (label_names[0] if label_names else None)
                    out.append(
                        {
                            "dataset_id": cfg["id"],
                            "case_id": f"{cfg['id']}:{split}:{exam.exam_id}",
                            "exam_id": exam.exam_id,
                            "split": split,
                            "label": label,
                            "synthetic": bool(cfg.get("synthetic")),
                        }
                    )
                    if len(out) >= limit:
                        return out
        return out

    def _anatomy_doc(self) -> dict:
        path = self._config_file("anatomy.json")
        doc = _load_anatomy(path)
        problems = validate_anatomy(doc)
        if problems:  # pragma: no cover - checked by tests
            raise APIError(500, "internal_error", "The anatomy registry is malformed.")
        return doc

    def anatomy(self) -> dict:
        doc = self._anatomy_doc()
        by_id = structures_by_id(doc)
        registry = self._registry_entries()
        reg_problems = validate_dataset_registry({"datasets": registry})
        if reg_problems:  # pragma: no cover - checked by tests
            raise APIError(500, "internal_error", "The dataset registry is malformed.")
        all_models = self.models.list_models()
        examples = self._public_example_cases(limit=2)
        structures: list[dict] = []
        for s in doc["structures"]:
            sid = str(s["id"])
            matched = [e for e in registry if sid in (e.get("anatomy_structures") or [])]
            tags = list(s.get("models") or [])
            matched_models = []
            for m in all_models:
                compat = model_compatibility(m.get("architecture"))
                entry = {
                    "model_id": m.get("model_id"),
                    "version": m.get("version"),
                    "run_id": m.get("run_id"),
                    "name": m.get("name"),
                    "architecture": m.get("architecture"),
                    "task_type": compat["task_type"],
                    "modality": compat["modality"],
                    "anatomy_region": compat["anatomy_region"],
                    "synthetic": bool((m.get("dataset") or {}).get("synthetic")),
                }
                if compat["anatomy_region"] not in tags:
                    continue
                matched_models.append(entry)
            installed = [e for e in matched if e["installed"]]
            adapter_ready = [e for e in matched if e["integration_status"] == INTEGRATION_ADAPTER_READY]
            if installed:
                status = "research_imaging"
                real = [e for e in installed if not e["synthetic_fixture"]]
                if real:
                    summary = "Installed research imaging: " + ", ".join(e["name"] for e in real) + "."
                else:
                    summary = "Installed synthetic fixture only (" + ", ".join(e["name"] for e in installed) + "); no patient data."
            elif matched_models:
                status = "model_available"
                summary = f"{len(matched_models)} registered research model(s) target this structure; no dataset covering it is installed yet."
            elif adapter_ready:
                status = "dataset_adapter_ready"
                summary = "Adapter implemented for " + ", ".join(e["name"] for e in adapter_ready) + "; data not installed."
            elif matched:
                status = "dataset_identified"
                summary = "Listed in the dataset registry (" + ", ".join(e["name"] for e in matched) + "); integration pending."
            else:
                status = "anatomy_reference_only"
                summary = COVERAGE_SUMMARY[status]
            children = children_of(doc, sid)
            parent = s.get("parent")
            related = ([parent] if parent else []) + [c for c in children if c != sid]
            # Example cases are only attached when installed imaging actually covers this structure.
            structure_examples = list(examples) if (installed and tags and examples) else []
            structures.append(
                {
                    "id": sid,
                    "name": s["name"],
                    "latin_name": s.get("latin_name"),
                    "kind": s["kind"],
                    "region": s["region"],
                    "parent": parent,
                    "aliases": list(s.get("aliases") or []),
                    "laterality": s.get("laterality"),
                    "description": s.get("description", ""),
                    "coverage": {
                        "status": status,
                        "label": self._status_label(doc, status),
                        "summary": summary,
                    },
                    "datasets": [
                        {
                            "dataset_id": e["id"],
                            "name": e["name"],
                            "modality": e["modality"],
                            "task_types": list(e.get("task_types") or []),
                            "integration_status": e["integration_status"],
                            "installed": e["installed"],
                            "synthetic_fixture": e["synthetic_fixture"],
                        }
                        for e in matched
                    ],
                    "models": matched_models,
                    "example_cases": structure_examples,
                    "related": related,
                    "scientific_background": " ".join(x for x in (s.get("description", ""), s.get("background", "")) if x).strip(),
                    "limitations": s.get("limitations") or (
                        "No dataset or model in this deployment covers this structure. The entry is for anatomical orientation."
                        if status == "anatomy_reference_only"
                        else ""
                    ),
                }
            )
        stats = {
            "structures": len(structures),
            "regions": len(doc.get("regions", [])),
            "with_research_imaging": sum(1 for x in structures if x["coverage"]["status"] == "research_imaging"),
            "with_models": sum(1 for x in structures if x["models"]),
            "with_adapter": sum(1 for x in structures if x["coverage"]["status"] == "dataset_adapter_ready"),
        }
        return {
            "disclaimer": doc.get("disclaimer") or DISCLAIMER,
            "note": ANATOMY_NOTE,
            "generated_at": self._now(),
            "schema_version": 2,
            "coverage_statuses": doc.get("coverage_statuses", []),
            "regions": doc.get("regions", []),
            "structures": structures,
            "stats": stats,
        }

    @staticmethod
    def _status_label(doc: dict, status: str) -> str:
        for st in doc.get("coverage_statuses", []):
            if st.get("id") == status:
                return str(st.get("label", status))
        return status

    @staticmethod
    def _now() -> str:
        from research.utils import utc_now

        return utc_now()

    def anatomy_structure(self, structure_id: str) -> dict:
        payload = self.anatomy()
        for s in payload["structures"]:
            if s["id"] == structure_id:
                detail = dict(s)
                detail["children"] = children_of(self._anatomy_doc(), structure_id)
                detail["ancestors"] = ancestors_of(self._anatomy_doc(), structure_id)
                detail["schema_version"] = 2
                return detail
        raise APIError(404, "not_found", f"Anatomical structure '{structure_id}' was not found.")
