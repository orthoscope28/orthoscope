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
    "engaged", "duration_ms", "case_key", "device", "created_at",
]
FEEDBACK_EXPORT_COLUMNS = [
    "id", "category", "status", "priority", "client_version", "role", "background", "goal", "ease", "helpful",
    "confusing", "want_added", "again", "technical_issue", "page_path", "message", "contact", "created_at", "updated_at",
]
FEEDBACK_STATUSES = ["received", "under_review", "resolved", "implemented", "declined", "duplicate"]
FEEDBACK_PRIORITIES = ["low", "normal", "high", "urgent"]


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
        # Data retention limit: anonymous usage events older than the window are removed
        # when the service starts. Feedback is never removed automatically.
        retention_days = int(getattr(settings, "analytics_retention_days", 180) or 180)
        try:
            self.db.purge_old_events(retention_days)
        except Exception:
            pass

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
        # Honeypot: a filled hidden field means a bot. Accept without storing so the
        # response does not tell the bot what happened.
        if body.website and body.website.strip():
            return {
                "ok": True,
                "id": None,
                "status": "received",
                "message": "Thank you. Your feedback was received.",
            }
        # Minimum time on form: a genuine visitor cannot read and answer in under 1.2 s.
        if body.elapsed_ms is not None and body.elapsed_ms < 1200:
            raise APIError(
                400,
                "submitted_too_fast",
                "The form was submitted too quickly. Please check your answers and submit again.",
                {"min_elapsed_ms": 1200},
            )
        fid = self.db.add_feedback(
            category=body.category,
            message=body.message,
            role=body.role,
            contact=body.contact,
            background=body.background,
            goal=body.goal,
            ease=body.ease,
            helpful=body.helpful,
            confusing=body.confusing,
            want_added=body.want_added,
            again=body.again,
            technical_issue=bool(body.technical_issue),
            page_path=body.page_path,
            elapsed_ms=body.elapsed_ms,
            client_version=body.client_version,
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
            case_key=body.case_key,
            device=body.device,
        )
        return {"ok": True, "deduplicated": not stored}

    def summary(self) -> dict:
        return self.db.analytics_summary(self.settings.github_url)

    # ------------------------------------------------------------------ owner
    def owner_analytics(self, from_date: str | None, to_date: str | None, preset: str | None = None) -> dict:
        return self.db.owner_analytics(from_date, to_date, preset=preset)

    def owner_analytics_export(self, from_date: str | None, to_date: str | None, fmt: str, preset: str | None = None) -> tuple[str, str, str]:
        fmt = (fmt or "csv").lower()
        data = self.db.owner_analytics(from_date, to_date, preset=preset)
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
            w.writerow(["daily", sanitize_csv_cell(row["date"]), f"page_views={row['page_views']}; sessions={row['sessions']}; active_sessions={row.get('active_sessions', row['sessions'])}"])
        for row in data["weekly"]:
            w.writerow(["weekly", sanitize_csv_cell(row["week_start"]), f"page_views={row['page_views']}; sessions={row['sessions']}"])
        for row in data["monthly"]:
            w.writerow(["monthly", sanitize_csv_cell(row["month"]), f"page_views={row['page_views']}; sessions={row['sessions']}"])
        for row in data["top_pages"]:
            w.writerow(["top_page", sanitize_csv_cell(row["path"]), sanitize_csv_cell(row["views"])])
        for row in data["top_regions"]:
            w.writerow(["top_region", sanitize_csv_cell(row["region"]), sanitize_csv_cell(row["events"])])
        for row in data["top_cases"]:
            w.writerow(["top_case", sanitize_csv_cell(row["case_key"]), sanitize_csv_cell(row["events"])])
        for row in data["top_devices"]:
            w.writerow(["top_device", sanitize_csv_cell(row["device"]), sanitize_csv_cell(row["events"])])
        for row in data.get("top_structures", []):
            w.writerow(["top_structure", sanitize_csv_cell(row["structure"]), sanitize_csv_cell(row["events"])])
        for row in data.get("top_lessons", []):
            w.writerow(["top_lesson", sanitize_csv_cell(row["lesson"]), f"viewed={row['viewed']}; completed={row['completed']}; completion_rate={row['completion_rate']}"])
        for row in data.get("versions", []):
            w.writerow(["version", sanitize_csv_cell(row["version"]), f"events={row['events']}; sessions={row['sessions']}; page_views={row['page_views']}; feedback={row['feedback']}"])
        for row in data["referral_sources"]:
            w.writerow(["referral_source", sanitize_csv_cell(row["campaign"]), sanitize_csv_cell(row["events"])])
        for row in data["top_datasets"]:
            w.writerow(["top_dataset", sanitize_csv_cell(row["dataset_id"]), sanitize_csv_cell(row["events"])])
        for k, v in data["lessons"].items():
            w.writerow(["lessons", sanitize_csv_cell(k), sanitize_csv_cell(v)])
        for k, v in data["tutorial"].items():
            w.writerow(["tutorial", sanitize_csv_cell(k), sanitize_csv_cell(v)])
        for k, v in data["errors"].items():
            w.writerow(["errors", sanitize_csv_cell(k), sanitize_csv_cell(v)])
        for k, v in data["feedback_by_category"].items():
            w.writerow(["feedback_by_category", sanitize_csv_cell(k), sanitize_csv_cell(v)])
        for k, v in data["feedback_summary"]["ease"].items():
            w.writerow(["feedback_ease", sanitize_csv_cell(k), sanitize_csv_cell(v)])
        for k, v in data["feedback_summary"]["again"].items():
            w.writerow(["feedback_again", sanitize_csv_cell(k), sanitize_csv_cell(v)])
        return buf.getvalue(), f"orthoscope_analytics_{rng['from']}_{rng['to']}.csv", "text/csv; charset=utf-8"

    def owner_events_export(self, from_date: str | None, to_date: str | None, fmt: str, preset: str | None = None) -> tuple[str, str, str]:
        fmt = (fmt or "csv").lower()
        rows = self.db.owner_events(from_date, to_date, preset=preset)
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

    def owner_feedback(
        self,
        status: str | None,
        category: str | None,
        limit: int,
        offset: int,
        priority: str | None = None,
        q: str | None = None,
    ) -> dict:
        if status and status not in FEEDBACK_STATUSES:
            raise APIError(400, "validation_error", f"Unknown feedback status '{status}'.", {"allowed": FEEDBACK_STATUSES})
        if priority and priority not in FEEDBACK_PRIORITIES:
            raise APIError(400, "validation_error", f"Unknown feedback priority '{priority}'.", {"allowed": FEEDBACK_PRIORITIES})
        if q and len(q) > 120:
            raise APIError(400, "validation_error", "Search text must be 120 characters or fewer.")
        data = self.db.list_feedback(status=status, category=category, limit=limit, offset=offset, priority=priority, q=q)
        data["note"] = "Individual feedback is private to the platform owner. Do not publish or quote reviewers without their permission."
        return data

    def owner_feedback_update(
        self,
        feedback_id: int,
        status: str | None = None,
        priority: str | None = None,
    ) -> dict:
        if status is None and priority is None:
            raise APIError(400, "validation_error", "Provide a status or a priority to update.")
        if status is not None and status not in FEEDBACK_STATUSES:
            raise APIError(400, "validation_error", f"Unknown feedback status '{status}'.", {"allowed": FEEDBACK_STATUSES})
        if priority is not None and priority not in FEEDBACK_PRIORITIES:
            raise APIError(400, "validation_error", f"Unknown feedback priority '{priority}'.", {"allowed": FEEDBACK_PRIORITIES})
        row = self.db.update_feedback(feedback_id, status=status, priority=priority)
        if row is None:
            raise APIError(404, "not_found", f"Feedback entry {feedback_id} was not found.")
        return {"ok": True, "item": row}

    def owner_feedback_export(
        self,
        fmt: str,
        status: str | None = None,
        category: str | None = None,
        priority: str | None = None,
        q: str | None = None,
    ) -> tuple[str, str, str]:
        fmt = (fmt or "csv").lower()
        if status and status not in FEEDBACK_STATUSES:
            raise APIError(400, "validation_error", f"Unknown feedback status '{status}'.", {"allowed": FEEDBACK_STATUSES})
        if priority and priority not in FEEDBACK_PRIORITIES:
            raise APIError(400, "validation_error", f"Unknown feedback priority '{priority}'.", {"allowed": FEEDBACK_PRIORITIES})
        if q and len(q) > 120:
            raise APIError(400, "validation_error", "Search text must be 120 characters or fewer.")
        items = self.db.list_feedback(status=status, category=category, priority=priority, q=q, limit=100000, offset=0)["items"]
        if fmt == "json":
            import json

            return json.dumps({"feedback": items}, indent=2), "orthoscope_feedback.json", "application/json"
        if fmt != "csv":
            raise APIError(400, "validation_error", "Parameter 'format' must be 'csv' or 'json'.", {"allowed": ["csv", "json"]})
        buf = io.StringIO()
        w = csv.DictWriter(buf, fieldnames=FEEDBACK_EXPORT_COLUMNS)
        w.writeheader()
        for r in items:
            row = {k: sanitize_csv_cell(r.get(k)) for k in FEEDBACK_EXPORT_COLUMNS}
            row["technical_issue"] = sanitize_csv_cell(1 if r.get("technical_issue") else 0)
            w.writerow(row)
        return buf.getvalue(), "orthoscope_feedback.csv", "text/csv; charset=utf-8"
