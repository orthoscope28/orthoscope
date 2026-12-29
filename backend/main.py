"""OrthoScope Research API application factory.

Run with: uvicorn backend.main:app --host 0.0.0.0 --port 8000
Environment: ORTHOSCOPE_MODE=demo|research, ORTHOSCOPE_RESEARCH_TOKEN, ORTHOSCOPE_CORS_ORIGINS, ...
"""
from __future__ import annotations

import time

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from backend.api.classroom_routes import router as classroom_router
from backend.api.owner_routes import router as owner_router
from backend.api.routes import router
from backend.config import Settings
from backend.db import Database
from backend.errors import install_error_handlers
from backend.services.analytics import AnalyticsService
from backend.services.capabilities import CapabilitiesService
from backend.services.cases import CaseService
from backend.services.classrooms import ClassroomService
from backend.services.datasets import DatasetService
from backend.services.docs import DocsService
from backend.services.experiments import ExperimentService
from backend.services.models import ModelService
from backend.services.overview import OverviewService
from backend.services.registry import RegistryService


class Services:
    """Container holding one instance of every service for an app."""

    def __init__(self, settings: Settings):
        self.settings = settings
        self.db = Database(settings.db_path)
        self.datasets = DatasetService(settings)
        self.cases = CaseService(settings, self.datasets)
        self.classrooms = ClassroomService(settings)
        self.models = ModelService(settings, self.datasets)
        self.experiments = ExperimentService(settings)
        self.analytics = AnalyticsService(self.db, settings)
        self.docs = DocsService(settings)
        self.overview = OverviewService(settings, self.datasets, self.models, self.experiments)
        self.registry = RegistryService(settings, self.datasets, self.models)
        self.capabilities = CapabilitiesService(settings, self.datasets, self.models, self.experiments)


def create_app(settings: Settings | None = None) -> FastAPI:
    settings = settings or Settings.from_env()
    app = FastAPI(
        title="OrthoScope Research API",
        version="2.0.0",
        description=(
            "Open-source research platform for musculoskeletal imaging and computational orthopedics. "
            "For research and educational purposes only. Not intended for medical diagnosis, clinical decision-making, or treatment recommendations."
        ),
        docs_url="/api/docs-ui",
        redoc_url=None,
        openapi_url="/api/openapi.json",
    )
    app.state.settings = settings
    app.state.started_at = time.time()
    app.state.services = Services(settings)

    origins = list(settings.cors_origins or [])
    app.add_middleware(
        CORSMiddleware,
        allow_origins=origins,
        allow_credentials=False,
        allow_methods=["GET", "POST", "PATCH", "DELETE", "OPTIONS"],
        allow_headers=["Content-Type", "X-Research-Token", "X-Owner-Token", "X-Classroom-Key", "X-Participant-Token"],
    )
    install_error_handlers(app)
    app.include_router(router)
    app.include_router(owner_router)
    app.include_router(classroom_router)

    @app.get("/", include_in_schema=False)
    def root():
        return {
            "service": "OrthoScope Research API",
            "docs": "/api/docs-ui",
            "health": "/api/health",
            "disclaimer": (
                "For research and educational purposes only. This experimental platform is not intended for medical diagnosis, "
                "clinical decision-making, or treatment recommendations."
            ),
        }

    return app


app = create_app()
