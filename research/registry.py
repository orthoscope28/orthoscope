"""File-based experiment and model registries (source of truth for the CLI and API)."""
from __future__ import annotations

import shutil
from pathlib import Path
from typing import Any

from research.config import EXPERIMENTS_DIR, MODELS_DIR, save_yaml
from research.utils import read_json, sha256_file, utc_now, write_json

EXPERIMENTS_REGISTRY = EXPERIMENTS_DIR / "registry.json"
MODELS_REGISTRY = MODELS_DIR / "registry.json"


# ---------------------------------------------------------------------------
# Experiments
# ---------------------------------------------------------------------------

def _experiments_root(experiments_dir: str | Path | None = None) -> Path:
    """Directory that holds experiment records; defaults to the repository ``experiments/`` directory."""
    return Path(experiments_dir) if experiments_dir is not None else EXPERIMENTS_DIR


def _experiments_registry_path(experiments_dir: str | Path | None = None) -> Path:
    return _experiments_root(experiments_dir) / "registry.json"


def load_experiments(experiments_dir: str | Path | None = None) -> dict:
    path = _experiments_registry_path(experiments_dir)
    if path.exists():
        try:
            reg = read_json(path)
            reg.setdefault("next_id", len(reg.get("experiments", [])) + 1)
            reg.setdefault("experiments", [])
            return reg
        except Exception:
            pass
    return {"next_id": 1, "experiments": []}


def save_experiments(reg: dict, experiments_dir: str | Path | None = None) -> None:
    write_json(_experiments_registry_path(experiments_dir), reg)


def experiment_dir(exp_id: str, experiments_dir: str | Path | None = None) -> Path:
    return _experiments_root(experiments_dir) / exp_id


def get_experiment(exp_id: str) -> dict | None:
    for e in load_experiments()["experiments"]:
        if e.get("id") == exp_id:
            return e
    return None


def create_experiment(
    cfg: dict,
    *,
    origin: str = "cli",
    status: str = "queued",
    name: str | None = None,
    research_question: str | None = None,
    description: str | None = None,
    tags: list[str] | None = None,
    limitations: list[str] | None = None,
    extra: dict | None = None,
    experiments_dir: str | Path | None = None,
) -> dict:
    """Allocate an experiment ID, persist its config, and register it.

    ``experiments_dir`` overrides the default ``experiments/`` directory (used by the API when a custom
    directory is configured) so that records and the registry always live in the same place.
    """
    reg = load_experiments(experiments_dir)
    exp_id = f"exp-{int(reg['next_id']):04d}"
    reg["next_id"] = int(reg["next_id"]) + 1
    run = cfg.get("run", {})
    m = cfg.get("model", {})
    record: dict[str, Any] = {
        "id": exp_id,
        "name": name or run.get("name") or exp_id,
        "status": status,
        "origin": origin,
        "research_question": research_question if research_question is not None else run.get("research_question", ""),
        "description": description if description is not None else run.get("description", ""),
        "tags": list(tags if tags is not None else run.get("tags", [])),
        "seed": int(run.get("seed", 42)),
        "created_at": utc_now(),
        "started_at": None,
        "completed_at": None,
        "model": {
            "id": m.get("id"),
            "version": None,
            "architecture": m.get("architecture"),
            "family": None,
            "params": None,
            "aggregation": m.get("aggregation"),
            "fusion": m.get("fusion"),
            "planes": list(m.get("planes", [])),
            "input_size": m.get("input_size"),
        },
        "dataset": {},
        "config": cfg,
        "summary": None,
        "limitations": list(limitations or []),
        "artifacts": {},
        "error": None,
    }
    if extra:
        record.update(extra)
    d = experiment_dir(exp_id, experiments_dir)
    d.mkdir(parents=True, exist_ok=True)
    save_yaml(d / "config.yaml", cfg)
    reg["experiments"].append(record)
    save_experiments(reg, experiments_dir)
    write_json(d / "run.json", record)
    return record


def update_experiment(exp_id: str, **fields: Any) -> dict:
    reg = load_experiments()
    updated = None
    for i, e in enumerate(reg["experiments"]):
        if e.get("id") == exp_id:
            for k, v in fields.items():
                if isinstance(v, dict) and isinstance(e.get(k), dict) and k not in ("artifacts",):
                    merged = dict(e[k])
                    merged.update(v)
                    e[k] = merged
                else:
                    e[k] = v
            reg["experiments"][i] = e
            updated = e
            break
    if updated is None:
        raise KeyError(f"experiment '{exp_id}' not found")
    save_experiments(reg)
    write_json(experiment_dir(exp_id) / "run.json", updated)
    return updated


