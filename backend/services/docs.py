"""Research documentation served from docs/ (manifest docs/docs.json + markdown files)."""
from __future__ import annotations

import re
from datetime import datetime, timezone
from pathlib import Path

from backend.config import Settings
from backend.errors import APIError
from research.utils import read_json

SLUG_RE = re.compile(r"^[a-z0-9][a-z0-9\-]*$")


class DocsService:
    def __init__(self, settings: Settings):
        self.settings = settings

    def _docs_dir(self) -> Path:
        return Path(self.settings.docs_dir)

    def _manifest(self) -> list[dict]:
        path = self._docs_dir() / "docs.json"
        if not path.exists():
            return []
        try:
            doc = read_json(path)
            items = doc.get("docs", []) if isinstance(doc, dict) else doc
            out = []
            for i, item in enumerate(items or []):
                if not isinstance(item, dict):
                    continue
                slug = str(item.get("slug", ""))
                fname = str(item.get("file", item.get("filename", "")))
                if not SLUG_RE.match(slug) or not fname or "/" in fname or "\\" in fname or ".." in fname:
                    continue
                out.append(
                    {
                        "slug": slug,
                        "title": str(item.get("title", slug.replace("-", " ").title())),
                        "description": str(item.get("description", "")),
                        "order": int(item.get("order", i + 1)),
                        "filename": fname,
                    }
                )
            out.sort(key=lambda d: d["order"])
            return out
        except Exception:
            return []

    def list_docs(self) -> list[dict]:
        return self._manifest()

    def get_doc(self, slug: str) -> dict:
        if not SLUG_RE.match(str(slug)):
            raise APIError(404, "not_found", f"Documentation page '{slug}' was not found.")
        item = next((d for d in self._manifest() if d["slug"] == slug), None)
        if item is None:
            raise APIError(404, "not_found", f"Documentation page '{slug}' was not found.")
        path = self._docs_dir() / item["filename"]
        if not path.is_file():
            raise APIError(404, "not_found", f"Documentation page '{slug}' is listed but its file is missing.")
        mtime = datetime.fromtimestamp(path.stat().st_mtime, tz=timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
        return {**item, "markdown": path.read_text(encoding="utf-8"), "updated_at": mtime}
