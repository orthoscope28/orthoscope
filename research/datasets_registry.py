"""Machine-readable dataset registry (``configs/dataset_registry.json``).

The registry describes research datasets that are relevant to musculoskeletal imaging
research: who made them, where they live, how they may be used and which anatomical
structures they cover. It never downloads data and never accepts agreements.
Installed state and counts are computed at request time from local datasets.
"""
from __future__ import annotations

import json
from pathlib import Path

from research.config import CONFIGS_DIR

REGISTRY_PATH = CONFIGS_DIR / "dataset_registry.json"

INTEGRATION_INSTALLED = "installed"
INTEGRATION_INSTALLED_SYNTHETIC = "installed_synthetic_fixture"
INTEGRATION_ADAPTER_READY = "adapter_implemented_data_not_installed"
INTEGRATION_IDENTIFIED = "identified_integration_pending"

REQUIRED_FIELDS = [
    "id", "name", "version", "authors", "url", "modality", "task_types", "anatomy_regions",
    "anatomy_structures", "anatomy_labels", "annotation_definition", "provenance", "license",
    "redistribution_restrictions", "public_demo_eligible", "known_limitations", "adapter",
]


def load_registry(path: str | Path | None = None) -> dict:
    p = Path(path) if path else REGISTRY_PATH
    if not p.exists():
        return {"schema_version": 2, "datasets": [], "note": "Dataset registry file not found."}
    return json.loads(p.read_text(encoding="utf-8"))


def validate_registry(doc: dict) -> list[str]:
    problems: list[str] = []
    seen: set[str] = set()
    for entry in doc.get("datasets", []):
        did = entry.get("id")
        if not did:
            problems.append("entry without id")
            continue
        if did in seen:
            problems.append(f"duplicate dataset id {did}")
        seen.add(did)
        for field in REQUIRED_FIELDS:
            if field not in entry:
                problems.append(f"{did}: missing field {field}")
        if not isinstance(entry.get("authors"), list) or not entry.get("authors"):
            problems.append(f"{did}: authors must be a non-empty list")
        lic = entry.get("license")
        if not isinstance(lic, dict):
            problems.append(f"{did}: license must be an object")
        else:
            for key in ("name", "access", "redistribution", "commercial_use"):
                if not lic.get(key):
                    problems.append(f"{did}: license.{key} is missing")
        if entry.get("adapter") and not entry.get("config"):
            problems.append(f"{did}: adapter declared without a dataset config")
    return problems


def integration_status_for(entry: dict, installed: bool, synthetic_fixture: bool) -> str:
    if installed and synthetic_fixture:
        return INTEGRATION_INSTALLED_SYNTHETIC
    if installed:
        return INTEGRATION_INSTALLED
    if entry.get("adapter"):
        return INTEGRATION_ADAPTER_READY
    return INTEGRATION_IDENTIFIED
