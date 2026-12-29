#!/usr/bin/env python3
"""Second-pass Wikimedia Commons acquisition for OrthoScope 2.0.

Reads candidate files that were downloaded for review (in --src), checks every
licence and author through the Commons API (cached in --cache), processes the
images (optional crop, grayscale, max side), copies them into
frontend/public/reference-images/{pass2,cases}/ and rewrites the metadata:

  frontend/lib/referenceImagesData.json   (normal-anatomy reference images)
  frontend/lib/casesData.json             (documented pathology cases)

The script is deterministic. Run it only when the curated lists or source
files change, then run tests/test_reference_images.py.
"""
from __future__ import annotations

import argparse
import io
import json
import re
import time
import urllib.parse
import urllib.request
from pathlib import Path

import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parents[2]
PUBLIC = ROOT / "frontend" / "public"
REF = PUBLIC / "reference-images"
DATA_PATH = ROOT / "frontend" / "lib" / "referenceImagesData.json"
CASES_PATH = ROOT / "frontend" / "lib" / "casesData.json"
API = "https://commons.wikimedia.org/w/api.php"
UA = {"User-Agent": "OrthoScopeEducation/2.0 (licence verification; orthoscope28@gmail.com)"}
GENERATED = "2026-12-29"
REVIEW_NOTE = "Not medically reviewed by OrthoScope."


def clean(value: str) -> str:
    text = re.sub(r"<[^>]+>", "", value or "")
    return " ".join(text.split())


def norm_title(title: str) -> str:
    return re.sub(r"[^a-z0-9]", "", title.replace("File:", "").lower())


