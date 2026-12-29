# OrthoScope Medical Review Packet

Content version: 2.0.0 · Prepared: 2026-12-29 · Route: `/educators#review-packet`

## Current review status

**No content has qualified medical review yet.** Every item in the register has `review_status = not_reviewed`. No reviewer, qualification, endorsement or affiliation is invented.

| Content | Items | Review status |
| --- | ---: | --- |
| Public reference single images (32 X-rays, 6 MRI slices, 3 CT slices) | 41 | Not reviewed |
| Sampled CT stacks (40 slices each) | 2 | Not reviewed |
| Labelled volumes (automatic dataset segmentations) | 2 | Not reviewed |
| Documented pathology cases | 13 | Not reviewed |
| Draft outline sets on X-rays | 3 | Not reviewed |
| Anatomy Explorer entries and education notes | 54 | Not reviewed |
| Interactive lessons | 18 | Not reviewed |
| **Total** | **133** | **Not reviewed** |

Download the editable register: [`orthoscope-review-register.csv`](/review/orthoscope-review-register.csv).

## What OrthoScope is and is not

- Independent education and research initiative created by Cole Kim.
- Not a medical device, not a diagnostic system and not clinical decision support.
- The 3 model exams are computer-generated synthetic knee MRI phantoms. Their heatmaps and metrics check software behaviour only and are not clinical evidence.
- Public reference images are normal-anatomy examples from Wikimedia Commons. They are not DICOM, have no measurements, no model output and no disease labels.
- Documented pathology cases are public Commons files whose source pages describe the finding. They are teaching examples, kept apart from normal-anatomy references, not a diagnostic case library.
- Volume labels are the source dataset's automatic segmentations (TotalSegmentator). They are not expert annotations and have not been checked by a clinician for this release. 3D surfaces are simplified teaching aids.
- Draft outlines on X-rays are AI-assisted or manual traces by the project. They are unreviewed and may be incomplete or offset.
- The private atlas is excluded from the public build and is not part of this packet.

## Coverage at this version

- 43 public reference selections: 41 single images and 2 sampled CT stacks (80 axial slices total).
- X-rays: 32 (CC0 1.0: 21; CC BY-SA 4.0: 6; public domain US medical imaging: 3; public domain historical print: 1; CC BY 4.0: 1). The 3 public-domain US medical-imaging views are from UC San Diego Health (Wikimedia VRT ticket 2018030210000886).
- MRI slices: 6 (4 CC BY-SA 4.0, 2 CC BY-SA 3.0): two knee, two brain and two shoulder labrum variants.
- CT slices: 3 single head CT slices, CC0 1.0.
- CT stacks: 2 by Mikael Häggström, M.D., CC0 1.0 (chest 40 of 118 slices; abdomen/pelvis 40 of 320 slices).
- Labelled volumes: 2 from TotalSegmentator, CC BY 4.0: CT torso (case s0147, 70 dataset labels, 12 simplified 3D surfaces) and spine MRI (case s0666, 10 dataset labels, 15 sagittal slices, exact sequence weighting not stated by the source).
- Documented cases: 13 cases with 21 images from Wikimedia Commons (CC0 1.0, CC BY-SA 3.0 or CC BY-SA 4.0).
- Draft outlines: 22 outlines on 3 X-rays (knee AP, knee lateral, hand dorsoplantar).
- Anatomy: 54 entries; 41 have a viewable example; 13 are reference only.
- Regions: 15 of 15 prioritized regions have at least one viewable image, labelled volume or documented case. No region is reference only.
- Lessons: 18 (6 beginner, 8 intermediate, 4 advanced), each with an interactive activity and a knowledge check.

## How to review

1. Open the item through the route in the register or the table below.
2. Check the caption, view label, licence, description, caveat and broad structure links against the source page and standard anatomy references.
3. Do not treat broad structure links, dataset labels or draft outlines as verified radiological annotations, measurements or findings.
4. For volumes, check structure names, grouping, colours and default window; do not mark automatic dataset labels as expert annotations without independent verification.
5. Record your name, qualifications, review date and one decision per item in the CSV: `approved`, `corrections_required`, or `reject`.
6. Write concrete corrections in `corrections`. Keep the content version and note the date.
7. Do not edit the public build directly. Send the completed CSV back through the channel where you received this packet, or use the feedback page and say that a review register is available.

