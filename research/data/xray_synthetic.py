"""Deterministic synthetic MURA-format radiograph fixture (no patient data).

Creates a small nested MURA-v1.1-style directory with fictional patient IDs,
headerless labeled-studies CSVs and generated PNG "radiographs" with a planted
signal (a soft bright focal blob in abnormal studies). It exists to exercise
the radiograph adapter and the ``xray_study_binary`` training path end to end.
The images are computer-generated phantoms and are never patient scans.

Usage::

    python -m research.data.xray_synthetic --train 16 --valid 8 --size 64 --seed 7
"""
from __future__ import annotations

import argparse
import json
import shutil
from pathlib import Path

import numpy as np
from PIL import Image

from research.config import DATA_DIR

GENERATOR_VERSION = "1.0.0"
DEFAULT_OUTPUT = DATA_DIR / "synthetic" / "xray_v1"
REGIONS = ["XR_WRIST", "XR_HAND", "XR_FINGER"]


def _make_image(rng: np.random.Generator, size: int, abnormal: bool, focus: tuple[float, float]) -> np.ndarray:
    """Draw a phantom radiograph: soft background, bright bone-like shape, optional focal signal."""
    yy, xx = np.mgrid[0:size, 0:size].astype(np.float32) / max(size - 1, 1)
    cx = float(rng.uniform(0.35, 0.65))
    cy = float(rng.uniform(0.35, 0.65))
    img = 0.12 + 0.22 * np.exp(-((xx - cx) ** 2 + (yy - cy) ** 2) / 0.18)
    # Two elongated "bones" crossing the field.
    angle = float(rng.uniform(-0.6, 0.6))
    dx, dy = xx - cx, yy - cy
    rx = dx * np.cos(angle) + dy * np.sin(angle)
    ry = -dx * np.sin(angle) + dy * np.cos(angle)
    img += 0.38 * np.exp(-(ry / 0.055) ** 2) * np.exp(-(rx / 0.42) ** 4)
    img += 0.40 * np.exp(-(rx / 0.055) ** 2) * np.exp(-(ry / 0.42) ** 4)
    # Soft tissue shading.
    img *= 0.85 + 0.3 * np.exp(-((xx - 0.5) ** 2 + (yy - 0.5) ** 2) / 0.5)
    if abnormal:
        fx = focus[0] + float(rng.uniform(-0.04, 0.04))
        fy = focus[1] + float(rng.uniform(-0.04, 0.04))
        img += 0.42 * np.exp(-((xx - fx) ** 2 + (yy - fy) ** 2) / 0.006)
    img += rng.normal(0.0, 0.035, img.shape).astype(np.float32)
    return np.clip(img, 0.0, 1.0)


def generate_xray_fixture(
    output: str | Path,
    *,
    n_train: int = 16,
    n_valid: int = 8,
    size: int = 64,
    seed: int = 7,
    dataset_id: str = "synthetic-xray",
    force: bool = False,
    verbose: bool = False,
) -> dict:
    """Generate the synthetic MURA-format fixture and return its provenance record."""
    out = Path(output)
    if out.exists() and not force:
        prov = out / "PROVENANCE.json"
        if prov.is_file():
            return json.loads(prov.read_text(encoding="utf-8"))
        raise FileExistsError(f"{out} exists and is not a generated fixture; pass force=True to replace it")
    if out.exists() and force:
        shutil.rmtree(out)
    out.mkdir(parents=True, exist_ok=True)

    rng = np.random.default_rng(int(seed))
    splits = [("train", "train", int(n_train)), ("val", "valid", int(n_valid))]
    patient_no = 1
    counts = {}
    study_rows: dict[str, list[str]] = {"train": [], "valid": []}
    multi_view_studies = 0
    abnormal_total = 0
    for split, dir_name, n in splits:
        n_abnormal = n // 2
        flags = [1] * n_abnormal + [0] * (n - n_abnormal)
        rng.shuffle(flags)
        for i in range(n):
            label = int(flags[i])
            abnormal_total += label
            region = REGIONS[(patient_no - 1) % len(REGIONS)]
            patient = f"patient{patient_no:05d}"
            suffix = "positive" if label else "negative"
            study_dir = f"study1_{suffix}"
            folder = out / "MURA-v1.1" / dir_name / region / patient / study_dir
            folder.mkdir(parents=True, exist_ok=True)
            focus = (float(rng.uniform(0.3, 0.7)), float(rng.uniform(0.3, 0.7)))
            # Every third study has two views (one study = several independent images).
            n_views = 2 if (i % 3 == 0) else 1
            if n_views == 2:
                multi_view_studies += 1
            for v in range(1, n_views + 1):
                arr = _make_image(rng, int(size), bool(label), focus)
                Image.fromarray(np.rint(arr * 255.0).clip(0, 255).astype(np.uint8), mode="L").save(folder / f"image{v:05d}.png")
            study_rows[dir_name].append(f"MURA-v1.1/{dir_name}/{region}/{patient}/{study_dir}/,{label}")
            patient_no += 1
        counts[split] = {"studies": n, "abnormal": n_abnormal, "normal": n - n_abnormal}
    (out / "train_labeled_studies.csv").write_text("\n".join(study_rows["train"]) + "\n", encoding="utf-8")
    (out / "valid_labeled_studies.csv").write_text("\n".join(study_rows["valid"]) + "\n", encoding="utf-8")
    provenance = {
        "dataset_id": dataset_id,
        "synthetic": True,
        "generator": "research.data.xray_synthetic",
        "generator_version": GENERATOR_VERSION,
        "seed": int(seed),
        "image_size": int(size),
        "regions": list(REGIONS),
        "splits": counts,
        "studies": int(patient_no - 1),
        "patients": int(patient_no - 1),
        "multi_view_studies": multi_view_studies,
        "label_definition": "Study-level abnormal/normal flag. A planted bright focal blob is drawn into abnormal studies; this is a synthetic signal, not a fracture or a real finding.",
        "layout": "MURA-v1.1 nested folders with headerless labeled-studies CSVs",
        "note": "Computer-generated phantom radiographs for software verification only. Not patient data and not clinical evidence.",
    }
    (out / "PROVENANCE.json").write_text(json.dumps(provenance, indent=2) + "\n", encoding="utf-8")
    if verbose:
        print(f"Synthetic X-ray fixture written to {out}: {provenance['studies']} studies, {len(study_rows['train'])} train / {len(study_rows['valid'])} val")
    return provenance


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Generate a deterministic synthetic MURA-format radiograph fixture.")
    parser.add_argument("--output", default=str(DEFAULT_OUTPUT))
    parser.add_argument("--train", type=int, default=16)
    parser.add_argument("--valid", type=int, default=8)
    parser.add_argument("--size", type=int, default=64)
    parser.add_argument("--seed", type=int, default=7)
    parser.add_argument("--dataset-id", default="synthetic-xray")
    parser.add_argument("--force", action="store_true")
    args = parser.parse_args(argv)
    generate_xray_fixture(
        args.output, n_train=args.train, n_valid=args.valid, size=args.size, seed=args.seed,
        dataset_id=args.dataset_id, force=args.force, verbose=True,
    )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
