#!/usr/bin/env python3
"""Seed verified synthetic-only public demo artifacts into an API container's data folders.

Used by ``docker-entrypoint.sh``. It never overwrites existing research work:

1. Read ``<bundle>/MANIFEST.json`` and verify the SHA-256 of every listed file.
   A missing/invalid manifest or any hash mismatch aborts before a single file is copied.
2. Copy files into a staging folder inside each target directory, then move each file into
   place only when the destination does not already exist.
3. Write a small readiness marker only after every file was placed.

Exit codes: 0 = seeded or nothing to seed (no bundle), 3 = bundle present but rejected
(partial/corrupt), 4 = copy error. The entrypoint prints an actionable message and keeps
going with whatever data already exists, so a bad bundle never blocks image viewing.
"""
from __future__ import annotations

import argparse
import hashlib
import json
import os
import shutil
import sys
from pathlib import Path

MARKER_NAME = ".public-demo-seeded"


def _sha256(path: Path) -> str:
    h = hashlib.sha256()
    with open(path, "rb") as fh:
        for chunk in iter(lambda: fh.read(65536), b""):
            h.update(chunk)
    return h.hexdigest()


def verify_bundle(bundle: Path) -> tuple[dict | None, list[str]]:
    """Return (manifest, errors). Any error means the bundle must not be used."""
    errors: list[str] = []
    manifest_path = bundle / "MANIFEST.json"
    if not manifest_path.is_file():
        return None, [f"manifest not found: {manifest_path}"]
    try:
        manifest = json.loads(manifest_path.read_text(encoding="utf-8"))
    except Exception as exc:
        return None, [f"manifest is not valid JSON: {type(exc).__name__}: {exc}"]
    if not isinstance(manifest, dict):
        return None, ["manifest is not a JSON object"]
    if manifest.get("synthetic_only") is not True:
        errors.append("manifest does not declare synthetic_only: true")
    file_hashes = manifest.get("file_hashes")
    if not isinstance(file_hashes, dict) or not file_hashes:
        errors.append("manifest has no 'file_hashes' map (old or incomplete bundle); rebuild it with scripts/prepare_public_demo.py")
        return manifest, errors
    for rel, meta in file_hashes.items():
        if not isinstance(meta, dict) or not isinstance(meta.get("sha256"), str):
            errors.append(f"bad hash entry for {rel}")
            continue
        if Path(rel).is_absolute() or ".." in Path(rel).parts:
            errors.append(f"unsafe path in manifest: {rel}")
            continue
        target = bundle / rel
        if not target.is_file():
            errors.append(f"missing file: {rel}")
            continue
        try:
            actual = _sha256(target)
        except OSError as exc:
            errors.append(f"cannot read {rel}: {exc}")
            continue
        if actual != meta["sha256"]:
            errors.append(f"checksum mismatch: {rel}")
        if "bytes" in meta and target.stat().st_size != meta["bytes"]:
            errors.append(f"size mismatch: {rel}")
    return manifest, errors


def _seed_tree(src_root: Path, dst_root: Path, rel_paths: list[str], *, skip_names: set[str] | None = None) -> tuple[int, int]:
    """Copy listed relative paths from src_root into dst_root only when absent. Returns (copied, skipped)."""
    copied = skipped = 0
    if not rel_paths:
        return copied, skipped
    dst_root.mkdir(parents=True, exist_ok=True)
    staging = dst_root / f".public-demo-staging-{os.getpid()}"
    if staging.exists():
        shutil.rmtree(staging)
    staging.mkdir(parents=True, exist_ok=True)
    try:
        for rel in rel_paths:
            src = src_root / rel
            if not src.is_file():
                raise FileNotFoundError(f"bundle file disappeared: {rel}")
            tmp = staging / rel
            tmp.parent.mkdir(parents=True, exist_ok=True)
            shutil.copy2(src, tmp)
            dst = dst_root / rel
            if dst.exists():
                skipped += 1
                continue
            dst.parent.mkdir(parents=True, exist_ok=True)
            os.replace(tmp, dst)
            copied += 1
        return copied, skipped
    finally:
        if staging.exists():
            shutil.rmtree(staging, ignore_errors=True)


def seed(bundle: Path, experiments_dir: Path | None, models_dir: Path | None) -> tuple[int, str]:
    """Verify and seed the bundle. Returns (exit_code, message)."""
    if not bundle.is_dir():
        return 0, f"no bundled demo artifacts at {bundle}; starting with existing data only"
    manifest, errors = verify_bundle(bundle)
    if errors:
        detail = "; ".join(errors[:5])
        more = f" (+{len(errors) - 5} more)" if len(errors) > 5 else ""
        return 3, (
            f"public demo bundle rejected, nothing copied: {detail}{more}. "
            "Rebuild it with scripts/prepare_public_demo.py, or remove public-demo/ from the image build. "
            "The API will start with existing data only."
        )
    assert manifest is not None
    file_hashes = manifest.get("file_hashes") or {}
    exp_files = sorted(p for p in file_hashes if p.startswith("experiments/"))
    model_files = sorted(p for p in file_hashes if p.startswith("models/"))
    total_copied = total_skipped = 0
    if experiments_dir is not None and exp_files:
        c, s = _seed_tree(bundle / "experiments", experiments_dir, [p[len("experiments/"):] for p in exp_files])
        total_copied += c
        total_skipped += s
    if models_dir is not None and model_files:
        c, s = _seed_tree(bundle / "models", models_dir, [p[len("models/"):] for p in model_files])
        total_copied += c
        total_skipped += s
    if experiments_dir is not None:
        try:
            (experiments_dir / MARKER_NAME).write_text(
                json.dumps({"files_copied": total_copied, "files_kept_existing": total_skipped, "manifest_generated_at": manifest.get("generated_at")}) + "\n",
                encoding="utf-8",
            )
        except OSError:
            pass
    return 0, (
        f"seeded public demo artifacts (synthetic only): copied {total_copied} file(s), kept {total_skipped} existing file(s) "
        f"({len(manifest.get('experiment_ids') or [])} experiment(s), {manifest.get('models', 0)} model card(s))"
    )


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Verify and seed synthetic-only public demo artifacts (never overwrites existing files).")
    parser.add_argument("--bundle", default="public-demo")
    parser.add_argument("--experiments-dir", default="experiments")
    parser.add_argument("--models-dir", default="models")
    args = parser.parse_args(argv)
    try:
        code, message = seed(Path(args.bundle), Path(args.experiments_dir), Path(args.models_dir))
    except Exception as exc:  # copy failure: never mark ready
        print(f"[seed_public_demo] ERROR: copying failed: {type(exc).__name__}: {exc}", file=sys.stderr)
        return 4
    stream = sys.stderr if code else sys.stdout
    print(f"[seed_public_demo] {message}", file=stream)
    return code


if __name__ == "__main__":
    raise SystemExit(main())