Recommended reviewer background: a qualified radiologist, radiology educator, anatomist or licensed clinician with relevant musculoskeletal imaging experience. OrthoScope does not claim any reviewer until one has agreed in writing and completed a review.

## Reference images and CT stacks

| ID | Item | Source and licence | Status |
| --- | --- | --- | --- |
| `chest-pa` | Chest — Posteroanterior (PA) view (X-ray, Chest) | Wikimedia Commons; CC0 1.0 | Not reviewed |
| `shoulder-grashey` | Shoulder — Grashey view (AP glenoid) (X-ray, Shoulder) | Wikimedia Commons; CC0 1.0 | Not reviewed |
| `shoulder-y` | Shoulder — Y (scapular) view (X-ray, Shoulder) | Wikimedia Commons; CC0 1.0 | Not reviewed |
| `elbow-ap` | Elbow — Anteroposterior (AP) view (X-ray, Elbow) | Wikimedia Commons; CC0 1.0 | Not reviewed |
| `elbow-lateral` | Elbow — Lateral view (X-ray, Elbow) | Wikimedia Commons; CC0 1.0 | Not reviewed |
| `wrist-dorsoplantar` | Wrist — Dorsoplantar (PA) view (X-ray, Wrist) | Wikimedia Commons; CC0 1.0 | Not reviewed |
| `wrist-lateral` | Wrist — Lateral view (X-ray, Wrist) | Wikimedia Commons; CC0 1.0 | Not reviewed |
| `hand-dorsoplantar` | Hand — Dorsoplantar (PA) view (X-ray, Hand) | Wikimedia Commons; CC0 1.0 | Not reviewed |
| `knee-ap` | Knee — Anteroposterior (AP) view (X-ray, Knee) | Wikimedia Commons; CC0 1.0 | Not reviewed |
| `knee-lateral` | Knee — Lateral view (X-ray, Knee) | Wikimedia Commons; CC0 1.0 | Not reviewed |
| `ankle-frontal` | Ankle — Frontal view (X-ray, Ankle) | Wikimedia Commons; CC0 1.0 | Not reviewed |
| `ankle-lateral` | Ankle — Lateral view (X-ray, Ankle) | Wikimedia Commons; CC0 1.0 | Not reviewed |
| `foot-dorsoplantar` | Foot — Dorsoplantar (DP) view (X-ray, Foot) | Wikimedia Commons; CC0 1.0 | Not reviewed |
| `cervical-spine-ap` | Cervical spine — Anteroposterior (AP) view (X-ray, Cervical spine) | Wikimedia Commons; Public domain (US medical imaging) | Not reviewed |
| `cervical-spine-lateral` | Cervical spine — Lateral view (X-ray, Cervical spine) | Wikimedia Commons; Public domain (US medical imaging) | Not reviewed |
| `knee-mri-pd-fs` | Knee MRI — Sagittal PD TSE FS (MRI, Knee) | Wikimedia Commons; CC BY-SA 4.0 | Not reviewed |
| `knee-mri-t1` | Knee MRI — Sagittal T1 TSE (MRI, Knee) | Wikimedia Commons; CC BY-SA 4.0 | Not reviewed |
| `skull-lateral` | Skull — Lateral view (historical print) (X-ray, Skull) | Wikimedia Commons; Public domain | Not reviewed |
| `jaw-panoramic` | Jaw — Panoramic view (orthopantomogram) (X-ray, Jaw) | Wikimedia Commons; CC BY 4.0 | Not reviewed |
| `brain-ct-axial` | Brain — CT, axial plane (CT, Brain) | Wikimedia Commons; CC0 1.0 | Not reviewed |
| `brain-ct-coronal` | Brain — CT, coronal plane (CT, Brain) | Wikimedia Commons; CC0 1.0 | Not reviewed |
| `brain-ct-sagittal` | Brain — CT, sagittal plane (CT, Brain) | Wikimedia Commons; CC0 1.0 | Not reviewed |
| `brain-mri-t1` | Brain — MRI, T1-weighted axial (MRI, Brain) | Wikimedia Commons; CC BY-SA 4.0 | Not reviewed |
| `brain-mri-t2` | Brain — MRI, T2-weighted axial (MRI, Brain) | Wikimedia Commons; CC BY-SA 4.0 | Not reviewed |
| `chest-lateral` | Chest — Lateral view (X-ray, Chest) | Wikimedia Commons; CC0 1.0 | Not reviewed |
| `lumbar-spine-ap` | Lumbar spine — Anteroposterior (AP) view (X-ray, Lumbar spine) | Wikimedia Commons; CC BY-SA 4.0 | Not reviewed |
| `lumbar-spine-lateral` | Lumbar spine — Lateral view (X-ray, Lumbar spine) | Wikimedia Commons; CC BY-SA 4.0 | Not reviewed |
| `shoulder-axial` | Shoulder — Axial view (X-ray, Shoulder) | Wikimedia Commons; CC BY-SA 4.0 | Not reviewed |
| `shoulder-mri-sublabral` | Shoulder — MRI arthrography, PD and T1 fat-suppressed coronal (MRI, Shoulder) | Wikimedia Commons; CC BY-SA 3.0 | Not reviewed |
| `shoulder-mri-buford` | Shoulder — MRI, axial T1 (Buford complex) (MRI, Shoulder) | Wikimedia Commons; CC BY-SA 3.0 | Not reviewed |
| `humerus` | Upper arm — Radiograph, proximal humerus (X-ray, Upper arm) | Wikimedia Commons; CC BY-SA 4.0 | Not reviewed |
| `hand-lateral` | Hand — Lateral view (X-ray, Hand) | Wikimedia Commons; CC0 1.0 | Not reviewed |
| `hand-oblique` | Hand — Oblique view (X-ray, Hand) | Wikimedia Commons; CC0 1.0 | Not reviewed |
| `finger` | Fingers — Radiograph, fifth finger (X-ray, Fingers) | Wikimedia Commons; CC BY-SA 4.0 | Not reviewed |
| `pelvis-ap` | Pelvis — Anteroposterior (AP) view (X-ray, Pelvis) | Wikimedia Commons; Public domain (US medical imaging, VRT permission) | Not reviewed |
| `hip-normal` | Hip — Anteroposterior view (X-ray, Hip) | Wikimedia Commons; CC0 1.0 | Not reviewed |
| `femur` | Femur — Radiograph of the femur (X-ray, Femur) | Wikimedia Commons; CC0 1.0 | Not reviewed |
| `tibia` | Lower leg — Radiograph, tibia (three views) (X-ray, Lower leg) | Wikimedia Commons; CC BY-SA 4.0 | Not reviewed |
| `ankle-lateral-oblique` | Ankle — Lateral oblique view (X-ray, Ankle) | Wikimedia Commons; CC0 1.0 | Not reviewed |
| `foot-lateral` | Foot — Lateral view (X-ray, Foot) | Wikimedia Commons; CC0 1.0 | Not reviewed |
| `toe` | Toes — Lateral view, second toe (X-ray, Toes) | Wikimedia Commons; CC0 1.0 | Not reviewed |
| `chest-ct` | Chest CT — Normal thorax, axial slice stack (CT, 40 sampled slices) | Wikimedia Commons; CC0 1.0 | Not reviewed |
| `abdomen-pelvis-ct` | Abdomen and pelvis CT — Normal abdomen and pelvis, axial slice stack (CT, 40 sampled slices) | Wikimedia Commons; CC0 1.0 | Not reviewed |

