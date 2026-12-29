"""Dev-only builder for OrthoScope 2.0 draft anatomical annotations.

Inputs
------
* Hand-traced polygons for the two knee radiographs (coordinates below were
  traced over the real image with a coordinate grid and checked by eye).
* Computer-assisted outlines for the hand radiograph. A local-contrast filter
  finds dense-bone contours; each outline is stored as a draft polygon.

Output
------
frontend/lib/annotations.json  (coordinates in source-image pixels)

Every polygon produced here is a DRAFT. It is not medically reviewed and it is
shown in the product as "Draft outline - not reviewed".

Requires (dev only): opencv-python-headless, numpy.
"""
from __future__ import annotations

import json
from datetime import date
from pathlib import Path

import cv2
import numpy as np

ROOT = Path(__file__).resolve().parents[2]
XRAY_DIR = ROOT / "frontend/public/reference-images/xrays"
OUT_JSON = ROOT / "frontend/lib/annotations.json"
PREVIEW_DIR = Path("/tmp/annpreview")

# --------------------------------------------------------------------------
# Hand-traced knee outlines (source pixels; image sizes 614x1100 and 643x1100)
# --------------------------------------------------------------------------
KNEE_AP_POINTS = {
    "femur": [(186, 0), (191, 110), (196, 225), (178, 285), (132, 350), (105, 405), (100, 462), (111, 508), (140, 531), (205, 539), (275, 514), (305, 490), (320, 490), (345, 514), (405, 533), (470, 532), (512, 512), (534, 472), (542, 430), (538, 388), (518, 340), (486, 296), (448, 250), (428, 200), (418, 100), (406, 0)],
    "tibia": [(110, 560), (160, 549), (220, 544), (275, 546), (300, 528), (318, 521), (336, 533), (352, 546), (410, 546), (468, 556), (492, 574), (497, 640), (488, 700), (468, 760), (446, 820), (428, 880), (410, 950), (396, 1020), (386, 1100), (250, 1100), (242, 1000), (228, 900), (205, 820), (176, 760), (150, 700), (128, 650), (116, 600)],
    "fibula": [(62, 728), (78, 700), (110, 688), (140, 698), (146, 728), (132, 768), (118, 800), (112, 850), (118, 900), (130, 1000), (140, 1100), (104, 1100), (96, 1000), (84, 900), (72, 820), (62, 768)],
    "patella": [(318 + 84 * np.cos(a), 330 + 66 * np.sin(a)) for a in np.linspace(0, 2 * np.pi, 18, endpoint=False)],
}
KNEE_LAT_POINTS = {
    "femur": [(300, 0), (255, 120), (215, 230), (176, 300), (160, 360), (165, 420), (190, 466), (240, 500), (310, 512), (370, 500), (415, 466), (445, 420), (450, 370), (436, 320), (422, 270), (452, 200), (484, 110), (522, 0)],
    "patella": [(75, 380), (100, 340), (130, 320), (152, 345), (162, 395), (155, 445), (128, 480), (98, 475), (72, 440), (62, 400)],
    "tibia": [(240, 575), (300, 550), (380, 528), (460, 522), (520, 535), (548, 560), (538, 620), (520, 690), (530, 760), (558, 830), (590, 900), (622, 980), (642, 1060), (642, 1100), (410, 1100), (386, 1010), (355, 920), (320, 840), (282, 760), (252, 690), (235, 630)],
    "fibula": [(470, 540), (510, 530), (540, 550), (548, 590), (532, 650), (520, 720), (530, 790), (556, 860), (590, 930), (622, 1010), (642, 1100), (610, 1100), (588, 1020), (560, 950), (530, 890), (500, 840), (478, 780), (468, 720), (458, 660), (452, 600)],
}

