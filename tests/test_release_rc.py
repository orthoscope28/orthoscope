"""Release-candidate tests: capabilities, comparison reproducibility, pagination, cache, CSV safety, funnel."""
from __future__ import annotations

import base64
import copy
import json
from pathlib import Path
from types import SimpleNamespace

import yaml
from fastapi.testclient import TestClient
from PIL import Image

from backend.config import Settings
from backend.main import create_app
from backend.services.csvsafe import sanitize_csv_cell
from research.config import CONFIGS_DIR, load_dataset_config


# --------------------------------------------------------------------------- capabilities
def test_capabilities_are_server_side_and_public_only(demo_env):
    r = demo_env.client.get("/api/capabilities")
    assert r.status_code == 200
    cap = r.json()
    assert cap["public_demo"] is True and cap["viewable_studies"] == 22  # 10 train + 6 val + 6 test tiny exams
    assert cap["sample_case"]["case_id"].startswith("tiny-synth:test:")
    assert cap["sample_case"]["synthetic"] is True
    assert cap["series_viewer"] is True and cap["supported_views"] == ["raw", "preprocessed"]
    assert cap["explorations"]["sample_scan_label"] == "Explore a simulated knee MRI"
    assert cap["explorations"]["sample_scan_url"].startswith("/workspace?case=")
    assert cap["lessons"]["available"] is True and cap["lessons"]["count"] == 12
    assert [i["id"] for i in cap["lessons"]["items"]][:3] == ["mri_basics", "planes", "slices"] and "validation" in [i["id"] for i in cap["lessons"]["items"]]
    assert cap["authentic_images"]["available"] is False and cap["authentic_images"]["cleared"] == 0
    assert cap["radiographs"]["available"] is False
    # Restricted dataset availability is never revealed in the capability record.
    assert all(d["id"] != "tiny-restricted" for d in cap["datasets"]["public"])
    matched = cap["matched_comparison"]
    # exp-0001 is a baseline CNN and exp-0002 is an attention model with no mean-pooling arm: no matched pair yet.
    assert matched["available"] is False and matched["url"] is None and matched["reason"]
    assert cap["explorations"]["compare_label"] is None


def test_capabilities_reflect_missing_artifacts(tmp_path, tiny_configs, tiny_root):
    # Empty install: no datasets, no experiments, no models -> all exploration flags off and no dead actions.
    empty = Settings(
        mode="demo",
        db_path=tmp_path / "empty.db",
        experiments_dir=tmp_path / "no_experiments",
        models_dir=tmp_path / "no_models",
        data_dir=tmp_path,
        dataset_configs=[],
    )
    cap = TestClient(create_app(empty)).get("/api/capabilities").json()
    assert cap["viewable_studies"] == 0
    assert cap["sample_case"] is None and cap["series_viewer"] is False
    assert cap["explorations"]["sample_scan_label"] is None and cap["explorations"]["sample_scan_url"] is None
    assert cap["explorations"]["compare_label"] is None and cap["explorations"]["compare_url"] is None
    assert cap["explanations"]["available"] is False and cap["explanations"]["example"] is None
    assert cap["matched_comparison"]["available"] is False and cap["matched_comparison"]["url"] is None
    # Lessons stay available as text/static learning material even when no artifact exists.
    assert cap["lessons"]["available"] is True

    # Stale registry entries without experiment directories must not produce capabilities.
    models_dir = tmp_path / "stale_models"
    (models_dir).mkdir()
    (models_dir / "registry.json").write_text(json.dumps({"models": [{"model_id": "ghost", "version": "v1", "run_id": "exp-9999"}]}), encoding="utf-8")
    exp_dir = tmp_path / "stale_exp"
    exp_dir.mkdir()
    (exp_dir / "registry.json").write_text(json.dumps({"experiments": [{"id": "exp-9999", "status": "completed", "dataset": {"public_demo": True, "synthetic": True}}]}), encoding="utf-8")
    stale = Settings(mode="demo", db_path=tmp_path / "s.db", experiments_dir=exp_dir, models_dir=models_dir, data_dir=tmp_path, dataset_configs=[])
    cap = TestClient(create_app(stale)).get("/api/capabilities").json()
    assert cap["explanations"]["available"] is False
    assert cap["matched_comparison"]["available"] is False


