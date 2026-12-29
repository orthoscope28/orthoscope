# OrthoScope 2.0 — Resource Review

Internal working document, 2026-12-29 (third release-candidate pass). The 12
recommended resources were checked live in the first 2.0 pass; each section below
keeps that reading and reports what the second and third passes changed. The open
imaging repositories below were evaluated again for later passes. “Not verified”
means no licence or reuse statement was found on the pages read. Public
accessibility is not a licence to copy content. No restricted content, image, text
or design from these resources is included in OrthoScope 2.0.

## Summary

- **Reusable with conditions and now used:** Wikimedia Commons (per-file licences;
  source of every public 2D image: 42 reference images, 2 sampled CT stacks (80
  slices), 19 documented cases = 27 case images) and TotalSegmentator (CC BY 4.0;
  CT-Lite case s0147 and MRI v3 case s0666; source of both labelled volumes, 80
  dataset labels and the 12 simplified 3D surfaces derived from the CT labels).
- **Reusable with conditions, evaluated:** MRIcroGL (BSD, software), Clinical
  Anatomy (CC BY-NC-SA 4.0), NLM Visible Human Project (NLM acknowledgement terms),
  NCI Imaging Data Commons (>95% CC BY, per series), OpenStax A&P 2e
  (CC BY-NC-SA 4.0 per the current details page; preface still says CC BY),
  Open Anatomy Project (intended open; per-atlas licence not verified),
  MSD Task 04 WholeBody (CC BY-SA 4.0; held as a backup, not downloaded for the build).
- **Citation / limited reuse only:** MRI Essentials, IMAIOS e-Anatomy,
  Radiopaedia (images only, non-commercial, attributed).
- **Not reusable without written permission:** FreitasRad, CaseStacks,
  The Radiologist, TeachMeAnatomy, Visible Korean Human (no licence visible),
  Atlas X-Ray (no licence visible), ImagingNestAI (no licence visible).
- **Implemented from this review:** interaction patterns and design ideas
  (hover/tap identification, one-at-a-time highlight, label toggles, opacity
  slider, press-and-hold hide, magnifier, side-by-side comparison,
  predict-then-reveal MRI weighting activity, honest “real vs draft” labels,
  daily five-question challenge, source/credit lines, review-status fields), plus
  in the second pass: true three-plane MPR with synchronized crosshairs, window
  and level, orientation markers, a filterable structure list for real volumes,
  and 12 transparently derived CT-mask 3D surfaces. The third pass adds draft
  landmark points, learning pathways, educator assignments with QR codes,
  worksheets and a classroom presenter, a reviewer workflow on the 156-row review
  register, an 8-step analytics funnel and fuller owner feedback controls.
- **Release-candidate result in one line:** the public library is now 42 reference
  images (33 X-ray, 6 MRI slice, 3 CT slice), 2 CT stacks (80 sampled slices), 2
  real labelled volumes (1 CT with 70 labels and 1 MRI with 10 labels), 12
  simplified 3D surfaces, 19 documented pathology cases (27 images), 24 lessons
  in 4 learning pathways, 13 annotated images with 22 draft outlines and 92 draft
  landmark points (114 draft annotations), plus 80 volume labels: 194 label
  instances covering 80 unique anatomical concepts. Nothing is fabricated to meet
  a numeric target; missing content is listed as blocked in the last section.

## Recommended resources

### 1. MRIcroGL
- **Verified URL:** https://www.nitrc.org/projects/mricrogl/ — reached.
- **What was learned:** free desktop viewer for 2D and 3D brain imaging
  (NIfTI, DICOM, NRRD and others), bundled dcm2nii conversion, ROI drawing,
  atlas overlays; NITRC lists a BSD licence (software). Maintained by
  Chris Rorden's lab, University of South Carolina.
- **Features inspired:** multiplanar views with synchronized crosshairs,
  clear slice navigation, orientation markers, contrast/window controls.
- **Licensing:** BSD for the software; licence for exported screenshots not
  verified. No MRIcroGL code or images are bundled.
