"""Dev-only helper: try local-contrast bone segmentation variants."""
from __future__ import annotations

import sys
from pathlib import Path

import cv2
import numpy as np

ROOT = Path(__file__).resolve().parents[2]
IMG_DIR = ROOT / "frontend/public/reference-images/xrays"
OUT = Path("/tmp/segexplore")
OUT.mkdir(exist_ok=True)
PALETTE = [(60, 200, 255), (255, 160, 60), (120, 255, 120), (255, 110, 255), (90, 220, 255), (255, 220, 90), (160, 140, 255), (100, 255, 200)]


def run(name: str, sigma: float, offset: float, open_k: int, erode: int):
    gray = cv2.imread(str(IMG_DIR / f"{name}.jpg"), cv2.IMREAD_GRAYSCALE)
    h, w = gray.shape
    bg = cv2.GaussianBlur(gray, (0, 0), sigma)
    rel = gray.astype(np.float32) - bg.astype(np.float32)
    mask = (rel > offset).astype(np.uint8) * 255
    mask = cv2.morphologyEx(mask, cv2.MORPH_OPEN, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (open_k, open_k)))
    if erode:
        mask = cv2.erode(mask, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (3, 3)), iterations=erode)
    n, labels, stats, cents = cv2.connectedComponentsWithStats(mask, connectivity=8)
    img = cv2.cvtColor(gray, cv2.COLOR_GRAY2BGR)
    img = (img * 0.45).astype(np.uint8)
    comps = []
    for i in range(1, n):
        x, y, cw, ch, area = stats[i]
        if area < max(250, 0.0004 * w * h):
            continue
        cmask = (labels == i).astype(np.uint8) * 255
        cnts, _ = cv2.findContours(cmask, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_NONE)
        c = max(cnts, key=cv2.contourArea)
        approx = cv2.approxPolyDP(c, 1.8, True).reshape(-1, 2)
        comps.append({"area": int(area), "bbox": [int(x), int(y), int(cw), int(ch)], "centroid": [float(cents[i][0]), float(cents[i][1])], "points": approx.tolist()})
    comps.sort(key=lambda c: -c["area"])
    for idx, comp in enumerate(comps[:14]):
        color = PALETTE[idx % len(PALETTE)]
        cv2.polylines(img, [np.array(comp["points"], dtype=np.int32)], True, color, 2)
        cx, cy = int(comp["centroid"][0]), int(comp["centroid"][1])
        cv2.putText(img, str(idx), (cx - 8, cy + 6), cv2.FONT_HERSHEY_SIMPLEX, 0.9, (255, 255, 255), 2)
    tag = f"{name}-s{sigma}-o{offset}-k{open_k}-e{erode}"
    cv2.imwrite(str(OUT / f"{tag}.png"), img)
    print(tag, "n=", len(comps))
    for idx, comp in enumerate(comps[:14]):
        print("  ", idx, "area", comp["area"], "bbox", comp["bbox"], "pts", len(comp["points"]))


if __name__ == "__main__":
    which = sys.argv[1] if len(sys.argv) > 1 else "hand-dorsoplantar"
    for sigma, offset, open_k, erode in [(25, 10, 5, 0), (30, 16, 7, 1)]:
        run(which, sigma, offset, open_k, erode)