# --------------------------------------------------------------------------- radiograph path
def _png(path: Path, size=(28, 22)) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    Image.new("L", size, color=120).save(path)


def test_radiograph_study_images_api(tmp_path):
    root = tmp_path / "mura"
    _png(root / "MURA-v1.1" / "train" / "XR_HAND" / "patient00001" / "study1_positive" / "image1.png")
    _png(root / "MURA-v1.1" / "train" / "XR_HAND" / "patient00001" / "study1_positive" / "image2.png")
    _png(root / "MURA-v1.1" / "valid" / "XR_FINGER" / "patient00002" / "study1_negative" / "image1.png")
    (root / "train_labeled_studies.csv").write_text("MURA-v1.1/train/XR_HAND/patient00001/study1_positive/,1\n", encoding="utf-8")
    (root / "valid_labeled_studies.csv").write_text("MURA-v1.1/valid/XR_FINGER/patient00002/study1_negative/,0\n", encoding="utf-8")
    raw = yaml.safe_load((CONFIGS_DIR / "mura.yaml").read_text(encoding="utf-8"))
    raw["dataset"]["root"] = str(root)
    cfg_path = tmp_path / "mura_nested.yaml"
    cfg_path.write_text(yaml.safe_dump(raw, sort_keys=False), encoding="utf-8")
    settings = Settings(
        mode="research", db_path=tmp_path / "r.db", experiments_dir=tmp_path / "e", models_dir=tmp_path / "m", data_dir=tmp_path, dataset_configs=[cfg_path]
    )
    client = TestClient(create_app(settings))
    r = client.get("/api/research-cases", params={"dataset_id": "mura"})
    assert r.status_code == 200, r.text
    body = r.json()
    assert body["total"] == 2 and body["modality"] == "X-ray" and body["target_level"] == "study"
    hand = next(c for c in body["cases"] if c["n_images"] == 2)
    assert hand["viewer"] == "radiograph" and hand["region"] == "hand" and hand["labels"] == {"abnormal": 1}
    assert hand["planes_available"] == [] and hand["labels"]["abnormal"] == 1
    assert "/" not in hand["case_id"] and "~" in hand["case_id"]
    finger = next(c for c in body["cases"] if c["region"] == "finger")
    assert finger["labels"] == {"abnormal": 0} and finger["n_images"] == 1
    assert client.get("/api/research-cases", params={"dataset_id": "mura", "plane": "axial"}).status_code == 400
    imgs = client.get(f"/api/research-cases/{hand['case_id']}/images").json()
    assert imgs["n_images"] == 2 and imgs["plane_controls"] is False and imgs["synthetic"] is False
    assert [i["label"] for i in imgs["images"]] == ["Image 1", "Image 2"]
    assert all(i["width"] == 28 and i["height"] == 22 for i in imgs["images"])
    f = client.get(imgs["images"][1]["url"])
    assert f.status_code == 200 and f.headers["content-type"] == "image/png" and f.content.startswith(b"\x89PNG")
    assert client.get(f"/api/research-cases/{hand['case_id']}/images/2").status_code == 404
    assert client.get(f"/api/research-cases/{hand['case_id']}/images/-1").status_code == 404
    assert client.get(f"/api/research-cases/{hand['case_id']}/slices", params={"plane": "frontal"}).status_code == 409
    # Demo mode (no research token) must not expose the restricted study images.
    demo = TestClient(create_app(Settings(mode="demo", research_token=None, db_path=tmp_path / "d.db", experiments_dir=tmp_path / "e", models_dir=tmp_path / "m", data_dir=tmp_path, dataset_configs=[cfg_path])))
    assert demo.get("/api/research-cases", params={"dataset_id": "mura"}).status_code == 403
    assert demo.get(f"/api/research-cases/{hand['case_id']}/images").status_code == 403
    assert demo.get(f"/api/research-cases/{hand['case_id']}/images/0").status_code == 403


