"""Validate the public reference-image, case and volume assets, metadata and counts.

Release-candidate content (OrthoScope 2.0): 42 reference images (33 X-ray, 6 MRI
slice, 3 CT slice), 2 sampled CT stacks, 19 documented cases (27 images), 13
annotated images (22 draft outlines, 92 draft landmark points) and 2 labeled
volumes (CT torso with 70 labels and 3D meshes, spine MRI with 10 labels).
Every number here must match frontend/lib/contentCounts.ts, which is the single
runtime source of truth for counts shown in the UI.
"""
from __future__ import annotations

import json
import re
from pathlib import Path

import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parents[1]
PUBLIC = ROOT / "frontend" / "public"
LIB = ROOT / "frontend" / "lib"
DATA_PATH = LIB / "referenceImagesData.json"
CASES_PATH = LIB / "casesData.json"
VOLUMES_PATH = LIB / "volumes.json"
ANATOMY_PATH = ROOT / "configs" / "anatomy.json"
ANATOMY_EDU_PATH = LIB / "anatomyEducation.json"
AVAILABILITY_PATH = ROOT / "configs" / "imaging_availability.json"
COUNTS_TS = LIB / "contentCounts.ts"

LICENSE_URLS = {
    "CC0 1.0": "https://creativecommons.org/publicdomain/zero/1.0/",
    "CC BY 4.0": "https://creativecommons.org/licenses/by/4.0/",
    "CC BY-SA 4.0": "https://creativecommons.org/licenses/by-sa/4.0/",
    "CC BY-SA 3.0": "https://creativecommons.org/licenses/by-sa/3.0/",
}


def load(path: Path) -> dict:
    return json.loads(path.read_text(encoding="utf-8"))


def test_reference_metadata_licences_and_counts() -> None:
    data = load(DATA_PATH)
    images = data["images"]
    stacks = data["stacks"]
    xrays = [item for item in images if item["modality"] == "X-ray"]
    mris = [item for item in images if item["modality"] == "MRI"]
    cts = [item for item in images if item["modality"] == "CT"]

    assert data["schema"] == "orthoscope-reference-images/1"
    assert len(images) == 42
    assert len(xrays) == 33
    assert len(mris) == 6
    assert len(cts) == 3
    assert len(stacks) == 2
    assert len({item["id"] for item in images}) == len(images)

    by_license: dict[str, list[dict]] = {}
    for item in images:
        by_license.setdefault(item["license"], []).append(item)
    assert {key: len(value) for key, value in by_license.items()} == {
        "CC0 1.0": 24,
        "CC BY-SA 4.0": 10,
        "CC BY-SA 3.0": 3,
        "Public domain (US medical imaging)": 2,
        "Public domain (US medical imaging, VRT permission)": 1,
        "Public domain": 1,
        "CC BY 4.0": 1,
    }
    for license_name, url in LICENSE_URLS.items():
        for item in by_license.get(license_name, []):
            assert item["licenseUrl"] == url, item["id"]
    # Public-domain US medical images come from UC San Diego Health via a VRT ticket.
    for key in ("Public domain (US medical imaging)", "Public domain (US medical imaging, VRT permission)"):
        for item in by_license[key]:
            assert item["licenseUrl"] == "https://creativecommons.org/publicdomain/mark/1.0/"
            assert "2018030210000886" in item["attribution"]
            assert "UC San Diego Health" in item["author"]
    for item in by_license["Public domain"]:
        assert item["licenseUrl"].startswith("https://commons.wikimedia.org/wiki/Commons:Licensing")
    for item in cts:
        assert item["license"] == "CC0 1.0"
    for item in mris:
        assert item["license"] in {"CC BY-SA 4.0", "CC BY-SA 3.0"}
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
        assert "not medically reviewed" in item["note"].lower(), item["id"]
        # Tracking parameters must never be shipped in source links.
        assert "utm_" not in item["sourcePage"] and "?" not in item.get("originalUrl", "")


def test_reference_assets_exist_and_match_metadata() -> None:
    data = load(DATA_PATH)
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

    for case_image in load(CASES_PATH)["images"]:
        path = PUBLIC / case_image["file"].lstrip("/")
        assert path.is_file(), f"missing {path}"
        referenced_files.add(path)

    licences = PUBLIC / "reference-images" / "licenses"
    for name in ("CC0-1.0.txt", "CC-BY-SA-4.0.txt"):
        path = licences / name
        assert path.is_file() and path.stat().st_size > 100
        referenced_files.add(path)

    actual_files = {path for path in (PUBLIC / "reference-images").rglob("*") if path.is_file()}
    assert actual_files == referenced_files
    assert len(actual_files) == 151
    assert sum(path.stat().st_size for path in actual_files) == 7_765_161


