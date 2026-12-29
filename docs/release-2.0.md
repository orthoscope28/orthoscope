# OrthoScope 2.0 — Release Notes, Status and Runbook

Date: 2026-12-29 (second development pass) · Branch: `orthoscope-2.0` · Status: **preview candidate, not deployed to production**
Production (`main` at commit `e2a12e5`, the live 1.0 app on Render) is untouched.

## 1. Release state and backup

| Item | Value |
| --- | --- |
| Working branch | `orthoscope-2.0` (based on `main` at 1.0; first 2.0 pass at `bc2f6ac`/`16805ec`, second pass on top) |
| Backup branch | `backup/1.0-pre-2.0` (1.0 code before 2.0 work) |
| Backup tag | `v1.0.0-backup` (annotated, same commit) |
| Production | Not changed. `main` is untouched; the live 1.0 services keep their existing deploys (`OrthoScope - IMI` deploy `dep-dcpf1irtqb8s73al20h0`, commit `e2a12e5`; `orthoscope-web` on `main`). |
| Database and analytics | Same API service `OrthoScope - IMI`, same disk `/app/data/orthoscope.db`, `ORTHOSCOPE_ANALYTICS_RETENTION_DAYS=36500` already set on Render. No migration, no delete, no reset. |
| **Public preview (web)** | **https://orthoscope-2-web-preview.onrender.com/** — free Render web service `orthoscope-2-web-preview` (`srv-dcpjo6lckfvc73c14ltg`), branch `orthoscope-2.0`, plan `free`, region oregon, auto-deploy off. Builds `frontend/Dockerfile` with `BACKEND_URL=https://orthoscope-2-api-preview.onrender.com` and `SITE_URL=https://orthoscope-2-web-preview.onrender.com`. |
| **Public preview (API)** | **https://orthoscope-2-api-preview.onrender.com** — free Render web service `orthoscope-2-api-preview` (`srv-dcpjo2vlk1mc73a7l3h0`), same branch, plan `free`, region oregon, auto-deploy off. Mode `demo`, `ORTHOSCOPE_AUTO_SYNTHETIC=0`, `ORTHOSCOPE_ANALYTICS_RETENTION_DAYS=36500`, ephemeral SQLite in `/app/data` (no disk). Completely separate from production data. |
| Preview limits | Free Render web services sleep after about 15 minutes idle; the first request after sleep can take up to about a minute. Preview analytics and feedback live only in the preview API and reset when it restarts. Preview pages allow search-engine indexing. |
| Git state | Second-pass code and docs are committed on `orthoscope-2.0` and pushed to `origin/orthoscope-2.0`: `fb945d6` (first second-pass build), `5b1ccad` (audit fixes: official CT label map, radiological orientation, counts, copy) and a docs-only commit that records the public preview results in §5. `main` and production are untouched. |

## 2. What the second development pass adds

### Priority 1 — Image library expansion (no fabricated content)
- **41 public reference images** (up from 17): 32 X-ray, 6 MRI slices and 3 CT slices, from Wikimedia Commons. Licences: CC0 1.0 (24), CC BY-SA 4.0 (10), CC BY-SA 3.0 (2), CC BY 4.0 (1), public domain US medical imaging with VRT ticket 2018030210000886 (3), public-domain 1924 print (1).
- New regions covered by images: shoulder axial view, humerus, tibia, pelvis AP, hip, femur, lumbar spine AP and lateral, brain CT (axial, coronal, sagittal), brain MRI (T1 and T2), shoulder MRI labrum variants (sublabral recess, Buford complex), panoramic jaw, historical lateral skull, chest lateral, hand lateral and oblique, foot lateral, ankle lateral-oblique, fifth finger, second toe.
- **13 documented pathology cases (21 images)** on `/cases`, kept separate from normal anatomy: tibial plateau fracture (X-ray vs CT 3D), ACL tear (T1, PD, side by side), Baker cyst, discoid meniscus, shoulder dislocation with Bankart and Hill-Sachs lesions, hip fracture (X-ray vs CT), knee osteoarthritis, patellar dislocation, child's elbow supracondylar fracture, Achilles tendon rupture (X-ray and ultrasound), rib fracture, ankle fracture, forearm fracture (child).
- Every file records source page, original URL, author, licence, licence URL, changes and a "not medically reviewed" note. Two candidate files were **dropped**: a clavicular fracture image containing a patient name (PHI) and a 16-image knee MRI collage in false colour. Brain CT slices were cropped to remove localizer insets. No tracking parameters in source links.
- **Not found / blocked** (documented, not faked): PCL, MCL, LCL, osteochondral and scaphoid-tear cases; a same-patient T1/T2 Baker cyst pair; a normal forearm X-ray (region links to the forearm fracture case); a modern skull radiograph (historical 1924 print only); a dedicated thoracic spine radiograph (lateral chest and CT volume are used).

