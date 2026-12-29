#!/usr/bin/env python3
"""Build draft point-landmark annotations for OrthoScope 2.0.

Full outlines are only available for three X-rays. To extend interactive
identification without inventing boundaries, this script adds precise POINT
landmarks (a marker at one named anatomical location) to additional public
reference images. Landmarks are clearly distinguishable from outlines in the
viewer and in the data (`kind: "landmark"`). They are unreviewed drafts.

Coordinates below are normalized (0-1) and converted to source-image pixels.
They were placed by inspecting the public image and its source description.
Run from the repository root:
    python scripts/dev/build_landmarks.py
Then run the frontend tests.
"""
from __future__ import annotations

import json
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
ANN = ROOT / "frontend" / "lib" / "annotations.json"
REF = ROOT / "frontend" / "lib" / "referenceImagesData.json"

GENERATED = "2026-12-29"
METHOD = "manual-landmark-unreviewed"
NOTICE = (
    "Draft outlines and draft landmark points for education. OrthoScope has not medically reviewed these labels. "
    "Landmark markers identify one approximate anatomical point, not a boundary. They are not for diagnosis."
)

# (id, name, commonName, registryId, note, x, y)
LANDMARKS: dict[str, list[tuple[str, str, str, str, str, float, float]]] = {
    "chest-pa": [
        ("trachea", "Trachea", "Windpipe", "trachea", "The air-filled tube in the midline of the upper chest, seen as a darker vertical column.", 0.500, 0.225),
        ("aortic-knob", "Aortic knob", "Aortic arch", "aorta", "The rounded bump on the upper left border of the heart shadow, formed by the arch of the aorta.", 0.585, 0.350),
        ("heart", "Heart (cardiac silhouette)", "Heart shadow", "heart", "The heart fills the center-left of the chest and forms the cardiac silhouette. Its shadow is not the same as the heart's outer surface.", 0.560, 0.600),
        ("right-lung-field", "Right lung field", "Right lung", "lungs", "The air-filled right lung field lies on the viewer's left in a standard PA chest image.", 0.280, 0.450),
        ("left-lung-field", "Left lung field", "Left lung", "lungs", "The air-filled left lung field lies on the viewer's right in a standard PA chest image.", 0.730, 0.450),
        ("right-hemidiaphragm", "Right hemidiaphragm", "Right diaphragm dome", "diaphragm", "The dome of muscle below the right lung. It normally sits slightly higher than the left.", 0.300, 0.800),
        ("left-hemidiaphragm", "Left hemidiaphragm", "Left diaphragm dome", "diaphragm", "The dome of muscle below the left lung; the stomach bubble sits just below it.", 0.680, 0.820),
        ("right-clavicle", "Right clavicle", "Right collarbone", "clavicle", "The right collarbone crosses the top of the right chest.", 0.240, 0.150),
        ("left-clavicle", "Left clavicle", "Left collarbone", "clavicle", "The left collarbone crosses the top of the left chest.", 0.760, 0.150),
    ],
    "shoulder-grashey": [
        ("humeral-head", "Humeral head", "Ball of the shoulder joint", "humeral_head", "The rounded upper end of the humerus. It meets the glenoid of the scapula.", 0.370, 0.320),
        ("greater-tuberosity", "Greater tuberosity", "Outer shoulder bump", "greater_tuberosity", "The outer bump of the proximal humerus where rotator cuff tendons attach.", 0.250, 0.290),
        ("glenoid", "Glenoid", "Shoulder socket", "glenoid", "The shallow socket on the scapula that holds the humeral head.", 0.570, 0.330),
        ("acromion", "Acromion", "Top of the shoulder blade", "acromion", "The flat bony roof over the shoulder joint, formed by the scapula.", 0.580, 0.140),
        ("clavicle", "Clavicle", "Collarbone", "clavicle", "The collarbone runs across the top of the shoulder toward the acromion.", 0.740, 0.150),
        ("proximal-humerus", "Proximal humerus", "Upper arm bone", "humerus", "The upper part of the humerus below the head.", 0.360, 0.550),
        ("scapular-body", "Scapular body", "Shoulder blade", "scapula", "The flat body of the scapula behind the rib cage.", 0.670, 0.460),
    ],
    "foot-dorsoplantar": [
        ("talus", "Talus", "Ankle bone", "talus", "The talus sits at the top of the foot and forms the ankle joint with the tibia and fibula.", 0.410, 0.720),
        ("calcaneus", "Calcaneus", "Heel bone", "calcaneus", "The large heel bone below and behind the talus.", 0.440, 0.860),
        ("navicular", "Navicular", "Inner midfoot bone", "navicular", "The boat-shaped bone on the inner side of the midfoot, in front of the talus.", 0.380, 0.665),
        ("cuboid", "Cuboid", "Outer midfoot bone", "cuboid", "The cube-shaped bone on the outer side of the midfoot, in front of the calcaneus.", 0.580, 0.680),
        ("cuneiforms", "Cuneiform bones", "Midfoot bones", "cuneiforms", "Three wedge-shaped bones between the navicular and the first three metatarsals.", 0.340, 0.610),
        ("first-metatarsal", "First metatarsal", "Big toe long bone", "metatarsals", "The first metatarsal is the thick bone leading to the big toe.", 0.280, 0.420),
        ("fifth-metatarsal-base", "Fifth metatarsal base", "Outer foot bump", "metatarsals", "The base of the fifth metatarsal is the bony bump on the outer edge of the midfoot.", 0.590, 0.530),
        ("fifth-metatarsal", "Fifth metatarsal", "Little toe long bone", "metatarsals", "The fifth metatarsal leads to the little toe on the outer side of the foot.", 0.610, 0.460),
        ("great-toe-proximal-phalanx", "Great toe proximal phalanx", "Big toe first bone", "toe_phalanges", "The first of the two toe bones in the big toe.", 0.230, 0.190),
        ("great-toe-distal-phalanx", "Great toe distal phalanx", "Big toe tip", "toe_phalanges", "The tip bone of the big toe.", 0.220, 0.080),
    ],
    "cervical-spine-lateral": [
        ("atlas-c1", "Atlas (C1)", "First neck vertebra", "cervical_spine", "The first cervical vertebra supports the skull.", 0.320, 0.125),
        ("axis-c2", "Axis (C2) and dens", "Second neck vertebra", "cervical_spine", "The second cervical vertebra has a peg (the dens) that acts as a pivot for the atlas.", 0.340, 0.185),
        ("c3", "Vertebra C3", "Third neck vertebra", "cervical_spine", "The third cervical vertebral body.", 0.315, 0.265),
        ("c4", "Vertebra C4", "Fourth neck vertebra", "cervical_spine", "The fourth cervical vertebral body.", 0.320, 0.335),
        ("c5", "Vertebra C5", "Fifth neck vertebra", "cervical_spine", "The fifth cervical vertebral body.", 0.325, 0.405),
        ("c6", "Vertebra C6", "Sixth neck vertebra", "cervical_spine", "The sixth cervical vertebral body.", 0.335, 0.475),
        ("c7", "Vertebra C7", "Seventh neck vertebra", "cervical_spine", "The seventh cervical vertebra, at the base of the neck.", 0.350, 0.550),
        ("c3-c4-disc", "C3–C4 disc space", "Cervical disc", "intervertebral_discs", "The gap between two vertebral bodies where the intervertebral disc sits.", 0.318, 0.300),
        ("c6-c7-disc", "C6–C7 disc space", "Cervical disc", "intervertebral_discs", "The disc space between C6 and C7.", 0.342, 0.512),
        ("c2-spinous-process", "C2 spinous process", "Bony back bump", "cervical_spine", "The large bony projection at the back of the second cervical vertebra.", 0.550, 0.300),
    ],
    "brain-mri-t1": [
        ("frontal-lobe", "Frontal lobe", "Front part of the brain", "frontal_lobe", "The frontal lobe sits at the front of the brain, at the top of this axial image.", 0.360, 0.290),
        ("occipital-lobe", "Occipital lobe", "Back part of the brain", "occipital_lobe", "The occipital lobe sits at the back of the brain, at the bottom of this axial image.", 0.420, 0.800),
        ("lateral-ventricle", "Lateral ventricle", "Fluid space in the brain", "lateral_ventricle", "The lateral ventricles contain cerebrospinal fluid, which looks dark on T1-weighted MRI.", 0.440, 0.400),
        ("cerebral-cortex", "Cerebral cortex", "Outer brain layer", "cerebral_cortex", "The folded outer layer of the brain, mostly gray matter.", 0.246, 0.550),
        ("cerebral-white-matter", "Cerebral white matter", "Inner brain tissue", "cerebral_white_matter", "White matter lies under the cortex and looks lighter than gray matter on T1-weighted MRI.", 0.320, 0.430),
        ("thalamus", "Thalamus", "Deep relay center", "thalamus", "The thalamus is a paired deep gray-matter structure beside the third ventricle.", 0.440, 0.530),
        ("scalp", "Scalp fat", "Subcutaneous fat", "scalp", "Fat under the skin of the scalp looks bright on T1-weighted MRI.", 0.456, 0.135),
        ("skull-vault", "Skull vault", "Bone of the skull", "skull", "The skull bones enclose the brain and appear dark on MRI because they contain little water or fat.", 0.544, 0.170),
        ("falx-cerebri", "Falx cerebri", "Midline fold", "falx_cerebri", "The falx cerebri is the fold of dura that runs between the two cerebral hemispheres.", 0.500, 0.240),
    ],
    "wrist-dorsoplantar": [
        ("scaphoid", "Scaphoid", "Boat-shaped wrist bone", "scaphoid", "The scaphoid is on the thumb side of the wrist and bridges the two carpal rows.", 0.640, 0.490),
        ("lunate", "Lunate", "Crescent-shaped wrist bone", "lunate", "The lunate sits in the center of the proximal carpal row, between the scaphoid and triquetrum.", 0.490, 0.540),
        ("triquetrum", "Triquetrum", "Inner wrist bone", "triquetrum", "The triquetrum sits on the little-finger side of the proximal carpal row.", 0.370, 0.430),
        ("pisiform", "Pisiform", "Small pea-shaped bone", "pisiform", "The pisiform is a small sesamoid bone within a tendon, lying over the triquetrum on this view.", 0.330, 0.420),
        ("trapezium", "Trapezium", "Thumb-base wrist bone", "trapezium", "The trapezium sits at the base of the thumb and forms a saddle joint with the first metacarpal.", 0.790, 0.280),
        ("trapezoid", "Trapezoid", "Wrist bone", "trapezoid", "The trapezoid is a small bone in the distal carpal row, beside the trapezium.", 0.630, 0.280),
        ("capitate", "Capitate", "Central wrist bone", "capitate", "The capitate is the largest carpal bone and sits in the center of the wrist.", 0.490, 0.350),
        ("hamate", "Hamate", "Hook-shaped wrist bone", "hamate", "The hamate sits on the little-finger side of the distal carpal row and has a hook on its palm side.", 0.340, 0.290),
        ("distal-radius", "Distal radius", "Outer forearm bone end", "radius", "The distal radius is the wide end of the radius that forms most of the wrist joint.", 0.570, 0.680),
        ("distal-ulna", "Distal ulna", "Inner forearm bone end", "ulna", "The distal ulna is the narrower end of the ulna, on the little-finger side of the wrist.", 0.290, 0.680),
        ("ulnar-styloid", "Ulnar styloid", "Bony tip of the ulna", "ulnar_styloid", "The small bony projection at the outer end of the distal ulna.", 0.240, 0.560),
    ],
    "elbow-ap": [
        ("distal-humerus", "Distal humerus", "Lower end of upper arm bone", "humerus", "The wide lower end of the humerus forms the upper part of the elbow joint.", 0.530, 0.250),
        ("lateral-epicondyle", "Lateral epicondyle", "Outer elbow bump", "lateral_epicondyle", "The lateral epicondyle is the outer bony bump of the distal humerus.", 0.240, 0.310),
        ("medial-epicondyle", "Medial epicondyle", "Inner elbow bump", "medial_epicondyle", "The medial epicondyle is the inner bony bump of the distal humerus.", 0.670, 0.380),
        ("radial-head", "Radial head", "Top of the radius", "radius", "The disc-shaped top of the radius meets the humerus at the elbow joint.", 0.300, 0.440),
        ("radial-neck", "Radial neck", "Narrow part below the radial head", "radius", "The radial neck is the narrowed part of the radius just below the head.", 0.290, 0.540),
        ("olecranon", "Olecranon", "Point of the elbow", "ulna", "The olecranon is the bony point of the elbow, part of the ulna.", 0.460, 0.390),
        ("elbow-joint-space", "Elbow joint space", "Joint gap", "elbow_joint", "The narrow gap between the humerus above and the radius and ulna below.", 0.390, 0.440),
        ("radial-shaft", "Radial shaft", "Middle of the radius", "radius", "The long shaft of the radius runs down the thumb side of the forearm.", 0.330, 0.750),
        ("ulnar-shaft", "Ulnar shaft", "Middle of the ulna", "ulna", "The long shaft of the ulna runs down the little-finger side of the forearm.", 0.490, 0.750),
    ],
    "ankle-frontal": [
        ("distal-tibia", "Distal tibia", "Lower end of the shin bone", "tibia", "The distal tibia forms the roof of the ankle joint.", 0.380, 0.450),
        ("medial-malleolus", "Medial malleolus", "Inner ankle bump", "medial_malleolus", "The medial malleolus is the inner bony bump of the ankle, part of the tibia.", 0.220, 0.680),
        ("distal-fibula", "Distal fibula", "Lower end of the outer leg bone", "fibula", "The distal fibula runs along the outer side of the ankle.", 0.730, 0.450),
        ("lateral-malleolus", "Lateral malleolus", "Outer ankle bump", "lateral_malleolus", "The lateral malleolus is the outer bony bump of the ankle, part of the fibula.", 0.780, 0.680),
        ("talus", "Talus", "Ankle bone", "talus", "The dome of the talus fits into the ankle socket formed by the tibia and fibula.", 0.470, 0.700),
        ("tibiotalar-joint", "Tibiotalar joint space", "Ankle joint gap", "ankle_joint", "The narrow gap between the tibia above and the talus below.", 0.400, 0.625),
        ("calcaneus", "Calcaneus", "Heel bone", "calcaneus", "The calcaneus lies below the talus and forms the heel.", 0.350, 0.920),
    ],
    "pelvis-ap": [
        ("right-iliac-wing", "Right iliac wing", "Right hip blade", "ilium_right", "The broad right wing of the ilium is on the viewer's left in a standard AP image.", 0.250, 0.270),
        ("left-iliac-wing", "Left iliac wing", "Left hip blade", "ilium_left", "The broad left wing of the ilium is on the viewer's right in a standard AP image.", 0.760, 0.270),
        ("sacrum", "Sacrum", "Base of the spine", "sacrum", "The sacrum is the triangle of fused vertebrae between the two hip bones.", 0.500, 0.360),
        ("right-sacroiliac-joint", "Right sacroiliac joint", "Right SI joint", "sacroiliac_joint_right", "The joint between the sacrum and the right ilium.", 0.400, 0.350),
        ("left-sacroiliac-joint", "Left sacroiliac joint", "Left SI joint", "sacroiliac_joint_left", "The joint between the sacrum and the left ilium.", 0.600, 0.350),
        ("right-acetabulum", "Right acetabulum", "Right hip socket", "acetabulum_right", "The cup-shaped socket of the right hip joint.", 0.300, 0.630),
        ("left-acetabulum", "Left acetabulum", "Left hip socket", "acetabulum_left", "The cup-shaped socket of the left hip joint.", 0.710, 0.630),
        ("right-femoral-head", "Right femoral head", "Right ball of hip", "femoral_head_right", "The rounded head of the right femur fits into the acetabulum.", 0.290, 0.665),
        ("left-femoral-head", "Left femoral head", "Left ball of hip", "femoral_head_left", "The rounded head of the left femur fits into the acetabulum.", 0.710, 0.665),
        ("right-femoral-neck", "Right femoral neck", "Right neck of thigh bone", "femoral_neck_right", "The narrowed part of the right femur below the head.", 0.220, 0.720),
        ("left-femoral-neck", "Left femoral neck", "Left neck of thigh bone", "femoral_neck_left", "The narrowed part of the left femur below the head.", 0.800, 0.720),
        ("right-greater-trochanter", "Right greater trochanter", "Right outer hip bump", "greater_trochanter_right", "The large bony bump on the outer side of the right proximal femur.", 0.140, 0.720),
        ("left-greater-trochanter", "Left greater trochanter", "Left outer hip bump", "greater_trochanter_left", "The large bony bump on the outer side of the left proximal femur.", 0.890, 0.740),
        ("pubic-symphysis", "Pubic symphysis", "Front joint of the pelvis", "pubic_symphysis", "The joint where the two pubic bones meet in the front of the pelvis.", 0.500, 0.840),
        ("right-obturator-foramen", "Right obturator foramen", "Right pelvic opening", "obturator_foramen_right", "The large opening in the lower right hip bone.", 0.370, 0.830),
        ("left-obturator-foramen", "Left obturator foramen", "Left pelvic opening", "obturator_foramen_left", "The large opening in the lower left hip bone.", 0.630, 0.830),
    ],
    "skull-modern-lateral": [
        ("cranial-vault", "Cranial vault", "Skull cap", "skull", "The curved bones that enclose and protect the brain.", 0.450, 0.250),
        ("mandible", "Mandible", "Lower jaw", "mandible", "The lower jaw bone holds the lower teeth and moves at the jaw joint.", 0.830, 0.820),
        ("cervical-spine", "Cervical spine", "Neck spine", "cervical_spine", "The seven neck vertebrae sit below the skull.", 0.420, 0.830),
        ("skull-base", "Skull base", "Bottom of the skull", "skull", "The bones that support the brain at the base of the skull.", 0.550, 0.620),
    ],
}