# --------------------------------------------------------------------------- pagination beyond record 500
class _FakeExam:
    def __init__(self, exam_id: str):
        self.exam_id = exam_id
        self.labels = {"abnormal": 1 if int(exam_id.split("-")[-1]) % 2 == 0 else 0, "acl": 0, "meniscus": 1}
        self.available_planes = ["axial", "coronal", "sagittal"]
        self.missing_planes = []
        self.planes = {p: SimpleNamespace(slices=6) for p in self.available_planes}


def test_case_search_and_pagination_beyond_500_without_materialising_everything():
    from backend.services.cases import CaseService

    exams = [_FakeExam(f"exam-{i:04d}") for i in range(1200)]

    class _Index:
        planes = ["axial", "coronal", "sagittal"]
        labels = ["abnormal", "acl", "meniscus"]
        splits = {"test": exams, "val": [], "train": []}

        def find(self, split, exam_id):
            for e in self.splits.get(split, []):
                if e.exam_id == exam_id:
                    return e
            return None

    cfg = {
        "id": "fake-mrnet",
        "name": "Fake",
        "version": "1.0.0",
        "format": "mrnet",
        "modality": "MRI",
        "public_demo": True,
        "synthetic": True,
        "labels": ["abnormal", "acl", "meniscus"],
    }

    class _Datasets:
        def list_cards(self):
            return [{"id": "fake-mrnet", "status": "available", "access": "public_demo"}]

        def get_config(self, dataset_id):
            return dict(cfg) if dataset_id == "fake-mrnet" else None

        def get_index(self, dataset_id):
            return _Index(), dict(cfg)

    calls = {"n": 0}
    svc = CaseService(Settings(), _Datasets())  # type: ignore[arg-type]

    class _CountingCaseService(CaseService):
        def _case_dict(self, *args, **kwargs):  # type: ignore[override]
            calls["n"] += 1
            return super()._case_dict(*args, **kwargs)

    svc = _CountingCaseService(Settings(), _Datasets())  # type: ignore[arg-type]
    base = {"dataset_id": "fake-mrnet", "split": "test", "label": None, "plane": None, "research_access": True}
    page = svc.list_cases(**base, q="exam-0777", limit=10, offset=0)
    assert page["total"] == 1 and page["cases"][0]["exam_id"] == "exam-0777"
    assert calls["n"] == 1
    # Default order: first page has the first exams in order, total counts all 600 without building dicts for all.
    calls["n"] = 0
    page = svc.list_cases(**base, q=None, limit=5, offset=0)
    assert page["total"] == 1200 and [c["exam_id"] for c in page["cases"]] == [f"exam-{i:04d}" for i in range(5)]
    assert calls["n"] == 5
    page = svc.list_cases(**{**base, "label": "abnormal"}, limit=5, offset=598)
    assert [c["exam_id"] for c in page["cases"]] == ["exam-1196", "exam-1198"] and page["total"] == 600
    # Filter + query beyond record 500: label abnormal keeps even ids; exam-1000 is beyond position 500.
    page = svc.list_cases(**{**base, "label": "abnormal"}, q="exam-1", limit=50, offset=0)
    assert page["total"] == 100 and any(c["exam_id"] == "exam-1000" for c in page["cases"])
    assert all(c["labels"]["abnormal"] == 1 for c in page["cases"])
    # Search for a unique case beyond record 500 with pagination offset.
    assert svc.list_cases(**base, q="exam-1199", limit=10, offset=0)["cases"][0]["exam_id"] == "exam-1199"
    assert svc.list_cases(**base, q="exam-1199", limit=10, offset=10)["cases"] == []


