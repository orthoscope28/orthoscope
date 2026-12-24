"""Validate the public reference-image assets, metadata and anatomy counts."""
from __future__ import annotations

import json
from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parents[1]
PUBLIC = ROOT / "frontend" / "public"
DATA_PATH = ROOT / "frontend" / "lib" / "referenceImagesData.json"
ANATOMY_PATH = ROOT / "configs" / "anatomy.json"
ANATOMY_EDU_PATH = ROOT / "frontend" / "lib" / "anatomyEducation.json"
AVAILABILITY_PATH = ROOT / "configs" / "imaging_availability.json"


def load_data() -> dict:
    return json.loads(DATA_PATH.read_text(encoding="utf-8"))


def test_reference_metadata_licences_and_counts() -> None:
    data = load_data()
    images = data["images"]
    stacks = data["stacks"]
    xrays = [item for item in images if item["modality"] == "X-ray"]
    mris = [item for item in images if item["modality"] == "MRI"]

    assert data["schema"] == "orthoscope-reference-images/1"
    assert len(images) == 17
    assert len(xrays) == 15
    assert len(mris) == 2
    assert len(stacks) == 2

    cc0_xrays = [item for item in xrays if item["license"] == "CC0 1.0"]
    pd_xrays = [item for item in xrays if item["license"] == "Public domain (US medical imaging)"]
    assert len(cc0_xrays) == 13
    assert len(pd_xrays) == 2
    assert {item["region"] for item in pd_xrays} == {"Cervical spine"}
    assert {item["id"] for item in pd_xrays} == {"cervical-spine-ap", "cervical-spine-lateral"}
    for item in cc0_xrays:
        assert item["licenseUrl"] == "https://creativecommons.org/publicdomain/zero/1.0/"
        assert "Wikimedia Commons" in item["attribution"]
    for item in pd_xrays:
        assert item["licenseUrl"] == "https://creativecommons.org/publicdomain/mark/1.0/"
        assert "2018030210000886" in item["attribution"]
        assert "UC San Diego Health" in item["author"]
        assert "Wikimedia Commons" in item["attribution"]
    for item in mris:
        assert item["license"] == "CC BY-SA 4.0"
        assert item["licenseUrl"] == "https://creativecommons.org/licenses/by-sa/4.0/"
        assert "Wikimedia Commons" in item["attribution"]
    for stack in stacks:
        assert stack["license"] == "CC0 1.0"
        assert stack["sliceCount"] == 40
        assert len(stack["slices"]) == 40
        assert len(stack["sourceSliceNumbers"]) == 40
        assert stack["sourceSlicesTotal"] > stack["sliceCount"]

    for item in [*images, *stacks]:
        assert item["sourcePage"].startswith("https://commons.wikimedia.org/wiki/")
        assert item["author"]
        assert item["changes"]
        assert "not medically reviewed" in item["note"].lower()


def test_reference_assets_exist_and_match_metadata() -> None:
    data = load_data()
    referenced_files: set[Path] = set()

    for item in data["images"]:
        path = PUBLIC / item["file"].lstrip("/")
        assert path.is_file(), f"missing {path}"
        assert path.stat().st_size == item["bytes"], f"size mismatch {path}"
        with Image.open(path) as image:
            assert image.size == (item["width"], item["height"]), f"dimension mismatch {path}"
        referenced_files.add(path)

    for stack in data["stacks"]:
        for rel in stack["slices"]:
            path = PUBLIC / rel.lstrip("/")
            assert path.is_file(), f"missing {path}"
            with Image.open(path) as image:
                assert image.size == (stack["width"], stack["height"]), f"dimension mismatch {path}"
            referenced_files.add(path)

    licences = PUBLIC / "reference-images" / "licenses"
    for name in ("CC0-1.0.txt", "CC-BY-SA-4.0.txt"):
        path = licences / name
        assert path.is_file() and path.stat().st_size > 100
        referenced_files.add(path)

    actual_files = {path for path in (PUBLIC / "reference-images").rglob("*") if path.is_file()}
    assert actual_files == referenced_files
    assert len(actual_files) == 99
    assert sum(path.stat().st_size for path in actual_files) == 3_844_075


def test_reference_structure_mapping_and_region_counts() -> None:
    data = load_data()
    anatomy = json.loads(ANATOMY_PATH.read_text(encoding="utf-8"))
    availability = json.loads(AVAILABILITY_PATH.read_text(encoding="utf-8"))

    structure_ids = {item["id"] for item in anatomy["structures"]}
    assert len(structure_ids) == 54

    mapped: set[str] = set()
    for item in [*data["images"], *data["stacks"]]:
        unknown = set(item["structures"]) - structure_ids
        assert not unknown, f"unknown structure ids: {sorted(unknown)}"
        mapped.update(item["structures"])

    assert len(mapped) == 38

    education = json.loads(ANATOMY_EDU_PATH.read_text(encoding="utf-8"))["entries"]
    for structure_id in sorted(mapped):
        note = education[structure_id]["imaging_examples"].lower()
        assert "no viewable" not in note and "reference only" not in note, f"stale imaging note for viewable structure {structure_id}"

    regions = availability["regions"]
    assert len(regions) == 15
    available = [region for region in regions if region["available"]]
    reference_only = [region for region in regions if not region["available"]]
    assert len(available) == 14
    assert [region["name"] for region in reference_only] == ["Skull and jaw"]

    categories = {item["id"]: item for item in availability["categories"]}
    for category_id in ("real_ct", "real_mri", "xray", "simulated"):
        assert categories[category_id]["state"] == "available"
    assert categories["bone_model"]["state"] == "none_public"