### Priority 2 — Interactive anatomy on more images
- **2 real labelled volumes** from TotalSegmentator (CC BY 4.0): CT torso (case s0147, 125×95×176 voxels, 2.64 mm isotropic, **70 labels**) and spine MRI (case s0666, 15×192×192 voxels, 2.2/1.82/1.82 mm, **10 labels**). Total **80 volume labels**.
- **Label names come from the official TotalSegmentator `total` class map**, checked in at `scripts/dev/totalsegmentator_total_map.json` (117 labels); `scripts/dev/build_volumes.py` derives keys, names and groups from it by rule, and a pytest check verifies every CT label against the map. The CT crop labels the heart, aorta, kidneys, left kidney cyst, T9–T12, L1–L5, S1 and sacrum; this crop has no cervical vertebrae.
- Volume viewer (`frontend/components/explore/VolumeViewer.tsx`): hover readout, click to lock a structure, click again or Clear to release, dimming of other labels, filterable structure list grouped by organ system, jump-to-structure, label overlay fill / outline / off, opacity slider, hide labels, estimated volume in cm³ with voxel count, "at the crosshair" readout, keyboard access on every plane, analytics events `structure_selected` and `first_structure_identified` with `method: "dataset-segmentation"`.
- Draft outlines remain **22 outlines on 3 X-rays** (knee AP, knee lateral, hand dorsoplantar). The new reference images do not have invented outlines.
- **All labels are marked as unreviewed**: X-ray outlines as "Draft outline · not medically reviewed"; volume labels as "automatic dataset segmentation, not checked by a clinician for this release". Externally reviewed annotations: **0**.

### Priority 3 — Real volumetric MPR
- True multiplanar reconstruction from real voxel arrays (binary Int16 intensity + Uint8 labels, geometry in RAS axes and millimetre spacing): **axial, coronal and sagittal** planes rendered per voxel from the volume, not from pre-flattened pictures.
- **Synchronized crosshair**: one 3-D position shared by all three planes; click any plane to move it; arrow keys move in-plane, PageUp/PageDown move the slice, Shift moves faster; three sliders show voxel position and millimetres from the volume edge.
- **Window/level**: presets per volume (CT: soft tissue, abdomen, lung, bone; MRI: default, higher contrast, wider range) and width/level sliders; CT values explained as Hounsfield units.
- **Orientation markers** on every plane (A/P, R/L, S/I), radiological left-right convention. Axial and coronal slices draw the patient's right side on the viewer's left. The first preview build mirrored these two planes; this pass fixes the column mapping in `pixelOf`, `voxelOf`, the render loop and hit-testing. A pytest check confirms on the raw RAS arrays that liver and right kidney lie on the patient's right (mean x > dx/2) and spleen and left kidney on the patient's left.
- Layouts: all three planes or one plane large. The spine MRI (only 15 slices left–right) opens on its sagittal view with a visible note that the axial and coronal reformats are thin slabs; the planes remain linked.
- Voxel storage order verified against the source arrays after a browser check showed stripe artefacts with the wrong order; fixed to (x, y, z) C order and re-checked in the browser (anatomy now displays correctly in all three planes and the crosshair readout matches the selected structure).

### Priority 4 — Teaching content
- **6 new lessons** (12 → **18**), each with an Explore activity and a quick check: shoulder labrum normal variants vs tears, MRI weighting (T1/T2/PD), knee ligaments/menisci and MRI sequences, X-ray vs CT in fractures, real volumes and planes, normal variant vs disease. Existing 12 lessons and quiz answer ids unchanged; old progress still valid.
- **13 new Compare presets** (9 → **22**), all 9 existing presets kept: shoulder AP vs axial, shoulder labrum normal variant vs Bankart tear, brain T1 vs T2, brain CT axial vs sagittal, chest PA vs lateral, lumbar spine AP vs lateral, ankle frontal vs lateral-oblique, hand oblique vs lateral, knee normal vs osteoarthritis, tibial plateau fracture X-ray vs CT, ACL T1 vs PD, hip fracture X-ray vs CT, Achilles X-ray vs ultrasound.
- Sectional references: real axial/coronal/sagittal planes with orientation and a plane lesson. Interactive 3D: 12 simplified surfaces (liver, spleen, right kidney, left kidney, stomach, heart, aorta, urinary bladder, pancreas, vertebra L3, right hip bone, left femur; marching cubes on the CT label masks, decimated).
- **Blocked** (no clean licensed source found): PCL/MCL/LCL/meniscus tears as separate case items beyond the ACL lesson, osteochondral lesion, scaphoid tear, same-patient cyst T1/T2 pair, expert-built interactive 3D atlas (only simplified surfaces derived from CT labels are shown).

