"""Owner analytics v3: structured feedback, funnel, presets and privacy guards."""
from __future__ import annotations

import csv
import io
import sqlite3
from datetime import datetime, timedelta, timezone

from backend.db import Database

OWNER = "owner-test-token"


def _set_owner(demo_env):
    demo_env.settings.owner_token = OWNER
    return {"X-Owner-Token": OWNER}


def _post(c, **payload):
    return c.post("/api/analytics/events", json=payload)


def test_v3_event_fields_and_validation(demo_env):
    h = _set_owner(demo_env)
    c = demo_env.client
    r = _post(
        c, event="image_rendered", surface="workspace", session_id="s1", event_id="e1",
        path="/workspace", case_key="synthetic-mrnet-quick:test:151", device="mobile",
        campaign="direct", engaged=True, duration_ms=15000,
    )
    assert r.status_code == 202
    assert _post(c, event="lesson_viewed", surface="learn", session_id="s1", event_id="e2", meta={"lesson": "overlay"}, device="desktop").status_code == 202
    assert _post(c, event="app_error", surface="overview", session_id="s1", event_id="e3", meta={"kind": "script_error"}).status_code == 202
    # Invalid case key and device are rejected.
    assert _post(c, event="page_view", surface="overview", case_key="bad case!", event_id="e4").status_code == 422
    assert _post(c, event="page_view", surface="overview", device="toaster", event_id="e5").status_code == 422
    # New education event names are accepted.
    for ev, surf in [("feedback_view", "feedback"), ("lesson_bookmarked", "learn"), ("practice_answered", "learn"), ("worksheet_printed", "learn"), ("mode_changed", "overview"), ("session_end", "learn")]:
        assert _post(c, event=ev, surface=surf, session_id="s1").status_code == 202
    body = c.get("/api/owner/analytics", headers=h).json()
    assert body["totals"]["events_total"] == 9
    assert any(x["case_key"] == "synthetic-mrnet-quick:test:151" for x in body["top_cases"])
    assert {"device": "mobile", "events": 1} in body["top_devices"]
    assert body["errors"]["events"] == 1 and body["errors"]["sessions"] == 1


def test_v3_funnel_presets_and_metrics(demo_env):
    h = _set_owner(demo_env)
    c = demo_env.client
    # Session A: full funnel. Session B: homepage only. Session C: lesson open only.
    events = [
        dict(event="page_view", surface="overview", session_id="A", event_id="a1", path="/", device="desktop", campaign="direct"),
        dict(event="first_image_rendered", surface="workspace", session_id="A", event_id="a2", path="/workspace", engaged=True, case_key="synthetic-mrnet-quick:test:151"),
        dict(event="first_slice_changed", surface="workspace", session_id="A", event_id="a3", path="/workspace", case_key="synthetic-mrnet-quick:test:151"),
        dict(event="lesson_viewed", surface="learn", session_id="A", event_id="a4", path="/learn", meta={"lesson": "slices"}, campaign="direct"),
        dict(event="lesson_completed", surface="learn", session_id="A", event_id="a5", path="/learn", meta={"lesson": "slices"}, duration_ms=42000, campaign="direct"),
        dict(event="structure_selected", surface="explore", session_id="A", event_id="a6", path="/explore", meta={"registry": "knee_joint", "structure": "patella-draft"}, campaign="direct"),
        dict(event="page_view", surface="overview", session_id="B", event_id="b1", path="/", device="mobile", campaign="search"),
        dict(event="lesson_viewed", surface="learn", session_id="C", event_id="c1", path="/learn", meta={"lesson": "overlay"}, device="tablet"),
        dict(event="practice_answered", surface="learn", session_id="C", event_id="c2", path="/learn", meta={"lesson": "overlay"}),
    ]
    for ev in events:
        assert _post(c, **ev).status_code == 202
    s = c.get("/api/owner/analytics", headers=h, params={"preset": "30d"}).json()
    t = s["totals"]
    assert t["page_views"] == 2 and t["distinct_sessions"] == 3
    assert t["unique_visitors_estimate"] == 3 and t["returning_visitors_estimate"] is None
    assert t["engaged_sessions"] == 1  # Only A: flagged engaged plus a 42 s duration report
    assert t["engagement_rate"] == round(1 / 3, 4)
    assert t["avg_engaged_session_seconds"] == 42.0
    assert t["lessons_started_sessions"] == 2 and t["lessons_completed_sessions"] == 1
    assert t["quiz_participation_sessions"] == 1
    assert t["imaging_interactions"] >= 1
    funnel = {f["step"]: f["sessions"] for f in s["funnel"]}
    assert funnel == {
        "website_opened": 2,
        "exploration_started": 2,
        "image_opened": 1,
        "structure_identified": 1,
        "comparison_or_lesson_started": 2,
        "quiz_attempted": 1,
        "lesson_completed": 1,
        "feedback_submitted": 0,
    }
    assert s["funnel"][0]["share_of_first_stage"] == 1.0
    assert s["totals"]["median_engaged_session_seconds"] == 42.0
    assert s["totals"]["time_to_first_interaction_seconds"] == 0.0
    assert s["totals"]["quiz_accuracy"] is None  # this answer carried no correct/incorrect flag
    assert any(row["lesson"] == "slices" and row["viewed"] == 1 and row["completed"] == 1 for row in s["top_lessons"])
    assert any(row["structure"] == "knee_joint" and row["events"] == 1 for row in s["top_structures"])
    assert s["versions"][0]["version"] == "unversioned" and s["versions"][0]["events"] == 9
    assert s["lessons"]["started_events"] == 2 and s["lessons"]["completed_events"] == 1
    assert s["lessons"]["quiz_answer_events"] == 1
    assert s["tutorial"]["completion_rate"] is None
    assert {"device": "desktop", "events": 1} in s["top_devices"]
    refs = {r["campaign"]: r["events"] for r in s["referral_sources"]}
    assert refs["direct"] == 4 and refs["search"] == 1
    # Active sessions by period are distinct session counts.
    assert s["daily"][-1]["active_sessions"] >= 1
    assert s["weekly"][-1]["active_sessions"] == 3 and s["monthly"][-1]["active_sessions"] == 3
    # Presets all resolve; today and all include the events.
    for preset in ("today", "7d", "30d", "90d", "all"):
        r = c.get("/api/owner/analytics", headers=h, params={"preset": preset})
        assert r.status_code == 200 and r.json()["range"]["preset"] == preset
        assert r.json()["totals"]["events_total"] == 9
    fut = c.get("/api/owner/analytics", headers=h, params={"from": "2099-01-01", "to": "2099-01-02"}).json()
    assert fut["totals"]["events_total"] == 0
    # Aggregate CSV includes new sections.
    r = c.get("/api/owner/analytics/export", headers=h, params={"format": "csv", "preset": "30d"})
    assert r.status_code == 200
    rows = list(csv.reader(io.StringIO(r.text)))
    sections = {row[0] for row in rows if row}
    assert {"total", "funnel", "weekly", "monthly", "top_case", "top_device", "top_structure", "top_lesson", "version", "referral_source", "lessons", "errors"} <= sections
    assert any(row[0] == "total" and row[1] == "unique_visitors_estimate" and row[2] == "3" for row in rows)
    # Events CSV carries the new columns and no raw address.
    r = c.get("/api/owner/events/export", headers=h, params={"format": "csv", "preset": "today"})
    erows = list(csv.DictReader(io.StringIO(r.text)))
    assert len(erows) == 9 and "case_key" in erows[0] and "device" in erows[0]
    assert "testclient" not in r.text


