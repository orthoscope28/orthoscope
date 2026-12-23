"""Pydantic request models for the OrthoScope Research API."""
from __future__ import annotations

import re
from typing import Literal

from pydantic import BaseModel, Field, field_validator

FeedbackCategory = Literal["feature", "scientific", "usability", "evaluation", "application", "other"]
FeedbackStatus = Literal["received", "under_review", "implemented", "declined"]

EVENT_TYPES = [
    "page_view", "docs_view", "workspace_interaction", "demo_interaction", "download",
    "anatomy_view", "dataset_view", "model_view", "feedback_submit", "demo_step", "demo_completed",
    "experiment_view", "glossary_view",
    "image_rendered", "view_changed", "exercise_answered", "lesson_viewed", "lesson_completed",
    "overlay_rendered", "comparison_viewed",
    # Hands-on tutorial and first-use funnel events (versioned; never combined with legacy demo_completed).
    "first_image_rendered", "first_slice_changed", "exercise_completed", "verified_overlay_viewed",
    "comparison_opened", "tour_started", "step_performed", "step_skipped", "tour_exited", "tour_completed",
]
SURFACES = [
    "overview", "workspace", "experiments", "compare", "datasets", "validation", "docs", "about", "download",
    "anatomy", "registry", "feedback", "glossary", "admin", "learn", "atlas",
]
FEEDBACK_CATEGORIES = ["feature", "scientific", "usability", "evaluation", "application", "other"]
FEEDBACK_STATUSES = ["received", "under_review", "implemented", "declined"]

EventType = Literal[
    "page_view", "docs_view", "workspace_interaction", "demo_interaction", "download",
    "anatomy_view", "dataset_view", "model_view", "feedback_submit", "demo_step", "demo_completed",
    "experiment_view", "glossary_view",
    "image_rendered", "view_changed", "exercise_answered", "lesson_viewed", "lesson_completed",
    "overlay_rendered", "comparison_viewed",
    "first_image_rendered", "first_slice_changed", "exercise_completed", "verified_overlay_viewed",
    "comparison_opened", "tour_started", "step_performed", "step_skipped", "tour_exited", "tour_completed",
]
EventSurface = Literal[
    "overview", "workspace", "experiments", "compare", "datasets", "validation", "docs", "about", "download",
    "anatomy", "registry", "feedback", "glossary", "admin", "learn", "atlas",
]

_SAFE_ID = re.compile(r"^[A-Za-z0-9_.:-]{1,64}$")
# Public analytics must never store answer keys, correctness, case identifiers, raw queries, referrers or credentials.
_PRIVATE_META_KEYS = {
    "correct", "answer", "answer_id", "answer_index", "case", "case_id", "exam_id", "patient",
    "query", "q", "referrer", "referer", "ip", "token", "research_token", "owner_token", "email",
}


class FeedbackCreate(BaseModel):
    category: FeedbackCategory
    message: str = Field(min_length=10, max_length=4000)
    role: str | None = Field(default=None, max_length=60)
    background: str | None = Field(default=None, max_length=120)
    contact: str | None = Field(default=None, max_length=120)

    @field_validator("message")
    @classmethod
    def _strip_message(cls, v: str) -> str:
        v = v.strip()
        if len(v) < 10:
            raise ValueError("message must contain at least 10 non-whitespace characters")
        return v

    @field_validator("role", "contact", "background")
    @classmethod
    def _clean_optional(cls, v: str | None) -> str | None:
        if v is None:
            return None
        v = v.strip()
        return v or None


class FeedbackStatusUpdate(BaseModel):
    status: FeedbackStatus


class AnalyticsEventCreate(BaseModel):
    event: EventType
    surface: EventSurface
    meta: dict[str, str | int | float | bool] | None = None
    session_id: str | None = Field(default=None, max_length=64)
    event_id: str | None = Field(default=None, max_length=64)
    path: str | None = Field(default=None, max_length=200)
    region: str | None = Field(default=None, max_length=64)
    dataset_id: str | None = Field(default=None, max_length=64)
    campaign: str | None = Field(default=None, max_length=64)
    engaged: bool | None = None
    duration_ms: int | None = Field(default=None, ge=0, le=86_400_000)

    @field_validator("meta")
    @classmethod
    def _limit_meta(cls, v: dict | None) -> dict | None:
        if not v:
            return None
        out: dict[str, str | int | float | bool] = {}
        for i, (k, val) in enumerate(v.items()):
            if i >= 8:
                break
            key = str(k)[:40]
            if key.strip().lower() in _PRIVATE_META_KEYS:
                continue
            if isinstance(val, str):
                out[key] = val[:200]
            elif isinstance(val, (bool, int, float)):
                out[key] = val
            else:
                out[key] = str(val)[:200]
        return out or None

    @field_validator("session_id", "event_id")
    @classmethod
    def _safe_id(cls, v: str | None) -> str | None:
        if v is None:
            return None
        v = v.strip()
        if not v:
            return None
        if not _SAFE_ID.match(v):
            raise ValueError("must contain only letters, digits and _ . : - (max 64 characters)")
        return v

    @field_validator("path", "region", "dataset_id", "campaign")
    @classmethod
    def _clean_text(cls, v: str | None) -> str | None:
        if v is None:
            return None
        v = " ".join(v.split())
        # Strip query strings and fragments so links with tokens are never stored.
        v = v.split("#", 1)[0].split("?", 1)[0]
        return v[:200] or None


class ExperimentCreate(BaseModel):
    preset_id: str = Field(min_length=1, max_length=64)
    name: str | None = Field(default=None, max_length=120)
    research_question: str | None = Field(default=None, max_length=500)
    seed: int | None = Field(default=None, ge=0, le=2147483647)

    @field_validator("name", "research_question")
    @classmethod
    def _clean_text(cls, v: str | None) -> str | None:
        if v is None:
            return None
        v = " ".join(v.split())
        return v or None


__all__ = [
    "FeedbackCreate",
    "FeedbackStatusUpdate",
    "AnalyticsEventCreate",
    "ExperimentCreate",
    "EVENT_TYPES",
    "SURFACES",
    "FEEDBACK_CATEGORIES",
    "FEEDBACK_STATUSES",
]