# --------------------------------------------------------------------------- data
# fmt: off
NORMAL = [
    dict(id="skull-lateral", title="Skull", subtitle="Lateral view (historical print)", region="Skull", modality="X-ray",
         sourceFile="Fletcher Oxycephaly 23.jpg", structures=["skull", "mandible", "cervical_spine"], maxSide=1100,
         description="Lateral skull radiograph of a normal adult, reproduced from the 1924 medical textbook 'Oxycephaly' by H. Morley Fletcher. The print shows visible grid marks and less detail than a modern digital radiograph; it is included as a historical normal example.",
         note="Historical normal adult skull radiograph, as labelled by the source. " + REVIEW_NOTE),
    dict(id="jaw-panoramic", title="Jaw", subtitle="Panoramic view (orthopantomogram)", region="Jaw", modality="X-ray",
         sourceFile="Dental Panorama X-ray.jpg", structures=["mandible", "skull"], maxSide=1100,
         desc_from_source=True),
    dict(id="brain-ct-axial", title="Brain", subtitle="CT, axial plane", region="Brain", modality="CT",
         sourceFile="CT of a normal brain, axial 20.png", structures=["skull"], maxSide=1100, autoCrop=True, fmt="PNG",
         description="Computed tomography (CT) of a normal head without contrast, axial plane, 4 mm slice thickness, at the level of the lateral ventricles. The localizer inset of the source image was cropped away. Source: Mikael Häggström, M.D."),
    dict(id="brain-ct-coronal", title="Brain", subtitle="CT, coronal plane", region="Brain", modality="CT",
         sourceFile="CT of a normal brain, coronal 29.png", structures=["skull"], maxSide=1100, autoCrop=True, fmt="PNG",
         description="Computed tomography (CT) of a normal head without contrast, coronal plane, 4 mm slice thickness, showing the brain, skull and nasal cavity. The localizer inset of the source image was cropped away. Source: Mikael Häggström, M.D."),
    dict(id="brain-ct-sagittal", title="Brain", subtitle="CT, sagittal plane", region="Brain", modality="CT",
         sourceFile="CT of a normal brain, sagittal 20.png", structures=["skull"], maxSide=1100, autoCrop=True, fmt="PNG",
         description="Computed tomography (CT) of a normal head without contrast, sagittal plane, 4 mm slice thickness, showing the brain, skull, face and upper neck. The localizer inset of the source image was cropped away. Source: Mikael Häggström, M.D."),
    dict(id="brain-mri-t1", title="Brain", subtitle="MRI, T1-weighted axial", region="Brain", modality="MRI",
         sourceFile="MRI Brain T1 Axial (11).jpg", structures=["skull"], maxSide=1100,
         description="Axial T1-weighted MRI of a normal brain at the level of the lateral ventricles. Fat and white matter look brighter than fluid, and cerebrospinal fluid in the ventricles is dark."),
    dict(id="brain-mri-t2", title="Brain", subtitle="MRI, T2-weighted axial", region="Brain", modality="MRI",
         sourceFile="MRI Brain T2 Axial (11).jpg", structures=["skull"], maxSide=1100,
         description="Axial T2-weighted MRI of a normal brain at the same slice level as the T1 image. Fluid, such as cerebrospinal fluid in the ventricles, looks bright; fat looks darker than on T1."),
    dict(id="chest-lateral", title="Chest", subtitle="Lateral view", region="Chest", modality="X-ray",
         sourceFile="Normal lateral chest radiograph (X-ray).jpg", structures=["ribs", "thoracic_spine", "sternum", "shoulder_joint"], maxSide=1100,
         description="Normal lateral chest radiograph of the same 21-year-old woman as the PA chest radiograph in this library. The source reports that it was taken after a collision during a football game and that no acute chest injury was found."),
    dict(id="lumbar-spine-ap", title="Lumbar spine", subtitle="Anteroposterior (AP) view", region="Lumbar spine", modality="X-ray",
         sourceFile="AP lumbar xray.jpg", structures=["lumbar_spine", "sacrum", "vertebral_column", "pelvis", "hip_joint"], maxSide=1100,
         desc_from_source=True),
    dict(id="lumbar-spine-lateral", title="Lumbar spine", subtitle="Lateral view", region="Lumbar spine", modality="X-ray",
         sourceFile="Lateral lumbar x ray.jpg", structures=["lumbar_spine", "sacrum", "vertebral_column"], maxSide=1100,
         desc_from_source=True),
    dict(id="shoulder-axial", title="Shoulder", subtitle="Axial view", region="Shoulder", modality="X-ray",
         sourceFile="Tuberositas deltoidea humeri 55M - CR - 001.jpg", structures=["shoulder_joint", "humerus", "scapula", "clavicle"], maxSide=1100,
         description="Axial radiograph of the shoulder of a 55-year-old. It shows a prominent deltoid tuberosity on the humerus, a normal variant and not a fracture. The source description is in German; it is translated here."),
    dict(id="shoulder-mri-sublabral", title="Shoulder", subtitle="MRI arthrography, PD and T1 fat-suppressed coronal", region="Shoulder", modality="MRI",
         sourceFile="MRI. Anterior sublabral recess..jpg", structures=["shoulder_joint", "scapula", "humerus"], maxSide=1100,
         description="Two coronal MRI slices of one shoulder after contrast injection: proton density fat-suppressed (top) and T1 fat-suppressed (bottom). The arrows mark an anterior sublabral recess, a normal variant where the labrum is loosely attached at the front of the glenoid. A normal variant, not a tear."),
    dict(id="shoulder-mri-buford", title="Shoulder", subtitle="MRI, axial T1 (Buford complex)", region="Shoulder", modality="MRI",
         sourceFile="MRI. Buford complex..jpg", structures=["shoulder_joint", "scapula", "humerus"], maxSide=1100,
         description="Two axial T1-weighted MRI slices of one shoulder. The arrows mark a Buford complex: the front (anterior) labrum is absent and the middle glenohumeral ligament is thick, like a cord. A normal variant, not a Bankart tear."),
    dict(id="humerus", title="Upper arm", subtitle="Radiograph, proximal humerus", region="Upper arm", modality="X-ray",
         sourceFile="Prominente Tuberositas deltoidea Humeri 48M - CR - 001.jpg", structures=["humerus", "shoulder_joint"], maxSide=1100,
         description="Radiograph of the proximal humerus of a 48-year-old. It shows a prominent deltoid tuberosity (the rough patch where the deltoid muscle attaches), a normal variant. The source description is in German; it is translated here."),
    dict(id="hand-lateral", title="Hand", subtitle="Lateral view", region="Hand", modality="X-ray",
         sourceFile="X-ray of normal hand by lateral projection.jpg", structures=["hand", "metacarpals", "hand_phalanges", "wrist"], maxSide=1100,
         desc_from_source=True),
    dict(id="hand-oblique", title="Hand", subtitle="Oblique view", region="Hand", modality="X-ray",
         sourceFile="X-ray of normal hand by oblique projection.jpg", structures=["hand", "metacarpals", "hand_phalanges", "thumb", "wrist"], maxSide=1100,
         desc_from_source=True),
    dict(id="finger", title="Fingers", subtitle="Radiograph, fifth finger", region="Fingers", modality="X-ray",
         sourceFile="Nutritialkanal Grundphalanx D5 33M - CR - 001.jpg", structures=["hand_phalanges", "hand"], maxSide=1100,
         description="Two radiographs of the fifth finger of a 33-year-old. A thin dark line in the proximal phalanx is a nutrient canal (the channel for a blood vessel), a normal variant that should not be mistaken for a fracture. The source description is in German; it is translated here."),
    dict(id="pelvis-ap", title="Pelvis", subtitle="Anteroposterior (AP) view", region="Pelvis", modality="X-ray",
         sourceFile="X-ray of the pelvis of an 18 year old male - case 1 - anteroposterior.jpg", structures=["pelvis", "hip_joint", "sacrum", "femur", "lumbar_spine"], maxSide=1100,
         description="Anteroposterior (AP) radiograph of a normal pelvis of an 18-year-old man. Source: UC San Diego Health Department of Radiology (public domain).",
         author="UC San Diego Health Department of Radiology",
         license="Public domain (US medical imaging, VRT permission)", licenseUrl="https://creativecommons.org/publicdomain/mark/1.0/",
         attribution="UC San Diego Health Department of Radiology (Wikimedia Commons), public domain, Wikimedia VRT ticket 2018030210000886",
         desc_from_source=True),
    dict(id="hip-normal", title="Hip", subtitle="Anteroposterior view", region="Hip", modality="X-ray",
         sourceFile="X-ray normal hip.jpg", structures=["hip_joint", "femur", "pelvis"], maxSide=1100,
         description="Anteroposterior radiograph of a normal hip. The source gives no further clinical details.",
         desc_from_source=False,
         note_extra="The source image is small (330 x 280 pixels), so fine bone detail is limited. " + REVIEW_NOTE),
    dict(id="femur", title="Femur", subtitle="Radiograph of the femur", region="Femur", modality="X-ray",
         sourceFile="Left femur before myeloma.jpg", structures=["femur", "hip_joint", "knee_joint"], maxSide=1100,
         desc_from_source=True),
    dict(id="tibia", title="Lower leg", subtitle="Radiograph, tibia (three views)", region="Lower leg", modality="X-ray",
         sourceFile="Nutritialkanal dorsal in der Tibia 18W - CR - 001.jpg", structures=["tibia", "fibula", "knee_joint", "ankle_joint"], maxSide=1100,
         description="Three radiographs of the lower leg of an 18-year-old woman: anteroposterior, lateral and a magnified lateral view. They show a normal nutrient canal on the back of the tibia, a normal variant. The source description is in German; it is translated here."),
    dict(id="ankle-lateral-oblique", title="Ankle", subtitle="Lateral oblique view", region="Ankle", modality="X-ray",
         sourceFile="X-ray of normal ankle - lateral oblique.jpg", structures=["ankle_joint", "tibia", "fibula", "talus", "calcaneus"], maxSide=1100,
         description="X-ray of the ankle of a 24-year-old man by lateral oblique projection. It was taken to show the posterior (back) border of the tibia. Source: Mikael Häggström."),
    dict(id="foot-lateral", title="Foot", subtitle="Lateral view", region="Foot", modality="X-ray",
         sourceFile="X-ray of normal right foot by lateral projection.jpg", structures=["foot", "talus", "calcaneus", "metatarsals", "toe_phalanges"], maxSide=1100,
         desc_from_source=True),
    dict(id="toe", title="Toes", subtitle="Lateral view, second toe", region="Toes", modality="X-ray",
         sourceFile="X-ray of flexion angle of proximal interphalangeal joint of second toe.jpg", structures=["toe_phalanges", "foot"], maxSide=1100,
         desc_from_source=True),
]