### Priority 5 — RESOURCE_REVIEW.md
- `RESOURCE_REVIEW.md` updated for the second pass: the 12 named recommendations keep their verified URL, licence finding, features and limitations, with what changed; a repository table adds TotalSegmentator CT-Lite (Hugging Face redistribution), TotalSegmentator CT, TotalSegmentator MRI v3, MSD Task 04, NCI IDC, NIH ChestX-ray14, TCIA, PhysioNet, OpenNeuro, Grand Challenge, fastMRI, MRNet, MURA, OAI, Open Knee(s), VerSe/FracAtlas/GRAZPEDWRI-DX/RibFrac (registry), Visible Human, Visible Korean Human, Open Anatomy Project and OpenStax. Each row states URL, documented licence, suitability, access route and status (integrated / evaluated / rejected / blocked / not re-verified).

### Priority 6 — Inconsistency fixes
- `frontend/lib/contentCounts.ts` is now the single source of truth for counts; About, Home, Educators, Search, Compare/Explore layout metadata and the review packet generator read the data (or were updated to match it). About's "Real vs draft" table, version history, credits list and review paragraph were rewritten; Home cards and facts, Educators review counts, Search coverage text, metadata descriptions and Learn/Compare layout descriptions were updated.
- Stale "synthetic/phantom only" wording in lesson explanations was replaced with accurate wording (real volumes and real public images exist; the 3 synthetic knee MRI exams remain clearly labelled as simulated).
- Anatomy Explorer notes for skull, mandible and calcaneus no longer say "no viewable image yet"; the viewable structure count is 41 of 54 (13 remain reference only).
- Review packet regenerated: 133 items (41 images, 2 stacks, 3 draft outline sets, 2 volumes, 13 cases, 54 anatomy entries, 18 lessons), all `not_reviewed`; `docs/medical-review-packet.md`, `frontend/public/review/orthoscope-medical-review-packet.md` and `orthoscope-review-register.csv` updated.

### Priority 7 — Analytics wording and production data preservation
- **Root cause of "No analytics are installed in this build":** `PrivacyControls.tsx` started with client state `false` and only checked the analytics endpoint inside `useEffect`. Server-rendered HTML therefore always contained the "no analytics" text, and it changed only after hydration. Fixed by initialising state from `analyticsEndpointUrl()` during render, so server and client HTML agree. Verified with `curl` against the built server: `/about` contains "anonymous, aggregate usage events" and no "No analytics are installed" text.
- Privacy text updated: no cookies/accounts/uploads; anonymous aggregate events (path, event name, content id, coarse device type, random per-tab id); no free-text answers, search text, IP addresses, fingerprints or medical data; owner visits and automated tests excluded; data kept long-term in the owner database so visitor totals and history are preserved. The local opt-out checkbox now appears when analytics is configured.
- Production preservation: no code in the second pass touches the database schema, the retention variable or the production services. Production was not deployed, reset or migrated. `ORTHOSCOPE_ANALYTICS_RETENTION_DAYS=36500` remains on `OrthoScope - IMI`; preview has its own ephemeral SQLite; backup branches/tags unchanged.

### Priority 8 — Simple design
- Existing 2.0 visual system kept. The new content follows progressive disclosure: Cases is one extra top-level destination; the volume viewer keeps structure list, label/window controls and the 3D tab inside a single viewer card; new lessons point to one activity; Compare presets scroll in one row; mobile stacks the three planes vertically.
- No new npm dependencies (3D viewer is a small custom WebGL1 renderer; volume data is plain binary + JSON).

### Priority 9 — Browser QA
Checks run in the browser (Chromium via Playwright on the local production build connected to a local demo API) and on the public preview after redeploy; see §5.

## 3. Counts before and after (required table)

Counting rules: a **reference image** is one single normal-anatomy image (X-ray, MRI slice or CT slice). CT slice stacks and volumes are counted separately and never as images. **Unique imaging cases** are distinct public source studies, counted once per person/study:
- Multi-image documented cases count once (13 case cards = 13 cases).
- The 2 CT stacks and 2 volumes are 4 further studies.
- Among the 41 reference images, six source-confirmed same-person studies are counted once: chest PA + lateral (2 images), ankle frontal + lateral + lateral-oblique (3), cervical spine AP + lateral (2), brain CT axial + coronal + sagittal (3), lumbar spine AP + lateral (2), hand oblique + lateral (2). They cover 14 images; the other 27 images are single studies. Reference studies = 6 + 27 = 33.
- Pairs whose source pages do not confirm a shared patient count as two studies (for example knee X-rays, knee MRI T1 vs PD FS, shoulder Grashey vs Y, brain MRI T1 vs T2, wrist, elbow, foot).
- Total unique imaging cases = 33 + 13 + 2 + 2 = **50**.
**Unique labelled structures** collapse left/right pairs and groups (ribs, vertebrae by spine region, lung lobes) into one anatomical concept and merge the outline registry ids with the volume label keys: 8 outline concepts + 37 volume concepts (CT 33, MRI 9, with 5 shared concepts counted once: aorta, deep back muscles, esophagus, liver, spinal cord) − 1 overlap with the outlines (femur) = 44. **Externally reviewed annotations** are labels a qualified clinician has reviewed; none exist.

