"""Dev-only helper: explore threshold segmentation of reference X-rays.

Not part of the shipped app. Produces preview PNGs with component ids and
prints candidate contour statistics. Used to draft computer-assisted
annotation polygons that are then reviewed by eye and marked as unreviewed.
"""
from __future__ import annotations

import json
import sys
from pathlib import Path

import cv2
import numpy as np

ROOT = Path(__file__).resolve().parents[2]
IMG_DIR = ROOT / "frontend/public/reference-images/xrays"
OUT = Path("/tmp/segexplore")
OUT.mkdir(exist_ok=True)

PALETTE = [
    (60, 200, 255), (255, 160, 60), (120, 255, 120), (255, 110, 255),
    (90, 220, 255), (255, 220, 90), (160, 140, 255), (100, 255, 200),
]


def components(path: Path, mode: str = "otsu"):
    gray = cv2.imread(str(path), cv2.IMREAD_GRAYSCALE)
    h, w = gray.shape
    blur = cv2.GaussianBlur(gray, (5, 5), 0)
    if mode == "otsu":
        thr, mask = cv2.threshold(blur, 0, 255, cv2.THRESH_BINARY + cv2.THRESH_OTSU)
    elif mode == "high":
        thr = np.percentile(blur, 62)
        _, mask = cv2.threshold(blur, thr, 255, cv2.THRESH_BINARY)
    elif mode == "mid":
        thr = np.percentile(blur, 50)
        _, mask = cv2.threshold(blur, thr, 255, cv2.THRESH_BINARY)
    else:
        raise ValueError(mode)
    k = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (3, 3))
    mask = cv2.morphologyEx(mask, cv2.MORPH_OPEN, k, iterations=1)
    n, labels, stats, cents = cv2.connectedComponentsWithStats(mask, connectivity=8)
    comps = []
    for i in range(1, n):
        x, y, cw, ch, area = stats[i]
        if area < max(180, 0.0006 * w * h):
            continue
        cmask = (labels == i).astype(np.uint8) * 255
        cnts, _ = cv2.findContours(cmask, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_NONE)
        if not cnts:
            continue
        c = max(cnts, key=cv2.contourArea)
        eps = 1.6
        approx = cv2.approxPolyDP(c, eps, True).reshape(-1, 2)
        comps.append({
            "area": int(area),
            "bbox": [int(x), int(y), int(cw), int(ch)],
            "centroid": [float(cents[i][0]), float(cents[i][1])],
            "points": approx.tolist(),
        })
    comps.sort(key=lambda c: -c["area"])
    return gray, thr, comps


def main():
    names = sys.argv[1:] or [
        "knee-ap", "knee-lateral", "hand-dorsoplantar", "ankle-frontal",
        "elbow-ap", "wrist-dorsoplantar", "foot-dorsoplantar", "shoulder-grashey",
        "cervical-spine-lateral", "chest-pa",
    ]
    for name in names:
        path = IMG_DIR / f"{name}.jpg"
        modes = ["otsu", "high"] if name in ("knee-ap", "hand-dorsoplantar") else ["otsu"]
        for mode in modes:
            gray, thr, comps = components(path, mode)
            img = cv2.cvtColor(gray, cv2.COLOR_GRAY2BGR)
            img = (img * 0.45).astype(np.uint8)
            for idx, comp in enumerate(comps[:10]):
                color = PALETTE[idx % len(PALETTE)]
                pts = np.array(comp["points"], dtype=np.int32)
                cv2.polylines(img, [pts], True, color, 2)
                cx, cy = int(comp["centroid"][0]), int(comp["centroid"][1])
                cv2.putText(img, str(idx), (cx - 8, cy + 6), cv2.FONT_HERSHEY_SIMPLEX, 0.9, (255, 255, 255), 2)
            tag = f"{name}-{mode}"
            cv2.imwrite(str(OUT / f"{tag}.png"), img)
            print(tag, "thr", round(float(thr), 1), "size", gray.shape[::-1])
            for idx, comp in enumerate(comps[:10]):
                print("  ", idx, "area", comp["area"], "bbox", comp["bbox"], "pts", len(comp["points"]))


if __name__ == "__main__":
    main()