def test_v3_structured_feedback_and_spam_guards(demo_env):
    h = _set_owner(demo_env)
    c = demo_env.client
    payload = {
        "category": "usability", "message": "The anatomy map was easy to use after the tour.",
        "role": "Educator", "goal": "Prepare a class demonstration", "ease": 4, "helpful": "anatomy_map",
        "confusing": "The heatmap legend was small", "want_added": "Shoulder examples", "again": "yes",
        "technical_issue": True, "page_path": "/anatomy?structure=knee_joint#views", "elapsed_ms": 9000,
    }
    r = c.post("/api/feedback", json=payload)
    assert r.status_code == 201 and r.json()["id"]
    # Honeypot submissions are accepted silently and not stored.
    bot = dict(payload, website="http://spam.example", message="Buy cheap watches at our online shop.")
    r = c.post("/api/feedback", json=bot)
    assert r.status_code == 201 and r.json()["ok"] is True and r.json()["id"] is None
    # Too-fast submissions are rejected.
    fast = dict(payload, elapsed_ms=300, message="Submitted by a very fast script trying to spam.")
    r = c.post("/api/feedback", json=fast)
    assert r.status_code == 400 and r.json()["error"]["code"] == "submitted_too_fast"
    # Invalid structured values are rejected.
    assert c.post("/api/feedback", json=dict(payload, ease=9)).status_code == 422
    assert c.post("/api/feedback", json=dict(payload, again="sometimes")).status_code == 422
    data = c.get("/api/owner/feedback", headers=h).json()
    assert data["total"] == 1
    item = data["items"][0]
    assert item["goal"] == "Prepare a class demonstration" and item["ease"] == 4
    assert item["again"] == "yes" and item["technical_issue"] is True
    assert item["page_path"] == "/anatomy"  # query string and fragment dropped
    exported = c.get("/api/owner/feedback/export", headers=h, params={"format": "csv"})
    rows = list(csv.DictReader(io.StringIO(exported.text)))
    assert rows[0]["goal"] == "Prepare a class demonstration" and rows[0]["technical_issue"] == "1"
    s = c.get("/api/owner/analytics", headers=h).json()
    assert s["totals"]["feedback_count"] == 1 and s["totals"]["feedback_technical_reports"] == 1
    assert s["feedback_summary"]["ease"] == {"4": 1} and s["feedback_summary"]["again"] == {"yes": 1}


def test_retention_purges_only_old_events(tmp_path):
    db = Database(tmp_path / "retention.db")
    old = (datetime.now(timezone.utc) - timedelta(days=200)).strftime("%Y-%m-%dT%H:%M:%SZ")
    with sqlite3.connect(str(tmp_path / "retention.db")) as con:
        con.execute("INSERT INTO usage_events (event, surface, created_at) VALUES ('page_view', 'overview', ?)", (old,))
    assert db.add_event("page_view", "overview", session_id="s-now", event_id="now-1") is True
    fid = db.add_feedback("usability", "Old feedback must survive retention cleanup.")
    removed = db.purge_old_events(180)
    assert removed == 1
    assert db.owner_analytics("1970-01-01", "2099-01-01")["totals"]["events_total"] == 1
    assert db.count_feedback() == 1 and db.get_feedback(fid)["message"].startswith("Old feedback")
