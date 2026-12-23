#!/usr/bin/env python3
"""Export a small, verified, read-only educational bundle for the static site.

The exporter uses the project's own FastAPI services against the synthetic
*quick* fixture only (never real, restricted or private data), selects a fixed
small set of cases plus the guided-tour/example explanations, re-verifies every
image/overlay pair, and writes a versioned manifest with content hashes and a
size report. It fails closed on any missing or unverified required asset.

Usage:
    python scripts/export_education_demo.py [--out public-demo/education] [--force]

The static build script copies this directory to frontend/public/education-data
and then builds the Next.js export.
"""
from __future__ import annotations

import argparse
import base64
import hashlib
import json
import os
import re
import shutil
import sys
import tempfile
from datetime import datetime, timezone
from pathlib import Path
from typing import Any
from urllib.parse import quote

REPO_ROOT = Path(__file__).resolve().parents[1]
if str(REPO_ROOT) not in sys.path:
    sys.path.insert(0, str(REPO_ROOT))

from fastapi.testclient import TestClient  # noqa: E402

from backend.config import Settings  # noqa: E402
from backend.main import Services, create_app  # noqa: E402

SCHEMA = "orthoscope-education-manifest/1"
MANIFEST_VERSION = 1
QUICK_CONFIG = REPO_ROOT / "configs" / "synthetic_mrnet_quick.yaml"
DEFAULT_OUT = REPO_ROOT / "public-demo" / "education"
STATIC_LESSONS = [
    {"id": "mri_basics", "order": 1, "title": "What is an MRI?", "short_title": "MRI basics", "level": "Beginner", "minutes": 4, "url": "/learn#mri_basics"},
    {"id": "planes", "order": 2, "title": "Understanding anatomical planes", "short_title": "Planes", "level": "Beginner", "minutes": 5, "url": "/learn#planes"},
    {"id": "slices", "order": 3, "title": "What changes between slices?", "short_title": "Slices", "level": "Beginner", "minutes": 5, "url": "/learn#slices"},
    {"id": "modalities", "order": 4, "title": "CT, MRI and X-ray: what is different?", "short_title": "CT, MRI, X-ray", "level": "Beginner", "minutes": 5, "url": "/learn#modalities"},
    {"id": "anatomy_basics", "order": 5, "title": "Identifying anatomical structures", "short_title": "Anatomy basics", "level": "Intermediate", "minutes": 6, "url": "/learn#anatomy_basics"},
    {"id": "joints", "order": 6, "title": "Understanding joints and surrounding tissues", "short_title": "Joints", "level": "Intermediate", "minutes": 6, "url": "/learn#joints"},
    {"id": "perspectives", "order": 7, "title": "Comparing imaging perspectives", "short_title": "Perspectives", "level": "Intermediate", "minutes": 5, "url": "/learn#perspectives"},
    {"id": "preprocessing", "order": 8, "title": "What did preprocessing change?", "short_title": "Preprocessing", "level": "Intermediate", "minutes": 6, "url": "/learn#preprocessing"},
    {"id": "model_basics", "order": 9, "title": "How imaging classification models work", "short_title": "Model basics", "level": "Advanced", "minutes": 6, "url": "/learn#model_basics"},
    {"id": "aggregation", "order": 10, "title": "Understanding attention and aggregation", "short_title": "Aggregation", "level": "Advanced", "minutes": 6, "url": "/learn#aggregation"},
    {"id": "overlay", "order": 11, "title": "What does the overlay tell you?", "short_title": "Heatmap", "level": "Advanced", "minutes": 6, "url": "/learn#overlay"},
    {"id": "validation", "order": 12, "title": "Understanding validation, bias and limitations", "short_title": "Validation", "level": "Advanced", "minutes": 6, "url": "/learn#validation"},
]
STATIC_LESSON = next(item for item in STATIC_LESSONS if item["id"] == "overlay")
MAX_SINGLE_BYTES = 8_000_000
MAX_TOTAL_BYTES = 15_000_000
FREEBUFF_SINGLE_ASSET_LIMIT = 9_512_842
FREEBUFF_MAX_FILES = 20_000
SAFE_SLUG_RE = re.compile(r"[^A-Za-z0-9._-]+")


class ExportError(RuntimeError):
    """Raised when the bundle cannot be produced without violating a guard."""


def utc_now() -> str:
    return datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")


def sha256_hex(data: bytes) -> str:
    return hashlib.sha256(data).hexdigest()


def slug(text: str) -> str:
    cleaned = SAFE_SLUG_RE.sub("-", text).strip("-.")
    return (cleaned or "item")[:72]


def prod(shape: list[int]) -> int:
    out = 1
    for n in shape:
        out *= int(n)
    return out


def fail(message: str) -> "None":
    raise ExportError(message)


def get_json(client: TestClient, path: str, *, required: bool = True, allow: tuple[int, ...] = (200,)) -> dict[str, Any] | None:
    res = client.get(path)
    if res.status_code not in allow:
        if required:
            detail = ""
            try:
                body = res.json()
                detail = str(body.get("detail") or body.get("error") or body)[:240]
            except Exception:
                detail = res.text[:240]
            fail(f"GET {path} returned HTTP {res.status_code}: {detail}")
        return None
    if res.status_code != 200:
        return None
    try:
        data = res.json()
    except Exception as exc:  # pragma: no cover - defensive
        fail(f"GET {path} did not return JSON: {exc}")
    if not isinstance(data, dict):
        fail(f"GET {path} returned {type(data).__name__}, expected an object")
    return data


