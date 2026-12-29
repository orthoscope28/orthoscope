# OrthoScope 2.0 — Resource Review

Internal working document, 2026-12-29. Each recommended resource was checked live.
“Not verified” means no licence or reuse statement was found on the pages read.
Public accessibility is not a licence to copy content. No restricted content,
image, text or design from these resources is included in OrthoScope 2.0.

## Summary

- **Reusable with conditions:** MRIcroGL (BSD, software), Clinical Anatomy
  (CC BY-NC-SA 4.0), TotalSegmentator dataset (CC BY 4.0), NLM Visible Human
  Project (NLM acknowledgement terms), NCI Imaging Data Commons (>95% CC BY,
  per series), Wikimedia Commons (per-file licences), OpenStax A&P 2e
  (CC BY-NC-SA 4.0 per the current details page; preface still says CC BY),
  Open Anatomy Project (intended open; per-atlas licence not verified).
- **Citation / limited reuse only:** MRI Essentials, IMAIOS e-Anatomy,
  Radiopaedia (images only, non-commercial, attributed).
- **Not reusable without written permission:** FreitasRad, CaseStacks,
  The Radiologist, TeachMeAnatomy, Visible Korean Human (no licence visible),
  Atlas X-Ray (no licence visible), ImagingNestAI (no licence visible).
- **Implemented from this review:** the interaction patterns and design ideas
  below (hover/tap identification, one-at-a-time highlight, label toggles,
  opacity slider, press-and-hold hide, magnifier, side-by-side comparison,
  predict-then-reveal MRI weighting activity, honest “real vs draft” labels,
  daily five-question challenge, source/credit lines, review-status fields).
  No third-party images, models or text were copied.
- **Datasets not integrated in 2.0:** the public 2.0 image set is still the 17
  Wikimedia Commons reference images and 2 sampled CT stacks from 1.0. New
  training/segmentation datasets were evaluated but not downloaded or added,
  because verified public redistribution, storage, preprocessing and expert
  review were not all in place. Nothing was fabricated to meet numeric targets.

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
- **Implemented in 2.0:** orientation header on every scan, zoom/pan/reset,
  keyboard shortcuts, full-screen mode, CT slice stack viewer. Not implemented:
  true multiplanar reconstruction from a volume. 1.0 ships sampled 2D slices
  only (no DICOM geometry, voxel spacing or registered orthogonal planes), so
  fabricating synchronized axial/sagittal/coronal planes would be inaccurate.
- **Unavailable / limitation:** no volumetric DICOM/NIfTI dataset is licensed
  and hosted in the public build; the private owner-preview atlas remains
  unreviewed and is not part of the public 2.0 experience.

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
- **Implemented in 2.0:** case structure documented for future pathology
  cases; no Radiopaedia content copied. Draft pathology cases were **not**
  published because no suitably licensed, verified abnormal image with
  documented diagnosis was available. Normal anatomy stays first.
- **Unavailable / limitation:** no abnormal teaching cases in 2.0; a real
  case library needs licensed abnormal images and qualified review.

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
- **Implemented in 2.0:** our own annotation engine (`annotations.json` +
  `AnnotatedXray.tsx`) supports polygons, per-structure metadata, overlap
  flags, draft/reviewed states and source references. 22 draft outlines exist
  on 3 X-rays; no IMAIOS content is used.
- **Unavailable / limitation:** no licensed expert-labelled multi-structure
  atlas data; the rest of the reference images have no outlines yet.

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
  case player is not replicated.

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
- **Implemented in 2.0:** visible “Draft outline · not medically reviewed”
  badges, method disclosure per outline, and “Real vs draft” table on About.
  3D models were **not** added because no licensed model was available and we
  will not use anatomically unverified models for display.
- **Unavailable / limitation:** no public 3D content in 2.0.

## Independently researched open resources

| Resource | URL | Licence verified | Use in 2.0 |
| --- | --- | --- | --- |
| Wikimedia Commons — medical imaging | https://commons.wikimedia.org/wiki/Category:Medical_imaging | Per file (CC0, CC BY, CC BY-SA, PD) | **Source of all 17 reference images and 2 CT stacks** (from 1.0); 3 of these images carry new draft outlines. |
| OpenStax Anatomy & Physiology 2e | https://openstax.org/details/books/anatomy-and-physiology-2e | CC BY-NC-SA 4.0 per book page (preface inconsistency noted) | Referenced in anatomy notes and lesson reading; no text copied. |
| TotalSegmentator CT dataset | https://doi.org/10.5281/zenodo.22688904 | CC BY 4.0 (DataCite) | Evaluated for future expert segmentation layers; not downloaded in 2.0. |
| NLM Visible Human Project | https://www.nlm.nih.gov/research/visible/ | NLM terms; acknowledgement required | Future cross-section comparison source; not integrated. |
| NCI Imaging Data Commons | https://portal.imaging.datacommons.cancer.gov/ | Per series; >95% CC BY | Future source for labelled CT/MRI series with verified per-series licences; not integrated. |
| Open Anatomy Project | https://www.openanatomy.org/ | Intended open; per-atlas licence not verified | Future 3D atlas candidate; not integrated. |

## What was implemented, in one line each

- Hover/tap identification on real X-rays with precise polygon hit-testing; no
  rectangular hover zones.
- One structure highlighted at a time; label; leader line; dashed outline for
  overlapping structures; opacity slider; Labels toggle; press-and-hold hide;
  magnifier; zoom/pan/pinch; reset; fullscreen; keyboard navigation; text
  buttons for every structure.
- Draft method and review status shown on every selection; nothing is called
  reviewed or authoritative. No expert-annotated or approved dataset was
  available, so the initial outlines are explicitly computer-assisted or
  AI-assisted traces awaiting review.
- Body-region Explore map, side-by-side Compare presets with “same person?”
  disclosures and predict-then-reveal MRI weighting check, five-question daily
  challenge with explanations, simplified five-destination navigation, new
  visual tokens, About/sources/review page.
- Not implemented: labelled pathology cases, ultrasound, multiplanar
  reconstruction, public 3D models, additional licensed datasets. Each is
  blocked by licensing, missing verified data, or review capacity, and is not
  faked.

## Note on the 3 annotated images

The three annotated images are the **knee AP X-ray**, **knee lateral X-ray**
(hand-traced, AI-assisted, checked by eye) and **hand dorsoplantar X-ray**
(computer-assisted bone contours, 14 partial outlines). All three were already
part of the 1.0 public reference set (Wikimedia Commons, CC0 1.0). No new
third-party image was added in 2.0 code.
