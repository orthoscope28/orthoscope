"""API tests on an isolated demo environment built from a tiny synthetic fixture."""
from __future__ import annotations

import base64
import json

import numpy as np
import pytest

LABELS = ["abnormal", "acl", "meniscus"]


# --------------------------------------------------------------------------- system
def test_health_fields(demo_env):
    r = demo_env.client.get("/api/health")
    assert r.status_code == 200
    body = r.json()
    assert body["status"] == "ok"
    assert body["mode"] == "demo"
    assert body["research_access"] is False
    assert body["research_access_configured"] is True  # a token is configured on the test settings
    assert body["datasets_available"] == 2
    assert body["experiments_completed"] == 3
    assert isinstance(body["uptime_s"], (int, float)) and isinstance(body["time"], str)
    rr = demo_env.research_client.get("/api/health")
    assert rr.json()["research_access"] is True


def test_unknown_route_returns_structured_error(demo_env):
    r = demo_env.client.get("/api/does-not-exist")
    assert r.status_code == 404
    body = r.json()
    assert body["error"]["code"] == "not_found"
    assert isinstance(body["error"]["message"], str) and body["error"]["message"]


def test_overview_computed_from_stored_data(demo_env):
    r = demo_env.client.get("/api/overview")
    assert r.status_code == 200
    body = r.json()
    assert "not intended for medical diagnosis" in body["disclaimer"]
    stats = body["stats"]
    assert stats["experiments_completed"] == 3
    assert stats["experiments_queued"] == 1
    assert stats["experiments_running"] == 0
    assert stats["datasets_available"] == 2
    assert stats["synthetic_datasets"] == 2
    assert stats["models_available"] == 0
    ds = body["data_status"]
    assert ds["has_synthetic_dataset"] is True
    assert ds["has_real_dataset"] is False
    assert ds["has_trained_models"] is False
    assert any("SYNTHETIC" in m for m in ds["messages"])
    latest = body["latest_evaluation"]
    assert latest["experiment_id"] == "exp-0004"  # most recently completed, not a ranking
    assert latest["synthetic"] is True
    assert latest["split"] == "test"
    assert set(latest["per_label"]) == set(LABELS)
    assert latest["macro"]["auroc"] is not None
    assert body["training_status"][0]["experiment_id"] == "exp-0004"
    assert [a["experiment_id"] for a in body["recent_activity"]][:2] == ["exp-0004", "exp-0003"]
    assert any(d["dataset_id"] == "tiny-synth" for d in body["dataset_distribution"])
    assert isinstance(body["announcements"], list) and len(body["announcements"]) >= 1


def test_validation_summary(demo_env):
    r = demo_env.client.get("/api/validation/summary")
    assert r.status_code == 200
    body = r.json()
    items = {i["id"]: i for i in body["tripod_ai"]}
    assert len(items) == 14
    assert all(i["status"] in ("addressed", "partial", "missing", "not_applicable") for i in body["tripod_ai"])
    assert items["T9"]["status"] == "missing"  # no demographic subgroup analysis possible
    assert items["T10"]["status"] == "missing"  # no external validation
    assert items["T11"]["status"] == "partial"  # synthetic data only
    assert items["T2"]["status"] == "addressed"
    assert body["data_status"]["synthetic_only"] is True
    assert body["data_status"]["has_completed_experiments"] is True
    assert body["external_validation"]["performed"] is False
    assert body["subgroups"]["available"] is False
    assert len(body["calibration_summary"]) == 3
    for row in body["calibration_summary"]:
        assert row["synthetic"] is True
        assert set(row["per_label"]) == set(LABELS)
    assert len(body["robustness_summary"]) == 3
    assert all(c["id"] != "clean" for row in body["robustness_summary"] for c in row["conditions"])
    assert any("SYNTHETIC" in lim for lim in body["limitations_overview"])
    assert body["error_analysis"]["endpoint"] == "/api/experiments/{id}/errors"