KNEE_AP_META = [
    ("femur", "Femur", "Thigh bone", "femur", (440, 150), False, "Shares the joint with the tibia and the patella."),
    ("tibia", "Tibia", "Shin bone", "tibia", (300, 830), False, "The larger weight-bearing bone of the lower leg."),
    ("fibula", "Fibula", "Calf bone", "fibula", (120, 950), True, "The slender bone on the outer side of the lower leg. Its head overlaps the tibia on this view."),
    ("patella", "Patella", "Kneecap", "patella", (318, 330), True, "The kneecap sits in front of the knee joint, so it appears superimposed on the distal femur in this view."),
]
KNEE_LAT_META = [
    ("femur", "Femur", "Thigh bone", "femur", (330, 150), False, "The rounded lower end (condyle) forms the upper part of the knee joint."),
    ("patella", "Patella", "Kneecap", "patella", (115, 400), False, "The kneecap sits in front of the joint in this side view."),
    ("tibia", "Tibia", "Shin bone", "tibia", (380, 800), False, "The flat upper surface (plateau) supports the femur."),
    ("fibula", "Fibula", "Calf bone", "fibula", (560, 900), True, "The fibula lies behind and beside the tibia on this view, so the outlines partly overlap."),
]

# Seeds (source-image pixels) for computer-assisted hand outlines.
HAND_STRUCTURES = [
    ("metacarpal_1", "First metacarpal", "Thumb metacarpal", "metacarpals", "Thumb", (490, 760), "The long bone of the thumb in the palm. It sits between the trapezium and the thumb's proximal phalanx."),
    ("metacarpal_2", "Second metacarpal", "Index metacarpal", "metacarpals", "Palm, index finger", (400, 620), "The long bone of the palm below the index finger. Its base meets the trapezoid and its head meets the proximal phalanx."),
    ("metacarpal_3", "Third metacarpal", "Middle metacarpal", "metacarpals", "Palm, middle finger", (320, 640), "The long bone of the palm below the middle finger. Its base meets the capitate."),
    ("metacarpal_4", "Fourth metacarpal", "Ring metacarpal", "metacarpals", "Palm, ring finger", (243, 630), "The long bone of the palm below the ring finger. Its base meets the hamate."),
    ("metacarpal_5", "Fifth metacarpal", "Little metacarpal", "metacarpals", "Palm, little finger", (163, 660), "The long bone of the palm below the little finger. Its base meets the hamate."),
    ("proximal_phalanx_1", "Proximal phalanx of the thumb", "Thumb proximal phalanx", "hand_phalanges", "Thumb", (630, 630), "The first finger bone of the thumb, between the first metacarpal and the distal phalanx."),
    ("proximal_phalanx_2", "Proximal phalanx of the index finger", "Index proximal phalanx", "hand_phalanges", "Index finger", (230, 370), "The finger bone nearest the palm in the index finger."),
    ("proximal_phalanx_3", "Proximal phalanx of the middle finger", "Middle proximal phalanx", "hand_phalanges", "Middle finger", (340, 360), "The finger bone nearest the palm in the middle finger."),
    ("proximal_phalanx_4", "Proximal phalanx of the ring finger", "Ring proximal phalanx", "hand_phalanges", "Ring finger", (450, 380), "The finger bone nearest the palm in the ring finger."),
    ("proximal_phalanx_5", "Proximal phalanx of the little finger", "Little proximal phalanx", "hand_phalanges", "Little finger", (135, 450), "The finger bone nearest the palm in the little finger."),
    ("middle_phalanx_3", "Middle phalanx of the middle finger", "Middle middle phalanx", "hand_phalanges", "Middle finger", (345, 185), "The second finger bone of the middle finger, between the proximal and distal phalanges."),
    ("middle_phalanx_4", "Middle phalanx of the ring finger", "Ring middle phalanx", "hand_phalanges", "Ring finger", (213, 215), "The second finger bone of the ring finger, between the proximal and distal phalanges."),
    ("radius", "Distal radius", "Outer forearm bone at the wrist", "radius", "Wrist, thumb side", (310, 1000), "The wider bone at the wrist on the thumb side. Its lower end forms most of the wrist joint with the carpal bones."),
    ("ulna", "Distal ulna", "Inner forearm bone at the wrist", "ulna", "Wrist, little-finger side", (180, 1020), "The narrower bone at the wrist on the little-finger side."),
]

