#!/usr/bin/env python3
"""Build the read-only static educational edition for static hosting.

Steps (all fail closed):
1. Export the small verified synthetic bundle with scripts/export_education_demo.py.
2. Verify the manifest hashes, file references and size limits.
3. Copy the bundle to frontend/public/education-data/.
4. Temporarily move runtime/private routes out of frontend/app/, then run
   `next build` with NEXT_PUBLIC_EDUCATION_STATIC=1 so Next.js emits a pure
   static export (no API route, admin, feedback, docs server or dynamic page).
5. Verify the exported route allowlist and asset limits, copy the site to
   public-demo/education-build/ and write public-demo/education-build-report.json.
6. Always restore moved routes, including after failures or an interrupted run.

Owner-preview Slice atlas switch (off by default):

    --atlas-preview includes the verified read-only /atlas/ route. Only files that
    pass scripts/verify_atlas.py are staged into frontend/public/atlas-data, and
    that staging folder is removed afterwards even after a failure. Without the
    switch the atlas route and assets are excluded and the finished output is
    checked to contain no atlas route, asset or pack byte.

Usage:
    python scripts/build_static_education.py [--skip-export] [--atlas-preview]
        [--out-dir DIR] [--report PATH]
"""
from __future__ import annotations

import argparse
import hashlib
import json
import os
import shutil
import subprocess
import sys
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

REPO_ROOT = Path(__file__).resolve().parents[1]
if str(Path(__file__).resolve().parent) not in sys.path:
    sys.path.insert(0, str(Path(__file__).resolve().parent))

import verify_atlas  # noqa: E402

FRONTEND = REPO_ROOT / "frontend"
APP_DIR = FRONTEND / "app"
PUBLIC_DATA = FRONTEND / "public" / "education-data"
PUBLIC_ATLAS = FRONTEND / "public" / "atlas-data"
EXPORT_DIR = REPO_ROOT / "public-demo" / "education"
BUILD_DIR = REPO_ROOT / "public-demo" / "education-build"
REPORT_PATH = REPO_ROOT / "public-demo" / "education-build-report.json"
NEXT_OUT = FRONTEND / "out"
BACKUP_DIR = FRONTEND / ".static-route-backup"
BACKUP_JOURNAL = BACKUP_DIR / "_journal.json"
EXPORT_SCRIPT = REPO_ROOT / "scripts" / "export_education_demo.py"
MANIFEST_SCHEMA = "orthoscope-education-manifest/1"
MANIFEST_VERSION = 1
FREEBUFF_MAX_FILE_BYTES = 9_512_842
FREEBUFF_MAX_FILES = 20_000

# Only these app routes survive into the static educational edition.
KEEP_APP_ENTRIES = {
    "page.tsx",
    "layout.tsx",
    "globals.css",
    "icon.svg",
    "not-found.tsx",
    "workspace",
    "learn",
    "anatomy",
    "reference",
    "compare",
    "explore",
    "cases",
    "research",
    "search",
    "educators",
    "about",
    "feedback",
    "sitemap.ts",
    "robots.ts",
}
EXPECTED_ROUTES = [
    "/",
    "/workspace/",
    "/learn/",
    "/anatomy/",
    "/reference/",
    "/compare/",
    "/explore/",
    "/cases/",
    "/research/",
    "/research/model-comparison/",
    "/search/",
    "/educators/",
    "/educators/assignment/",
    "/about/",
    "/feedback/",
]
REQUIRED_ROOT_FILES = ("sitemap.xml", "robots.txt", "version.json")
ALLOWED_ROUTE_PREFIXES = ("/workspace/", "/learn/", "/anatomy/", "/reference/", "/compare/", "/explore/", "/cases/", "/research/", "/search/", "/educators/", "/about/", "/feedback/")
FORBIDDEN_OUT_PATHS = (
    "api",
    "admin",
    "docs",
    "datasets",
    "glossary",
    "registry",
    "validation",
    "experiments",
    "atlas",
    "atlas-data",
)
ATLAS_APP_ENTRY = "atlas"
ATLAS_ROUTE = "/atlas/"
ATLAS_STAGED_FILES = ("atlas-data",)


class BuildError(RuntimeError):
    pass


def fail(message: str) -> None:
    raise BuildError(message)


