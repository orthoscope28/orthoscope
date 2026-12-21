"""Synthetic MRNet-format knee MRI development fixture.

The generator writes computer-generated phantoms in the official MRNet layout
so that the full software stack (loader, preprocessing, training, evaluation,
explainability, API and viewer) can be tested without access to restricted
patient data.

IMPORTANT: these volumes are not patient images and carry no scientific
evidence about real knee MRI or clinical performance. Signal patterns are
planted deliberately so that models have something learnable; they must never
be reported as real research findings.

Usage::

    python -m research.data.synthetic --output data/synthetic/mrnet_synthetic_v1
"""
from __future__ import annotations

import argparse
import csv
import shutil
import sys
from pathlib import Path

import numpy as np

from research.config import DATA_DIR, LABELS, PLANES
from research.utils import utc_now, write_json

GENERATOR_VERSION = "1.0.0"


# ---------------------------------------------------------------------------
# Primitive drawing helpers (normalised coordinates in [-1, 1])
# ---------------------------------------------------------------------------

def _grid(size: int):
    lin = np.linspace(-1.0, 1.0, size, dtype=np.float32)
    yy, xx = np.meshgrid(lin, lin, indexing="ij")
    return xx, yy


def _ellipse(xx, yy, cx, cy, rx, ry, soft=0.05):
    d = 1.0 - np.sqrt(((xx - cx) / max(rx, 1e-4)) ** 2 + ((yy - cy) / max(ry, 1e-4)) ** 2)
    return np.clip(d / soft, 0.0, 1.0).astype(np.float32)


def _band(xx, yy, cx, cy, angle_deg, length, width):
    a = np.deg2rad(angle_deg)
    ca, sa = np.float32(np.cos(a)), np.float32(np.sin(a))
    u = (xx - cx) * ca + (yy - cy) * sa
    v = -(xx - cx) * sa + (yy - cy) * ca
    return np.exp(-0.5 * ((u / length) ** 2 + (v / width) ** 2)).astype(np.float32)


def _soft_tissue(img, xx, yy, cx, cy, rx, ry):
    env = _ellipse(xx, yy, cx, cy, rx, ry, 0.05)
    img = img * (1.0 - env) + env * (0.26 + 0.05 * (1.0 - np.abs(xx)))
    rim = np.clip(env - _ellipse(xx, yy, cx, cy, rx * 0.90, ry * 0.90, 0.05), 0.0, 1.0)
    return img + rim * 0.24


def _bone(img, xx, yy, cx, cy, rx, ry, marrow=0.72, weight=1.0):
    if weight < 0.03:
        return img
    out = _ellipse(xx, yy, cx, cy, rx, ry, 0.05) * weight
    inn = _ellipse(xx, yy, cx, cy, rx * 0.84, ry * 0.82, 0.05) * weight
    img = img * (1.0 - out) + marrow * out
    cortex = np.clip(out - inn, 0.0, 1.0)
    return img * (1.0 - cortex) + 0.07 * cortex


def _distractors(img, xx, yy, distractors):
    for d in distractors:
        img = img + d["amp"] * _band(xx, yy, d["cx"], d["cy"], d["angle"], d["length"], d["width"])
    return img


# ---------------------------------------------------------------------------
# Plane renderers
# ---------------------------------------------------------------------------

