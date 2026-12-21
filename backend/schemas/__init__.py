"""Pydantic request models for the OrthoScope Research API."""
from __future__ import annotations

from typing import Literal

from pydantic import BaseModel, Field, field_validator

FeedbackCategory = Literal["feature", "scientific", "usability", "evaluation", "application", "other"]
EventType = Literal["page_view", "docs_view", "workspace_interaction", "demo_interaction", "download"]
EventSurface = Literal["overview", "workspace", "experiments", "compare", "datasets", "validation", "docs", "about", "download"]


class FeedbackCreate(BaseModel):
    category: FeedbackCategory
    message: str = Field(min_length=10, max_length=4000)
    role: str | None = Field(default=None, max_length=60)
    contact: str | None = Field(default=None, max_length=120)

    @field_validator("message")
    @classmethod
    def _strip_message(cls, v: str) -> str:
        v = v.strip()
        if len(v) < 10:
            raise ValueError("message must contain at least 10 non-whitespace characters")
        return v

    @field_validator("role", "contact")
    @classmethod
    def _clean_optional(cls, v: str | None) -> str | None:
        if v is None:
            return None
        v = v.strip()
        return v or None


class AnalyticsEventCreate(BaseModel):
    event: EventType
    surface: EventSurface
    meta: dict[str, str | int | float | bool] | None = None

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
            if isinstance(val, str):
                out[key] = val[:200]
            elif isinstance(val, (bool, int, float)):
                out[key] = val
            else:
                out[key] = str(val)[:200]
        return out or None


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


__all__ = ["FeedbackCreate", "AnalyticsEventCreate", "ExperimentCreate", "EVENT_TYPES", "SURFACES", "FEEDBACK_CATEGORIES"]