def sha256_file(path: Path) -> str:
    h = hashlib.sha256()
    with path.open("rb") as fh:
        for chunk in iter(lambda: fh.read(1024 * 1024), b""):
            h.update(chunk)
    return h.hexdigest()


PUBLIC_CONFIG_KEYS = (
    "NEXT_PUBLIC_CONTACT_EMAIL",
    "NEXT_PUBLIC_ANALYTICS_ENDPOINT",
    "NEXT_PUBLIC_FEEDBACK_ENDPOINT",
)


def static_build_id(export_dir: Path) -> str:
    """Hash the export manifest plus non-empty public config values baked into the build."""
    manifest = export_dir / "manifest.json"
    if not manifest.is_file():
        return "dev"
    seed = sha256_file(manifest)
    config = [
        f"{key}={os.environ.get(key, '').strip()}"
        for key in PUBLIC_CONFIG_KEYS
        if os.environ.get(key, "").strip()
    ]
    if config:
        seed = hashlib.sha256((seed + "\n" + "\n".join(config)).encode("utf-8")).hexdigest()
    return seed[:12]


def restore_interrupted_backup() -> None:
    """Recover routes if a previous build was interrupted before its finally block."""
    if not BACKUP_DIR.exists():
        return
    journal = BACKUP_JOURNAL
    try:
        names = json.loads(journal.read_text(encoding="utf-8")) if journal.is_file() else None
    except Exception:
        names = None
    if not isinstance(names, list):
        fail(f"incomplete static route backup exists at {BACKUP_DIR}; restore it manually before building")
    for name in names:
        src = BACKUP_DIR / str(name)
        dst = APP_DIR / str(name)
        if not src.exists():
            continue
        if dst.exists():
            fail(f"cannot restore {name}: target already exists at {dst}")
        src.rename(dst)
    shutil.rmtree(BACKUP_DIR)


def move_runtime_routes_aside(keep_entries: set[str] | None = None) -> list[str]:
    restore_interrupted_backup()
    if BACKUP_DIR.exists():
        fail(f"backup directory already exists: {BACKUP_DIR}")
    keep = KEEP_APP_ENTRIES if keep_entries is None else keep_entries
    names: list[str] = []
    for entry in sorted(APP_DIR.iterdir()):
        if entry.name in keep:
            continue
        names.append(entry.name)
    if not names:
        fail("no runtime routes were found to exclude; check the route allowlist")
    BACKUP_DIR.mkdir(parents=True, exist_ok=True)
    # Write the journal before moving anything so an interrupted run can be restored.
    BACKUP_JOURNAL.write_text(json.dumps(names), encoding="utf-8")
    moved: list[str] = []
    try:
        for name in names:
            src = APP_DIR / name
            dst = BACKUP_DIR / name
            src.rename(dst)
            moved.append(name)
    except Exception:
        for name in reversed(moved):
            src = BACKUP_DIR / name
            dst = APP_DIR / name
            if src.exists() and not dst.exists():
                src.rename(dst)
        shutil.rmtree(BACKUP_DIR, ignore_errors=True)
        raise
    return names


def restore_routes(names: list[str]) -> None:
    for name in names:
        src = BACKUP_DIR / name
        dst = APP_DIR / name
        if src.exists():
            if dst.exists():
                fail(f"cannot restore {name}: target already exists at {dst}")
            src.rename(dst)
    shutil.rmtree(BACKUP_DIR, ignore_errors=True)


