"""v2 tests: anonymous session analytics, dedup, owner-only dashboard, feedback review, migration."""
from __future__ import annotations

import csv
import io
import json
import sqlite3

from backend.db import Database

OWNER = "owner-secret-123"


def _set_owner(demo_env, token=OWNER):
    demo_env.settings.owner_token = token


def _post_event(client, **kw):
    return client.post("/api/analytics/events", json=kw)


# --------------------------------------------------------------------------- owner auth
def test_owner_endpoints_require_configured_token(demo_env):
    # Owner token not configured: never open, even for a local research-mode client.
    for client in (demo_env.client, demo_env.research_client):
        r = client.get("/api/owner/analytics")
        assert r.status_code == 403
        assert r.json()["error"]["code"] == "owner_token_not_configured"
        r = client.get("/api/owner/feedback")
        assert r.status_code == 403 and r.json()["error"]["code"] == "owner_token_not_configured"
        r = client.patch("/api/owner/feedback/1", json={"status": "implemented"})
        assert r.status_code == 403 and r.json()["error"]["code"] == "owner_token_not_configured"

    _set_owner(demo_env)
    headers = {"X-Owner-Token": OWNER}
    # Wrong token, missing token and the research token are all refused.
    for hdrs in ({}, {"X-Owner-Token": "wrong"}, {"X-Research-Token": "s3cret-token"}, {"X-Owner-Token": "s3cret-token"}):
        r = demo_env.client.get("/api/owner/analytics", headers=hdrs)
        assert r.status_code == 403 and r.json()["error"]["code"] == "owner_access_required"
    r = demo_env.client.get("/api/owner/analytics", headers=headers)
    assert r.status_code == 200
    body = r.json()
    for key in ("range", "generated_at", "totals", "daily", "weekly", "monthly", "top_pages", "top_regions", "top_datasets", "by_event", "by_surface", "feedback_by_category", "note"):
        assert key in body
    for key in ("page_views", "distinct_sessions", "active_sessions_5m", "engaged_sessions", "legacy_demo_sessions_completed", "tour_sessions_started", "tour_sessions_completed", "downloads", "feedback_count", "events_total"):
        assert key in body["totals"]
    assert "not verified unique people" in body["note"]


