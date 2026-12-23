#!/usr/bin/env python3
"""Prepare public demo artifacts for a container deployment.

The repository never commits experiment artifacts or model weights (see .gitignore).
A fresh container therefore starts with the synthetic image fixture only, and the
Experiments, Model Comparison and explanation-overlay pages would be empty.

This script builds an *allowlisted*, synthetic-only bundle from reviewed files into a
new staging folder, verifies it, and then swaps it into place atomically. The previous
working bundle is kept next to it as ``<out>.previous``.

    python scripts/prepare_public_demo.py
    docker compose up --build

What it copies (allowlist only)
- Completed experiments whose stored ``run.json`` says ``dataset.synthetic == true`` and
  whose dataset id starts with ``synthetic-``, with matching registry/run provenance.
  Per experiment only: run.json, config.yaml, history.json, metrics_*.json,
  predictions.csv, predictions_*.npz, robustness.json, MODEL_CARD.md,
  figures/*.png + figures/index.json, explainability/*.png + *.npz + index.json and
  exports/<exp_id>_{metrics.csv,results.json,summary.pdf,config.yaml,figures.zip,predictions.zip}.
- ``experiments/registry.json`` filtered to those experiments.
- ``experiments/comparisons/`` (JSON/CSV only) only when every experiment in the folder
  is included.
- Model registry entries and ``MODEL_CARD.md`` files for the included experiments.

What it never copies
- Checkpoints or weights (``*.pt``, ``*.pth``, ``*.ckpt``), SVG duplicates, training logs
  (they may contain local paths), restricted or non-synthetic experiments, datasets
  (``data/``), databases, secrets, environment files or raw patient images. If no
  synthetic experiment exists, the script stops with an error instead of producing an
  empty bundle.

``MANIFEST.json`` records the SHA-256 and size of every copied file, so the container
entrypoint can reject a partial or modified bundle before seeding anything.

``public-demo/experiments``, ``public-demo/models`` and ``public-demo/MANIFEST.json``
are gitignored; only ``public-demo/README.md`` is tracked (it is preserved on rebuild).
"""
from __future__ import annotations

import argparse
import hashlib
import json
import os
import re
import shutil
import sys
from datetime import datetime, timezone
from pathlib import Path

VERSION = "2.0.0"
MANIFEST_VERSION = 2
EXP_ID_RE = re.compile(r"^exp-\d{4,}$")
FORBIDDEN_SUFFIXES = {".pt", ".pth", ".ckpt", ".pkl", ".pickle", ".db", ".sqlite", ".sqlite3", ".env", ".key", ".pem", ".log"}
FORBIDDEN_NAMES = {".env", ".env.local", "train.log", "id_rsa", "id_ed25519", "credentials.json"}
TOP_LEVEL_ALLOW = {"run.json", "config.yaml", "history.json", "predictions.csv", "MODEL_CARD.md", "robustness.json"}
EXPORT_SUFFIXES = ("_metrics.csv", "_results.json", "_summary.pdf", "_config.yaml", "_figures.zip", "_predictions.zip")
FETCH_CHUNK = 65536


def _read_json(path: Path):
    return json.loads(path.read_text(encoding="utf-8"))


