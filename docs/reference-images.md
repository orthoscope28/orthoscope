# Public reference images

Date: 2026-12-23. Public route: `/reference/`.

## What is published

The public educational edition shows **17 single reference images** and **2 scrollable CT slice stacks** from Wikimedia Commons. They are normal-anatomy examples. They are separate from OrthoScope's simulated knee MRI model exercise and are not linked to model output, heatmaps, measurements or diagnoses.

| Material | Count | Region and view | Author | Licence |
| --- | --- | --- | --- | --- |
| X-ray | 1 | Chest, posteroanterior (PA) | Mikael Häggström | CC0 1.0 |
| X-ray | 2 | Shoulder, Grashey (AP glenoid) and Y (scapular) | Mikael Häggström | CC0 1.0 |
| X-ray | 2 | Elbow, anteroposterior (AP) and lateral | Mikael Häggström, M.D. | CC0 1.0 |
| X-ray | 2 | Wrist, dorsoplantar (PA) and lateral | Mikael Häggström, M.D. | CC0 1.0 |
| X-ray | 1 | Hand, dorsoplantar (PA) | Mikael Häggström, M.D. | CC0 1.0 |
| X-ray | 2 | Knee, anteroposterior (AP) and lateral | Mikael Häggström, M.D. | CC0 1.0 |
| X-ray | 2 | Ankle, frontal and lateral | Mikael Häggström | CC0 1.0 |
| X-ray | 1 | Foot, dorsoplantar (DP) | Mikael Häggström, M.D. | CC0 1.0 |
| X-ray | 2 | Cervical spine, anteroposterior (AP) and lateral | Staff at the Department of Radiology, UC San Diego Health (via Bonepit) | Public domain (US medical imaging; VRT ticket 2018030210000886) |
| MRI | 2 | Knee, sagittal PD TSE FS and sagittal T1 TSE (single slices) | Ptrump16 | CC BY-SA 4.0 |
| CT stack | 1 | Chest, 40 of 118 axial slices, 512×437 px | Mikael Häggström, M.D. | CC0 1.0 |
| CT stack | 1 | Abdomen and pelvis, 40 of 320 axial slices, 512×328 px | Mikael Häggström, M.D. | CC0 1.0 |

Total: **15 X-rays + 2 knee MRI slices + 2 CT stacks**. The gallery has 19 selections (2 stacks and 17 single images). Asset and licence files total 99 files, 3,844,075 bytes.

Cervical spine source: UC San Diego Health Department of Radiology via Bonepit, 14 March 2018. The source describes a normal cervical spine in a 20-year-old male. Wikimedia VRT ticket `2018030210000886` confirms public-domain status under US medical-imaging rules (Public Domain Mark 1.0).

### Changes made to the source files

- **X-rays:** resized to fit the web viewer, converted to grayscale JPEG and metadata removed. No anatomy is added or removed.
- **Knee MRI slices:** unmodified copies of the two source JPG files; the viewer scales them with CSS only.
- **CT stacks:** 40 evenly spaced axial slices from each larger public series, resized to 512 px wide, converted to JPEG and metadata removed. The right-side scanner text/date overlay and localizer inset are cropped from the chest CT; the coronal localizer inset is cropped from the abdomen/pelvis CT. These are 40-slice samples, not the full volumes.

Exact source pages, source file names, original URLs, per-slice source numbers, authors, changes and notes are in `frontend/lib/referenceImagesData.json`. Each gallery entry shows its author, source page, source file, changes and licence. Licence texts are copied locally to `frontend/public/reference-images/licenses/CC0-1.0.txt` and `CC-BY-SA-4.0.txt`.

## Licences and attribution

- **CC0 1.0** — 13 X-rays and both CT stacks. Attribution is not required by the licence; the gallery still credits the author and links to the source page.
- **Public domain (US medical imaging)** — the two cervical spine X-rays from UC San Diego Health via Bonepit. Wikimedia VRT ticket `2018030210000886`; Public Domain Mark 1.0. The gallery credits the source and links the licence.
- **CC BY-SA 4.0** — the two unmodified knee MRI slices by Ptrump16. The gallery shows the author, licence and source link; the unmodified copies stay under CC BY-SA 4.0.