# --------------------------------------------------------------------------- events + owner analytics
def test_events_dedup_sessions_and_owner_summary(demo_env):
    _set_owner(demo_env)
    h = {"X-Owner-Token": OWNER}
    c = demo_env.client

    r = _post_event(c, event="page_view", surface="overview", session_id="s1", event_id="evt-1", path="/")
    assert r.status_code == 202 and r.json() == {"ok": True, "deduplicated": False}
    # Duplicate event_id is ignored server-side.
    r = _post_event(c, event="page_view", surface="overview", session_id="s1", event_id="evt-1", path="/")
    assert r.status_code == 202 and r.json() == {"ok": True, "deduplicated": True}

    assert _post_event(c, event="page_view", surface="workspace", session_id="s1", path="/workspace?research_token=leak#frag").status_code == 202
    assert _post_event(c, event="anatomy_view", surface="anatomy", session_id="s1", region="knee_joint", dataset_id="synthetic-mrnet").status_code == 202
    assert _post_event(c, event="demo_completed", surface="workspace", session_id="s2", engaged=True, duration_ms=45000, campaign="sports-med-club").status_code == 202
    assert _post_event(c, event="download", surface="download", meta={"format": "csv"}, dataset_id="synthetic-mrnet").status_code == 202
    assert _post_event(c, event="glossary_view", surface="glossary", session_id="s3", duration_ms=31000).status_code == 202

    r = c.get("/api/owner/analytics", headers=h)
    assert r.status_code == 200
    s = r.json()
    for key in ("funnel", "activity", "definitions"):
        assert key in s
    t = s["totals"]
    assert t["page_views"] == 2  # duplicate evt-1 stored once; one more page_view on /workspace
    assert t["distinct_sessions"] == 3  # s1, s2, s3 (download has no session)
    assert t["active_sessions_5m"] == 3
    assert t["engaged_sessions"] == 2  # s2 flagged engaged, s3 duration 31 s
    assert t["legacy_demo_sessions_completed"] == 1
    assert t["tour_sessions_completed"] == 0  # retired eight-slide demo_completed is never combined with hands-on tour_completed
    assert t["downloads"] == 1
    assert t["events_total"] == 6
    assert s["by_event"]["page_view"] == 2 and s["by_event"]["anatomy_view"] == 1
    assert s["top_pages"][0] in ({"path": "/workspace", "views": 1}, {"path": "/", "views": 1})
    pages = {p["path"] for p in s["top_pages"]}
    assert pages == {"/", "/workspace"}  # query string and fragment stripped before storage
    assert {"region": "knee_joint", "events": 1} in s["top_regions"]
    assert s["top_datasets"][0] == {"dataset_id": "synthetic-mrnet", "events": 2}
    assert s["campaigns"] == [{"campaign": "sports-med-club", "events": 1}]
    assert any(d["page_views"] == 2 and d["sessions"] == 3 for d in s["daily"])
    assert s["weekly"] and s["monthly"]

    # Date filter: a future range has no data.
    r = c.get("/api/owner/analytics", headers=h, params={"from": "2099-01-01", "to": "2099-01-02"})
    assert r.status_code == 200
    assert r.json()["totals"]["page_views"] == 0 and r.json()["daily"] == []

    # Public aggregate summary stays compatible.
    pub = c.get("/api/analytics/summary").json()
    assert pub["totals"]["page_views"] == 2 and pub["totals"]["events_total"] == 6 and pub["totals"]["downloads"] == 1

    # Exports: CSV and JSON with attachment headers.
    r = c.get("/api/owner/analytics/export", headers=h, params={"format": "csv"})
    assert r.status_code == 200 and r.headers["content-type"].startswith("text/csv")
    assert "attachment" in r.headers["content-disposition"]
    assert "total,page_views,2" in r.text
    r = c.get("/api/owner/analytics/export", headers=h, params={"format": "json"})
    assert r.status_code == 200 and r.headers["content-type"].startswith("application/json")
    assert json.loads(r.text)["totals"]["events_total"] == 6
    assert c.get("/api/owner/analytics/export", headers=h, params={"format": "xml"}).status_code == 400

    r = c.get("/api/owner/events/export", headers=h, params={"format": "csv"})
    assert r.status_code == 200
    rows = list(csv.DictReader(io.StringIO(r.text)))
    assert len(rows) == 6
    assert {"event", "surface", "session_id", "event_id", "path", "region", "dataset_id", "campaign", "engaged", "duration_ms", "created_at"} <= set(rows[0])
    # No raw IP address or user agent is stored anywhere in the export.
    assert "testclient" not in r.text


def test_event_validation(demo_env):
    c = demo_env.client
    assert _post_event(c, event="page_view", surface="overview", session_id="bad id!").status_code == 422
    assert _post_event(c, event="page_view", surface="overview", event_id="x" * 80).status_code == 422
    assert _post_event(c, event="not_an_event", surface="overview").status_code == 422
    assert _post_event(c, event="page_view", surface="nowhere").status_code == 422
    assert _post_event(c, event="page_view", surface="overview", duration_ms=-1).status_code == 422
    # New v2 event names and surfaces are accepted.
    for ev, surf in [("anatomy_view", "anatomy"), ("dataset_view", "registry"), ("model_view", "registry"), ("feedback_submit", "feedback"), ("demo_step", "workspace"), ("demo_completed", "workspace"), ("experiment_view", "experiments"), ("glossary_view", "glossary")]:
        assert _post_event(c, event=ev, surface=surf).status_code == 202