# --------------------------------------------------------------------------- datasets
def test_dataset_cards(demo_env):
    r = demo_env.client.get("/api/datasets")
    assert r.status_code == 200
    cards = {c["id"]: c for c in r.json()["datasets"]}
    assert set(cards) == {"tiny-synth", "tiny-restricted"}
    pub = cards["tiny-synth"]
    assert pub["status"] == "available" and pub["access"] == "public_demo" and pub["restricted"] is False
    assert pub["synthetic"] is True and pub["summary_available"] is True
    assert pub["counts"]["total_exams"] == 22
    assert pub["counts"]["splits"] == {"train": 10, "val": 6, "test": 6}
    assert pub["integrity"]["files_malformed"] == 0
    assert pub["integrity"]["files_ok"] + pub["integrity"]["files_missing"] == 22 * 3
    assert pub["integrity"]["full_content_check"] is False
    assert pub["disjoint"] is True
    assert pub["preprocessing_preview"] is not None
    res = cards["tiny-restricted"]
    assert res["status"] == "available" and res["access"] == "restricted_local" and res["restricted"] is True
    assert res["access_note"]


def test_dataset_summary_public_and_restricted(demo_env):
    r = demo_env.client.get("/api/datasets/tiny-synth/summary")
    assert r.status_code == 200
    body = r.json()
    assert body["available"] is True and body["dataset_id"] == "tiny-synth"
    assert body["total_exams"] == 22
    assert len(body["exams"]) == 22
    assert body["splits"]["test"]["n_exams"] == 6
    assert body["preprocessing_preview"] is not None
    assert body["integrity"]["full_content_check"] is False

    # restricted dataset is refused in demo mode, also for a wrong token
    for headers in ({}, {"X-Research-Token": "wrong"}):
        r = demo_env.client.get("/api/datasets/tiny-restricted/summary", headers=headers)
        assert r.status_code == 403
        assert r.json()["error"]["code"] == "research_access_required"
    # Demo isolation comes before token checks: a token cannot unlock research data from demo mode.
    assert demo_env.client.get("/api/datasets/tiny-restricted/summary", headers={"X-Research-Token": "s3cret-token"}).status_code == 403
    # The research-mode environment grants access.
    assert demo_env.research_client.get("/api/datasets/tiny-restricted/summary").status_code == 200
    # unknown dataset
    assert demo_env.client.get("/api/datasets/nope/summary").status_code == 404
    assert demo_env.client.get("/api/datasets/nope/summary").json()["error"]["code"] == "not_found"


# --------------------------------------------------------------------------- cases & slices
def test_research_cases_listing_and_filters(demo_env):
    r = demo_env.client.get("/api/research-cases")
    assert r.status_code == 200
    body = r.json()
    assert body["dataset_id"] == "tiny-synth" and body["synthetic"] is True and body["public_demo"] is True
    assert body["total"] == 22 and len(body["cases"]) == 22
    assert body["cases"][0]["split"] == "test"  # test first, then val, then train
    assert body["access_note"]

    r = demo_env.client.get("/api/research-cases", params={"split": "val", "label": "acl"})
    body = r.json()
    assert body["total"] >= 1
    assert all(c["split"] == "val" and c["labels"]["acl"] == 1 for c in body["cases"])

    r = demo_env.client.get("/api/research-cases", params={"limit": 3, "offset": 2})
    assert r.json()["total"] == 22 and len(r.json()["cases"]) == 3

    assert demo_env.client.get("/api/research-cases", params={"label": "bad"}).status_code == 400
    assert demo_env.client.get("/api/research-cases", params={"plane": "pet"}).status_code == 400
    assert demo_env.client.get("/api/research-cases", params={"split": "hidden"}).status_code == 400
    assert demo_env.client.get("/api/research-cases", params={"dataset_id": "nope"}).status_code == 404

    # restricted dataset cases
    assert demo_env.client.get("/api/research-cases", params={"dataset_id": "tiny-restricted"}).status_code == 403
    rr = demo_env.research_client.get("/api/research-cases", params={"dataset_id": "tiny-restricted"})
    assert rr.status_code == 200 and rr.json()["total"] == 22