## Labelled volumes

| ID | Volume | Source and licence | Status |
| --- | --- | --- | --- |
| `ct-torso` | Thorax, abdomen and pelvis CT with structure labels (CT, 70 dataset labels, 12 requested 3D surfaces) | https://huggingface.co/datasets/YongchengYAO/TotalSegmentator-CT-Lite; CC BY 4.0; automatic dataset segmentation | Not reviewed |
| `mri-spine` | Whole-spine MRI, sagittal slices with structure labels (MRI, 10 dataset labels) | https://zenodo.org/records/22688334; CC BY 4.0; automatic dataset segmentation | Not reviewed |

## Documented pathology cases

| ID | Case | Region | Status |
| --- | --- | --- | --- |
| `tibial-plateau-fracture` | Tibial plateau fracture: X-ray vs CT | Knee | Not reviewed |
| `acl-tear` | Torn anterior cruciate ligament (ACL) on MRI | Knee | Not reviewed |
| `baker-cyst` | Baker cyst and MRI weighting | Knee | Not reviewed |
| `discoid-meniscus` | Discoid meniscus on MRI | Knee | Not reviewed |
| `shoulder-dislocation` | Anterior shoulder dislocation with Bankart and Hill-Sachs lesions | Shoulder | Not reviewed |
| `hip-fracture` | Hip fracture: X-ray vs CT | Hip | Not reviewed |
| `knee-osteoarthritis` | Knee osteoarthritis vs a normal knee | Knee | Not reviewed |
| `patellar-dislocation` | Lateral patellar dislocation | Knee | Not reviewed |
| `elbow-supracondylar-fracture` | Supracondylar humeral fracture in a child | Elbow | Not reviewed |
| `achilles-tendon-rupture` | Achilles tendon rupture | Ankle | Not reviewed |
| `rib-fracture` | Rib fracture on chest X-ray | Ribs | Not reviewed |
| `ankle-fracture` | Ankle fracture and the Danis-Weber classification | Ankle | Not reviewed |
| `forearm-fracture` | Radius and ulna shaft fractures | Forearm | Not reviewed |

