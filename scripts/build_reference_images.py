#!/usr/bin/env python3
"""Download and prepare the public reference images from Wikimedia Commons.

Outputs:
  frontend/public/reference-images/xrays/*.jpg   (CC0, resized)
  frontend/public/reference-images/mri/*.jpg     (CC BY-SA 4.0, unmodified copies)
  frontend/public/reference-images/stacks/<id>/slice-*.jpg
  frontend/public/reference-images/licenses/*.txt
  frontend/lib/referenceImagesData.json          (metadata used by the UI)

Every source file is checked against the Commons API license before download.
Only CC0 1.0, verified US medical-imaging public domain (with Wikimedia VRT
permission ticket 2018030210000886) and CC BY-SA 4.0 files are accepted.
Originals are cached under .run/downloads/reference/ (not tracked) so reruns
do not hit the network again.

Usage: .venv/bin/python scripts/build_reference_images.py
"""
from __future__ import annotations

import concurrent.futures
import io
import json
import re
import sys
import threading
import time
import urllib.error
import urllib.parse
import urllib.request
from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "frontend" / "public" / "reference-images"
CACHE = ROOT / ".run" / "downloads" / "reference"
DATA = ROOT / "frontend" / "lib" / "referenceImagesData.json"
UA = "OrthoScopeEducation/1.0 (https://orthoscope-education-y65uyy.freebuff.site; educational reference images)"
_throttle_lock = threading.Lock()
_last_request = 0.0
_backoff_until = 0.0
MIN_INTERVAL = 0.4
API = "https://commons.wikimedia.org/w/api.php"
ALLOWED_LICENSES = {"CC0", "CC BY-SA 4.0"}
CC0_URL = "https://creativecommons.org/publicdomain/zero/1.0/"
CC0_DEED = "https://creativecommons.org/publicdomain/zero/1.0/"
BYSA_URL = "https://creativecommons.org/licenses/by-sa/4.0/"
PDM_URL = "https://creativecommons.org/publicdomain/mark/1.0/"
PD_VRT_TICKET = "2018030210000886"
SLICE_COUNT = 40


def _wait_for_slot() -> None:
    global _last_request
    with _throttle_lock:
        now = time.monotonic()
        target = max(now, _backoff_until, _last_request + MIN_INTERVAL)
        if target > now:
            time.sleep(target - now)
        _last_request = time.monotonic()


def _request_bytes(url: str, timeout: int = 120, attempts: int = 7) -> bytes:
    global _backoff_until
    last_exc: Exception | None = None
    for attempt in range(attempts):
        _wait_for_slot()
        try:
            req = urllib.request.Request(url, headers={"User-Agent": UA, "Accept": "*/*"})
            with urllib.request.urlopen(req, timeout=timeout) as resp:
                return resp.read()
        except urllib.error.HTTPError as exc:
            last_exc = exc
            if exc.code not in (429, 500, 502, 503, 504) or attempt == attempts - 1:
                raise
            retry_after = exc.headers.get("Retry-After") if exc.headers else None
            try:
                delay = float(retry_after) if retry_after else 8.0 * (attempt + 1)
            except ValueError:
                delay = 8.0 * (attempt + 1)
            delay = min(max(delay, 5.0), 90.0)
            with _throttle_lock:
                _backoff_until = max(_backoff_until, time.monotonic() + delay)
            print(f"  rate limited (HTTP {exc.code}); waiting {delay:.0f}s before retry", file=sys.stderr)
        except Exception as exc:  # network timeout, reset, etc.
            last_exc = exc
            if attempt == attempts - 1:
                raise
            time.sleep(min(3.0 * (attempt + 1), 20.0))
    assert last_exc is not None
    raise last_exc


def api(params: dict[str, str]) -> dict:
    params = dict(params)
    params["format"] = "json"
    url = f"{API}?{urllib.parse.urlencode(params)}"
    return json.loads(_request_bytes(url, timeout=60).decode("utf-8"))


def source_page(title: str) -> str:
    return "https://commons.wikimedia.org/wiki/" + urllib.parse.quote(title.replace(" ", "_"), safe="")