def verify_manifest(export_dir: Path) -> dict[str, Any]:
    manifest_path = export_dir / "manifest.json"
    if not manifest_path.is_file():
        fail(f"manifest is missing: {manifest_path}")
    try:
        manifest = json.loads(manifest_path.read_text(encoding="utf-8"))
    except Exception as exc:
        fail(f"manifest is not valid JSON: {exc}")
    if manifest.get("schema") != MANIFEST_SCHEMA or manifest.get("manifest_version") != MANIFEST_VERSION:
        fail("manifest schema/version is not supported")
    files = manifest.get("files")
    if not isinstance(files, list) or not files:
        fail("manifest has no asset file list")
    seen: set[str] = set()
    for ref in files:
        if not isinstance(ref, dict) or not isinstance(ref.get("path"), str) or not isinstance(ref.get("sha256"), str):
            fail("manifest file entry is malformed")
        rel = ref["path"]
        if rel.startswith("/") or ".." in Path(rel).parts or "\\" in rel:
            fail(f"unsafe asset path in manifest: {rel!r}")
        if rel in seen:
            fail(f"duplicate asset path in manifest: {rel}")
        seen.add(rel)
        path = export_dir / rel
        if not path.is_file():
            fail(f"manifest asset is missing: {rel}")
        actual = path.stat().st_size
        if actual != ref.get("bytes"):
            fail(f"asset size mismatch for {rel}: {actual} != {ref.get('bytes')}")
        if sha256_file(path) != ref["sha256"]:
            fail(f"asset sha256 mismatch for {rel}")
        if actual > FREEBUFF_MAX_FILE_BYTES:
            fail(f"asset {rel} exceeds the static hosting single-file limit")
    content = manifest.get("content")
    if not isinstance(content, dict):
        fail("manifest content map is missing")
    referenced: list[str] = []

    def walk(node: Any) -> None:
        if isinstance(node, str):
            if node.endswith(".json"):
                referenced.append(node)
        elif isinstance(node, dict):
            for value in node.values():
                walk(value)
        elif isinstance(node, list):
            for value in node:
                walk(value)

    walk(content)
    missing = sorted({ref for ref in referenced if ref not in seen})
    if missing:
        fail(f"manifest content references files not listed in files: {missing[:5]}")
    size_report = manifest.get("size_report")
    if not isinstance(size_report, dict):
        fail("manifest size_report is missing")
    total = sum(int(f["bytes"]) for f in files)
    if total != size_report.get("total_bytes"):
        fail("manifest size_report total_bytes does not match the files list")
    if total > int(size_report.get("limits", {}).get("max_total_bytes") or 0):
        fail("bundle exceeds its declared total size limit")
    if len(files) > FREEBUFF_MAX_FILES:
        fail("bundle exceeds the static hosting file count limit")
    cases = (manifest.get("profile") or {}).get("cases")
    if not isinstance(cases, list) or not (2 <= len(cases) <= 3):
        fail("educational bundle must contain 2-3 cases")
    lesson = manifest.get("lesson")
    if not isinstance(lesson, dict) or not lesson.get("id"):
        fail("educational bundle must contain a lesson definition")
    if (manifest.get("profile") or {}).get("lesson") != lesson.get("id"):
        fail("manifest lesson does not match the profile")
    lessons = manifest.get("lessons")
    if not isinstance(lessons, list) or len(lessons) != 12:
        fail("educational bundle must contain twelve lesson definitions")
    ids = [item.get("id") for item in lessons if isinstance(item, dict)]
    if len(set(ids)) != 12 or any(not isinstance(i, str) or not i for i in ids):
        fail("lesson definitions must have twelve unique ids")
    if lesson.get("id") not in ids:
        fail("the featured lesson is not in the lesson list")
    return manifest


def copy_education_data(export_dir: Path) -> dict[str, int]:
    if PUBLIC_DATA.exists():
        shutil.rmtree(PUBLIC_DATA)
    PUBLIC_DATA.parent.mkdir(parents=True, exist_ok=True)
    shutil.copytree(export_dir, PUBLIC_DATA)
    files = [p for p in PUBLIC_DATA.rglob("*") if p.is_file()]
    return {"files": len(files), "bytes": sum(p.stat().st_size for p in files)}


def run_static_build(site_url: str = "", atlas_preview: bool = False) -> None:
    bun = shutil.which("bun") or ("/usr/local/bin/bun" if Path("/usr/local/bin/bun").is_file() else None)
    if not bun:
        fail("bun is required to build the static educational edition")
    if NEXT_OUT.exists():
        shutil.rmtree(NEXT_OUT)
    env = dict(os.environ)
    env["NEXT_PUBLIC_EDUCATION_STATIC"] = "1"
    build_id = static_build_id(EXPORT_DIR)
    env["NEXT_PUBLIC_BUILD_ID"] = build_id
    if atlas_preview:
        env["NEXT_PUBLIC_ATLAS_PREVIEW"] = "1"
    else:
        env.pop("NEXT_PUBLIC_ATLAS_PREVIEW", None)
    env.pop("ORTHOSCOPE_ATLAS_PREVIEW", None)
    env["NEXT_TELEMETRY_DISABLED"] = "1"
    env.pop("BACKEND_URL", None)
    if site_url:
        env["SITE_URL"] = site_url
    else:
        env.pop("SITE_URL", None)
        env.pop("NEXT_PUBLIC_SITE_URL", None)
    proc = subprocess.run([bun, "run", "build"], cwd=str(FRONTEND), env=env)
    if proc.returncode != 0:
        fail(f"static Next.js build failed with exit code {proc.returncode}")
    if not (NEXT_OUT / "index.html").is_file():
        fail("static build did not produce out/index.html")
    # Version manifest for the client version check and for operator verification.
    version_payload = {
        "site": "OrthoScope",
        "build_id": build_id,
        "built_at": datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
        "static_edition": True,
    }
    (NEXT_OUT / "version.json").write_text(json.dumps(version_payload, indent=2) + "\n", encoding="utf-8")