def delete_experiment_record(exp_id: str) -> None:  # pragma: no cover - maintenance helper
    reg = load_experiments()
    reg["experiments"] = [e for e in reg["experiments"] if e.get("id") != exp_id]
    save_experiments(reg)


# ---------------------------------------------------------------------------
# Models
# ---------------------------------------------------------------------------

def load_models() -> dict:
    if MODELS_REGISTRY.exists():
        try:
            reg = read_json(MODELS_REGISTRY)
            reg.setdefault("models", [])
            return reg
        except Exception:
            pass
    return {"models": []}


def save_models(reg: dict) -> None:
    write_json(MODELS_REGISTRY, reg)


def get_model_entry(model_id: str, version: str | None = None) -> dict | None:
    entries = [m for m in load_models()["models"] if m.get("model_id") == model_id]
    if not entries:
        return None
    if version:
        for m in entries:
            if m.get("version") == version:
                return m
        return None
    return sorted(entries, key=lambda m: int(str(m.get("version", "v0")).lstrip("v") or 0))[-1]


def peek_model_version(model_id: str) -> str:
    """Return the version string that the next registered model for ``model_id`` will get."""
    reg = load_models()
    existing = [m for m in reg["models"] if m.get("model_id") == model_id]
    next_num = 1 + max([int(str(m.get("version", "v0")).lstrip("v") or 0) for m in existing], default=0)
    return f"v{next_num}"


def register_model(
    *,
    model_id: str,
    architecture: str,
    family: str,
    run: dict,
    checkpoint_src: Path,
    model_card_md: str,
    version: str | None = None,
) -> dict:
    """Copy the checkpoint + model card into models/<model_id>/<version>/ and register it."""
    reg = load_models()
    existing = [m for m in reg["models"] if m.get("model_id") == model_id]
    if version is None:
        next_num = 1 + max([int(str(m.get("version", "v0")).lstrip("v") or 0) for m in existing], default=0)
        version = f"v{next_num}"
    elif any(m.get("model_id") == model_id and m.get("version") == version for m in existing):
        raise ValueError(f"model '{model_id}' version '{version}' is already registered")
    dest = MODELS_DIR / model_id / version
    dest.mkdir(parents=True, exist_ok=True)
    ckpt_dest = dest / "best.pt"
    shutil.copy2(checkpoint_src, ckpt_dest)
    (dest / "MODEL_CARD.md").write_text(model_card_md, encoding="utf-8")
    entry = {
        "model_id": model_id,
        "version": version,
        "run_id": run["id"],
        "name": run.get("name"),
        "architecture": architecture,
        "family": family,
        "params": run.get("model", {}).get("params"),
        "aggregation": run.get("model", {}).get("aggregation"),
        "fusion": run.get("model", {}).get("fusion"),
        "planes": run.get("model", {}).get("planes"),
        "input_size": run.get("model", {}).get("input_size"),
        "seed": run.get("seed"),
        "dataset": {
            "id": run.get("dataset", {}).get("id"),
            "version": run.get("dataset", {}).get("version"),
            "synthetic": run.get("dataset", {}).get("synthetic"),
            "name": run.get("dataset", {}).get("name"),
        },
        "status": "trained",
        "trained_at": run.get("completed_at"),
        "checkpoint": str(ckpt_dest.relative_to(MODELS_DIR.parent)),
        "checkpoint_sha256": sha256_file(ckpt_dest),
        "checkpoint_size_mb": round(ckpt_dest.stat().st_size / (1024 * 1024), 3),
        "model_card_path": str((dest / "MODEL_CARD.md").relative_to(MODELS_DIR.parent)),
        "metrics_summary": run.get("summary") or {},
        "research_question": run.get("research_question", ""),
        "tags": run.get("tags", []),
        "version_history": [
            {"version": m.get("version"), "run_id": m.get("run_id"), "trained_at": m.get("trained_at"), "seed": m.get("seed")}
            for m in existing
        ]
        + [{"version": version, "run_id": run["id"], "trained_at": run.get("completed_at"), "seed": run.get("seed")}],
    }
    reg["models"].append(entry)
    save_models(reg)
    return entry
