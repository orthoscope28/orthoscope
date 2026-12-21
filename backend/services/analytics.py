"""Voluntary feedback and privacy-conscious aggregate usage analytics."""
from __future__ import annotations

from backend.config import Settings
from backend.db import Database
from backend.schemas import AnalyticsEventCreate, FeedbackCreate


class AnalyticsService:
    def __init__(self, db: Database, settings: Settings):
        self.db = db
        self.settings = settings

    def submit_feedback(self, body: FeedbackCreate) -> dict:
        fid = self.db.add_feedback(category=body.category, message=body.message, role=body.role, contact=body.contact)
        return {"ok": True, "id": fid, "message": "Thank you. Your feedback was stored for review."}

    def record_event(self, body: AnalyticsEventCreate) -> dict:
        self.db.add_event(event=body.event, surface=body.surface, meta=body.meta)
        return {"ok": True}

    def summary(self) -> dict:
        return self.db.analytics_summary(self.settings.github_url)