# --------------------------------------------------------------------------- dataset index cache
def test_dataset_index_cache_reuses_unchanged_index_and_refreshes(demo_env, tmp_path, tiny_configs, tiny_root):
    svc = demo_env.client.app.state.services.datasets
    cfg = svc.get_config("tiny-synth")
    e1 = svc._scan(cfg)
    e2 = svc._scan(svc.get_config("tiny-synth"))
    assert e1["index"] is e2["index"] and e1["sig"] == e2["sig"]
    # A directory change invalidates the cache by fingerprint (no fixed 6 s TTL).
    import os
    import time

    train_dir = Path(cfg["root"]) / "train"
    before = e1["index"]
    os.utime(train_dir, None)
    time.sleep(0.01)
    os.utime(train_dir, (time.time() + 5, time.time() + 5))
    e3 = svc._scan(svc.get_config("tiny-synth"))
    assert e3["index"] is not before
    # Explicit refresh requires research access: refused for the public demo, accepted in the research environment.
    assert demo_env.client.post("/api/datasets/tiny-synth/refresh").status_code == 403
    r = demo_env.research_client.post("/api/datasets/tiny-synth/refresh")
    assert r.status_code == 200 and r.json()["refreshed"] is True and r.json()["available"] is True
    # No token and no local research mode: the public demo client uses the research token header only if sent.
    anon = TestClient(create_app(Settings(mode="demo", research_token=None, db_path=tmp_path / "anon.db", experiments_dir=tmp_path / "e", models_dir=tmp_path / "m", data_dir=tmp_path, dataset_configs=[tiny_configs.public])))
    assert anon.post("/api/datasets/tiny-synth/refresh").status_code == 403


# --------------------------------------------------------------------------- CSV safety
def test_csv_cells_are_neutralised_against_formula_injection():
    assert sanitize_csv_cell("=HYPERLINK(\"http://x\",\"click\")").startswith("'=")
    assert sanitize_csv_cell("+1+2").startswith("'+")
    assert sanitize_csv_cell("@SUM(A1)").startswith("'@")
    assert sanitize_csv_cell("\t=1").startswith("'")
    assert sanitize_csv_cell("  =1") .startswith("'")
    # Plain numbers (including negatives) and text stay untouched.
    assert sanitize_csv_cell(-0.25) == -0.25
    assert sanitize_csv_cell("-0.25") == "-0.25"
    assert sanitize_csv_cell("normal") == "normal"
    assert sanitize_csv_cell(None) == ""


def test_feedback_and_analytics_exports_neutralise_formulas(demo_env):
    client = demo_env.client
    r = client.post("/api/feedback", json={"category": "usability", "message": "=cmd|' /C calc'!A0 more text here", "role": "+reviewer"})
    assert r.status_code == 201, r.text
    svc = client.app.state.services.analytics
    csv_text, _, _ = svc.owner_feedback_export("csv")
    assert "'=cmd" in csv_text
    assert "\n+reviewer" not in csv_text and "'+reviewer" in csv_text
    # Comparison CSV export sanitises text cells and keeps numeric cells intact.
    r = client.get("/api/comparison/export", params={"ids": "exp-0001,exp-0002", "format": "csv"})
    assert r.status_code == 200 and r.text.startswith("run_id,")
    assert "=HYPERLINK" not in r.text


