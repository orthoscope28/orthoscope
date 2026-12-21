"""Request helpers: research-access checks and service container access."""
from __future__ import annotations

import secrets

from fastapi import Request

from backend.errors import APIError

LOCAL_HOSTS = {"127.0.0.1", "::1", "localhost", "testclient"}


def is_research_access(request: Request) -> bool:
    """Research access = valid X-Research-Token, or local request in research mode."""
    settings = request.app.state.settings
    token = settings.research_token
    header = request.headers.get("x-research-token")
    if token and header and secrets.compare_digest(str(header), str(token)):
        return True
    if settings.mode == "research":
        host = request.client.host if request.client else ""
        if host in LOCAL_HOSTS:
            return True
    return False


def require_research_access(request: Request) -> None:
    if not is_research_access(request):
        raise APIError(
            403,
            "research_access_required",
            "This action requires the authorized local research environment (ORTHOSCOPE_MODE=research) or a valid X-Research-Token header. "
            "The public demonstration is read-only and exposes only synthetic example data.",
        )


def services(request: Request):
    return request.app.state.services