CASE_IMAGES = [
    dict(id="tibial-plateau-xray", caseId="tibial-plateau-fracture", title="Tibial plateau fracture — X-ray", modality="X-ray",
         sourceFile="Lateral Tibial Plateau fracture XRay with Depression.jpg", description="Lateral knee radiograph of a lateral tibial plateau fracture with a depressed articular fragment. The source image does not say which knee or give the patient's age."),
    dict(id="tibial-plateau-ct", caseId="tibial-plateau-fracture", title="Tibial plateau fracture — CT 3D view", modality="CT, 3D bone reconstruction",
         sourceFile="Lateral Tibial Plateau fracture CT with Depression.jpg", description="Three-dimensional CT bone reconstruction of a lateral tibial plateau fracture with depression, from the same case as the X-ray. The source does not include slice images or measurements."),
    dict(id="acl-t1", caseId="acl-tear", title="Torn anterior cruciate ligament — T1 MRI", modality="MRI, T1-weighted",
         sourceFile="MRT VKB-Riss T1.jpg", description="Sagittal T1-weighted MRI of a knee with a torn anterior cruciate ligament (VKB-Riss). The source page gives no clinical details."),
    dict(id="acl-pd", caseId="acl-tear", title="Torn anterior cruciate ligament — PD MRI", modality="MRI, proton density",
         sourceFile="MRT VKB-Riss PDW.jpg", description="Sagittal proton density (PD) MRI of a knee with a torn anterior cruciate ligament, from the same case as the T1 image. The normal dark band of the ligament is interrupted and the ligament looks swollen and irregular."),
    dict(id="acl-t1-pd-panel", caseId="acl-tear", title="Torn anterior cruciate ligament — T1 and PD side by side", modality="MRI, T1 (left) and PD (right)",
         sourceFile="VKB-Riss MRT T1 PDW sag.jpg", description="One side-by-side image from the source: sagittal T1-weighted MRI on the left and sagittal proton density MRI on the right, showing a torn anterior cruciate ligament."),
    dict(id="baker-cyst-mri", caseId="baker-cyst", title="Baker cyst — knee MRI", modality="MRI, four views",
         sourceFile="Grosse lobulierte Baker-Zyste an typischer Stelle 26W - MR - 001.jpg", description="Four-panel knee MRI of a 26-year-old woman with a large lobulated Baker cyst between the semimembranosus tendon and the medial head of the gastrocnemius muscle at the back of the knee. The exact MRI weighting is not stated on the source page."),
    dict(id="discoid-meniscus-mri", caseId="discoid-meniscus", title="Discoid meniscus — coronal PD MRI", modality="MRI, proton density coronal",
         sourceFile="Scheibenmeniskus MRT PDW cor.jpg", description="Coronal proton density MRI of a knee showing a discoid meniscus (a thicker, disc-shaped meniscus). The source describes a discoid meniscus, not a tear."),
    dict(id="shoulder-disloc-ap", caseId="shoulder-dislocation", title="Anterior shoulder dislocation — AP view before reduction", modality="X-ray, anteroposterior",
         sourceFile="Shoulder dislocation, anteroposterior before reduction.jpg", description="Anteroposterior X-ray of the left shoulder of a 25-year-old man before reduction. The humeral head lies below and in front of the glenoid (anterior dislocation)."),
    dict(id="shoulder-disloc-y-after", caseId="shoulder-dislocation", title="Shoulder after reduction — Y view", modality="X-ray, scapular Y view",
         sourceFile="Shoulder dislocation, Y-projection after reduction.jpg", description="Scapular Y view of the same left shoulder after the joint was put back in place. The humeral head is centred over the glenoid."),
    dict(id="shoulder-bankart-hillsachs-panel", caseId="shoulder-dislocation", title="Dislocation with Bankart and Hill-Sachs lesions — before and after reduction", modality="X-ray, anteroposterior before and after reduction",
         sourceFile="Shoulder dislocation with Bankart and Hill-Sachs lesion, before and after reduction.jpg", description="Two anteroposterior views of the same left shoulder before and after reduction. The source describes a Bankart lesion (front of the glenoid rim) and a Hill-Sachs lesion (dent in the back of the humeral head) after dislocation."),
    dict(id="bankart-mri", caseId="shoulder-dislocation", title="Bankart lesion — axial shoulder MRI", modality="MRI, axial",
         sourceFile="Bankart Läsion.jpg", description="Axial MRI of a shoulder. The arrow points to a tear of the front (anterior) labrum and glenoid rim, a Bankart lesion, as described by the source."),
    dict(id="hip-fracture-xray", caseId="hip-fracture", title="Hip fracture — AP X-ray", modality="X-ray, anteroposterior",
         sourceFile="Laterale Schenkelhalsfraktur links 44W - CR ap - 001.jpg", description="Anteroposterior X-ray of the left hip of a 44-year-old with a lateral femoral neck fracture, Garden grade III (complete fracture, partly displaced). A calibration ball is included in the image."),
    dict(id="hip-fracture-ct", caseId="hip-fracture", title="Hip fracture — coronal CT", modality="CT, coronal reconstruction",
         sourceFile="CT of mildly compressed hip fracture, annotated.png", description="Coronal CT reconstruction of the hip of a 77-year-old after a fall, with a mildly compressed hip fracture. This image is from a different patient than the X-ray in this case."),
    dict(id="knee-oa-xray", caseId="knee-osteoarthritis", title="Knee osteoarthritis — X-ray", modality="X-ray, AP",
         sourceFile="Osteoarthritis on X-ray.jpg", description="Anteroposterior X-ray of a left knee with osteoarthritis. The source points to osteophytes, narrowed joint space and increased subchondral bone density."),
    dict(id="patella-dislocation", caseId="patellar-dislocation", title="Lateral patellar dislocation — before and after reduction", modality="X-ray, AP before and after reduction",
         sourceFile="Patellaluxation.jpg", description="Two radiographs of the knees of one patient, left before treatment and right after reduction of a lateral patellar dislocation. The source notes that the patella is still displaced slightly outward after reduction."),
    dict(id="elbow-supracondylar-xray", caseId="elbow-supracondylar-fracture", title="Healing supracondylar humeral fracture — child", modality="X-ray, lateral",
         sourceFile="Healing supracondylar fracture.jpg", description="Lateral radiograph of a child's healing supracondylar humeral fracture after closed reduction and pinning, taken three weeks after treatment. Two metal pins are visible."),
    dict(id="achilles-avulsion-xray", caseId="achilles-tendon-rupture", title="Achilles tendon avulsion — lateral ankle X-ray", modality="X-ray, lateral",
         sourceFile="AchillesTendon.jpg", description="Lateral ankle radiograph showing a small bone fragment pulled off the heel where the Achilles tendon attaches (avulsion fracture). The source describes an avulsion fracture of the Achilles tendon."),
    dict(id="achilles-rupture-ultrasound", caseId="achilles-tendon-rupture", title="Achilles tendon rupture — ultrasound and radiograph", modality="Ultrasound, with radiograph inset",
         sourceFile="Achillessehnenruptur Sono.jpg", description="Ultrasound of an Achilles tendon rupture, with a red line marking the gap over several centimetres, next to an ankle radiograph with no fracture or avulsion. This is a different patient from the avulsion X-ray in this case."),
    dict(id="rib-fracture-xray", caseId="rib-fracture", title="Rib fracture — chest X-ray", modality="X-ray, frontal chest",
         sourceFile="PfracturedribX.png", description="Frontal chest X-ray with an arrow pointing to a rib fracture on the left side."),
    dict(id="ankle-fracture-weber", caseId="ankle-fracture", title="Ankle fracture — Danis-Weber classification", modality="X-ray, frontal with coloured overlay",
         sourceFile="Danis–Weber classification on X-ray.jpg", description="Ankle radiograph with coloured areas showing the Danis-Weber classes A, B and C. These classes describe how high the fibula fracture sits in relation to the ankle joint line."),
    dict(id="forearm-fracture-xray", caseId="forearm-fracture", title="Radius and ulna shaft fractures — X-ray", modality="X-ray, forearm",
         sourceFile="FracRadUlna.png", description="Radiograph of midshaft fractures of the radius and ulna."),
]

