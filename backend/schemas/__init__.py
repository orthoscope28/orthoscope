"""Pydantic request models for the OrthoScope Research API."""
from __future__ import annotations

import re
from typing import Literal

from pydantic import BaseModel, Field, field_validator, model_validator

# New contextual categories (2.0) plus legacy values kept so old submissions and API clients still work.
FeedbackCategory = Literal[
    "incorrect_label", "confusing_explanation", "missing_region", "incorrect_imaging",
    "technical", "educational_suggestion", "general",
    "feature", "scientific", "usability", "evaluation", "application", "other",
]
FeedbackStatus = Literal["received", "under_review", "resolved", "implemented", "declined", "duplicate"]
FeedbackPriority = Literal["low", "normal", "high", "urgent"]

EVENT_TYPES = [
    "page_view", "docs_view", "workspace_interaction", "demo_interaction", "download",
    "anatomy_view", "dataset_view", "model_view", "feedback_submit", "demo_step", "demo_completed",
    "experiment_view", "glossary_view",
    "image_rendered", "view_changed", "exercise_answered", "lesson_viewed", "lesson_completed",
    "overlay_rendered", "comparison_viewed",
    # Hands-on tutorial and first-use funnel events (versioned; never combined with legacy demo_completed).
    "first_image_rendered", "first_slice_changed", "exercise_completed", "verified_overlay_viewed",
    "comparison_opened", "tour_started", "step_performed", "step_skipped", "tour_exited", "tour_completed",
    # Public education edition events and privacy-safe reliability counters.
    "feedback_view", "lesson_bookmarked", "practice_answered", "worksheet_printed", "mode_changed",
    "session_end", "app_error",
    # OrthoScope 2.0 educational interactions (anonymous aggregate counts only).
    "structure_selected", "first_structure_identified", "onboarding_started", "onboarding_completed",
    "daily_challenge_started", "daily_challenge_completed", "compare_preset_changed", "usefulness_answered",
]
SURFACES = [
    "overview", "workspace", "experiments", "compare", "datasets", "validation", "docs", "about", "download",
    "anatomy", "registry", "feedback", "glossary", "admin", "learn", "reference", "search", "educators", "atlas", "explore",
]
FEEDBACK_CATEGORIES = [
    "incorrect_label", "confusing_explanation", "missing_region", "incorrect_imaging",
    "technical", "educational_suggestion", "general",
    "feature", "scientific", "usability", "evaluation", "application", "other",
]
FEEDBACK_STATUSES = ["received", "under_review", "resolved", "implemented", "declined", "duplicate"]
FEEDBACK_PRIORITIES = ["low", "normal", "high", "urgent"]

EventType = Literal[
    "page_view", "docs_view", "workspace_interaction", "demo_interaction", "download",
    "anatomy_view", "dataset_view", "model_view", "feedback_submit", "demo_step", "demo_completed",
    "experiment_view", "glossary_view",
    "image_rendered", "view_changed", "exercise_answered", "lesson_viewed", "lesson_completed",
    "overlay_rendered", "comparison_viewed",
    "first_image_rendered", "first_slice_changed", "exercise_completed", "verified_overlay_viewed",
    "comparison_opened", "tour_started", "step_performed", "step_skipped", "tour_exited", "tour_completed",
    "feedback_view", "lesson_bookmarked", "practice_answered", "worksheet_printed", "mode_changed",
    "session_end", "app_error",
    # OrthoScope 2.0 educational interactions (anonymous aggregate counts only).
    "structure_selected", "first_structure_identified", "onboarding_started", "onboarding_completed",
    "daily_challenge_started", "daily_challenge_completed", "compare_preset_changed", "usefulness_answered",
]
EventSurface = Literal[
    "overview", "workspace", "experiments", "compare", "datasets", "validation", "docs", "about", "download",
    "anatomy", "registry", "feedback", "glossary", "admin", "learn", "reference", "search", "educators", "atlas", "explore",
]

_SAFE_ID = re.compile(r"^[A-Za-z0-9_.:-]{1,64}$")
_SAFE_LESSON = re.compile(r"^[a-z_]{1,40}$")
_DEVICE_VALUES = ("desktop", "tablet", "mobile", "other")
# Public analytics must never store answer keys, correctness, case identifiers, raw queries, referrers or credentials.
_PRIVATE_META_KEYS = {
    "answer", "answer_id", "answer_index", "case", "case_id", "exam_id", "patient",
    "query", "q", "referrer", "referer", "ip", "token", "research_token", "owner_token", "email",
}