def decode_b64_len(value: Any, field: str, path: str) -> int:
    if not isinstance(value, str) or not value:
        fail(f"{path}: missing base64 field {field}")
    try:
        raw = base64.b64decode(value, validate=True)
    except Exception:
        fail(f"{path}: field {field} is not valid base64")
    return len(raw)


def validate_slices(data: dict[str, Any], *, case_id: str, plane: str, view: str, path: str) -> None:
    if data.get("case_id") != case_id or data.get("plane") != plane or data.get("view") != view:
        fail(f"{path}: slice response identity does not match the requested case/plane/view")
    shape = data.get("shape")
    if not isinstance(shape, list) or len(shape) != 3 or not all(isinstance(x, int) and x > 0 for x in shape):
        fail(f"{path}: invalid shape {shape!r}")
    if data.get("n_slices") != shape[0]:
        fail(f"{path}: n_slices does not equal shape[0]")
    needed = prod(shape) * 2  # uint16 little-endian
    got = decode_b64_len(data.get("data"), "data", path)
    if got != needed:
        fail(f"{path}: decoded slice bytes {got} != expected {needed}")
    if view == "model":
        if data.get("verified") is not True:
            fail(f"{path}: model input is not verified")
        _validate_model_input_manifest(data, path)


def _validate_model_input_manifest(data: dict[str, Any], path: str) -> None:
    mi = data.get("model_input")
    if not isinstance(mi, dict) or mi.get("verified") is not True:
        fail(f"{path}: model_input verification block is missing or unverified")
    manifest = mi.get("manifest")
    if not isinstance(manifest, dict):
        fail(f"{path}: model_input manifest is missing")
    if manifest.get("schema") != "orthoscope-explanation-alignment/1" or manifest.get("manifest_version") != 1:
        fail(f"{path}: model_input manifest schema/version is not supported")
    shape = data.get("shape")
    if manifest.get("input_shape") != shape:
        fail(f"{path}: model_input manifest input_shape differs from response shape")
    retained = data.get("retained_indices")
    if not isinstance(retained, list) or not all(isinstance(x, int) for x in retained):
        fail(f"{path}: retained_indices is missing or invalid")
    if manifest.get("original_retained_indices") != retained:
        fail(f"{path}: retained_indices differs from the manifest")
    if len(retained) != shape[0]:
        fail(f"{path}: retained_indices length differs from slice count")
    if retained != sorted(set(retained)) or any(x < 0 for x in retained):
        fail(f"{path}: retained_indices is not strictly increasing")
    source_slices = data.get("source_slices")
    raw_shape = manifest.get("raw_shape")
    if not isinstance(source_slices, int) or source_slices < 1 or not isinstance(raw_shape, list) or len(raw_shape) != 3:
        fail(f"{path}: source slice metadata is incomplete")
    if raw_shape[0] != source_slices or (retained and max(retained) >= source_slices):
        fail(f"{path}: retained slice index is outside the source stack")
    if mi.get("retained_indices") != retained or mi.get("source_slices") != source_slices:
        fail(f"{path}: model_input summary differs from response fields")
    for key in ("source_digest", "transform_digest", "run_id"):
        if not manifest.get(key):
            fail(f"{path}: model_input manifest is missing {key}")
    if data.get("run_id") and data.get("run_id") != manifest.get("run_id"):
        fail(f"{path}: model input run_id differs from manifest")


