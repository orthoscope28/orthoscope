#!/usr/bin/env python3
"""Verify the private Slice atlas manifest, packs and build outputs.

The atlas is a separate read-only layer from the synthetic knee exercise. Its
display packs are checked here before any build can serve or link them:

* manifest schema, required disclosure fields and stable ids;
* allowed pack paths, byte counts, SHA-256 digests and gzip payload sizes;
* the decoded volume has the declared shape and a non-empty starting slice;
* mapped structure ids exist in ``configs/anatomy.json`` and stay inside the
  structures actually visible in that source (no over-claiming);
* originals (NIfTI, STL, PLY, DICOM, model weights) are never present;
* the default public output contains no atlas route, atlas asset or pack bytes.

Usage:
    python scripts/verify_atlas.py [--check]
    python scripts/verify_atlas.py --stage <dir>          # stage preview files
    python scripts/verify_atlas.py --check-preview <dir>  # verify a preview build
    python scripts/verify_atlas.py --check-public <dir>   # verify a default build
"""
from __future__ import annotations

import argparse
import gzip
import hashlib
import json
import re
import shutil
import sys
from pathlib import Path
from typing import Any

REPO_ROOT = Path(__file__).resolve().parents[1]
ATLAS_DIR = REPO_ROOT / "atlas"
MANIFEST_PATH = ATLAS_DIR / "manifest.json"
PACKS_DIR = ATLAS_DIR / "packs"
LICENSES_DIR = ATLAS_DIR / "licenses"
ANATOMY_PATH = REPO_ROOT / "configs" / "anatomy.json"

SCHEMA = "orthoscope-atlas-manifest/1"
VERSION = 1
PUBLIC_DISPLAY_VALUES = ("private", "approved_public")
LICENSE_STATUS_VALUES = ("resolved", "unresolved")
REVIEW_STATES = ("unreviewed", "reviewed_by_qualified_reader", "rejected")
SAFE_ID = re.compile(r"^[a-z][a-z0-9_-]{1,39}$")
SHA256_HEX = re.compile(r"^[0-9a-f]{64}$")
ALLOWED_LICENSE_FILES = {
    "licenses/APACHE-2.0.txt",
    "licenses/OpenHands-credit.md",
    "licenses/CC-BY-SA-4.0.txt",
}
# Structures that are genuinely visible in each supplied source. Entries may map
# fewer structures, never more, and never a neighbouring region (for example the
# foot model is not labelled as an ankle study and a finger model has no thumb).
ALLOWED_STRUCTURES: dict[str, set[str]] = {
    "thorax": {"scapula", "shoulder_joint", "humerus", "clavicle", "ribs", "thoracic_spine"},
    "lumbar": {"lumbar_spine", "pelvis", "ilium", "sacrum"},
    "index": {"hand_phalanges"},
    "middle": {"hand_phalanges"},
    "ring": {"hand_phalanges"},
    "little": {"hand_phalanges"},
    "foot": {"foot", "metatarsals", "toe_phalanges"},
}
FINGER_IDS = {"index", "middle", "ring", "little"}
ORIGINAL_SUFFIXES = (".nii", ".nii.gz", ".stl", ".ply", ".dcm", ".dicom", ".npz", ".npy", ".pt", ".pth", ".onnx", ".raw", ".mha", ".mhd")
PUBLIC_OUTPUT_FORBIDDEN_SUBSTRINGS = (
    "/atlas/",
    "/atlas?",
    "/atlas-data",
    "atlas-data/",
    '"/atlas"',
    "slice atlas",
    "ct atlas",
    "real public ct reference",
)
PUBLIC_OUTPUT_FORBIDDEN_HTML_SUBSTRINGS = PUBLIC_OUTPUT_FORBIDDEN_SUBSTRINGS
# JavaScript must not carry atlas copy, labels or data paths either. Generic words
# such as "anatomical atlas" in the separate body-map disclaimer are allowed.
PUBLIC_OUTPUT_FORBIDDEN_JS_SUBSTRINGS = PUBLIC_OUTPUT_FORBIDDEN_SUBSTRINGS + (
    "bone model · cross-sections",
    "open the slice atlas",
)


