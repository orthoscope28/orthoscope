"""Voluntary feedback and privacy-conscious aggregate usage analytics.

Public endpoints accept anonymous events and feedback. Owner-only analytics and
feedback review require the ``X-Owner-Token`` header to match the server-side
``ORTHOSCOPE_OWNER_TOKEN``. The owner area is never open by default and never
trusts the client address (no localhost bypass).

Rate limits are kept in memory and keyed by a salted hash of the client address.
The raw address and the hash are never written to the database.
"""
from __future__ import annotations

import csv
import hashlib
import io
import secrets
import threading
import time

from backend.config import Settings
from backend.db import Database
from backend.errors import APIError
from backend.schemas import AnalyticsEventCreate, FeedbackCreate
from backend.services.csvsafe import sanitize_csv_cell

EVENT_EXPORT_COLUMNS = [
    "event", "surface", "session_id", "event_id", "path", "region", "dataset_id", "campaign",
    "engaged", "duration_ms", "created_at",
]
FEEDBACK_EXPORT_COLUMNS = ["id", "category", "status", "role", "background", "message", "contact", "created_at", "updated_at"]


LOCAL_PEERS = {"127.0.0.1", "::1", "testclient"}


class _RateLimiter:
    """In-memory sliding-window limiter. Nothing is persisted or logged."""

    def __init__(self, salt: str | None = None):
        self._salt = (salt or secrets.token_hex(16)).encode("utf-8")
        self._hits: dict[str, list[float]] = {}
        self._lock = threading.Lock()

    def _key(self, client: str) -> str:
        return hashlib.sha256(self._salt + client.encode("utf-8")).hexdigest()

    def check(self, client: str, bucket: str, limit: int, window_seconds: int) -> None:
        now = time.time()
        key = f"{bucket}:{self._key(client)}"
        with self._lock:
            hits = [t for t in self._hits.get(key, []) if now - t < window_seconds]
            if len(hits) >= limit:
                retry = max(1, int(window_seconds - (now - hits[0])))
                self._hits[key] = hits
                raise APIError(
                    429,
                    "rate_limited",
                    "Too many requests. Please wait and try again.",
                    {"bucket": bucket, "limit": limit, "window_seconds": window_seconds, "retry_after_seconds": retry},
                    headers={"Retry-After": str(retry)},
                )
            hits.append(now)
            self._hits[key] = hits
            if len(self._hits) > 5000:  # opportunistic cleanup of stale keys
                for k in [k for k, v in self._hits.items() if not v or now - v[-1] > 3600]:
                    self._hits.pop(k, None)


