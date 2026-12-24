#!/usr/bin/env python3
"""Create a local, recoverable source backup without private or restricted files.

Writes three files under backups/ (git-ignored):
  - orthoscope-working-tree-<UTC stamp>.tar.gz : source, docs, configs, tests and
    the public synthetic bundle + published static build.
  - orthoscope-git-history-<UTC stamp>.bundle : full local git history (git bundle).
  - orthoscope-backup-<UTC stamp>.json : file list, sizes and SHA-256 checksums.

Never included: .env / .env.local, virtual environments, node_modules, build
caches, SQLite databases, local logs, restricted datasets (data/, experiments/,
models/), private imaging packs (atlas/packs/), and generated archives. The
excluded paths are listed in the manifest so a restore is auditable.
"""
from __future__ import annotations

import hashlib
import json
import subprocess
import sys
import tarfile
from datetime import datetime, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
BACKUPS = ROOT / "backups"

EXCLUDE_DIRS = {
    ".git",
    ".venv",
    "node_modules",
    ".next",
    ".turbo",
    "out",
    "__pycache__",
    ".pytest_cache",
    ".mypy_cache",
    ".ruff_cache",
    ".run",
    "backups",
    "screenshots",
    "data",
    "experiments",
    "models",
    ".wrangler",
    ".static-route-backup",
    "atlas-data",
    "education-data",
}
EXCLUDE_REL = {
    "atlas/packs",
    "public-demo/experiments",
    "public-demo/models",
    "public-demo/atlas-preview-build",
    "public-demo.previous",
    "frontend/out",
    "frontend/.static-route-backup",
    "frontend/public/education-data",
    "frontend/public/atlas-data",
}
EXCLUDE_SUFFIXES = {".db", ".sqlite3", ".pyc", ".pyo", ".tsbuildinfo", ".log"}
EXCLUDE_NAMES = {".env", ".env.local", ".DS_Store", "orthoscope-research-source.zip", "next-env.d.ts"}


def sha256_file(path: Path) -> str:
    h = hashlib.sha256()
    with path.open("rb") as fh:
        for chunk in iter(lambda: fh.read(1024 * 1024), b""):
            h.update(chunk)
    return h.hexdigest()


def keep(path: Path) -> bool:
    rel = path.relative_to(ROOT)
    parts = rel.parts
    if any(p in EXCLUDE_DIRS for p in parts[:-1]):
        return False
    if any(rel == Path(x) or Path(x) in rel.parents for x in EXCLUDE_REL):
        return False
    if path.name in EXCLUDE_NAMES or path.suffix in EXCLUDE_SUFFIXES:
        return False
    return True


def main() -> int:
    stamp = datetime.now(timezone.utc).strftime("%Y%m%d-%H%M%S")
    BACKUPS.mkdir(parents=True, exist_ok=True)
    archive = BACKUPS / f"orthoscope-working-tree-{stamp}.tar.gz"
    bundle = BACKUPS / f"orthoscope-git-history-{stamp}.bundle"
    manifest_path = BACKUPS / f"orthoscope-backup-{stamp}.json"

    included: list[dict] = []
    with tarfile.open(archive, "w:gz") as tar:
        for path in sorted(ROOT.rglob("*")):
            if not path.is_file() or path.is_symlink() or not keep(path):
                continue
            rel = path.relative_to(ROOT).as_posix()
            info = tar.gettarinfo(str(path), arcname=rel)
            info.uid = info.gid = 0
            info.uname = info.gname = ""
            with path.open("rb") as fh:
                tar.addfile(info, fh)
            included.append({"path": rel, "bytes": path.stat().st_size, "sha256": sha256_file(path)})

    git_ok = False
    git_note = ""
    try:
        proc = subprocess.run(
            ["git", "bundle", "create", str(bundle), "--all"],
            cwd=str(ROOT), capture_output=True, text=True, timeout=120,
        )
        git_ok = proc.returncode == 0 and bundle.exists()
        git_note = (proc.stdout + proc.stderr).strip()[:400]
    except Exception as exc:  # pragma: no cover
        git_note = f"git bundle failed: {exc}"

    manifest = {
        "schema": "orthoscope-local-backup/1",
        "created_at": datetime.now(timezone.utc).isoformat().replace("+00:00", "Z"),
        "archive": archive.name,
        "archive_bytes": archive.stat().st_size,
        "archive_sha256": sha256_file(archive),
        "included_files": len(included),
        "included_bytes": sum(f["bytes"] for f in included),
        "git_bundle": bundle.name if git_ok else None,
        "git_bundle_bytes": bundle.stat().st_size if git_ok else None,
        "git_bundle_sha256": sha256_file(bundle) if git_ok else None,
        "git_note": git_note,
        "files": included,
        "excluded": [
            ".env / .env.local (credentials)",
            ".venv/, node_modules/, __pycache__ and build caches",
            "*.db / *.sqlite3 (local databases)",
            "data/, experiments/, models/ (restricted datasets, weights, run artifacts)",
            "atlas/packs/ (private imaging derivatives; rights unresolved)",
            "public-demo/experiments/, public-demo/models/, public-demo/atlas-preview-build/",
            "generated education-data/ payload directories (rebuild/export to restore slice assets)",
            "backups/, .run/, screenshots/, orthoscope-research-source.zip",
            ".git (separate git bundle covers history)",
        ],
        "restore": [
            f"mkdir -p /tmp/orthoscope-restore && tar -xzf {archive.name} -C /tmp/orthoscope-restore",
            "Recreate private runtime inputs when needed (see docs/installation.md): synthetic fixture via scripts/bootstrap_demo.py, atlas packs via scripts/prepare_atlas.py (not in source).",
            f"git clone {bundle.name} orthoscope-history && git checkout <branch>",
        ],
    }
    manifest_path.write_text(json.dumps(manifest, indent=2) + "\n", encoding="utf-8")
    print(json.dumps({k: manifest[k] for k in ("archive", "archive_bytes", "included_files", "included_bytes", "git_bundle", "git_bundle_bytes", "git_note")}, indent=1))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