- **Implemented in 2.0 (second pass):** true multiplanar reconstruction from two
  public volumes (CT torso, spine MRI): axial, coronal and sagittal planes built
  from voxel geometry (real voxel spacing in mm), a shared crosshair on every
  plane, click-to-move crosshair, per-plane sliders with a millimetre readout,
  window/level presets and sliders, orientation markers (A/P, R/L, S/I) and
  single-plane layouts. No MRIcroGL code or images are bundled.
- **Unavailable / limitation:** no DICOM import (web-native NIfTI-derived
  arrays only); the volumes are cropped/resampled public research cases with
  automatic dataset labels, not medically reviewed. The private owner-preview
  atlas remains excluded.

### 2. Visible Korean Human / Ajou University
- **Verified URL:** https://sites.google.com/ajou.ac.kr/anatomy/%ED%99%88?authuser=0
  — reached (Korean/English). Browsing software and datasets: whole-body male
  (~335 MB), reduced female (~970 MB), head, pelvis and joint surface models;
  links to commercial Springer cross-sectional atlases.
- **What was learned:** natural-colour cadaver sections with corresponding
  CT/MRI levels are the gold standard for cross-sectional anatomy teaching.
- **Features inspired:** future “section ↔ CT ↔ MRI” comparison layout; only
  built where licensed data exists.
- **Licensing:** no terms-of-use or licence visible on the page — not verified.
  Specimen imagery needs both a clear licence and ethical review.
- **Implemented in 2.0:** none of the dataset. The Compare experience and
  Explore layout already separate modality and source; the data slot is ready
  for images once permission exists. The site is linked only as an external
  reference in this document; no executable was downloaded or run.
- **Unavailable / limitation:** blocked by missing licence and ethics review.

### 3. Radiopaedia
- **Verified URL:** https://radiopaedia.org/ — reached. Terms:
  https://radiopaedia.org/terms (licence page served an anti-bot challenge).
- **What was learned:** case-based teaching, normal vs abnormal organisation,
  radiological terminology, hover/scroll labelled cases.
- **Features inspired:** concise case framing (introduction → normal anatomy →
  abnormal example → observation question → explanation → references).
- **Licensing:** image contributions CC BY-NC-SA 3.0 (as modified by the site
  terms); article text excluded; attribution required; no bulk copying or AI
  training use.
- **Implemented in 2.0 (third pass update):** the case structure (introduction →
  normal reference images → abnormal example → what to notice → disclosure) is
  live on `/cases` with 19 documented pathology cases (27 images) built from
  Wikimedia Commons files whose source descriptions state the finding. The third
  pass adds an MCL unhappy triad, scaphoid waist fracture, dynamic scapholunate
  instability, ankle and knee osteochondral lesions, and thoracic scoliosis. No
  Radiopaedia content copied. Normal anatomy stays first and cases stay separate
  from normal references.
- **Unavailable / limitation:** the 19 cases are unreviewed teaching examples
  from Commons, not a comprehensive case library. No isolated PCL or LCL tear,
  and no same-patient T1/T2 Baker cyst pair, was found with a clear open licence.
  MCL appears only inside the unhappy-triad case.

### 4. FreitasRad
- **Verified URL:** https://freitasrad.net/ — reached. (Author: Alex Freitas,
  MD; not Eduardo Freitas.)
- **What was learned:** musculoskeletal MRI teaching for radiology residents:
  scrollable joint atlases (knee, shoulder, ankle, elbow, wrist, hip), normal
  vs abnormal fluid reasoning, sequence-first tutorials, per-joint checklists.
- **Features inspired:** “normal first” sequencing, checklist-style “what to
  notice” bullet lists, scan-like scrollable stacks.
- **Licensing:** “All rights reserved”, educational use only. No reuse.
- **Implemented in 2.0:** original “What to notice” lists in Compare and the
  normal-anatomy-first ordering in Explore and the daily challenge.
- **Unavailable / limitation:** their images and checklists are not copied;
  only linked as an external resource.

### 5. MRI Essentials
- **Verified URL:** https://check.mri-essentials.com/ (product:
  https://www.mri-essentials.com/) — reached.
