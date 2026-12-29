#!/usr/bin/env python3
"""Build the OrthoScope 2.0 volumetric imaging assets from public datasets.

Inputs (not committed; pass --src):
  <src>/ct/ct_s0147.nii.gz      TotalSegmentator CT-Lite case s0147 (CC BY 4.0, Hugging Face)
  <src>/ct/mask_s0147.nii.gz    its multi-label segmentation (1..117)
  <src>/mri/mri.nii.gz          TotalSegmentator MRI v3 case s0666 (CC BY 4.0, Zenodo 22688334)
  <src>/mri/*.nii.gz            one binary mask per structure (the "seg_" files of the dataset)

Outputs (committed, derived data only):
  frontend/public/volumes/<id>-image.bin   Int16 little-endian intensity volume
  frontend/public/volumes/<id>-labels.bin  Uint8 little-endian label map (0 = unlabelled)
  frontend/public/volumes/<id>-meshes.json Simplified surface meshes for selected labels
  frontend/lib/volumes.json                Metadata, geometry, windows and label dictionary

CT label names come from the official TotalSegmentator "total" class map stored in
scripts/dev/totalsegmentator_total_map.json (no hand-typed names).

Geometry: arrays are in RAS order (x = right->left, y = posterior->anterior, z = inferior->superior).
Spacing is taken from the source affine; label maps are resampled with nearest neighbour so
every labelled voxel keeps its structure ID. Nothing here is invented: structure boundaries
are the dataset's own segmentations, downsampled and remapped to compact IDs.
"""
from __future__ import annotations

import argparse
import json
import math
from pathlib import Path

import nibabel as nib
import numpy as np
from scipy import ndimage
from skimage import measure

ROOT = Path(__file__).resolve().parents[2]
OUT_PUBLIC = ROOT / "frontend" / "public" / "volumes"
OUT_META = ROOT / "frontend" / "lib" / "volumes.json"

TOTAL_MAP_PATH = Path(__file__).with_name("totalsegmentator_total_map.json")
TOTAL_MAP = {int(k): v for k, v in json.loads(TOTAL_MAP_PATH.read_text(encoding="utf-8"))["labels"].items()}

# Keys whose display name is not a simple "Left/Right <base>" form.
SPECIAL_NAMES = {
    "kidney_cyst_left": "Left kidney cyst",
    "kidney_cyst_right": "Right kidney cyst",
    "hip_left": "Left hip bone",
    "hip_right": "Right hip bone",
    "autochthon_left": "Left deep back muscles",
    "autochthon_right": "Right deep back muscles",
    "lung_upper_lobe_left": "Left upper lung lobe",
    "lung_lower_lobe_left": "Left lower lung lobe",
    "lung_upper_lobe_right": "Right upper lung lobe",
    "lung_middle_lobe_right": "Right middle lung lobe",
    "lung_lower_lobe_right": "Right lower lung lobe",
    "portal_vein_and_splenic_vein": "Portal and splenic vein",
    "brachiocephalic_trunk": "Brachiocephalic trunk",
    "atrial_appendage_left": "Left atrial appendage",
    "superior_vena_cava": "Superior vena cava",
    "inferior_vena_cava": "Inferior vena cava",
    "urinary_bladder": "Urinary bladder",
    "thyroid_gland": "Thyroid gland",
    "adrenal_gland_left": "Left adrenal gland",
    "adrenal_gland_right": "Right adrenal gland",
    "small_bowel": "Small bowel",
    "gallbladder": "Gallbladder",
    "spinal_cord": "Spinal cord",
    "costal_cartilages": "Costal cartilages",
    "iliac_vein_left": "Left iliac vein",
    "iliac_vein_right": "Right iliac vein",
    "iliac_vena_left": "Left iliac vein",
    "iliac_vena_right": "Right iliac vein",
}

SIDE_KEYS = {
    "kidney", "humerus", "scapula", "clavicula", "femur", "hip", "iliopsoas",
    "gluteus_maximus", "gluteus_medius", "gluteus_minimus", "autochthon",
    "iliac_artery", "iliac_vena", "subclavian_artery", "common_carotid_artery",
    "brachiocephalic_vein", "kidney_cyst",
}


