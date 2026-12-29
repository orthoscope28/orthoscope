"""SQLite storage for voluntary feedback and privacy-conscious aggregate usage events.

Only two tables are stored: feedback submissions and anonymous usage events
(event name, surface, small metadata, optional anonymous session id, timestamp).
No IP addresses, cookies, browser fingerprints, user identifiers or medical
information are collected or stored.

Schema versioning: ``PRAGMA user_version`` records the schema version (3 = v3
analytics). Opening an older database migrates it in place with additive
ALTER/CREATE statements only; existing feedback and event rows are preserved.
"""
from __future__ import annotations

import json
import sqlite3
import threading
from datetime import datetime, timedelta, timezone
from pathlib import Path

from research.utils import utc_now

SCHEMA_VERSION = 4

EVENT_TYPES = [
    "page_view", "docs_view", "workspace_interaction", "demo_interaction", "download",
    "first_image_rendered", "first_slice_changed", "exercise_completed", "verified_overlay_viewed",
    "comparison_opened", "tour_started", "step_performed", "step_skipped", "tour_exited", "tour_completed",
    "feedback_view", "lesson_bookmarked", "practice_answered", "worksheet_printed", "mode_changed",
    "session_end", "app_error",
    # OrthoScope 2.0
    "structure_selected", "first_structure_identified", "onboarding_started", "onboarding_completed",
    "daily_challenge_started", "daily_challenge_completed", "compare_preset_changed", "usefulness_answered",
]
SURFACES = [
    "overview", "workspace", "experiments", "compare", "datasets", "validation", "docs", "about", "download",
    "anatomy", "registry", "feedback", "glossary", "admin", "learn", "atlas", "explore", "educators",
]
FEEDBACK_CATEGORIES = ["feature", "scientific", "usability", "evaluation", "application", "other"]
FEEDBACK_STATUSES = ["received", "under_review", "implemented", "declined"]

ANALYTICS_NOTE = (
    "Aggregate counts only. They do not identify people and do not represent verified researchers, "
    "adoption or clinical use."
)
OWNER_ANALYTICS_NOTE = (
    "Page views, sessions and people are different things. Sessions are anonymous browser-tab estimates "
    "from a random session id kept in sessionStorage, not verified unique people. No IP addresses, "
    "fingerprints or personal data are stored."
)

# Columns added in v2 for the usage_events table.
_EVENT_COLUMNS_V2 = [
    ("session_id", "TEXT"),
    ("event_id", "TEXT"),
    ("path", "TEXT"),
    ("region", "TEXT"),
    ("dataset_id", "TEXT"),
    ("campaign", "TEXT"),
    ("engaged", "INTEGER NOT NULL DEFAULT 0"),
    ("duration_ms", "INTEGER"),
]
_FEEDBACK_COLUMNS_V2 = [
    ("background", "TEXT"),
    ("status", "TEXT NOT NULL DEFAULT 'received'"),
    ("updated_at", "TEXT"),
]

# Columns added in v3: case/device breakdown, structured feedback questions, retention.
_EVENT_COLUMNS_V3 = [
    ("case_key", "TEXT"),
    ("device", "TEXT"),
]
_FEEDBACK_COLUMNS_V3 = [
    ("goal", "TEXT"),
    ("ease", "INTEGER"),
    ("helpful", "TEXT"),
    ("confusing", "TEXT"),
    ("want_added", "TEXT"),
    ("again", "TEXT"),
    ("technical_issue", "INTEGER NOT NULL DEFAULT 0"),
    ("page_path", "TEXT"),
    ("elapsed_ms", "INTEGER"),
]
# Columns added in v4: owner triage priority and the app/content version a visitor used.
_FEEDBACK_COLUMNS_V4 = [
    ("priority", "TEXT NOT NULL DEFAULT 'normal'"),
    ("client_version", "TEXT"),
]
ANALYTICS_RETENTION_DAYS = 180


def _day_bounds(from_date: str | None, to_date: str | None) -> tuple[str, str]:
    """Return inclusive ISO timestamp bounds for a YYYY-MM-DD date range (default: last 30 days)."""
    today = datetime.now(timezone.utc).date()
    try:
        end_day = datetime.strptime(to_date, "%Y-%m-%d").date() if to_date else today
    except ValueError:
        end_day = today
    try:
        start_day = datetime.strptime(from_date, "%Y-%m-%d").date() if from_date else end_day - timedelta(days=29)
    except ValueError:
        start_day = end_day - timedelta(days=29)
    if start_day > end_day:
        start_day, end_day = end_day, start_day
    return f"{start_day.isoformat()}T00:00:00Z", f"{end_day.isoformat()}T23:59:59Z"


def _resolve_range(preset: str | None, from_date: str | None, to_date: str | None) -> tuple[str, str]:
    """Resolve an owner date filter. Presets: today, 7d, 30d, 90d, all, custom.

    Without a preset, falls back to explicit dates or the last 30 days (v2 behaviour).
    """
    today = datetime.now(timezone.utc).date()
    p = (preset or "").strip().lower()
    if p in ("today", "1d"):
        return _day_bounds(today.isoformat(), today.isoformat())
    if p in ("7d", "7", "last7"):
        return _day_bounds((today - timedelta(days=6)).isoformat(), today.isoformat())
    if p in ("30d", "30", "last30"):
        return _day_bounds((today - timedelta(days=29)).isoformat(), today.isoformat())
    if p in ("90d", "90", "last90"):
        return _day_bounds((today - timedelta(days=89)).isoformat(), today.isoformat())
    if p == "all":
        return "1970-01-01T00:00:00Z", f"{today.isoformat()}T23:59:59Z"
    return _day_bounds(from_date, to_date)