CASES = [
    dict(id="tibial-plateau-fracture", title="Tibial plateau fracture: X-ray vs CT", shortTitle="Tibial plateau", region="Knee",
         summary="A lateral tibial plateau fracture with a depressed piece of the joint surface. The X-ray shows the fracture line and the step in the joint surface; the CT 3D view shows the shape of the plateau and the depression in three dimensions.",
         findings=["The tibial plateau is the flat top of the shin bone (tibia) that meets the femur in the knee joint.",
                   "A depressed fracture means a piece of the joint surface is pushed down into the bone below.",
                   "X-ray is the first test. CT shows the joint surface and the number of fragments more clearly and helps surgeons plan treatment.",
                   "A 3D CT view is a surface picture made from CT slices, not a new type of scan."],
         pointsToNotice=["On the X-ray, look at the outer (lateral) edge of the tibial plateau and the step under the joint line.",
                         "On the CT 3D view, look at the dent in the plateau surface and compare it with the smooth inner (medial) side."],
         relatedPresetId="knee-views", normalImageIds=["knee-ap", "knee-lateral"],
         disclosure="Both images are by LottieLattes (Wikimedia Commons, CC BY-SA 4.0) and show the same case as described by the source. The CT is a single 3D reconstruction, not a full stack. The source does not give the patient's age, side or mechanism."),
    dict(id="acl-tear", title="Torn anterior cruciate ligament (ACL) on MRI", shortTitle="ACL tear", region="Knee",
         summary="The anterior cruciate ligament (ACL) keeps the shin bone from sliding forward under the thigh bone. On MRI it runs diagonally through the middle of the knee. A torn ACL looks interrupted, swollen and irregular.",
         findings=["These images come from one knee. The T1-weighted image shows anatomy clearly; the proton density (PD) image gives good contrast for ligaments and fluid.",
                   "On the PD image, follow the dark band of the ACL. A normal ACL is a tight, continuous band; here it is interrupted.",
                   "ACL tears often happen during sport when the knee twists or bends sideways. MRI is used to confirm the tear and to look for other injured structures."],
         pointsToNotice=["Find the diagonal dark line of the ACL between the femur and tibia on both images.",
                         "Compare the outline of the ligament on T1 with the PD image. The PD image makes the swollen, irregular ligament easier to see."],
         relatedPresetId="knee-mri-sequences", normalImageIds=["knee-mri-t1", "knee-mri-pd-fs"],
         disclosure="T1, PD and the side-by-side panel are by Hellerhoff (Wikimedia Commons, CC BY-SA 3.0) and come from the same case as described by the source. No PCL, MCL or LCL tear image with a suitable open licence was found for this release."),
    dict(id="baker-cyst", title="Baker cyst and MRI weighting", shortTitle="Baker cyst", region="Knee",
         summary="A Baker cyst is a fluid-filled sac at the back of the knee, between two muscles. Its brightness on MRI depends on the sequence (weighting): fluid is bright on T2-weighted images and dark on T1-weighted images.",
         findings=["A Baker cyst sits between the tendon of the semimembranosus muscle and the medial head of the gastrocnemius muscle.",
                   "On fluid-sensitive sequences (such as T2 or PD fat-suppressed) a cyst is bright, because it contains fluid.",
                   "On T1-weighted images fluid is dark and fat is bright. A cyst can then be hard to separate from the surrounding tissue without a fluid-sensitive sequence.",
                   "The source image is a four-panel MRI of a large lobulated Baker cyst. The source page does not state the exact sequence of each panel, so no image here is labelled T1 or T2."],
         pointsToNotice=["Look at the multilobulated bright structure at the back of the knee on the panel where it stands out best.",
                         "Then open the knee MRI comparison (normal knee, T1 vs PD fat-suppressed) to see how fat, fluid and ligament change brightness between sequences."],
         relatedPresetId="knee-mri-sequences", normalImageIds=["knee-mri-t1", "knee-mri-pd-fs"],
         disclosure="The Baker cyst image is by Hellerhoff (Wikimedia Commons, CC BY-SA 4.0), a 26-year-old woman, as described by the source. The weighting of each panel is not recorded in the source, so this case links to a separate normal knee pair for the T1 vs PD teaching point."),
    dict(id="discoid-meniscus", title="Discoid meniscus on MRI", shortTitle="Discoid meniscus", region="Knee",
         summary="A discoid meniscus is a meniscus shaped like a thick disc instead of a C-shaped ring. It covers more of the tibial plateau and is easier to injure. This image is a coronal PD MRI that shows the discoid shape, not a tear.",
         findings=["The menisci are two C-shaped pads of cartilage that spread load across the knee joint.",
                   "On a coronal slice a normal meniscus looks like a small dark triangle at the edge of the joint. A discoid meniscus extends across much of the joint surface.",
                   "The source describes a discoid meniscus. It does not report a tear in this image."],
         pointsToNotice=["Look at the dark band of the meniscus and how far it reaches across the joint space between femur and tibia."],
         normalImageIds=["knee-mri-pd-fs"],
         disclosure="Image by Hellerhoff (Wikimedia Commons, CC BY-SA 3.0), coronal PD MRI of a discoid meniscus as described by the source. No openly licensed, clearly documented meniscus tear image was found for this release."),
    dict(id="shoulder-dislocation", title="Anterior shoulder dislocation with Bankart and Hill-Sachs lesions", shortTitle="Shoulder dislocation", region="Shoulder",
         summary="In an anterior shoulder dislocation the ball of the upper arm bone slips out of the socket, usually forward and down. The injury can tear the labrum at the front of the socket (Bankart lesion) and dent the back of the humeral head (Hill-Sachs lesion).",
         findings=["On the AP view before reduction, the humeral head sits below the glenoid instead of opposite it.",
                   "After reduction, the Y view shows the humeral head centred over the glenoid.",
                   "The labrum is a ring of cartilage around the socket. A Bankart lesion is a tear of its front (anterior) part; the axial MRI shows the arrow at the front of the glenoid.",
                   "A Hill-Sachs lesion is a dent in the back of the humeral head that appears when the head presses against the front edge of the socket during dislocation.",
                   "A normal sublabral recess or a Buford complex can look like a tear at the front of the labrum. Radiologists learn to recognise these normal variants."],
         pointsToNotice=["Compare the AP view before reduction with the AP views after reduction: find the humeral head and the glenoid in each.",
                         "On the axial MRI, find the arrow at the front rim of the glenoid."],
         relatedPresetId="shoulder-ap-axial", normalImageIds=["shoulder-grashey", "shoulder-y", "shoulder-mri-sublabral", "shoulder-mri-buford"],
         disclosure="X-rays are by Mikael Häggström, M.D. (CC0 1.0); the axial MRI is by Braegel (CC BY-SA 3.0), all Wikimedia Commons. The X-rays and the MRI are separate patients. Normal labrum variants are in the Shoulder reference gallery with their own sources."),
    dict(id="hip-fracture", title="Hip fracture: X-ray vs CT", shortTitle="Hip fracture", region="Hip",
         summary="A hip fracture is a break in the top of the femur. The X-ray shows the break in the femoral neck; CT shows the same region in cross-section and helps show how far the bone is compressed.",
         findings=["Hip fractures usually follow a fall in older people, or a high-energy injury in younger people.",
                   "On the AP X-ray, follow the smooth curve of the femoral neck. A break shows as a line or step across it.",
                   "CT gives cross-sectional slices. On the coronal view the fracture line and the compressed bone can be seen from front to back.",
                   "Treatment depends on where the break is and how far it is displaced. Some fractures need a metal implant or a joint replacement."],
         pointsToNotice=["Find the break in the femoral neck on the X-ray, next to the calibration ball.",
                         "On the CT, look for the line across the femoral neck and the change in shape of the head."],
         normalImageIds=["hip-normal", "pelvis-ap"],
         disclosure="X-ray by Hellerhoff (CC BY-SA 4.0), a 44-year-old with a left lateral femoral neck fracture. CT by Mikael Häggström, M.D. (CC0 1.0), a 77-year-old, annotated with an arrow. These are two different patients, not a matched case."),
    dict(id="knee-osteoarthritis", title="Knee osteoarthritis vs a normal knee", shortTitle="Knee osteoarthritis", region="Knee",
         summary="Osteoarthritis is wear of the joint cartilage with changes in the bone below it. On X-ray it shows as less joint space, extra bone at the joint edges (osteophytes) and denser bone under the cartilage.",
         findings=["Cartilage does not show on X-ray. Its thickness is judged from the gap between the femur and tibia.",
                   "Osteophytes are small bony spurs at the edge of the joint.",
                   "Subchondral sclerosis is denser (whiter) bone just below the joint surface.",
                   "Open the normal knee X-ray in Compare to check the same features on a healthy knee."],
         pointsToNotice=["Compare the width of the joint space on the inner side and the outer side of the knee.",
                         "Look for spikes of bone at the edges of the femur and tibia."],
         relatedPresetId="knee-oa-normal", normalImageIds=["knee-ap"],
         disclosure="Case image by James Heilman, MD (Wikimedia Commons, CC BY-SA 4.0), edited version of a knee osteoarthritis X-ray. Normal knee X-ray by Mikael Häggström, M.D. (CC0 1.0). Different people."),
    dict(id="patellar-dislocation", title="Lateral patellar dislocation", shortTitle="Patellar dislocation", region="Knee",
         summary="In a lateral patellar dislocation the kneecap slips out of its groove to the outer side of the knee. The image shows the same patient before and after the kneecap was put back.",
         findings=["The patella sits in a groove on the front of the femur and slides up and down as the knee bends.",
                   "When it dislocates sideways, the knee looks deformed and cannot bend smoothly.",
                   "After reduction the patella usually returns to its groove, but the source notes it was still slightly displaced outward in this patient."],
         pointsToNotice=["On the left image, find the patella and see that it lies to the outer side of the femur.",
                         "On the right image, check that the patella is back in front of the femur."],
         normalImageIds=["knee-ap"],
         disclosure="Image by Hellerhoff (Wikimedia Commons, CC BY-SA 3.0). The source shows the same patient before treatment (left) and after reduction (right)."),
    dict(id="elbow-supracondylar-fracture", title="Supracondylar humeral fracture in a child", shortTitle="Elbow fracture", region="Elbow",
         summary="A supracondylar fracture is a break of the humerus just above the elbow. It is a common elbow fracture in children. This X-ray shows the elbow three weeks after treatment with pins.",
         findings=["The fracture line runs across the humerus above the two condyles, where the bone is thin.",
                   "Treatment can be closed reduction (moving the bone back without surgery) and pinning with metal wires.",
                   "Callus (new bone) forms as the fracture heals, so the outline becomes less sharp over weeks."],
         pointsToNotice=["Find the two bright straight metal pins crossing the humerus above the elbow joint."],
         normalImageIds=["elbow-ap", "elbow-lateral"],
         disclosure="Image by Lindsaydavidson (Wikimedia Commons, CC BY-SA 3.0), as described by the source. A child's elbow, not an adult one."),
    dict(id="achilles-tendon-rupture", title="Achilles tendon rupture", shortTitle="Achilles rupture", region="Ankle",
         summary="The Achilles tendon joins the calf muscles to the heel bone. It can tear in the middle of the tendon, or pull a small piece of bone off the heel. Ultrasound and X-ray show different parts of this injury.",
         findings=["An avulsion fracture means the tendon pulls off a piece of its bony attachment; the lateral ankle X-ray shows the small bone fragment behind the heel.",
                   "An ultrasound scan can show the tendon itself: a rupture appears as a gap or dark break in the tendon fibres.",
                   "Not every Achilles rupture has a bone fragment. A normal X-ray does not rule out a torn tendon, so ultrasound or MRI may be used."],
         pointsToNotice=["Find the small bone fragment at the back of the heel on the X-ray.",
                         "On the ultrasound, look at the red line that marks the gap in the tendon, and at the radiograph inset with no fracture."],
         normalImageIds=["ankle-lateral", "ankle-frontal", "foot-lateral"],
         disclosure="X-ray by Doc James (CC BY-SA 4.0) shows an Achilles avulsion fracture. Ultrasound and radiograph inset by Hellerhoff (CC BY-SA 3.0) show an Achilles tendon rupture with no fracture. Different patients, different tests."),
    dict(id="rib-fracture", title="Rib fracture on chest X-ray", shortTitle="Rib fracture", region="Ribs",
         summary="A rib fracture is a break in one of the bones that curve around the chest. On a chest X-ray it appears as a line or step in the rib, sometimes with a shift in the rib edge.",
         findings=["Ribs overlap with lungs, heart and other ribs on a chest X-ray, so some fractures are hard to see.",
                   "A fracture may show as a sharp step or break in the smooth white edge of the rib.",
                   "Rib fractures often follow a fall or a direct blow to the chest."],
         pointsToNotice=["Follow the arrow to the fracture, then trace the same rib up and down to compare its edges."],
         relatedPresetId="chest-lateral-pa", normalImageIds=["chest-pa", "chest-lateral"],
         disclosure="Case image by James Heilman, MD (Wikimedia Commons, CC BY-SA 3.0). Normal chest X-rays by Mikael Häggström, M.D. (CC0 1.0). Different people."),
    dict(id="ankle-fracture", title="Ankle fracture and the Danis-Weber classification", shortTitle="Ankle fracture", region="Ankle",
         summary="The Danis-Weber classification groups ankle fractures by how high the fibula is broken relative to the ankle joint. The coloured areas on this X-ray show the three classes.",
         findings=["Weber A: the fibula is broken below the level of the ankle joint line. The syndesmosis (the band between tibia and fibula) is usually intact.",
                   "Weber B: the break is at the level of the joint line. The syndesmosis may be partly injured.",
                   "Weber C: the break is above the joint line. The syndesmosis is usually torn, and the ankle is less stable.",
                   "The higher the fracture, the more likely the ankle needs surgery."],
         pointsToNotice=["Find the ankle joint line, then compare it with the coloured zones on the fibula."],
         normalImageIds=["ankle-frontal", "ankle-lateral"],
         disclosure="Image by Mikael Häggström, M.D. (Wikimedia Commons, CC0 1.0). The coloured zones are drawn by the author to explain the classification."),
    dict(id="forearm-fracture", title="Radius and ulna shaft fractures", shortTitle="Forearm fracture", region="Forearm",
         summary="The radius and ulna are the two bones of the forearm. Both have broken across their middle part (midshaft) in this X-ray.",
         findings=["The radius is on the thumb side; the ulna is on the little-finger side.",
                   "Fractures of both bones change the shape of the forearm and can affect how the hand rotates.",
                   "A normal forearm X-ray is not yet in this library. The wrist and elbow X-rays show the ends of both bones."],
         pointsToNotice=["Find both breaks. Compare the line-up of the two bone ends above and below each break."],
         normalImageIds=["wrist-dorsoplantar", "elbow-ap"],
         disclosure="Image by James Heilman, MD (Wikimedia Commons, CC BY-SA 4.0): midshaft fractures of the radius and ulna. The source gives no patient details."),
]
# fmt: on


