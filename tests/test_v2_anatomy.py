"""v2 tests: anatomical registry and /api/anatomy coverage computed from real state."""
from __future__ import annotations

import json
import shutil
from pathlib import Path

import pytest
import yaml
from fastapi.testclient import TestClient

from backend.config import Settings
from backend.main import create_app
from research.anatomy import load_anatomy, validate_registry

from tests.conftest import make_settings

REQUIRED_AXIAL = ["skull", "mandible", "cervical_spine", "thoracic_spine", "lumbar_spine", "sacrum", "coccyx", "ribs", "sternum"]
REQUIRED_UPPER = ["clavicle", "scapula", "shoulder_joint", "humerus", "elbow_joint", "radius", "ulna", "wrist", "metacarpals", "hand_phalanges", "thumb"]
REQUIRED_CARPALS = ["scaphoid", "lunate", "triquetrum", "pisiform", "trapezium", "trapezoid", "capitate", "hamate"]
REQUIRED_LOWER = ["pelvis", "ilium", "ischium", "pubis", "hip_joint", "femur", "patella", "knee_joint", "tibia", "fibula", "ankle_joint", "talus", "calcaneus", "navicular", "cuboid", "cuneiforms", "metatarsals", "toe_phalanges"]
REQUIRED_SOFT = ["tendons", "ligaments", "cartilage", "menisci", "intervertebral_discs"]


def test_anatomy_registry_file_is_valid_and_honest():
    doc = load_anatomy()
    assert validate_registry(doc) == []
    assert doc["schema_version"] == 2
    ids = {s["id"] for s in doc["structures"]}
    for group in (REQUIRED_AXIAL, REQUIRED_UPPER, REQUIRED_CARPALS, REQUIRED_LOWER, REQUIRED_SOFT):
        missing = [x for x in group if x not in ids]
        assert not missing, missing
    # Deliberately not 206 separate bone entries: groups are used where that is the honest unit.
    assert 40 <= len(doc["structures"]) <= 80
    assert [r["id"] for r in doc["regions"]] == ["axial_skeleton", "upper_extremity", "lower_extremity", "soft_tissue"]
    assert [s["id"] for s in doc["coverage_statuses"]] == [
        "research_imaging", "model_available", "dataset_adapter_ready", "dataset_identified", "anatomy_reference_only",
    ]
    for s in doc["structures"]:
        assert s["description"].strip()
        assert s["kind"] in ("bone", "joint", "group", "soft_tissue")
        assert s["laterality"] in ("paired", "midline")
        assert isinstance(s["aliases"], list)
    # Soft-tissue entries must not claim imaging coverage they do not have.
    by_id = {s["id"]: s for s in doc["structures"]}
    assert by_id["tendons"]["datasets"] == []
    assert by_id["cartilage"]["datasets"] == []
    assert set(by_id["knee_joint"]["models"]) == {"knee"}
    assert "only to the ACL" in by_id["ligaments"]["limitations"]
    # Hierarchy: carpal bones belong to the wrist group, sacrum to the vertebral column.
    assert all(by_id[c]["parent"] == "wrist" for c in REQUIRED_CARPALS)
    assert by_id["sacrum"]["parent"] == "vertebral_column"


def test_anatomy_api_in_demo_env_reflects_missing_data(demo_env):
    r = demo_env.client.get("/api/anatomy")
    assert r.status_code == 200
    body = r.json()
    for key in ("disclaimer", "generated_at", "schema_version", "coverage_statuses", "regions", "structures", "stats"):
        assert key in body
    assert body["schema_version"] == 2
    assert len(body["regions"]) == 4
    by_id = {s["id"]: s for s in body["structures"]}

    knee = by_id["knee_joint"]
    # Tiny test datasets are not in the registry and no models are registered in demo_env: no installed coverage.
    assert knee["coverage"]["status"] == "dataset_adapter_ready"
    assert knee["models"] == []
    assert knee["example_cases"] == []
    ds_ids = {d["dataset_id"]: d for d in knee["datasets"]}
    assert "mrnet" in ds_ids and "synthetic_mrnet" in ds_ids
    assert ds_ids["mrnet"]["installed"] is False
    assert ds_ids["mrnet"]["integration_status"] == "adapter_implemented_data_not_installed"

    assert by_id["shoulder_joint"]["coverage"]["status"] == "dataset_adapter_ready"  # MURA adapter exists
    assert by_id["skull"]["coverage"]["status"] == "dataset_identified"  # TotalSegmentator listed, no adapter
    assert by_id["tendons"]["coverage"]["status"] == "anatomy_reference_only"
    assert by_id["scaphoid"]["coverage"]["status"] == "anatomy_reference_only"  # individual carpal bone not covered
    assert by_id["knee_joint"]["coverage"]["label"] == "Dataset adapter implemented, data not installed"

    assert body["stats"]["structures"] == len(body["structures"])
    assert body["stats"]["with_research_imaging"] == 0
    assert body["stats"]["with_models"] == 0
    assert body["stats"]["with_adapter"] >= 3