def test_slices_raw_and_preprocessed_decode(demo_env):
    cases = demo_env.client.get("/api/research-cases", params={"split": "test"}).json()["cases"]
    case = next(c for c in cases if not c["missing_planes"])
    cid = case["case_id"]
    raw_n = case["slices"]["axial"]

    r = demo_env.client.get(f"/api/research-cases/{cid}/slices", params={"plane": "axial", "view": "raw"})
    assert r.status_code == 200
    body = r.json()
    assert body["encoding"] == "uint16-le-base64"
    assert body["shape"] == [raw_n, 32, 32]
    assert body["n_slices"] == raw_n and body["plane"] == "axial" and body["plane_display"] == "Axial"
    assert body["view"] == "raw" and body["preprocessing"] is None
    assert body["dtype"] == "float32"
    assert body["scale"]["data_min"] <= body["scale"]["data_max"]
    raw = base64.b64decode(body["data"])
    assert len(raw) == raw_n * 32 * 32 * 2
    quant = np.frombuffer(raw, dtype="<u2").reshape(body["shape"])
    values = quant.astype(np.float64) / 65535.0 * (body["scale"]["data_max"] - body["scale"]["data_min"]) + body["scale"]["data_min"]
    assert values.min() >= -1e-3 and values.max() <= 1.0 + 1e-3

    r = demo_env.client.get(f"/api/research-cases/{cid}/slices", params={"plane": "axial", "view": "preprocessed"})
    assert r.status_code == 200
    body = r.json()
    assert body["view"] == "preprocessed" and body["dtype"] == "float32"
    assert body["shape"] == [min(raw_n, 9), 80, 80]
    pp = body["preprocessing"]
    assert pp is not None and pp["applied_input_size"] == 80 and pp["max_slices"] == 9
    assert "percentile" in pp["description"].lower()
    raw = base64.b64decode(body["data"])
    assert len(raw) == int(np.prod(body["shape"])) * 2
    arr = np.frombuffer(raw, dtype="<u2").reshape(body["shape"])
    assert arr.max() <= 65535
    decoded = arr.astype(np.float64) / 65535.0
    assert decoded.min() >= 0.0 and decoded.max() <= 1.0
    # percentile normalization saturates at both ends of the stack for typical phantom slices
    assert decoded.max() > 0.5


def test_slices_validation_and_errors(demo_env):
    cases = demo_env.client.get("/api/research-cases", params={"split": "test"}).json()["cases"]
    cid = cases[0]["case_id"]
    assert demo_env.client.get(f"/api/research-cases/{cid}/slices").status_code == 400  # plane required
    assert demo_env.client.get(f"/api/research-cases/{cid}/slices", params={"plane": "axial", "view": "mri"}).status_code == 400
    assert demo_env.client.get(f"/api/research-cases/{cid}/slices", params={"plane": "pet"}).status_code == 400
    bad = demo_env.client.get("/api/research-cases/tiny-synth:test:999999/slices", params={"plane": "axial"})
    assert bad.status_code == 404 and bad.json()["error"]["code"] == "not_found"
    assert demo_env.client.get("/api/research-cases/not-a-case/slices", params={"plane": "axial"}).status_code == 404

    # choose a test exam that has the axial plane available
    axial_exam = next(e.exam_id for e in demo_env.tiny_index.index.splits["test"] if "axial" in e.available_planes)
    restricted_cid = f"tiny-restricted:test:{axial_exam}"
    assert demo_env.client.get(f"/api/research-cases/{restricted_cid}/slices", params={"plane": "axial"}).status_code == 403
    assert demo_env.research_client.get(f"/api/research-cases/{restricted_cid}/slices", params={"plane": "axial"}).status_code == 200

    # missing plane -> 404 plane_unavailable
    index = demo_env.tiny_index.index
    missing = next((e for e in index.all_exams() if e.missing_planes), None)
    if missing is not None:
        split = next(s for s, exams in index.splits.items() if missing in exams)
        r = demo_env.client.get(f"/api/research-cases/tiny-synth:{split}:{missing.exam_id}/slices", params={"plane": missing.missing_planes[0]})
        assert r.status_code == 404
        err = r.json()["error"]
        assert err["code"] == "plane_unavailable"
        assert missing.missing_planes[0] in err["details"]["missing_planes"]


