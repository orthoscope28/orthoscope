"""SQLite storage for voluntary feedback and privacy-conscious aggregate usage events.

Only two tables are stored: feedback submissions and anonymous event counters
(event name + surface + small metadata object + timestamp). No IP addresses,
cookies, user identifiers or medical information are collected.
"""
from __future__ import annotations

import json
import sqlite3
import threading
from pathlib import Path

from research.utils import utc_now

EVENT_TYPES = ["page_view", "docs_view", "workspace_interaction", "demo_interaction", "download"]
SURFACES = ["overview", "workspace", "experiments", "compare", "datasets", "validation", "docs", "about", "download"]
FEEDBACK_CATEGORIES = ["feature", "scientific", "usability", "evaluation", "application", "other"]

ANALYTICS_NOTE = (
    "Aggregate counts only. They do not identify people and do not represent verified researchers, "
    "adoption or clinical use."
)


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
                    created_at TEXT NOT NULL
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
                    created_at TEXT NOT NULL
                )
                """
            )
            con.execute("CREATE INDEX IF NOT EXISTS idx_usage_event ON usage_events(event)")
            con.execute("CREATE INDEX IF NOT EXISTS idx_usage_created ON usage_events(created_at)")

    # ------------------------------------------------------------------ writes
    def add_feedback(self, category: str, message: str, role: str | None = None, contact: str | None = None) -> int:
        with self._lock, self._connect() as con:
            cur = con.execute(
                "INSERT INTO feedback (category, message, role, contact, created_at) VALUES (?, ?, ?, ?, ?)",
                (category, message, role, contact, utc_now()),
            )
            return int(cur.lastrowid)

    def add_event(self, event: str, surface: str, meta: dict | None = None) -> None:
        payload = json.dumps(meta, ensure_ascii=False) if meta else None
        with self._lock, self._connect() as con:
            con.execute(
                "INSERT INTO usage_events (event, surface, meta, created_at) VALUES (?, ?, ?, ?)",
                (event, surface, payload, utc_now()),
            )

    # ------------------------------------------------------------------ reads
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

    def count_feedback(self) -> int:
        with self._connect() as con:
            return int(con.execute("SELECT COUNT(*) AS n FROM feedback").fetchone()["n"])