def test_anatomy_detail_children_and_404(demo_env):
    r = demo_env.client.get("/api/anatomy/knee_joint")
    assert r.status_code == 200
    detail = r.json()
    assert detail["id"] == "knee_joint"
    assert set(detail["children"]) >= {"patella", "tibia", "menisci"}
    assert detail["ancestors"] == ["femur", "hip_joint", "pelvis"]
    assert "femur" in detail["related"]
    r = demo_env.client.get("/api/anatomy/not_a_structure")
    assert r.status_code == 404
    assert r.json()["error"]["code"] == "not_found"


@pytest.fixture()
def installed_knee_env(tmp_path, tiny_configs, tiny_root):
    """Environment where a synthetic-mrnet dataset (tiny fixture) and one registered model are installed."""
    base = tmp_path / "installed_env"
    (base / "models").mkdir(parents=True, exist_ok=True)
    cfg = yaml.safe_load(Path(tiny_configs.public).read_text(encoding="utf-8"))
    cfg["dataset"]["id"] = "synthetic-mrnet"
    cfg["dataset"]["name"] = "Tiny synthetic MRNet fixture"
    cfg["dataset"]["root"] = str(tiny_root)
    cfg_path = base / "synthetic_mrnet.yaml"
    cfg_path.write_text(yaml.safe_dump(cfg, sort_keys=False), encoding="utf-8")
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
    settings = make_settings(base, [cfg_path], mode="demo")
    return SimpleClient(TestClient(create_app(settings)))


class SimpleClient:
    def __init__(self, client: TestClient):
        self.client = client


def test_anatomy_coverage_with_installed_fixture_and_models(installed_knee_env):
    client = installed_knee_env.client
    body = client.get("/api/anatomy").json()
    by_id = {s["id"]: s for s in body["structures"]}
    knee = by_id["knee_joint"]
    assert knee["coverage"]["status"] == "research_imaging"
    assert knee["coverage"]["label"] == "Research imaging available"
    assert "synthetic" in knee["coverage"]["summary"].lower()
    assert [m["model_id"] for m in knee["models"]] == ["tiny-baseline"]
    assert knee["models"][0]["task_type"] == "multilabel_classification"
    assert knee["models"][0]["synthetic"] is True
    assert len(knee["example_cases"]) >= 1
    case = knee["example_cases"][0]
    assert case["dataset_id"] == "synthetic-mrnet" and case["synthetic"] is True
    assert case["case_id"].startswith("synthetic-mrnet:")
    # ACL (ligaments) and menisci inherit the knee coverage; shoulder does not.
    assert by_id["menisci"]["coverage"]["status"] == "research_imaging"
    assert by_id["ligaments"]["coverage"]["status"] == "research_imaging"
    assert by_id["shoulder_joint"]["coverage"]["status"] == "dataset_adapter_ready"
    assert by_id["shoulder_joint"]["models"] == []
    assert body["stats"]["with_research_imaging"] >= 3
    assert body["stats"]["with_models"] >= 3

    # Dataset registry reflects the installed synthetic fixture with real counts.
    reg = client.get("/api/dataset-registry").json()
    entries = {d["id"]: d for d in reg["datasets"]}
    syn = entries["synthetic_mrnet"]
    assert syn["installed"] is True and syn["synthetic_fixture"] is True
    assert syn["examinations"] == 22 and syn["images"] > 0 and syn["source"] == "local"
    assert syn["integration_status"] == "installed_synthetic_fixture"
    mrnet = entries["mrnet"]
    assert mrnet["installed"] is False and mrnet["examinations"] is None and mrnet["source"] == "none"
    assert mrnet["integration_status"] == "adapter_implemented_data_not_installed"
    assert mrnet["public_demo_eligible"] is False
    for entry in reg["datasets"]:
        for key in (
            "id", "name", "version", "authors", "url", "modality", "license", "task_types", "anatomy_regions",
            "anatomy_structures", "annotation_definition", "provenance", "redistribution_restrictions",
            "public_demo_eligible", "known_limitations", "installed", "integration_status", "access_note",
        ):
            assert key in entry, (entry["id"], key)