def fetch_bytes(url: str, cache_name: str) -> bytes:
    CACHE.mkdir(parents=True, exist_ok=True)
    cached = CACHE / cache_name
    if cached.exists() and cached.stat().st_size > 0:
        return cached.read_bytes()
    data = _request_bytes(url)
    if not data:
        raise RuntimeError(f"Empty download: {url}")
    cached.write_bytes(data)
    return data


def plain(value: str) -> str:
    return re.sub(r"<[^>]+>", "", value or "").replace("\n", " ").strip()


def file_info(title: str) -> dict:
    data = api({"action": "query", "titles": title, "prop": "imageinfo", "iiprop": "url|size|mime|extmetadata"})
    pages = list(data["query"]["pages"].values())
    if not pages or "imageinfo" not in pages[0]:
        raise RuntimeError(f"Missing Commons file: {title}")
    ii = pages[0]["imageinfo"][0]
    em = ii.get("extmetadata", {})
    return {
        "title": pages[0]["title"],
        "url": ii["url"].split("?")[0],
        "width": int(ii["width"]),
        "height": int(ii["height"]),
        "bytes": int(ii["size"]),
        "license": plain(em.get("LicenseShortName", {}).get("value", "")),
        "license_url": plain(em.get("LicenseUrl", {}).get("value", "")),
        "copyrighted": plain(em.get("Copyrighted", {}).get("value", "")),
        "attribution_required": plain(em.get("AttributionRequired", {}).get("value", "")),
        "usage_terms": plain(em.get("UsageTerms", {}).get("value", "")),
        "artist": plain(em.get("Artist", {}).get("value", "")),
        "description": plain(em.get("ImageDescription", {}).get("value", "")),
        "credit": plain(em.get("Credit", {}).get("value", "")),
    }


def normalize_author(artist: str, title: str) -> str:
    if "Häggström" in artist:
        # The artist field sometimes carries a template footer ("Author info ...").
        return "Mikael Häggström, M.D." if "M.D." in artist else "Mikael Häggström"
    if "Ptrump16" in artist:
        return "Ptrump16"
    if "UC San Diego Health" in artist:
        return "Staff at the Department of Radiology, UC San Diego Health"
    return artist