| Measure | 1.0 | 2.0 second pass |
| --- | ---: | ---: |
| Total individual reference images | 17 (15 X-ray, 2 MRI) | **41** (32 X-ray, 6 MRI slice, 3 CT slice); plus 21 documented case images |
| Unique imaging cases | 17 (15 reference studies + 2 CT stack studies) | **50** (33 reference studies + 13 documented cases + 2 CT stacks + 2 volumes) |
| CT volumes | 0 (2 sampled 40-slice CT stacks) | **1** real CT volume (70 labels); 2 stacks kept |
| MRI volumes | 0 | **1** real MRI volume (10 labels) |
| Anatomical regions | 10 Explore regions; 14 of 15 prioritized regions had a viewable image | **25** browse regions; 15 of 15 prioritized regions have a viewable image, volume or case |
| Unique labelled structures | 8 (outline registry ids) | **44** (8 outline concepts + 37 volume concepts − 1 overlap [femur]) |
| Individual annotation instances | 22 draft outlines | **102** (22 draft outlines + 80 volume labels) |
| Labelled images | 3 X-ray images with draft outlines | **3** X-ray images with draft outlines (unchanged); 3 single CT/MRI slices are unlabelled |
| Labelled volumetric series | 0 | **2** (1 CT, 1 MRI) |
| Educational lessons | 12 | **18** |
| Comparison activities | 9 | **22** |
| Documented pathology cases | 0 | **13** (21 images) |
| Integrated 3D models | 0 | **12** simplified surfaces derived from the CT label masks (liver, spleen, kidneys, stomach, heart, aorta, pancreas, urinary bladder, vertebra L3, right hip bone, left femur; 1 volume, not a full atlas) |
| Externally reviewed annotations | 0 | **0** (no clinician has reviewed any label or case) |
| Public 2D reference selections on `/reference` | 19 (17 images + 2 stacks) | **43** (41 images + 2 stacks) |
| Review register rows | 85 | **133** (all `not_reviewed`) |

Against the 1.0 master-prompt expansion targets (25+ regions, 150+ structures, 100+ images, 15+ series, 10+ comparisons, 500+ annotations): regions (25), comparisons (22) and unique labelled structures (44 of 150) are partially met; 100+ images (41 + 21 case images = 62), 15+ series (2 stacks + 2 volumes) and 500+ annotations (102) are **not met**. The gap is reported, not hidden: honest, licensed, reviewed content was not available for the rest.

## 4. Checklist against the original master prompt