def _write_json(path: Path, obj) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(obj, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")


def _sha256_file(path: Path) -> str:
    h = hashlib.sha256()
    with open(path, "rb") as fh:
        for chunk in iter(lambda: fh.read(FETCH_CHUNK), b""):
            h.update(chunk)
    return h.hexdigest()


def _size_and_count(root: Path) -> tuple[int, int]:
    size = 0
    count = 0
    for p in root.rglob("*"):
        if p.is_file():
            size += p.stat().st_size
            count += 1
    return size, count


def _experiment_file_allowed(exp_id: str, rel: Path) -> bool:
    """Allowlist for files inside one experiment folder (rel is relative to the experiment dir)."""
    if not rel.parts:
        return False
    name = rel.name
    if name in FORBIDDEN_NAMES or rel.suffix.lower() in FORBIDDEN_SUFFIXES:
        return False
    if len(rel.parts) == 1:
        if name in TOP_LEVEL_ALLOW:
            return True
        if re.fullmatch(r"metrics_[A-Za-z0-9_]+\.json", name):
            return True
        if re.fullmatch(r"predictions_[A-Za-z0-9_]+\.npz", name):
            return True
        return False
    folder = rel.parts[0]
    if len(rel.parts) != 2:
        return False
    if folder == "figures":
        return name == "index.json" or rel.suffix.lower() == ".png"
    if folder == "explainability":
        return name == "index.json" or rel.suffix.lower() in (".png", ".npz")
    if folder == "exports":
        if name.startswith(f"{exp_id}_"):
            return name.endswith(EXPORT_SUFFIXES)
        return name in ("metrics.csv", "results.json", "config.yaml", "summary.pdf")
    return False


def _copy_experiment(src: Path, dst: Path, exp_id: str, root: Path) -> tuple[int, int]:
    """Copy only allowlisted files, preserving relative layout. Returns (files, bytes)."""
    files = 0
    total = 0
    if not src.is_dir():
        return 0, 0
    for p in sorted(src.rglob("*")):
        if not p.is_file():
            continue
        rel = p.relative_to(src)
        if not _experiment_file_allowed(exp_id, rel):
            continue
        # Never follow links that point outside the repository.
        try:
            target = p.resolve()
            target.relative_to(root)
        except Exception:
            continue
        out_path = dst / rel
        out_path.parent.mkdir(parents=True, exist_ok=True)
        shutil.copy2(p, out_path)
        files += 1
        total += p.stat().st_size
    return files, total


def _check_run_provenance(entry: dict, exp_dir: Path, run: dict) -> str | None:
    """Return a rejection reason, or None when registry entry and run record agree."""
    exp_id = str(entry.get("id") or "")
    if run.get("id") != exp_id:
        return f"provenance mismatch: run.json id '{run.get('id')}' does not match registry id '{exp_id}'"
    if entry.get("status") is not None and entry.get("status") != "completed":
        return f"status is '{entry.get('status')}', not completed"
    if run.get("status") != "completed":
        return f"run.json status is '{run.get('status')}', not completed"
    dataset = run.get("dataset") or {}
    if dataset.get("synthetic") is not True:
        return "not a synthetic-data experiment"
    ds_id = str(dataset.get("id") or "")
    if not ds_id.startswith("synthetic-"):
        return f"dataset id '{ds_id or 'missing'}' is not an allowlisted synthetic-* dataset"
    entry_ds = (entry.get("dataset") or {}).get("id") if isinstance(entry.get("dataset"), dict) else None
    if entry_ds and entry_ds != ds_id:
        return f"provenance mismatch: registry dataset '{entry_ds}' vs run dataset '{ds_id}'"
    model = run.get("model") or {}
    model_id = model.get("id")
    entry_model = entry.get("model") or {}
    if not model_id or not model.get("version"):
        return "run.json has no registered model id/version"
    entry_model_id = entry_model.get("id") if isinstance(entry_model, dict) else None
    if entry_model_id and entry_model_id != model_id:
        return f"provenance mismatch: registry model '{entry_model_id}' vs run model '{model_id}'"
    if not (exp_dir / "run.json").is_file():
        return "run.json missing"
    return None


def _verify_bundle(staging: Path) -> tuple[int, int, dict]:
    """Verify every file in a staging bundle against its manifest. Returns (files, bytes, manifest)."""
    manifest_path = staging / "MANIFEST.json"
    if not manifest_path.is_file():
        raise SystemExit("Bundle verification failed: MANIFEST.json is missing.")
    manifest = _read_json(manifest_path)
    file_hashes = manifest.get("file_hashes")
    if not isinstance(file_hashes, dict) or not file_hashes:
        raise SystemExit("Bundle verification failed: MANIFEST.json has no file_hashes.")
    listed: dict[str, dict] = {}
    for rel, meta in file_hashes.items():
        rel_path = Path(rel)
        if rel_path.is_absolute() or ".." in rel_path.parts:
            raise SystemExit(f"Bundle verification failed: unsafe path '{rel}'.")
        target = staging / rel_path
        if not target.is_file():
            raise SystemExit(f"Bundle verification failed: missing file '{rel}'.")
        if target.suffix.lower() in FORBIDDEN_SUFFIXES or target.name in FORBIDDEN_NAMES:
            raise SystemExit(f"Bundle verification failed: forbidden file type '{rel}'.")
        actual = _sha256_file(target)
        if actual != meta.get("sha256") or target.stat().st_size != meta.get("bytes"):
            raise SystemExit(f"Bundle verification failed: hash/size mismatch for '{rel}'.")
        listed[rel] = meta
    # Every payload file must be listed in the manifest (README.md is documentation only).
    on_disk = {
        p.relative_to(staging).as_posix()
        for p in staging.rglob("*")
        if p.is_file() and p.name not in ("MANIFEST.json", "README.md")
    }
    extra = sorted(on_disk - set(listed))
    if extra:
        raise SystemExit(f"Bundle verification failed: unlisted files {extra[:5]}.")
    total_bytes = sum(int(m.get("bytes") or 0) for m in listed.values())
    return len(listed), total_bytes, manifest


def _activate(staging: Path, out: Path) -> None:
    """Atomically swap the verified staging folder into ``out``; keep the prior bundle as ``<out>.previous``."""
    previous = out.parent / f"{out.name}.previous"
    backup: Path | None = None
    if previous.exists():
        shutil.rmtree(previous)
    if out.exists():
        os.replace(out, previous)
        backup = previous
    try:
        os.replace(staging, out)
    except Exception:
        if backup is not None and not out.exists():
            os.replace(backup, out)
        raise
    # The tracked README.md from the old bundle was copied into staging before activation.


def prepare(root: Path, out: Path) -> dict:
    root = root.resolve()
    out = out.resolve()
    exp_src = root / "experiments"
    models_src = root / "models"
    registry_path = exp_src / "registry.json"
    if not registry_path.is_file():
        raise SystemExit(f"Experiment registry not found: {registry_path}")

    registry = _read_json(registry_path)
    entries = registry.get("experiments") if isinstance(registry, dict) else None
    if not isinstance(entries, list):
        raise SystemExit("experiments/registry.json has no 'experiments' list.")

    included: list[dict] = []
    included_ids: set[str] = set()
    excluded: list[dict] = []
    for entry in entries:
        if not isinstance(entry, dict):
            continue
        exp_id = str(entry.get("id") or "")
        if not exp_id or not EXP_ID_RE.match(exp_id):
            excluded.append({"id": exp_id, "reason": "unexpected experiment id"})
            continue
        exp_dir = exp_src / exp_id
        run_path = exp_dir / "run.json"
        if not run_path.is_file():
            excluded.append({"id": exp_id, "reason": "run.json missing"})
            continue
        try:
            run = _read_json(run_path)
        except Exception as exc:  # noqa: BLE001 - keep going, report the reason
            excluded.append({"id": exp_id, "reason": f"run.json unreadable: {type(exc).__name__}"})
            continue
        reason = _check_run_provenance(entry, exp_dir, run)
        if reason:
            excluded.append({"id": exp_id, "reason": reason})
            continue
        included.append(entry)
        included_ids.add(exp_id)

    if not included:
        raise SystemExit("No synthetic experiments found. Generate the synthetic demo suite before building the bundle.")

    out.parent.mkdir(parents=True, exist_ok=True)
    staging = out.parent / f".{out.name}.staging-{os.getpid()}"
    if staging.exists():
        shutil.rmtree(staging)
    staging.mkdir(parents=True)
    try:
        exp_out = staging / "experiments"
        models_out = staging / "models"
        exp_out.mkdir(parents=True, exist_ok=True)
        models_out.mkdir(parents=True, exist_ok=True)

        # 1. Experiments: allowlisted files only (synthetic only, no weights, no SVG, no logs).
        for exp_id in sorted(included_ids):
            _copy_experiment(exp_src / exp_id, exp_out / exp_id, exp_id, root)

        next_id = registry.get("next_id")
        if not isinstance(next_id, int):
            nums = [int(e["id"].split("-")[-1]) for e in included if str(e.get("id", "")).split("-")[-1].isdigit()]
            next_id = (max(nums) if nums else 0) + 1
        _write_json(exp_out / "registry.json", {"next_id": next_id, "experiments": included})

        # 2. Saved comparison tables only if no experiment in the folder was excluded.
        all_dir_ids = {p.name for p in exp_src.glob("exp-*") if p.is_dir()}
        comparisons_included = False
        comp_src = exp_src / "comparisons"
        if comp_src.is_dir() and all_dir_ids and all_dir_ids <= included_ids:
            comp_out = exp_out / "comparisons"
            for f in sorted(comp_src.iterdir()):
                if f.is_file() and f.suffix.lower() in (".json", ".csv") and f.name not in FORBIDDEN_NAMES:
                    comp_out.mkdir(parents=True, exist_ok=True)
                    shutil.copy2(f, comp_out / f.name)
                    comparisons_included = True

        # 3. Model registry entries and MODEL_CARD.md files for included experiments (no weight files).
        models_included = 0
        models_registry_path = models_src / "registry.json"
        if models_registry_path.is_file():
            mreg = _read_json(models_registry_path)
            model_entries = mreg.get("models") if isinstance(mreg, dict) else None
            if isinstance(model_entries, list):
                kept = [m for m in model_entries if str(m.get("run_id") or "") in included_ids]
                out_mreg = dict(mreg)
                out_mreg["models"] = kept
                _write_json(models_out / "registry.json", out_mreg)
                for m in kept:
                    mid = str(m.get("model_id") or "")
                    ver = str(m.get("version") or "")
                    if not mid or not ver or "/" in mid or "/" in ver or ".." in (mid, ver):
                        continue
                    src_dir = models_src / mid / ver
                    if not src_dir.is_dir():
                        continue
                    card = src_dir / "MODEL_CARD.md"
                    if card.is_file():
                        dst_dir = models_out / mid / ver
                        dst_dir.mkdir(parents=True, exist_ok=True)
                        shutil.copy2(card, dst_dir / "MODEL_CARD.md")
                    models_included += 1

        # Preserve the tracked README.md (documentation only) across atomic swaps.
        source_readme = out / "README.md"
        if source_readme.is_file():
            shutil.copy2(source_readme, staging / "README.md")
        else:
            tracked_readme = root / "public-demo" / "README.md"
            if tracked_readme.is_file() and out == (root / "public-demo").resolve():
                shutil.copy2(tracked_readme, staging / "README.md")

        # 4. Hash every payload file and write the manifest.
        file_hashes: dict[str, dict] = {}
        total_bytes = 0
        for p in sorted(staging.rglob("*")):
            if not p.is_file() or p.name in ("MANIFEST.json", "README.md"):
                continue
            rel = p.relative_to(staging).as_posix()
            data = p.stat().st_size
            total_bytes += data
            file_hashes[rel] = {"sha256": _sha256_file(p), "bytes": data}
        manifest = {
            "manifest_version": MANIFEST_VERSION,
            "bundle_version": VERSION,
            "generated_at": datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
            "synthetic_only": True,
            "experiment_ids": sorted(included_ids),
            "models": models_included,
            "comparisons_included": comparisons_included,
            "excluded": excluded,
            "files": len(file_hashes),
            "size_bytes": total_bytes,
            "omitted": [
                "checkpoints and weight files",
                "SVG duplicates of explainability and figure images",
                "training logs (may contain local paths)",
                "datasets and databases",
            ],
            "file_hashes": file_hashes,
        }
        _write_json(staging / "MANIFEST.json", manifest)

        # 5. Verify the staging bundle, then activate atomically.
        verified_files, verified_bytes, _ = _verify_bundle(staging)
        if verified_files != manifest["files"] or verified_bytes != manifest["size_bytes"]:
            raise SystemExit("Bundle verification failed: manifest totals do not match the staged files.")
        _activate(staging, out)
    except BaseException:
        if staging.exists():
            shutil.rmtree(staging, ignore_errors=True)
        raise
    exp_size, exp_count = _size_and_count(out / "experiments")
    model_size, model_count = _size_and_count(out / "models")
    manifest["files"] = exp_count + model_count
    manifest["size_bytes"] = exp_size + model_size
    return manifest


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Prepare verified synthetic-only public demo artifacts for a container build.")
    parser.add_argument("--root", default=str(Path(__file__).resolve().parent.parent), help="Repository root (default: parent of this script).")
    parser.add_argument("--out", default=None, help="Output folder (default: <root>/public-demo).")
    args = parser.parse_args(argv)
    root = Path(args.root).resolve()
    out = Path(args.out).resolve() if args.out else root / "public-demo"
    manifest = prepare(root, out)
    mb = manifest["size_bytes"] / 1_048_576
    print(f"Public demo bundle ready in {out} (manifest v{manifest['manifest_version']}, SHA-256 verified)")
    print(f"  synthetic experiments: {len(manifest['experiment_ids'])}")
    print(f"  models (cards only): {manifest['models']}")
    print(f"  saved comparisons included: {'yes' if manifest['comparisons_included'] else 'no'}")
    print(f"  excluded (not synthetic / incomplete / provenance mismatch): {len(manifest['excluded'])}")
    print(f"  files: {manifest['files']} ({mb:.1f} MB); no weights, logs, SVG duplicates or datasets copied")
    previous = out.parent / f"{out.name}.previous"
    if previous.exists():
        print(f"  previous bundle kept in: {previous}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