# --------------------------------------------------------------------------- experiments
def test_experiments_list_and_detail(demo_env):
    r = demo_env.client.get("/api/experiments")
    assert r.status_code == 200
    items = r.json()["experiments"]
    assert [e["id"] for e in items] == ["exp-0004", "exp-0003", "exp-0002", "exp-0001"]
    s1 = next(e for e in items if e["id"] == "exp-0001")
    assert s1["status"] == "completed" and s1["synthetic"] is True and s1["restricted"] is False
    assert s1["has_explanations"] is False and s1["has_exports"] is False
    assert "has_experiments_exports" not in s1
    assert "config" not in s1 and "metrics" not in s1 and "figures" not in json.dumps(s1.get("artifacts"))
    queued = next(e for e in items if e["id"] == "exp-0003")
    assert queued["status"] == "queued" and "exports" in queued

    assert len(demo_env.client.get("/api/experiments", params={"status": "completed"}).json()["experiments"]) == 3
    assert [e["id"] for e in demo_env.client.get("/api/experiments", params={"tag": "api-queued"}).json()["experiments"]] == ["exp-0003"]
    assert len(demo_env.client.get("/api/experiments", params={"synthetic": "false"}).json()["experiments"]) == 0

    r = demo_env.client.get("/api/experiments/exp-0001")
    assert r.status_code == 200
    detail = r.json()
    assert detail["status"] == "completed"
    assert set(detail["links"]) >= {"self", "metrics", "figures", "errors", "export_csv", "export_json", "export_pdf", "export_config", "export_figures", "export_predictions"}
    assert len(detail["exports"]) == 6 and all(e["available"] is False for e in detail["exports"])
    fig = detail["artifacts"]["figures"][0]
    assert fig["png_url"] == "/api/experiments/exp-0001/figures/roc_test.png"
    assert fig["svg_url"] == "/api/experiments/exp-0001/figures/roc_test.svg"
    assert "metrics" in detail and "robustness" in detail and "config" in detail
    assert detail["runtime"]["checkpoint_size_mb"] == 0.1
    # legacy record stored runtime.model_checkpoint_size_mb only; the API exposes checkpoint_size_mb as well
    d2 = demo_env.client.get("/api/experiments/exp-0002").json()
    assert d2["runtime"]["checkpoint_size_mb"] == 0.1 and d2["runtime"]["model_checkpoint_size_mb"] == 0.1
    assert demo_env.client.get("/api/experiments/exp-9999").status_code == 404


def test_experiment_metrics_and_errors(demo_env):
    r = demo_env.client.get("/api/experiments/exp-0001/metrics")
    assert r.status_code == 200
    m = r.json()
    assert m["status"] == "completed" and m["primary_split"] == "test"
    assert m["available_splits"] == ["test"]
    assert set(m["splits"]) == {"test"}
    assert set(m["splits"]["test"]["per_label"]) == set(LABELS)
    assert set(m["threshold_selection"]) == set(LABELS)
    assert len(m["history"]) == 1 and m["history"][0]["epoch"] == 1
    assert m["robustness"]["base_split"] == "test"

    q = demo_env.client.get("/api/experiments/exp-0003/metrics").json()
    assert q["status"] == "queued" and q["available_splits"] == [] and "message" in q

    r = demo_env.client.get("/api/experiments/exp-0001/errors")
    assert r.status_code == 200
    err = r.json()
    assert err["split"] == "test" and err["n_exams"] == 6 and err["synthetic"] is True and err["public_demo"] is True
    assert err["available_splits"] == ["test"]
    assert err["labels"] == LABELS and len(err["notes"]) >= 3
    assert any("Demographic" in n or "demographic" in n for n in err["notes"])
    for label in LABELS:
        block = err["per_label"][label]
        assert set(block["counts"]) == {"TP", "TN", "FP", "FN"}
        assert sum(block["counts"].values()) == 6
        for key, outcome in (("false_positives", "FP"), ("false_negatives", "FN"), ("true_positives", "TP"), ("true_negatives", "TN")):
            assert all(c["outcome"] == outcome for c in block[key])
            assert all(c["case_id"].startswith("tiny-synth:test:") for c in block[key])
        assert all(c["margin"] <= 0.1001 for c in block["close_to_threshold"])
    assert demo_env.client.get("/api/experiments/exp-0001/errors", params={"split": "val"}).status_code == 404
    assert demo_env.client.get("/api/experiments/exp-0003/errors").status_code == 409

    # restricted experiment: error analysis needs research access
    assert demo_env.client.get("/api/experiments/exp-0004/errors").status_code == 403
    assert demo_env.research_client.get("/api/experiments/exp-0004/errors").status_code == 200