## Source notes and caveats

The source pages describe these as normal examinations, with these details:

- **Chest CT:** 37-year-old man, written informed consent; source notes mild vertebral degenerative changes.
- **Abdomen/pelvis CT:** 21-year-old man, contrast CT after motocross blunt trauma; source reports normal anatomy and no injuries.
- **Shoulder X-rays:** source notes a history of recurrent shoulder dislocation, with no abnormality on these views.
- **Knee lateral X-ray:** source notes a minimal patellofemoral osteophyte.
- **Ankle lateral X-ray:** source notes a somewhat suboptimal view.
- **Chest X-ray:** taken after a collision during a football game; no acute chest injury is reported on the source page.
- **Cervical spine X-rays:** source describes a normal cervical spine in a 20-year-old male, anteroposterior and lateral views; public domain under US medical-imaging rules (VRT ticket `2018030210000886`).

These notes are from the source pages. OrthoScope has **not** medically reviewed these images, captions or mappings.

## Anatomy Explorer mapping

Public reference views are linked into Anatomy Explorer for navigation and teaching:

- **38 of 54** anatomy structures have a viewable example (simulated knee MRI and/or a public reference image).
- **14 of 15** prioritized regions have viewable imaging. The only reference-only region is **Skull and jaw**.
- Structure links are broad navigation labels, not radiological annotations, measurements or findings. Some images show several structures; one image can link to more than one structure.
- The Imaging Workspace still has only the **3 synthetic knee MRI exams** (142, 148, 151). Reference images are not model cases and have no predictions or heatmaps.

## How to regenerate and verify

1. Run `.venv/bin/python scripts/build_reference_images.py`. The script checks each file's licence through the Wikimedia Commons API (and the recorded VRT/public-domain basis for the two cervical spine X-rays) before download and accepts only CC0 1.0, CC BY-SA 4.0 and the public-domain cervical spine pair. Originals are cached in `.run/downloads/reference/` (not committed) so reruns do not need the network.
2. Outputs are written to `frontend/public/reference-images/` (`xrays/`, `mri/`, `stacks/<id>/slice-01.jpg` to `slice-40.jpg`, `licenses/`) and metadata to `frontend/lib/referenceImagesData.json`.
3. The typed access layer is `frontend/lib/referenceImages.ts`. The gallery page is `frontend/app/reference/page.tsx`; deep links use `?image=<id>` and `?stack=<id>`.
4. Rebuild the public static edition with `.venv/bin/python scripts/build_static_education.py --site-url https://orthoscope-education-y65uyy.freebuff.site`, then run `.venv/bin/python scripts/check_links.py`. Local and live browser checks should include `/reference/`, `/anatomy/` and `/workspace/`.

## Public and private boundaries

- The private atlas packs under `atlas/packs/` are **not** used or published. The atlas and its internal reference volumes and bone models stay excluded from the default public build.
- No restricted dataset (MRNet, MURA, FracAtlas, VerSe, RibFrac, GRAZPEDWRI-DX, TotalSegmentator) or patient case from a clinical system is published.
- No DICOM files, measurements, annotations, diagnostic claims or model results are included for the reference images.
- No public analytics collection or stored feedback inbox is added by this page; those remain full-app only on the static host.

## Limits

- These are **normal-anatomy examples**, not a diagnostic case library and not a complete anatomy atlas.
- Coverage is partial: 16 of 54 structures and 1 of 15 prioritized regions (Skull and jaw) remain reference-only.
- The CT stacks show only 40 of the original slices. Image quality is limited to a web viewer, not a diagnostic workstation. X-rays, CT and MRI are different measurements and are never converted into each other.
- Captions, structure mappings and education notes are not medically reviewed by a qualified clinician. Get qualified review before presenting these images as clinical teaching material.