def test_licence_urls_match_licence_names() -> None:
    """Every shipped licence URL must be a Creative Commons deed or Commons licensing page."""
    from urllib.parse import urlparse

    data = load(DATA_PATH)
    cases = load(CASES_PATH)
    allowed = {
        "CC0 1.0": "https://creativecommons.org/publicdomain/zero/1.0/",
        "CC BY 4.0": "https://creativecommons.org/licenses/by/4.0/",
        "CC BY-SA 4.0": "https://creativecommons.org/licenses/by-sa/4.0/",
        "CC BY-SA 3.0": "https://creativecommons.org/licenses/by-sa/3.0/",
    }
    for item in [*data["images"], *cases["images"]]:
        assert urlparse(item["licenseUrl"]).netloc in {"creativecommons.org", "commons.wikimedia.org"}, item["id"]
        if item["license"] in allowed:
            assert item["licenseUrl"] == allowed[item["license"]], item["id"]


def test_case_metadata_and_assets() -> None:
    cases = load(CASES_PATH)
    assert cases["schema"] == "orthoscope-cases/1"
    assert len(cases["cases"]) == 19
    assert len(cases["images"]) == 27
    assert len({case["id"] for case in cases["cases"]}) == 19
    assert len({image["id"] for image in cases["images"]}) == 27

    images_by_id = {image["id"]: image for image in cases["images"]}
    used: set[str] = set()
    for case in cases["cases"]:
        assert case["title"] and case["summary"] and case["region"]
        assert len(case["findings"]) >= 1 and len(case["pointsToNotice"]) >= 1
        assert len(case["disclosure"]) > 30, case["id"]
        assert case["imageIds"], case["id"]
        for image_id in case["imageIds"]:
            assert image_id in images_by_id, f"{case['id']} -> {image_id}"
            assert images_by_id[image_id]["caseId"] == case["id"]
            used.add(image_id)
        for normal_id in case["normalImageIds"]:
            assert normal_id in {item["id"] for item in load(DATA_PATH)["images"]}, normal_id
    assert used == set(images_by_id)

    referenced: set[Path] = set()
    for image in cases["images"]:
        path = PUBLIC / image["file"].lstrip("/")
        assert path.is_file(), f"missing {path}"
        assert path.stat().st_size == image["bytes"], f"size mismatch {path}"
        with Image.open(path) as img:
            assert img.size == (image["width"], image["height"]), f"dimension mismatch {path}"
        referenced.add(path)
        assert image["sourcePage"].startswith("https://commons.wikimedia.org/wiki/")
        assert image["author"] and image["changes"]
        assert image["license"] in by_license_names(), image["license"]
        assert "not medically reviewed" in image["note"].lower(), image["id"]
    actual = {path for path in (PUBLIC / "reference-images" / "cases").rglob("*") if path.is_file()}
    assert actual == referenced
    assert len(actual) == 27


def by_license_names() -> set[str]:
    cases = load(CASES_PATH)
    return {image["license"] for image in cases["images"]}