# --------------------------------------------------------------------------- feedback owner flow
def test_feedback_owner_review_flow(demo_env):
    _set_owner(demo_env)
    h = {"X-Owner-Token": OWNER}
    c = demo_env.client
    r = c.post("/api/feedback", json={
        "category": "scientific", "message": "Please report calibration on real MRNet data.", "role": "Medical student",
        "background": "Medical student", "contact": "reviewer@example.org",
    })
    assert r.status_code == 201
    body = r.json()
    assert body["ok"] is True and body["status"] == "received"
    fid = body["id"]

    # Individual feedback is never public.
    assert c.get("/api/owner/feedback").status_code == 403
    assert c.get("/api/feedback").status_code in (405, 404)

    r = c.get("/api/owner/feedback", headers=h)
    assert r.status_code == 200
    data = r.json()
    assert data["total"] == 1 and len(data["items"]) == 1
    item = data["items"][0]
    assert item["category"] == "scientific" and item["status"] == "received"
    assert item["background"] == "Medical student" and item["contact"] == "reviewer@example.org"

    # Invalid status and unknown id.
    assert c.patch(f"/api/owner/feedback/{fid}", headers=h, json={"status": "done"}).status_code == 422
    assert c.patch("/api/owner/feedback/99999", headers=h, json={"status": "implemented"}).status_code == 404
    assert c.patch(f"/api/owner/feedback/{fid}", json={"status": "implemented"}).status_code == 403  # no token

    r = c.patch(f"/api/owner/feedback/{fid}", headers=h, json={"status": "under_review"})
    assert r.status_code == 200
    assert r.json()["item"]["status"] == "under_review" and r.json()["item"]["updated_at"]

    assert c.get("/api/owner/feedback", headers=h, params={"status": "under_review"}).json()["total"] == 1
    assert c.get("/api/owner/feedback", headers=h, params={"status": "implemented"}).json()["total"] == 0
    assert c.get("/api/owner/feedback", headers=h, params={"status": "bogus"}).status_code == 400
    assert c.get("/api/owner/feedback", headers=h, params={"category": "scientific"}).json()["total"] == 1

    r = c.get("/api/owner/feedback/export", headers=h, params={"format": "csv"})
    assert r.status_code == 200 and r.headers["content-type"].startswith("text/csv")
    assert "attachment" in r.headers["content-disposition"]
    rows = list(csv.DictReader(io.StringIO(r.text)))
    assert len(rows) == 1 and rows[0]["status"] == "under_review" and rows[0]["background"] == "Medical student"
    r = c.get("/api/owner/feedback/export", headers=h, params={"format": "json"})
    assert r.status_code == 200 and json.loads(r.text)["feedback"][0]["id"] == fid
    assert c.get("/api/owner/feedback/export", headers=h, params={"format": "xls"}).status_code == 400


# --------------------------------------------------------------------------- rate limiting
def test_rate_limits_return_429_with_envelope(demo_env):
    demo_env.settings.rate_limit_events_per_min = 3
    demo_env.settings.rate_limit_feedback_per_hour = 2
    c = demo_env.client
    for i in range(3):
        assert _post_event(c, event="page_view", surface="overview", event_id=f"rl-{i}").status_code == 202
    r = _post_event(c, event="page_view", surface="overview", event_id="rl-over")
    assert r.status_code == 429
    err = r.json()["error"]
    assert err["code"] == "rate_limited"
    assert err["details"]["retry_after_seconds"] >= 1
    assert r.headers.get("retry-after")

    for i in range(2):
        r = c.post("/api/feedback", json={"category": "usability", "message": f"Rate limit feedback message {i}."})
        assert r.status_code == 201
    r = c.post("/api/feedback", json={"category": "usability", "message": "Rate limit feedback message over."})
    assert r.status_code == 429 and r.json()["error"]["code"] == "rate_limited"