- **What was learned:** concise MSK MRI learning with cases, sketches,
  anatomy sections, pitfall highlights, organised by region and pathology;
  paid subscription (Basic €14.99/yr, Pro €39.99/yr).
- **Features inspired:** short explanation first, detail on demand; small
  anatomy sketches alongside scans (as original SVG outlines only).
- **Licensing:** publisher property; personal use; limited figure reuse in
  medical publications with credit. No commercial or bulk reuse.
- **Implemented in 2.0:** concise structure cards with expandable detail and
  a daily quiz with immediate explanations. No content copied.
- **Unavailable / limitation:** no paid subscription was purchased
  (no paid dependency without approval).

### 6. IMAIOS e-Anatomy
- **Verified URL:** https://www.imaios.com/en/e-anatomy — reached.
- **What was learned:** scrollable labelled CT/MRI/radiograph slices with
  structure lists, label visibility control, search and region organisation;
  most modules are premium (8,900+ structures claimed).
- **Features inspired:** the flagship identification model — search/list of
  structures, label toggle, one-at-a-time highlight, structure information
  panel, keyboard access, magnifier for small bones.
- **Licensing:** IMAIOS proprietary; personal non-commercial use; credited
  extracts only with notification and limits. No open licence.
- **Implemented in 2.0 (second pass):** our own annotation engine
  (`annotations.json` + `AnnotatedXray.tsx`) supports polygons, overlap flags,
  draft/reviewed states and source references. The new `VolumeViewer.tsx` adds
  the list-driven identification model for real volumes: a filterable structure
  list grouped by organ system, jump-to-structure, label fill/outline/off,
  opacity slider, hide labels, one-at-a-time highlight and keyboard control.
  Totals after the third pass: 114 draft annotations on 13 images (22 outlines
  on 3 X-rays and 92 landmark points on 10 images) plus 80 dataset labels on 2
  real volumes: **194 label instances, 80 unique anatomical structure
  concepts**. No IMAIOS content is used.
- **Unavailable / limitation:** no licensed expert-labelled multi-structure
  atlas data. The volume labels are the source dataset's automatic
  segmentations (TotalSegmentator), marked unreviewed and not expert
  annotations; 29 of 42 reference images still have no annotations.

### 7. CaseStacks Anatomy
- **Verified URL:** https://casestacks.com/anatomy — reached.
- **What was learned:** free labelled anatomy modules (brain, chest, body,
  pelvis, shoulder, knee) with scrollable CT/MRI, training-level selector;
  PRO plan for 2,100+ interactive cases.
- **Features inspired:** level-appropriate detail (Simple / Advanced mode),
  anatomy-then-cases progression, teachers-first presentation.
- **Licensing:** proprietary; no copying, screenshotting, scraping or AI
  training; personal non-commercial educational use only.
- **Implemented in 2.0:** the Simple/Advanced “detail level” toggle (renamed
  from the old Explore/Research labels to avoid confusion with navigation),
  and beginner/advanced lesson levels.
- **Unavailable / limitation:** no CaseStacks cases or images; its interactive
  case player is not replicated. The 19 `/cases` entries are static teaching
  cards from Wikimedia Commons files, not an interactive case player.

### 8. Clinical Anatomy (UBC)
- **Verified URL:** https://www.clinicalanatomy.ca/radiology.html — reached.
- **What was learned:** beginner-friendly labelled radiograph atlas by region
  (thorax, shoulder, knee, elbow, hand, pelvis, spine and more), linked to a
  wider anatomy hub; a CC BY-NC-SA 4.0 licence is stated in the footer.
- **Features inspired:** plain-language radiograph walkthroughs, regional
  organisation, links between anatomy and imaging.
- **Licensing:** CC BY-NC-SA 4.0 (non-commercial, attribution, share-alike);
  per-image third-party provenance was not audited.
- **Implemented in 2.0:** original explanations for all annotations and the
  region blurb on Explore. No Clinical Anatomy images were reused because the
  per-image provenance was not verified.