class AnalyticsService:
    def __init__(self, db: Database, settings: Settings):
        self.db = db
        self.settings = settings
        self._limiter = _RateLimiter()

    # ------------------------------------------------------------------ public
    @staticmethod
    def _client(request) -> str:
        """Rate-limit key for the caller.

        Behind the bundled web proxy the socket peer is loopback; in that case the first
        `X-Forwarded-For` entry identifies the visitor. The header is ignored for any
        non-loopback peer so a direct client cannot spoof it. Nothing is stored or logged.
        """
        peer = request.client.host if getattr(request, "client", None) else "unknown"
        if peer in LOCAL_PEERS:
            forwarded = request.headers.get("x-forwarded-for") or ""
            first = forwarded.split(",")[0].strip()
            if first:
                return first
        return peer

    def submit_feedback(self, body: FeedbackCreate, request=None) -> dict:
        if request is not None:
            self._limiter.check(
                self._client(request), "feedback", int(self.settings.rate_limit_feedback_per_hour), 3600
            )
        fid = self.db.add_feedback(
            category=body.category, message=body.message, role=body.role, contact=body.contact, background=body.background
        )
        return {
            "ok": True,
            "id": fid,
            "status": "received",
            "message": "Thank you. Your feedback was stored for owner review. Individual feedback is private by default.",
        }

    def record_event(self, body: AnalyticsEventCreate, request=None) -> dict:
        if request is not None:
            self._limiter.check(self._client(request), "events", int(self.settings.rate_limit_events_per_min), 60)
        stored = self.db.add_event(
            event=body.event,
            surface=body.surface,
            meta=body.meta,
            session_id=body.session_id,
            event_id=body.event_id,
            path=body.path,
            region=body.region,
            dataset_id=body.dataset_id,
            campaign=body.campaign,
            engaged=bool(body.engaged),
            duration_ms=body.duration_ms,
        )
        return {"ok": True, "deduplicated": not stored}

    def summary(self) -> dict:
        return self.db.analytics_summary(self.settings.github_url)

    # ------------------------------------------------------------------ owner
    def owner_analytics(self, from_date: str | None, to_date: str | None) -> dict:
        return self.db.owner_analytics(from_date, to_date)

    def owner_analytics_export(self, from_date: str | None, to_date: str | None, fmt: str) -> tuple[str, str, str]:
        fmt = (fmt or "csv").lower()
        data = self.db.owner_analytics(from_date, to_date)
        rng = data["range"]
        if fmt == "json":
            import json

            return json.dumps(data, indent=2), f"orthoscope_analytics_{rng['from']}_{rng['to']}.json", "application/json"
        if fmt != "csv":
            raise APIError(400, "validation_error", "Parameter 'format' must be 'csv' or 'json'.", {"allowed": ["csv", "json"]})
        buf = io.StringIO()
        w = csv.writer(buf)
        w.writerow(["section", "key", "value"])
        w.writerow(["range", "from", rng["from"]])
        w.writerow(["range", "to", rng["to"]])
        for k, v in data["totals"].items():
            w.writerow(["total", sanitize_csv_cell(k), sanitize_csv_cell(v)])
        for k, v in data["by_event"].items():
            w.writerow(["by_event", sanitize_csv_cell(k), sanitize_csv_cell(v)])
        for k, v in data["by_surface"].items():
            w.writerow(["by_surface", sanitize_csv_cell(k), sanitize_csv_cell(v)])
        for step in data.get("funnel", []):
            w.writerow(["funnel", sanitize_csv_cell(step.get("step")), sanitize_csv_cell(step.get("sessions"))])
        for row in data["daily"]:
            w.writerow(["daily", sanitize_csv_cell(row["date"]), f"page_views={row['page_views']}; sessions={row['sessions']}"])
        for row in data["top_pages"]:
            w.writerow(["top_page", sanitize_csv_cell(row["path"]), sanitize_csv_cell(row["views"])])
        for row in data["top_regions"]:
            w.writerow(["top_region", sanitize_csv_cell(row["region"]), sanitize_csv_cell(row["events"])])
        for row in data["top_datasets"]:
            w.writerow(["top_dataset", sanitize_csv_cell(row["dataset_id"]), sanitize_csv_cell(row["events"])])
        for k, v in data["feedback_by_category"].items():
            w.writerow(["feedback_by_category", sanitize_csv_cell(k), sanitize_csv_cell(v)])
        return buf.getvalue(), f"orthoscope_analytics_{rng['from']}_{rng['to']}.csv", "text/csv; charset=utf-8"

    def owner_events_export(self, from_date: str | None, to_date: str | None, fmt: str) -> tuple[str, str, str]:
        fmt = (fmt or "csv").lower()
        rows = self.db.owner_events(from_date, to_date)
        if fmt == "json":
            import json

            return json.dumps({"events": rows}, indent=2), "orthoscope_events.json", "application/json"
        if fmt != "csv":
            raise APIError(400, "validation_error", "Parameter 'format' must be 'csv' or 'json'.", {"allowed": ["csv", "json"]})
        buf = io.StringIO()
        w = csv.DictWriter(buf, fieldnames=EVENT_EXPORT_COLUMNS)
        w.writeheader()
        for r in rows:
            w.writerow({k: sanitize_csv_cell(r.get(k)) for k in EVENT_EXPORT_COLUMNS})
        return buf.getvalue(), "orthoscope_events.csv", "text/csv; charset=utf-8"

    def owner_feedback(self, status: str | None, category: str | None, limit: int, offset: int) -> dict:
        if status and status not in ("received", "under_review", "implemented", "declined"):
            raise APIError(400, "validation_error", f"Unknown feedback status '{status}'.", {"allowed": ["received", "under_review", "implemented", "declined"]})
        data = self.db.list_feedback(status=status, category=category, limit=limit, offset=offset)
        data["note"] = "Individual feedback is private to the platform owner. Do not publish or quote reviewers without their permission."
        return data

    def owner_feedback_update(self, feedback_id: int, status: str) -> dict:
        row = self.db.update_feedback_status(feedback_id, status)
        if row is None:
            raise APIError(404, "not_found", f"Feedback entry {feedback_id} was not found.")
        return {"ok": True, "item": row}

    def owner_feedback_export(self, fmt: str, status: str | None = None) -> tuple[str, str, str]:
        fmt = (fmt or "csv").lower()
        items = self.db.list_feedback(status=status, limit=100000, offset=0)["items"]
        if fmt == "json":
            import json

            return json.dumps({"feedback": items}, indent=2), "orthoscope_feedback.json", "application/json"
        if fmt != "csv":
            raise APIError(400, "validation_error", "Parameter 'format' must be 'csv' or 'json'.", {"allowed": ["csv", "json"]})
        buf = io.StringIO()
        w = csv.DictWriter(buf, fieldnames=FEEDBACK_EXPORT_COLUMNS)
        w.writeheader()
        for r in items:
            w.writerow({k: sanitize_csv_cell(r.get(k)) for k in FEEDBACK_EXPORT_COLUMNS})
        return buf.getvalue(), "orthoscope_feedback.csv", "text/csv; charset=utf-8"
