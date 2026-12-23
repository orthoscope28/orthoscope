"""API tests against copies of real suite artifacts (skipped when the suite has not been run)."""
from __future__ import annotations

import base64
import json

import numpy as np
import pytest

LABELS = ["abnormal", "acl", "meniscus"]


def _require_full_suite_artifacts(real_env):
    """These contract tests describe the 15-run full suite (40 test exams, 80 px input).

    A checkout bootstrapped only with `bootstrap_demo.py --profile quick` has two
    quick-profile runs on a 12-exam split; skip instead of failing on those sizes.
    """
    dataset_ids = {(e.get("dataset") or {}).get("id") for e in real_env.chosen}
    if dataset_ids == {"synthetic-mrnet-quick"}:
        pytest.skip("full synthetic suite artifacts are not present in this checkout (quick profile only)")


def test_real_models_and_cards(real_env):
    client = real_env.client
    assert real_env.models, "at least one registered model should be copied"
    r = client.get("/api/models")
    assert r.status_code == 200
    models = r.json()["models"]
    assert len(models) >= 1
    m = models[0]
    for key in ("model_id", "version", "run_id", "architecture", "params", "aggregation", "planes", "dataset", "checkpoint_sha256", "metrics_summary", "has_explanations", "restricted", "version_history"):
        assert key in m, key
    assert m["dataset"]["synthetic"] is True

    for entry in real_env.models:
        r = client.get(f"/api/models/{entry['model_id']}/card", params={"version": entry["version"]})
        assert r.status_code == 200
        card = r.json()
        assert card["model_id"] == entry["model_id"] and card["version"] == entry["version"]
        assert len(card["markdown"]) > 500
        assert "not intended for medical diagnosis" in card["disclaimer"].lower() or "research and educational purposes only" in card["disclaimer"].lower()
        assert card["external_validation"]["performed"] is False
        assert card["architecture"]["architecture"] == entry["architecture"]
        assert card["training_data"]["synthetic"] is True
        assert card["performance"], "card should contain measured performance"
        assert isinstance(card["limitations"], list) and card["limitations"]
        assert "AI" in card["ai_disclosure"] or "AI" in card.get("ai_disclosure", "")
    assert client.get("/api/models/no-such-model/card").status_code == 404
    assert client.get("/api/models/" + real_env.models[0]["model_id"] + "/card", params={"version": "v999"}).status_code == 404


def test_real_explanations_overlay_and_figures(real_env):
    _require_full_suite_artifacts(real_env)
    client = real_env.client
    models = client.get("/api/models").json()["models"]
    target = next((m for m in models if m.get("has_explanations")), None)
    if target is None:
        pytest.skip("no copied model has a precomputed explanation gallery")
    mid, ver = target["model_id"], target["version"]
    r = client.get(f"/api/models/{mid}/explanations", params={"version": ver})
    assert r.status_code == 200
    gal = r.json()
    assert gal["total"] == len(gal["entries"]) and gal["total"] > 0
    assert gal["model_id"] == mid and gal["version"] == ver
    assert "not" in gal["disclaimer"].lower() or "sensitivity" in gal["disclaimer"].lower()
    assert gal["split"] in ("test", "val")
    first = gal["entries"][0]
    for key in ("explain_id", "case_id", "exam_id", "label", "plane", "outcome", "prob", "threshold", "slice_influence", "n_slices", "overlay_png_url", "overlay_svg_url", "heatmap_url"):
        assert key in first, key
    assert first["overlay_png_url"].startswith(f"/api/models/{mid}/explanations/")
    assert any(c.get("explain_id") for c in gal["available_cases"])
    assert set(gal["available_labels"]) <= set(LABELS)

    # filtering
    r = client.get(f"/api/models/{mid}/explanations", params={"version": ver, "label": first["label"], "plane": first["plane"]})
    filtered = r.json()
    assert filtered["total"] >= 1 and all(e["label"] == first["label"] and e["plane"] == first["plane"] for e in filtered["entries"])
    r = client.get(f"/api/models/{mid}/explanations", params={"version": ver, "case_id": first["case_id"], "label": first["label"], "plane": first["plane"]})
    assert any(e["explain_id"] == first["explain_id"] for e in r.json()["entries"])

    # overlay heatmaps decode to n_slices x 80 x 80 uint8
    r = client.get(first["heatmap_url"])
    assert r.status_code == 200
    ov = r.json()
    assert ov["encoding"] == "uint8-base64" and ov["explain_id"] == first["explain_id"]
    raw = base64.b64decode(ov["heatmaps"])
    arr = np.frombuffer(raw, dtype=np.uint8).reshape(ov["shape"])
    assert list(arr.shape) == [ov["n_slices"], 80, 80]
    assert list(ov["input_shape"]) == [80, 80]
    assert len(ov["slice_influence"]) == ov["n_slices"]

    # PNG / SVG renderings
    r = client.get(first["overlay_png_url"])
    assert r.status_code == 200 and r.headers["content-type"] == "image/png"
    assert r.content.startswith(b"\x89PNG")
    r = client.get(first["overlay_svg_url"])
    assert r.status_code == 200 and r.headers["content-type"].startswith("image/svg+xml")
    assert b"<svg" in r.content[:200]
    base = f"/api/models/{mid}/explanations/{first['explain_id']}/figure"
    assert client.get(base, params={"format": "bmp"}).status_code == 400
    assert client.get(base, params={"version": "v999"}).status_code == 404
    assert client.get(f"/api/models/{mid}/explanations/nope/figure").status_code == 404


