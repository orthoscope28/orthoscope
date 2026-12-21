"""Anatomical registry loader and hierarchy helpers.

The registry is a checked-in machine-readable file (``configs/anatomy.json``).
It covers the major musculoskeletal regions as a hierarchy of individual bones,
joints, grouped structures and selected soft tissues. It deliberately does not
list 206 separate bones: structures without individual labels are grouped where
that is the honest unit of coverage.
"""
from __future__ import annotations

import json
from pathlib import Path

from research.config import CONFIGS_DIR

ANATOMY_PATH = CONFIGS_DIR / "anatomy.json"

COVERAGE_ORDER = [
    "research_imaging",
    "model_available",
    "dataset_adapter_ready",
    "dataset_identified",
    "anatomy_reference_only",
]


class AnatomyError(RuntimeError):
    """Raised when the anatomical registry file is missing or invalid."""


def load_anatomy(path: str | Path | None = None) -> dict:
    p = Path(path) if path else ANATOMY_PATH
    if not p.exists():
        raise AnatomyError(f"Anatomy registry not found: {p}")
    doc = json.loads(p.read_text(encoding="utf-8"))
    if not isinstance(doc, dict) or not isinstance(doc.get("structures"), list):
        raise AnatomyError("Anatomy registry is malformed: 'structures' list is required")
    return doc


def structures_by_id(doc: dict) -> dict[str, dict]:
    return {str(s["id"]): s for s in doc.get("structures", [])}


def children_of(doc: dict, structure_id: str) -> list[str]:
    return [str(s["id"]) for s in doc.get("structures", []) if s.get("parent") == structure_id]


def ancestors_of(doc: dict, structure_id: str) -> list[str]:
    by_id = structures_by_id(doc)
    out: list[str] = []
    cur = by_id.get(structure_id, {}).get("parent")
    guard = 0
    while cur and cur in by_id and guard < 20:
        out.append(cur)
        cur = by_id[cur].get("parent")
        guard += 1
    return out


def validate_registry(doc: dict) -> list[str]:
    """Return a list of validation problems (empty when valid)."""
    problems: list[str] = []
    by_id = structures_by_id(doc)
    region_ids = {r.get("id") for r in doc.get("regions", [])}
    status_ids = {s.get("id") for s in doc.get("coverage_statuses", [])}
    for s in doc.get("structures", []):
        sid = s.get("id")
        if not sid:
            problems.append("structure without id")
            continue
        if s.get("parent") and s["parent"] not in by_id:
            problems.append(f"{sid}: unknown parent {s['parent']}")
        if s.get("region") not in region_ids:
            problems.append(f"{sid}: unknown region {s.get('region')}")
        if s.get("kind") not in ("bone", "joint", "group", "soft_tissue"):
            problems.append(f"{sid}: unknown kind {s.get('kind')}")
        if s.get("laterality") not in ("paired", "midline"):
            problems.append(f"{sid}: unknown laterality {s.get('laterality')}")
    if not status_ids:
        problems.append("no coverage statuses")
    if not doc.get("structures"):
        problems.append("no structures")
    return problems