def test_figures_and_export_errors(demo_env):
    r = demo_env.client.get("/api/experiments/exp-0001/figures")
    assert r.status_code == 200
    figs = r.json()["figures"]
    assert len(figs) == 1 and figs[0]["id"] == "roc_test"
    r = demo_env.client.get("/api/experiments/exp-0001/figures/roc_test.png")
    assert r.status_code == 200 and r.headers["content-type"] == "image/png"
    r = demo_env.client.get("/api/experiments/exp-0001/figures/roc_test.svg")
    assert r.status_code == 200 and r.headers["content-type"].startswith("image/svg+xml")
    assert demo_env.client.get("/api/experiments/exp-0001/figures/run.json").status_code == 404
    assert demo_env.client.get("/api/experiments/exp-0001/figures/..%2Frun.json").status_code == 404
    assert demo_env.client.get("/api/experiments/exp-0001/figures/missing.png").status_code == 404
    # a queued experiment has no figures
    assert demo_env.client.get("/api/experiments/exp-0003/figures/roc_test.png").status_code == 404

    r = demo_env.client.get("/api/experiments/exp-0001/export", params={"format": "csv"})
    assert r.status_code == 404 and r.json()["error"]["code"] == "not_found"
    r = demo_env.client.get("/api/experiments/exp-0001/export", params={"format": "xlsx"})
    assert r.status_code == 400
    err = r.json()["error"]
    assert err["code"] == "validation_error" and "csv" in err["details"]["allowed"]
    # predictions export of a restricted run is refused in demo mode
    r = demo_env.client.get("/api/experiments/exp-0004/export", params={"format": "predictions"})
    assert r.status_code == 403 and r.json()["error"]["code"] == "research_access_required"


def test_comparison_and_export(demo_env):
    r = demo_env.client.get("/api/comparison", params={"ids": "exp-0001,exp-0002"})
    assert r.status_code == 200
    comp = r.json()
    assert comp["split"] == "test" and comp["n_experiments"] == 2
    assert len(comp["rows"]) == 2
    ids = [row["run_id"] for row in comp["rows"]]
    assert ids == ["exp-0001", "exp-0002"]
    assert all(row["macro_auroc"] is not None for row in comp["rows"])
    assert isinstance(comp["pairwise"], list) and len(comp["pairwise"]) >= 3
    p0 = comp["pairwise"][0]
    assert {"a", "b", "label", "diff", "ci", "p_value", "n_common_exams"} <= set(p0)
    assert p0["n_common_exams"] == 6
    assert len(comp["seed_aggregates"]) == 2
    assert comp["aligned"] in (True, False) and isinstance(comp["alignment_note"], str)

    r = demo_env.client.get("/api/comparison/export", params={"ids": "exp-0001,exp-0002", "format": "csv"})
    assert r.status_code == 200 and r.headers["content-type"].startswith("text/csv")
    assert "attachment" in r.headers.get("content-disposition", "")
    assert "run_id" in r.text and "exp-0001" in r.text and "exp-0002" in r.text
    r = demo_env.client.get("/api/comparison/export", params={"ids": "exp-0001,exp-0002", "format": "json"})
    assert r.status_code == 200
    parsed = json.loads(r.text)
    assert parsed["n_experiments"] == 2

    # errors
    r = demo_env.client.get("/api/comparison", params={"ids": "exp-0001,exp-9999"})
    assert r.status_code == 404
    assert r.json()["error"]["details"]["missing"] == ["exp-9999"]
    r = demo_env.client.get("/api/comparison", params={"ids": "exp-0001,exp-0003"})
    assert r.status_code == 404 and r.json()["error"]["details"]["not_completed"] == ["exp-0003"]
    r = demo_env.client.get("/api/comparison", params={"ids": "exp-0001,exp-0002,exp-0004,x1,x2,x3,x4,x5,x6"})
    assert r.status_code == 400
    assert demo_env.client.get("/api/comparison", params={"ids": " "}).status_code == 400
    assert demo_env.client.get("/api/comparison/export", params={"ids": "exp-0001", "format": "pdf"}).status_code == 400


