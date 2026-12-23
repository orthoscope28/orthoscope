"""Guards for the separate read-only Slice atlas layer and its owner-preview build switch."""
from __future__ import annotations

import importlib.util
import json
import shutil
from pathlib import Path

import pytest

ROOT = Path(__file__).resolve().parents[1]


def _load_verify_atlas():
    spec = importlib.util.spec_from_file_location("verify_atlas", ROOT / "scripts" / "verify_atlas.py")
    assert spec and spec.loader
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


va = _load_verify_atlas()

# The atlas display packs are private derivatives with unresolved rights and are not
# shipped in the source archive or clean checkouts. Tests that need them skip there;
# the public-output guard below and the static-build guard still run everywhere.
packs_dir = ROOT / "atlas" / "packs"
requires_packs = pytest.mark.skipif(
    not (packs_dir.is_dir() and any(packs_dir.glob("*.gz"))),
    reason="private atlas display packs are not present in this checkout",
)


@requires_packs
def test_manifest_and_packs_verify_with_separate_counts():
    info = va.verify_manifest()
    assert info["counts"] == {"ct_volumes": 2, "bone_models": 5}
    assert info["preview_entries"] == ["thorax", "lumbar", "index", "middle", "ring", "little", "foot"]
    assert info["public_approved"] == []
    assert info["total_pack_bytes"] > 0
    entries = {e["id"]: e for e in info["entries"]}
    assert all(e["public_display"] == "private" for e in entries.values())
    assert all(e["preview_allowed"] is True for e in entries.values())
    assert all(e["review"]["state"] == "unreviewed" for e in entries.values())
    for e in entries.values():
        if e["license"]["status"] == "unresolved":
            assert "not approved" in e["license"]["summary"].lower()
        else:
            assert e["license"]["evidence_files"] or e["license"].get("evidence_url")
    # No over-mapping: foot is a foot study, fingers are phalanges, ankle and thumb are absent.
    assert "ankle_joint" not in entries["foot"]["structures"]
    assert set(entries["foot"]["structures"]) <= {"foot", "metatarsals", "toe_phalanges"}
    for fid in ("index", "middle", "ring", "little"):
        assert entries[fid]["structures"] == ["hand_phalanges"]
    all_mapped = {sid for e in entries.values() for sid in e["structures"]}
    assert "thumb" not in all_mapped
    assert "ankle_joint" not in all_mapped
    # One chest scan counts once even though it maps several bones.
    assert len(entries["thorax"]["structures"]) >= 2
    assert "wear" not in " ".join(e["id"] for e in entries.values())


@requires_packs
def test_counts_note_and_processing_are_disclosed():
    info = va.verify_manifest()
    manifest = info["manifest"]
    assert "one ct volume" in manifest["counts_note"].lower() or "counts as one" in manifest["counts_note"].lower()
    assert "no hu" in manifest["processing"]["ct"].lower() or "8-bit" in manifest["processing"]["ct"]
    assert "8-bit" in manifest["processing"]["ct"]
    assert "measurement" in manifest["processing"]["mesh"].lower()
    assert all(e["pack_bytes"] > 0 and len(e["pack_sha256"]) == 64 for e in info["entries"])


@requires_packs
def test_preview_manifest_exposes_only_preview_entries():
    info = va.verify_manifest()
    preview = info["preview_manifest"]
    assert preview["scope"] == "owner-preview"
    assert preview["counts"] == info["counts"]
    assert [e["id"] for e in preview["entries"]] == info["preview_entries"]
    assert va._normalize_public_display("unknown") == "private"
    assert va._normalize_public_display(None) == "private"
    assert va._normalize_public_display("approved_public") == "approved_public"