def inventory_routes(
    out_dir: Path,
    expected_routes: list[str] | None = None,
    allowed_prefixes: tuple[str, ...] | None = None,
) -> list[dict[str, Any]]:
    expected_routes = EXPECTED_ROUTES if expected_routes is None else expected_routes
    allowed_prefixes = ALLOWED_ROUTE_PREFIXES if allowed_prefixes is None else allowed_prefixes
    routes: list[dict[str, Any]] = []
    for html in sorted(out_dir.rglob("*.html")):
        rel = html.relative_to(out_dir).as_posix()
        if rel == "index.html":
            route = "/"
        elif rel == "404.html":
            route = "/404.html"
        elif rel == "404/index.html":
            route = "/404/"
        elif rel.endswith("/index.html"):
            route = "/" + rel[: -len("index.html")]
        else:
            fail(f"unexpected exported HTML file outside the route allowlist: {rel}")
        if route not in ("/", "/404.html", "/404/") and not any(route.startswith(prefix) for prefix in allowed_prefixes):
            fail(f"unexpected exported route outside the allowlist: {route}")
        routes.append({"path": route, "file": rel, "bytes": html.stat().st_size})
    found = {r["path"] for r in routes}
    for expected in expected_routes:
        if expected not in found:
            fail(f"expected static route is missing: {expected}")
    for rel in FORBIDDEN_OUT_PATHS:
        if (out_dir / rel).exists():
            fail(f"forbidden runtime/private path was exported: {rel}")
    for rel in REQUIRED_ROOT_FILES:
        if not (out_dir / rel).is_file():
            fail(f"required static output file is missing: {rel}")
    robots_text = (out_dir / "robots.txt").read_text(encoding="utf-8", errors="ignore")
    if "Sitemap:" not in robots_text or "/sitemap.xml" not in robots_text:
        fail("robots.txt does not reference sitemap.xml")
    for private in ("/admin", "/api/", "/atlas"):
        if private not in robots_text:
            fail(f"robots.txt does not disallow {private}")
    sitemap_text = (out_dir / "sitemap.xml").read_text(encoding="utf-8", errors="ignore")
    for route in ("/workspace", "/learn", "/anatomy", "/reference", "/compare", "/explore", "/cases", "/research", "/search", "/educators", "/about", "/feedback"):
        if route not in sitemap_text:
            fail(f"sitemap.xml is missing {route}")
    extra_routes = sorted(found - set(expected_routes) - {"/404.html", "/404/"})
    if extra_routes:
        fail(f"unexpected static routes were exported: {extra_routes}")
    return routes