# --------------------------------------------------------------------------- helpers
def api_get(params: dict) -> dict:
    query = urllib.parse.urlencode({**params, "format": "json", "maxlag": "5"})
    req = urllib.request.Request(f"{API}?{query}", headers=UA)
    with urllib.request.urlopen(req, timeout=45) as res:
        return json.load(res)


def fetch_meta(titles: list[str], cache_path: Path) -> dict:
    cache: dict = json.loads(cache_path.read_text()) if cache_path.exists() else {}
    dirty = False
    for title in titles:
        if title in cache and cache[title].get("license"):
            continue
        for attempt in range(5):
            try:
                data = api_get({"action": "query", "titles": title, "prop": "imageinfo",
                                "iiprop": "url|size|mime|extmetadata"})
                page = list(data["query"]["pages"].values())[0]
                if "missing" in page:
                    raise RuntimeError(f"missing on Commons: {title}")
                ii = page["imageinfo"][0]
                em = ii.get("extmetadata", {})
                cache[title] = {
                    "title": title,
                    "license": clean(em.get("LicenseShortName", {}).get("value", "")),
                    "licenseUrl": clean(em.get("LicenseUrl", {}).get("value", "")),
                    "artist": clean(em.get("Artist", {}).get("value", "")),
                    "desc": clean(em.get("ImageDescription", {}).get("value", "")),
                    "url": ii["url"].split("?")[0],
                    "page": ii["descriptionurl"].split("?")[0],
                    "width": ii["width"],
                    "height": ii["height"],
                }
                dirty = True
                print("meta ok", title, "|", cache[title]["license"], flush=True)
                time.sleep(2.2)
                break
            except Exception as exc:  # noqa: BLE001
                print("meta retry", attempt, title, exc, flush=True)
                time.sleep(8 * (attempt + 1))
        else:
            if title not in cache:
                raise RuntimeError(f"could not fetch metadata for {title}")
    if dirty:
        cache_path.write_text(json.dumps(cache, indent=1, ensure_ascii=False))
    return cache