class FeedbackCreate(BaseModel):
    """Voluntary feedback. All structured questions after ``message`` are optional.

    ``website`` is a honeypot field: real visitors never fill it. ``elapsed_ms`` is the
    time the form was open and helps reject scripted spam. No medical information is
    requested; visitors are told not to include any.
    """

    category: FeedbackCategory
    message: str = Field(min_length=10, max_length=4000)
    role: str | None = Field(default=None, max_length=60)
    background: str | None = Field(default=None, max_length=120)
    contact: str | None = Field(default=None, max_length=120)
    goal: str | None = Field(default=None, max_length=500)
    ease: int | None = Field(default=None, ge=1, le=5)
    helpful: str | None = Field(default=None, max_length=60)
    confusing: str | None = Field(default=None, max_length=1000)
    want_added: str | None = Field(default=None, max_length=1000)
    again: Literal["yes", "maybe", "no"] | None = None
    technical_issue: bool = False
    page_path: str | None = Field(default=None, max_length=120)
    client_version: str | None = Field(default=None, max_length=60)
    website: str | None = Field(default=None, max_length=200)
    elapsed_ms: int | None = Field(default=None, ge=0, le=86_400_000)

    @field_validator("message")
    @classmethod
    def _strip_message(cls, v: str) -> str:
        v = v.strip()
        if len(v) < 10:
            raise ValueError("message must contain at least 10 non-whitespace characters")
        return v

    @field_validator("role", "contact", "background", "goal", "helpful", "confusing", "want_added", "client_version")
    @classmethod
    def _clean_optional(cls, v: str | None) -> str | None:
        if v is None:
            return None
        v = v.strip()
        return v or None

    @field_validator("page_path")
    @classmethod
    def _clean_page_path(cls, v: str | None) -> str | None:
        if v is None:
            return None
        # Keep a simple site path only; drop query strings, fragments and whitespace.
        v = v.strip().split("#", 1)[0].split("?", 1)[0]
        if not v.startswith("/") or len(v) > 120:
            return None
        return "".join(ch for ch in v if ch.isalnum() or ch in "/_-.") or None


class FeedbackStatusUpdate(BaseModel):
    status: FeedbackStatus


class FeedbackUpdate(BaseModel):
    """Owner-side update. At least one of status or priority is required."""

    status: FeedbackStatus | None = None
    priority: FeedbackPriority | None = None

    @model_validator(mode="after")
    def _require_change(self) -> "FeedbackUpdate":
        if self.status is None and self.priority is None:
            raise ValueError("provide a status or a priority")
        return self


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
    # Synthetic case identifier only (for example synthetic-mrnet-quick:test:151); never a patient id.
    case_key: str | None = Field(default=None, max_length=64)
    device: Literal["desktop", "tablet", "mobile", "other"] | None = None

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
            lower_key = key.strip().lower()
            if lower_key in _PRIVATE_META_KEYS:
                continue
            # Only a boolean correctness flag is retained for aggregate quiz accuracy; no answer text.
            if lower_key == "correct" and not isinstance(val, bool):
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

    @field_validator("case_key")
    @classmethod
    def _safe_case_key(cls, v: str | None) -> str | None:
        if v is None:
            return None
        v = v.strip()
        if not v:
            return None
        if not _SAFE_ID.match(v) or not _SAFE_LESSON.match(v.split(":")[0].replace("-", "_")[:40]):
            raise ValueError("case_key must be a synthetic case identifier (letters, digits and _ . : -)")
        return v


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


CLASSROOM_KINDS = ("quiz", "identify", "case")
CLASSROOM_MODES = ("class", "practice", "adaptive")
_CLASSROOM_ID = re.compile(r"^[A-Za-z0-9_.:-]+$")


def _classroom_id(v: str) -> str:
    v = v.strip()
    if not _CLASSROOM_ID.match(v):
        raise ValueError("must contain only letters, digits and _ . : -")
    return v


def _classroom_kind_id(v: str, kind: str) -> str:
    v = _classroom_id(v)
    if not v.startswith(f"{kind}:"):
        raise ValueError(f"id must start with '{kind}:'")
    return v


