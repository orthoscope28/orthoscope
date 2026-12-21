"""Shared pytest fixtures: tiny synthetic dataset, isolated API environments and copied real artifacts."""
from __future__ import annotations

import copy
import json
import shutil
from pathlib import Path
from types import SimpleNamespace

import numpy as np
import pytest
import yaml
from fastapi.testclient import TestClient

from backend.config import Settings
from backend.main import create_app
from research.config import CONFIGS_DIR, DOCS_DIR, REPO_ROOT, load_dataset_config
from research.data.mrnet import load_dataset_index, summarize_index
from research.data.synthetic import generate_dataset
from research.evaluation.metrics import evaluate_matrix, select_threshold_youden

LABELS = ["abnormal", "acl", "meniscus"]
PLANES = ["axial", "coronal", "sagittal"]


# --------------------------------------------------------------------------- tiny dataset
def _write_dataset_yaml(path: Path, root: Path, *, dataset_id: str, public_demo: bool, name: str) -> Path:
    cfg = {
        "dataset": {
            "id": dataset_id,
            "name": name,
            "version": "0.1.0",
            "format": "mrnet",
            "root": str(root),
            "anatomy": "knee",
            "modality": "MRI",
            "planes": PLANES,
            "labels": LABELS,
            "label_display": {"abnormal": "Abnormality", "acl": "ACL tear", "meniscus": "Meniscal tear"},
            "splits": {"train": "train", "val": "valid", "test": "test"},
            "label_file": "{split}-labels.csv",
            "strict_splits": True,
            "require_complete_planes": False,
            "synthetic": True,
            "public_demo": public_demo,
            "description": "Tiny synthetic fixture generated for tests.",
            "notes": "",
            "license": {"name": "Project-generated synthetic data (no patient data)", "redistribution": "allowed"},
            "source": {"name": "test synthetic generator", "generator": "research.data.synthetic"},
            "reference_metrics": {},
        }
    }
    path.write_text(yaml.safe_dump(cfg, sort_keys=False), encoding="utf-8")
    return path


@pytest.fixture(scope="session")
def tiny_root(tmp_path_factory) -> Path:
    root = tmp_path_factory.mktemp("tiny_data") / "mrnet_synthetic"
    generate_dataset(
        output=root,
        n_train=10,
        n_val=6,
        n_test=6,
        slices=6,
        size=32,
        seed=3,
        missing_plane_rate=0.2,
        dataset_id="tiny-synth",
        force=True,
        verbose=False,
    )
    return root


@pytest.fixture(scope="session")
def tiny_configs(tmp_path_factory, tiny_root):
    d = tmp_path_factory.mktemp("tiny_configs")
    public = _write_dataset_yaml(d / "tiny_synth.yaml", tiny_root, dataset_id="tiny-synth", public_demo=True, name="Tiny Synthetic Fixture")
    restricted = _write_dataset_yaml(d / "tiny_restricted.yaml", tiny_root, dataset_id="tiny-restricted", public_demo=False, name="Tiny Restricted Fixture")
    return SimpleNamespace(public=public, restricted=restricted)


@pytest.fixture(scope="session")
def tiny_index(tiny_configs):
    cfg = load_dataset_config(tiny_configs.public)
    index = load_dataset_index(cfg, full_integrity=False)
    summary = summarize_index(index)
    return SimpleNamespace(config=cfg, index=index, summary=summary)


# --------------------------------------------------------------------------- experiment fixtures
def build_dataset_block(cfg: dict, summary: dict, *, public_demo: bool) -> dict:
    return {
        "id": cfg["id"],
        "name": cfg["name"],
        "version": str(cfg["version"]),
        "synthetic": True,
        "public_demo": public_demo,
        "splits": {k: v["n_exams"] for k, v in summary["splits"].items()},
        "train_n": summary["splits"]["train"]["n_exams"],
        "eval_splits": ["val", "test"],
        "labeled_splits": [s for s in ("val", "test") if summary["splits"].get(s, {}).get("labels_available")],
        "disjoint": True,
        "license": cfg.get("license", {}),
        "source": cfg.get("source", {}),
        "reference_metrics": {},
    }