# id, Commons title, output filename, region, title, subtitle, description, note, structures
XRAYS = [
    (
        "chest-pa", "File:Normal posteroanterior (PA) chest radiograph (X-ray).jpg", "chest-pa.jpg",
        "Chest", "Chest", "Posteroanterior (PA) view",
        "Normal posteroanterior chest radiograph. Source: taken after a collision during a football game; no acute chest injury is reported on the source page.",
        "Normal chest radiograph as described by the source. Not medically reviewed by OrthoScope.",
        ["ribs", "clavicle", "scapula", "shoulder_joint", "thoracic_spine"],
    ),
    (
        "shoulder-grashey", "File:Anteroposterior glenoid (Grashey view) X-ray of a normal shoulder.jpg", "shoulder-grashey.jpg",
        "Shoulder", "Shoulder", "Grashey view (AP glenoid)",
        "Right shoulder radiograph in the Grashey (AP glenoid) view. Source states no skeletal or soft-tissue abnormality on this view; source history is recurrent shoulder dislocation.",
        "The source reports no abnormality on this view, with a history of recurrent dislocation. Not medically reviewed by OrthoScope.",
        ["shoulder_joint", "scapula", "clavicle", "humerus"],
    ),
    (
        "shoulder-y", "File:Y-projection X-ray of a normal shoulder.jpg", "shoulder-y.jpg",
        "Shoulder", "Shoulder", "Y (scapular) view",
        "Right shoulder radiograph in a slightly skewed Y-projection. Source states no skeletal or soft-tissue abnormality on this view; source history is recurrent shoulder dislocation.",
        "The source reports no abnormality on this view, with a history of recurrent dislocation. Not medically reviewed by OrthoScope.",
        ["shoulder_joint", "scapula", "clavicle", "humerus"],
    ),
    (
        "elbow-ap", "File:X-ray of normal elbow by anteroposterior projection.jpg", "elbow-ap.jpg",
        "Elbow", "Elbow", "Anteroposterior (AP) view",
        "Left elbow radiograph, AP projection. Source reports normal anatomy and no injury.",
        "Normal elbow as described by the source. Not medically reviewed by OrthoScope.",
        ["elbow_joint", "humerus", "radius", "ulna"],
    ),
    (
        "elbow-lateral", "File:X-ray of normal elbow by lateral projection.jpg", "elbow-lateral.jpg",
        "Elbow", "Elbow", "Lateral view",
        "Left elbow radiograph, lateral projection. Source reports normal anatomy and no injury.",
        "Normal elbow as described by the source. Not medically reviewed by OrthoScope.",
        ["elbow_joint", "humerus", "radius", "ulna"],
    ),
    (
        "wrist-dorsoplantar", "File:X-ray of normal wrist by dorsoplantar projection (crop).jpg", "wrist-dorsoplantar.jpg",
        "Wrist", "Wrist", "Dorsoplantar (PA) view",
        "Left wrist radiograph, dorsoplantar projection. Source reports normal anatomy and no injury.",
        "Normal wrist as described by the source. Not medically reviewed by OrthoScope.",
        ["wrist", "radius", "ulna"],
    ),
    (
        "wrist-lateral", "File:X-ray of normal wrist by lateral projection (crop).jpg", "wrist-lateral.jpg",
        "Wrist", "Wrist", "Lateral view",
        "Left wrist radiograph, lateral projection. Source reports normal anatomy and no injury.",
        "Normal wrist as described by the source. Not medically reviewed by OrthoScope.",
        ["wrist", "radius", "ulna"],
    ),
    (
        "hand-dorsoplantar", "File:X-ray of normal hand by dorsoplantar projection.jpg", "hand-dorsoplantar.jpg",
        "Hand", "Hand", "Dorsoplantar (PA) view",
        "Left hand radiograph, dorsoplantar projection. Source reports normal anatomy and no injury.",
        "Normal hand as described by the source. Not medically reviewed by OrthoScope.",
        ["hand", "metacarpals", "hand_phalanges", "thumb"],
    ),
    (
        "knee-ap", "File:X-ray of a normal knee by anteroposterior projection.jpg", "knee-ap.jpg",
        "Knee", "Knee", "Anteroposterior (AP) view",
        "Right knee radiograph, AP projection. Source reports normal anatomy and no injuries.",
        "Normal knee as described by the source. Not medically reviewed by OrthoScope.",
        ["knee_joint", "femur", "tibia", "fibula"],
    ),
    (
        "knee-lateral", "File:X-ray of a normal knee by lateral projection.jpg", "knee-lateral.jpg",
        "Knee", "Knee", "Lateral view",
        "Right knee radiograph, lateral projection. Source reports no injuries and notes a minimal osteophyte at the superior rim of the patellofemoral joint.",
        "Source notes a minimal patellofemoral osteophyte. Not medically reviewed by OrthoScope.",
        ["knee_joint", "femur", "tibia", "fibula", "patella"],
    ),
    (
        "ankle-frontal", "File:X-ray of normal ankle - frontal.jpg", "ankle-frontal.jpg",
        "Ankle", "Ankle", "Frontal view",
        "Ankle radiograph, frontal projection. Source reports no injury; taken for pain after a sprain.",
        "No injury reported by the source. Not medically reviewed by OrthoScope.",
        ["ankle_joint", "tibia", "fibula", "talus"],
    ),
    (
        "ankle-lateral", "File:X-ray of normal ankle - lateral.jpg", "ankle-lateral.jpg",
        "Ankle", "Ankle", "Lateral view",
        "Ankle radiograph, lateral projection. Source reports no injury and notes the view is somewhat suboptimal (does not see straight through the ankle joint).",
        "Source notes a somewhat suboptimal lateral view. Not medically reviewed by OrthoScope.",
        ["ankle_joint", "tibia", "fibula", "talus"],
    ),
    (
        "foot-dorsoplantar", "File:X-ray of normal right foot by dorsoplantar projection.jpg", "foot-dorsoplantar.jpg",
        "Foot", "Foot", "Dorsoplantar (DP) view",
        "Right foot radiograph, dorsoplantar projection. Source describes normal anatomy.",
        "Normal foot as described by the source. Not medically reviewed by OrthoScope.",
        ["foot", "metatarsals", "toe_phalanges"],
    ),
    (
        "cervical-spine-ap", "File:X-ray of the cervical spine of a 20 year old male - anteroposterior.jpg", "cervical-spine-ap.jpg",
        "Cervical spine", "Cervical spine", "Anteroposterior (AP) view",
        "Normal cervical spine radiograph of a 20-year-old male, anteroposterior projection. Source: UC San Diego Health Department of Radiology via Bonepit, 14 March 2018.",
        "Public domain under US medical-imaging rules, with Wikimedia VRT permission ticket 2018030210000886. Source describes normal anatomy. Not medically reviewed by OrthoScope.",
        ["cervical_spine", "vertebral_column"],
        "public_domain",
    ),
    (
        "cervical-spine-lateral", "File:X-ray of the cervical spine of a 20 year old male - lateral.jpg", "cervical-spine-lateral.jpg",
        "Cervical spine", "Cervical spine", "Lateral view",
        "Normal cervical spine radiograph of a 20-year-old male, lateral projection. Source: UC San Diego Health Department of Radiology via Bonepit, 14 March 2018.",
        "Public domain under US medical-imaging rules, with Wikimedia VRT permission ticket 2018030210000886. Source describes normal anatomy. Not medically reviewed by OrthoScope.",
        ["cervical_spine", "vertebral_column"],
        "public_domain",
    ),
]