| # | Original requirement | Status | Evidence / reason |
| --- | --- | --- | --- |
| 1 | Identity, audience, real vs draft transparency | Completed | Home, About "Real vs draft" table, badges on Explore/Cases/Volumes |
| 2 | Review all 12 recommended resources + additional open ones | Completed (second pass) | `RESOURCE_REVIEW.md` with 12 named resources + repository table |
| 3 | Visual refinement, light and dark themes | Completed (1.0 pass, kept) | Tokens in `globals.css`; browser checks; new pages use the same tokens |
| 4 | Homepage with immediate real interaction | Completed (kept, copy updated) | Interactive knee X-ray; counts now read from `contentCounts.ts` |
| 5 | Five-destination navigation, progressive disclosure | Completed (+1 destination) | Top bar now Explore, Compare, Cases, Learn, Research, About; mobile drawer; legacy routes return 200 |
| 6 | Hover/tap identification system | Completed, more content (draft/dataset labels) | 22 draft outlines on 3 X-rays; 80 hover/click labels on 2 real volumes with list, chips, keyboard |
| 7 | Labels outside scan with leader lines, collision avoidance | Partial (unchanged from 1.0) | Labels sit near the structure with leader lines and greedy collision avoidance on X-rays; volume labels are overlay colours with a crosshair readout |
| 8 | Scalable annotation pipeline | Completed (dev pipeline) | `scripts/dev/build_annotations.py`, `build_volumes.py`, `acquire_commons_pass2.py`; JSON schemas `orthoscope-annotations/1`, `orthoscope-volumes/1`, `orthoscope-cases/1` |
| 9 | Body-region and image expansion | Partial | 41 reference images + 2 stacks + 13 cases + 2 volumes across 25 regions; 15/15 prioritized regions covered; gaps listed in §2/§7 |
| 10 | Advanced viewer (window/level, MPR, preload) | Completed for two volumes | True 3-plane MPR, shared crosshair, window/level, orientation markers, mm sliders; no DICOM import or multi-volume preload |
| 11 | 3D anatomy | Partial / derived only | 12 simplified surfaces from CT dataset labels (WebGL, rotate/zoom/focus); no expert-built atlas, not measurements |
| 12 | Side-by-side modality and projection comparisons | Completed | 22 presets (all 9 existing kept), disclosures, linked selection on annotated knee X-rays, stack slider |
| 13 | MRI weighting predict-then-reveal activity | Completed | Knee T1 vs PD FS preset + new MRI weighting lesson; brain T1 vs T2 preset |
| 14 | Normal anatomy before pathology | Completed | Normal gallery and explorations first; cases on a separate `/cases` page, never mixed into normal references |
| 15 | Pathology case library | Partial | 13 documented cases (21 images) with source-based teaching and disclosures; 5+ requested entities missing (§7) |
| 16 | Learning paths and activities | Partial → improved | 18 lessons each with an Explore activity and quick check; named multi-lesson learning paths not built |
| 17 | First-time onboarding | Completed (kept) | 4-step quick tour with skip/restart |
| 18 | Beginner and advanced levels | Completed (kept) | Simple/Advanced toggle; lesson levels |
| 19 | AI/research audit and honest labelling | Partial | Research hub, synthetic model demos labelled; audit of 1.0 research models unchanged |
| 20 | Medical content review system | Partial | 133-row register, review status fields and draft/dataset labels, About review page, feedback categories; no reviewer accounts/workflow UI yet; 0 reviews |
| 21 | Search and discovery | Completed | Local search now indexes 41 images, 2 stacks, 2 volumes, 13 cases, lessons and research; "ACL" returns the ACL case and the knee ligament lesson; volumes found by "torso CT" / view filter "MPR" |
| 22 | Instagram / social landing | Partial (unchanged) | Deep links and OG metadata; no new artwork |
| 23 | Analytics funnel and owner dashboard | Partial | Existing events, visitor totals and console preserved; new events `structure_selected` / `first_structure_identified` fire for volumes too; funnel charts not built |
| 24 | Feedback system | Partial (reused 1.0 form) | Top-bar feedback, Explore context links; categories/export unchanged |
| 25 | Mobile experience | Partially verified | 390 px: Home, Cases, Compare, Learn and the volume viewer have no horizontal overflow; planes stack; real phones not tested |
| 26 | Performance targets (Lighthouse 95+, LCP < 2.5 s, INP < 200 ms) | Not measured | No Lighthouse run; volume files total about 8.65 MB and load only when a volume is opened; pages load images lazily as before |
| 27 | Accessibility (WCAG 2.2 AA) | Partially verified | Keyboard path on canvases (focusable planes, arrow keys, PageUp/PageDown, labels on sliders and buttons, aria-live readout); no axe/screen-reader audit run |
| 28 | SEO | Partially implemented | Titles/descriptions/sitemap updated (`/cases` added, new counts); production `SITE_URL` still to set on Render |
| 29 | QA across Chrome/Safari/Firefox/mobile | Partially verified | Chromium-based browser checks (desktop 1440×1000, mobile 390×844); Safari, Firefox, real phones, Instagram in-app browser not tested |
| 30 | Preview without overwriting production | Completed | Separate Render preview services; production untouched (see §1, §5) |
| 31 | Deploy and rollback instructions | Completed | §6 below |

### Second-pass priority list (from the owner's 9 priorities)

| Priority | Status | Notes |
| --- | --- | --- |
| 1. Expand library beyond Wikimedia across 22 body parts; record every dataset URL/licence/suitability/access/status | Done, with gaps | 24 new reference images + 21 case images, all from Wikimedia Commons (no other open source offered clean, licensed single normal images); dataset review table in `RESOURCE_REVIEW.md`; 25 regions browsable; blockers listed |
| 2. Expand interactive identification incl. CT/MRI segmentation datasets | Done for 2 datasets | 80 dataset labels on 2 volumes with the full control set; X-ray outlines unchanged at 22 on 3 images (draft, unreviewed) |
| 3. True axial/coronal/sagittal MPR, synchronized crosshairs, geometry slice nav, window/level, orientation markers | Done | `VolumeViewer.tsx`; radiological left/right fixed and verified in browser |
| 4. Professor-recommended teaching content | Done in part | 6 lessons + 13 comparisons + 13 cases + 3D + sectional references; specific missing cases/structure requests listed in §7 |
| 5. Complete `RESOURCE_REVIEW.md` | Done | 12 named resources + 24 repository rows with URL, licence, suitability, access, status |
| 6. Fix "synthetic" wording etc.; one source of truth for counts | Done | `contentCounts.ts`; copy and anatomy notes updated; packet regenerated |
| 7. Explain/fix "no analytics installed"; verify production data preservation | Done | SSR bug fixed and verified; production untouched, retention unchanged |
| 8. Simple UI with progressive disclosure | Done | One extra nav item, viewer tabs, collapsible case details, 3-plane stacking on mobile |
| 9. Browser QA of deployed preview desktop + mobile | Done (see §5) | Results recorded below after redeploy |