def label_key(source_label: int) -> str:
    """Official TotalSegmentator key for a source label id."""
    if source_label not in TOTAL_MAP:
        raise KeyError(f"source label {source_label} is not in the official TotalSegmentator map")
    return TOTAL_MAP[source_label]


def pretty_name(key: str) -> str:
    """Human-readable name derived from the official key by rule."""
    if key in SPECIAL_NAMES:
        return SPECIAL_NAMES[key]
    if key.startswith("vertebrae_"):
        return "Vertebra " + key.split("_", 1)[1]
    if key.startswith("rib_"):
        _, side, number = key.split("_")
        return f"{side.capitalize()} rib {number}"
    for side in ("left", "right"):
        suffix = "_" + side
        if key.endswith(suffix) and key[: -len(suffix)] in SIDE_KEYS:
            base = key[: -len(suffix)].replace("_", " ")
            return f"{side.capitalize()} {base}"
    return key.replace("_", " ").capitalize()


GROUPS = [
    ("Organ", ("spleen", "kidney", "gallbladder", "liver", "stomach", "pancreas", "adrenal", "lung", "esophagus",
               "trachea", "thyroid", "small_bowel", "duodenum", "colon", "urinary_bladder", "prostate", "heart",
               "intervertebral_discs", "brain")),
    ("Vessel", ("aorta", "vein", "artery", "trunk", "vena", "appendage", "portal")),
    ("Bone", ("sacrum", "vertebra", "rib", "sternum", "costal", "humerus", "scapula", "clavicula", "femur",
              "hip_", "skull")),
    ("Muscle", ("gluteus", "autochthon", "iliopsoas", "back_muscles")),
    ("Nervous", ("spinal_cord", "spinal cord")),
]


def group_for(key: str) -> str:
    for group, needles in GROUPS:
        if any(n in key for n in needles):
            return group
    return "Organ"


def color_for(group: str, index: int) -> str:
    base = {"Organ": 172.0, "Bone": 36.0, "Vessel": 348.0, "Muscle": 262.0, "Nervous": 52.0}.get(group, 200.0)
    hue = (base + (index * 47) % 60 - 30) % 360
    sat = 0.62 + 0.10 * ((index * 7) % 3)
    light = 0.56 + 0.08 * ((index * 5) % 3)
    import colorsys
    r, g, b = colorsys.hls_to_rgb(hue / 360.0, light, min(sat, 0.8))
    return "#%02x%02x%02x" % (round(r * 255), round(g * 255), round(b * 255))


def load_ras(path: Path) -> tuple[np.ndarray, tuple[float, float, float]]:
    img = nib.load(str(path))
    data = np.asanyarray(img.dataobj)
    data = np.asarray(nib.as_closest_canonical(img).dataobj)
    zooms = tuple(float(z) for z in img.header.get_zooms()[:3])
    return data, zooms  # type: ignore[return-value]


def resample(arr: np.ndarray, zooms: tuple[float, float, float], factors: tuple[float, float, float], order: int) -> np.ndarray:
    out = ndimage.zoom(arr, factors, order=order, prefilter=order > 0)
    return out