def _week_start(day: str) -> str:
    d = datetime.strptime(day, "%Y-%m-%d").date()
    return (d - timedelta(days=d.weekday())).isoformat()


class Database:
    def __init__(self, path: str | Path):
        self.path = Path(path)
        self.path.parent.mkdir(parents=True, exist_ok=True)
        self._lock = threading.Lock()
        self._init()

    def _connect(self) -> sqlite3.Connection:
        con = sqlite3.connect(str(self.path), timeout=10.0)
        con.row_factory = sqlite3.Row
        return con

    # ------------------------------------------------------------------ schema
    def _init(self) -> None:
        with self._lock, self._connect() as con:
            con.execute(
                """
                CREATE TABLE IF NOT EXISTS feedback (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    category TEXT NOT NULL,
                    message TEXT NOT NULL,
                    role TEXT,
                    contact TEXT,
                    background TEXT,
                    status TEXT NOT NULL DEFAULT 'received',
                    created_at TEXT NOT NULL,
                    updated_at TEXT
                )
                """
            )
            con.execute(
                """
                CREATE TABLE IF NOT EXISTS usage_events (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    event TEXT NOT NULL,
                    surface TEXT NOT NULL,
                    meta TEXT,
                    session_id TEXT,
                    event_id TEXT,
                    path TEXT,
                    region TEXT,
                    dataset_id TEXT,
                    campaign TEXT,
                    engaged INTEGER NOT NULL DEFAULT 0,
                    duration_ms INTEGER,
                    created_at TEXT NOT NULL
                )
                """
            )
            # Additive migration for databases created by schema v1 (before v2 analytics).
            fb_cols = {r["name"] for r in con.execute("PRAGMA table_info(feedback)")}
            for name, ddl in _FEEDBACK_COLUMNS_V2:
                if name not in fb_cols:
                    con.execute(f"ALTER TABLE feedback ADD COLUMN {name} {ddl}")
            ev_cols = {r["name"] for r in con.execute("PRAGMA table_info(usage_events)")}
            for name, ddl in _EVENT_COLUMNS_V2 + _EVENT_COLUMNS_V3:
                if name not in ev_cols:
                    con.execute(f"ALTER TABLE usage_events ADD COLUMN {name} {ddl}")
            for name, ddl in _FEEDBACK_COLUMNS_V3 + _FEEDBACK_COLUMNS_V4:
                if name not in fb_cols:
                    con.execute(f"ALTER TABLE feedback ADD COLUMN {name} {ddl}")
            con.execute("CREATE INDEX IF NOT EXISTS idx_usage_event ON usage_events(event)")
            con.execute("CREATE INDEX IF NOT EXISTS idx_usage_created ON usage_events(created_at)")
            con.execute("CREATE INDEX IF NOT EXISTS idx_usage_session ON usage_events(session_id)")
            con.execute("CREATE INDEX IF NOT EXISTS idx_usage_surface ON usage_events(surface)")
            con.execute("CREATE UNIQUE INDEX IF NOT EXISTS idx_usage_event_id ON usage_events(event_id) WHERE event_id IS NOT NULL")
            con.execute("CREATE INDEX IF NOT EXISTS idx_feedback_status ON feedback(status)")
            if int(con.execute("PRAGMA user_version").fetchone()[0]) < SCHEMA_VERSION:
                con.execute(f"PRAGMA user_version = {SCHEMA_VERSION}")

    def schema_version(self) -> int:
        with self._connect() as con:
            return int(con.execute("PRAGMA user_version").fetchone()[0])

    # ------------------------------------------------------------------ writes
    def add_feedback(
        self,
        category: str,
        message: str,
        role: str | None = None,
        contact: str | None = None,
        background: str | None = None,
        *,
        goal: str | None = None,
        ease: int | None = None,
        helpful: str | None = None,
        confusing: str | None = None,
        want_added: str | None = None,
        again: str | None = None,
        technical_issue: bool = False,
        page_path: str | None = None,
        elapsed_ms: int | None = None,
        client_version: str | None = None,
    ) -> int:
        now = utc_now()
        with self._lock, self._connect() as con:
            cur = con.execute(
                "INSERT INTO feedback (category, message, role, contact, background, goal, ease, helpful, confusing, want_added, again, technical_issue, page_path, elapsed_ms, client_version, status, priority, created_at, updated_at) "
                "VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'received', 'normal', ?, ?)",
                (
                    category, message, role, contact, background, goal, ease, helpful, confusing, want_added, again,
                    1 if technical_issue else 0, page_path, elapsed_ms, client_version, now, now,
                ),
            )
            return int(cur.lastrowid)

    def add_event(
        self,
        event: str,
        surface: str,
        meta: dict | None = None,
        *,
        session_id: str | None = None,
        event_id: str | None = None,
        path: str | None = None,
        region: str | None = None,
        dataset_id: str | None = None,
        campaign: str | None = None,
        engaged: bool = False,
        duration_ms: int | None = None,
        case_key: str | None = None,
        device: str | None = None,
    ) -> bool:
        """Store one anonymous event. Returns False when ``event_id`` was already recorded (deduplicated)."""
        payload = json.dumps(meta, ensure_ascii=False) if meta else None
        try:
            with self._lock, self._connect() as con:
                con.execute(
                    "INSERT INTO usage_events (event, surface, meta, session_id, event_id, path, region, dataset_id, campaign, engaged, duration_ms, case_key, device, created_at) "
                    "VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
                    (
                        event, surface, payload, session_id, event_id, path, region, dataset_id, campaign,
                        1 if engaged else 0, duration_ms, case_key, device, utc_now(),
                    ),
                )
            return True
        except sqlite3.IntegrityError:
            return False

    def purge_old_events(self, days: int = ANALYTICS_RETENTION_DAYS) -> int:
        """Delete anonymous usage events older than the retention window. Feedback is kept."""
        keep_days = max(1, int(days))
        cutoff = (datetime.now(timezone.utc) - timedelta(days=keep_days)).strftime("%Y-%m-%dT%H:%M:%SZ")
        with self._lock, self._connect() as con:
            cur = con.execute("DELETE FROM usage_events WHERE created_at < ?", (cutoff,))
            return int(cur.rowcount or 0)

    def update_feedback(
        self,
        feedback_id: int,
        status: str | None = None,
        priority: str | None = None,
    ) -> dict | None:
        """Update status and/or priority in place; returns the updated row or None if unknown."""
        fields: list[str] = []
        params: list = []
        if status is not None:
            fields.append("status = ?")
            params.append(status)
        if priority is not None:
            fields.append("priority = ?")
            params.append(priority)
        if not fields:
            return self.get_feedback(feedback_id)
        now = utc_now()
        fields.append("updated_at = ?")
        params.append(now)
        params.append(int(feedback_id))
        with self._lock, self._connect() as con:
            cur = con.execute(f"UPDATE feedback SET {', '.join(fields)} WHERE id = ?", params)
            if cur.rowcount == 0:
                return None
        return self.get_feedback(feedback_id)

    def update_feedback_status(self, feedback_id: int, status: str) -> dict | None:
        return self.update_feedback(feedback_id, status=status)

    # ------------------------------------------------------------------ reads
    def get_feedback(self, feedback_id: int) -> dict | None:
        with self._connect() as con:
            row = con.execute("SELECT * FROM feedback WHERE id = ?", (int(feedback_id),)).fetchone()
        return self._feedback_row(row) if row else None

    @staticmethod
    def _feedback_row(row: sqlite3.Row) -> dict:
        return {
            "id": int(row["id"]),
            "category": row["category"],
            "message": row["message"],
            "role": row["role"],
            "background": row["background"],
            "contact": row["contact"],
            "goal": row["goal"],
            "ease": row["ease"],
            "helpful": row["helpful"],
            "confusing": row["confusing"],
            "want_added": row["want_added"],
            "again": row["again"],
            "technical_issue": bool(row["technical_issue"]),
            "page_path": row["page_path"],
            "client_version": row["client_version"],
            "status": row["status"] or "received",
            "priority": row["priority"] or "normal",
            "created_at": row["created_at"],
            "updated_at": row["updated_at"],
        }

    def list_feedback(
        self,
        status: str | None = None,
        category: str | None = None,
        limit: int = 100,
        offset: int = 0,
        priority: str | None = None,
        q: str | None = None,
    ) -> dict:
        where = []
        params: list = []
        if status:
            where.append("status = ?")
            params.append(status)
        if category:
            where.append("category = ?")
            params.append(category)
        if priority:
            where.append("priority = ?")
            params.append(priority)
        if q:
            needle = "%" + q.strip().replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_") + "%"
            cols = ["message", "goal", "confusing", "want_added", "helpful", "role", "contact", "page_path", "category", "client_version", "status", "priority"]
            where.append("(" + " OR ".join(f"COALESCE({c}, '') LIKE ? ESCAPE '\\'" for c in cols) + ")")
            params.extend([needle] * len(cols))
        clause = (" WHERE " + " AND ".join(where)) if where else ""
        with self._connect() as con:
            total = int(con.execute(f"SELECT COUNT(*) AS n FROM feedback{clause}", params).fetchone()["n"])
            rows = con.execute(
                f"SELECT * FROM feedback{clause} ORDER BY created_at DESC, id DESC LIMIT ? OFFSET ?",
                params + [int(limit), int(offset)],
            ).fetchall()
        return {"total": total, "limit": int(limit), "offset": int(offset), "items": [self._feedback_row(r) for r in rows]}

    def analytics_summary(self, github_url: str) -> dict:
        with self._connect() as con:
            by_event = {row["event"]: int(row["n"]) for row in con.execute("SELECT event, COUNT(*) AS n FROM usage_events GROUP BY event")}
            by_surface = {row["surface"]: int(row["n"]) for row in con.execute("SELECT surface, COUNT(*) AS n FROM usage_events GROUP BY surface")}
            daily_rows = con.execute(
                "SELECT substr(created_at, 1, 10) AS day, COUNT(*) AS n FROM usage_events GROUP BY day ORDER BY day DESC LIMIT 14"
            ).fetchall()
            feedback_count = int(con.execute("SELECT COUNT(*) AS n FROM feedback").fetchone()["n"])
            fb_rows = con.execute("SELECT category, COUNT(*) AS n FROM feedback GROUP BY category").fetchall()
        daily = [{"date": r["day"], "count": int(r["n"])} for r in reversed(daily_rows)]
        return {
            "totals": {
                "page_views": by_event.get("page_view", 0),
                "docs_views": by_event.get("docs_view", 0),
                "workspace_interactions": by_event.get("workspace_interaction", 0),
                "demo_interactions": by_event.get("demo_interaction", 0),
                "downloads": by_event.get("download", 0),
                "feedback_count": feedback_count,
                "events_total": int(sum(by_event.values())),
            },
            "by_event": by_event,
            "by_surface": by_surface,
            "daily": daily,
            "feedback_by_category": {r["category"]: int(r["n"]) for r in fb_rows},
            "note": ANALYTICS_NOTE,
            "github": {"url": github_url, "note": "GitHub contributions are tracked on GitHub, not here."},
        }

    def owner_analytics(self, from_date: str | None = None, to_date: str | None = None, active_window_minutes: int = 5, preset: str | None = None) -> dict:
        """Owner-only analytics summary for a date range (inclusive, UTC dates).

        Distinguishes page views, anonymous sessions and interactions. Never reports a
        visitor as a verified person and never invents a returning-visitor number.
        """
        lo, hi = _resolve_range(preset, from_date, to_date)
        now = datetime.now(timezone.utc)
        cutoff = (now - timedelta(minutes=active_window_minutes)).strftime("%Y-%m-%dT%H:%M:%SZ")
        with self._connect() as con:
            rows = con.execute(
                "SELECT event, surface, session_id, path, region, dataset_id, campaign, engaged, duration_ms, "
                "case_key, device, meta, created_at FROM usage_events WHERE created_at >= ? AND created_at <= ? ORDER BY created_at ASC, id ASC",
                (lo, hi),
            ).fetchall()
            active_row = con.execute(
                "SELECT COUNT(DISTINCT session_id) AS n FROM usage_events WHERE session_id IS NOT NULL AND created_at >= ?",
                (cutoff,),
            ).fetchone()
            fb_total = int(con.execute("SELECT COUNT(*) AS n FROM feedback WHERE created_at >= ? AND created_at <= ?", (lo, hi)).fetchone()["n"])
            fb_rows = con.execute(
                "SELECT category, COUNT(*) AS n FROM feedback WHERE created_at >= ? AND created_at <= ? GROUP BY category", (lo, hi)
            ).fetchall()
            fb_ease = con.execute(
                "SELECT ease, COUNT(*) AS n FROM feedback WHERE ease IS NOT NULL AND created_at >= ? AND created_at <= ? GROUP BY ease", (lo, hi)
            ).fetchall()
            fb_again = con.execute(
                "SELECT again, COUNT(*) AS n FROM feedback WHERE again IS NOT NULL AND created_at >= ? AND created_at <= ? GROUP BY again", (lo, hi)
            ).fetchall()
            fb_technical = int(con.execute(
                "SELECT COUNT(*) AS n FROM feedback WHERE technical_issue = 1 AND created_at >= ? AND created_at <= ?", (lo, hi)
            ).fetchone()["n"])
            fb_versions = con.execute(
                "SELECT COALESCE(NULLIF(client_version, ''), 'unversioned') AS version, COUNT(*) AS n FROM feedback "
                "WHERE created_at >= ? AND created_at <= ? GROUP BY version", (lo, hi)
            ).fetchall()

        by_event: dict[str, int] = {}
        by_surface: dict[str, int] = {}
        sessions: dict[str, dict] = {}
        pages: dict[str, int] = {}
        regions: dict[str, int] = {}
        datasets: dict[str, int] = {}
        campaigns: dict[str, int] = {}
        cases: dict[str, int] = {}
        devices: dict[str, int] = {}
        daily: dict[str, dict] = {}
        error_sessions: set[str] = set()
        lesson_viewed_by: dict[str, int] = {}
        lesson_completed_by: dict[str, int] = {}
        structure_counts: dict[str, int] = {}
        version_stats: dict[str, dict] = {}
        quiz_answers = 0
        quiz_correct = 0
        quiz_incorrect = 0

        def _event_seconds(ts: str) -> float:
            try:
                return datetime.strptime(str(ts), "%Y-%m-%dT%H:%M:%SZ").replace(tzinfo=timezone.utc).timestamp()
            except ValueError:
                return 0.0

        for r in rows:
            ev = r["event"]
            by_event[ev] = by_event.get(ev, 0) + 1
            by_surface[r["surface"]] = by_surface.get(r["surface"], 0) + 1
            day = str(r["created_at"])[:10]
            try:
                meta = json.loads(r["meta"]) if r["meta"] else {}
            except (TypeError, ValueError):
                meta = {}
            if not isinstance(meta, dict):
                meta = {}
            ts_sec = _event_seconds(r["created_at"])
            version = str(meta.get("v") or "unversioned")[:24]
            vs = version_stats.setdefault(version, {"events": 0, "sessions": set(), "page_views": 0})
            vs["events"] += 1
            if r["session_id"]:
                vs["sessions"].add(r["session_id"])
            if ev == "page_view":
                vs["page_views"] += 1
            lesson_id = meta.get("lesson")
            if isinstance(lesson_id, str) and lesson_id.strip():
                lesson_id = lesson_id.strip()[:60]
                if ev == "lesson_viewed":
                    lesson_viewed_by[lesson_id] = lesson_viewed_by.get(lesson_id, 0) + 1
                elif ev == "lesson_completed":
                    lesson_completed_by[lesson_id] = lesson_completed_by.get(lesson_id, 0) + 1
            if ev in ("exercise_answered", "practice_answered"):
                quiz_answers += 1
                if meta.get("correct") is True or meta.get("result") == "correct":
                    quiz_correct += 1
                elif meta.get("correct") is False or meta.get("result") == "incorrect":
                    quiz_incorrect += 1
            if ev in ("structure_selected", "first_structure_identified", "anatomy_view"):
                key = meta.get("registry") or meta.get("structure") or r["region"]
                if isinstance(key, (str, int, float)) and str(key).strip():
                    sk = str(key).strip()[:60]
                    structure_counts[sk] = structure_counts.get(sk, 0) + 1
            d = daily.setdefault(day, {"date": day, "page_views": 0, "sessions": set()})
            if ev == "page_view":
                d["page_views"] += 1
                p = r["path"] or r["surface"]
                pages[p] = pages.get(p, 0) + 1
            if r["region"]:
                regions[r["region"]] = regions.get(r["region"], 0) + 1
            if r["dataset_id"]:
                datasets[r["dataset_id"]] = datasets.get(r["dataset_id"], 0) + 1
            if r["campaign"]:
                campaigns[r["campaign"]] = campaigns.get(r["campaign"], 0) + 1
            if r["case_key"]:
                cases[r["case_key"]] = cases.get(r["case_key"], 0) + 1
            devices[r["device"] or "unknown"] = devices.get(r["device"] or "unknown", 0) + 1
            sid = r["session_id"]
            if sid:
                s = sessions.setdefault(
                    sid,
                    {
                        "engaged": False, "duration_ms": 0, "events": 0, "event_set": set(), "days": set(),
                        "demo_completed": False, "tour_completed": False, "tour_started": False,
                        "exercise_completed": False, "verified_overlay": False, "comparison_opened": False,
                        "first_slice": False, "first_image": False, "demo_page": False,
                        "homepage": False, "first_interaction": False, "lesson_started": False,
                        "lesson_completed": False, "quiz": False,
                        "opened": False, "exploration_started": False, "image_opened": False,
                        "structure_identified": False, "comparison_or_lesson": False, "feedback_submitted": False,
                        "first_ts": ts_sec, "first_interaction_ts": None,
                    },
                )
                s["events"] += 1
                s["event_set"].add(ev)
                s["days"].add(day)
                if ev not in ("page_view", "session_end") and s["first_interaction_ts"] is None:
                    s["first_interaction_ts"] = ts_sec
                if ev == "page_view":
                    s["opened"] = True
                if ev in (
                    "view_changed", "image_rendered", "first_image_rendered", "first_slice_changed",
                    "workspace_interaction", "comparison_viewed", "comparison_opened", "lesson_viewed",
                    "anatomy_view", "demo_interaction", "structure_selected", "first_structure_identified",
                    "daily_challenge_started", "onboarding_started", "exercise_answered", "practice_answered",
                ):
                    s["exploration_started"] = True
                if ev in ("first_slice_changed", "workspace_interaction", "comparison_opened", "comparison_viewed",
                          "verified_overlay_viewed", "overlay_rendered", "structure_selected", "first_structure_identified"):
                    s["image_opened"] = True
                if ev == "view_changed" and str(meta.get("view") or "") in ("image", "stack", "volume"):
                    s["image_opened"] = True
                if ev in ("structure_selected", "first_structure_identified"):
                    s["structure_identified"] = True
                if ev in ("comparison_opened", "comparison_viewed", "compare_preset_changed", "lesson_viewed",
                          "exercise_answered", "practice_answered", "lesson_completed", "exercise_completed"):
                    s["comparison_or_lesson"] = True
                if ev == "feedback_submit":
                    s["feedback_submitted"] = True
                if r["engaged"]:
                    s["engaged"] = True
                if r["duration_ms"]:
                    s["duration_ms"] += int(r["duration_ms"])
                if ev == "demo_completed":
                    s["demo_completed"] = True
                if ev == "tour_completed":
                    s["tour_completed"] = True
                if ev == "tour_started":
                    s["tour_started"] = True
                if ev == "exercise_completed":
                    s["exercise_completed"] = True
                if ev == "verified_overlay_viewed" or ev == "overlay_rendered":
                    s["verified_overlay"] = True
                if ev == "comparison_opened" or ev == "comparison_viewed":
                    s["comparison_opened"] = True
                if ev == "first_slice_changed":
                    s["first_slice"] = True
                if ev == "first_image_rendered" or ev == "image_rendered":
                    s["first_image"] = True
                if ev in ("first_slice_changed", "view_changed", "workspace_interaction"):
                    s["first_interaction"] = True
                if ev == "page_view" and (r["surface"] in ("overview", "workspace") or r["path"] in ("/", "/workspace")):
                    s["demo_page"] = True
                if ev == "page_view" and (r["surface"] == "overview" or str(r["path"] or "") in ("/", "/index.html")):
                    s["homepage"] = True
                if ev in ("lesson_viewed", "exercise_answered", "practice_answered"):
                    s["lesson_started"] = True
                if ev in ("lesson_completed", "exercise_completed"):
                    s["lesson_completed"] = True
                if ev in ("exercise_answered", "practice_answered"):
                    s["quiz"] = True
                if ev == "app_error":
                    error_sessions.add(sid)
                d["sessions"].add(sid)

        total_sessions = len(sessions)
        engaged_sessions = sum(1 for s in sessions.values() if s["engaged"] or s["duration_ms"] >= 30000 or s["events"] >= 4)
        legacy_demo_completed = sum(1 for s in sessions.values() if s["demo_completed"])
        tour_completed = sum(1 for s in sessions.values() if s["tour_completed"])
        tour_started = sum(1 for s in sessions.values() if s["tour_started"])
        lessons_started_sessions = sum(1 for s in sessions.values() if s["lesson_started"])
        lessons_completed_sessions = sum(1 for s in sessions.values() if s["lesson_completed"])
        quiz_sessions = sum(1 for s in sessions.values() if s["quiz"])
        durations = [s["duration_ms"] for s in sessions.values() if s["duration_ms"] > 0]
        engaged_durations = [s["duration_ms"] for s in sessions.values() if s["engaged"] and s["duration_ms"] > 0] or durations
        avg_engaged_seconds = round(sum(engaged_durations) / len(engaged_durations) / 1000, 1) if engaged_durations else None
        sorted_durations = sorted(engaged_durations)
        if sorted_durations:
            mid = len(sorted_durations) // 2
            median_ms = sorted_durations[mid] if len(sorted_durations) % 2 else (sorted_durations[mid - 1] + sorted_durations[mid]) / 2
            median_engaged_seconds = round(median_ms / 1000, 1)
        else:
            median_engaged_seconds = None
        engagement_rate = round(engaged_sessions / total_sessions, 4) if total_sessions else None
        tutorial_completion_rate = round(tour_completed / tour_started, 4) if tour_started else None
        time_to_first = [
            s["first_interaction_ts"] - s["first_ts"]
            for s in sessions.values()
            if s["first_interaction_ts"] is not None and s["first_interaction_ts"] >= s["first_ts"]
        ]
        if time_to_first:
            time_to_first.sort()
            mid = len(time_to_first) // 2
            median_ttfi = round(time_to_first[mid] if len(time_to_first) % 2 else (time_to_first[mid - 1] + time_to_first[mid]) / 2, 1)
        else:
            median_ttfi = None
        quiz_accuracy = round(quiz_correct / (quiz_correct + quiz_incorrect), 4) if (quiz_correct + quiz_incorrect) else None

        def _count_with(pred) -> int:
            return sum(1 for s in sessions.values() if pred(s))

        funnel = [
            {"step": "website_opened", "label": "Website opened", "sessions": _count_with(lambda s: s["opened"])},
            {"step": "exploration_started", "label": "Exploration started", "sessions": _count_with(lambda s: s["exploration_started"])},
            {"step": "image_opened", "label": "Medical image intentionally opened", "sessions": _count_with(lambda s: s["image_opened"])},
            {"step": "structure_identified", "label": "Structure identified", "sessions": _count_with(lambda s: s["structure_identified"])},
            {"step": "comparison_or_lesson_started", "label": "Comparison or lesson started", "sessions": _count_with(lambda s: s["comparison_or_lesson"])},
            {"step": "quiz_attempted", "label": "Quiz attempted", "sessions": _count_with(lambda s: s["quiz"])},
            {"step": "lesson_completed", "label": "Lesson completed", "sessions": _count_with(lambda s: s["lesson_completed"])},
            {"step": "feedback_submitted", "label": "Feedback submitted", "sessions": _count_with(lambda s: s["feedback_submitted"])},
        ]
        for step in funnel:
            step["share_of_sessions"] = round(step["sessions"] / total_sessions, 4) if total_sessions else None
        for step in funnel:
            step["share_of_first_stage"] = round(step["sessions"] / funnel[0]["sessions"], 4) if funnel[0]["sessions"] else None
            step["share_of_homepage"] = step["share_of_first_stage"]

        imaging_interactions = (
            by_event.get("view_changed", 0) + by_event.get("overlay_rendered", 0)
            + by_event.get("workspace_interaction", 0) + by_event.get("image_rendered", 0)
            + by_event.get("first_slice_changed", 0) + by_event.get("verified_overlay_viewed", 0)
        )
        activity = {
            "image_rendered": by_event.get("image_rendered", 0),
            "view_changed": by_event.get("view_changed", 0),
            "overlay_rendered": by_event.get("overlay_rendered", 0),
            "comparison_viewed": by_event.get("comparison_viewed", 0),
            "exercise_answered": by_event.get("exercise_answered", 0),
            "practice_answered": by_event.get("practice_answered", 0),
            "lesson_viewed": by_event.get("lesson_viewed", 0),
            "lesson_completed": by_event.get("lesson_completed", 0),
            "lesson_bookmarked": by_event.get("lesson_bookmarked", 0),
            "worksheet_printed": by_event.get("worksheet_printed", 0),
            "mode_changed": by_event.get("mode_changed", 0),
            "feedback_view": by_event.get("feedback_view", 0),
            "first_image_rendered": by_event.get("first_image_rendered", 0),
            "first_slice_changed": by_event.get("first_slice_changed", 0),
            "exercise_completed": by_event.get("exercise_completed", 0),
            "verified_overlay_viewed": by_event.get("verified_overlay_viewed", 0),
            "comparison_opened": by_event.get("comparison_opened", 0),
            "tour_started": by_event.get("tour_started", 0),
            "tour_completed": by_event.get("tour_completed", 0),
            "tour_exited": by_event.get("tour_exited", 0),
            "step_performed": by_event.get("step_performed", 0),
            "step_skipped": by_event.get("step_skipped", 0),
            "downloads": by_event.get("download", 0),
            "feedback_received": fb_total,
            "app_error": by_event.get("app_error", 0),
            "session_end": by_event.get("session_end", 0),
        }
        definitions = {
            "page_view": "One page load. Reloads and back/forward navigation count as new views.",
            "session": "An anonymous browser-tab estimate from a random id kept in sessionStorage. Not a verified person.",
            "unique_visitors_estimate": "Count of distinct anonymous session ids in the range. An estimate only: the same person in two tabs or browsers counts twice, and a cleared tab counts again. No persistent identifier is used.",
            "returning_visitors_estimate": "Not measured. Returning visitors cannot be estimated responsibly without a persistent identifier or account, which OrthoScope does not use.",
            "active_sessions_5m": "Distinct sessions with at least one accepted event in the previous five minutes.",
            "daily_active_sessions": "Distinct anonymous sessions with at least one event on that UTC day.",
            "weekly_active_sessions": "Distinct anonymous sessions with at least one event in that Monday-to-Sunday UTC week.",
            "monthly_active_sessions": "Distinct anonymous sessions with at least one event in that UTC month.",
            "engaged_session": "A session with an explicit engagement flag, 30 s or more of accumulated visible time, or 4 or more events.",
            "engagement_rate": "Engaged sessions divided by all anonymous sessions in the range.",
            "avg_engaged_session_seconds": "Average accumulated visible seconds per engaged session with a session_end duration report. Sessions that never sent a duration are excluded.",
            "median_engaged_session_seconds": "Median accumulated visible seconds for the same sessions used for average engaged session time.",
            "time_to_first_interaction_seconds": "Median seconds from a session's first recorded event in range to its first non-page-view interaction event. A session that starts before the date range is measured from the range start.",
            "quiz_accuracy": "Correct answers divided by answers that carried a correct/incorrect outcome. Unanswered checks are not counted.",
            "tutorial_completion_rate": "Sessions with a hands-on tour_completed event divided by sessions with a tour_started event in the range.",
            "imaging_interactions": "Sum of slice/plane/view changes, rendered images, verified overlays and workspace interactions. Each counts as an interaction, not a visit.",
            "funnel": "Eight stages: website opened, exploration started, medical image intentionally opened, structure identified, comparison or lesson started, quiz attempted, lesson completed, feedback submitted. Each stage counts sessions with at least one qualifying event; stages need not happen in order, so a later stage can exceed an earlier one when visitors take a different route. A lesson counts as started only with a lesson event, not a page view; automated page renders and hover alone never count as structure identification.",
            "top_structures": "Structure selections from annotated images, volumes and anatomy pages, labeled by registry id (or structure slug where no registry id applies).",
            "top_lessons": "Lesson ids from lesson_viewed and lesson_completed event metadata. Completion rate is completed events divided by viewed events for the same lesson id.",
            "versions": "Content version (v) sent in event metadata for events created after this release, plus feedback client_version. Older events are shown as unversioned, not guessed.",
            "lessons_started": "Sessions with at least one lesson_viewed, exercise_answered or practice_answered event.",
            "lessons_completed": "Sessions with at least one lesson_completed or exercise_completed event.",
            "quiz_participation": "Sessions with at least one lesson knowledge check or randomized practice answer.",
            "first_image_rendered": "First decoded image frame drawn in the browser.",
            "structures_selected": "Times a visitor locked a draft anatomical outline on an annotated image (hover alone is not counted).",
            "first_structure_identified": "Anonymous sessions that locked their first structure (sent once per tab).",
            "daily_challenges_completed": "Completed five-question daily challenge rounds. Scores are stored only as counts, never linked to a person.",
            "first_slice_changed": "First intentional user slice change (slider, arrow button or keyboard).",
            "verified_overlay_viewed": "An overlay was drawn only after the image, transform and map passed verification.",
            "top_cases": "Synthetic exam identifiers sent with imaging events. These are fixture ids, never patient data.",
            "device": "Coarse category from viewport width only (mobile below 640 px, tablet below 1024 px). Not a fingerprint.",
            "referral_sources": "Campaign tag from ?ref= or ?utm_source=, otherwise a coarse category derived from the referring page type (direct, internal, search, social, external). The full referrer URL is never stored.",
            "tests_excluded": "Automated browsers (navigator.webdriver), opted-out browsers and browsers marked as owner are never counted.",
            "retention": "Anonymous usage events are kept so historical totals do not drop over time. The owner sets the retention window on the server (ORTHOSCOPE_ANALYTICS_RETENTION_DAYS; production uses 36500 days). Feedback is kept until the owner deletes it.",
            "missing_data": "No events means the page was not instrumented, a collector endpoint is not configured, the visitor opted out, a script blocked the request or nobody visited in the date range.",
            "counts_note": "Counts are events unless labelled sessions. One visitor can create several sessions.",
        }

        def _sorted_counts(d: dict[str, int], key: str) -> list[dict]:
            value_key = "views" if key == "path" else "events"
            return [{key: k, value_key: v} for k, v in sorted(d.items(), key=lambda kv: (-kv[1], kv[0]))[:15]]

        daily_out = [
            {"date": d["date"], "page_views": d["page_views"], "sessions": len(d["sessions"]), "active_sessions": len(d["sessions"])}
            for _, d in sorted(daily.items())
        ]
        # Distinct sessions per week/month from the days on which each session was active.
        week_sessions: dict[str, set[str]] = {}
        month_sessions: dict[str, set[str]] = {}
        for sid, s in sessions.items():
            for day in s["days"]:
                week_sessions.setdefault(_week_start(day), set()).add(sid)
                month_sessions.setdefault(day[:7], set()).add(sid)
        weekly: dict[str, dict] = {}
        monthly: dict[str, dict] = {}
        for d in daily_out:
            wk = _week_start(d["date"])
            w = weekly.setdefault(wk, {"week_start": wk, "page_views": 0, "sessions": 0, "active_sessions": 0})
            w["page_views"] += d["page_views"]
            mo = d["date"][:7]
            m = monthly.setdefault(mo, {"month": mo, "page_views": 0, "sessions": 0, "active_sessions": 0})
            m["page_views"] += d["page_views"]
        for wk, w in weekly.items():
            w["sessions"] = len(week_sessions.get(wk, set()))
            w["active_sessions"] = w["sessions"]
        for mo, m in monthly.items():
            m["sessions"] = len(month_sessions.get(mo, set()))
            m["active_sessions"] = m["sessions"]

        campaigns_out = _sorted_counts(campaigns, "campaign")
        today_iso = now.date().isoformat()
        return {
            "range": {"from": lo[:10], "to": hi[:10], "preset": (preset or "custom").lower()},
            "generated_at": utc_now(),
            "totals": {
                "page_views": by_event.get("page_view", 0),
                "distinct_sessions": total_sessions,
                "unique_visitors_estimate": total_sessions,
                "returning_visitors_estimate": None,
                "active_sessions_5m": int(active_row["n"]) if active_row else 0,
                "active_sessions_today": len(daily.get(today_iso, {}).get("sessions", set())),
                "engaged_sessions": engaged_sessions,
                "engagement_rate": engagement_rate,
                "avg_engaged_session_seconds": avg_engaged_seconds,
                "median_engaged_session_seconds": median_engaged_seconds,
                "time_to_first_interaction_seconds": median_ttfi,
                "tutorial_completion_rate": tutorial_completion_rate,
                "lessons_started_sessions": lessons_started_sessions,
                "lessons_completed_sessions": lessons_completed_sessions,
                "quiz_participation_sessions": quiz_sessions,
                "quiz_accuracy": quiz_accuracy,
                "quiz_correct_answers": quiz_correct,
                "quiz_incorrect_answers": quiz_incorrect,
                "exploration_started_sessions": funnel[1]["sessions"],
                "images_opened_sessions": funnel[2]["sessions"],
                "structures_identified_sessions": funnel[3]["sessions"],
                "comparison_or_lesson_sessions": funnel[4]["sessions"],
                "feedback_submitted_sessions": funnel[7]["sessions"],
                "imaging_interactions": imaging_interactions,
                "application_errors": by_event.get("app_error", 0),
                "feedback_technical_reports": fb_technical,
                "legacy_demo_sessions_completed": legacy_demo_completed,
                "tour_sessions_started": tour_started,
                "tour_sessions_completed": tour_completed,
                "downloads": by_event.get("download", 0),
                "feedback_count": fb_total,
                "events_total": len(rows),
                # OrthoScope 2.0 educational engagement (anonymous event counts).
                "structures_selected": by_event.get("structure_selected", 0),
                "first_structure_identified": by_event.get("first_structure_identified", 0),
                "daily_challenges_started": by_event.get("daily_challenge_started", 0),
                "daily_challenges_completed": by_event.get("daily_challenge_completed", 0),
                "onboarding_started": by_event.get("onboarding_started", 0),
                "onboarding_completed": by_event.get("onboarding_completed", 0),
                "compare_preset_changes": by_event.get("compare_preset_changed", 0),
            },
            "daily": daily_out,
            "weekly": [weekly[k] for k in sorted(weekly)],
            "monthly": [monthly[k] for k in sorted(monthly)],
            "top_pages": _sorted_counts(pages, "path"),
            "top_regions": _sorted_counts(regions, "region"),
            "top_datasets": _sorted_counts(datasets, "dataset_id"),
            "top_cases": _sorted_counts(cases, "case_key"),
            "top_devices": _sorted_counts(devices, "device"),
            "top_structures": _sorted_counts(structure_counts, "structure"),
            "top_lessons": [
                {
                    "lesson": key,
                    "viewed": lesson_viewed_by.get(key, 0),
                    "completed": lesson_completed_by.get(key, 0),
                    "completion_rate": round(lesson_completed_by.get(key, 0) / lesson_viewed_by[key], 4) if lesson_viewed_by.get(key) else None,
                }
                for key in sorted(
                    set(lesson_viewed_by) | set(lesson_completed_by),
                    key=lambda k: (-(lesson_viewed_by.get(k, 0) + lesson_completed_by.get(k, 0)), k),
                )[:15]
            ],
            "versions": [
                {
                    "version": key,
                    "events": v["events"],
                    "sessions": len(v["sessions"]),
                    "page_views": v["page_views"],
                    "feedback": int(next((row["n"] for row in fb_versions if row["version"] == key), 0)),
                }
                for key, v in sorted(
                    version_stats.items(), key=lambda kv: (-kv[1]["events"], kv[0])
                )[:20]
            ] + [
                {
                    "version": row["version"],
                    "events": 0,
                    "sessions": 0,
                    "page_views": 0,
                    "feedback": int(row["n"]),
                }
                for row in fb_versions
                if row["version"] not in version_stats
            ],
            "campaigns": campaigns_out,
            "referral_sources": campaigns_out,
            "lessons": {
                "started_events": by_event.get("lesson_viewed", 0),
                "completed_events": by_event.get("lesson_completed", 0),
                "started_sessions": lessons_started_sessions,
                "completed_sessions": lessons_completed_sessions,
                "quiz_participation_sessions": quiz_sessions,
                "quiz_answer_events": by_event.get("exercise_answered", 0) + by_event.get("practice_answered", 0),
                "quiz_correct_answers": quiz_correct,
                "quiz_incorrect_answers": quiz_incorrect,
                "quiz_accuracy": quiz_accuracy,
                "bookmark_events": by_event.get("lesson_bookmarked", 0),
                "worksheet_prints": by_event.get("worksheet_printed", 0),
            },
            "tutorial": {
                "started_sessions": tour_started,
                "completed_sessions": tour_completed,
                "completion_rate": tutorial_completion_rate,
            },
            "errors": {"events": by_event.get("app_error", 0), "sessions": len(error_sessions)},
            "feedback_summary": {
                "by_category": {r["category"]: int(r["n"]) for r in fb_rows},
                "ease": {str(r["ease"]): int(r["n"]) for r in fb_ease},
                "again": {str(r["again"]): int(r["n"]) for r in fb_again},
                "technical_issue_reports": fb_technical,
            },
            "by_event": by_event,
            "by_surface": by_surface,
            "feedback_by_category": {r["category"]: int(r["n"]) for r in fb_rows},
            "funnel": funnel,
            "activity": activity,
            "definitions": definitions,
            "note": OWNER_ANALYTICS_NOTE,
        }

    def owner_events(self, from_date: str | None = None, to_date: str | None = None, preset: str | None = None) -> list[dict]:
        lo, hi = _resolve_range(preset, from_date, to_date)
        with self._connect() as con:
            rows = con.execute(
                "SELECT event, surface, session_id, event_id, path, region, dataset_id, campaign, engaged, duration_ms, case_key, device, created_at "
                "FROM usage_events WHERE created_at >= ? AND created_at <= ? ORDER BY created_at ASC, id ASC",
                (lo, hi),
            ).fetchall()
        return [
            {
                "event": r["event"], "surface": r["surface"], "session_id": r["session_id"], "event_id": r["event_id"],
                "path": r["path"], "region": r["region"], "dataset_id": r["dataset_id"], "campaign": r["campaign"],
                "engaged": bool(r["engaged"]), "duration_ms": r["duration_ms"], "case_key": r["case_key"],
                "device": r["device"], "created_at": r["created_at"],
            }
            for r in rows
        ]

    def count_feedback(self) -> int:
        with self._connect() as con:
            return int(con.execute("SELECT COUNT(*) AS n FROM feedback").fetchone()["n"])