def make_completed_experiment(
    exp_root: Path,
    exp_id: str,
    *,
    name: str,
    model_id: str,
    version: str,
    architecture: str,
    aggregation: str,
    dataset_block: dict,
    exam_ids: list[str],
    y_true: np.ndarray,
    y_prob: np.ndarray,
    completed_at: str = "2026-01-01T00:10:00Z",
    tags: list[str] | None = None,
    legacy_runtime_key: bool = False,
) -> dict:
    exp_dir = exp_root / exp_id
    (exp_dir / "figures").mkdir(parents=True, exist_ok=True)
    (exp_dir / "figures" / "roc_test.png").write_bytes(b"\x89PNG\r\n\x1a\n" + b"\x00" * 16)
    (exp_dir / "figures" / "roc_test.svg").write_text("<svg xmlns='http://www.w3.org/2000/svg' width='4' height='4'/>", encoding="utf-8")

    thresholds = {}
    threshold_selection = {}
    for i, label in enumerate(LABELS):
        sel = select_threshold_youden(y_true[:, i], y_prob[:, i])
        thresholds[label] = float(sel["value"])
        threshold_selection[label] = sel
    metrics = evaluate_matrix(y_true, y_prob, LABELS, thresholds, n_boot=80, seed=42, tuned_on="val")
    metrics["split"] = "test"
    metrics["threshold_selection"] = threshold_selection
    (exp_dir / "metrics_test.json").write_text(json.dumps(metrics, indent=1), encoding="utf-8")
    np.savez(
        exp_dir / "predictions_test.npz",
        exam_ids=np.array(exam_ids),
        probs=y_prob.astype(np.float32),
        labels=y_true.astype(np.int64),
        label_available=np.ones(len(exam_ids), dtype=bool),
    )
    (exp_dir / "history.json").write_text(
        json.dumps([{"epoch": 1, "train_loss": 0.65, "val_loss": 0.62, "val_macro_auroc": 0.6, "lr": 0.001, "seconds": 0.4, "improved": True}]),
        encoding="utf-8",
    )

    model_block = {
        "id": model_id,
        "version": version,
        "architecture": architecture,
        "family": "Test family",
        "params": 12345,
        "aggregation": aggregation,
        "fusion": "mean",
        "planes": PLANES,
        "input_size": 32,
    }
    summary = {
        "primary_split": "test",
        "primary_split_note": "Tiny synthetic fixture: software test only, not clinical evidence.",
        "macro": metrics["macro"],
        "per_label_auroc": {l: metrics["per_label"][l]["auroc"] for l in LABELS},
        "per_label_auroc_ci": {l: metrics["per_label"][l]["auroc_ci"] for l in LABELS},
        "thresholds": {l: metrics["per_label"][l]["thresholds"]["tuned"] for l in LABELS},
        "n_eval_exams": int(len(exam_ids)),
        "synthetic": True,
    }
    record = {
        "id": exp_id,
        "name": name,
        "status": "completed",
        "origin": "suite",
        "research_question": "Tiny test question?",
        "description": "Tiny synthetic test experiment.",
        "tags": list(tags or ["test"]),
        "seed": 42,
        "created_at": "2026-01-01T00:00:00Z",
        "started_at": "2026-01-01T00:00:01Z",
        "completed_at": completed_at,
        "model": model_block,
        "dataset": copy.deepcopy(dataset_block),
        "config": {"run": {"name": name, "seed": 42}, "eval": {"threshold": 0.5}, "model": model_block},
        "summary": summary,
        "limitations": ["Tiny synthetic fixture: software pipeline test only."],
        "training": {"epochs_configured": 1, "epochs_run": 1, "best_epoch": 1, "early_stopped": False, "optimizer": "adamw", "lr": 0.001},
        "runtime": {
            "device": "cpu",
            "train_duration_s": 0.4,
            "inference_ms_per_exam": 1.0,
            ("model_checkpoint_size_mb" if legacy_runtime_key else "checkpoint_size_mb"): 0.1,
            "python": "3.12",
            "torch": "test",
        },
        "metrics": {"test": metrics},
        "robustness": {
            "base_split": "test",
            "labels": LABELS,
            "conditions": [
                {"id": "clean", "label": "Clean", "corruption": None, "metrics": metrics},
                {"id": "intensity_shift", "label": "Intensity shift", "corruption": {"name": "intensity_shift"}, "metrics": metrics},
            ],
            "note": "Tiny test robustness conditions.",
        },
        "artifacts": {
            "figures": [{"id": "roc_test", "title": "ROC curves (test)", "description": "Tiny ROC.", "split": "test", "png": "roc_test.png", "svg": "roc_test.svg"}],
            "exports": {},
            "explainability": None,
            "explainability_entries": 0,
        },
        "error": None,
        "config_hash": "testhash",
    }
    (exp_dir / "run.json").write_text(json.dumps(record, indent=1), encoding="utf-8")
    return record