# --------------------------------------------------------------------------- comparison reproducibility views
def test_comparison_plan_disagreement_and_repro_package(real_env):
    client = real_env.client
    ids = ",".join(e["id"] for e in real_env.chosen)
    r = client.get("/api/comparison/plan", params={"ids": ids})
    assert r.status_code == 200, r.text
    plan = r.json()
    assert plan["split"] in ("test", "val") and plan["prospective_registration"] is False
    assert plan["primary_outcome"] is None or plan["primary_outcome"]["label"] in ("acl", "abnormal", "meniscus")
    assert isinstance(plan["fixed_factors"], list) and len(plan["fixed_factors"]) >= 10
    assert plan["changed_factors"][0]["factor"] == "slice aggregation"
    assert "not a prospectively registered" in plan["plan_note"].lower() or "not ... preregistered" in plan["plan_note"].lower()
    assert plan["cannot_establish"] and any("clinical" in s.lower() for s in plan["cannot_establish"])
    assert plan["dataset"]["synthetic"] is True
    if len(real_env.chosen) == 2 and plan["matched"] is False:
        assert plan["matched_reasons"]
    # Invalid ids / too few ids are clear validation errors.
    assert client.get("/api/comparison/plan", params={"ids": "exp-9999"}).status_code == 404
    r = client.get("/api/comparison/disagreement", params={"ids": real_env.chosen[0]["id"], "label": "acl"})
    assert r.status_code == 400
    r = client.get("/api/comparison/disagreement", params={"ids": ids, "label": "nope"})
    assert r.status_code == 400
    r = client.get("/api/comparison/disagreement", params={"ids": ids, "label": "acl"})
    assert r.status_code == 200, r.text
    d = r.json()
    assert d["label"] == "acl" and "rule" in d and "teaching_note" in d
    assert d["n_common_exams"] >= 5 and isinstance(d["n_disagreements"], int)
    if d["found"]:
        assert len(d["probs"]) == 2 and len(d["predictions"]) == 2 and d["predictions"][0] != d["predictions"][1]
        assert d["case_id"].startswith("synthetic-") or d["case_id"].startswith("tiny-synth:")
        assert d["workspace_url"].startswith("/workspace?case=")
        assert d["label_source"].startswith("synthetic")
    else:
        assert d["n_disagreements"] == 0 and d["note"]

    # Reproducibility package: sanitised config, metrics with denominators, card, no local paths or weights.
    exp_id = real_env.chosen[0]["id"]
    r = client.get(f"/api/experiments/{exp_id}/repro-package")
    assert r.status_code == 200, r.text
    pkg = r.json()
    assert pkg["schema"] == "orthoscope-repro-package/1.0"
    assert pkg["experiment"]["id"] == exp_id and pkg["experiment"]["seed"] == 42
    assert pkg["task"]["labels"] == ["abnormal", "acl", "meniscus"]
    assert pkg["resolved_config"] is not None
    assert pkg["metrics"] and any(m.get("n_exams") for m in pkg["metrics"].values())
    assert pkg["model_card"]["included"] is True and "research" in (pkg["model_card"]["markdown"] or "").lower() or pkg["model_card"]["included"] is False
    assert pkg["artifacts"]["weights_included"] is False
    assert pkg["license_credits"]["dataset_license"]
    text = r.text
    assert str(real_env.settings.repo_root) not in text and "/workspace/" not in text
    assert "checkpoint" not in (pkg["resolved_config"] or {})
    assert client.get("/api/experiments/exp-9999/repro-package").status_code == 404


def test_comparison_plan_matches_real_synthetic_pair_if_present():
    """Against the repository's own artifacts when they exist: exp-0003 (mean) and exp-0004 (attention) are a matched pair."""
    from research.config import EXPERIMENTS_DIR, REPO_ROOT

    if not (REPO_ROOT / "experiments" / "exp-0004" / "run.json").exists():
        import pytest

        pytest.skip("full synthetic suite artifacts are not present in this checkout")
    import tempfile

    tmp = Path(tempfile.mkdtemp())
    settings = Settings(db_path=tmp / "t.db", experiments_dir=EXPERIMENTS_DIR, models_dir=REPO_ROOT / "models", data_dir=tmp)
    client = TestClient(create_app(settings))
    r = client.get("/api/comparison/plan", params={"ids": "exp-0003,exp-0004"})
    assert r.status_code == 200, r.text
    plan = r.json()
    assert plan["matched"] is True and plan["matched_reasons"] == []
    po = plan["primary_outcome"]
    assert po["label"] == "acl" and po["n_common_exams"] == 40
    assert po["observed_difference"] is not None and po["ci"] is not None
    assert po["n_boot"] == 400 and po["n_boot_valid"] > 0 and po["bootstrap_seed"] is not None
    assert plan["fixed_factors"] and all(f["same"] for f in plan["fixed_factors"])
    assert "attachment" not in json.dumps(plan)  # no weights/exports embedded
    # A three-run or single-run selection is not a matched pair and has no primary outcome.
    for ids in ("exp-0003,exp-0004,exp-0005", "exp-0003"):
        other = client.get("/api/comparison/plan", params={"ids": ids})
        assert other.status_code == 200, other.text
        body = other.json()
        assert body["matched"] is False and body["primary_outcome"] is None
        assert any("exactly two" in reason for reason in body["matched_reasons"])
    # Capabilities point at the full-suite matched pair, not the quick-profile pair.
    cap = client.get("/api/capabilities").json()
    assert cap["matched_comparison"]["experiment_ids"] == ["exp-0003", "exp-0004"]
    assert cap["matched_comparison"]["profile"] == "full"
    assert cap["explanations"]["available"] is True and cap["explanations"]["entries"] > 0
    assert cap["viewable_studies"] == 170
    # A deterministic public pair with at least one threshold disagreement is offered for the lesson activity.
    ex = cap["disagreement_example"]
    assert ex["available"] is True and len(ex["experiment_ids"]) == 2 and ex["n_disagreements"] >= 1
    assert ex["url"].startswith("/compare?ids=") and ex["exam_id"]
    d = client.get("/api/comparison/disagreement", params={"ids": ",".join(ex["experiment_ids"]), "label": "acl"}).json()
    assert d["found"] is True and d["n_disagreements"] == ex["n_disagreements"]


