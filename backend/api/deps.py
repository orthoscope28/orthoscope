"""Request helpers: research-access checks and service container access."""
from __future__ import annotations

import secrets

from fastapi import Request

from backend.errors import APIError

LOCAL_HOSTS = {"127.0.0.1", "::1", "localhost", "testclient"}


PROXY_HEADERS = ("x-forwarded-for", "x-forwarded-host", "forwarded", "x-real-ip")


def is_research_access(request: Request) -> bool:
    """Research access = valid X-Research-Token, or a direct local request in research mode.

    A request that carries reverse-proxy forwarding headers is never treated as local,
    even when the socket peer is 127.0.0.1. This stops a public reverse proxy from
    inheriting the local research bypass.
    """
    settings = request.app.state.settings
    # Demo isolation comes first: a demo server is read-only public mode even if a research
    # token is present in the environment. Never evaluate research credentials in demo mode.
    if settings.mode != "research":
        return False
    token = settings.research_token
    header = request.headers.get("x-research-token")
    if token and header and secrets.compare_digest(str(header), str(token)):
        return True
    if not any(request.headers.get(h) for h in PROXY_HEADERS):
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


def require_owner(request: Request) -> None:
    """Owner-only endpoints: require X-Owner-Token to equal ORTHOSCOPE_OWNER_TOKEN.

    Never open by default. There is no localhost bypass and the research token is not accepted.
    """
    settings = request.app.state.settings
    token = getattr(settings, "owner_token", None)
    if not token:
        raise APIError(
            403,
            "owner_token_not_configured",
            "Owner access is not configured on this server. Set ORTHOSCOPE_OWNER_TOKEN and send it in the X-Owner-Token header.",
        )
    header = request.headers.get("x-owner-token")
    if not header or not secrets.compare_digest(str(header), str(token)):
        raise APIError(403, "owner_access_required", "Owner access requires a valid X-Owner-Token header.")


def services(request: Request):
    return request.app.state.services