def test_rate_limits_key_on_forwarded_visitor_address_from_loopback(demo_env):
    """Requests forwarded by the web proxy carry X-Forwarded-For; each visitor gets a separate bucket."""
    demo_env.settings.rate_limit_events_per_min = 2
    c = demo_env.client
    visitor_a = {"X-Forwarded-For": "203.0.113.5, 10.0.0.2"}
    visitor_b = {"X-Forwarded-For": "203.0.113.6"}
    for i in range(2):
        body = {"event": "page_view", "surface": "overview", "event_id": f"fwd-a-{i}"}
        assert c.post("/api/analytics/events", json=body, headers=visitor_a).status_code == 202
    r = c.post("/api/analytics/events", json={"event": "page_view", "surface": "overview", "event_id": "fwd-a-over"}, headers=visitor_a)
    assert r.status_code == 429 and r.json()["error"]["code"] == "rate_limited"
    # A second visitor through the same proxy is not throttled by the first visitor's limit.
    body = {"event": "page_view", "surface": "overview", "event_id": "fwd-b-0"}
    assert c.post("/api/analytics/events", json=body, headers=visitor_b).status_code == 202


def test_forwarded_for_is_ignored_from_non_loopback_peer():
    from types import SimpleNamespace

    from backend.services.analytics import AnalyticsService

    def req(peer, xff=None):
        return SimpleNamespace(client=SimpleNamespace(host=peer), headers={"x-forwarded-for": xff} if xff else {})

    assert AnalyticsService._client(req("127.0.0.1", "203.0.113.5, 10.0.0.2")) == "203.0.113.5"
    assert AnalyticsService._client(req("198.51.100.7", "203.0.113.5")) == "198.51.100.7"
    assert AnalyticsService._client(req("127.0.0.1")) == "127.0.0.1"


# --------------------------------------------------------------------------- migration
def test_schema_migration_preserves_existing_rows(tmp_path):
    path = tmp_path / "legacy.db"
    con = sqlite3.connect(str(path))
    con.executescript(
        """
        CREATE TABLE feedback (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            category TEXT NOT NULL,
            message TEXT NOT NULL,
            role TEXT,
            contact TEXT,
            created_at TEXT NOT NULL
        );
        CREATE TABLE usage_events (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            event TEXT NOT NULL,
            surface TEXT NOT NULL,
            meta TEXT,
            created_at TEXT NOT NULL
        );
        INSERT INTO feedback (category, message, role, contact, created_at)
            VALUES ('usability', 'Legacy feedback message that must survive.', 'researcher', NULL, '2026-01-01T10:00:00Z');
        INSERT INTO usage_events (event, surface, meta, created_at)
            VALUES ('page_view', 'overview', NULL, '2026-01-01T10:00:00Z');
        PRAGMA user_version = 1;
        """
    )
    con.commit()
    con.close()

    db = Database(path)
    assert db.schema_version() == 4
    items = db.list_feedback()["items"]
    assert len(items) == 1
    assert items[0]["message"] == "Legacy feedback message that must survive."
    assert items[0]["status"] == "received" and items[0]["background"] is None
    legacy = db.owner_analytics("2026-01-01", "2026-01-01")
    assert legacy["totals"]["page_views"] == 1 and legacy["totals"]["events_total"] == 1

    # New writes work on the migrated database, and event_id deduplication is enforced.
    assert db.add_event("page_view", "overview", session_id="s1", event_id="dedup-1") is True
    assert db.add_event("page_view", "overview", session_id="s1", event_id="dedup-1") is False
    fid = db.add_feedback("feature", "New feedback after migration.", background="Student")
    assert db.update_feedback_status(fid, "implemented")["status"] == "implemented"

    # Re-opening the database is idempotent and keeps all data.
    db2 = Database(path)
    assert db2.schema_version() == 4
    assert db2.count_feedback() == 2
    # The legacy event is from January 2026, outside the default last-30-days window; the new deduplicated event is today.
    assert db2.owner_analytics()["totals"]["events_total"] == 1
    assert db2.owner_analytics("2026-01-01", "2026-12-31")["totals"]["events_total"] == 2
    cols = {r[1] for r in sqlite3.connect(str(path)).execute("PRAGMA table_info(usage_events)")}
    assert {"session_id", "event_id", "path", "region", "dataset_id", "campaign", "engaged", "duration_ms", "case_key", "device"} <= cols
    fb_cols = {r[1] for r in sqlite3.connect(str(path)).execute("PRAGMA table_info(feedback)")}
    assert {"background", "status", "updated_at", "goal", "ease", "again", "technical_issue", "page_path"} <= fb_cols