def test_real_experiment_exports_and_figures(real_env):
    _require_full_suite_artifacts(real_env)
    client = real_env.client
    exp_id = real_env.chosen[0]["id"]
    r = client.get(f"/api/experiments/{exp_id}")
    assert r.status_code == 200
    detail = r.json()
    assert detail["status"] == "completed"
    assert detail["synthetic"] is True
    exports = {e["format"]: e for e in detail["exports"]}
    assert set(exports) == {"csv", "json", "pdf", "config", "figures", "predictions"}
    assert all(e["available"] for e in exports.values()), exports
    expected_types = {
        "csv": "text/csv",
        "json": "application/json",
        "pdf": "application/pdf",
        "config": "text/yaml",
        "figures": "application/zip",
        "predictions": "application/zip",
    }
    for fmt, ctype in expected_types.items():
        r = client.get(f"/api/experiments/{exp_id}/export", params={"format": fmt})
        assert r.status_code == 200, fmt
        assert r.headers["content-type"].startswith(ctype), (fmt, r.headers["content-type"])
        assert "attachment" in r.headers.get("content-disposition", "")
        if fmt == "csv":
            assert r.text.startswith("split,label") and "auroc" in r.text
        if fmt == "json":
            payload = json.loads(r.content)
            assert isinstance(payload, dict) and payload.get("experiment", {}).get("id") == exp_id
            assert "metrics" in payload or "results" in payload
        if fmt == "pdf":
            assert r.content.startswith(b"%PDF")
        if fmt in ("figures", "predictions"):
            assert r.content.startswith(b"PK")

    figs = client.get(f"/api/experiments/{exp_id}/figures").json()["figures"]
    assert len(figs) >= 3
    for fig in figs[:2]:
        rp = client.get(fig["png_url"])
        assert rp.status_code == 200 and rp.content.startswith(b"\x89PNG")
        rs = client.get(fig["svg_url"])
        assert rs.status_code == 200 and rs.headers["content-type"].startswith("image/svg+xml")

    err = client.get(f"/api/experiments/{exp_id}/errors").json()
    assert err["split"] in ("test", "val")
    assert err["n_exams"] >= 30
    assert err["per_label"]["acl"]["counts"]["TP"] + err["per_label"]["acl"]["counts"]["TN"] + err["per_label"]["acl"]["counts"]["FP"] + err["per_label"]["acl"]["counts"]["FN"] == err["n_exams"]


def test_real_comparison(real_env):
    _require_full_suite_artifacts(real_env)
    client = real_env.client
    ids = ",".join(e["id"] for e in real_env.chosen)
    r = client.get("/api/comparison", params={"ids": ids, "n_boot": 80})
    assert r.status_code == 200
    comp = r.json()
    assert comp["n_experiments"] == len(real_env.chosen)
    assert len(comp["rows"]) == len(real_env.chosen)
    row = comp["rows"][0]
    for key in ("run_id", "macro_auroc", "macro_brier", "macro_ece", "per_label", "robustness", "seed", "synthetic"):
        assert key in row, key
    assert row["synthetic"] is True
    assert row["n_eval_exams"] == 40
    assert set(row["per_label"]) == set(LABELS)
    assert len(comp["pairwise"]) >= 3
    assert all("n_common_exams" in p for p in comp["pairwise"])
    r = client.get("/api/comparison/export", params={"ids": ids, "format": "csv"})
    assert r.status_code == 200 and "run_id" in r.text
    r = client.get("/api/comparison/export", params={"ids": ids, "format": "json"})
    parsed = json.loads(r.text)
    assert parsed["n_experiments"] == len(real_env.chosen)


def test_real_overview_validation_and_mrnet_card(real_env):
    _require_full_suite_artifacts(real_env)
    client = real_env.client
    ov = client.get("/api/overview").json()
    assert ov["latest_evaluation"] is not None
    latest = ov["latest_evaluation"]
    assert latest["synthetic"] is True and latest["split"] in ("test", "val") and latest["n_eval_exams"] >= 30
    assert set(latest["per_label"]) == set(LABELS)
    assert ov["stats"]["models_available"] >= 1
    assert ov["stats"]["experiments_completed"] >= 2
    assert "title" in ov["announcements"][0]
    val = client.get("/api/validation/summary").json()
    assert len(val["calibration_summary"]) >= 2
    assert len(val["robustness_summary"]) >= 2
    assert val["data_status"]["synthetic_only"] is True

    cards = {c["id"]: c for c in client.get("/api/datasets").json()["datasets"]}
    assert "synthetic-mrnet" in cards and "mrnet" in cards
    assert cards["mrnet"]["synthetic"] is False and cards["mrnet"]["public_demo"] is False
    if cards["mrnet"]["status"] == "available":
        assert cards["mrnet"]["access"] == "restricted_local"
    else:
        assert cards["mrnet"]["access"] == "registration_required"
        assert cards["mrnet"]["status_message"]
        s = client.get("/api/datasets/mrnet/summary")
        assert s.status_code == 200
        body = s.json()
        assert body["available"] is False and body["access"] == "registration_required" and body["message"]
    # synthetic summary works in demo mode and exposes cases
    s = client.get("/api/datasets/synthetic-mrnet/summary")
    assert s.status_code == 200 and s.json()["available"] is True and len(s.json()["exams"]) == 170