def _render_sagittal(xx, yy, t, p):
    img = np.full(xx.shape, 0.045, np.float32)
    img = _soft_tissue(img, xx, yy, 0.0, 0.02, 0.86, 0.97)
    w = 0.78 + 0.32 * np.sin(np.pi * t)
    img = _bone(img, xx, yy, -0.04, -0.42, 0.30 * w, 0.28, 0.72)
    img = _bone(img, xx, yy, -0.03, -0.10, 0.34 * w, 0.17, 0.72)
    img = _bone(img, xx, yy, 0.02, 0.40, 0.36 * w, 0.16, 0.70)
    img = _bone(img, xx, yy, 0.02, 0.63, 0.22 * w, 0.30, 0.68)
    pat = float(np.exp(-0.5 * ((t - 0.84) / 0.12) ** 2))
    if pat > 0.05:
        img = _bone(img, xx, yy, 0.52, -0.02, 0.085, 0.135, 0.70, weight=pat)
    js = _band(xx, yy, 0.0, 0.165, 0.0, 0.38, 0.024) * 0.75
    img = img * (1.0 - js) + 0.10 * js
    men_prof = float(
        np.clip(np.exp(-0.5 * ((t - 0.26) / 0.085) ** 2) + np.exp(-0.5 * ((t - 0.76) / 0.085) ** 2), 0.0, 1.0)
    )
    if men_prof > 0.05:
        for mx, my, ang in [(-0.24, 0.175, 20.0), (0.27, 0.185, -20.0)]:
            blob = _ellipse(xx, yy, mx, my, 0.085, 0.055, 0.06) * men_prof
            img = img * (1.0 - blob) + 0.10 * blob
            if p["meniscus"]:
                tear = _band(xx, yy, mx, my, ang, 0.055, 0.013) * men_prof
                img = img * (1.0 - tear) + 0.88 * tear
    notch = float(np.exp(-0.5 * ((t - 0.50) / 0.09) ** 2))
    if notch > 0.03:
        if p["acl"]:
            gap = _band(xx, yy, 0.045, 0.095, 62.0, 0.05, 0.045) * notch
            img = img * (1.0 - gap) + 0.90 * gap
        else:
            lig = 0.55 * _band(xx, yy, 0.02, 0.06, 62.0, 0.09, 0.032) * notch
            img = img * (1.0 - lig) + 0.20 * lig
    if p["effusion"]:
        ep = float(np.exp(-0.5 * ((t - 0.46) / 0.22) ** 2))
        eff = _ellipse(xx, yy, 0.28, -0.10, 0.10, 0.19, 0.08) * ep
        img = img * (1.0 - eff) + 0.86 * eff
        ed = _ellipse(xx, yy, 0.13, -0.20, 0.11, 0.085, 0.15) * ep
        img = img + 0.20 * ed
    return _distractors(img, xx, yy, p["distractors"])


def _render_coronal(xx, yy, t, p):
    img = np.full(xx.shape, 0.045, np.float32)
    img = _soft_tissue(img, xx, yy, 0.0, 0.0, 0.80, 0.95)
    w = 0.84 + 0.26 * np.sin(np.pi * t)
    img = _bone(img, xx, yy, -0.24, -0.13, 0.19 * w, 0.26, 0.72)
    img = _bone(img, xx, yy, 0.24, -0.13, 0.19 * w, 0.26, 0.72)
    img = _bone(img, xx, yy, 0.0, -0.56, 0.17 * w, 0.30, 0.70)
    img = _bone(img, xx, yy, 0.0, 0.43, 0.33 * w, 0.16, 0.70)
    img = _bone(img, xx, yy, 0.0, 0.68, 0.20 * w, 0.30, 0.68)
    js = _band(xx, yy, 0.0, 0.20, 0.0, 0.45, 0.022) * 0.8
    img = img * (1.0 - js) + 0.10 * js
    men_prof = float(np.exp(-0.5 * ((t - 0.5) / 0.20) ** 2))
    if men_prof > 0.05:
        for mx, ang in [(-0.345, 90.0), (0.345, 90.0)]:
            blob = _ellipse(xx, yy, mx, 0.20, 0.05, 0.075, 0.07) * men_prof
            img = img * (1.0 - blob) + 0.10 * blob
            if p["meniscus"]:
                tear = _band(xx, yy, mx, 0.20, ang, 0.05, 0.012) * men_prof
                img = img * (1.0 - tear) + 0.88 * tear
    notch = float(np.exp(-0.5 * ((t - 0.5) / 0.085) ** 2))
    if notch > 0.03:
        if p["acl"]:
            gap = _band(xx, yy, 0.0, -0.03, 100.0, 0.055, 0.045) * notch
            img = img * (1.0 - gap) + 0.90 * gap
        else:
            lig = 0.55 * _band(xx, yy, 0.0, 0.0, 100.0, 0.10, 0.03) * notch
            img = img * (1.0 - lig) + 0.20 * lig
    if p["effusion"]:
        ep = float(np.exp(-0.5 * ((t - 0.45) / 0.22) ** 2))
        eff = np.clip(
            _ellipse(xx, yy, 0.36, -0.31, 0.10, 0.16, 0.08) + _ellipse(xx, yy, -0.37, -0.30, 0.07, 0.12, 0.08),
            0.0,
            1.0,
        ) * ep
        img = img * (1.0 - eff) + 0.86 * eff
        ed = _ellipse(xx, yy, -0.24, -0.11, 0.09, 0.09, 0.15) * ep
        img = img + 0.20 * ed
    return _distractors(img, xx, yy, p["distractors"])