def find_local(src: Path, title: str) -> Path | None:
    """Match a reviewed local file to its Commons title (exact first, then a close prefix)."""
    want = norm_title(re.sub(r"\.(jpg|jpeg|png)$", "", title.replace("File:", ""), flags=re.I))
    if not src.exists():
        return None
    candidates = [p for p in src.iterdir() if p.is_file() and p.suffix.lower() in {"", ".jpg", ".jpeg", ".png"}]
    for p in candidates:
        if norm_title(p.stem) == want:
            return p
    best, best_score = None, 0.0
    for p in candidates:
        stem = norm_title(p.stem)
        if not stem:
            continue
        common = 0
        for a, b in zip(stem, want):
            if a != b:
                break
            common += 1
        score = common / max(1, min(len(stem), len(want)))
        if common >= 12 and abs(len(stem) - len(want)) <= 12 and score > best_score:
            best, best_score = p, score
    return best if best_score >= 0.98 else None


def download(url: str) -> bytes:
    for attempt in range(4):
        try:
            req = urllib.request.Request(url, headers=UA)
            with urllib.request.urlopen(req, timeout=120) as res:
                return res.read()
        except Exception as exc:  # noqa: BLE001
            print("download retry", attempt, exc, flush=True)
            time.sleep(10 * (attempt + 1))
    raise RuntimeError(f"download failed: {url}")