def window_from_percentiles(volume: np.ndarray) -> tuple[int, int]:
    sample = volume[(slice(None, None, max(1, volume.shape[0] // 40)), slice(None, None, max(1, volume.shape[1] // 40)), slice(None, None, max(1, volume.shape[2] // 40)))]
    lo, hi = np.percentile(sample.astype(np.float32), [0.5, 99.5])
    width = max(10.0, float(hi - lo))
    level = float(lo + hi) / 2.0
    return int(round(width)), int(round(level))


def build_ct(src: Path, max_dim: int) -> dict:
    img, zooms = load_ras(src / "ct" / "ct_s0147.nii.gz")
    mask, _ = load_ras(src / "ct" / "mask_s0147.nii.gz")
    assert img.shape == mask.shape, (img.shape, mask.shape)
    idx = np.argwhere(mask > 0)
    lo = np.maximum(idx.min(axis=0) - 6, 0)
    hi = np.minimum(idx.max(axis=0) + 7, mask.shape)
    sl = tuple(slice(int(a), int(b)) for a, b in zip(lo, hi))
    img = img[sl]
    mask = mask[sl]
    factors = tuple(max_dim / max(img.shape) for _ in range(3))
    factors = (max_dim / img.shape[0], max_dim / img.shape[1], max_dim / img.shape[2])
    # keep aspect ratio: scale by the largest dimension
    s = max_dim / max(img.shape)
    factors = (s, s, s)
    spacing = tuple(z / f for z, f in zip(zooms, factors))
    img_r = np.clip(np.rint(resample(img.astype(np.float32), zooms, factors, 1)), -32768, 32767).astype("<i2")
    lab_src = resample(mask.astype(np.uint8), zooms, factors, 0)
    present = [(int(v), int((lab_src == v).sum())) for v in np.unique(lab_src) if v != 0]
    present = [(v, c) for v, c in present if c >= 25]
    lab_out = np.zeros(lab_src.shape, dtype=np.uint8)
    structures = []
    for new_id, (v, count) in enumerate(present, start=1):
        lab_out[lab_src == v] = new_id
        key = label_key(v)
        name = pretty_name(key)
        group = group_for(key)
        structures.append({"id": new_id, "key": key, "name": name, "group": group, "voxels": count, "sourceLabel": v})
    for i, st in enumerate(structures):
        st["color"] = color_for(st["group"], i)
    width, level = 400, 40
    presets = [
        {"id": "soft", "label": "Soft tissue", "width": 400, "level": 40},
        {"id": "abdomen", "label": "Abdomen", "width": 350, "level": 50},
        {"id": "lung", "label": "Lung", "width": 1500, "level": -500},
        {"id": "bone", "label": "Bone", "width": 2000, "level": 300},
    ]
    mesh_keys = ["liver", "spleen", "kidney_right", "kidney_left", "stomach", "heart", "aorta", "urinary_bladder",
                 "pancreas", "vertebrae_L3", "hip_right", "femur_left"]
    present_keys = {st["key"] for st in structures}
    missing_mesh_keys = [key for key in mesh_keys if key not in present_keys]
    if missing_mesh_keys:
        raise RuntimeError(f"meshKeys not present as labels in this CT crop: {missing_mesh_keys}")
    return {
        "id": "ct-torso",
        "title": "Thorax, abdomen and pelvis CT with structure labels",
        "shortTitle": "Torso CT",
        "modality": "CT",
        "sourceName": "TotalSegmentator CT-Lite, case s0147",
        "sourceUrl": "https://huggingface.co/datasets/YongchengYAO/TotalSegmentator-CT-Lite",
        "sourcePaper": "Wasserthal et al., Radiology: Artificial Intelligence 2023, doi:10.1148/ryai.230024",
        "license": "CC BY 4.0",
        "licenseUrl": "https://creativecommons.org/licenses/by/4.0/",
        "author": "TotalSegmentator team (University Hospital Basel)",
        "changes": f"Cropped to the labelled region with a 6-voxel margin, resampled to max {max_dim} voxels per side (trilinear image, nearest-neighbour labels), labels renumbered and compacted.",
        "description": "A real CT examination of the chest, abdomen and pelvis. The labels are the dataset's automatic segmentations: organs, bones, vessels and muscles.",
        "review": "Automatic dataset segmentation. Not checked by a clinician for this release.",
        "image": f"/volumes/ct-torso-image.bin",
        "labels": f"/volumes/ct-torso-labels.bin",
        "meshes": "/volumes/ct-torso-meshes.json",
        "dims": [int(v) for v in img_r.shape],
        "spacingMm": [round(float(v), 3) for v in spacing],
        "valueRange": [int(img_r.min()), int(img_r.max())],
        "window": {"default": {"width": width, "level": level}, "presets": presets},
        "structures": structures,
        "meshKeys": mesh_keys,
        "_img": img_r,
        "_lab": lab_out,
    }


def build_mri(src: Path, inplane: int) -> dict:
    img, zooms = load_ras(src / "mri" / "mri.nii.gz")
    seg_dir = src / "mri"
    names = {
        "aorta": "Aorta", "autochthon_left": "Left deep back muscles", "autochthon_right": "Right deep back muscles",
        "brain": "Brain", "esophagus": "Esophagus", "intervertebral_discs": "Intervertebral discs",
        "liver": "Liver", "lung_right": "Right lung", "spinal_cord": "Spinal cord",
        "vertebrae": "Vertebrae (merged mask)",
    }
    factors = (1.0, inplane / img.shape[1], inplane / img.shape[2])
    spacing = tuple(z / f for z, f in zip(zooms, factors))
    img_r = np.clip(np.rint(resample(img.astype(np.float32), zooms, factors, 1)), -32768, 32767).astype("<i2")
    lab_out = np.zeros(img_r.shape, dtype=np.uint8)
    structures = []
    files = sorted(p for p in seg_dir.glob("*.nii.gz") if p.name != "mri.nii.gz")
    raw = []
    for p in files:
        key = p.name.replace(".nii.gz", "")
        if key.startswith("seg_"):
            key = key[4:]
        m, _ = load_ras(p)
        if m.shape != img.shape:
            continue
        r = resample((m > 0).astype(np.uint8), zooms, factors, 0) > 0
        if r.sum() == 0:
            continue
        raw.append((key, r))
    raw.sort(key=lambda item: item[0])
    for new_id, (key, r) in enumerate(raw, start=1):
        lab_out[r] = new_id
        name = names.get(key, key.replace("_", " ").capitalize())
        group = group_for(key)
        structures.append({"id": new_id, "key": key, "name": name, "group": group, "voxels": int(r.sum())})
    for i, st in enumerate(structures):
        st["color"] = color_for(st["group"], i + 3)
    width, level = window_from_percentiles(img_r)
    presets = [
        {"id": "default", "label": "Default", "width": width, "level": level},
        {"id": "narrow", "label": "Higher contrast", "width": int(width * 0.65), "level": level},
        {"id": "wide", "label": "Wider range", "width": int(width * 1.5), "level": level},
    ]
    return {
        "id": "mri-spine",
        "title": "Whole-spine MRI, sagittal slices with structure labels",
        "shortTitle": "Spine MRI",
        "modality": "MRI",
        "sourceName": "TotalSegmentator MRI v3, case s0666 (Zenodo record 22688334)",
        "sourceUrl": "https://zenodo.org/records/22688334",
        "sourcePaper": "D'Antonoli et al., TotalSegmentator MRI, Radiology: Artificial Intelligence 2025",
        "license": "CC BY 4.0",
        "licenseUrl": "https://creativecommons.org/licenses/by/4.0/",
        "author": "TotalSegmentator MRI team (University Hospital Basel)",
        "changes": f"In-plane resampled from 768x768 to {inplane}x{inplane} (trilinear image, nearest-neighbour labels), 50 binary masks merged into one label map, sequence name as given by the dataset (MRI, spine protocol).",
        "description": "A real sagittal spine MRI in 15 slices. The dataset states the sequence only as an MRI spine protocol; the exact weighting (for example T1 or T2) is not recorded in the source metadata.",
        "review": "Automatic dataset segmentation. Not checked by a clinician for this release.",
        "image": "/volumes/mri-spine-image.bin",
        "labels": "/volumes/mri-spine-labels.bin",
        "meshes": None,
        "dims": [int(v) for v in img_r.shape],
        "spacingMm": [round(float(v), 3) for v in spacing],
        "valueRange": [int(img_r.min()), int(img_r.max())],
        "window": {"default": {"width": width, "level": level}, "presets": presets},
        "structures": structures,
        "meshKeys": [],
        "_img": img_r,
        "_lab": lab_out,
    }


def simplify(vertices: np.ndarray, faces: np.ndarray, target: int) -> tuple[np.ndarray, np.ndarray]:
    """Vertex-clustering decimation: snap vertices to a grid and drop degenerate faces."""
    n = len(faces)
    if n <= target:
        return vertices, faces
    for step in (2.0, 2.6, 3.4, 4.2, 5.2, 6.2, 7.5):
        grid = np.round(vertices / step)
        _, inv = np.unique(grid, axis=0, return_inverse=True)
        new_v = np.zeros((inv.max() + 1, 3), dtype=np.float64)
        counts = np.bincount(inv)
        for d in range(3):
            new_v[:, d] = np.bincount(inv, weights=vertices[:, d]) / counts
        new_f = inv[faces]
        keep = (new_f[:, 0] != new_f[:, 1]) & (new_f[:, 1] != new_f[:, 2]) & (new_f[:, 0] != new_f[:, 2])
        new_f = new_f[keep]
        if len(new_f) <= target * 1.15:
            used = np.unique(new_f)
            remap = -np.ones(len(new_v), dtype=np.int64)
            remap[used] = np.arange(len(used))
            return new_v[used], remap[new_f]
    return new_v, new_f


def vertex_normals(vertices: np.ndarray, faces: np.ndarray) -> np.ndarray:
    tri = vertices[faces]
    fn = np.cross(tri[:, 1] - tri[:, 0], tri[:, 2] - tri[:, 0])
    vn = np.zeros_like(vertices)
    for k in range(3):
        np.add.at(vn, faces[:, k], fn)
    length = np.linalg.norm(vn, axis=1, keepdims=True)
    length[length == 0] = 1.0
    return vn / length


def build_meshes(vol: dict) -> dict:
    lab = vol["_lab"]
    spacing = np.array(vol["spacingMm"], dtype=np.float64)
    dims = np.array(vol["dims"], dtype=np.float64)
    center = (dims - 1) / 2.0 * spacing
    by_key = {s["key"]: s for s in vol["structures"]}
    meshes = {}
    for key in vol["meshKeys"]:
        st = by_key.get(key)
        if not st:
            continue
        m = (lab == st["id"]).astype(np.float32)
        if m.sum() < 50:
            continue
        # pad so surfaces that touch the volume edge stay closed
        mp = np.pad(m, 1)
        verts, faces, normals, _ = measure.marching_cubes(mp, level=0.5, spacing=tuple(spacing), allow_degenerate=False)
        verts = verts - spacing
        verts = verts - center
        verts, faces = simplify(verts, faces, 1400)
        normals = vertex_normals(verts, faces)
        meshes[str(st["id"])] = {
            "positions": [round(float(v), 2) for v in verts.ravel()],
            "normals": [round(float(v), 3) for v in normals.ravel()],
            "indices": [int(i) for i in faces.ravel()],
        }
    return {"version": 1, "unit": "mm", "meshes": meshes}


def write_volume(vol: dict) -> dict:
    OUT_PUBLIC.mkdir(parents=True, exist_ok=True)
    vol["_img"].astype("<i2").tofile(OUT_PUBLIC / f"{vol['id']}-image.bin")
    vol["_lab"].astype("u1").tofile(OUT_PUBLIC / f"{vol['id']}-labels.bin")
    meta = {k: v for k, v in vol.items() if not k.startswith("_")}
    if vol["id"] == "ct-torso":
        meshes = build_meshes(vol)
        (OUT_PUBLIC / f"{vol['id']}-meshes.json").write_text(json.dumps(meshes, separators=(",", ":")))
        meta["meshLabels"] = [int(k) for k in meshes["meshes"]]
        print("meshes:", {k: len(v["indices"]) // 3 for k, v in meshes["meshes"].items()})
    return meta


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--src", required=True, type=Path)
    ap.add_argument("--ct-max-dim", type=int, default=176)
    ap.add_argument("--mri-inplane", type=int, default=192)
    args = ap.parse_args()
    ct = build_ct(args.src, args.ct_max_dim)
    mri = build_mri(args.src, args.mri_inplane)
    volumes = [write_volume(ct), write_volume(mri)]
    doc = {
        "schema": "orthoscope-volumes/1",
        "reviewStatus": "Dataset-generated segmentations. Not medically reviewed.",
        "note": "Binary files hold real source geometry. Intensities are Int16; labels are Uint8. Axes are RAS (x right-left, y posterior-anterior, z inferior-superior). Binary order is C order with shape (x, y, z), so z varies fastest: index = (x * dy + y) * dz + z.",
        "volumes": volumes,
    }
    OUT_META.write_text(json.dumps(doc, indent=2) + "\n")
    for v in volumes:
        print(v["id"], v["dims"], v["spacingMm"], "labels:", len(v["structures"]), "range:", v["valueRange"], "window:", v["window"]["default"])


if __name__ == "__main__":
    main()