def _render_axial(xx, yy, t, p):
    img = np.full(xx.shape, 0.045, np.float32)
    img = _soft_tissue(img, xx, yy, 0.0, 0.0, 0.74, 0.80)
    w = 0.82 + 0.28 * np.sin(np.pi * t)
    img = _bone(img, xx, yy, -0.25, 0.05, 0.20 * w, 0.25, 0.72)
    img = _bone(img, xx, yy, 0.25, 0.05, 0.20 * w, 0.25, 0.72)
    pat = float(np.exp(-0.5 * ((t - 0.33) / 0.16) ** 2))
    if pat > 0.05:
        img = _bone(img, xx, yy, 0.0, -0.47, 0.20, 0.10, 0.70, weight=pat)
    men_prof = float(np.exp(-0.5 * ((t - 0.58) / 0.13) ** 2))
    if men_prof > 0.05:
        for mx, ang in [(-0.25, 35.0), (0.25, -35.0)]:
            blob = _ellipse(xx, yy, mx, 0.305, 0.10, 0.05, 0.08) * men_prof
            img = img * (1.0 - blob) + 0.10 * blob
            if p["meniscus"]:
                tear = _band(xx, yy, mx, 0.305, ang, 0.045, 0.013) * men_prof
                img = img * (1.0 - tear) + 0.88 * tear
    notch = float(np.exp(-0.5 * ((t - 0.46) / 0.10) ** 2))
    if notch > 0.03:
        if p["acl"]:
            gap = _ellipse(xx, yy, 0.0, 0.0, 0.075, 0.06, 0.09) * notch
            img = img * (1.0 - gap) + 0.90 * gap
        else:
            lig = 0.55 * _ellipse(xx, yy, 0.0, -0.01, 0.05, 0.035, 0.10) * notch
            img = img * (1.0 - lig) + 0.20 * lig
    if p["effusion"]:
        ep = float(np.exp(-0.5 * ((t - 0.45) / 0.24) ** 2))
        eff = np.clip(
            _ellipse(xx, yy, 0.36, -0.20, 0.11, 0.10, 0.09) + _ellipse(xx, yy, -0.36, -0.20, 0.10, 0.09, 0.09),
            0.0,
            1.0,
        ) * ep
        img = img * (1.0 - eff) + 0.86 * eff
        ed = _ellipse(xx, yy, -0.25, 0.04, 0.10, 0.10, 0.15) * ep
        img = img + 0.20 * ed
    return _distractors(img, xx, yy, p["distractors"])


RENDERERS = {"sagittal": _render_sagittal, "coronal": _render_coronal, "axial": _render_axial}


# ---------------------------------------------------------------------------
# Exam generation
# ---------------------------------------------------------------------------

def sample_exam_spec(rng: np.random.Generator) -> dict:
    """Sample latent pathology and distractor parameters for one synthetic exam."""
    acl = bool(rng.random() < 0.30)
    meniscus = bool(rng.random() < (0.40 if acl else 0.25))
    effusion = bool(acl or meniscus or rng.random() < 0.24)
    distractors = [
        {
            "cx": float(rng.uniform(-0.5, 0.5)),
            "cy": float(rng.uniform(-0.5, 0.5)),
            "angle": float(rng.uniform(0.0, 180.0)),
            "length": float(rng.uniform(0.06, 0.16)),
            "width": float(rng.uniform(0.012, 0.02)),
            "amp": float(rng.uniform(0.20, 0.45)),
        }
        for _ in range(2)
    ]
    return {
        "acl": acl,
        "meniscus": meniscus,
        "effusion": effusion,
        "distractors": distractors,
        "labels": {"abnormal": int(acl or meniscus or effusion), "acl": int(acl), "meniscus": int(meniscus)},
    }