def verify_overlay_pair(
    client: TestClient,
    *,
    model_id: str,
    version: str,
    explain_id: str,
    case_id: str,
    plane: str,
    label: str,
    path_prefix: str,
) -> tuple[dict[str, Any], dict[str, Any]]:
    overlay_path = f"/api/models/{quote(model_id, safe='')}/explanations/{quote(explain_id, safe='')}/overlay?version={quote(version, safe='')}"
    input_path = f"/api/models/{quote(model_id, safe='')}/explanations/{quote(explain_id, safe='')}/input?version={quote(version, safe='')}"
    overlay = get_json(client, overlay_path)
    inp = get_json(client, input_path)
    assert overlay is not None and inp is not None
    if overlay.get("verified") is not True:
        fail(f"{path_prefix}: stored overlay {explain_id} is not verified")
    if overlay.get("explain_id") != explain_id or overlay.get("case_id") != case_id or overlay.get("plane") != plane:
        fail(f"{path_prefix}: overlay identity mismatch for {explain_id}")
    if overlay.get("model_id") != model_id or overlay.get("version") != version or overlay.get("label") != label:
        fail(f"{path_prefix}: overlay model/label mismatch for {explain_id}")
    alignment = overlay.get("alignment")
    if not isinstance(alignment, dict):
        fail(f"{path_prefix}: overlay {explain_id} has no alignment manifest")
    if alignment.get("schema") != "orthoscope-explanation-alignment/1" or alignment.get("manifest_version") != 1:
        fail(f"{path_prefix}: overlay {explain_id} alignment manifest version is not supported")
    if alignment.get("case_key") != case_id or alignment.get("plane") != plane:
        fail(f"{path_prefix}: overlay manifest case/plane mismatch for {explain_id}")
    if alignment.get("model_id") != model_id or alignment.get("model_version") != version:
        fail(f"{path_prefix}: overlay manifest model/version mismatch for {explain_id}")
    if alignment.get("map_id") != explain_id:
        fail(f"{path_prefix}: overlay manifest map_id mismatch for {explain_id}")
    if not alignment.get("map_sha256"):
        fail(f"{path_prefix}: overlay manifest map digest is missing for {explain_id}")

    shape = overlay.get("shape")
    if not isinstance(shape, list) or len(shape) != 3 or shape != alignment.get("input_shape") or shape != alignment.get("map_shape"):
        fail(f"{path_prefix}: overlay shape does not match the verified manifest input/map shape for {explain_id}")
    heat_bytes = decode_b64_len(overlay.get("heatmaps"), "heatmaps", f"{path_prefix}:{explain_id}")
    if heat_bytes < prod(shape):
        fail(f"{path_prefix}: overlay heatmaps payload is shorter than shape requires for {explain_id}")

    validate_slices(inp, case_id=case_id, plane=plane, view="model", path=f"{path_prefix}:{explain_id}")
    if inp.get("model_id") != model_id or inp.get("version") != version or inp.get("explain_id") != explain_id:
        fail(f"{path_prefix}: explanation input identity mismatch for {explain_id}")
    if inp.get("shape") != shape:
        fail(f"{path_prefix}: explanation input shape differs from overlay shape for {explain_id}")
    inp_manifest = inp["model_input"]["manifest"]
    for key in ("source_digest", "transform_digest", "run_id"):
        if inp_manifest.get(key) != alignment.get(key):
            fail(f"{path_prefix}: explanation input {key} differs from overlay manifest for {explain_id}")
    if inp.get("retained_indices") != alignment.get("original_retained_indices"):
        fail(f"{path_prefix}: retained indices differ between input and overlay manifest for {explain_id}")
    if overlay.get("input_url") and inp.get("explain_id") != alignment.get("map_id"):
        fail(f"{path_prefix}: input_url does not match the map id for {explain_id}")
    return overlay, inp


class BundleWriter:
    def __init__(self, root: Path) -> None:
        self.root = root
        self.files: list[dict[str, Any]] = []
        self.by_kind: dict[str, dict[str, int]] = {}
        self._seen: dict[str, str] = {}

    def add(self, kind: str, key: str, data: Any) -> str:
        raw = json.dumps(data, ensure_ascii=False, separators=(",", ":"), sort_keys=True).encode("utf-8")
        if len(raw) > MAX_SINGLE_BYTES:
            fail(f"asset {kind}/{key} is {len(raw)} bytes, above the {MAX_SINGLE_BYTES} byte single-asset limit")
        digest = sha256_hex(raw)
        rel = f"assets/{kind}-{slug(key)}-{digest[:12]}.json"
        if rel in self._seen:
            if self._seen[rel] != digest:
                fail(f"asset filename collision for {rel}")
            return rel
        self._seen[rel] = digest
        if len(self.files) + 1 > FREEBUFF_MAX_FILES:
            fail(f"bundle exceeds {FREEBUFF_MAX_FILES} files")
        target = self.root / rel
        target.parent.mkdir(parents=True, exist_ok=True)
        target.write_bytes(raw)
        self.files.append({"path": rel, "sha256": digest, "bytes": len(raw)})
        bucket = self.by_kind.setdefault(kind, {"files": 0, "bytes": 0})
        bucket["files"] += 1
        bucket["bytes"] += len(raw)
        return rel

    def total_bytes(self) -> int:
        return sum(f["bytes"] for f in self.files)

    def check_limits(self) -> None:
        if self.total_bytes() > MAX_TOTAL_BYTES:
            fail(f"bundle is {self.total_bytes()} bytes, above the {MAX_TOTAL_BYTES} byte total limit")
        if self.total_bytes() > FREEBUFF_SINGLE_ASSET_LIMIT:
            fail("bundle content exceeds the single-file asset size guard")


def prepare_quick_client(temp_root: Path) -> tuple[TestClient, Settings, dict[str, Any]]:
    if not QUICK_CONFIG.is_file():
        fail(f"quick synthetic config not found: {QUICK_CONFIG}")
    base = Settings.from_env()
    base.mode = "demo"
    try:
        base_services = Services(base)
        records = base_services.experiments.records()
    except Exception as exc:
        fail(f"could not read stored experiments: {exc}")
    quick = [
        r
        for r in records
        if r.get("status") == "completed"
        and (
            str((r.get("dataset") or {}).get("id") or "").endswith("-quick")
            or "quick-profile" in (r.get("tags") or [])
        )
    ]
    if len(quick) < 2:
        fail("quick-profile experiments are missing. Run: python scripts/bootstrap_demo.py --profile quick")
    exp_dir = temp_root / "experiments"
    exp_dir.mkdir(parents=True, exist_ok=True)
    for rec in quick:
        src = Path(base.experiments_dir) / str(rec["id"])
        if not src.exists():
            fail(f"quick experiment directory missing: {src}")
        dst = exp_dir / str(rec["id"])
        try:
            os.symlink(src.resolve(), dst)
        except OSError:
            shutil.copytree(src, dst)
    settings = Settings.from_env()
    settings.mode = "demo"
    settings.db_path = temp_root / "export-only.db"
    settings.experiments_dir = exp_dir
    settings.dataset_configs = [QUICK_CONFIG]
    settings.research_token = None
    settings.owner_token = None
    app = create_app(settings)
    client = TestClient(app)
    health = get_json(client, "/api/health")
    assert health is not None
    if health.get("status") != "ok":
        fail("API health check did not report ok")
    return client, settings, health


