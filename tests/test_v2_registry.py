"""v2 tests: task registry, model compatibility metadata, experiment compatibility guard, MURA dataset service, case search."""
from __future__ import annotations

import copy
import json
from pathlib import Path

import pytest
import yaml
from fastapi.testclient import TestClient
from PIL import Image

from backend.main import create_app
from research.config import CONFIGS_DIR, load_dataset_config

from tests.conftest import make_settings


def _write_synthetic_cfg(path: Path, tiny_configs, tiny_root: Path, *, dataset_id: str = "synthetic-mrnet", **overrides) -> Path:
    cfg = yaml.safe_load(Path(tiny_configs.public).read_text(encoding="utf-8"))
    cfg["dataset"]["id"] = dataset_id
    cfg["dataset"]["name"] = "Tiny synthetic MRNet fixture"
    cfg["dataset"]["root"] = str(tiny_root)
    for k, v in overrides.items():
        cfg["dataset"][k] = v
    path.write_text(yaml.safe_dump(cfg, sort_keys=False), encoding="utf-8")
    return path


def _registry_env(tmp_path, tiny_configs, tiny_root, *, presets: dict | None = None):
    base = tmp_path / "v2env"
    (base / "models").mkdir(parents=True, exist_ok=True)
    cfg_path = _write_synthetic_cfg(base / "synthetic_mrnet.yaml", tiny_configs, tiny_root)
    registry = {
        "models": [
            {
                "model_id": "tiny-baseline", "version": "v1", "run_id": "exp-0001", "name": "Tiny baseline",
                "architecture": "baseline_cnn", "family": "Baseline slice CNN", "params": 100, "aggregation": "mean",
                "fusion": "mean", "planes": ["axial", "coronal", "sagittal"], "input_size": 32, "seed": 42,
                "dataset": {"id": "synthetic-mrnet", "version": "0.1.0", "synthetic": True, "name": "Tiny synthetic"},
                "status": "trained", "trained_at": "2026-01-01T00:00:00Z", "checkpoint": "models/tiny.pt",
                "checkpoint_size_mb": 0.1, "metrics_summary": {}, "tags": ["test"],
            }
        ]
    }
    (base / "models" / "registry.json").write_text(json.dumps(registry), encoding="utf-8")
    presets_path = None
    if presets is not None:
        presets_path = base / "presets.json"
        presets_path.write_text(json.dumps(presets), encoding="utf-8")
    settings = make_settings(base, [cfg_path], mode="research", token="s3cret-token")
    if presets_path is not None:
        settings.presets_path = presets_path
    client = TestClient(create_app(settings))
    return {"client": client, "settings": settings, "cfg_path": cfg_path, "base": base}


def _run_yaml(path: Path, dataset_cfg: Path) -> Path:
    run = {
        "run": {"name": "compat test", "seed": 7, "tags": ["compat-test"]},
        "dataset": {"config": str(dataset_cfg), "eval_splits": ["val", "test"]},
        "model": {"architecture": "baseline_cnn", "input_size": 32},
        "training": {"epochs": 1},
        "eval": {"explain": {"enabled": False}, "robustness": {"enabled": False}},
    }
    path.write_text(yaml.safe_dump(run, sort_keys=False), encoding="utf-8")
    return path


def test_models_expose_compatibility_metadata(tmp_path, tiny_configs, tiny_root):
    env = _registry_env(tmp_path, tiny_configs, tiny_root)
    r = env["client"].get("/api/models")
    assert r.status_code == 200
    models = r.json()["models"]
    assert len(models) == 1
    m = models[0]
    assert m["model_id"] == "tiny-baseline"
    assert m["task_type"] == "multilabel_classification"
    assert m["modality"] == "MRI"
    assert m["anatomy_region"] == "knee"
    assert m["compatible_dataset_id"] == "mrnet"
    assert m["compatible_dataset_formats"] == ["mrnet"]
    assert m["compatibility_note"]


def test_tasks_registry(tmp_path, tiny_configs, tiny_root):
    env = _registry_env(tmp_path, tiny_configs, tiny_root)
    r = env["client"].get("/api/tasks")
    assert r.status_code == 200
    body = r.json()
    assert body["schema_version"] == 2
    tasks = {t["id"]: t for t in body["tasks"]}
    assert set(tasks) == {
        "multilabel_classification", "binary_classification", "multiclass_classification", "object_detection",
        "anatomical_segmentation", "pathology_segmentation", "landmark_localization",
    }
    assert tasks["multilabel_classification"]["status"] == "supported"
    assert tasks["binary_classification"]["status"] == "adapter_only"
    for tid in ("multiclass_classification", "object_detection", "anatomical_segmentation", "pathology_segmentation", "landmark_localization"):
        assert tasks[tid]["status"] == "planned"
    for t in tasks.values():
        assert isinstance(t["metrics"], list) and t["metrics"]
        assert t["output_type"] and t["description"]


