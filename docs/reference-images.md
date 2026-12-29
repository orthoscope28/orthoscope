# Public reference images, cases, volumes and annotations

Date: 2026-12-29 (third release-candidate pass). Public routes: `/reference`, `/explore`, `/cases`.
Counts below match `frontend/lib/contentCounts.ts`, `frontend/lib/reviewRegisterSummary.json` and the tests.

## What is published

| Material | Count | Where | Notes |
| --- | ---: | --- | --- |
| Public reference images | **42** | `/reference`, `/explore` | 33 X-ray, 6 MRI slices, 3 CT slices. Normal-anatomy examples from Wikimedia Commons. |
| Sampled CT slice stacks | **2** | `/reference`, `/explore` | Chest 40 of 118 slices; abdomen/pelvis 40 of 320 slices (80 axial slices total). Not volumes; sampled JPEG slices. |
| Documented pathology cases | **19 cases / 27 images** | `/cases` | Wikimedia Commons files whose source page describes the finding. Kept separate from normal anatomy. |
| Draft annotations | **114 on 13 images** | `/explore` | 22 outlines on 3 X-rays plus 92 point landmarks on 10 images (12 X-rays and 1 brain MRI T1). All draft and unreviewed. |
| Labelled volumes | **2** (1 CT, 1 MRI), **80 labels** | `/explore` | TotalSegmentator CT torso (70 labels, 125×95×176 voxels, 2.64 mm) and spine MRI (10 labels, 15×192×192 voxels, 2.2/1.82/1.82 mm). CC BY 4.0. |
| Simplified 3D surfaces | **12** | `/explore` (3D surfaces tab) | Marching cubes on the CT label masks, decimated (liver, spleen, kidneys, stomach, heart, aorta, pancreas, urinary bladder, vertebra L3, right hip bone, left femur). Derived teaching aids, not measurements. |
| Review register rows | **156** | `/review` (public packet and CSV) | All `unreviewed`. |

All 2D images are normal-anatomy or documented-case teaching examples from Wikimedia Commons. They are separate from OrthoScope's simulated knee MRI model exercise and are not linked to model predictions.

### Reference images by region, author and licence

| Material | Count | Region and view | Author | Licence |
| --- | ---: | --- | --- | --- |
| X-ray | 1 | Chest, posteroanterior (PA) | Mikael Häggström | CC0 1.0 |
| X-ray | 1 | Chest, lateral (same person as PA) | Mikael Häggström | CC0 1.0 |
| X-ray | 2 | Shoulder, Grashey (AP glenoid) and Y (scapular) | Mikael Häggström | CC0 1.0 |
| X-ray | 1 | Shoulder, axial | Hellerhoff | CC BY-SA 4.0 |
| X-ray | 2 | Elbow, AP and lateral | Mikael Häggström, M.D. | CC0 1.0 |
| X-ray | 2 | Wrist, dorsoplantar (PA) and lateral | Mikael Häggström, M.D. | CC0 1.0 |
| X-ray | 3 | Hand, dorsoplantar (PA), lateral, oblique | Mikael Häggström, M.D. | CC0 1.0 |
| X-ray | 1 | Finger, fifth finger | Hellerhoff | CC BY-SA 4.0 |
| X-ray | 2 | Knee, AP and lateral | Mikael Häggström, M.D. | CC0 1.0 |
| X-ray | 1 | Femur | Mikael Häggström | CC0 1.0 |
| X-ray | 1 | Upper arm, proximal humerus | Hellerhoff | CC BY-SA 4.0 |
| X-ray | 1 | Lower leg, tibia (three views in one image) | Hellerhoff | CC BY-SA 4.0 |
| X-ray | 3 | Ankle, frontal, lateral and lateral oblique | Mikael Häggström | CC0 1.0 |
| X-ray | 2 | Foot, dorsoplantar and lateral | Mikael Häggström / Mikael Häggström, M.D. | CC0 1.0 |
| X-ray | 1 | Toes, second toe lateral | Mikael Häggström, M.D. | CC0 1.0 |
| X-ray | 2 | Lumbar spine, AP and lateral | FitBro | CC BY-SA 4.0 |
| X-ray | 2 | Cervical spine, AP and lateral | UC San Diego Health Department of Radiology (via Bonepit) | Public domain (US medical imaging; VRT ticket 2018030210000886) |
| X-ray | 1 | Pelvis, AP | UC San Diego Health Department of Radiology | Public domain (US medical imaging, VRT permission) |
| X-ray | 1 | Hip, AP | Drhan9394 | CC0 1.0 |
| X-ray | 1 | Skull, lateral (historical print, 1924) | H. Morley Fletcher | Public domain |
| X-ray | 1 | Skull, lateral (digital view) | Hellerhoff | CC BY-SA 3.0 |
| X-ray | 1 | Jaw, panoramic | Farhang Amini | CC BY 4.0 |
| MRI slice | 2 | Knee, sagittal T1 TSE and sagittal PD TSE FS | Ptrump16 | CC BY-SA 4.0 |
| MRI slice | 2 | Brain, axial T1 and T2 | 511KeV | CC BY-SA 4.0 |
| MRI slice | 2 | Shoulder, sublabral recess (arthrography) and Buford complex (axial T1) | RSatUSZ | CC BY-SA 3.0 |
| CT slice | 3 | Head, axial, coronal and sagittal | Mikael Häggström, M.D. | CC0 1.0 |
| CT stack | 1 | Chest, 40 of 118 axial slices, 512×437 px | Mikael Häggström, M.D. | CC0 1.0 |
| CT stack | 1 | Abdomen and pelvis, 40 of 320 axial slices, 512×328 px | Mikael Häggström, M.D. | CC0 1.0 |