- **Unavailable / limitation:** an additional labelled atlas could be added
  after per-image licence checks.

### 9. The Radiologist anatomy gallery
- **Verified URL:** https://theradiologist.co.uk/anatomy-gallery/ — reached.
- **What was learned:** annotated X-ray/CT/MRI galleries grouped by region,
  cross-linked guides and quizzes, a “review area” search pattern.
- **Features inspired:** gallery-to-quiz cross-linking, review checklist
  framing in lessons.
- **Licensing:** “for personal learning only and must not be reused or shared
  without permission.” No reuse.
- **Implemented in 2.0:** cross-links from structure info to lessons and
  Compare; no content reused.
- **Unavailable / limitation:** none of their annotated images could be used.

### 10. Atlas X-Ray
- **Verified URL:** https://atlas-xray.com/ — reached.
- **What was learned:** free interactive CT/MRI atlas with expert manual
  labelling, English and Latin names, togglable label layers for self-testing,
  and a browser DICOM viewer for users' own studies.
- **Features inspired:** label-layer toggle and “hide labels to test yourself”
  (implemented as Labels on/off and Hold to hide), magnifier for small
  structures, English + Latin naming field in the metadata.
- **Licensing:** no licence or reuse statement found — not verified.
- **Implemented in 2.0:** label toggles and quiz highlighting; no Atlas X-Ray
  data or viewer code used.
- **Unavailable / limitation:** DICOM uploading/viewing was not added (no
  patient uploads by design; privacy and validation risk).

### 11. TeachMeAnatomy — Imaging
- **Verified URL:** https://teachmeanatomy.info/the-basics/imaging/ — reached.
- **What was learned:** accessible modality overviews (X-ray, CT, MRI) with
  plain explanations and clinical framing; large cross-linked anatomy site;
  paid Pro tier.
- **Features inspired:** beginner explanations of modality strengths and
  limits, plain wording in Simple mode.
- **Licensing:** proprietary; personal reference only; no separate reuse of
  illustrations. Home-page linking permitted.
- **Implemented in 2.0:** original Compare “What to notice” copy, modality
  quiz explanations and MRI weighting explanation.
- **Unavailable / limitation:** no TeachMeAnatomy text or images reused.

### 12. ImagingNestAI
- **Verified URL:** https://imagingnestai.com/ (about:
  https://imagingnestai.com/about/) — reached.
- **What was learned:** faculty-led non-commercial lab collection pairing
  source images with rotatable 3D models (head & neck, larynx, cardiac MRI,
  brain atlas, etc.); explicitly labels “draft organ envelopes” and
  “schematic anatomy”; states it does not give clinical diagnoses.
- **Features inspired:** transparent “real vs schematic/draft” labelling,
  observe → model → recall structure, and distinguishing source data from
  derived models.
- **Licensing:** no licence or terms found — not verified; no reuse assumed.
- **Implemented in 2.0 (second pass):** visible “Draft outline · not medically
  reviewed” badges, method disclosure per outline and per volume label, and the
  “Real vs draft” table on About. Twelve simplified 3D surfaces now appear in the
  CT volume viewer; they are derived transparently from that dataset's CT label
  masks (marching cubes, then decimated) and labelled as simplified, unreviewed
  teaching aids. No third-party model is used.
- **Unavailable / limitation:** no expert-built or measured 3D anatomy model.
  The surfaces are low-detail derivations of automatic labels, not
  measurements, and not medically reviewed.

## Independently researched open resources

Status legend: **Integrated** = files shipped in the public build; **Evaluated,
not integrated** = licence/access read, no files shipped; **Not re-verified** =
listed in the project dataset registry only, terms not re-checked in this pass.