def _write_exp_registry(exp_root: Path, records: list[dict], next_id: int) -> None:
    exp_root.mkdir(parents=True, exist_ok=True)
    (exp_root / "registry.json").write_text(json.dumps({"next_id": next_id, "experiments": records}, indent=1), encoding="utf-8")


def make_settings(base: Path, configs: list[Path], *, mode: str = "demo", token: str | None = "s3cret-token") -> Settings:
    exp_dir = base / "experiments"
    exp_dir.mkdir(parents=True, exist_ok=True)
    return Settings(
        mode=mode,
        research_token=token,
        db_path=base / "test.db",
        experiments_dir=exp_dir,
        models_dir=base / "models",
        data_dir=base,
        docs_dir=DOCS_DIR,
        configs_dir=CONFIGS_DIR,
        repo_root=REPO_ROOT,
        dataset_configs=configs,
    )


@pytest.fixture()
def demo_env(tmp_path, tiny_configs, tiny_index):
    """Isolated demo-mode API environment with two completed tiny experiments, one queued experiment and one restricted experiment."""
    root = tmp_path / "env"
    exp_root = root / "experiments"
    rng = np.random.default_rng(11)
    test_exams = tiny_index.index.splits["test"]
    exam_ids = [e.exam_id for e in test_exams]
    y_true = np.array([e.label_vector(LABELS) for e in test_exams], dtype=int)
    y_prob = np.clip(y_true * 0.45 + 0.25 + rng.normal(0, 0.12, y_true.shape), 0.02, 0.98)

    public_ds = build_dataset_block(tiny_index.config, tiny_index.summary, public_demo=True)
    restricted_cfg = load_dataset_config(tiny_configs.restricted)
    restricted_ds = build_dataset_block(restricted_cfg, tiny_index.summary, public_demo=False)

    r1 = make_completed_experiment(
        exp_root, "exp-0001", name="Tiny baseline (mean pooling)", model_id="tiny-baseline", version="v1",
        architecture="baseline_cnn", aggregation="mean", dataset_block=public_ds, exam_ids=exam_ids, y_true=y_true, y_prob=y_prob,
        completed_at="2026-01-01T00:10:00Z", tags=["test", "baseline"],
    )
    r2 = make_completed_experiment(
        exp_root, "exp-0002", name="Tiny attention model", model_id="tiny-attn", version="v1",
        architecture="attention_resnet", aggregation="attention", dataset_block=public_ds, exam_ids=exam_ids,
        y_true=y_true, y_prob=np.clip(y_prob + rng.normal(0, 0.05, y_true.shape), 0.01, 0.99),
        completed_at="2026-01-01T00:20:00Z", tags=["test", "attention"], legacy_runtime_key=True,
    )
    r4 = make_completed_experiment(
        exp_root, "exp-0004", name="Restricted tiny run", model_id="tiny-attn", version="v2",
        architecture="attention_resnet", aggregation="attention", dataset_block=restricted_ds, exam_ids=exam_ids,
        y_true=y_true, y_prob=y_prob, completed_at="2026-01-01T00:30:00Z", tags=["test", "restricted"],
    )
    r3 = {
        "id": "exp-0003", "name": "Queued run", "status": "queued", "origin": "api", "research_question": "", "description": "",
        "tags": ["api-queued"], "seed": 123, "created_at": "2026-01-01T00:25:00Z", "started_at": None, "completed_at": None,
        "model": {"id": "tiny-attn", "version": None, "architecture": "attention_resnet", "family": None, "params": None,
                  "aggregation": "attention", "fusion": "mean", "planes": PLANES, "input_size": 32},
        "dataset": {}, "config": {"run": {"name": "Queued run"}}, "summary": None, "limitations": [],
        "artifacts": {}, "error": None,
    }
    (exp_root / "exp-0003").mkdir(parents=True, exist_ok=True)
    (exp_root / "exp-0003" / "run.json").write_text(json.dumps(r3, indent=1), encoding="utf-8")
    _write_exp_registry(exp_root, [r1, r2, r3, r4], next_id=5)

    settings = make_settings(root, [tiny_configs.public, tiny_configs.restricted], mode="demo")
    app = create_app(settings)
    client = TestClient(app)
    research_app = create_app(make_settings(root, [tiny_configs.public, tiny_configs.restricted], mode="research"))
    research_client = TestClient(research_app)
    return SimpleNamespace(
        client=client, research_client=research_client, settings=settings, root=root, exp_root=exp_root,
        tiny_configs=tiny_configs, tiny_index=tiny_index, exam_ids=exam_ids, y_true=y_true, y_prob=y_prob,
    )