## 5. Verification actually run (second pass)

- `cd frontend && ./node_modules/.bin/tsc --noEmit` — exit 0.
- `cd frontend && bun test` — **87 pass, 0 fail** (10 files), including updated search index tests (58 imaging items = 41 images + 2 stacks + 2 volumes + 13 cases; 18 lessons; MPR view filter), lesson count 18, and a new `imagingAvailability.test.ts` (configs JSON mirrors the TS module; counts derive from shipped data and equal the pinned totals 41/25/22/18/13/80/12/44; every volume mesh key resolves).
- `pytest tests/test_reference_images.py` — **8 pass**: metadata/licence counters, asset existence and exact file/byte totals (144 files, 7,195,984 bytes), case metadata/assets (13 cases, 21 images), volume binaries and meshes (70 + 10 labels, 12 meshes, sizes match dims), official TotalSegmentator label map (every CT label key equals the official `total` map entry for its source label; Heart, Aorta, Vertebra L3, Left kidney cyst, Right hip bone, Left rib 12; no C0/C-1 names; every meshKey resolves; MRI label set pinned), RAS orientation (liver and right kidney mean x > dx/2, spleen and left kidney < dx/2), structure mapping (41 viewable structures, no stale notes), region/category availability (15/15 available), counts module derives from data.
- `pytest tests/test_v2_analytics.py tests/test_api.py tests/test_v2_anatomy.py tests/test_release_rc.py tests/test_public_demo_bundle.py tests/test_atlas.py tests/test_v3_analytics.py` — pass. `tests/test_medical_review_packet.py`: register/generator tests pass (133 rows, all `not_reviewed`); the test that reads the generated static demo folder (`public-demo/education-build/`) fails in this environment because that build output is git-ignored and not generated here (pre-existing, unrelated to this change).
- `NEXT_TELEMETRY_DISABLED=1 next build` — compiled successfully, 28/28 pages (includes `/cases`).
- Browser checks on the local production build (`next start`, Chromium via Playwright, 1440×1000 unless noted):
  - `/explore?region=abdomen-pelvis&volume=ct-torso`: region stays "Abdomen and pelvis"; the three planes render real anatomy (axial, coronal, sagittal) with label colours, crosshairs and orientation markers; clicking "Liver" moves the crosshair onto the liver, the readout names the locked liver with its estimated volume and voxel count, and the liver overlay sits on the viewer's left half (R marker) in both the axial and the coronal plane (2163 of 2567 coloured overlay pixels left on axial, 2516 of 2770 on coronal); no console errors.
  - Structure filter: "heart" lists Heart; "vertebra" lists Vertebra S1, L5, L4, L3, L2, L1, T12, T11, T10, T9 only; no "C0" or "C-1" names appear.
  - 3D tab: 12 surfaces listed (Liver, Spleen, Right kidney, Left kidney, Stomach, Heart, Aorta, Urinary bladder, Pancreas, Vertebra L3, Right hip bone, Left femur) and drawn in the WebGL canvas; no loading error, no console errors.
  - Region blurb for Spine MRI volume lists the 10 actual dataset labels (vertebrae as one merged mask, discs, cord, brain, esophagus, liver, aorta, right lung, deep back muscles).
  - Compare footer wording is conditional: case preset `?preset=knee-oa-normal` says the comparison contains documented pathology case images; normal preset `?preset=chest-pa-lateral` keeps the normal-anatomy wording.
  - Explore view with a volume and no image links to `/feedback?from=explore&volume=ct-torso` (no empty `image=` parameter).
  - `/explore?volume=mri-spine`: opens on the sagittal plane (192×192 shown at 800 px), spine MRI with vertebrae/disc/cord labels, thin-slab note visible, readout names the structure at the crosshair.
  - `/cases`: 13 case cards; `/cases#acl-tear` opens the ACL case with 3 images, credits, licence links and the collapsible source findings/notice.
  - `/compare`: all 22 presets are present, including the 9 earlier presets kept unchanged (Knee views, MRI sequences, X-ray vs MRI, Shoulder views, Wrist views, Ankle views, Elbow views, Cervical spine, Chest X-ray vs CT). `?preset=tibial-plateau-xray-ct` loads both images with credits and same-case disclosure; `?preset=wrist-views` loads both X-rays; `?preset=chest-xray-ct` loads the X-ray and CT stack with its slice slider; presets scroll in one row.
  - `/search?q=ACL`: 5 results including the ACL case and the knee ligaments lesson.
  - `/about`: server HTML contains the aggregate-analytics text and no "No analytics are installed" text; page shows the updated table and credits.
  - Mobile 390×844: no horizontal overflow on `/`, `/cases`, `/explore?region=abdomen-pelvis&volume=ct-torso`, `/compare?preset=tibial-plateau-xray-ct`, `/learn`; volume planes stack vertically and select as before; screenshots reviewed.
  - The only failed request is the pre-existing handled `/api/research-cases?limit=24` 404 in local demo mode (no research dataset mounted; 1.0 behaviour).
