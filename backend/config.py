"""Backend settings (environment variables + test overrides)."""
from __future__ import annotations

import os
from dataclasses import dataclass, field
from pathlib import Path

from research.config import CONFIGS_DIR, DATA_DIR, DOCS_DIR, EXPERIMENTS_DIR, MODELS_DIR, REPO_ROOT


@dataclass
class Settings:
    mode: str = "demo"
    research_token: str | None = None
    # Owner-only analytics and feedback review. Never open by default; requires ORTHOSCOPE_OWNER_TOKEN.
    owner_token: str | None = None
    rate_limit_events_per_min: int = 300
    rate_limit_feedback_per_hour: int = 20
    analytics_retention_days: int = 180
    classroom_closed_retention_days: int = 30
    cors_origins: list[str] = field(default_factory=lambda: ["http://localhost:3000", "http://127.0.0.1:3000"])
    db_path: Path = DATA_DIR / "orthoscope.db"
    experiments_dir: Path = EXPERIMENTS_DIR
    models_dir: Path = MODELS_DIR
    data_dir: Path = DATA_DIR
    docs_dir: Path = DOCS_DIR
    configs_dir: Path = CONFIGS_DIR
    repo_root: Path = REPO_ROOT
    github_url: str = "https://github.com/your-org/orthoscope-research"
    # Optional overrides (used by tests)
    dataset_configs: list[Path] | None = None
    announcements_path: Path | None = None
    presets_path: Path | None = None

    @classmethod
    def from_env(cls) -> "Settings":
        s = cls()
        s.mode = (os.environ.get("ORTHOSCOPE_MODE") or "demo").strip().lower()
        if s.mode not in ("demo", "research"):
            s.mode = "demo"
        s.research_token = os.environ.get("ORTHOSCOPE_RESEARCH_TOKEN") or None
        s.owner_token = os.environ.get("ORTHOSCOPE_OWNER_TOKEN") or None
        if os.environ.get("ORTHOSCOPE_ANALYTICS_RETENTION_DAYS"):
            try:
                s.analytics_retention_days = max(1, int(os.environ["ORTHOSCOPE_ANALYTICS_RETENTION_DAYS"]))
            except ValueError:
                pass
        if os.environ.get("ORTHOSCOPE_CLASSROOM_CLOSED_RETENTION_DAYS"):
            try:
                s.classroom_closed_retention_days = max(1, int(os.environ["ORTHOSCOPE_CLASSROOM_CLOSED_RETENTION_DAYS"]))
            except ValueError:
                pass
        if os.environ.get("ORTHOSCOPE_RATE_LIMIT_EVENTS_PER_MIN"):
            try:
                s.rate_limit_events_per_min = max(1, int(os.environ["ORTHOSCOPE_RATE_LIMIT_EVENTS_PER_MIN"]))
            except ValueError:
                pass
        if os.environ.get("ORTHOSCOPE_RATE_LIMIT_FEEDBACK_PER_HOUR"):
            try:
                s.rate_limit_feedback_per_hour = max(1, int(os.environ["ORTHOSCOPE_RATE_LIMIT_FEEDBACK_PER_HOUR"]))
            except ValueError:
                pass
        origins = os.environ.get("ORTHOSCOPE_CORS_ORIGINS")
        if origins:
            s.cors_origins = [o.strip() for o in origins.split(",") if o.strip()]
        if os.environ.get("ORTHOSCOPE_DATA_DIR"):
            s.data_dir = Path(os.environ["ORTHOSCOPE_DATA_DIR"])
            s.db_path = s.data_dir / "orthoscope.db"
        if os.environ.get("ORTHOSCOPE_DB_PATH"):
            s.db_path = Path(os.environ["ORTHOSCOPE_DB_PATH"])
        if os.environ.get("ORTHOSCOPE_EXPERIMENTS_DIR"):
            s.experiments_dir = Path(os.environ["ORTHOSCOPE_EXPERIMENTS_DIR"])
        if os.environ.get("ORTHOSCOPE_MODELS_DIR"):
            s.models_dir = Path(os.environ["ORTHOSCOPE_MODELS_DIR"])
        if os.environ.get("ORTHOSCOPE_GITHUB_URL"):
            s.github_url = os.environ["ORTHOSCOPE_GITHUB_URL"]
        return s

    # Paths that may be overridden for isolated tests
    def resolve_announcements(self) -> Path:
        return Path(self.announcements_path) if self.announcements_path else Path(self.configs_dir) / "announcements.json"

    def resolve_presets(self) -> Path:
        return Path(self.presets_path) if self.presets_path else Path(self.configs_dir) / "presets.json"