class ClassroomActivityInput(BaseModel):
    id: str = Field(min_length=3, max_length=100)
    kind: Literal["quiz", "identify", "case"]
    label: str = Field(min_length=1, max_length=100)
    question_count: int = Field(ge=1, le=200)

    @field_validator("id")
    @classmethod
    def _clean_id(cls, v: str, info) -> str:
        return _classroom_id(v)

    @field_validator("label")
    @classmethod
    def _clean_label(cls, v: str) -> str:
        v = " ".join(v.split())
        if not v:
            raise ValueError("must not be empty")
        return v[:100]

    @field_validator("question_count")
    @classmethod
    def _cap_questions(cls, v: int) -> int:
        if v > 60:
            raise ValueError("an activity can include at most 60 questions")
        return v

    @model_validator(mode="after")
    def _kind_prefix(self):
        self.id = _classroom_kind_id(self.id, self.kind)
        return self


class ClassroomQuestionInput(BaseModel):
    id: str = Field(min_length=3, max_length=120)
    activity_id: str = Field(min_length=3, max_length=100)
    kind: Literal["quiz", "identify", "case"]
    concept: str = Field(min_length=1, max_length=120)

    @field_validator("concept")
    @classmethod
    def _clean_concept(cls, v: str) -> str:
        v = " ".join(v.split())
        if not v:
            raise ValueError("must not be empty")
        return v[:120]

    @model_validator(mode="after")
    def _kind_prefix(self):
        self.id = _classroom_kind_id(self.id, self.kind)
        self.activity_id = _classroom_kind_id(self.activity_id, self.kind)
        return self


class ClassroomCreate(BaseModel):
    title: str = Field(min_length=2, max_length=80)
    leaderboard_enabled: bool = True
    activities: list[ClassroomActivityInput] = Field(min_length=1, max_length=20)
    questions: list[ClassroomQuestionInput] = Field(min_length=1, max_length=60)

    @field_validator("title")
    @classmethod
    def _clean_title(cls, v: str) -> str:
        if any(ord(ch) < 32 for ch in v):
            raise ValueError("title must not contain control characters")
        v = " ".join(v.split())
        if not (2 <= len(v) <= 80):
            raise ValueError("title must be 2 to 80 characters")
        return v

    @model_validator(mode="after")
    def _consistent_assignment(self):
        activity_ids = [a.id for a in self.activities]
        if len(set(activity_ids)) != len(activity_ids):
            raise ValueError("activity IDs must be unique")
        question_ids = [q.id for q in self.questions]
        if len(set(question_ids)) != len(question_ids):
            raise ValueError("question IDs must be unique")
        by_activity = {a.id: a for a in self.activities}
        counts = {a.id: 0 for a in self.activities}
        for q in self.questions:
            activity = by_activity.get(q.activity_id)
            if activity is None:
                raise ValueError("every question must belong to a listed activity")
            if activity.kind != q.kind:
                raise ValueError("question kind must match its activity kind")
            counts[q.activity_id] += 1
        for activity in self.activities:
            if counts[activity.id] != activity.question_count:
                raise ValueError("activity question_count must match its questions")
        return self


class ClassroomJoinRequest(BaseModel):
    join_code: str = Field(min_length=6, max_length=12)

    @field_validator("join_code")
    @classmethod
    def _six_digits(cls, v: str) -> str:
        v = v.strip()
        if not re.fullmatch(r"\d{6}", v):
            raise ValueError("join_code must be exactly six digits")
        return v


class ClassroomAnswerCreate(BaseModel):
    question_id: str = Field(min_length=3, max_length=120)
    correct: bool
    elapsed_ms: int = Field(default=0, ge=0, le=900000)
    mode: Literal["class", "practice", "adaptive"]

    @field_validator("question_id")
    @classmethod
    def _clean_question_id(cls, v: str) -> str:
        return _classroom_id(v)


class ClassroomLiveAction(BaseModel):
    action: Literal["start", "end", "close"]


class ClassroomSettingsUpdate(BaseModel):
    leaderboard_enabled: bool


__all__ = [
    "FeedbackCreate",
    "FeedbackStatusUpdate",
    "FeedbackUpdate",
    "AnalyticsEventCreate",
    "ExperimentCreate",
    "EVENT_TYPES",
    "SURFACES",
    "FEEDBACK_CATEGORIES",
    "FEEDBACK_STATUSES",
    "FEEDBACK_PRIORITIES",
    "CLASSROOM_KINDS",
    "CLASSROOM_MODES",
    "ClassroomActivityInput",
    "ClassroomQuestionInput",
    "ClassroomCreate",
    "ClassroomJoinRequest",
    "ClassroomAnswerCreate",
    "ClassroomLiveAction",
    "ClassroomSettingsUpdate",
]