def scan_static_output(out_dir: Path) -> dict[str, Any]:
    files = [p for p in out_dir.rglob("*") if p.is_file()]
    largest = max(files, key=lambda p: p.stat().st_size) if files else None
    if largest and largest.stat().st_size > FREEBUFF_MAX_FILE_BYTES:
        fail(f"largest exported file {largest.relative_to(out_dir)} exceeds the single-file hosting limit")
    if len(files) > FREEBUFF_MAX_FILES:
        fail(f"exported site has {len(files)} files, above the hosting file limit")
    total_bytes = sum(p.stat().st_size for p in files)
    forbidden_substrings = ("127.0.0.1:8000", "localhost:8000", "127.0.0.1:3000", "localhost:3000", "/api/owner/", "x-owner-token")
    hits: list[str] = []
    for path in files:
        if path.suffix.lower() not in (".js", ".html", ".json", ".css", ".txt", ".map"):
            continue
        try:
            text = path.read_text(encoding="utf-8", errors="ignore")
        except Exception:
            continue
        lower = text.lower()
        for needle in forbidden_substrings:
            if needle in lower:
                hits.append(f"{path.relative_to(out_dir)} contains {needle!r}")
                break
    if hits:
        fail("static output contains a forbidden runtime/private reference: " + "; ".join(hits[:4]))
    manifest_out = out_dir / "education-data" / "manifest.json"
    if not manifest_out.is_file():
        fail("static output is missing education-data/manifest.json")
    return {
        "files": len(files),
        "total_bytes": total_bytes,
        "largest_file": {
            "path": largest.relative_to(out_dir).as_posix() if largest else None,
            "bytes": largest.stat().st_size if largest else 0,
        },
        "manifest_sha256": sha256_file(manifest_out),
    }