def test_volumes_assets_metadata_and_labels() -> None:
    data = load(VOLUMES_PATH)
    assert data["schema"] == "orthoscope-volumes/1"
    assert "not medically reviewed" in data["reviewStatus"].lower()
    volumes = data["volumes"]
    assert len(volumes) == 2
    by_id = {volume["id"]: volume for volume in volumes}
    ct, mri = by_id["ct-torso"], by_id["mri-spine"]
    assert ct["modality"] == "CT" and mri["modality"] == "MRI"
    assert len(ct["structures"]) == 70
    assert len(mri["structures"]) == 10

    for volume in volumes:
        assert volume["license"] == "CC BY 4.0"
        assert volume["licenseUrl"] == "https://creativecommons.org/licenses/by/4.0/"
        assert "not checked by a clinician" in volume["review"].lower()
        assert volume["sourceUrl"].startswith("https://")
        dims = volume["dims"]
        voxels = dims[0] * dims[1] * dims[2]
        assert len(volume["spacingMm"]) == 3 and all(s > 0 for s in volume["spacingMm"])
        image_bytes = voxels * 2  # Int16
        label_bytes = voxels  # Uint8
        image_path = PUBLIC / volume["image"].lstrip("/")
        label_path = PUBLIC / volume["labels"].lstrip("/")
        assert image_path.stat().st_size == image_bytes, volume["id"]
        assert label_path.stat().st_size == label_bytes, volume["id"]
        ids = [s["id"] for s in volume["structures"]]
        assert ids == list(range(1, len(ids) + 1)), volume["id"]
        assert len({s["key"] for s in volume["structures"]}) == len(ids)
        assert len({s["name"] for s in volume["structures"]}) == len(ids)
        for structure in volume["structures"]:
            assert structure["voxels"] > 0 and structure["name"]
            assert re.fullmatch(r"#[0-9a-fA-F]{6}", structure["color"])
            if "sourceLabel" in structure:
                assert 1 <= structure["sourceLabel"] <= 255
        window = volume["window"]
        assert window["default"]["width"] > 0
        assert len(window["presets"]) >= 2
        low, high = volume["valueRange"]
        assert low < high

    # Derived 3D meshes: CT only, 12 surfaces, all keys refer to real labels.
    assert mri.get("meshes") is None
    assert ct["meshes"] == "/volumes/ct-torso-meshes.json"
    mesh_doc = load(PUBLIC / ct["meshes"].lstrip("/"))
    assert mesh_doc["version"] == 1 and mesh_doc["unit"] == "mm"
    meshes = mesh_doc["meshes"]
    assert len(meshes) == 12
    assert len(ct["meshLabels"]) == 12
    ct_ids = {str(s["id"]) for s in ct["structures"]}
    ct_keys = {s["key"] for s in ct["structures"]}
    assert set(meshes) <= ct_ids
    # Every requested surface must resolve to a real label in this volume.
    assert set(ct["meshKeys"]) <= ct_keys, sorted(set(ct["meshKeys"]) - ct_keys)
    assert set(meshes) == {str(i) for i in ct["meshLabels"]}
    expected_mesh_ids = {str(s["id"]) for s in ct["structures"] if s["key"] in ct["meshKeys"]}
    assert set(meshes) == expected_mesh_ids
    for mesh_id, mesh in meshes.items():
        positions, normals, indices = mesh["positions"], mesh["normals"], mesh["indices"]
        assert len(positions) == len(normals) and len(positions) % 3 == 0 and len(positions) > 0
        assert len(indices) % 3 == 0 and len(indices) > 0
        assert max(indices) < len(positions) // 3, mesh_id
        assert all(abs(v) < 10_000 for v in positions[:30])


def test_volume_labels_follow_the_official_totalsegmentator_map() -> None:
    """CT label keys and names must come from the official TotalSegmentator map, not hand-typed tables."""
    official = load(ROOT / "scripts" / "dev" / "totalsegmentator_total_map.json")
    assert official["class_map"] == "total"
    labels = official["labels"]
    assert len(labels) == 117
    ct = load(VOLUMES_PATH)["volumes"][0]
    by_source = {int(k): v for k, v in labels.items()}
    for structure in ct["structures"]:
        source = structure["sourceLabel"]
        assert by_source[source] == structure["key"], f"label {source}: {structure['key']} != {by_source[source]}"
        assert structure["name"]
    # Spot-check the labels that the first hand-typed table got wrong.
    names = {s["key"]: s["name"] for s in ct["structures"]}
    assert names["heart"] == "Heart"
    assert names["aorta"] == "Aorta"
    assert names["vertebrae_L3"] == "Vertebra L3"
    assert names["vertebrae_T12"] == "Vertebra T12"
    assert names["kidney_cyst_left"] == "Left kidney cyst"
    assert names["hip_right"] == "Right hip bone"
    assert names["rib_left_12"] == "Left rib 12"
    assert names["autochthon_left"] == "Left deep back muscles"
    assert not any(key.startswith("vertebra_L") or key.startswith("vertebra_C") for key in names)
    assert not any("C0" in s["name"] or "C-1" in s["name"] for s in ct["structures"])
    # The cervical labels of the official map are absent from this crop, so they must not appear.
    assert not any(labels[str(i)] in names for i in range(44, 51))
    # Orientation: data axes are RAS (x increases toward the patient's right).
    # Liver and right kidney sit on the patient's right (x > dx/2); spleen on the left.
    dx, dy, dz = ct["dims"]
    lab = np.fromfile(PUBLIC / ct["labels"].lstrip("/"), dtype=np.uint8).reshape(dx, dy, dz)
    for key, side in (("liver", "right"), ("kidney_right", "right"), ("spleen", "left"), ("kidney_left", "left")):
        sid = next(s["id"] for s in ct["structures"] if s["key"] == key)
        counts = (lab == sid).sum(axis=(1, 2))
        mean_x = float(counts @ np.arange(dx)) / float(counts.sum())
        assert (mean_x > dx / 2) if side == "right" else (mean_x < dx / 2), f"{key} mean x={mean_x:.1f} of {dx}"
    # The MRI volume uses the MRI label set (not the CT one) and never invents names.
    mri = load(VOLUMES_PATH)["volumes"][1]
    assert {s["key"] for s in mri["structures"]} == {
        "aorta", "autochthon_left", "autochthon_right", "brain", "esophagus",
        "intervertebral_discs", "liver", "lung_right", "spinal_cord", "vertebrae",
    }