def test_dataset_registry_in_api(tmp_path, tiny_configs, tiny_root):
    env = _registry_env(tmp_path, tiny_configs, tiny_root)
    r = env["client"].get("/api/dataset-registry")
    assert r.status_code == 200
    body = r.json()
    assert body["schema_version"] == 2
    entries = {d["id"]: d for d in body["datasets"]}
    assert set(entries) == {"synthetic_mrnet", "mrnet", "mura", "fracatlas", "verse", "ribfrac", "grazpedwri_dx", "totalsegmentator"}
    assert entries["synthetic_mrnet"]["installed"] is True
    assert entries["mura"]["installed"] is False and entries["mura"]["examinations"] is None
    assert entries["mura"]["integration_status"] == "adapter_implemented_data_not_installed"
    assert entries["fracatlas"]["integration_status"] == "identified_integration_pending"
    assert entries["grazpedwri_dx"]["integration_status"] == "identified_integration_pending"
    for entry in body["datasets"]:
        assert entry["license"]["redistribution"]
        assert entry["public_demo_eligible"] is False or entry["id"] == "synthetic_mrnet"


def test_incompatible_experiment_is_rejected_and_compatible_is_queued(tmp_path, tiny_configs, tiny_root):
    base = tmp_path / "preset_work"
    base.mkdir()
    mura_cfg = base / "mura.yaml"
    mura_cfg.write_text((CONFIGS_DIR / "mura.yaml").read_text(encoding="utf-8"), encoding="utf-8")
    wrong_anatomy = _write_synthetic_cfg(base / "ct_knee.yaml", tiny_configs, tiny_root, modality="CT")
    wrong_labels = _write_synthetic_cfg(base / "few_labels.yaml", tiny_configs, tiny_root, labels=["abnormal"])
    synth_cfg = _write_synthetic_cfg(base / "synthetic_mrnet.yaml", tiny_configs, tiny_root)
    presets = {
        "presets": [
            {"id": "knee_ok", "title": "Knee OK", "config": str(_run_yaml(base / "ok.yaml", synth_cfg)), "tags": ["compat-test"]},
            {"id": "bad_mura", "title": "MURA with knee model", "config": str(_run_yaml(base / "bad1.yaml", mura_cfg)), "tags": ["compat-test"]},
            {"id": "bad_modality", "title": "CT with MRI model", "config": str(_run_yaml(base / "bad2.yaml", wrong_anatomy)), "tags": ["compat-test"]},
            {"id": "bad_labels", "title": "Missing labels", "config": str(_run_yaml(base / "bad3.yaml", wrong_labels)), "tags": ["compat-test"]},
        ]
    }
    env = _registry_env(tmp_path, tiny_configs, tiny_root, presets=presets)
    client = env["client"]
    exp_dir = env["settings"].experiments_dir

    r = client.post("/api/experiments", json={"preset_id": "bad_mura", "name": "Should not queue"})
    assert r.status_code == 422
    err = r.json()["error"]
    assert err["code"] == "incompatible_model_dataset"
    assert "X-ray" in err["message"] and "MRI" in err["message"]
    assert err["details"]["dataset_modality"] == "X-ray" and err["details"]["model_modality"] == "MRI"
    assert err["details"]["model_family"] == "knee_mri_multilabel"

    r = client.post("/api/experiments", json={"preset_id": "bad_modality"})
    assert r.status_code == 422 and r.json()["error"]["code"] == "incompatible_model_dataset"
    assert r.json()["error"]["details"]["dataset_modality"] == "CT"

    r = client.post("/api/experiments", json={"preset_id": "bad_labels"})
    assert r.status_code == 422 and r.json()["error"]["code"] == "incompatible_model_dataset"
    assert "missing label" in r.json()["error"]["message"].lower()

    # No experiment record was created by the rejected requests.
    assert not (exp_dir / "registry.json").exists() or not json.loads((exp_dir / "registry.json").read_text()).get("experiments")

    r = client.post("/api/experiments", json={"preset_id": "knee_ok", "name": "Compat queued run"})
    assert r.status_code == 201, r.text
    body = r.json()
    exp_id = body["experiment"]["id"]
    assert exp_id.startswith("exp-")
    assert body["experiment"]["status"] == "queued"