@pytest.fixture(scope="session")
def real_env(tmp_path_factory):
    """API environment built from copies of real suite artifacts if they exist; skipped otherwise."""
    src_exp = REPO_ROOT / "experiments"
    src_models = REPO_ROOT / "models"
    reg_path = src_exp / "registry.json"
    models_reg_path = src_models / "registry.json"
    if not reg_path.exists() or not models_reg_path.exists():
        pytest.skip("real suite artifacts are not present in this checkout")
    reg = json.loads(reg_path.read_text(encoding="utf-8"))
    completed = [e for e in reg.get("experiments", []) if e.get("status") == "completed"]
    with_expl = [e for e in completed if (e.get("artifacts") or {}).get("explainability_entries")]
    baseline = [e for e in completed if e["id"] == "exp-0001"]
    chosen = []
    if baseline:
        chosen.append(baseline[0])
    if with_expl:
        chosen.append(next((e for e in with_expl if e["id"] != (chosen[0]["id"] if chosen else None)), with_expl[0]))
    if len(chosen) < 2:
        pytest.skip("not enough completed experiments with artifacts to run artifact tests")
    chosen = chosen[:2]
    chosen_ids = [e["id"] for e in chosen]

    root = tmp_path_factory.mktemp("real_env")
    exp_root = root / "experiments"
    exp_root.mkdir(parents=True, exist_ok=True)
    for e in chosen:
        src_dir = src_exp / e["id"]
        dst_dir = exp_root / e["id"]
        dst_dir.mkdir(parents=True, exist_ok=True)
        for name in ("run.json", "config.yaml", "history.json", "metrics_test.json", "metrics_val.json", "predictions_test.npz", "predictions_val.npz"):
            if (src_dir / name).exists():
                shutil.copy2(src_dir / name, dst_dir / name)
        for sub in ("figures", "exports", "explainability"):
            if (src_dir / sub).is_dir():
                shutil.copytree(src_dir / sub, dst_dir / sub, dirs_exist_ok=True)
    (exp_root / "registry.json").write_text(json.dumps({"next_id": 999, "experiments": chosen}, indent=1), encoding="utf-8")

    models_root = root / "models"
    models_root.mkdir(parents=True, exist_ok=True)
    all_models = json.loads(models_reg_path.read_text(encoding="utf-8")).get("models", [])
    kept_models = [m for m in all_models if m.get("run_id") in chosen_ids]
    for m in kept_models:
        src_dir = src_models / str(m["model_id"]) / str(m["version"])
        if src_dir.is_dir():
            shutil.copytree(src_dir, models_root / str(m["model_id"]) / str(m["version"]), dirs_exist_ok=True)
    (models_root / "registry.json").write_text(json.dumps({"models": kept_models}, indent=1), encoding="utf-8")

    dataset_configs = [CONFIGS_DIR / "synthetic_mrnet.yaml", CONFIGS_DIR / "mrnet.yaml"]
    settings = make_settings(root, dataset_configs, mode="demo")
    client = TestClient(create_app(settings))
    return SimpleNamespace(client=client, settings=settings, root=root, chosen=chosen, models=kept_models)