def clean_author(artist: str, title: str) -> str:
    author = artist.split("Author info")[0].strip(" ,;")
    author = re.sub(r"\s*\(talk\).*$", "", author)
    if not author or "No machine-readable author" in author:
        author = "Wikimedia Commons contributor"
    return author


def canonical_license(short: str) -> str:
    s = short.strip()
    if s == "CC0":
        return "CC0 1.0"
    if s in {"CC BY-SA 4.0", "CC BY-SA 3.0", "CC BY 4.0", "CC BY 3.0", "CC BY-SA 2.0"}:
        return s
    if s.lower().startswith("public domain"):
        return "Public domain"
    raise RuntimeError(f"licence not accepted by policy: {short!r}")


def license_url(license_name: str, source_url: str) -> str:
    mapping = {
        "CC0 1.0": "https://creativecommons.org/publicdomain/zero/1.0/",
        "CC BY 4.0": "https://creativecommons.org/licenses/by/4.0/",
        "CC BY-SA 4.0": "https://creativecommons.org/licenses/by-sa/4.0/",
        "CC BY-SA 3.0": "https://creativecommons.org/licenses/by-sa/3.0/",
        "CC BY 3.0": "https://creativecommons.org/licenses/by/3.0/",
        "CC BY-SA 2.0": "https://creativecommons.org/licenses/by-sa/2.0/",
    }
    if license_name == "Public domain":
        return "https://creativecommons.org/publicdomain/mark/1.0/" if "publicdomain/mark" in (source_url or "").lower() else "https://commons.wikimedia.org/wiki/Commons:Licensing#Material_in_the_public_domain"
    return mapping.get(license_name, source_url)


def detect_gutter_x(gray: np.ndarray) -> int | None:
    h, w = gray.shape
    start = int(w * 0.45)
    run = 0
    for x in range(start, w):
        if gray[:, x].max() < 8:
            run += 1
            if run >= 3:
                return x - run + 1
        else:
            run = 0
    return None


def filename_from_title(title: str) -> str:
    return re.sub(r"[^A-Za-z0-9._-]", "_", title.replace("File:", ""))[:80]


def process_image(raw: bytes, *, grayscale: bool, max_side: int, fmt: str, auto_crop: bool, crop: tuple[int, int, int, int] | None) -> tuple[bytes, int, int, bool, bool]:
    im = Image.open(io.BytesIO(raw))
    im.load()
    cropped = False
    if crop is not None:
        im = im.crop(crop)
        cropped = True
    elif auto_crop:
        gray = np.asarray(im.convert("L"))
        gx = detect_gutter_x(gray)
        if gx and gx > im.width * 0.4:
            im = im.crop((0, 0, gx, im.height))
            cropped = True
    im = im.convert("L") if grayscale else im.convert("RGB")
    w, h = im.size
    resized = False
    if max(w, h) > max_side:
        scale = max_side / max(w, h)
        im = im.resize((max(1, round(w * scale)), max(1, round(h * scale))), Image.LANCZOS)
        resized = True
    buf = io.BytesIO()
    if fmt == "PNG":
        im.save(buf, "PNG", optimize=True)
    else:
        im.save(buf, "JPEG", quality=84, optimize=True, progressive=True)
    return buf.getvalue(), im.width, im.height, cropped, resized


def changes_text(cropped: bool, resized: bool, grayscale: bool, fmt: str, auto_crop: bool) -> str:
    parts = []
    if cropped:
        parts.append("cropped to remove the localizer inset" if auto_crop else "cropped")
    if resized:
        parts.append("resized to fit the web viewer")
    if grayscale:
        parts.append(f"converted to grayscale {fmt}")
    else:
        parts.append("colour kept" if fmt == "JPEG" else "kept")
    parts.append("metadata removed")
    text = ", ".join(parts)
    return text[0].upper() + text[1:] + "."


def source_desc(meta: dict, limit: int = 330) -> str:
    text = meta["desc"].strip()
    if len(text) > limit:
        cut = text[:limit]
        dot = cut.rfind(". ")
        text = (cut[: dot + 1] if dot > 120 else cut.rsplit(" ", 1)[0] + "…")
    return text


