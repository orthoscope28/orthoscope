#!/usr/bin/env python3
"""Third-pass Wikimedia Commons acquisition for OrthoScope 2.0.

Adds one modern normal skull radiograph and six documented pathology cases
that were identified in the limitation review (MCL injury, scaphoid fracture,
scapholunate instability, ankle and knee osteochondritis dissecans, thoracic
scoliosis). Every licence and author is read from the Commons API and cached
under .run/. Images are cropped only where needed to remove identifying
marks or archive footers, converted to grayscale JPEG and resized for the web.

Run from the repository root:
    python scripts/dev/acquire_commons_pass3.py
Then run tests/test_reference_images.py.
"""
from __future__ import annotations

import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(Path(__file__).resolve().parent))

import acquire_commons_pass2 as p2  # noqa: E402

CACHE = ROOT / ".run" / "commons-pass3-meta.json"
GENERATED = "2026-12-29"

NORMAL = [
    dict(
        id="skull-modern-lateral",
        title="Skull",
        subtitle="Lateral view (digital)",
        region="Skull",
        modality="X-ray",
        sourceFile="Schaedel im Röntgen seitlich.png",
        structures=["skull", "mandible", "cervical_spine"],
        maxSide=1100,
        fmt="JPEG",
        description=(
            "Digital lateral skull radiograph of an adult. The source describes it only as a lateral view of a human skull. "
            "It has sharper bone detail than the historical 1924 print in this library. Source: Hellerhoff, CC BY-SA 3.0."
        ),
    ),
]

CASE_IMAGES = [
    dict(
        id="mcl-triad-mri",
        caseId="mcl-unhappy-triad",
        title="Unhappy triad — knee MRI, four panels",
        modality="MRI",
        sourceFile="Unhappy Triad des Kniegelenks 53M - MR - 001.jpg",
        description=(
            "Four-panel knee MRI of a 53-year-old. The source describes a tear of the anterior cruciate ligament (top left), "
            "a tear of the posterior horn of the medial meniscus (top right), a tear of the medial collateral ligament (bottom right) "
            "and a typical bone contusion at the back and outer side of the tibia (bottom left). The source description is in German; it is translated here."
        ),
        crop=None,
        maxSide=1100,
    ),
    dict(
        id="scaphoid-fracture-xray",
        caseId="scaphoid-fracture",
        title="Scaphoid waist fracture — X-ray",
        modality="X-ray",
        sourceFile="X-ray of scaphoid fracture.png",
        description=(
            "Wrist radiograph showing a fracture across the waist of the scaphoid bone. The red arrow was drawn by the source author to point to the fracture line."
        ),
    ),
    dict(
        id="scapholunate-instability-xray",
        caseId="scapholunate-instability",
        title="Dynamic scapholunate instability — two views",
        modality="X-ray",
        sourceFile="X-ray of dynamic scapholunate instability.jpg",
        description=(
            "Two wrist radiographs of a 39-year-old woman with dynamic scapholunate instability. The gap between the scaphoid and lunate is wider "
            "on ulnar deviation (left panel) and normal on radial deviation (right panel)."
        ),
    ),
    dict(
        id="ocd-ankle-xray-ct",
        caseId="ocd-ankle",
        title="Osteochondritis dissecans of the ankle — CT and X-ray",
        modality="CT and X-ray",
        sourceFile="CT and projectional radiography of osteochondritis dissecans.jpg",
        description=(
            "Four-panel image of the ankle of a 42-year-old soccer player with weight-bearing pain for nine months. "
            "The panels show transverse, coronal and sagittal CT reformats and an anteroposterior radiograph. They show osteochondritis dissecans "
            "of the upper inner talus, with dead subchondral bone, loose fragments and gas in the joint space."
        ),
    ),
    dict(
        id="ocd-knee-xray",
        caseId="ocd-knee",
        title="Osteochondritis dissecans of the medial femoral condyle — X-ray",
        modality="X-ray",
        sourceFile="Osteochondritis Dissecans lat.-medial-fem.-condyle.jpg",
        description=(
            "Knee radiograph described by the source as showing fragmentation at the outer side of the medial femoral condyle, "
            "with two bone fragments measuring 0.9 cm and 0.4 cm and no effusion or loose body in the joint."
        ),
        crop=(0, 0, 497, 684),
        maxSide=1000,
    ),
    dict(
        id="thoracic-scoliosis-xray",
        caseId="thoracic-scoliosis",
        title="Thoracic scoliosis (about 20 degrees) — dedicated thoracic spine X-ray",
        modality="X-ray",
        sourceFile="20 degrees right convex idiopathic thoracic scoliosis.PNG",
        description=(
            "Dedicated thoracic spine radiograph of a person with a right-sided curve of about 20 degrees, apex at T9, and a smaller "
            "compensating left-sided curve in the mid lumbar spine. The source reports no compression fractures and a poorly shown neck-to-chest junction. "
            "The top of the film was cropped to remove the patient's initials and the examination date."
        ),
        crop=(0, 112, 891, 1990),
        maxSide=1000,
    ),
]