**Licence totals for the 42 reference images:** CC0 1.0 = 24 (21 X-ray + 3 CT slice); CC BY-SA 4.0 = 10 (6 X-ray + 4 MRI); CC BY-SA 3.0 = 3 (2 shoulder MRI + 1 digital skull X-ray); CC BY 4.0 = 1 (jaw); public-domain US medical imaging = 3; public domain (1924 print) = 1. The two CT stacks are CC0 1.0.

**Case images:** 27 images across 19 cases, from Wikimedia Commons: CC BY-SA 3.0 = 10; CC BY-SA 4.0 = 8; CC0 1.0 = 7; CC BY 3.0 = 1; public domain = 1. The third pass added six cases: MCL unhappy triad, scaphoid waist fracture, dynamic scapholunate instability, ankle OCD (CT and X-ray), knee OCD and thoracic scoliosis. Every case image shows the author, licence, source page, change note and "Documented example from the source's own description. Not medically reviewed by OrthoScope."

**Volumes:** TotalSegmentator, CC BY 4.0 (CT-Lite case s0147; MRI v3 case s0666, Zenodo record 22688334). Cropped, resampled and label-renumbered; see `frontend/lib/volumes.json` for the exact changes of each volume.

Asset and licence files under `frontend/public/reference-images/` total **151 files, 7,765,161 bytes** (reference images, stack slices, pass-2 and pass-3 images, 27 case images and 2 licence texts). Volume binaries and meshes under `frontend/public/volumes/` add **5 files, 8,650,260 bytes**. A per-asset snapshot is in `docs/release-2.0-licence-register.csv` (73 rows: 42 reference images, 2 stacks, 27 case images, 2 volumes).

### Draft annotations

- **22 draft outlines on 3 X-rays** (knee AP, knee lateral, hand dorsoplantar). The hand X-ray uses 14 partial bone outlines; the knee images use hand-traced, AI-assisted contours checked by eye.
- **92 draft landmark points on 10 images**: chest PA (9), shoulder Grashey (7), foot dorsoplantar (10), cervical spine lateral (10), wrist dorsoplantar (11), elbow AP (9), ankle frontal (7), pelvis AP (16), skull lateral (4) and brain MRI T1 (9). Landmarks were placed by inspecting the public image and source description (`scripts/dev/build_landmarks.py`), then checked by eye at desktop and mobile sizes.
- Outlines and landmarks are stored separately (`kind: "landmark"` for points); every label is marked draft and not medically reviewed. 29 of 42 reference images remain unannotated and are shown without invented boundaries.

### Changes made to the source files