def generate_volume(rng: np.random.Generator, plane: str, n_slices: int, size: int, spec: dict, xx, yy) -> np.ndarray:
    """Generate one (slices, size, size) float32 volume with scanner-like variation."""
    render = RENDERERS[plane]
    vol = np.empty((n_slices, size, size), dtype=np.float32)
    for i in range(n_slices):
        t = (i + 0.5) / n_slices
        vol[i] = render(xx, yy, t, spec)
    vol = np.clip(vol, 0.0, 1.0)
    gamma = float(rng.uniform(0.88, 1.12))
    gain = float(rng.uniform(0.90, 1.10))
    bias = float(rng.uniform(-0.03, 0.04))
    vol = (vol ** gamma) * gain + bias
    field = (
        1.0
        + float(rng.uniform(-0.07, 0.07)) * xx
        + float(rng.uniform(-0.07, 0.07)) * yy
        + float(rng.uniform(-0.04, 0.04))
    )
    vol = vol * field
    sigma = 0.028
    n1 = rng.normal(0.0, sigma, vol.shape).astype(np.float32)
    n2 = rng.normal(0.0, sigma, vol.shape).astype(np.float32)
    vol = np.sqrt((vol + n1) ** 2 + n2 ** 2)  # Rician-like magnitude noise
    drift = (1.0 + rng.normal(0.0, 0.03, (n_slices, 1, 1))).astype(np.float32)
    return np.clip(vol * drift, 0.0, 1.0).astype(np.float32)


DEFAULT_OUTPUT = DATA_DIR / "synthetic" / "mrnet_synthetic_v1"