CASES = [
    dict(
        id="mcl-unhappy-triad",
        title="Unhappy triad: ACL, medial meniscus and MCL tears",
        shortTitle="MCL and ACL tears",
        region="Knee",
        summary=(
            "The unhappy triad is a combined knee injury: the anterior cruciate ligament (ACL), the medial collateral ligament (MCL) "
            "and the medial meniscus are torn in the same knee. This four-panel MRI shows all three, plus bone bruising in the tibia."
        ),
        findings=[
            "The ACL and MCL are two of the main ligaments that steady the knee. The meniscus is a rubbery pad that spreads load inside the joint.",
            "Fluid looks bright on the fluid-sensitive MRI sequences used here, so a tear appears as bright signal inside a structure that should be dark.",
            "Bone bruising (contusion) is swelling inside bone. It shows as a pale area in the tibia on fluid-sensitive images.",
            "A knee MRI is read slice by slice, and a combined injury is often easiest to see on more than one sequence.",
        ],
        pointsToNotice=[
            "Top left panel: look for bright signal and a disrupted dark band in the ACL, in the middle of the knee joint.",
            "Top right panel: look at the back horn of the medial meniscus for a bright line reaching the joint surface.",
            "Bottom right panel: follow the MCL along the inner side of the knee for fluid and fiber disruption.",
            "Bottom left panel: look for the pale area of bone bruising at the back-outer side of the tibia.",
        ],
        normalImageIds=["knee-mri-t1", "knee-ap"],
        disclosure=(
            "Image by Hellerhoff (Wikimedia Commons, CC BY-SA 4.0), a 53-year-old, composite of four MRI panels. "
            "The source description is in German and was translated for this teaching text. Not medically reviewed by OrthoScope."
        ),
    ),
    dict(
        id="scaphoid-fracture",
        title="Scaphoid waist fracture",
        shortTitle="Scaphoid fracture",
        region="Wrist",
        summary=(
            "The scaphoid is a small bone at the base of the thumb, on the thumb side of the wrist. It is the most commonly broken carpal bone, "
            "often after a fall onto an outstretched hand. This X-ray shows a fracture across its middle (the waist)."
        ),
        findings=[
            "The scaphoid sits between the radius and the thumb-side bones of the palm, so it takes much of the load across the wrist.",
            "Pain in the hollow at the base of the thumb after a fall is a common clue, but X-ray changes can be subtle at first.",
            "Doctors often repeat the X-ray or use CT or MRI if the first film is normal and the wrist is still tender.",
            "The blood supply enters near the far end of the scaphoid, so some waist fractures heal slowly and need careful follow-up.",
        ],
        pointsToNotice=[
            "Find the red arrow added by the source author. It points to the dark line across the middle of the scaphoid.",
            "Compare the normal smooth outline of the other carpal bones with the break in the scaphoid.",
        ],
        normalImageIds=["wrist-dorsoplantar", "hand-dorsoplantar"],
        disclosure=(
            "Image by Gilo1969 (Wikimedia Commons, CC BY 3.0). The red arrow is part of the source image. "
            "The source gives no patient details. Not medically reviewed by OrthoScope."
        ),
    ),
    dict(
        id="scapholunate-instability",
        title="Dynamic scapholunate instability: two wrist views",
        shortTitle="Scapholunate instability",
        region="Wrist",
        summary=(
            "The scaphoid and lunate are two carpal bones that sit side by side. A ligament links them. If that ligament is torn, the gap between "
            "the bones can widen in some wrist positions. This composite X-ray compares the wrist in ulnar and radial deviation."
        ),
        findings=[
            "On a normal wrist X-ray the gap between the scaphoid and lunate is small (usually under 3 mm) and roughly even.",
            "Dynamic instability means the gap changes with wrist position; a single neutral X-ray can look almost normal.",
            "Widening on the left panel (ulnar deviation) with a normal gap on the right (radial deviation) is the source's described finding.",
            "Doctors may compare both wrists and use stress views or MRI to check the ligament.",
        ],
        pointsToNotice=[
            "Find the scaphoid and lunate at the center of each wrist panel, just above the radius.",
            "Compare the dark gap between them in the left and right panels.",
        ],
        normalImageIds=["wrist-dorsoplantar"],
        disclosure=(
            "Image by Mikael Häggström, M.D. (Wikimedia Commons, CC0 1.0), two X-rays of the right wrist of a 39-year-old woman, shown side by side. "
            "Not medically reviewed by OrthoScope."
        ),
    ),
    dict(
        id="ocd-ankle",
        title="Osteochondritis dissecans of the ankle: CT and X-ray",
        shortTitle="Ankle OCD",
        region="Ankle",
        summary=(
            "Osteochondritis dissecans (OCD) is a condition where a piece of joint surface and the bone under it loses its blood supply and can loosen. "
            "In this ankle it affects the upper inner talus. CT shows the bone detail and loose fragments; the X-ray shows the joint from the front."
        ),
        findings=[
            "The talus is the ankle bone that sits in the socket formed by the tibia and fibula. Its upper surface carries load from the leg.",
            "In OCD the affected bone can separate from the surrounding bone, and small fragments may break loose into the joint.",
            "CT reformats show the exact position of the fragment and the condition of the bone around it. X-ray gives an overview of the joint.",
            "Gas inside the joint space (a dark line or bubble) is noted in the source description; it can occur with advanced joint surface damage.",
        ],
        pointsToNotice=[
            "Bottom right panel: the front-to-back X-ray shows the ankle joint line. Look closely at the inner top corner of the talus.",
            "The top and bottom left panels are CT reformats. Look for the small separated bone pieces along the upper surface of the talus.",
        ],
        normalImageIds=["ankle-frontal", "ankle-lateral"],
        disclosure=(
            "Image by Mikael Häggström, M.D. (Wikimedia Commons, CC0 1.0), a four-panel composite of CT reformats and an anteroposterior ankle radiograph "
            "of a 42-year-old soccer player. Not medically reviewed by OrthoScope."
        ),
    ),
    dict(
        id="ocd-knee",
        title="Osteochondritis dissecans of the medial femoral condyle",
        shortTitle="Knee OCD",
        region="Knee",
        summary=(
            "This knee X-ray shows osteochondritis dissecans at the outer edge of the medial femoral condyle, the inner rounded end of the thigh bone. "
            "The source describes two small separated bone fragments."
        ),
        findings=[
            "The femoral condyles are the rounded ends of the femur that roll on the tibia at the knee joint.",
            "OCD can affect the medial femoral condyle of the knee, most often in children and teenagers, and sometimes in adults.",
            "The source describes two bone fragments (0.9 cm and 0.4 cm) but no loose body in the joint and no joint effusion.",
            "Treatment depends on whether the fragment is stable and on the patient's symptoms; this image alone cannot show stability.",
        ],
        pointsToNotice=[
            "Find the inner rounded end of the femur (on the viewer's side toward the midline of the body) and look at its outer edge.",
            "Look for the small separate pieces of bone near that edge, compared with the smooth rounded surface of the other condyle.",
        ],
        normalImageIds=["knee-ap"],
        disclosure=(
            "Public-domain image from MedPix, author Kenneth T Blackner, Naval Medical Center Portsmouth (editor Stephanie A Bernard). "
            "The source is a 497 x 704 pixel radiograph; the archive footer was cropped and the image was resized. Not medically reviewed by OrthoScope."
        ),
    ),
    dict(
        id="thoracic-scoliosis",
        title="Thoracic scoliosis (about 20 degrees)",
        shortTitle="Thoracic scoliosis",
        region="Thoracic spine",
        summary=(
            "Scoliosis is a side-to-side curve of the spine. This dedicated thoracic spine X-ray shows a right-sided curve of about 20 degrees "
            "with its apex at T9, and a smaller compensating curve in the mid lumbar spine below it."
        ),
        findings=[
            "The thoracic spine is the part of the back spine that carries the ribs. Its normal curve is gentle when seen from the side; it should be straight when seen from the front or back.",
            "Scoliosis is measured by the angle between the most tilted vertebrae at the top and bottom of the curve (the Cobb angle). About 20 degrees is a mild curve.",
            "The source notes that the spinous processes project over the inside of the curve, no vertebral compression fractures are seen, and the neck-to-chest junction is poorly shown.",
            "A dedicated standing spine film lets doctors measure the curve; treatment decisions also use growth remaining, symptoms and repeated measurements.",
        ],
        pointsToNotice=[
            "Follow the line of the vertebral bodies down the middle of the chest and see where it bends toward the viewer's right.",
            "Look at the spinous processes (the small oval bone shadows in the midline) and see how they shift relative to the vertebral bodies.",
            "Compare the rib spacing on the two sides of the curve.",
        ],
        normalImageIds=[],
        disclosure=(
            "Image by Vicarious (Wikimedia Commons, CC BY-SA 3.0), a dedicated standing thoracic spine X-ray. "
            "The top of the film was cropped to remove the patient's initials and the examination date. Not medically reviewed by OrthoScope."
        ),
    ),
]