# --------------------------------------------------------------------------- presets & queuing
def test_presets_and_queue_requires_research_access(demo_env):
    r = demo_env.client.get("/api/experiments/presets")
    assert r.status_code == 200
    presets = r.json()["presets"]
    assert len(presets) >= 3 and {"baseline", "mrnet_style", "attention_resnet"} <= {p["id"] for p in presets}
    assert r.json()["requires_research_access"] is True

    body = {"preset_id": "baseline", "name": "Queued from test", "seed": 7}
    r = demo_env.client.post("/api/experiments", json=body)
    assert r.status_code == 403 and r.json()["error"]["code"] == "research_access_required"
    assert demo_env.client.post("/api/experiments", json=body, headers={"X-Research-Token": "wrong"}).status_code == 403

    # Even a valid research token cannot queue work in demo mode; only the research deployment can.
    assert demo_env.client.post("/api/experiments", json=body, headers={"X-Research-Token": "s3cret-token"}).status_code == 403
    r = demo_env.research_client.post("/api/experiments", json=body)
    assert r.status_code == 201
    out = r.json()
    assert out["experiment"]["status"] == "queued"
    assert out["experiment"]["name"] == "Queued from test"
    exp_id = out["experiment"]["id"]
    assert out["execute_command"] == f"python -m research.experiments.queue --id {exp_id}"
    assert "research environment" in out["note"]
    # queued record exists on disk and in the API; no training was started
    detail = demo_env.research_client.get(f"/api/experiments/{exp_id}").json()
    assert detail["status"] == "queued" and detail["seed"] == 7
    # the queued record was written inside the isolated environment only; no training was started
    assert (demo_env.exp_root / exp_id / "run.json").exists()
    assert "queue" not in detail["artifacts"]

    r = demo_env.research_client.post("/api/experiments", json={"preset_id": "attention_resnet_mean", "seed": 99})
    assert r.status_code == 201
    created = r.json()["experiment"]
    assert created["model"]["aggregation"] == "mean" and created["seed"] == 99
    assert created["id"] == "exp-0006"
    assert created["tags"][-1] == "api-queued"
    # each queued record is stored inside the configured experiments directory only
    assert (demo_env.exp_root / exp_id / "config.yaml").exists()
    assert (demo_env.exp_root / "exp-0006" / "run.json").exists()
    assert len(demo_env.client.get("/api/experiments", params={"status": "queued"}).json()["experiments"]) == 3

    r = demo_env.research_client.post("/api/experiments", json={"preset_id": "does-not-exist"})
    assert r.status_code == 400 and r.json()["error"]["code"] == "validation_error"
    r = demo_env.research_client.post("/api/experiments", json={"preset_id": "baseline", "seed": -1})
    assert r.status_code == 422
    assert r.json()["error"]["code"] == "request_validation_error"