- **X-rays:** resized to fit the web viewer, converted to grayscale JPEG and metadata removed. No anatomy is added or removed. Brain CT images were cropped to remove the localizer inset. Historical/panoramic images kept as described in their `changes` fields; the digital skull image was converted to grayscale JPEG and stripped of metadata.
- **MRI slices:** resized/converted to JPEG as listed per file; the two original knee slices remain unmodified copies scaled by CSS.
- **CT stacks:** 40 evenly spaced axial slices from each larger public series, resized to 512 px wide, converted to JPEG and metadata removed; scanner text overlays and localizer insets cropped.
- **Case images:** resized or converted to grayscale only; original labels and arrows drawn by the source authors are kept and noted.
- **Volumes:** CT torso cropped to the labelled region with a 6-voxel margin, resampled to max 176 voxels per side (trilinear image, nearest-neighbour labels), labels renumbered, label keys and names taken from the official TotalSegmentator `total` class map (`scripts/dev/totalsegmentator_total_map.json`); spine MRI resampled in-plane from 768×768 to 192×192, 50 binary masks merged into 10 labels, sequence kept as stated by the source (exact weighting not recorded).

Exact source pages, source file names, original URLs, per-slice source numbers, authors, changes and notes are in `frontend/lib/referenceImagesData.json`, `frontend/lib/casesData.json` and `frontend/lib/volumes.json`. Licence texts are copied locally to `frontend/public/reference-images/licenses/CC0-1.0.txt` and `CC-BY-SA-4.0.txt`; other licences link to the official deed (CC BY 4.0, CC BY-SA 4.0/3.0, Public Domain Mark, Commons licensing page).

## Source notes and caveats

The source pages describe the normal reference images as normal examinations, with these details:

- **Chest CT:** 37-year-old man, written informed consent; source notes mild vertebral degenerative changes.
- **Abdomen/pelvis CT:** 21-year-old man, contrast CT after motocross blunt trauma; source reports normal anatomy and no injuries.
- **Shoulder X-rays (Grashey/Y):** source notes a history of recurrent shoulder dislocation, with no abnormality on these views. Axial view (Hellerhoff): 55-year-old, normal variant deltoid tuberosity noted by source.
- **Knee lateral X-ray:** source notes a minimal patellofemoral osteophyte.
- **Ankle lateral X-ray:** source notes a somewhat suboptimal view.
- **Chest X-ray (PA/lateral):** 21-year-old woman; source describes normal chest.
- **Cervical spine X-rays:** normal cervical spine in a 20-year-old male; public domain under US medical-imaging rules (VRT ticket `2018030210000886`).
- **Lumbar spine X-rays:** 34-year-old man; source describes normal lumbar spine.
- **Skull X-rays:** one historical normal adult lateral skull print (1924) and one modern digital lateral skull view (Hellerhoff, CC BY-SA 3.0).
- **Cases:** findings are as described on each Commons source page and repeated in `frontend/lib/casesData.json`; no independent radiological read was done.

These notes are from the source pages. OrthoScope has **not** medically reviewed these images, captions, case texts, volume labels or mappings.

## Anatomy Explorer mapping and regions

- **53 of 54** anatomy structures have a viewable example (public reference image, CT stack, volume and/or simulated knee MRI). **1 remains reference only**; see `configs/imaging_availability.json` and anatomy notes.
- **15 of 15** prioritized regions have at least one viewable image, labelled volume or documented case. No prioritized region is reference only. On `/explore`, **25** browse regions group the content (some regions link to adjacent images or a documented case when no normal image was found, e.g. Forearm → forearm fracture case).
- Structure links are broad navigation labels, not radiological annotations, measurements or findings.
- The Imaging Workspace still has only the **3 synthetic knee MRI exams** (142, 148, 151). Reference images, cases and volumes are not model cases and have no predictions or heatmaps.

## How to regenerate and verify

Run from the repository root. Acquisition scripts need network access and cached Commons metadata under `.run/` (gitignored).