@requires_packs
def test_stage_preview_copies_only_verified_files(tmp_path):
    staged = tmp_path / "staged"
    result = va.stage_preview(staged)
    assert result["entries"] == ["thorax", "lumbar", "index", "middle", "ring", "little", "foot"]
    served = json.loads((staged / "manifest.json").read_text(encoding="utf-8"))
    assert [e["id"] for e in served["entries"]] == result["entries"]
    assert (staged / "packs" / "thorax.gz").is_file()
    assert (staged / "licenses" / "APACHE-2.0.txt").is_file()
    assert not list(staged.glob("*.nii*"))
    assert not list(staged.glob("*.stl"))


@requires_packs
def test_preview_output_check(tmp_path):
    staged = tmp_path / "staged"
    va.stage_preview(staged)
    out = tmp_path / "out"
    shutil.copytree(staged, out / "atlas-data")
    (out / "atlas").mkdir()
    (out / "atlas" / "index.html").write_text("<html>atlas</html>", encoding="utf-8")
    report = va.check_preview_output(out, staged)
    assert report["atlas_enabled"] is True
    assert report["counts"] == {"ct_volumes": 2, "bone_models": 5}

    # A missing pack fails.
    (out / "atlas-data" / "packs" / "foot.gz").unlink()
    with pytest.raises(va.AtlasError):
        va.check_preview_output(out)
    shutil.copy2(staged / "packs" / "foot.gz", out / "atlas-data" / "packs" / "foot.gz")

    # An unlisted pack fails.
    (out / "atlas-data" / "packs" / "extra.gz").write_bytes(b"not-approved")
    with pytest.raises(va.AtlasError):
        va.check_preview_output(out)
    (out / "atlas-data" / "packs" / "extra.gz").unlink()

    # A tampered pack fails (checksum mismatch, not just size).
    pack = out / "atlas-data" / "packs" / "index.gz"
    original = pack.read_bytes()
    tampered = bytearray(original)
    tampered[-1] ^= 0xFF
    pack.write_bytes(bytes(tampered))
    with pytest.raises(va.AtlasError):
        va.check_preview_output(out)
    pack.write_bytes(original)
    assert va.check_preview_output(out)["atlas_enabled"] is True