# --------------------------------------------------------------------------- models (empty env)
def test_models_empty_and_not_found(demo_env):
    r = demo_env.client.get("/api/models")
    assert r.status_code == 200 and r.json() == {"models": []}
    assert demo_env.client.get("/api/models/tiny-baseline/card").status_code == 404
    assert demo_env.client.get("/api/models/tiny-baseline/explanations").status_code == 404
    assert demo_env.client.get("/api/models/tiny-baseline/explanations/whatever/overlay").status_code == 404
    assert demo_env.client.get("/api/models/tiny-baseline/explanations/whatever/figure").status_code == 404


# --------------------------------------------------------------------------- feedback & analytics
def test_feedback_and_analytics(demo_env):
    r = demo_env.client.post("/api/feedback", json={"category": "scientific", "message": "Please report calibration on real MRNet data.", "role": "researcher"})
    assert r.status_code == 201
    body = r.json()
    assert body["ok"] is True and isinstance(body["id"], int)
    assert demo_env.client.post("/api/feedback", json={"category": "scientific", "message": "short"}).status_code == 422
    r = demo_env.client.post("/api/feedback", json={"category": "nonsense", "message": "A valid length message here."})
    assert r.status_code == 422 and r.json()["error"]["code"] == "request_validation_error"

    for event in ({"event": "page_view", "surface": "overview"}, {"event": "download", "surface": "download", "meta": {"format": "csv"}}, {"event": "page_view", "surface": "compare"}):
        r = demo_env.client.post("/api/analytics/events", json=event)
        assert r.status_code == 202 and r.json()["ok"] is True
    assert demo_env.client.post("/api/analytics/events", json={"event": "page_view", "surface": "nowhere"}).status_code == 422

    r = demo_env.client.get("/api/analytics/summary")
    assert r.status_code == 200
    s = r.json()
    assert s["totals"]["page_views"] == 2 and s["totals"]["downloads"] == 1 and s["totals"]["feedback_count"] == 1
    assert s["totals"]["events_total"] == 3
    assert s["by_surface"]["overview"] == 1
    assert s["feedback_by_category"]["scientific"] == 1
    assert "Aggregate counts only" in s["note"]
    assert len(s["daily"]) == 1 and s["daily"][0]["count"] == 3
    assert "url" in s["github"] and s["github"]["url"].startswith("http")


# --------------------------------------------------------------------------- docs
def test_docs_manifest_and_pages(demo_env):
    r = demo_env.client.get("/api/docs")
    assert r.status_code == 200
    docs = r.json()["docs"]
    assert len(docs) == 30
    assert [d["order"] for d in docs] == sorted(d["order"] for d in docs)
    slugs = {d["slug"] for d in docs}
    assert {"overview", "methodology", "dataset-setup", "installation", "training", "evaluation", "reproduction", "validation", "model-cards", "architecture", "privacy", "citations", "ai-disclosure", "contributing", "roadmap"} <= slugs
    assert {"anatomy", "datasets", "tasks", "analytics", "feedback", "glossary", "security", "deployment", "design", "demo-script"} <= slugs
    assert {"feature-status", "improvement-cycle-2026-12", "analytics-access", "pilot-kit", "uptime-monitoring"} <= slugs
    for d in docs:
        assert set(d) == {"slug", "title", "description", "order", "filename"}
        page = demo_env.client.get(f"/api/docs/{d['slug']}")
        assert page.status_code == 200
        body = page.json()
        assert body["slug"] == d["slug"] and len(body["markdown"]) > 200
        assert body["updated_at"]
    privacy = demo_env.client.get("/api/docs/privacy").json()
    assert "Privacy" in privacy["markdown"] and "upload" in privacy["markdown"].lower()
    scope = demo_env.client.get("/api/docs/dataset-setup").json()["markdown"]
    assert "MRNet" in scope and "1,370" in scope and "not redistributed" in scope.lower() or "never downloaded" in scope.lower()
    assert demo_env.client.get("/api/docs/unknown-page").status_code == 404
    assert demo_env.client.get("/api/docs/../secret").status_code == 404
    assert demo_env.client.get("/api/docs/Bad_Slug").status_code == 404