def test_reference_structure_mapping_and_region_counts() -> None:
    data = load(DATA_PATH)
    anatomy = load(ANATOMY_PATH)
    availability = load(AVAILABILITY_PATH)
    education = load(ANATOMY_EDU_PATH)["entries"]

    structure_ids = {item["id"] for item in anatomy["structures"]}
    assert len(structure_ids) == 54

    mapped: set[str] = set()
    for item in [*data["images"], *data["stacks"]]:
        unknown = set(item["structures"]) - structure_ids
        assert not unknown, f"unknown structure ids: {sorted(unknown)}"
        assert item["structures"], item["id"]
        mapped.update(item["structures"])

    # Reference structures plus valid annotated registry ids after landmark additions.
    assert len(mapped) == 53

    annotations = load(LIB / "annotations.json")
    # Annotation registry ids either resolve to one of the 54 musculoskeletal registry entries
    # or are concept-only ids for structures outside that registry (heart, lungs, brain regions, etc.).
    concept_only_ids = {
        "aorta", "cerebral_cortex", "cerebral_white_matter", "diaphragm", "falx_cerebri", "frontal_lobe",
        "heart", "lateral_ventricle", "lungs", "occipital_lobe", "scalp", "thalamus", "trachea",
    }
    annotated_registry_ids: set[str] = set()
    for image in annotations["images"].values():
        for item in image["structures"]:
            rid = item["registryId"]
            assert rid and (rid in structure_ids or rid in concept_only_ids), f"unknown annotation registryId {rid}"
            if rid in structure_ids:
                annotated_registry_ids.add(rid)
    anchor = [item["registryId"] for item in annotations["images"]["cervical-spine-lateral"]["structures"]]
    assert "intervertebral_discs" in anchor and "cervical_spine" in anchor
    assert sum(1 for item in annotations["images"].values() for s in item["structures"] if s.get("kind") == "landmark") == 92
    assert sum(1 for item in annotations["images"].values() for s in item["structures"] if s.get("kind", "outline") != "landmark") == 22

    for structure_id in sorted(mapped | annotated_registry_ids):
        note = education[structure_id]["imaging_examples"].lower()
        assert "no viewable" not in note and "reference only" not in note, f"stale imaging note for viewable structure {structure_id}"

    regions = availability["regions"]
    assert len(regions) == 15
    assert [region["priority"] for region in regions] == list(range(1, 16))
    available = [region for region in regions if region["available"]]
    reference_only = [region for region in regions if not region["available"]]
    assert len(available) == 15
    assert reference_only == []
    for region in regions:
        unknown = set(region["structure_ids"]) - structure_ids
        assert not unknown, f"{region['id']}: {sorted(unknown)}"
        assert region["detail"]

    categories = {item["id"]: item for item in availability["categories"]}
    for category_id in ("real_ct", "real_mri", "xray", "three_d", "simulated"):
        assert categories[category_id]["state"] == "available"
    assert categories["reference_only"]["state"] == "reference"


def test_content_counts_module_is_derived_not_hard_coded() -> None:
    """contentCounts.ts must derive totals from data modules, not literal numbers."""
    source = COUNTS_TS.read_text(encoding="utf-8")
    for expression in (
        "referenceImages: REFERENCE_IMAGES.length",
        "regions: EXPLORE_REGIONS.length",
        "volumes: VOLUME_COUNT",
        "volumeLabels: VOLUME_LABEL_COUNT",
        "threeDModels: VOLUME_MESH_COUNT",
        "lessons: LESSON_CATALOG.length",
        "comparisons: COMPARE_PRESETS.length",
        "cases: CASES.length",
        "caseImages: CASE_IMAGE_COUNT",
        "externallyReviewedAnnotations: 0",
    ):
        assert expression in source, expression