- Public preview checks after redeploy: recorded in the "Public preview" block at the end of this section.

### Public preview (second pass)

Verified on the deploy of commit `5b1ccad` (web deploy `dep-dcpm2at6e07s73ecl3fg`, API deploy `dep-dcpm2b0ae00c7394l4r0`); the docs-only commit after it changes no code.

- Preview web `https://orthoscope-2-web-preview.onrender.com/`: HTTP 200 on `/`, `/cases`, `/about`, `/compare?preset=knee-oa-normal` and `/explore?region=abdomen-pelvis&volume=ct-torso`. `/about` server HTML contains "41 reference images", "12 simplified 3D surfaces" and "anonymous, aggregate usage events", and no "No analytics are installed" text. `/volumes/ct-torso-meshes.json` serves 12 meshes (ids 1, 2, 3, 5, 6, 7, 18, 25, 32, 33, 40, 43). In the browser, `/compare?preset=knee-oa-normal` shows the case footer ("This comparison contains documented pathology case images ..."). On `/explore?region=abdomen-pelvis&volume=ct-torso` the volume viewer rendered and a click on "Liver" selected it (the URL gained `structure=5`); deeper canvas checks (overlay side, filter, 3D) could not be repeated on the live URL because the cloud browser tab stalled on the live volume page, so they were run on the local production build of the same commit (see above).
- Preview API `https://orthoscope-2-api-preview.onrender.com/api/health`: HTTP 200, `{"status":"ok","version":"2.0.0","mode":"demo",...}`.
- Production untouched check: `main` (local and `origin/main`) is still `e2a12e5`; `https://orthoscope-imi.onrender.com/api/health` returns HTTP 200; production services were not redeployed.

### Not run

Lighthouse, axe, Safari/WebKit, Firefox, real iOS/Android, Instagram in-app browser, pinch gestures on hardware, local Docker build, load test. Cold start after Render free-tier sleep was not observed.

## 6. Deployment and rollback

### Preview locally
```bash
# API (demo mode, isolated DB so production data is never touched)
ORTHOSCOPE_DATA_DIR=/tmp/os2data ORTHOSCOPE_DB_PATH=/tmp/os2data/orthoscope.db ORTHOSCOPE_MODE=demo ORTHOSCOPE_AUTO_SYNTHETIC=0 \
  uvicorn backend.main:app --host 127.0.0.1 --port 8000
# Web
cd frontend && BACKEND_URL=http://127.0.0.1:8000 PORT=3017 bun run build && PORT=3017 bun run start
```

### Redeploy the preview services (auto-deploy is off)
```bash
curl -X POST -H "Authorization: Bearer $RENDER_API_KEY" -H "Content-Type: application/json" -d '{}' \
  https://api.render.com/v1/services/srv-dcpjo6lckfvc73c14ltg/deploys   # web preview
curl -X POST -H "Authorization: Bearer $RENDER_API_KEY" -H "Content-Type: application/json" -d '{}' \
  https://api.render.com/v1/services/srv-dcpjo2vlk1mc73a7l3h0/deploys   # API preview
```

### Deploy 2.0 to production (when approved)
1. Review `RESOURCE_REVIEW.md`, `docs/release-2.0.md`, the draft outlines and volume labels on the preview, and the About text.
2. Merge `orthoscope-2.0` into `main` (or open a PR on GitHub) and push `main`. The two preview services have auto-deploy off.
3. `orthoscope-web` (rootDir `frontend`, autoDeploy ON for `main`) rebuilds and deploys the new web app automatically.
4. The API service `OrthoScope - IMI` has autoDeploy OFF. Trigger one deploy so the backend accepts the new event payload fields (`method`, `input`) — they use the existing event schema, so this is optional unless backend code changed:
   - Render dashboard → `OrthoScope - IMI` → Manual Deploy → Deploy latest commit, **or** the Render API deploy call for `srv-dcmbpie1egvs73dul700`.