class AtlasError(RuntimeError):
    """Raised when the atlas manifest, a pack or a build output violates a guard."""


def fail(message: str) -> None:
    raise AtlasError(message)


def sha256_bytes(data: bytes) -> str:
    return hashlib.sha256(data).hexdigest()


def sha256_file(path: Path) -> str:
    return sha256_bytes(path.read_bytes())


def _prod(shape: list[int]) -> int:
    out = 1
    for n in shape:
        out *= int(n)
    return out


def _normalize_public_display(value: Any) -> str:
    """Unknown or missing display decisions are private, never public."""
    return "approved_public" if value == "approved_public" else "private"


def load_manifest(path: Path = MANIFEST_PATH) -> dict[str, Any]:
    if not path.is_file():
        fail(f"atlas manifest is missing: {path}")
    try:
        manifest = json.loads(path.read_text(encoding="utf-8"))
    except Exception as exc:
        fail(f"atlas manifest is not valid JSON: {exc}")
    if not isinstance(manifest, dict):
        fail("atlas manifest must be a JSON object")
    if manifest.get("schema") != SCHEMA or manifest.get("version") != VERSION:
        fail("atlas manifest schema/version is not supported")
    return manifest


def verify_manifest(
    manifest_path: Path = MANIFEST_PATH,
    atlas_dir: Path = ATLAS_DIR,
    anatomy_path: Path = ANATOMY_PATH,
    *,
    verify_packs: bool = True,
) -> dict[str, Any]:
    """Validate the atlas manifest and (by default) every display pack. Fail closed."""
    manifest = load_manifest(manifest_path)
    if atlas_dir != ATLAS_DIR:
        # staged copy: packs live next to the staged manifest
        atlas_root = atlas_dir
    else:
        atlas_root = ATLAS_DIR

    anatomy = json.loads(anatomy_path.read_text(encoding="utf-8"))
    anatomy_ids = {str(s["id"]) for s in anatomy.get("structures", [])}

    entries = manifest.get("entries")
    if not isinstance(entries, list) or not entries:
        fail("atlas manifest has no entries")
    license_files = manifest.get("license_files")
    if not isinstance(license_files, list) or not license_files:
        fail("atlas manifest must list its license files")
    for rel in license_files:
        if rel not in ALLOWED_LICENSE_FILES:
            fail(f"license file is not allowlisted: {rel!r}")
        if not (atlas_root / rel).is_file():
            fail(f"license file is missing: {rel}")

    seen_ids: set[str] = set()
    preview_entries: list[dict[str, Any]] = []
    for raw in entries:
        if not isinstance(raw, dict):
            fail("atlas entry is not an object")
        eid = raw.get("id")
        if not isinstance(eid, str) or not SAFE_ID.match(eid):
            fail(f"invalid atlas entry id: {eid!r}")
        if eid in seen_ids:
            fail(f"duplicate atlas entry id: {eid}")
        seen_ids.add(eid)
        if eid not in ALLOWED_STRUCTURES:
            fail(f"atlas entry {eid!r} has no reviewed structure mapping")
        kind = raw.get("kind")
        if kind not in ("ct", "mesh"):
            fail(f"{eid}: kind must be 'ct' or 'mesh'")
        title = raw.get("title")
        if not isinstance(title, str) or not title.strip():
            fail(f"{eid}: title is required")
        shape = raw.get("shape")
        if not (isinstance(shape, list) and len(shape) == 3 and all(isinstance(n, int) and 0 < n <= 1024 for n in shape)):
            fail(f"{eid}: shape must be three positive integers")
        cursor = raw.get("cursor")
        if not (isinstance(cursor, list) and len(cursor) == 3 and all(isinstance(n, int) for n in cursor)):
            fail(f"{eid}: cursor must be three integers")
        if any(c < 0 or c >= n for c, n in zip(cursor, shape)):
            fail(f"{eid}: cursor is outside the volume shape")
        axis = raw.get("axis")
        if axis not in (0, 1, 2):
            fail(f"{eid}: starting axis must be 0, 1 or 2")
        tip = raw.get("tip")
        if not isinstance(tip, str) or not tip.strip():
            fail(f"{eid}: an optional task/tip is required for teaching")

        url = raw.get("source_url")
        if not (isinstance(url, str) and url.startswith("https://") and " " not in url):
            fail(f"{eid}: source_url must be an https URL")
        source_file = raw.get("source_file")
        if not (isinstance(source_file, str) and source_file and "/" not in source_file and "\\" not in source_file and not source_file.endswith("..")):
            fail(f"{eid}: source_file must be a plain basename")
        source_sha = raw.get("source_sha256")
        if not (isinstance(source_sha, str) and SHA256_HEX.match(source_sha)):
            fail(f"{eid}: source_sha256 must be a SHA-256 hex digest")

        pack_file = raw.get("pack_file")
        if pack_file != f"packs/{eid}.gz":
            fail(f"{eid}: pack_file must be exactly packs/{eid}.gz")
        pack_bytes = raw.get("pack_bytes")
        if not (isinstance(pack_bytes, int) and pack_bytes > 0):
            fail(f"{eid}: pack_bytes must be a positive integer")
        pack_sha = raw.get("pack_sha256")
        if not (isinstance(pack_sha, str) and SHA256_HEX.match(pack_sha)):
            fail(f"{eid}: pack_sha256 must be a SHA-256 hex digest")

        structures = raw.get("structures")
        if not (isinstance(structures, list) and structures and all(isinstance(s, str) for s in structures)):
            fail(f"{eid}: structures must be a non-empty list")
        if len(set(structures)) != len(structures):
            fail(f"{eid}: duplicate structure mapping")
        unknown = sorted(set(structures) - anatomy_ids)
        if unknown:
            fail(f"{eid}: mapped structures are not in the anatomy registry: {unknown}")
        overclaimed = sorted(set(structures) - ALLOWED_STRUCTURES[eid])
        if overclaimed:
            fail(f"{eid}: mapped structures over-claim what this source shows: {overclaimed}")
        if kind == "ct" and len(set(structures)) < 2:
            fail(f"{eid}: a body CT example should map the specific visible structures")

        for field in ("attribution", "attribution_url", "citation", "changes", "mapping_note"):
            if not (isinstance(raw.get(field), str) and raw[field].strip()):
                fail(f"{eid}: {field} is required")
        if "openhands" in str(raw.get("attribution", "")).lower() and "cc by-sa 4.0" not in json.dumps(raw.get("license", {})).lower():
            # ShareAlike licenses must be labelled in the license record.
            fail(f"{eid}: OpenHands attribution requires the CC BY-SA 4.0 licence record")

        review = raw.get("review")
        if not isinstance(review, dict) or review.get("state") not in REVIEW_STATES or not str(review.get("note") or "").strip():
            fail(f"{eid}: review state/note is required")
        license_rec = raw.get("license")
        if not isinstance(license_rec, dict) or license_rec.get("status") not in LICENSE_STATUS_VALUES or not str(license_rec.get("summary") or "").strip():
            fail(f"{eid}: license status/summary is required")
        evidence_files = license_rec.get("evidence_files") or []
        if not isinstance(evidence_files, list):
            fail(f"{eid}: license.evidence_files must be a list")
        for rel in evidence_files:
            if rel not in ALLOWED_LICENSE_FILES:
                fail(f"{eid}: license evidence is not allowlisted: {rel!r}")
            if not (atlas_root / rel).is_file():
                fail(f"{eid}: license evidence file is missing: {rel}")
        if license_rec.get("status") == "resolved" and not (license_rec.get("evidence_url") or evidence_files):
            fail(f"{eid}: a resolved license needs evidence")
        display = _normalize_public_display(raw.get("public_display"))
        raw_clean = dict(raw)
        raw_clean["public_display"] = display
        # Unknown preview permission is false.
        raw_clean["preview_allowed"] = raw.get("preview_allowed") is True

        if verify_packs:
            pack_path = atlas_root / pack_file
            if not pack_path.is_file():
                fail(f"{eid}: display pack is missing: {pack_file}")
            data = pack_path.read_bytes()
            if len(data) != pack_bytes:
                fail(f"{eid}: pack size mismatch ({len(data)} != {pack_bytes})")
            if sha256_bytes(data) != pack_sha:
                fail(f"{eid}: pack SHA-256 mismatch")
            try:
                volume = gzip.decompress(data)
            except Exception as exc:
                fail(f"{eid}: pack is not valid gzip: {exc}")
            expected_len = _prod(shape)
            if len(volume) != expected_len:
                fail(f"{eid}: decoded volume is {len(volume)} bytes, expected {expected_len}")
            # The starting slice on the starting axis must show something: no fake thumbnails.
            step = [shape[1] * shape[2], shape[2], 1]
            plane_axes = {0: (1, 2), 1: (0, 2), 2: (0, 1)}

            def plane_labels(plane_axis: int, plane_index: int) -> set[int]:
                u, v = plane_axes[plane_axis]
                base = plane_index * step[plane_axis]
                found: set[int] = set()
                for yy in range(shape[v]):
                    row = base + yy * step[v]
                    for xx in range(shape[u]):
                        value = volume[row + xx * step[u]]
                        if value:
                            found.add(value)
                return found

            labels = plane_labels(axis, cursor[axis])
            if not labels:
                fail(f"{eid}: starting slice {cursor[axis] + 1} on axis {axis} is empty")
            if kind == "mesh" and eid in FINGER_IDS:
                volume_labels = sorted(set(volume) - {0})
                if volume_labels != [1, 2, 3]:
                    fail(f"{eid}: finger model should hold three bone components, got {volume_labels}")
                if labels != {1, 2, 3}:
                    fail(f"{eid}: finger starting slice should show all three bone components, got {sorted(labels)}")

        if raw_clean["preview_allowed"]:
            preview_entries.append(raw_clean)

    # No original scans, meshes, weights or stray files may sit in the tracked atlas folder.
    allowed_paths = {"manifest.json", "README.md"}
    allowed_paths |= {f"packs/{eid}.gz" for eid in seen_ids}
    allowed_paths |= set(license_files)
    for entry in preview_entries:
        for rel in entry["license"].get("evidence_files") or []:
            allowed_paths.add(rel)
    for path in atlas_root.rglob("*"):
        if path.is_dir():
            continue
        rel = path.relative_to(atlas_root).as_posix()
        lower = path.name.lower()
        if lower.endswith(ORIGINAL_SUFFIXES) or lower.endswith(".gz") and rel not in allowed_paths:
            fail(f"original or unexpected data file in atlas: {rel}")
        if rel not in allowed_paths:
            fail(f"unexpected file in the atlas folder: {rel}")

    if not preview_entries:
        fail("no atlas entries are enabled for the owner preview")

    counts = {
        "ct_volumes": sum(1 for e in entries if e["kind"] == "ct"),
        "bone_models": sum(1 for e in entries if e["kind"] == "mesh"),
    }
    if counts["ct_volumes"] < 1 or counts["bone_models"] < 1:
        fail("atlas must report separate CT volume and bone model counts")

    public_approved = [e["id"] for e in entries if _normalize_public_display(e.get("public_display")) == "approved_public"]
    return {
        "manifest": manifest,
        "entries": entries,
        "preview_entries": [e["id"] for e in preview_entries],
        "counts": counts,
        "total_pack_bytes": sum(int(e["pack_bytes"]) for e in entries),
        "public_approved": public_approved,
        "preview_manifest": _preview_manifest(manifest, preview_entries, counts),
    }