def clean_atlas_staging() -> None:
    if PUBLIC_ATLAS.exists():
        shutil.rmtree(PUBLIC_ATLAS, ignore_errors=False)


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Build the static educational edition.")
    parser.add_argument("--skip-export", action="store_true", help="reuse the existing public-demo/education bundle")
    parser.add_argument(
        "--site-url",
        default=os.environ.get("SITE_URL", ""),
        help="public origin for canonical/Open Graph metadata (optional; never a localhost URL)",
    )
    parser.add_argument(
        "--atlas-preview",
        action="store_true",
        help="include the verified read-only Slice atlas route and staged packs (owner preview only; off by default)",
    )
    parser.add_argument("--out-dir", type=Path, default=BUILD_DIR, help="output folder (default: public-demo/education-build)")
    parser.add_argument("--report", type=Path, default=None, help="build report path (default follows --out-dir)")
    args = parser.parse_args(argv)
    atlas_preview = bool(args.atlas_preview or os.environ.get("ORTHOSCOPE_ATLAS_PREVIEW") == "1")
    out_dir = args.out_dir.resolve()
    report_path = args.report.resolve() if args.report else (REPORT_PATH if out_dir == BUILD_DIR.resolve() else out_dir.parent / f"{out_dir.name}-report.json")
    site_url = args.site_url.strip().rstrip("/")
    if site_url and (site_url.startswith("http://localhost") or site_url.startswith("http://127.")):
        print("static education build failed: --site-url/SITE_URL must be a public URL, not localhost", file=sys.stderr)
        return 1
    moved: list[str] = []
    atlas_staged = False
    try:
        restore_interrupted_backup()
        if not args.skip_export:
            proc = subprocess.run([sys.executable, str(EXPORT_SCRIPT), "--out", str(EXPORT_DIR)])
            if proc.returncode != 0:
                fail("educational bundle export failed")
        manifest = verify_manifest(EXPORT_DIR)
        data_stats = copy_education_data(EXPORT_DIR)
        keep_entries = set(KEEP_APP_ENTRIES)
        expected_routes = list(EXPECTED_ROUTES)
        allowed_prefixes = tuple(ALLOWED_ROUTE_PREFIXES)
        atlas_info: dict[str, Any] | None = None
        if atlas_preview:
            try:
                staged = verify_atlas.stage_preview(PUBLIC_ATLAS)
            except verify_atlas.AtlasError as exc:
                fail(f"atlas verification failed: {exc}")
            atlas_staged = True
            keep_entries.add(ATLAS_APP_ENTRY)
            expected_routes.append(ATLAS_ROUTE)
            allowed_prefixes += (ATLAS_ROUTE,)
            atlas_info = {"staged": True, "entries": staged["entries"], "counts": staged["counts"]}
        moved = move_runtime_routes_aside(keep_entries)
        try:
            run_static_build(site_url, atlas_preview=atlas_preview)
        finally:
            restore_routes(moved)
            moved = []
        routes = inventory_routes(NEXT_OUT, expected_routes, allowed_prefixes)
        scan = scan_static_output(NEXT_OUT)
        if atlas_preview:
            try:
                atlas_info = {**(atlas_info or {}), **verify_atlas.check_preview_output(NEXT_OUT, PUBLIC_ATLAS)}
            except verify_atlas.AtlasError as exc:
                fail(f"atlas output verification failed: {exc}")
        else:
            try:
                atlas_info = verify_atlas.assert_public_output_clean(NEXT_OUT)
            except verify_atlas.AtlasError as exc:
                fail(str(exc))
        if out_dir.exists():
            shutil.rmtree(out_dir)
        out_dir.parent.mkdir(parents=True, exist_ok=True)
        shutil.copytree(NEXT_OUT, out_dir)
        report = {
            "schema": "orthoscope-education-build-report/1",
            "generated_at": datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
            "build_command": "NEXT_PUBLIC_EDUCATION_STATIC=1" + (" NEXT_PUBLIC_ATLAS_PREVIEW=1" if atlas_preview else "") + " bun run build",
            "static_env": "NEXT_PUBLIC_EDUCATION_STATIC=1" + (" NEXT_PUBLIC_ATLAS_PREVIEW=1" if atlas_preview else ""),
            "site_url": site_url or None,
            "source_bundle": {
                "manifest_schema": manifest.get("schema"),
                "manifest_version": manifest.get("manifest_version"),
                "dataset_id": (manifest.get("profile") or {}).get("dataset_id"),
                "cases": (manifest.get("profile") or {}).get("cases"),
                "models": (manifest.get("profile") or {}).get("models"),
                "comparison_experiment_ids": (manifest.get("profile") or {}).get("comparison_experiment_ids"),
                "lesson": manifest.get("lesson"),
                "lessons": (manifest.get("profile") or {}).get("lessons"),
                "verified_explanations": (manifest.get("profile") or {}).get("verified_explanations"),
                "bundle_files": data_stats["files"],
                "bundle_bytes": data_stats["bytes"],
                "size_report": manifest.get("size_report"),
            },
            "exported_routes": routes,
            "excluded_runtime_routes": sorted(
                {"api", "admin", "docs", "datasets", "glossary", "registry", "validation", "experiments"}
                | ({"atlas", "atlas-data"} if not atlas_preview else set())
            ),
            "build_id": static_build_id(EXPORT_DIR),
            "atlas": atlas_info,
            "output": {
                "directory": out_dir.relative_to(REPO_ROOT).as_posix() if out_dir.is_relative_to(REPO_ROOT) else str(out_dir),
                "files": scan["files"],
                "total_bytes": scan["total_bytes"],
                "largest_file": scan["largest_file"],
                "education_data_manifest_sha256": scan["manifest_sha256"],
                "runtime_or_private_reference_scan": "pass",
                "route_allowlist_check": "pass",
                "atlas_check": "included_verified" if atlas_preview else "absent_verified",
            },
            "limits": {
                "freebuff_single_asset_bytes": FREEBUFF_MAX_FILE_BYTES,
                "freebuff_max_files": FREEBUFF_MAX_FILES,
            },
        }
        report_path.parent.mkdir(parents=True, exist_ok=True)
        report_path.write_text(json.dumps(report, indent=2) + "\n", encoding="utf-8")
        print(
            json.dumps(
                {
                    "build_dir": str(out_dir),
                    "routes": [r["path"] for r in routes],
                    "files": scan["files"],
                    "total_bytes": scan["total_bytes"],
                    "largest_file": scan["largest_file"],
                    "atlas": None if atlas_info is None else {"enabled": atlas_preview, "entries": atlas_info.get("entries"), "counts": atlas_info.get("counts")},
                    "report": str(report_path),
                },
                indent=2,
            )
        )
        return 0
    except BuildError as exc:
        print(f"static education build failed: {exc}", file=sys.stderr)
        return 1
    finally:
        if atlas_staged or PUBLIC_ATLAS.exists():
            try:
                clean_atlas_staging()
            except Exception as exc:  # pragma: no cover - last-resort warning
                print(f"WARNING: could not remove staged atlas files: {exc}", file=sys.stderr)
        if moved:
            try:
                restore_routes(moved)
            except Exception as exc:  # pragma: no cover - last-resort warning
                print(f"WARNING: could not restore routes automatically: {exc}", file=sys.stderr)
        elif BACKUP_DIR.exists():
            try:
                restore_interrupted_backup()
            except Exception as exc:  # pragma: no cover
                print(f"WARNING: could not restore interrupted route backup: {exc}", file=sys.stderr)


if __name__ == "__main__":
    raise SystemExit(main())
