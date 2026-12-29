"""Dev-only: render draft knee annotation polygons over the X-rays to check alignment."""
import json
import sys
from pathlib import Path

import cv2
import numpy as np

ROOT = Path(__file__).resolve().parents[2]
IMG = ROOT / "frontend/public/reference-images/xrays"
OUT = Path("/tmp/annpreview")
OUT.mkdir(exist_ok=True)

KNEE_AP = {
    "femur": [(186, 0), (191, 110), (196, 225), (178, 285), (132, 350), (105, 405), (100, 462), (111, 508), (140, 531), (205, 539), (275, 514), (305, 490), (320, 490), (345, 514), (405, 533), (470, 532), (512, 512), (534, 472), (542, 430), (538, 388), (518, 340), (486, 296), (448, 250), (428, 200), (418, 100), (406, 0)],
    "tibia": [(110, 560), (160, 549), (220, 544), (275, 546), (300, 528), (318, 521), (336, 533), (352, 546), (410, 546), (468, 556), (492, 574), (497, 640), (488, 700), (468, 760), (446, 820), (428, 880), (410, 950), (396, 1020), (386, 1100), (250, 1100), (242, 1000), (228, 900), (205, 820), (176, 760), (150, 700), (128, 650), (116, 600)],
    "fibula": [(62, 728), (78, 700), (110, 688), (140, 698), (146, 728), (132, 768), (118, 800), (112, 850), (118, 900), (130, 1000), (140, 1100), (104, 1100), (96, 1000), (84, 900), (72, 820), (62, 768)],
    "patella": [(318 + 84 * np.cos(a), 330 + 66 * np.sin(a)) for a in np.linspace(0, 2 * np.pi, 16, endpoint=False)],
}

KNEE_LAT = {
    "femur": [(300, 0), (255, 120), (215, 230), (176, 300), (160, 360), (165, 420), (190, 466), (240, 500), (310, 512), (370, 500), (415, 466), (445, 420), (450, 370), (436, 320), (422, 270), (452, 200), (484, 110), (522, 0)],
    "patella": [(75, 380), (100, 340), (130, 320), (152, 345), (162, 395), (155, 445), (128, 480), (98, 475), (72, 440), (62, 400)],
    "tibia": [(240, 575), (300, 550), (380, 528), (460, 522), (520, 535), (548, 560), (538, 620), (520, 690), (530, 760), (558, 830), (590, 900), (622, 980), (642, 1060), (642, 1100), (410, 1100), (386, 1010), (355, 920), (320, 840), (282, 760), (252, 690), (235, 630)],
    "fibula": [(470, 540), (510, 530), (540, 550), (548, 590), (532, 650), (520, 720), (530, 790), (556, 860), (590, 930), (622, 1010), (642, 1100), (610, 1100), (588, 1020), (560, 950), (530, 890), (500, 840), (478, 780), (468, 720), (458, 660), (452, 600)],
}

COLORS = {"femur": (255, 200, 60), "tibia": (80, 220, 120), "fibula": (255, 120, 220), "patella": (90, 200, 255)}


def render(name, polys):
    img = cv2.imread(str(IMG / f"{name}.jpg"))
    overlay = img.copy()
    for key, pts in polys.items():
        arr = np.array([[int(round(x)), int(round(y))] for x, y in pts], dtype=np.int32)
        cv2.fillPoly(overlay, [arr], COLORS[key])
    img = cv2.addWeighted(overlay, 0.28, img, 0.72, 0)
    for key, pts in polys.items():
        arr = np.array([[int(round(x)), int(round(y))] for x, y in pts], dtype=np.int32)
        cv2.polylines(img, [arr], True, COLORS[key], 2)
        cx = int(np.mean([p[0] for p in pts])); cy = int(np.mean([p[1] for p in pts]))
        cv2.putText(img, key, (cx - 30, cy), cv2.FONT_HERSHEY_SIMPLEX, 0.7, (255, 255, 255), 2)
    cv2.imwrite(str(OUT / f"{name}.png"), img)


if __name__ == "__main__":
    render("knee-ap", KNEE_AP)
    render("knee-lateral", KNEE_LAT)
    print("written")