HAND_EXTRA = {
    "metacarpal_1": ("Thumb metacarpal", "metacarpals"),
    "metacarpal_2": ("Index metacarpal", "metacarpals"),
    "metacarpal_3": ("Middle metacarpal", "metacarpals"),
    "metacarpal_4": ("Ring metacarpal", "metacarpals"),
    "metacarpal_5": ("Little metacarpal", "metacarpals"),
    "proximal_phalanx_1": ("Thumb proximal phalanx", "hand_phalanges"),
    "proximal_phalanx_2": ("Index proximal phalanx", "hand_phalanges"),
    "proximal_phalanx_3": ("Middle proximal phalanx", "hand_phalanges"),
    "proximal_phalanx_4": ("Ring proximal phalanx", "hand_phalanges"),
    "proximal_phalanx_5": ("Little proximal phalanx", "hand_phalanges"),
    "middle_phalanx_3": ("Middle finger, middle phalanx", "hand_phalanges"),
    "middle_phalanx_4": ("Ring finger, middle phalanx", "hand_phalanges"),
    "radius": ("Radius, distal end", "radius"),
    "ulna": ("Ulna, distal end", "ulna"),
}


def chaikin(points: np.ndarray, rounds: int = 1) -> np.ndarray:
    pts = points.astype(np.float64)
    for _ in range(rounds):
        out = []
        n = len(pts)
        for i in range(n):
            p0, p1 = pts[i], pts[(i + 1) % n]
            out.append(0.75 * p0 + 0.25 * p1)
            out.append(0.25 * p0 + 0.75 * p1)
        pts = np.array(out)
    return pts


def extract_hand() -> dict[str, dict]:
    gray = cv2.imread(str(XRAY_DIR / "hand-dorsoplantar.jpg"), cv2.IMREAD_GRAYSCALE)
    bg = cv2.GaussianBlur(gray, (0, 0), 25)
    rel = gray.astype(np.float32) - bg.astype(np.float32)
    mask = (rel > 10).astype(np.uint8) * 255
    mask = cv2.morphologyEx(mask, cv2.MORPH_OPEN, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (5, 5)))
    n, labels, stats, _ = cv2.connectedComponentsWithStats(mask, connectivity=8)
    shapes: dict[str, dict] = {}
    for sid, name, common, registry, subtitle, seed, note in HAND_STRUCTURES:
        label = int(labels[seed[1], seed[0]])
        if label == 0:
            # nearest labelled component centroid within a small radius
            best = None
            for i in range(1, n):
                if stats[i, cv2.CC_STAT_AREA] < 600:
                    continue
                ys, xs = np.where(labels == i)
                d = (xs.mean() - seed[0]) ** 2 + (ys.mean() - seed[1]) ** 2
                if best is None or d < best[0]:
                    best = (d, i)
            if best is None:
                raise SystemExit(f"no component for {sid}")
            label = best[1]
        cmask = (labels == label).astype(np.uint8) * 255
        # Thicken a little so the outline follows the bone surface, not only the
        # brightest cortical line; then smooth.
        cmask = cv2.dilate(cmask, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (11, 11)))
        cmask = cv2.morphologyEx(cmask, cv2.MORPH_CLOSE, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (9, 9)))
        cnts, _ = cv2.findContours(cmask, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_NONE)
        c = max(cnts, key=cv2.contourArea)
        approx = cv2.approxPolyDP(c, 2.2, True).reshape(-1, 2)
        smooth = chaikin(approx, 1)
        # Keep polygon compact: drop collinear-ish density by RDP again on rounded floats.
        approx2 = cv2.approxPolyDP(smooth.astype(np.float32).reshape(-1, 1, 2), 1.4, True).reshape(-1, 2)
        shapes[sid] = {
            "id": sid,
            "name": name,
            "commonName": common,
            "registryId": registry,
            "region": subtitle,
            "note": note,
            "certainty": "draft",
            "overlap": False,
            "method": "computer-assisted-contour",
            "points": [[round(float(x), 1), round(float(y), 1)] for x, y in approx2],
        }
    return shapes


def knee_shapes(points: dict, meta: list, method: str) -> list[dict]:
    out = []
    for key, name, common, registry, anchor, overlap, note in meta:
        out.append({
            "id": key,
            "name": name,
            "commonName": common,
            "registryId": registry,
            "certainty": "draft",
            "overlap": overlap,
            "method": method,
            "note": note,
            "labelAnchor": list(anchor),
            "points": [[round(float(x), 1), round(float(y), 1)] for x, y in points[key]],
        })
    return out