def main() -> None:
    ann = json.loads(ANN.read_text(encoding="utf-8"))
    refs = {img["id"]: img for img in json.loads(REF.read_text(encoding="utf-8"))["images"]}

    for image_id, items in LANDMARKS.items():
        ref = refs.get(image_id)
        if ref is None:
            raise RuntimeError(f"unknown reference image: {image_id}")
        structures = []
        for sid, name, common, registry_id, note, nx, ny in items:
            structures.append(
                {
                    "id": sid,
                    "name": name,
                    "commonName": common,
                    "registryId": registry_id,
                    "region": ref["region"],
                    "note": note,
                    "certainty": "draft",
                    "overlap": False,
                    "method": METHOD,
                    "kind": "landmark",
                    "point": [round(nx * ref["width"], 1), round(ny * ref["height"], 1)],
                    "labelAnchor": [round(nx * ref["width"], 1), round(ny * ref["height"], 1)],
                    "points": [],
                }
            )
        ann["images"][image_id] = {
            "imageId": image_id,
            "file": ref["file"],
            "width": ref["width"],
            "height": ref["height"],
            "annotationMethod": METHOD,
            "sourceLabel": "Point landmarks placed by inspecting the public image and its source description. Not medically reviewed.",
            "structures": structures,
        }

    # Existing outlines get an explicit kind so consumers never infer geometry.
    for image in ann["images"].values():
        for structure in image["structures"]:
            if structure.get("kind") != "landmark" and structure.get("points"):
                structure.setdefault("kind", "outline")

    if METHOD not in ann["allowedMethods"]:
        ann["allowedMethods"].append(METHOD)
    ann["notice"] = NOTICE
    ann["generated"] = GENERATED
    ANN.write_text(json.dumps(ann, indent=1, ensure_ascii=False) + "\n", encoding="utf-8")
    total = sum(len(img["structures"]) for img in ann["images"].values())
    print(f"annotations: {len(ann['images'])} images, {total} annotations ({sum(1 for i in ann['images'].values() if i['annotationMethod'] == METHOD)} landmark images)")


if __name__ == "__main__":
    main()