@requires_packs
def test_corrupt_pack_and_stray_original_fail_closed(tmp_path):
    atlas_copy = tmp_path / "atlas"
    shutil.copytree(ROOT / "atlas", atlas_copy)
    manifest_path = atlas_copy / "manifest.json"
    assert va.verify_manifest(manifest_path, atlas_copy)["counts"]["ct_volumes"] == 2

    pack = atlas_copy / "packs" / "lumbar.gz"
    raw = bytearray(pack.read_bytes())
    raw[len(raw) // 2] ^= 0x01
    pack.write_bytes(bytes(raw))
    with pytest.raises(va.AtlasError):
        va.verify_manifest(manifest_path, atlas_copy)

    # Restore the pack, then add an original-format mesh/scan file: must fail.
    shutil.copy2(ROOT / "atlas" / "packs" / "lumbar.gz", atlas_copy / "packs" / "lumbar.gz")
    (atlas_copy / "extra.stl").write_bytes(b"solid fake")
    with pytest.raises(va.AtlasError):
        va.verify_manifest(manifest_path, atlas_copy)


@requires_packs
def test_public_output_clean_requires_no_atlas_copy_in_bundles(tmp_path):
    info = va.verify_manifest()
    entry = info["entries"][0]

    out = tmp_path / "public"
    (out / "_next" / "static").mkdir(parents=True)
    (out / "index.html").write_text("<html><body>Explore a knee MRI, one slice at a time. Not an anatomical atlas.</body></html>", encoding="utf-8")
    # Generic wording in the separate body-map disclaimer and a plain property identifier are allowed.
    (out / "_next" / "static" / "app.js").write_text('const x = { atlas: [] }; const note = "not an anatomical atlas"; export {};', encoding="utf-8")
    report = va.assert_public_output_clean(out)
    assert report == {"atlas_enabled": False, "atlas_routes": 0, "atlas_assets": 0, "private_pack_bytes": "absent"}

    out_js = tmp_path / "js-copy"
    (out_js / "_next" / "static").mkdir(parents=True)
    (out_js / "index.html").write_text("<html>home</html>", encoding="utf-8")
    (out_js / "_next" / "static" / "app.js").write_text('const url = "/atlas-data/manifest.json"; export {};', encoding="utf-8")
    with pytest.raises(va.AtlasError, match="atlas copy"):
        va.assert_public_output_clean(out_js)

    out_copy = tmp_path / "js-hero"
    (out_copy / "_next" / "static").mkdir(parents=True)
    (out_copy / "index.html").write_text("<html>home</html>", encoding="utf-8")
    (out_copy / "_next" / "static" / "app.js").write_text('const cta = "Open the Slice atlas"; export {};', encoding="utf-8")
    with pytest.raises(va.AtlasError, match="atlas copy"):
        va.assert_public_output_clean(out_copy)

    out_meta = tmp_path / "meta"
    out_meta.mkdir()
    (out_meta / "index.html").write_text('<html><head><meta name="keywords" content="MRI,slice atlas"></head><body>home</body></html>', encoding="utf-8")
    with pytest.raises(va.AtlasError, match="references"):
        va.assert_public_output_clean(out_meta)


@requires_packs
def test_public_output_rejects_atlas_route_link_and_pack_bytes(tmp_path):
    info = va.verify_manifest()
    entry = info["entries"][0]

    out1 = tmp_path / "linked"
    out1.mkdir()
    (out1 / "index.html").write_text('<a href="/atlas/?study=thorax">atlas</a>', encoding="utf-8")
    with pytest.raises(va.AtlasError, match="references"):
        va.assert_public_output_clean(out1)

    out2 = tmp_path / "route-dir"
    out2.mkdir()
    (out2 / "index.html").write_text("<html>home</html>", encoding="utf-8")
    (out2 / "atlas").mkdir()
    (out2 / "atlas" / "index.html").write_text("<html>atlas</html>", encoding="utf-8")
    with pytest.raises(va.AtlasError, match="atlas route"):
        va.assert_public_output_clean(out2)

    out3 = tmp_path / "data-dir"
    out3.mkdir()
    (out3 / "index.html").write_text("<html>home</html>", encoding="utf-8")
    (out3 / "atlas-data").mkdir()
    with pytest.raises(va.AtlasError, match="atlas-data"):
        va.assert_public_output_clean(out3)

    out4 = tmp_path / "pack-copy"
    (out4 / "assets").mkdir(parents=True)
    (out4 / "index.html").write_text("<html>home</html>", encoding="utf-8")
    shutil.copy2(ROOT / "atlas" / "packs" / f"{entry['id']}.gz", out4 / "assets" / "blob.bin")
    with pytest.raises(va.AtlasError, match="atlas pack"):
        va.assert_public_output_clean(out4)

    out5 = tmp_path / "checksum"
    out5.mkdir()
    (out5 / "index.html").write_text("<html>home</html>", encoding="utf-8")
    (out5 / "data.json").write_text(json.dumps({"sha": entry["pack_sha256"]}), encoding="utf-8")
    with pytest.raises(va.AtlasError, match="checksum"):
        va.assert_public_output_clean(out5)


def test_static_build_script_keeps_atlas_off_by_default():
    spec = importlib.util.spec_from_file_location("build_static_education", ROOT / "scripts" / "build_static_education.py")
    assert spec and spec.loader
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    assert "atlas" not in module.KEEP_APP_ENTRIES
    assert "/atlas/" not in module.EXPECTED_ROUTES
    # The CLI flag exists, is off unless passed, and the environment switch is explicit.
    src = (ROOT / "scripts" / "build_static_education.py").read_text(encoding="utf-8")
    assert "--atlas-preview" in src
    assert "action=\"store_true\"" in src
    assert 'ORTHOSCOPE_ATLAS_PREVIEW") == "1"' in src
    assert "atlas_preview = bool(args.atlas_preview or os.environ.get(\"ORTHOSCOPE_ATLAS_PREVIEW\") == \"1\")" in src