def crop_sentences(text: str, sentences: int = 2, limit: int = 330) -> str:
    text = " ".join(text.split())
    text = re.sub(r"^(edit|Edit)\s+", "", text)
    if len(text) <= limit:
        return text
    parts = re.split(r"(?<=[.!?])\s+", text)
    out = ""
    for part in parts[:sentences]:
        if len(out) + len(part) + 1 > limit:
            break
        out = (out + " " + part).strip()
    return out or text[:limit].rsplit(" ", 1)[0] + "…"


# --------------------------------------------------------------------------- main
def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--src", action="append", required=True, type=Path, help="folder with reviewed candidate files")
    ap.add_argument("--cache", type=Path, default=ROOT / ".run" / "commons-pass2-meta.json")
    args = ap.parse_args()
    args.cache.parent.mkdir(parents=True, exist_ok=True)

    titles = [f"File:{e['sourceFile']}" for e in [*NORMAL, *CASE_IMAGES]]
    cache = fetch_meta(titles, args.cache)

    # ---------------- normal images
    (REF / "pass2").mkdir(parents=True, exist_ok=True)
    old = json.loads(DATA_PATH.read_text(encoding="utf-8"))
    kept = [img for img in old["images"] if img.get("pass") != 2]
    new_images = []
    for e in NORMAL:
        title = f"File:{e['sourceFile']}"
        m = cache[title]
        local = find_local(args.src[0], title) or (find_local(args.src[1], title) if len(args.src) > 1 else None)
        raw = local.read_bytes() if local else download(m["url"])
        grayscale = e["modality"] == "X-ray"
        fmt = e.get("fmt", "JPEG")
        auto_crop = bool(e.get("autoCrop"))
        data, w, h, cropped, resized = process_image(raw, grayscale=grayscale, max_side=e["maxSide"], fmt=fmt,
                                                      auto_crop=auto_crop, crop=e.get("crop"))
        ext = "png" if fmt == "PNG" else "jpg"
        rel = f"/reference-images/pass2/{e['id']}.{ext}"
        out = PUBLIC / rel.lstrip("/")
        out.write_bytes(data)
        lic = e.get("license") or canonical_license(m["license"])
        author = e.get("author") or clean_author(m["artist"], title)
        desc = e.get("description") or crop_sentences(m["desc"])
        rec = {
            "id": e["id"], "title": e["title"], "subtitle": e["subtitle"], "region": e["region"], "modality": e["modality"],
            "file": rel, "width": w, "height": h, "bytes": len(data),
            "sourcePage": m["page"].split("?")[0], "sourceFile": e["sourceFile"], "originalUrl": m["url"].split("?")[0],
            "author": author, "license": lic,
            "licenseUrl": e.get("licenseUrl") or license_url(lic, m.get("licenseUrl", m["url"])),
            "attribution": e.get("attribution") or f"{author} (Wikimedia Commons), {lic}",
            "changes": changes_text(cropped, resized, grayscale, "PNG" if fmt == "PNG" else "JPEG", auto_crop),
            "description": desc,
            "note": e.get("note_extra") or e.get("note") or ("Normal-anatomy reference image as described by the source. " + REVIEW_NOTE),
            "structures": e["structures"],
            "pass": 2,
        }
        new_images.append(rec)
        print("normal", e["id"], f"{w}x{h}", len(data), local.name if local else "downloaded", "cropped" if cropped else "", "resized" if resized else "")

    old["generated"] = GENERATED
    old["images"] = [*kept, *new_images]
    old["note"] = ("Public reference images from Wikimedia Commons (CC0 1.0, public domain, CC BY 4.0, CC BY-SA 4.0 or CC BY-SA 3.0). "
                   "Normal-anatomy examples except where the subtitle says otherwise. Separate from the simulated knee MRI model exercise. "
                   "Not DICOM, no measurements, no model output or heatmaps, not for diagnosis, and not medically reviewed by OrthoScope.")
    DATA_PATH.write_text(json.dumps(old, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")

    # ---------------- case images
    (REF / "cases").mkdir(parents=True, exist_ok=True)
    case_images = []
    for e in CASE_IMAGES:
        title = f"File:{e['sourceFile']}"
        m = cache[title]
        local = find_local(args.src[1], title) or find_local(args.src[0], title)
        raw = local.read_bytes() if local else download(m["url"])
        fmt = "JPEG"
        data, w, h, cropped, resized = process_image(raw, grayscale=True, max_side=1000, fmt=fmt, auto_crop=False, crop=None)
        rel = f"/reference-images/cases/{e['id']}.jpg"
        (PUBLIC / rel.lstrip("/")).write_bytes(data)
        lic = canonical_license(m["license"])
        author = clean_author(m["artist"], title)
        case_images.append({
            "id": e["id"], "caseId": e["caseId"], "title": e["title"], "modality": e["modality"],
            "file": rel, "width": w, "height": h, "bytes": len(data),
            "sourcePage": m["page"].split("?")[0], "sourceFile": e["sourceFile"], "originalUrl": m["url"].split("?")[0],
            "author": author, "license": lic, "licenseUrl": license_url(lic, m.get("licenseUrl", m["url"])),
            "attribution": f"{author} (Wikimedia Commons), {lic}",
            "changes": changes_text(cropped, resized, True, fmt, False),
            "description": e["description"],
            "note": "Documented example from the source's own description. " + REVIEW_NOTE,
            "sourceDescription": m["desc"],
        })
        print("case", e["id"], f"{w}x{h}", len(data))

    ids = {img["id"] for img in case_images}
    for c in CASES:
        for img_id in c.get("imageIds", []):
            assert img_id in ids
    for img in case_images:
        assert any(c["id"] == img["caseId"] for c in CASES), img["caseId"]
    cases_doc = {
        "schema": "orthoscope-cases/1",
        "generated": GENERATED,
        "note": "Documented pathology cases built from images whose source page describes the finding. OrthoScope has not had these cases reviewed by a clinician.",
        "images": case_images,
        "cases": CASES,
    }
    for c in cases_doc["cases"]:
        c["imageIds"] = [img["id"] for img in case_images if img["caseId"] == c["id"]]
    CASES_PATH.write_text(json.dumps(cases_doc, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
    print("done:", len(old["images"]), "images,", len(case_images), "case images,", len(cases_doc["cases"]), "cases")


if __name__ == "__main__":
    main()