## Draft outline sets

| ID | Image | Outlines | Status |
| --- | --- | ---: | --- |
| `knee-ap` | knee-ap | 4 | Not reviewed |
| `knee-lateral` | knee-lateral | 4 | Not reviewed |
| `hand-dorsoplantar` | hand-dorsoplantar | 14 | Not reviewed |

## Anatomy entries

| ID | Entry | Status |
| --- | --- | --- |
| `vertebral_column` | Vertebral column (spine) — Spine | Not reviewed |
| `skull` | Skull — Skull | Not reviewed |
| `mandible` | Mandible — Lower jaw | Not reviewed |
| `cervical_spine` | Cervical spine (C1–C7) — Neck spine | Not reviewed |
| `thoracic_spine` | Thoracic spine (T1–T12) — Mid-back spine | Not reviewed |
| `lumbar_spine` | Lumbar spine (L1–L5) — Lower back spine | Not reviewed |
| `sacrum` | Sacrum — Sacrum | Not reviewed |
| `coccyx` | Coccyx — Tailbone | Not reviewed |
| `ribs` | Ribs — Rib cage | Not reviewed |
| `sternum` | Sternum — Breastbone | Not reviewed |
| `clavicle` | Clavicle — Collarbone | Not reviewed |
| `scapula` | Scapula — Shoulder blade | Not reviewed |
| `shoulder_joint` | Shoulder joint — Shoulder | Not reviewed |
| `humerus` | Humerus — Upper arm bone | Not reviewed |
| `elbow_joint` | Elbow joint — Elbow | Not reviewed |
| `radius` | Radius — Thumb-side forearm bone | Not reviewed |
| `ulna` | Ulna — Little-finger-side forearm bone | Not reviewed |
| `wrist` | Wrist (carpus) — Wrist | Not reviewed |
| `scaphoid` | Scaphoid — Scaphoid | Not reviewed |
| `lunate` | Lunate — Lunate | Not reviewed |
| `triquetrum` | Triquetrum — Triquetrum | Not reviewed |
| `pisiform` | Pisiform — Pisiform | Not reviewed |
| `trapezium` | Trapezium — Trapezium | Not reviewed |
| `trapezoid` | Trapezoid — Trapezoid | Not reviewed |
| `capitate` | Capitate — Capitate | Not reviewed |
| `hamate` | Hamate — Hamate | Not reviewed |
| `hand` | Hand — Hand | Not reviewed |
| `thumb` | Thumb (first digit) — Thumb | Not reviewed |
| `metacarpals` | Metacarpals — Hand long bones | Not reviewed |
| `hand_phalanges` | Finger phalanges — Finger bones | Not reviewed |
| `pelvis` | Pelvis — Pelvis | Not reviewed |
| `ilium` | Ilium — Upper hip bone | Not reviewed |
| `ischium` | Ischium — Lower hip bone | Not reviewed |
| `pubis` | Pubis — Front hip bone | Not reviewed |
| `hip_joint` | Hip joint — Hip | Not reviewed |
| `femur` | Femur — Thigh bone | Not reviewed |
| `knee_joint` | Knee joint — Knee | Not reviewed |
| `patella` | Patella — Kneecap | Not reviewed |
| `tibia` | Tibia — Shin bone | Not reviewed |
| `fibula` | Fibula — Calf bone | Not reviewed |
| `ankle_joint` | Ankle joint — Ankle | Not reviewed |
| `foot` | Foot — Foot | Not reviewed |
| `talus` | Talus — Ankle bone | Not reviewed |
| `calcaneus` | Calcaneus — Heel bone | Not reviewed |
| `navicular` | Navicular — Navicular (foot) | Not reviewed |
| `cuboid` | Cuboid — Cuboid | Not reviewed |
| `cuneiforms` | Cuneiform bones — Wedge-shaped foot bones | Not reviewed |
| `metatarsals` | Metatarsals — Foot long bones | Not reviewed |
| `toe_phalanges` | Toe phalanges — Toe bones | Not reviewed |
| `tendons` | Tendons — Tendons | Not reviewed |
| `ligaments` | Ligaments — Ligaments | Not reviewed |
| `cartilage` | Cartilage — Cartilage | Not reviewed |
| `menisci` | Menisci — Knee menisci | Not reviewed |
| `intervertebral_discs` | Intervertebral discs — Spinal discs | Not reviewed |