def main() -> None:
    CACHE.parent.mkdir(parents=True, exist_ok=True)
    titles = [f"File:{e['sourceFile']}" for e in [*NORMAL, *CASE_IMAGES]]
    cache = p2.fetch_meta(titles, CACHE)

    # ---------------- normal reference images
    (p2.REF / "pass3").mkdir(parents=True, exist_ok=True)
    data = json.loads(p2.DATA_PATH.read_text(encoding="utf-8"))
    existing_ids = {img["id"] for img in data["images"]}
    for e in NORMAL:
        if e["id"] in existing_ids:
            raise RuntimeError(f"reference image already exists: {e['id']}")
        title = f"File:{e['sourceFile']}"
        m = cache[title]
        raw = p2.download(m["url"])
        fmt = e.get("fmt", "JPEG")
        grayscale = e["modality"] == "X-ray"
        blob, w, h, cropped, resized = p2.process_image(
            raw, grayscale=grayscale, max_side=e["maxSide"], fmt=fmt, auto_crop=False, crop=e.get("crop")
        )
        ext = "png" if fmt == "PNG" else "jpg"
        rel = f"/reference-images/pass3/{e['id']}.{ext}"
        (p2.PUBLIC / rel.lstrip("/")).write_bytes(blob)
        lic = p2.canonical_license(m["license"])
        author = p2.clean_author(m["artist"], title)
        data["images"].append(
            {
                "id": e["id"],
                "title": e["title"],
                "subtitle": e["subtitle"],
                "region": e["region"],
                "modality": e["modality"],
                "file": rel,
                "width": w,
                "height": h,
                "bytes": len(blob),
                "sourcePage": m["page"].split("?")[0],
                "sourceFile": e["sourceFile"],
                "originalUrl": m["url"].split("?")[0],
                "author": author,
                "license": lic,
                "licenseUrl": p2.license_url(lic, m.get("licenseUrl", m["url"])),
                "attribution": f"{author} (Wikimedia Commons), {lic}",
                "changes": p2.changes_text(cropped, resized, grayscale, "PNG" if fmt == "PNG" else "JPEG", False),
                "description": e["description"],
                "note": "Normal-anatomy reference image as described by the source. " + p2.REVIEW_NOTE,
                "structures": e["structures"],
                "pass": 3,
            }
        )
        print("normal", e["id"], f"{w}x{h}", len(blob), flush=True)

    data["generated"] = GENERATED
    p2.DATA_PATH.write_text(json.dumps(data, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")

    # ---------------- case images and cases
    doc = json.loads(p2.CASES_PATH.read_text(encoding="utf-8"))
    existing_case_ids = {c["id"] for c in doc["cases"]}
    existing_case_image_ids = {img["id"] for img in doc["images"]}
    for e in CASES:
        if e["id"] in existing_case_ids:
            raise RuntimeError(f"case already exists: {e['id']}")
    for e in CASE_IMAGES:
        if e["id"] in existing_case_image_ids:
            raise RuntimeError(f"case image already exists: {e['id']}")
        title = f"File:{e['sourceFile']}"
        m = cache[title]
        raw = p2.download(m["url"])
        blob, w, h, cropped, resized = p2.process_image(
            raw,
            grayscale=True,
            max_side=e.get("maxSide", 1000),
            fmt="JPEG",
            auto_crop=False,
            crop=e.get("crop"),
        )
        rel = f"/reference-images/cases/{e['id']}.jpg"
        (p2.PUBLIC / rel.lstrip("/")).write_bytes(blob)
        lic = p2.canonical_license(m["license"])
        author = p2.clean_author(m["artist"], title)
        doc["images"].append(
            {
                "id": e["id"],
                "caseId": e["caseId"],
                "title": e["title"],
                "modality": e["modality"],
                "file": rel,
                "width": w,
                "height": h,
                "bytes": len(blob),
                "sourcePage": m["page"].split("?")[0],
                "sourceFile": e["sourceFile"],
                "originalUrl": m["url"].split("?")[0],
                "author": author,
                "license": lic,
                "licenseUrl": p2.license_url(lic, m.get("licenseUrl", m["url"])),
                "attribution": f"{author} (Wikimedia Commons), {lic}",
                "changes": p2.changes_text(cropped, resized, True, "JPEG", False),
                "description": e["description"],
                "note": "Documented example from the source's own description. " + p2.REVIEW_NOTE,
                "sourceDescription": m["desc"],
            }
        )
        print("case", e["id"], f"{w}x{h}", len(blob), flush=True)

    for c in CASES:
        doc["cases"].append(c)

    doc["generated"] = GENERATED
    p2.CASES_PATH.write_text(json.dumps(doc, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
    print("done:", len(data["images"]), "images,", len(doc["images"]), "case images,", len(doc["cases"]), "cases")


if __name__ == "__main__":
    main()