def generate_dataset(
    output: str | Path = DEFAULT_OUTPUT,
    n_train: int = 90,
    n_val: int = 30,
    n_test: int = 30,
    slices: int = 12,
    size: int = 128,
    seed: int = 7,
    missing_plane_rate: float = 0.07,
    dataset_id: str = "synthetic-mrnet",
    force: bool = False,
    verbose: bool = True,
) -> dict:
    """Create the synthetic fixture on disk and return its provenance record."""
    out = Path(output)
    if not out.is_absolute():
        from research.config import REPO_ROOT

        out = REPO_ROOT / out
    if out.exists() and any(out.iterdir()):
        if not force:
            raise FileExistsError(f"output directory {out} is not empty; pass --force to regenerate")
        for child in ("train", "valid", "test"):
            target = out / child
            if target.exists():
                shutil.rmtree(target)
    out.mkdir(parents=True, exist_ok=True)

    rng = np.random.default_rng(seed)
    xx, yy = _grid(size)
    split_specs = [
        ("train", "train", n_train, 1, 0.0),
        ("val", "valid", n_val, 1 + n_train + 9, 0.0),
        ("test", "test", n_test, 1 + n_train + n_val + 99, 0.0),
    ]
    provenance_splits: dict[str, dict] = {}
    for split, dir_name, count, id_start, _ in split_specs:
        split_dir = out / dir_name
        rows = []
        label_counts = {lab: 0 for lab in LABELS}
        missing_planes: dict[str, int] = {}
        plane_counts = {p: 0 for p in PLANES}
        for i in range(count):
            exam_id = id_start + i
            spec = sample_exam_spec(rng)
            for lab in LABELS:
                label_counts[lab] += int(spec["labels"][lab])
            n_planes = len(PLANES)
            drop_plane = None
            if rng.random() < missing_plane_rate:
                drop_plane = PLANES[int(rng.integers(0, n_planes))]
                missing_planes[drop_plane] = missing_planes.get(drop_plane, 0) + 1
            n_slices = int(rng.integers(max(8, slices - 2), slices + 3))
            for plane in PLANES:
                if plane == drop_plane:
                    continue
                pdir = split_dir / plane
                pdir.mkdir(parents=True, exist_ok=True)
                vol = generate_volume(rng, plane, n_slices, size, spec, xx, yy)
                np.save(pdir / f"{exam_id:04d}.npy", vol)
                plane_counts[plane] += 1
            rows.append([exam_id, spec["labels"]["abnormal"], spec["labels"]["acl"], spec["labels"]["meniscus"]])
        with open(out / f"{dir_name}-labels.csv", "w", newline="", encoding="utf-8") as fh:
            writer = csv.writer(fh)
            writer.writerow(["exam_id", "abnormal", "acl", "meniscus"])
            writer.writerows(rows)
        provenance_splits[split] = {
            "dir": dir_name,
            "n_exams": count,
            "label_counts": label_counts,
            "missing_planes": missing_planes,
            "plane_files": plane_counts,
        }
        if verbose:
            print(f"  {split:5s}: {count} exams | abnormal={label_counts['abnormal']} acl={label_counts['acl']} meniscus={label_counts['meniscus']}")
            # note: co-occurrence not tracked here

    provenance = {
        "dataset_id": dataset_id,
        "version": "1.0.0",
        "synthetic": True,
        "generator": "research.data.synthetic",
        "generator_version": GENERATOR_VERSION,
        "created_at": utc_now(),
        "seed": seed,
        "notice": (
            "SYNTHETIC DEVELOPMENT FIXTURE. These volumes are computer-generated phantoms, not patient images. "
            "They must not be used as scientific evidence about real knee MRI or clinical performance."
        ),
        "signal_model": (
            "Phantom knee silhouettes per plane (bone marrow, cortex, joint space, meniscal wedges). Planted signals: "
            "ACL tear = bright fluid gap in the intercondylar notch on central slices; meniscal tear = bright linear signal "
            "inside the dark meniscal wedge; effusion/edema = bright fluid pocket and fuzzy marrow hyperintensity. "
            "Two random bright streak distractors are drawn per exam. Labels: abnormal = acl OR meniscus OR effusion."
        ),
        "params": {
            "n_train": n_train,
            "n_val": n_val,
            "n_test": n_test,
            "base_slices": slices,
            "image_size": size,
            "missing_plane_rate": missing_plane_rate,
        },
        "splits": provenance_splits,
    }
    write_json(out / "PROVENANCE.json", provenance)
    return provenance


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Generate a synthetic MRNet-format knee MRI fixture (NOT patient data).")
    parser.add_argument("--config", default=None, help="Optional synthetic dataset config YAML; supplies default output root and dataset id (must have synthetic: true)")
    parser.add_argument("--output", default=None, help=f"Output directory (default: root from --config, else {DEFAULT_OUTPUT})")
    parser.add_argument("--train", type=int, default=90)
    parser.add_argument("--val", type=int, default=30)
    parser.add_argument("--test", type=int, default=30)
    parser.add_argument("--slices", type=int, default=12)
    parser.add_argument("--size", type=int, default=128)
    parser.add_argument("--seed", type=int, default=7)
    parser.add_argument("--missing-plane-rate", type=float, default=0.07)
    parser.add_argument("--dataset-id", default=None, help="Dataset id recorded in PROVENANCE.json (default: id from --config, else synthetic-mrnet)")
    parser.add_argument("--force", action="store_true")
    args = parser.parse_args(argv)

    output = args.output
    dataset_id = args.dataset_id
    if args.config:
        from research.config import load_dataset_config

        dcfg = load_dataset_config(args.config)
        if not dcfg.get("synthetic"):
            print(
                f"Refusing to generate synthetic data for dataset '{dcfg['id']}': its config does not set synthetic: true. "
                "Synthetic phantoms must never be written into a restricted dataset directory.",
                file=sys.stderr,
            )
            return 2
        output = output or str(dcfg["root"])
        dataset_id = dataset_id or str(dcfg["id"])
    output = output or str(DEFAULT_OUTPUT)
    dataset_id = dataset_id or "synthetic-mrnet"

    print("Generating SYNTHETIC development fixture (computer phantoms, not patient images)")
    prov = generate_dataset(
        output=output,
        n_train=args.train,
        n_val=args.val,
        n_test=args.test,
        slices=args.slices,
        size=args.size,
        seed=args.seed,
        missing_plane_rate=args.missing_plane_rate,
        dataset_id=dataset_id,
        force=args.force,
    )
    print(f"Wrote {prov['dataset_id']} to {output}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
