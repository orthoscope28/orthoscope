"""SQLite storage for voluntary feedback and privacy-conscious aggregate usage events.

Only two tables are stored: feedback submissions and anonymous usage events
(event name, surface, small metadata, optional anonymous session id, timestamp).
No IP addresses, cookies, browser fingerprints, user identifiers or medical
information are collected or stored.

Schema versioning: ``PRAGMA user_version`` records the schema version (2 = v2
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

SCHEMA_VERSION = 2

EVENT_TYPES = ["page_view", "docs_view", "workspace_interaction", "demo_interaction", "download"]
SURFACES = ["overview", "workspace", "experiments", "compare", "datasets", "validation", "docs", "about", "download"]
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
            for name, ddl in _EVENT_COLUMNS_V2:
                if name not in ev_cols:
                    con.execute(f"ALTER TABLE usage_events ADD COLUMN {name} {ddl}")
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
    ) -> int:
        now = utc_now()
        with self._lock, self._connect() as con:
            cur = con.execute(
                "INSERT INTO feedback (category, message, role, contact, background, status, created_at, updated_at) VALUES (?, ?, ?, ?, ?, 'received', ?, ?)",
                (category, message, role, contact, background, now, now),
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
    ) -> bool:
        """Store one anonymous event. Returns False when ``event_id`` was already recorded (deduplicated)."""
        payload = json.dumps(meta, ensure_ascii=False) if meta else None
        try:
            with self._lock, self._connect() as con:
                con.execute(
                    "INSERT INTO usage_events (event, surface, meta, session_id, event_id, path, region, dataset_id, campaign, engaged, duration_ms, created_at) "
                    "VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
                    (
                        event, surface, payload, session_id, event_id, path, region, dataset_id, campaign,
                        1 if engaged else 0, duration_ms, utc_now(),
                    ),
                )
            return True
        except sqlite3.IntegrityError:
            return False

    def update_feedback_status(self, feedback_id: int, status: str) -> dict | None:
        now = utc_now()
        with self._lock, self._connect() as con:
            cur = con.execute("UPDATE feedback SET status = ?, updated_at = ? WHERE id = ?", (status, now, int(feedback_id)))
            if cur.rowcount == 0:
                return None
        return self.get_feedback(feedback_id)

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
            "status": row["status"] or "received",
            "created_at": row["created_at"],
            "updated_at": row["updated_at"],
        }

    def list_feedback(self, status: str | None = None, category: str | None = None, limit: int = 100, offset: int = 0) -> dict:
        where = []
        params: list = []
        if status:
            where.append("status = ?")
            params.append(status)
        if category:
            where.append("category = ?")
            params.append(category)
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

    def owner_analytics(self, from_date: str | None = None, to_date: str | None = None, active_window_minutes: int = 5) -> dict:
        """Owner-only analytics summary for a date range (inclusive, UTC dates)."""
        lo, hi = _day_bounds(from_date, to_date)
        now = datetime.now(timezone.utc)
        cutoff = (now - timedelta(minutes=active_window_minutes)).strftime("%Y-%m-%dT%H:%M:%SZ")
        with self._connect() as con:
            rows = con.execute(
                "SELECT event, surface, session_id, path, region, dataset_id, campaign, engaged, duration_ms, created_at "
                "FROM usage_events WHERE created_at >= ? AND created_at <= ? ORDER BY created_at ASC",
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
        by_event: dict[str, int] = {}
        by_surface: dict[str, int] = {}
        sessions: dict[str, dict] = {}
        pages: dict[str, int] = {}
        regions: dict[str, int] = {}
        datasets: dict[str, int] = {}
        campaigns: dict[str, int] = {}
        daily: dict[str, dict] = {}
        for r in rows:
            ev = r["event"]
            by_event[ev] = by_event.get(ev, 0) + 1
            by_surface[r["surface"]] = by_surface.get(r["surface"], 0) + 1
            day = str(r["created_at"])[:10]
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
            sid = r["session_id"]
            if sid:
                s = sessions.setdefault(sid, {"engaged": False, "duration_ms": 0, "events": 0, "demo_completed": False, "day": day})
                s["events"] += 1
                if r["engaged"]:
                    s["engaged"] = True
                if r["duration_ms"]:
                    s["duration_ms"] += int(r["duration_ms"])
                if ev == "demo_completed":
                    s["demo_completed"] = True
                d["sessions"].add(sid)
        engaged_sessions = sum(1 for s in sessions.values() if s["engaged"] or s["duration_ms"] >= 30000 or s["events"] >= 4)
        demo_completed = sum(1 for s in sessions.values() if s["demo_completed"])

        def _sorted_counts(d: dict[str, int], key: str) -> list[dict]:
            return [{key: k, ("views" if key == "path" else "events"): v} for k, v in sorted(d.items(), key=lambda kv: (-kv[1], kv[0]))[:15]]

        daily_out = [{"date": d["date"], "page_views": d["page_views"], "sessions": len(d["sessions"])} for _, d in sorted(daily.items())]
        weekly: dict[str, dict] = {}
        monthly: dict[str, dict] = {}
        for d in daily_out:
            wk = _week_start(d["date"])
            w = weekly.setdefault(wk, {"week_start": wk, "page_views": 0, "sessions": 0})
            w["page_views"] += d["page_views"]
            w["sessions"] += d["sessions"]
            mo = d["date"][:7]
            m = monthly.setdefault(mo, {"month": mo, "page_views": 0, "sessions": 0})
            m["page_views"] += d["page_views"]
            m["sessions"] += d["sessions"]
        return {
            "range": {"from": lo[:10], "to": hi[:10]},
            "generated_at": utc_now(),
            "totals": {
                "page_views": by_event.get("page_view", 0),
                "distinct_sessions": len(sessions),
                "active_sessions_5m": int(active_row["n"]) if active_row else 0,
                "engaged_sessions": engaged_sessions,
                "demo_sessions_completed": demo_completed,
                "downloads": by_event.get("download", 0),
                "feedback_count": fb_total,
                "events_total": len(rows),
            },
            "daily": daily_out,
            "weekly": [weekly[k] for k in sorted(weekly)],
            "monthly": [monthly[k] for k in sorted(monthly)],
            "top_pages": _sorted_counts(pages, "path"),
            "top_regions": _sorted_counts(regions, "region"),
            "top_datasets": _sorted_counts(datasets, "dataset_id"),
            "campaigns": _sorted_counts(campaigns, "campaign"),
            "by_event": by_event,
            "by_surface": by_surface,
            "feedback_by_category": {r["category"]: int(r["n"]) for r in fb_rows},
            "note": OWNER_ANALYTICS_NOTE,
        }

    def owner_events(self, from_date: str | None = None, to_date: str | None = None) -> list[dict]:
        lo, hi = _day_bounds(from_date, to_date)
        with self._connect() as con:
            rows = con.execute(
                "SELECT event, surface, session_id, event_id, path, region, dataset_id, campaign, engaged, duration_ms, created_at "
                "FROM usage_events WHERE created_at >= ? AND created_at <= ? ORDER BY created_at ASC, id ASC",
                (lo, hi),
            ).fetchall()
        return [
            {
                "event": r["event"], "surface": r["surface"], "session_id": r["session_id"], "event_id": r["event_id"],
                "path": r["path"], "region": r["region"], "dataset_id": r["dataset_id"], "campaign": r["campaign"],
                "engaged": bool(r["engaged"]), "duration_ms": r["duration_ms"], "created_at": r["created_at"],
            }
            for r in rows
        ]

    def count_feedback(self) -> int:
        with self._connect() as con:
            return int(con.execute("SELECT COUNT(*) AS n FROM feedback").fetchone()["n"])