5. Do not change env vars or the disk. Confirm `ORTHOSCOPE_ANALYTICS_RETENTION_DAYS=36500` and `ORTHOSCOPE_DB_PATH=/app/data/orthoscope.db` are still set.
6. Smoke check after deploy: `/api/health`; `/`, `/cases`, `/explore?volume=ct-torso`, `/compare`, `/learn`, `/about` return 200; `/api/analytics/summary` visitor totals did not drop; owner console loads.

### Rollback
- **Fastest (code only):** Render dashboard → `orthoscope-web` → Deploys → pick the last 1.0 deploy → Rollback. For the API, roll back to the previous deploy if it was redeployed. The database schema, disk and analytics rows are unchanged by 2.0, so no data restore is needed.
- **Git:** `git revert -m 1 <merge-commit>` on `main` and push, then redeploy both services; or reset `main` to `v1.0.0-backup` only if history rewrite is acceptable.
- **Local backup:** branch `backup/1.0-pre-2.0`, tag `v1.0.0-backup`.

## 7. Limitations, review needs and licensing needs

- **Nothing is medically reviewed.** 22 draft outlines, 80 automatic dataset labels, 12 simplified surfaces, 13 documented cases, 41 captions, 54 anatomy entries and 18 lessons all await qualified review. The register lists all 133 items; every row is `not_reviewed`.
- **Volume labels are dataset output, not expert annotations.** TotalSegmentator labels are automatic; a few labels in the MRI spine volume (aorta, esophagus) come from that dataset's label set and are not a curated spine atlas.
- **Resolution limits.** CT volume is 2.64 mm isotropic, resampled to 176 voxels on the long axis; spine MRI has 15 slices at 2.2 mm and its exact weighting is not stated by the source. 3D surfaces are low-detail. None of this is for measurement or diagnosis.
- **Coverage gaps.** 13 of 54 anatomy structures have no viewable example (mostly individual carpal and tarsal bones, intervertebral disc). No normal forearm X-ray, modern skull X-ray or dedicated thoracic spine X-ray. Missing case types: PCL, MCL, LCL, osteochondral lesion, scaphoid tear, same-patient cyst T1/T2 pair.
- **Licences.** Wikimedia Commons images are reused under their per-file licences with credit and change notes; CC BY-SA 4.0 / 3.0 and CC BY 4.0 material stays under the same licence; TotalSegmentator volumes are CC BY 4.0 (credit shown in the viewer). Local licence texts exist for CC0 and CC BY-SA 4.0; other licences link to the official deed. Review the About credits page before public launch.
- **Research pages.** `/workspace` and `/research/model-comparison` remain the 1.0 synthetic workstation; in demo mode `/api/research-cases` returns 404 and those pages show their empty state.
- **Public preview** runs on two free Render web services with ephemeral data; delete them when no longer needed.
- **Code quality debt:** `AnnotatedXray.tsx`, `ExploreClient.tsx` and `Volume3D.tsx` are large files; `Volume3D.tsx` uses a file-level eslint disable (WebGL1 boilerplate); stack/plain-image viewers are still duplicated.
- **Not tested:** real phones, Safari/iOS, Firefox, Instagram in-app browser, screen readers, pinch on hardware, Lighthouse, Docker image build locally.

## 8. Prioritized list needing the owner's personal involvement

1. **Review the preview** at https://orthoscope-2-web-preview.onrender.com/ (especially `/explore` volumes, `/cases`, `/learn` new lessons) and approve moving to `main` or request changes.
2. **Recruit qualified reviewers** (for example the professors who offered to help) using the 133-row review register: draft outlines first, then volume label names and window settings, then case texts and lessons. Record reviewer name and date only with their written consent.
3. **Approve open datasets and storage budget** for further expansion: NCI IDC series (per-series licence checks), MSD Task 04 (CC BY-SA 4.0), NLM Visible Human or licensed Korean Visible Human sections (licence/permission first), Open Anatomy per-atlas licence for a real 3D atlas.
4. **Request permission** where no licence exists (Visible Korean Human/Ajou, Atlas X-Ray, ImagingNestAI) or confirm they will not be used. Radiopaedia, CaseStacks, FreitasRad, The Radiologist, TeachMeAnatomy and IMAIOS are not reusable as-is.
5. **Find licensed sources for the missing cases** (PCL, MCL, LCL, osteochondral, scaphoid, same-patient cyst pair, normal forearm, modern skull and thoracic spine radiographs).
6. **Decide on the Render preview services** (keep for reviewers or delete) and set `SITE_URL=https://orthoscope-web.onrender.com` on the production web service before launch.
7. **Approve wording** on About for names, lab affiliations and the no-endorsement position; no professor is listed as reviewer or collaborator.
8. **Run real-device checks** (iPhone Safari, Android Chrome, Instagram in-app browser) before the public launch post.