@pytest.fixture()
def mura_api_env(tmp_path):
    root = tmp_path / "mura_data"
    for rel, color in [("train/study00001_shoulder/image00001.png", 60), ("train/study00001_shoulder/image00002.png", 90), ("valid/study00002_wrist/image00001.png", 140)]:
        p = root / rel
        p.parent.mkdir(parents=True, exist_ok=True)
        Image.new("L", (20, 16), color=color).save(p)
    (root / "train_labeled_studies.csv").write_text("study,label\nstudy00001_shoulder,1\n", encoding="utf-8")
    (root / "valid_labeled_studies.csv").write_text("study,label\nstudy00002_wrist,0\n", encoding="utf-8")
    raw = yaml.safe_load((CONFIGS_DIR / "mura.yaml").read_text(encoding="utf-8"))
    raw["dataset"]["root"] = str(root)
    cfg_path = tmp_path / "mura_installed.yaml"
    cfg_path.write_text(yaml.safe_dump(raw, sort_keys=False), encoding="utf-8")
    settings = make_settings(tmp_path / "env", [cfg_path], mode="demo", token="s3cret-token")
    demo = TestClient(create_app(settings))
    research_settings = make_settings(tmp_path / "env", [cfg_path], mode="research", token="s3cret-token")
    research = TestClient(create_app(research_settings))
    return {"demo": demo, "research": research}


def test_mura_dataset_service_end_to_end(mura_api_env):
    demo, research = mura_api_env["demo"], mura_api_env["research"]
    cards = demo.get("/api/datasets").json()["datasets"]
    assert len(cards) == 1
    card = cards[0]
    assert card["id"] == "mura" and card["status"] == "available" and card["restricted"] is True
    assert card["modality"] == "X-ray" and card["anatomy"] == "upper_extremity"
    assert card["counts"]["total_exams"] == 2
    assert card["counts"]["labeled_exams"] == 2
    assert card["integrity"]["files_ok"] == 3

    # Restricted data is not exposed in demo mode, but the unavailable summary shape stays public-safe.
    r = demo.get("/api/datasets/mura/summary")
    assert r.status_code == 403 and r.json()["error"]["code"] == "research_access_required"

    r = research.get("/api/datasets/mura/summary")
    assert r.status_code == 200
    body = r.json()
    assert body["available"] is True and body["dataset_id"] == "mura"
    assert body["total_exams"] == 2
    assert body["image_counts"]["total"] == 3
    assert len(body["exams"]) == 2
    assert {e["region"] for e in body["exams"]} == {"shoulder", "wrist"}
    assert body["license"]["redistribution"].startswith("Not permitted")

    # Radiograph studies are browsable through the study-image view (no slice stack, no plane controls).
    r = demo.get("/api/research-cases", params={"dataset_id": "mura"})
    assert r.status_code == 403 and r.json()["error"]["code"] == "research_access_required"
    r = research.get("/api/research-cases", params={"dataset_id": "mura"})
    assert r.status_code == 200
    body = r.json()
    assert body["total"] == 2 and body["modality"] == "X-ray"
    assert all(c["viewer"] == "radiograph" and c["planes_available"] == [] for c in body["cases"])
    cid = next(c["case_id"] for c in body["cases"] if c["n_images"] == 2)
    imgs = research.get(f"/api/research-cases/{cid}/images")
    assert imgs.status_code == 200
    assert imgs.json()["n_images"] == 2 and imgs.json()["plane_controls"] is False
    png = research.get(f"/api/research-cases/{cid}/images/0")
    assert png.status_code == 200 and png.headers["content-type"] == "image/png" and png.content.startswith(b"\x89PNG")
    assert research.get(f"/api/research-cases/{cid}/images/9").status_code == 404
    assert research.get(f"/api/research-cases/{cid}/images").status_code == 200
    assert demo.get(f"/api/research-cases/{cid}/images").status_code == 403
    assert demo.get(f"/api/research-cases/{cid}/images/0").status_code == 403
    # Slice-series viewing is refused for radiographs.
    sl = research.get(f"/api/research-cases/{cid}/slices", params={"plane": "frontal"})
    assert sl.status_code == 409 and sl.json()["error"]["code"] == "not_supported"
    # Plane filters do not apply to radiographs.
    del r, body


def test_research_cases_search(demo_env):
    all_cases = demo_env.client.get("/api/research-cases").json()
    assert all_cases["total"] == 22
    target = all_cases["cases"][0]["exam_id"]
    r = demo_env.client.get("/api/research-cases", params={"q": target})
    assert r.status_code == 200
    body = r.json()
    assert body["total"] >= 1 and body["total"] <= 22
    for c in body["cases"]:
        assert target.lower() in c["case_id"].lower() or target.lower() in c["exam_id"].lower()
    assert any(c["exam_id"] == target for c in body["cases"])

    r = demo_env.client.get("/api/research-cases", params={"q": "no-such-exam-xyz"})
    assert r.status_code == 200 and r.json()["total"] == 0 and r.json()["cases"] == []

    # Search combines with pagination: total is the filtered count, page is sliced.
    r = demo_env.client.get("/api/research-cases", params={"q": target, "limit": 1, "offset": 0})
    assert r.status_code == 200 and r.json()["total"] == body["total"] and len(r.json()["cases"]) == 1

    # Search also combines with existing filters.
    r = demo_env.client.get("/api/research-cases", params={"q": target, "split": "test", "label": "acl"})
    assert r.status_code == 200
    for c in r.json()["cases"]:
        assert c["split"] == "test" and c["labels"]["acl"] == 1
