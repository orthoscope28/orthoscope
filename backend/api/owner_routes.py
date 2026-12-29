"""Owner-only analytics and feedback review routes (/api/owner/*).

Every route requires the X-Owner-Token header to match ORTHOSCOPE_OWNER_TOKEN.
If the server has no owner token configured, all routes return 403 owner_token_not_configured.
"""
from __future__ import annotations

from fastapi import APIRouter, Query, Request, Response

from backend.api.deps import require_owner, services
from backend.schemas import FeedbackUpdate

router = APIRouter(prefix="/api/owner")


def _attachment(content: str, filename: str, media_type: str) -> Response:
    return Response(content=content, media_type=media_type, headers={"Content-Disposition": f'attachment; filename="{filename}"'})


@router.get("/analytics")
def owner_analytics(
    request: Request,
    from_: str | None = Query(default=None, alias="from"),
    to: str | None = None,
    preset: str | None = None,
):
    require_owner(request)
    return services(request).analytics.owner_analytics(from_, to, preset=preset)


@router.get("/analytics/export")
def owner_analytics_export(
    request: Request,
    format: str = "csv",
    from_: str | None = Query(default=None, alias="from"),
    to: str | None = None,
    preset: str | None = None,
):
    require_owner(request)
    text, filename, media_type = services(request).analytics.owner_analytics_export(from_, to, format, preset=preset)
    return _attachment(text, filename, media_type)


@router.get("/events/export")
def owner_events_export(
    request: Request,
    format: str = "csv",
    from_: str | None = Query(default=None, alias="from"),
    to: str | None = None,
    preset: str | None = None,
):
    require_owner(request)
    text, filename, media_type = services(request).analytics.owner_events_export(from_, to, format, preset=preset)
    return _attachment(text, filename, media_type)


@router.get("/feedback")
def owner_feedback(
    request: Request,
    status: str | None = None,
    category: str | None = None,
    priority: str | None = None,
    q: str | None = Query(default=None, max_length=120),
    limit: int = Query(default=100, ge=1, le=500),
    offset: int = Query(default=0, ge=0),
):
    require_owner(request)
    return services(request).analytics.owner_feedback(status, category, limit, offset, priority=priority, q=q)


@router.patch("/feedback/{feedback_id}")
def owner_feedback_update(feedback_id: int, body: FeedbackUpdate, request: Request):
    require_owner(request)
    return services(request).analytics.owner_feedback_update(feedback_id, status=body.status, priority=body.priority)


@router.get("/feedback/export")
def owner_feedback_export(
    request: Request,
    format: str = "csv",
    status: str | None = None,
    category: str | None = None,
    priority: str | None = None,
    q: str | None = Query(default=None, max_length=120),
):
    require_owner(request)
    text, filename, media_type = services(request).analytics.owner_feedback_export(
        format, status=status, category=category, priority=priority, q=q
    )
    return _attachment(text, filename, media_type)