# CC BY-SA 4.0 files are copied byte-for-byte (no modification) to keep the licence simple.
MRIS = [
    (
        "knee-mri-pd-fs", "File:Knee MRI PD TSE FS Sagittal.jpg", "knee-pd-tse-fs-sagittal.jpg",
        "Knee", "Knee MRI", "Sagittal PD TSE FS",
        "Knee MRI, sagittal proton-density fat-suppressed (PD TSE FS) sequence. Source: Siemens MAGNETOM Aera 1.5T.",
        "Single reference slice, not a diagnostic stack and not linked to a model or diagnosis. Not medically reviewed by OrthoScope.",
        ["knee_joint", "femur", "tibia", "patella", "ligaments", "menisci", "cartilage", "tendons"],
    ),
    (
        "knee-mri-t1", "File:Knee MRI T1 TSE Sagittal.jpg", "knee-t1-tse-sagittal.jpg",
        "Knee", "Knee MRI", "Sagittal T1 TSE",
        "Knee MRI, sagittal T1-weighted (T1 TSE) sequence. Source: Siemens MAGNETOM Aera 1.5T.",
        "Single reference slice, not a diagnostic stack and not linked to a model or diagnosis. Not medically reviewed by OrthoScope.",
        ["knee_joint", "femur", "tibia", "patella", "ligaments", "menisci", "cartilage", "tendons"],
    ),
]

STACKS = [
    {
        "id": "chest-ct",
        "page": "Scrollable high-resolution computed tomography images of a normal thorax",
        "page_url": "https://commons.wikimedia.org/wiki/Scrollable_high-resolution_computed_tomography_images_of_a_normal_thorax",
        "title": "Chest CT",
        "subtitle": "Normal thorax, axial slice stack",
        "region": "Chest",
        "modality": "CT",
        "source_file": "High-resolution computed tomograph of a normal thorax, axial plane (n).jpg",
        "source_slices_total": 118,
        "pattern": r"File:(High-resolution computed tomograph of a normal thorax, axial plane \((\d+)\)\.jpg)",
        "thumbnail_name": "High-resolution computed tomograph of a normal thorax, axial plane ({n}).jpg",
        "author": "Mikael Häggström, M.D.",
        "license": "CC0 1.0",
        "license_url": CC0_URL,
        "description": (
            "Normal thorax CT in the axial plane. Source set: 118 axial slices; this gallery shows 40 evenly spaced slices "
            "from the top of the chest to the upper abdomen. Shoulders, lungs, heart and great vessels, thoracic spine, "
            "ribs, sternum and upper abdominal organs are shown. Source notes mild degenerative changes in the vertebral "
            "column and written informed consent."
        ),
        "note": "40-slice sample of a 118-slice public CT set. Not DICOM, no measurements, and not medically reviewed by OrthoScope.",
        "structures": ["thoracic_spine", "ribs", "sternum", "shoulder_joint", "scapula"],
        "out_width": 512,
        "crop": (0, 0, 1330, 1136),
        "crop_note": "right-side scanner overlay and localizer inset cropped",
    },
    {
        "id": "abdomen-pelvis-ct",
        "page": "Scrollable computed tomography images of a normal abdomen and pelvis",
        "page_url": "https://commons.wikimedia.org/wiki/Scrollable_computed_tomography_images_of_a_normal_abdomen_and_pelvis",
        "title": "Abdomen and pelvis CT",
        "subtitle": "Normal abdomen and pelvis, axial slice stack",
        "region": "Abdomen and pelvis",
        "modality": "CT",
        "source_file": "CT of a normal abdomen and pelvis, axial plane n.png",
        "source_slices_total": 320,
        "pattern": r"File:(CT of a normal abdomen and pelvis, axial plane (\d+)\.png)",
        "thumbnail_name": "CT of a normal abdomen and pelvis, axial plane {n}.png",
        "author": "Mikael Häggström, M.D.",
        "license": "CC0 1.0",
        "license_url": CC0_URL,
        "description": (
            "Normal contrast-enhanced CT of the abdomen and pelvis in the axial plane. Source set: 320 axial slices; this "
            "gallery shows 40 evenly spaced slices. The source page describes normal anatomy with no injuries after blunt "
            "upper-abdominal trauma during motocross. Lower slices include the hip joints and proximal femora."
        ),
        "note": "40-slice sample of a 320-slice public CT set. Not DICOM, no measurements, and not medically reviewed by OrthoScope.",
        "structures": ["lumbar_spine", "pelvis", "ilium", "ischium", "pubis", "sacrum", "hip_joint", "femur"],
        "out_width": 512,
        "crop": (0, 0, 540, 346),
        "crop_note": "coronal localizer inset cropped",
    },
]