# --------------------------------------------------------------------------- analytics funnel
def test_owner_analytics_funnel_definitions_and_dedupe(demo_env):
    client = demo_env.client
    sid = "test-session-funnel"
    events = [
        ("page_view", "overview", None),
        ("first_image_rendered", "workspace", None),
        ("first_slice_changed", "workspace", None),
        ("lesson_viewed", "learn", {"lesson": "slices"}),
        ("lesson_completed", "learn", {"lesson": "slices"}),
        ("verified_overlay_viewed", "workspace", None),
        ("comparison_opened", "compare", None),
        ("tour_started", "workspace", None),
        ("tour_completed", "workspace", None),
    ]
    for i, (ev, surface, meta) in enumerate(events):
        r = client.post(
            "/api/analytics/events",
            json={"event": ev, "surface": surface, "session_id": sid, "event_id": f"funnel-{i}", "path": "/" if surface == "overview" else f"/{surface}", "meta": meta},
        )
        assert r.status_code == 202, r.text
    # Duplicate event_id is deduplicated server-side.
    dup = client.post("/api/analytics/events", json={"event": "first_image_rendered", "surface": "workspace", "session_id": "other", "event_id": "funnel-1"})
    assert dup.status_code == 202 and dup.json()["deduplicated"] is True
    # Invalid new-surface/event combinations are rejected.
    assert client.post("/api/analytics/events", json={"event": "lesson_completed", "surface": "nope"}).status_code == 422
    data = client.app.state.services.analytics.owner_analytics(None, None)
    funnel = {f["step"]: f for f in data["funnel"]}
    assert list(funnel) == [
        "website_opened", "exploration_started", "image_opened", "structure_identified",
        "comparison_or_lesson_started", "quiz_attempted", "lesson_completed", "feedback_submitted",
    ]
    counts = {key: step["sessions"] for key, step in funnel.items()}
    assert counts == {
        "website_opened": 1, "exploration_started": 1, "image_opened": 1, "structure_identified": 0,
        "comparison_or_lesson_started": 1, "quiz_attempted": 0, "lesson_completed": 1, "feedback_submitted": 0,
    }
    assert funnel["exploration_started"]["share_of_first_stage"] == 1.0
    assert data["activity"]["verified_overlay_viewed"] == 1 and data["activity"]["comparison_opened"] == 1
    assert data["activity"]["tour_started"] == 1 and data["activity"]["tour_completed"] == 1
    assert data["totals"]["tour_sessions_completed"] == 1
    assert data["totals"]["legacy_demo_sessions_completed"] == 0
    assert data["definitions"]["funnel"] and data["definitions"]["engaged_session"] and data["definitions"]["tests_excluded"]
    # CSV export includes the funnel rows.
    csv_text, _, _ = client.app.state.services.analytics.owner_analytics_export(None, None, "csv")
    assert "funnel,lesson_completed,1" in csv_text