def export_to(out_dir: Path, *, force: bool = False) -> dict[str, Any]:
    """Export into a staging directory and atomically move it into out_dir."""
    out_dir = out_dir.resolve()
    out_dir.parent.mkdir(parents=True, exist_ok=True)
    if out_dir.exists() and not out_dir.is_dir():
        fail(f"output path exists and is not a directory: {out_dir}")
    if out_dir.exists() and any(out_dir.iterdir()) and not force:
        manifest_file = out_dir / "manifest.json"
        ours = False
        try:
            if manifest_file.is_file():
                ours = json.loads(manifest_file.read_text(encoding="utf-8")).get("schema") == SCHEMA
        except Exception:
            ours = False
        if not ours:
            fail(f"refusing to overwrite non-empty directory not created by this exporter: {out_dir} (use --force)")
    with tempfile.TemporaryDirectory(prefix="orthoscope-education-export-") as td:
        temp_root = Path(td)
        staging = temp_root / "staging"
        staging.mkdir()
        client, _settings, health = prepare_quick_client(temp_root)
        writer = BundleWriter(staging)
        generated_at = utc_now()

        capabilities = get_json(client, "/api/capabilities")
        assert capabilities is not None
        tour = capabilities.get("tour") or {}
        if not (tour.get("available") and tour.get("case_id") and tour.get("model_id") and tour.get("version")):
            fail("guided tour example is unavailable")
        if not (tour.get("explain_id") and tour.get("second_explain_id") and tour.get("second_plane")):
            fail("guided tour needs verified overlays on two planes")
        matched = capabilities.get("matched_comparison") or {}
        if not (matched.get("available") and matched.get("matched") and len(matched.get("experiment_ids") or []) == 2):
            fail("no verified matched comparison pair exists for the quick fixture")
        example = (capabilities.get("explanations") or {}).get("example")
        if not isinstance(example, dict) or not example.get("explain_id") or not example.get("case_id"):
            fail("no verified explanation example is available")
        sample = capabilities.get("sample_case")
        if not isinstance(sample, dict) or not sample.get("case_id"):
            fail("no public sample case is available")
        dataset_id = str(tour.get("dataset_id") or sample.get("dataset_id") or "")
        if not dataset_id.endswith("-quick"):
            fail(f"export must use the synthetic quick fixture, got dataset {dataset_id!r}")
        for label_name, obj in (("tour case", tour), ("example case", example), ("sample case", sample)):
            if not str(obj.get("case_id", "")).startswith(f"{dataset_id}:"):
                fail(f"{label_name} does not belong to {dataset_id}")

        # Select 2-3 cases in priority order: guided tour, example, home preview sample.
        case_ids: list[str] = []
        for cid in (tour["case_id"], example["case_id"], sample["case_id"]):
            if cid not in case_ids:
                case_ids.append(cid)
        if len(case_ids) < 2:
            fail("at least two distinct verified synthetic cases are required")
        case_ids = case_ids[:3]

        cases_res = get_json(client, f"/api/research-cases?dataset_id={quote(dataset_id, safe='')}&limit=200")
        assert cases_res is not None
        all_cases = {c["case_id"]: c for c in (cases_res.get("cases") or []) if isinstance(c, dict) and c.get("case_id")}
        for cid in case_ids:
            if cid not in all_cases:
                fail(f"required case {cid} is not in the public quick case list")
            if not all_cases[cid].get("synthetic") or not all_cases[cid].get("public_demo"):
                fail(f"case {cid} is not synthetic/public_demo")
        cases_asset = [all_cases[cid] for cid in case_ids]
        cases_path = writer.add("cases", "cases", cases_asset)

        # Raw and preprocessed slices for every available plane of every exported case.
        slices_content: dict[str, dict[str, dict[str, str]]] = {}
        for cid in case_ids:
            meta = all_cases[cid]
            planes = [p for p in (meta.get("planes_available") or []) if p in ("axial", "coronal", "sagittal")]
            if not planes:
                fail(f"case {cid} has no available planes")
            slices_content[cid] = {}
            for plane in planes:
                entry: dict[str, str] = {}
                for view in ("raw", "preprocessed"):
                    path = f"/api/research-cases/{quote(cid, safe='')}/slices?plane={quote(plane, safe='')}&view={view}"
                    data = get_json(client, path)
                    assert data is not None
                    validate_slices(data, case_id=cid, plane=plane, view=view, path=path)
                    entry[view] = writer.add(f"slices-{view}", f"{cid}-{plane}-{view}", data)
                slices_content[cid][plane] = entry

        # Required models: tour model and example model (deduplicated, quick dataset only).
        model_keys: list[tuple[str, str]] = []
        for m in ((tour["model_id"], tour["version"]), (example["model_id"], example["version"])):
            if m not in model_keys:
                model_keys.append(m)
        models_res = get_json(client, "/api/models")
        assert models_res is not None
        models_by_key = {(m.get("model_id"), m.get("version")): m for m in (models_res.get("models") or [])}
        models_asset: list[dict[str, Any]] = []
        for mid, ver in model_keys:
            info = models_by_key.get((mid, ver))
            if not info:
                fail(f"required model {mid} {ver} is not registered")
            if (info.get("dataset") or {}).get("id") != dataset_id:
                fail(f"model {mid} {ver} does not belong to {dataset_id}")
            if not info.get("has_explanations") or info.get("restricted"):
                fail(f"model {mid} {ver} has no public explanations")
            models_asset.append(info)
        models_path = writer.add("models", "models", {"models": models_asset})

        # Model inputs for all exported cases/planes, best effort but verified when present.
        model_inputs_content: dict[str, dict[str, dict[str, str]]] = {}
        for mid, ver in model_keys:
            mkey = f"{mid}@{ver}"
            model_inputs_content[mkey] = {}
            for cid in case_ids:
                planes = [p for p in (all_cases[cid].get("planes_available") or []) if p in ("axial", "coronal", "sagittal")]
                for plane in planes:
                    path = (
                        f"/api/models/{quote(mid, safe='')}/input?version={quote(ver, safe='')}"
                        f"&case_id={quote(cid, safe='')}&plane={quote(plane, safe='')}"
                    )
                    data = get_json(client, path, required=False, allow=(200, 404, 409))
                    if not data:
                        continue
                    try:
                        validate_slices(data, case_id=cid, plane=plane, view="model", path=path)
                    except ExportError:
                        continue
                    if data.get("model_id") != mid or data.get("version") != ver:
                        continue
                    model_inputs_content[mkey].setdefault(cid, {})[plane] = writer.add(
                        "model-inputs", f"{mkey}-{cid}-{plane}", data
                    )
        # Required tour model inputs for the tour's first and second planes.
        tour_key = f"{tour['model_id']}@{tour['version']}"
        for plane in (tour.get("plane"), tour.get("second_plane")):
            if not model_inputs_content.get(tour_key, {}).get(tour["case_id"], {}).get(plane):
                fail(f"tour model input is missing for case {tour['case_id']} plane {plane}")

        # Galleries, verified explanation inputs and overlays for exported cases only.
        explanations_content: dict[str, str] = {}
        explanation_inputs_content: dict[str, dict[str, str]] = {}
        overlays_content: dict[str, dict[str, str]] = {}
        kept_counts: dict[str, int] = {}
        total_entries = 0
        all_labels: set[str] = set()
        all_planes: set[str] = set()
        example_key = f"{example['model_id']}@{example['version']}"
        tour_kept: set[str] = set()
        example_kept: set[str] = set()

        for mid, ver in model_keys:
            mkey = f"{mid}@{ver}"
            gallery_path = f"/api/models/{quote(mid, safe='')}/explanations?version={quote(ver, safe='')}"
            gallery = get_json(client, gallery_path)
            assert gallery is not None
            if gallery.get("model_id") != mid or gallery.get("version") != ver:
                fail(f"explanation gallery identity mismatch for {mkey}")
            raw_entries = [e for e in (gallery.get("entries") or []) if isinstance(e, dict)]
            kept_entries: list[dict[str, Any]] = []
            explanation_inputs_content[mkey] = {}
            overlays_content[mkey] = {}
            for entry in sorted(raw_entries, key=lambda e: str(e.get("explain_id") or "")):
                cid = str(entry.get("case_id") or "")
                eid = str(entry.get("explain_id") or "")
                if cid not in case_ids or not eid:
                    continue
                if entry.get("verified") is not True or entry.get("overlay_available") is False:
                    continue
                required_eid = (mid, ver, eid) in {
                    (tour["model_id"], tour["version"], tour["explain_id"]),
                    (tour["model_id"], tour["version"], tour["second_explain_id"]),
                    (example["model_id"], example["version"], example["explain_id"]),
                }
                plane = str(entry.get("plane") or "")
                label = str(entry.get("label") or "")
                try:
                    overlay, inp = verify_overlay_pair(
                        client,
                        model_id=mid,
                        version=ver,
                        explain_id=eid,
                        case_id=cid,
                        plane=plane,
                        label=label,
                        path_prefix=f"explanation {eid}",
                    )
                except ExportError:
                    if required_eid:
                        raise
                    continue
                overlay_asset = writer.add("overlays", f"{mkey}-{eid}", overlay)
                input_asset = writer.add("explanation-inputs", f"{mkey}-{eid}", inp)
                overlays_content[mkey][eid] = overlay_asset
                explanation_inputs_content[mkey][eid] = input_asset
                kept_entries.append(entry)
                all_labels.add(label)
                all_planes.add(plane)
                if mkey == tour_key and eid in (tour["explain_id"], tour["second_explain_id"]):
                    tour_kept.add(eid)
                if mkey == example_key and eid == example["explain_id"]:
                    example_kept.add(eid)
            if not kept_entries:
                fail(f"no verified explanation assets were exported for {mkey}")
            required_for_model = set()
            if mkey == tour_key:
                required_for_model |= {tour["explain_id"], tour["second_explain_id"]}
            if mkey == example_key:
                required_for_model.add(example["explain_id"])
            missing_required = required_for_model - set(overlays_content[mkey].keys())
            if missing_required:
                fail(f"required verified explanations were not exported for {mkey}: {sorted(missing_required)}")
            filtered_gallery = dict(gallery)
            filtered_gallery["entries"] = kept_entries
            filtered_gallery["total"] = len(kept_entries)
            filtered_gallery["verified_total"] = len(kept_entries)
            filtered_gallery["gallery_total"] = len(kept_entries)
            filtered_gallery["unverified_total"] = 0
            filtered_gallery["available_labels"] = sorted({str(e.get("label")) for e in kept_entries if e.get("label")})
            filtered_gallery["available_planes"] = sorted({str(e.get("plane")) for e in kept_entries if e.get("plane")})
            filtered_gallery["available_cases"] = [
                {
                    "case_id": e.get("case_id"),
                    "exam_id": e.get("exam_id"),
                    "label": e.get("label"),
                    "outcome": e.get("outcome"),
                    "prob": e.get("prob"),
                    "threshold": e.get("threshold"),
                    "plane": e.get("plane"),
                    "explain_id": e.get("explain_id"),
                }
                for e in kept_entries
            ]
            explanations_content[mkey] = writer.add("explanations", mkey, filtered_gallery)
            kept_counts[mkey] = len(kept_entries)
            total_entries += len(kept_entries)

        # Matched comparison assets for the quick pair only.
        exp_ids = [str(x) for x in matched["experiment_ids"]]
        split = str(matched.get("split") or "test")
        primary_label = str(matched.get("primary_label") or "acl")
        ids_q = ",".join(quote(x, safe="") for x in exp_ids)
        plan = get_json(client, f"/api/comparison/plan?ids={ids_q}&split={quote(split, safe='')}")
        assert plan is not None
        if not plan.get("matched") or sorted(plan.get("experiment_ids") or []) != sorted(exp_ids):
            fail("comparison plan is not the verified matched pair")
        comparison = get_json(client, f"/api/comparison?ids={ids_q}&split={quote(split, safe='')}")
        assert comparison is not None
        rows = comparison.get("rows") or []
        if not comparison.get("aligned") or len(rows) != 2 or sorted(str(r.get("run_id")) for r in rows) != sorted(exp_ids):
            fail("comparison data does not contain the two aligned quick experiments")
        disagreement = get_json(
            client,
            f"/api/comparison/disagreement?ids={ids_q}&label={quote(primary_label, safe='')}&split={quote(split, safe='')}",
            required=False,
            allow=(200, 404, 409),
        )
        disagreement_path = None
        if disagreement is not None:
            ws_url = str(disagreement.get("workspace_url") or "")
            if ws_url and not any(quote(cid, safe="") in ws_url or cid in ws_url for cid in case_ids):
                disagreement["workspace_url"] = None
            disagreement_path = writer.add("comparison", "disagreement", disagreement)
        experiments_res = get_json(client, "/api/experiments?status=completed&limit=200")
        assert experiments_res is not None
        by_exp = {e.get("id"): e for e in (experiments_res.get("experiments") or []) if isinstance(e, dict)}
        experiments_asset = []
        for eid in exp_ids:
            if eid not in by_exp:
                fail(f"matched comparison experiment {eid} is missing from the experiments list")
            experiments_asset.append(by_exp[eid])
        plan_path = writer.add("comparison", "plan", plan)
        comparison_path = writer.add("comparison", "comparison", comparison)
        experiments_path = writer.add("comparison", "experiments", {"experiments": experiments_asset})

        # Anatomical reference and dataset metadata (public only).
        anatomy = get_json(client, "/api/anatomy")
        assert anatomy is not None
        # This read-only bundle ships the synthetic knee fixture as its only installed imaging.
        # Attach the exported synthetic cases to the structures whose model tags cover them so the
        # Anatomy Explorer can link directly to a simulated MRI case inside the static bundle.
        static_examples = [
            {
                "dataset_id": c.get("dataset_id"),
                "case_id": c.get("case_id"),
                "exam_id": c.get("exam_id"),
                "split": c.get("split"),
                "label": next(
                    (k for k, v in (c.get("labels") or {}).items() if int(v or 0) == 1),
                    None,
                )
                if isinstance(c.get("labels"), dict)
                else None,
                "synthetic": True,
            }
            for c in cases_asset[:2]
        ]
        imaging_label = next(
            (st.get("label") or "Research imaging available" for st in anatomy.get("coverage_statuses", []) if st.get("id") == "research_imaging"),
            "Research imaging available",
        )
        attached = 0
        for s in anatomy.get("structures") or []:
            if not isinstance(s, dict) or not (s.get("models") or []):
                continue
            s["example_cases"] = [dict(x) for x in static_examples]
            s["coverage"] = {
                "status": "research_imaging",
                "label": imaging_label,
                "summary": "Installed synthetic fixture only (synthetic MRNet-format knee MRI case export); no patient data — simulated MRI views are linked.",
            }
            attached += 1
        if isinstance(anatomy.get("stats"), dict):
            anatomy["stats"]["with_research_imaging"] = attached
        if not static_examples:
            fail("no exported synthetic cases were available for the anatomy example links")
        anatomy_path = writer.add("anatomy", "anatomy", anatomy)
        datasets_res = get_json(client, "/api/datasets")
        assert datasets_res is not None
        public_cards = [d for d in (datasets_res.get("datasets") or []) if isinstance(d, dict) and d.get("id") == dataset_id]
        if len(public_cards) != 1:
            fail(f"expected exactly one public quick dataset card, got {len(public_cards)}")
        dataset_card = dict(public_cards[0])
        if not dataset_card.get("synthetic") or not dataset_card.get("public_demo"):
            fail("dataset card is not marked synthetic/public_demo")
        datasets_path = writer.add("datasets", "datasets", {"datasets": [dataset_card]})

        # Health asset for the static shell.
        static_health = dict(health)
        static_health.update(
            {
                "mode": "education_static",
                "synthetic": True,
                "research_access": False,
                "research_access_configured": False,
                "datasets_available": 1,
                "experiments_completed": len(experiments_asset),
                "service": "orthoscope-education-static",
            }
        )
        health_path = writer.add("health", "health", static_health)

        # Capabilities are rewritten so every advertised action points at an exported asset.
        cap = json.loads(json.dumps(capabilities))
        cap["generated_at"] = generated_at
        cap["mode"] = "education_static"
        cap["public_demo"] = True
        cap["viewable_studies"] = len(case_ids)
        cap["series_viewer"] = True
        cap["supported_views"] = ["raw", "preprocessed", "model"]
        cap["datasets"] = {
            "public": [
                {
                    **{k: v for k, v in entry.items() if k != "total_exams"},
                    "total_exams": len(case_ids),
                }
                for entry in (cap.get("datasets") or {}).get("public", [])
                if isinstance(entry, dict) and entry.get("id") == dataset_id
            ]
        }
        cap["modalities"] = sorted({str(dataset_card.get("modality") or "")})
        cap["sample_case"] = sample
        cap["explorations"] = {
            **(cap.get("explorations") or {}),
            "sample_scan_label": (cap.get("explorations") or {}).get("sample_scan_label") or "Explore a simulated knee MRI",
            "sample_scan_url": f"/workspace?case={quote(sample['case_id'], safe='')}",
            "sample_scan_hint": (cap.get("explorations") or {}).get("sample_scan_hint") or "Move through slices and see what changes before a model reads them.",
            "compare_label": "See how the models compare",
            "compare_url": matched.get("url"),
            "lesson_url": STATIC_LESSON["url"],
            "learn_url": "/learn",
        }
        static_example = dict(example)
        cap["explanations"] = {
            **(cap.get("explanations") or {}),
            "available": True,
            "models": len(model_keys),
            "entries": total_entries,
            "verified_entries": total_entries,
            "labels": sorted(all_labels),
            "planes": sorted(all_planes),
            "example": static_example,
            "url": "/workspace?overlay=1",
            "note": "Educational edition: only verified overlays on the exact exported model inputs are included. Maps show model sensitivity (Grad-CAM), not an injury location.",
        }
        cap["tour"] = {
            **tour,
            "url": "/workspace?tour=1",
            "note": "Educational edition guided sample. Starts with a verified synthetic case; actions advance only after the real image updates.",
        }
        cap["matched_comparison"] = {
            **matched,
            "url": f"/compare?ids={','.join(exp_ids)}&reproduce=1",
            "disagreement_url": f"/compare?ids={','.join(exp_ids)}&reproduce=1#disagreement",
            "profile": "quick",
            "dataset_id": dataset_id,
            "dataset_version": (dataset_card.get("version") or matched.get("dataset_version")),
            "note": "Educational edition: one precomputed matched quick-profile pair. Synthetic fixture results test the software, not clinical performance.",
        }
        disagreement_ok = bool(disagreement and disagreement.get("found"))
        cap["disagreement_example"] = {
            "available": disagreement_ok,
            "experiment_ids": exp_ids,
            "label": primary_label,
            "url": f"/compare?ids={','.join(exp_ids)}&reproduce=1#disagreement" if disagreement_ok else None,
            "note": "Educational edition includes only the exported quick-profile pair.",
        }
        cap["lessons"] = {
            "available": True,
            "count": len(STATIC_LESSONS),
            "items": STATIC_LESSONS,
            "url": "/learn#mri_basics",
            "note": "Educational edition includes 12 interactive lessons across beginner, intermediate and advanced levels. Progress stays in this browser.",
        }
        cap["radiographs"] = {
            "available": False,
            "public_studies": 0,
            "public_demo": True,
            "note": "Radiograph viewing is not included in the static educational edition.",
        }
        cap["authentic_images"] = {
            "available": False,
            "cleared": 0,
            "note": "No authentic clinical images are included. All exported cases are computer-generated synthetic phantoms.",
        }
        capabilities_path = writer.add("capabilities", "capabilities", cap)

        comparison_content = {
            "experiment_ids": exp_ids,
            "plan": plan_path,
            "comparison": comparison_path,
            "disagreement": disagreement_path,
            "disagreement_label": primary_label if disagreement_path else None,
            "experiments": experiments_path,
        }
        writer.check_limits()
        size_report = {
            "schema": "orthoscope-education-size-report/1",
            "generated_at": generated_at,
            "total_files": len(writer.files),
            "total_bytes": writer.total_bytes(),
            "by_kind": dict(sorted(writer.by_kind.items())),
            "largest_file": max(writer.files, key=lambda f: f["bytes"]) if writer.files else None,
            "limits": {
                "max_single_bytes": MAX_SINGLE_BYTES,
                "max_total_bytes": MAX_TOTAL_BYTES,
                "freebuff_single_asset_bytes": FREEBUFF_SINGLE_ASSET_LIMIT,
                "freebuff_max_files": FREEBUFF_MAX_FILES,
            },
            "cases": len(case_ids),
            "models": len(model_keys),
            "verified_explanations": total_entries,
        }
        manifest = {
            "schema": SCHEMA,
            "manifest_version": MANIFEST_VERSION,
            "generated_at": generated_at,
            "profile": {
                "name": "orthoscope-education-static",
                "dataset_id": dataset_id,
                "dataset_name": dataset_card.get("name"),
                "synthetic": True,
                "public_demo": True,
                "source_config": "configs/synthetic_mrnet_quick.yaml",
                "cases": case_ids,
                "models": [f"{m}@{v}" for m, v in model_keys],
                "comparison_experiment_ids": exp_ids,
                "lesson": STATIC_LESSON["id"],
                "lessons": len(STATIC_LESSONS),
                "exported_cases": len(case_ids),
                "exported_models": len(model_keys),
                "verified_explanations": total_entries,
            },
            "provenance": {
                "generator": "scripts/export_education_demo.py",
                "dataset_config": "configs/synthetic_mrnet_quick.yaml",
                "data_origin": "computer-generated synthetic MRNet-format knee MRI phantom; no real patient images",
                "comparison_pair": exp_ids,
                "lesson": STATIC_LESSON,
                "lesson_ids": [item["id"] for item in STATIC_LESSONS],
                "case_count": len(case_ids),
            },
            "limitations": [
                "All exported cases are computer-generated synthetic phantoms, not real patient scans.",
                "Metrics and heatmaps describe synthetic data only and are not clinical evidence or external validation.",
                "A heatmap shows which image regions most influenced a model score for one label; it does not confirm an injury.",
                "This read-only educational edition has no accounts, feedback, analytics writes, uploads or diagnosis.",
                "Only three synthetic cases, two quick-profile models, one matched comparison and twelve interactive lessons are included.",
            ],
            "lesson": {
                "id": STATIC_LESSON["id"],
                "title": STATIC_LESSON["title"],
                "note": "One active exercise per lesson; progress is stored in this browser only.",
            },
            "lessons": STATIC_LESSONS,
            "files": sorted(writer.files, key=lambda f: f["path"]),
            "content": {
                "health": health_path,
                "capabilities": capabilities_path,
                "datasets": datasets_path,
                "models": models_path,
                "anatomy": anatomy_path,
                "cases": cases_path,
                "explanations": explanations_content,
                "comparison": comparison_content,
                "slices": slices_content,
                "model_inputs": model_inputs_content,
                "explanation_inputs": explanation_inputs_content,
                "overlays": overlays_content,
            },
            "size_report": size_report,
        }
        manifest_bytes = json.dumps(manifest, ensure_ascii=False, indent=2, sort_keys=False).encode("utf-8")
        if len(manifest_bytes) + writer.total_bytes() > MAX_TOTAL_BYTES:
            fail("bundle including manifest exceeds the total size limit")
        (staging / "manifest.json").write_bytes(manifest_bytes)
        (staging / "size-report.json").write_text(json.dumps(size_report, indent=2) + "\n", encoding="utf-8")
        if out_dir.exists():
            shutil.rmtree(out_dir)
        shutil.move(str(staging), str(out_dir))
        return {
            "out": str(out_dir),
            "cases": len(manifest["profile"]["cases"]),
            "models": manifest["profile"]["exported_models"],
            "verified_explanations": manifest["profile"]["verified_explanations"],
            "files": size_report["total_files"],
            "total_bytes": size_report["total_bytes"],
            "manifest_bytes": len(manifest_bytes),
            "comparison_experiment_ids": manifest["profile"]["comparison_experiment_ids"],
        }


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Export the verified static educational bundle (synthetic quick fixture only).")
    parser.add_argument("--out", type=Path, default=DEFAULT_OUT, help=f"output directory (default: {DEFAULT_OUT})")
    parser.add_argument("--force", action="store_true", help="overwrite an existing non-generated output directory")
    args = parser.parse_args(argv)
    try:
        summary = export_to(args.out, force=args.force)
    except ExportError as exc:
        print(f"education export failed: {exc}", file=sys.stderr)
        return 1
    print(json.dumps(summary, indent=2))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