| Resource | URL | Licence documented | Suitability for this project | Access | Status in 2.0 (second pass) |
| --- | --- | --- | --- | --- | --- |
| Wikimedia Commons — medical imaging | https://commons.wikimedia.org/wiki/Category:Medical_imaging | Per file (CC0 1.0, CC BY 4.0, CC BY-SA 3.0/4.0, public domain) | Real 2D X-ray, MRI and CT teaching images; single images and documented cases | Public API and file pages; VRT ticket recorded where needed | **Integrated.** Source of all 42 reference images (33 X-ray, 6 MRI, 3 CT), 2 CT stacks (80 sampled slices) and 27 case images for 19 documented cases. Current per-asset rows are in `docs/release-2.0-licence-register.csv`. |
| TotalSegmentator CT-Lite (Hugging Face redistribution of the CT dataset) | https://huggingface.co/datasets/YongchengYAO/TotalSegmentator-CT-Lite | CC BY 4.0 | Real CT volumes with multi-organ, bone, vessel and muscle labels; basis for MPR and derived 3D surfaces | Public download without registration | **Integrated.** Case s0147 used for the CT torso volume: 125×95×176 voxels, 2.64 mm isotropic, 70 labels, 12 simplified surfaces. Label names from the official TotalSegmentator `total` class map; labels renumbered, not reviewed. |
| TotalSegmentator dataset (original release) | https://doi.org/10.5281/zenodo.22688904 | CC BY 4.0 (DataCite) | Same source data as the CT-Lite mirror | Public Zenodo download (large files) | **Not downloaded separately.** The CT-Lite mirror above was used to keep the workspace small. |
| TotalSegmentator MRI v3 | https://zenodo.org/records/22688334 | CC BY 4.0 | Real MRI volumes with multi-structure labels (vertebrae, discs, cord, organs) | Public Zenodo download | **Integrated.** Case s0666 used for the spine MRI volume: 15×192×192 voxels, 2.2/1.82/1.82 mm, 10 labels. Exact MRI weighting is not stated by the source and is not claimed. |
| MSD Task 04 WholeBody | https://msd-for-monai.s3.amazonaws.com/Task04_WholeBody.tar | CC BY-SA 4.0 (dataset description) | Whole-body CT with a small set of organ labels | Public AWS Open Data bucket | **Evaluated, not integrated.** Held as a backup CT source; fewer labels than TotalSegmentator and share-alike terms; no download for the public build. |
| NCI Imaging Data Commons | https://portal.imaging.datacommons.cancer.gov/ | Per series; >95% CC BY | Large labelled CT/MRI collections, including some with expert annotations | Public Google Cloud buckets + IDC portal | **Evaluated, not integrated.** Needs per-series licence checks, de-identification review, storage budget and qualified review. |
| NIH ChestX-ray14 | https://nihcc.app.box.com/v/ChestXray-NIHCC | Public domain / CC0 as published (not re-verified in this pass) | 112,120 frontal chest X-rays with 14 text-mined findings | Public Box/Kaggle download (large) | **Evaluated, not integrated.** No anatomical structure labels and findings are NLP-derived from reports; unsuited to identification teaching without expert labels and review. |
| The Cancer Imaging Archive (TCIA) | https://www.cancerimagingarchive.net/ | Per collection (often CC BY 3.0/4.0; some restricted) | Oncology CT/MRI with clinical data | Public collections + restricted ones with DUA | **Evaluated, not integrated.** Per-collection licence, patient privacy and storage review needed. |
| PhysioNet | https://physionet.org/ | Per dataset; some need credentialed access (e.g. MIMIC-CXR) | ICU and chest imaging datasets | Open and credentialed projects | **Evaluated, not integrated.** Credentialed datasets are incompatible with anonymous public redistribution. |
| OpenNeuro | https://openneuro.org/ | Per dataset (CC0 / CC BY / PDDL) | Brain MRI datasets | Public | **Evaluated, not integrated.** No labelled anatomical ground truth for structure identification in the reviewed listings; not needed for 2.0. |
| Grand Challenge | https://grand-challenge.org/ | Per challenge (data use agreements) | Challenge datasets, often with expert segmentations | Per challenge registration | **Evaluated, not integrated.** Terms usually restrict redistribution; not used. |
| fastMRI | https://fastmri.med.nyu.edu/ | Research registration and data use agreement | Knee and brain MRI; raw k-space | Registration required | **Evaluated, not integrated.** Registration and non-redistribution terms. |
| MRNet (Stanford) | https://stanfordmlgroup.github.io/competitions/mrnet/ | Research registration; research-only | Knee MRI with expert labels (abnormal, ACL, meniscus) | Registration agreement | **Evaluated, not integrated.** Restricted dataset; already listed as restricted in the project registry. |
| MURA (Stanford) | https://stanfordmlgroup.github.io/competitions/mura/ | Research registration; research-only | Musculoskeletal radiographs with abnormality labels | Registration agreement | **Evaluated, not integrated.** Restricted dataset; no patient-level anatomical labels. |
| Osteoarthritis Initiative (OAI) | https://oai.nih.gov/ | Registration and data use agreement | Knee X-ray and MRI cohort | Registration required | **Evaluated, not integrated.** Needs registration, large storage and clinical data handling. |
| Open Knee(s) | https://simtk.org/projects/openknee | Registration / site terms (not re-verified) | Knee biomechanics and imaging | Registration | **Not re-verified.** Not used. |
| VerSe / FracAtlas / GRAZPEDWRI-DX / RibFrac | project registry | Dataset-specific terms (registered in `configs/dataset_permissions.json`) | Spine, fracture and rib datasets for research models | Mostly registration or request | **Not re-verified in this pass.** Listed as restricted in the project registry; not published. |
| NLM Visible Human Project | https://www.nlm.nih.gov/research/visible/ | NLM terms; acknowledgement required | Cross-sectional colour photographs with CT/MRI | Public download (large) | **Evaluated, not integrated.** Future source for section ↔ CT ↔ MRI comparison; not used. |
| Visible Korean Human / Ajou University | https://sites.google.com/ajou.ac.kr/anatomy/ | No licence visible — not verified | Cadaver sections with CT/MRI | Browsing website | **Blocked.** No licence, no reuse; ethical review needed. |
| Open Anatomy Project | https://www.openanatomy.org/ | Intended open; per-atlas licence not verified | 3D atlases | Public site | **Evaluated, not integrated.** Per-atlas licence not verified. |
| OpenStax Anatomy & Physiology 2e | https://openstax.org/details/books/anatomy-and-physiology-2e | CC BY-NC-SA 4.0 per book page (preface says CC BY) | Anatomy text explanations | Public | **Referenced** in anatomy notes and lesson reading; no text copied. |