def save_resized_jpeg(
    data: bytes,
    dest: Path,
    *,
    max_side: int | None = None,
    target_width: int | None = None,
    quality: int = 82,
    crop: tuple[int, int, int, int] | None = None,
) -> tuple[int, int]:
    dest.parent.mkdir(parents=True, exist_ok=True)
    with Image.open(io.BytesIO(data)) as im:
        im = im.convert("L")
        if crop is not None:
            im = im.crop(crop)
        w, h = im.size
        if target_width is not None and w != target_width:
            scale = target_width / w
            im = im.resize((target_width, max(1, round(h * scale))), Image.LANCZOS)
        elif max_side is not None:
            scale = min(1.0, max_side / max(w, h))
            if scale < 1.0:
                im = im.resize((max(1, round(w * scale)), max(1, round(h * scale))), Image.LANCZOS)
        im.save(dest, "JPEG", quality=quality, optimize=True, progressive=True)
        return im.size


def process_xray(spec: tuple) -> dict:
    rid, title, filename, region, name, subtitle, description, note, structures, *rest = spec
    mode = rest[0] if rest else "cc0"
    info = file_info(title)
    if mode == "public_domain":
        # Only the UC San Diego / Bonepit files verified with the Commons VRT ticket are accepted.
        if (
            info["license"] != "Public domain"
            or info["copyrighted"].lower() != "false"
            or info["attribution_required"].lower() != "false"
            or "UC San Diego Health" not in info["artist"]
            or "normal cervical spine" not in info["description"].lower()
        ):
            raise RuntimeError(f"Refusing X-ray without verified public-domain status {title}: {info}")
        license_name = "Public domain (US medical imaging)"
        license_url = PDM_URL
        attribution = f"{normalize_author(info['artist'], title)} (Wikimedia Commons; VRT ticket {PD_VRT_TICKET}), public domain"
    else:
        if info["license"] != "CC0":
            raise RuntimeError(f"Refusing X-ray without CC0 license {title}: {info['license']}")
        license_name = "CC0 1.0"
        license_url = CC0_URL
        attribution = f"{normalize_author(info['artist'], title)} (Wikimedia Commons), CC0 1.0"
    raw = fetch_bytes(info["url"], "xray-" + filename)
    dest = OUT / "xrays" / filename
    w, h = save_resized_jpeg(raw, dest, max_side=1100, quality=84)
    author = normalize_author(info["artist"], title)
    return {
        "id": rid,
        "title": name,
        "subtitle": subtitle,
        "region": region,
        "modality": "X-ray",
        "file": f"/reference-images/xrays/{filename}",
        "width": w,
        "height": h,
        "bytes": dest.stat().st_size,
        "sourcePage": source_page(title),
        "sourceFile": title.removeprefix("File:"),
        "originalUrl": info["url"],
        "author": author,
        "license": license_name,
        "licenseUrl": license_url,
        "attribution": attribution,
        "changes": "Resized to fit the web viewer, converted to grayscale JPEG and metadata removed.",
        "description": description,
        "note": note,
        "structures": structures,
    }