## Lessons

| ID | Lesson | Level | Status |
| --- | --- | --- | --- |
| `mri_basics` | What is an MRI? | Beginner | Not reviewed |
| `planes` | Understanding anatomical planes | Beginner | Not reviewed |
| `slices` | Navigating a stack of slices | Beginner | Not reviewed |
| `modalities` | CT, MRI and X-ray: what is different? | Beginner | Not reviewed |
| `anatomy_basics` | Identifying anatomical structures | Intermediate | Not reviewed |
| `joints` | Understanding joints and surrounding tissues | Intermediate | Not reviewed |
| `perspectives` | Comparing imaging perspectives | Intermediate | Not reviewed |
| `preprocessing` | What did preprocessing change? | Intermediate | Not reviewed |
| `model_basics` | How imaging classification models work | Advanced | Not reviewed |
| `aggregation` | Understanding attention and aggregation | Advanced | Not reviewed |
| `overlay` | Interpreting model heatmaps responsibly | Advanced | Not reviewed |
| `validation` | Understanding validation, bias and limitations | Advanced | Not reviewed |
| `shoulder_labrum` | The shoulder labrum: normal variants and tears | Intermediate | Not reviewed |
| `mri_weighting` | MRI weighting: T1, T2 and proton density | Beginner | Not reviewed |
| `knee_ligaments` | Knee ligaments, menisci and MRI sequences | Intermediate | Not reviewed |
| `fracture_xray_ct` | When X-ray is not enough: CT in fractures | Beginner | Not reviewed |
| `volumetric_planes` | Real volumes: axial, coronal and sagittal planes | Intermediate | Not reviewed |
| `normal_abnormal` | Normal variant or disease? | Intermediate | Not reviewed |

## Out of scope for this packet

- Diagnostic interpretation, clinical validation, reader-study performance and treatment advice.
- Treating automatic dataset labels, draft outlines or 3D surfaces as reviewed annotations or measurements.
- The private owner-preview atlas, restricted datasets (MRNet, MURA, VerSe, FracAtlas, GRAZPEDWRI-DX and others) and any real patient records.
- Synthetic model metrics and heatmaps: these are explained in `/about#methods` and `/compare` and are not clinical claims.
- Endorsement or marketing use of a reviewer's name. Written permission is required before naming any reviewer publicly.

## Files

- This packet: `/review/orthoscope-medical-review-packet.md`
- Review register: `/review/orthoscope-review-register.csv`
- Reference image provenance: `docs/reference-images.md` (source repository)
- Dataset permission tracker: `docs/dataset-permissions.md` (source repository)