## What the third release-candidate pass adds

- Reference library: 42 images (33 X-ray, 6 MRI slice, 3 CT slice), including a
  modern lateral skull X-ray added from Wikimedia Commons; licences are 24 CC0
  1.0, 10 CC BY-SA 4.0, 3 CC BY-SA 3.0, 3 public-domain US medical imaging
  (one with a VRT ticket), 1 public-domain 1924 print and 1 CC BY 4.0.
- Documented cases: 19 cases (27 images), adding the MCL unhappy triad, scaphoid
  waist fracture, dynamic scapholunate instability, ankle and knee OCD, and
  thoracic scoliosis. Every case keeps its source link, licence, changes and
  "not medically reviewed" notice.
- Annotations: 13 images carry 114 draft annotations (22 outlines on 3 X-rays,
  92 landmark points on 10 images including one brain MRI T1). All are marked
  draft and unreviewed; 80 volume labels remain automatic dataset segmentation.
- Teaching: 24 lessons in 4 named learning pathways (11 beginner, 9 intermediate,
  4 advanced), each lesson with an Explore activity and quick check; 22 Compare
  presets; educator dashboard, assignment builder, in-house QR code, printable
  worksheet, public assignment page and classroom presenter mode.
- Review and operations: review register at 156 rows across 9 groups with six
  workflow states (`unreviewed`, `awaiting_review`, `changes_requested`,
  `revised`, `reviewed`, `superseded`); 8-step analytics funnel with median
  engaged time, time to first interaction, quiz accuracy, top structures, top
  lessons and content versions; feedback status, priority, search and CSV export.