def process_mri(spec: tuple) -> dict:
    rid, title, filename, region, name, subtitle, description, note, structures = spec
    info = file_info(title)
    if info["license"] != "CC BY-SA 4.0":
        raise RuntimeError(f"Unexpected license for {title}: {info['license']}")
    raw = fetch_bytes(info["url"], "mri-" + filename)
    dest = OUT / "mri" / filename
    dest.parent.mkdir(parents=True, exist_ok=True)
    dest.write_bytes(raw)
    author = normalize_author(info["artist"], title)
    return {
        "id": rid,
        "title": name,
        "subtitle": subtitle,
        "region": region,
        "modality": "MRI",
        "file": f"/reference-images/mri/{filename}",
        "width": info["width"],
        "height": info["height"],
        "bytes": dest.stat().st_size,
        "sourcePage": source_page(title),
        "sourceFile": title.removeprefix("File:"),
        "originalUrl": info["url"],
        "author": author,
        "license": "CC BY-SA 4.0",
        "licenseUrl": BYSA_URL,
        "attribution": f"{author} (Wikimedia Commons), CC BY-SA 4.0",
        "changes": "Unmodified copy of the source file; the viewer scales it with CSS only.",
        "description": description,
        "note": note,
        "structures": structures,
    }


def slice_numbers(wikitext: str, pattern: str) -> list[tuple[int, str]]:
    seen: dict[int, str] = {}
    for m in re.finditer(pattern, wikitext):
        seen.setdefault(int(m.group(2)), m.group(1))
    return sorted(seen.items())


def process_stack(spec: dict) -> dict:
    parsed = api({"action": "parse", "page": spec["page"], "prop": "wikitext"})
    wikitext = parsed["parse"]["wikitext"]["*"]
    slices = slice_numbers(wikitext, spec["pattern"])
    if len(slices) != spec["source_slices_total"]:
        print(f"WARN {spec['id']}: found {len(slices)} slices, expected {spec['source_slices_total']}", file=sys.stderr)
    n = len(slices)
    picks: list[tuple[int, str]] = []
    used: set[int] = set()
    for i in range(SLICE_COUNT):
        idx = round(i * (n - 1) / (SLICE_COUNT - 1))
        while idx in used and idx < n - 1:
            idx += 1
        used.add(idx)
        picks.append(slices[idx])

    # Resolve upload URLs in batches through the API.
    urls: dict[int, str] = {}
    titles = ["File:" + name for _, name in picks]
    for start in range(0, len(titles), 20):
        chunk = titles[start:start + 20]
        info = api({"action": "query", "titles": "|".join(chunk), "prop": "imageinfo", "iiprop": "url|extmetadata"})
        for page in info["query"]["pages"].values():
            if "imageinfo" not in page:
                raise RuntimeError(f"Missing stack slice {page.get('title')}")
            ii = page["imageinfo"][0]
            lic = plain(ii.get("extmetadata", {}).get("LicenseShortName", {}).get("value", ""))
            if lic != "CC0":
                raise RuntimeError(f"Refusing unlicensed CT slice {page['title']}: {lic}")
            urls[int(re.search(r"(\d+)", page["title"]).group(1))] = ii["url"].split("?")[0]

    def one(item: tuple[int, tuple[int, str]]) -> tuple[int, str, int, int]:
        out_i, (num, name) = item
        raw = fetch_bytes(urls[num], f"slice-{spec['id']}-{num}")
        dest = OUT / "stacks" / spec["id"] / f"slice-{out_i + 1:02d}.jpg"
        w, h = save_resized_jpeg(raw, dest, target_width=spec["out_width"], quality=82, crop=spec.get("crop"))
        return out_i, f"/reference-images/stacks/{spec['id']}/slice-{out_i + 1:02d}.jpg", w, h

    results = [None] * SLICE_COUNT
    with concurrent.futures.ThreadPoolExecutor(max_workers=2) as pool:
        for out_i, path, w, h in pool.map(one, enumerate(picks)):
            results[out_i] = (path, w, h, picks[out_i][0], picks[out_i][1])
    assert all(results)
    widths = {r[1] for r in results}
    heights = {r[2] for r in results}
    # Slices can differ by 1 px after rounding; record the first slice dimensions.
    return {
        "id": spec["id"],
        "title": spec["title"],
        "subtitle": spec["subtitle"],
        "region": spec["region"],
        "modality": spec["modality"],
        "slices": [r[0] for r in results],
        "sliceCount": len(results),
        "width": results[0][1],
        "height": results[0][2],
        "sourcePage": spec["page_url"],
        "sourceFile": spec["source_file"],
        "sourceSlicesTotal": n,
        "sourceSliceNumbers": [r[3] for r in results],
        "sourceSliceFiles": [r[4] for r in results],
        "author": spec["author"],
        "license": "CC0 1.0",
        "licenseUrl": CC0_URL,
        "attribution": f"{spec['author']} (Wikimedia Commons), CC0 1.0",
        "changes": f"{SLICE_COUNT} evenly spaced axial slices; {spec['crop_note']}; resized to {spec['out_width']} px wide, converted to JPEG and metadata removed.",
        "description": spec["description"],
        "note": spec["note"],
        "structures": spec["structures"],
        "_widths": sorted(widths),
        "_heights": sorted(heights),
    }