def _preview_manifest(manifest: dict[str, Any], preview_entries: list[dict[str, Any]], counts: dict[str, int]) -> dict[str, Any]:
    """The manifest served to the owner-preview client: only included entries."""
    return {
        "schema": manifest["schema"],
        "version": manifest["version"],
        "updated": manifest.get("updated"),
        "title": manifest.get("title"),
        "scope": "owner-preview",
        "notice": manifest.get("notice"),
        "counts_note": manifest.get("counts_note"),
        "processing": manifest.get("processing"),
        "license_files": manifest.get("license_files"),
        "counts": counts,
        "entries": preview_entries,
    }


def stage_preview(dest_dir: Path) -> dict[str, Any]:
    """Copy only verified, preview-enabled atlas files to a public staging folder."""
    info = verify_manifest()
    if dest_dir.exists():
        shutil.rmtree(dest_dir)
    (dest_dir / "packs").mkdir(parents=True, exist_ok=True)
    (dest_dir / "licenses").mkdir(parents=True, exist_ok=True)
    manifest = info["manifest"]
    for eid in info["preview_entries"]:
        entry = next(e for e in manifest["entries"] if e["id"] == eid)
        shutil.copy2(ATLAS_DIR / entry["pack_file"], dest_dir / entry["pack_file"])
    for rel in manifest.get("license_files") or []:
        shutil.copy2(ATLAS_DIR / rel, dest_dir / rel)
    (dest_dir / "manifest.json").write_text(json.dumps(info["preview_manifest"], indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
    return {"dest": str(dest_dir), "entries": info["preview_entries"], "counts": info["counts"]}


def check_preview_output(out_dir: Path, staged_dir: Path | None = None) -> dict[str, Any]:
    """Verify one owner-preview static build: exact atlas route and exact staged files."""
    info = verify_manifest()
    manifest = info["manifest"]
    expected = set(info["preview_entries"])
    if not (out_dir / "atlas" / "index.html").is_file():
        fail("owner-preview build is missing atlas/index.html")
    data_dir = out_dir / "atlas-data"
    served_manifest_path = data_dir / "manifest.json"
    if not served_manifest_path.is_file():
        fail("owner-preview build is missing atlas-data/manifest.json")
    served = json.loads(served_manifest_path.read_text(encoding="utf-8"))
    served_ids = [e.get("id") for e in served.get("entries", [])]
    if served_ids != info["preview_entries"]:
        fail(f"served atlas manifest entries {served_ids} do not match the staged entries {info['preview_entries']}")
    if served.get("counts") != info["counts"]:
        fail("served atlas manifest counts do not match the verified counts")
    for entry in manifest["entries"]:
        if entry["id"] not in expected:
            continue
        pack_path = out_dir / "atlas-data" / entry["pack_file"]
        if not pack_path.is_file():
            fail(f"owner-preview build is missing atlas pack {entry['pack_file']}")
        if sha256_file(pack_path) != entry["pack_sha256"]:
            fail(f"owner-preview build pack checksum mismatch for {entry['pack_file']}")
    for rel in manifest.get("license_files") or []:
        if not (data_dir / rel).is_file():
            fail(f"owner-preview build is missing atlas license {rel}")
    extra_packs = sorted(
        p.relative_to(data_dir).as_posix()
        for p in data_dir.rglob("*.gz")
        if p.relative_to(data_dir).as_posix() not in {manifest_entry["pack_file"] for manifest_entry in manifest["entries"] if manifest_entry["id"] in expected}
    )
    if extra_packs:
        fail(f"owner-preview build contains unlisted atlas packs: {extra_packs}")
    if staged_dir is not None:
        for path in staged_dir.rglob("*"):
            if path.is_file():
                rel = path.relative_to(staged_dir).as_posix()
                if not (data_dir / rel).is_file():
                    fail(f"staged atlas file was not exported: {rel}")
    return {
        "atlas_enabled": True,
        "entries": info["preview_entries"],
        "counts": info["counts"],
        "atlas_manifest_sha256": sha256_file(served_manifest_path),
        "pack_bytes": sum(int(e["pack_bytes"]) for e in manifest["entries"] if e["id"] in expected),
    }


def assert_public_output_clean(out_dir: Path) -> dict[str, Any]:
    """Fail if a default public build contains any atlas route, copy, asset or pack byte.

    No atlas route or data folder may exist. HTML must not link to or mention the
    atlas route, its data folder, its keywords or its copy. JavaScript bundles must
    not carry atlas data paths, labels or copy either: the default build replaces
    atlas-only libraries with public stubs and folds the atlas switch, so atlas
    library code is not shipped. Unrelated words such as "anatomical atlas" in the
    body-map disclaimer are not atlas layer content. No file may match a pack
    byte-for-byte and no text asset may embed a manifest pack or source checksum.
    """
    # The default public build does not ship the private atlas packs, so checking a public
    # output must not require those packed files to exist; only the manifest hashes are needed.
    info = verify_manifest(verify_packs=False)
    manifest = info["manifest"]
    if (out_dir / "atlas").exists():
        fail("default public build contains an atlas route")
    if (out_dir / "atlas-data").exists():
        fail("default public build contains an atlas-data folder")
    if not (out_dir / "index.html").is_file():
        fail(f"default public build is missing index.html: {out_dir}")
    pack_hashes = {e["pack_sha256"]: e["id"] for e in manifest["entries"]}
    checksums = {e["pack_sha256"]: f"pack {e['id']}" for e in manifest["entries"]}
    checksums.update({e["source_sha256"]: f"source {e['id']}" for e in manifest["entries"]})
    hits: list[str] = []
    for path in out_dir.rglob("*"):
        if not path.is_file():
            continue
        digest = sha256_file(path)
        if digest in pack_hashes:
            hits.append(f"{path.relative_to(out_dir)} is atlas pack {pack_hashes[digest]}")
            continue
        if path.suffix.lower() in (".html", ".js", ".json", ".css", ".txt", ".map"):
            text = path.read_text(encoding="utf-8", errors="ignore")
            lower = text.lower()
            if path.suffix.lower() == ".html":
                for needle in PUBLIC_OUTPUT_FORBIDDEN_HTML_SUBSTRINGS:
                    if needle in lower:
                        hits.append(f"{path.relative_to(out_dir)} references {needle!r}")
                        break
            elif path.suffix.lower() == ".js":
                for needle in PUBLIC_OUTPUT_FORBIDDEN_JS_SUBSTRINGS:
                    if needle in lower:
                        hits.append(f"{path.relative_to(out_dir)} includes atlas copy {needle!r}")
                        break
                else:
                    for checksum, label in checksums.items():
                        if checksum in lower:
                            hits.append(f"{path.relative_to(out_dir)} embeds atlas {label} checksum")
                            break
            else:
                for checksum, label in checksums.items():
                    if checksum in lower:
                        hits.append(f"{path.relative_to(out_dir)} embeds atlas {label} checksum")
                        break
    if hits:
        fail("default public build accidentally includes atlas content: " + "; ".join(hits[:4]))
    return {"atlas_enabled": False, "atlas_routes": 0, "atlas_assets": 0, "private_pack_bytes": "absent"}


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Verify the OrthoScope Slice atlas manifest and outputs.")
    parser.add_argument("--check", action="store_true", help="verify the atlas manifest and packs (default)")
    parser.add_argument("--stage", type=Path, help="stage verified preview files (manifest, packs, licenses) into a folder")
    parser.add_argument("--check-preview", type=Path, help="verify an owner-preview static build output folder")
    parser.add_argument("--check-public", type=Path, help="verify a default public static build has no atlas content")
    args = parser.parse_args(argv)
    try:
        if args.stage:
            result = stage_preview(args.stage)
        elif args.check_preview:
            result = check_preview_output(args.check_preview)
        elif args.check_public:
            result = assert_public_output_clean(args.check_public)
        else:
            info = verify_manifest()
            result = {
                "schema": info["manifest"]["schema"],
                "version": info["manifest"]["version"],
                "entries": [e["id"] for e in info["entries"]],
                "preview_entries": info["preview_entries"],
                "counts": info["counts"],
                "public_approved": info["public_approved"],
                "total_pack_bytes": info["total_pack_bytes"],
                "status": "ok",
            }
    except AtlasError as exc:
        print(f"atlas verification failed: {exc}", file=sys.stderr)
        return 1
    print(json.dumps(result, indent=2))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