- Still blocked or missing: 0 externally reviewed items; no isolated PCL or LCL
  case; no same-patient T1/T2 Baker cyst pair; no normal adult forearm X-ray; no
  normal dedicated thoracic spine X-ray; coverage is 80 unique structures and
  194 label instances against targets of 150+ and 500+; no expert-built 3D atlas.

## What the second pass implemented (historical, one line each; superseded by the third-pass section above)

- Library: 41 public reference images (32 X-ray, 6 MRI slice, 3 CT slice) and
  2 sampled CT stacks on `/reference`; full credits, licences and source links.
- Documented cases: 13 pathology cases (21 images) on `/cases`, kept separate
  from normal anatomy, with what the source shows, what to notice and a
  disclosure on every case; no diagnosis claim and no review claim.
- Labelled volumes: 2 real volumes from TotalSegmentator (CT torso 70 labels,
  spine MRI 10 labels) shown in `/explore` with a purpose-built MPR viewer:
  axial/coronal/sagittal planes from real voxel geometry, shared crosshair,
  click-to-move, keyboard arrows and PageUp/PageDown, millimetre slice readout,
  window/level presets and sliders, Hounsfield explanation for CT, orientation
  markers, single-plane layout, label fill/outline/off, opacity, hide labels,
  hover readout, structure list with filter and jump-to-structure, and
  estimated volume with voxel count.
- 3D: 12 simplified surfaces (marching cubes on the CT label masks, decimated;
  liver, spleen, kidneys, stomach, heart, aorta, pancreas, urinary bladder,
  vertebra L3, right hip bone, left femur)
  in a WebGL viewer (rotate by drag or arrow keys, zoom, reset, focus on one
  structure). Explicitly simplified, derived from automatic labels, not
  medically reviewed, not measurements.
- Identification content: 22 draft outlines on 3 X-rays remain; volume labels
  are dataset segmentations marked “automatic dataset segmentation, not
  medically reviewed”; nothing is presented as expert-reviewed.
- Teaching: 6 new lessons (shoulder labrum, MRI weighting, knee ligaments and
  MRI sequences, fractures on X-ray vs CT, real volumes and planes, normal
  variant vs disease) → 18 lessons, each with an Explore activity and a quick
  check; 13 new Compare presets → 22 side-by-side comparisons; quick links from
  each new lesson to the matching image, volume or case.
- Honest content and counts: one counts module (`frontend/lib/contentCounts.ts`)
  drives About, Home, Educators, Search and the review packet; fixed misleading
  “no analytics installed” server-rendered text and outdated “synthetic phantom
  only” wording in lessons; review register now covers all 133 public items
  (41 images, 2 stacks, 3 draft outline sets, 2 volumes, 13 cases, 54 anatomy
  entries, 18 lessons) and every row stays `not_reviewed`.
- Not implemented / still blocked: expert-reviewed annotations (0), PCL / MCL /
  LCL / osteochondral / scaphoid-tear cases, a same-patient T1/T2 Baker cyst
  pair, a normal forearm X-ray, a modern skull radiograph, a dedicated thoracic
  spine radiograph (lateral chest and CT volume are used instead), any
  expert-built 3D model, and any restricted dataset. Each is blocked by
  licence, missing verified data, or review capacity, and is not faked.

## Note on the 13 annotated images

Three images carry the 22 draft outlines: **knee AP X-ray**, **knee lateral
X-ray** (hand-traced, AI-assisted, checked by eye) and **hand dorsoplantar
X-ray** (computer-assisted bone contours, 14 partial outlines). All three were
already part of the 1.0 public reference set (Wikimedia Commons, CC0 1.0). Ten
further images carry 92 draft landmark points: chest PA (9), shoulder Grashey
(7), foot dorsoplantar (10), cervical spine lateral (10), wrist dorsoplantar
(11), elbow AP (9), ankle frontal (7), pelvis AP (16), skull lateral (4) and
brain MRI T1 (9). Landmark coordinates were placed with a script and checked by
eye at desktop and mobile sizes; no new third-party image was added for the
landmarks. Volume labels are separate: they are the source dataset's automatic
segmentations, not project outlines and not expert annotations. Nothing here is
medically reviewed.