def write_licenses() -> None:
    lic_dir = OUT / "licenses"
    lic_dir.mkdir(parents=True, exist_ok=True)
    try:
        raw = _request_bytes("https://creativecommons.org/publicdomain/zero/1.0/legalcode.txt", timeout=30)
        (lic_dir / "CC0-1.0.txt").write_text(raw.decode("utf-8", "replace"))
    except Exception as exc:  # pragma: no cover - network fallback
        print(f"WARN could not fetch CC0 legalcode: {exc}", file=sys.stderr)
        (lic_dir / "CC0-1.0.txt").write_text(
            "CC0 1.0 Universal (CC0 1.0) Public Domain Dedication\n"
            "Full text: https://creativecommons.org/publicdomain/zero/1.0/legalcode\n"
        )
    try:
        raw = _request_bytes("https://creativecommons.org/licenses/by-sa/4.0/legalcode.txt", timeout=30)
        (lic_dir / "CC-BY-SA-4.0.txt").write_text(raw.decode("utf-8", "replace"))
    except Exception as exc:  # pragma: no cover - network fallback
        print(f"WARN could not fetch CC BY-SA legalcode: {exc}", file=sys.stderr)
        (lic_dir / "CC-BY-SA-4.0.txt").write_text(
            "Creative Commons Attribution-ShareAlike 4.0 International\n"
            "Full text: https://creativecommons.org/licenses/by-sa/4.0/legalcode\n"
        )


def main() -> int:
    OUT.mkdir(parents=True, exist_ok=True)
    images = []
    for spec in XRAYS:
        item = process_xray(spec)
        images.append(item)
        print(f"xray {item['id']}: {item['width']}x{item['height']} {item['bytes']} B  {item['license']}")
    for spec in MRIS:
        item = process_mri(spec)
        images.append(item)
        print(f"mri  {item['id']}: {item['width']}x{item['height']} {item['bytes']} B  {item['license']}")
    stacks = []
    for spec in STACKS:
        item = process_stack(spec)
        print(
            f"ct   {item['id']}: {item['sliceCount']} slices {item['width']}x{item['height']} "
            f"width-set {item['_widths']} height-set {item['_heights']}"
        )
        stacks.append({k: v for k, v in item.items() if not k.startswith("_")})
    write_licenses()

    payload = {
        "schema": "orthoscope-reference-images/1",
        "generated": "2026-12-23",
        "note": (
            "Public normal-anatomy reference images from Wikimedia Commons. Separate from the simulated knee MRI "
            "model exercise. Not DICOM, no measurements, no model output or heatmaps, not for diagnosis, and not medically reviewed by OrthoScope."
        ),
        "stacks": stacks,
        "images": images,
    }
    DATA.write_text(json.dumps(payload, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    total = sum(p.stat().st_size for p in OUT.rglob("*") if p.is_file())
    print(f"images={len(images)} stacks={len(stacks)} total_bytes={total}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