def main() -> None:
    PREVIEW_DIR.mkdir(exist_ok=True)
    hand_shapes = extract_hand()
    images = {
        "knee-ap": {
            "imageId": "knee-ap",
            "file": "/reference-images/xrays/knee-ap.jpg",
            "width": 614,
            "height": 1100,
            "annotationMethod": "manual-trace-ai-assisted",
            "sourceLabel": "Traced by OrthoScope with AI assistance over the public X-ray. Not medically reviewed.",
            "structures": knee_shapes(KNEE_AP_POINTS, KNEE_AP_META, "manual-trace-ai-assisted"),
        },
        "knee-lateral": {
            "imageId": "knee-lateral",
            "file": "/reference-images/xrays/knee-lateral.jpg",
            "width": 643,
            "height": 1100,
            "annotationMethod": "manual-trace-ai-assisted",
            "sourceLabel": "Traced by OrthoScope with AI assistance over the public X-ray. Not medically reviewed.",
            "structures": knee_shapes(KNEE_LAT_POINTS, KNEE_LAT_META, "manual-trace-ai-assisted"),
        },
        "hand-dorsoplantar": {
            "imageId": "hand-dorsoplantar",
            "file": "/reference-images/xrays/hand-dorsoplantar.jpg",
            "width": 775,
            "height": 1100,
            "annotationMethod": "computer-assisted-contour",
            "sourceLabel": "Computer-assisted outlines of the brightest bone contours, reviewed by eye for placement. Not medically reviewed. The outlines are partial: some small bones and bone ends are not outlined.",
            "structures": list(hand_shapes.values()),
        },
    }
    doc = {
        "schema": "orthoscope-annotations/1",
        "generated": date.today().isoformat(),
        "reviewStatus": "not_medically_reviewed",
        "notice": "Experimental draft outlines for education. OrthoScope has not medically reviewed these boundaries. They are not for diagnosis and may be incomplete or slightly offset from the true bone edge.",
        "coordinateSpace": "source-image-pixels",
        "allowedMethods": ["expert-annotated", "manual-trace-ai-assisted", "computer-assisted-contour"],
        "images": images,
    }
    OUT_JSON.write_text(json.dumps(doc, indent=2) + "\n", encoding="utf-8")

    colors = [(255, 200, 60), (80, 220, 120), (255, 120, 220), (90, 200, 255), (255, 90, 90), (200, 140, 255), (60, 255, 210), (255, 170, 40)]
    for image_id, info in images.items():
        img = cv2.imread(str(XRAY_DIR / f"{image_id}.jpg"))
        overlay = img.copy()
        for i, s in enumerate(info["structures"]):
            arr = np.array([[int(round(x)), int(round(y))] for x, y in s["points"]], dtype=np.int32)
            cv2.fillPoly(overlay, [arr], colors[i % len(colors)])
        vis = cv2.addWeighted(overlay, 0.22, img, 0.78, 0)
        for i, s in enumerate(info["structures"]):
            arr = np.array([[int(round(x)), int(round(y))] for x, y in s["points"]], dtype=np.int32)
            cv2.polylines(vis, [arr], True, colors[i % len(colors)], 2, cv2.LINE_AA)
            label = s["name"].split(" ")[0] + " " + str(i)
            if "labelAnchor" in s:
                ax, ay = s["labelAnchor"]
            else:
                ax, ay = int(arr[:, 0].mean()), int(arr[:, 1].mean())
            cv2.putText(vis, label, (ax - 18, ay + 4), cv2.FONT_HERSHEY_SIMPLEX, 0.45, (255, 255, 255), 1, cv2.LINE_AA)
        cv2.imwrite(str(PREVIEW_DIR / f"{image_id}-final.png"), vis)
        print(image_id, len(info["structures"]), "structures")
    for s in hand_shapes.values():
        xs = [p[0] for p in s["points"]]
        ys = [p[1] for p in s["points"]]
        print(f"  {s['id']:22s} pts={len(s['points']):3d} bbox=({min(xs):.0f},{min(ys):.0f})-({max(xs):.0f},{max(ys):.0f})")


if __name__ == "__main__":
    main()