1. `python scripts/build_reference_images.py` builds the pass-1 images and CT stacks (licence checked through the Commons API; VRT basis recorded for the cervical spine pair).
2. `python scripts/dev/acquire_commons_pass2.py` downloads/validates the pass-2 Commons images and documented cases using `.run/commons-pass2-meta.json`; writes `frontend/public/reference-images/pass2/`, `.../cases/` and updates `frontend/lib/referenceImagesData.json` and `frontend/lib/casesData.json`.
3. `python scripts/dev/acquire_commons_pass3.py` adds the modern lateral skull X-ray and the six third-pass cases (MCL unhappy triad, scaphoid fracture, scapholunate instability, ankle and knee OCD, thoracic scoliosis) using `.run/commons-pass3-meta.json`; writes `frontend/public/reference-images/pass3/`, new case files and updates both JSON files.
4. `python scripts/dev/build_volumes.py` builds the two volumes and the 12 CT meshes from the downloaded TotalSegmentator cases, writing `frontend/public/volumes/` and `frontend/lib/volumes.json`. Label keys and names come from the checked-in official class map `scripts/dev/totalsegmentator_total_map.json`. Binary storage order is C order with shape (x, y, z); the viewer indexes voxels as `(x * dy + y) * dz + z`. Data axes are RAS; axial and coronal views draw the patient's right on the viewer's left.
5. `python scripts/dev/build_annotations.py` rebuilds the 22 draft outlines on 3 X-rays.
6. `python scripts/dev/build_landmarks.py` adds the 92 draft landmark points on 10 images to `frontend/lib/annotations.json` (keeping the outline entries).
7. `python scripts/build_review_packet.py` regenerates `docs/medical-review-packet.md`, `frontend/public/review/orthoscope-medical-review-packet.md`, `orthoscope-review-register.csv` and `frontend/lib/reviewRegisterSummary.json` (**156 rows**, all state `unreviewed`).
8. `python scripts/export_education_demo.py` and `python scripts/build_static_education.py --site-url <url> --skip-export` regenerate the static education build when public copy or demo data changes.
9. `/tmp/imgenv/bin/pytest tests/test_reference_images.py tests/test_medical_review_packet.py` validates metadata, licences, asset sizes and totals, cases, volumes, meshes, the official TotalSegmentator label map, RAS orientation, annotation counts (13 images, 22 outlines, 92 landmarks), structure mapping, region availability, the 156-row packet and the static-build prerequisite. `cd frontend && bun test` validates the counts in TypeScript, search index, consistency suite and that `configs/imaging_availability.json` mirrors `frontend/lib/imagingAvailability.ts`.

The per-asset licensing register `docs/release-2.0-licence-register.csv` is a snapshot generated from the three data files plus `frontend/lib/volumes.json`; regenerate it when assets change and compare against `tests/test_reference_images.py`.

## Public and private boundaries

- Private atlas packs under `atlas/packs/` are **not** used or published; the static builder verifies the atlas is absent.
- No restricted dataset (MRNet, MURA, FracAtlas, VerSe, RibFrac, GRAZPEDWRI-DX) or patient record from a clinical system is published.
- No DICOM files, measurements, annotations, diagnostic claims or model results are included for the reference images. Two candidate Commons files were dropped during acquisition: a clavicular fracture image with a patient name visible (PHI) and a 16-panel false-colour knee MRI collage.
- Volume labels are the source dataset's automatic segmentations; 3D surfaces are derived from them and labelled as simplified.
- No item has qualified medical review; externally reviewed annotations remain **0**.

## Limits

- These are **teaching examples**, not a diagnostic case library, not a complete anatomy atlas and not a medical device.
- Coverage targets of 150+ structures and 500+ label instances are **not met**: the public build shows 80 unique anatomical concepts and 194 label instances (114 draft annotations + 80 volume labels).
- Still missing: an isolated PCL tear, an isolated LCL tear, a same-patient T1/T2 Baker cyst pair, a normal adult forearm X-ray (the Forearm region links to the forearm fracture case) and a normal dedicated thoracic spine X-ray (scoliosis case, lateral chest and CT volume are used). MCL is available only inside the unhappy-triad case. 29 of 42 reference images have no annotations.
- CT stacks show 40 of the original slices. Volumes are resampled (2.64 mm isotropic CT; 15 sagittal slices at 2.2 mm for the spine MRI) and are not for measurement. X-rays, CT and MRI are different measurements and are never converted into each other.
- Captions, structure mappings, case texts, volume labels and education notes are **not medically reviewed** by a qualified clinician. Get qualified review before presenting them as clinical teaching material.
