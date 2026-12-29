# OrthoScope 2.0 — Final Release-Candidate Report and Runbook

Date: 2026-12-29 (third release-candidate pass; production launch added 2026-12-29) · Branch: `orthoscope-2.0` · Status: **deployed to production on 2026-12-29**
The sections below record the release-candidate pass as it stood before launch. **Production launch (2026-12-29):** with the owner's approval, `main` was fast-forwarded from `e2a12e5` to `e558bd6` ("Add optional OrthoScope Classroom for educators"); `orthoscope-web` auto-deployed and the API `OrthoScope - IMI` was deployed manually. Both deploys are live and the public site serves 2.0 and OrthoScope Classroom at `/classroom`. Before launch, production (`main` at `e2a12e5`, the live 1.0 app on Render) was untouched during the release-candidate pass; no production environment variable, disk or service was deleted or recreated.

## 1. Release state and backup

| Item | Value |
| --- | --- |
| Working branch | `orthoscope-2.0` (based on 1.0 `e2a12e5`; earlier 2.0 commits `bc2f6ac`, `16805ec`, `fb945d6`, `5b1ccad`, `8d77a38`, then the final release-candidate commit at the branch tip — see `git log -1 orthoscope-2.0`) |
| Backup branch / tag | `backup/1.0-pre-2.0` / annotated tag `v1.0.0-backup` |
| Production (live since 2026-12-29) | Runtime commit `e558bd6` on `main`, followed by docs-only launch-record commits. Web deploy `dep-dcpvpqs9v7es73csn2e0` live 2026-12-29T18:34:25Z (commit `e558bd60`); API deploy `dep-dcpvpumtlv9c73fubbb0` live 2026-12-29T18:34:16Z (commit `e558bd60`). Before this launch, production was at `e2a12e5` (live deploys web `dep-dcmccfnlk1mc7387di5g`, API `dep-dcpf1irtqb8s73al20h0`). |
| Database and analytics | Production API `OrthoScope - IMI` (`srv-dcmbpie1egvs73dul700`) keeps disk `/app/data/orthoscope.db` and `ORTHOSCOPE_ANALYTICS_RETENTION_DAYS=36500`. The classroom tables were added on startup beside the existing tables (main schema version stays 4); no reset or deletion was run. |
| Public preview (web) | **https://orthoscope-2-web-preview.onrender.com/** — Render free web service `orthoscope-2-web-preview` (`srv-dcpjo6lckfvc73c14ltg`), branch `orthoscope-2.0`, region oregon, auto-deploy off. |
| Public preview (API) | **https://orthoscope-2-api-preview.onrender.com** — Render free web service `orthoscope-2-api-preview` (`srv-dcpjo2vlk1mc73a7l3h0`), same branch, mode `demo`, `ORTHOSCOPE_AUTO_SYNTHETIC=0`, ephemeral SQLite in `/app/data` (no disk), separate from production. |
| Preview limits | Free services sleep after about 15 minutes idle; the first request can take up to about a minute. Preview analytics and feedback reset when the API restarts. Preview pages allow search-engine indexing. |
| Git state | `main`, `origin/main` and `orthoscope-2.0` carry runtime commit `e558bd6`, followed by docs-only launch-record commits (`e30518f` and later docs-only corrections). Preview deploys are manual through the Render API; production `orthoscope-web` auto-deploys on `main` when the build changes (docs-only commits create no new deploy), and the production API deploys manually. |
| Preview deploy record | Commit `5c197f5` is live on both preview services: web deploy `dep-dcpofnqvcj2c73c9u9e0` went live 2026-12-29T10:15:03Z; API deploy `dep-dcpofo5ckfvc73ceut60` went live 2026-12-29T10:14:54Z. `GET https://orthoscope-2-web-preview.onrender.com/about` returns 200 and contains "42 reference images" and "114"; `GET https://orthoscope-2-api-preview.onrender.com/api/health` returns 200 with version `2.0.0`, mode `demo`. At the time of the release-candidate pass `main` and `origin/main` were `e2a12e5`; they are now at `e558bd6` (production launch). A docs-only follow-up commit does not change the deployed behavior. |

## 2. Summary of changes in the third release-candidate pass

### Homepage and visual design
- Rebuilt the hero around one interactive image; added a **7-region selector** (Knee, Hand, Chest, Spine, Brain, Foot, Shoulder) with a working annotated example for each, the daily challenge bullets, a featured comparison, and expandable caveats. **No auto carousel.**
- Removed the dark wrapper around the viewer so the credit line sits below it, fixed compact details-panel alignment, trimmed the footer and research index to current destinations, removed stale "Slice atlas" links, and changed the anatomy search placeholder to "Search structures".
- Draft outlines are faintly visible by default (hidden in quiz mode). Overlay labels scale responsively to about 13 px display size, and the active label is placed first so it no longer collides with a neighbor.
- Fixed site-wide horizontal scroll leaks in chip/tab rows (`.no-scrollbar`), underlined in-text source links on About, corrected a selected modality label contrast issue in Explore, and enlarged the Explore zoom slider touch height to 24 px.
- Validation copy and other user-facing text uses American English.

### Exploration, annotations and imaging
- **13 annotated images** now carry **114 draft annotations**: 22 outlines on 3 X-rays plus 92 landmark points on 10 images (chest PA, shoulder Grashey, foot dorsoplantar, cervical spine lateral, wrist dorsoplantar, elbow AP, ankle frontal, pelvis AP, skull lateral, brain MRI T1).
- **42 reference images** (33 X-ray, 6 MRI slice, 3 CT slice), including a modern lateral skull X-ray added from Wikimedia Commons; 2 sampled CT stacks (80 slices); **19 documented cases (27 images)** adding MCL unhappy triad, scaphoid waist fracture, dynamic scapholunate instability, ankle and knee OCD, and thoracic scoliosis.
- **2 real labelled volumes** (CT torso 70 labels, spine MRI 10 labels; 80 volume labels total), MPR viewer, and 12 simplified CT-derived 3D surfaces retained. All labels remain draft/dataset output and unreviewed.
- Outline registry IDs were mapped to valid anatomy IDs; concept-only IDs are kept in an explicit allow-list; `referenceImagesData.json` structure references were cleaned. Runtime counts come from `frontend/lib/contentCounts.ts`.

### Learning pathways and educator tools
- **24 lessons** (11 beginner, 9 intermediate, 4 advanced) organized into **4 named learning pathways**: Getting started (7), Human anatomy (6), Sports medicine (5), Advanced imaging (8). Every lesson has an Explore activity and a quick check.
- **Educator dashboard** (`/educators`) with an assignment builder: choose lesson(s), image(s), optional time estimate and answer-key visibility; validates input, builds a URL-safe assignment code, generates an in-house QR code, prints a worksheet, and opens a public assignment page at `/educators/assignment`.
- **Classroom presentation mode** on the educator page and answer-key hiding on the public assignment page. Assignments are encoded in the URL only; there are no accounts or server-side student records.
- Retained 22 Compare presets and existing interactive anatomy content.

### Reviewer workflow and content governance
- Review register expanded to **156 rows across 9 groups** (42 reference images, 2 stacks, 13 draft annotation sets, 2 volumes, 19 cases, 54 anatomy entries, 24 lessons; annotation rows split as `draft_outline_instances` and `draft_landmark_instances`), with six workflow states: `unreviewed`, `awaiting_review`, `changes_requested`, `revised`, `reviewed`, `superseded`.
- Packet, CSV and summary JSON were regenerated from the generator: `docs/medical-review-packet.md`, `frontend/public/review/orthoscope-medical-review-packet.md`, `frontend/public/review/orthoscope-review-register.csv`, `frontend/lib/reviewRegisterSummary.json`.
- Owner API/UI now supports feedback status and priority updates in addition to viewing and export. **Externally reviewed items remain 0.**

### Analytics and feedback
- Upgraded analytics to a schema-version-4, **8-step funnel**: `website_opened` → `exploration_started` → `image_opened` → `structure_identified` → `comparison_or_lesson_started` → `quiz_attempted` → `lesson_completed` → `feedback_submitted`, with share of stage 1 and share of sessions.
- Added metrics: median engaged session seconds, time to first interaction, quiz accuracy with correct/incorrect counts, stage session counts, top structures, top lessons (viewed/completed/rate), and content versions from event `meta.v` and feedback `client_version` (legacy events grouped as "unversioned").
- Owner admin page shows the 8-stage funnel, new stats, top structures, popular lessons and content versions. CSV export adds top structure, top lesson and version sections.
- Frontend sends `v: SITE_VERSION` and a boolean `correct` flag only for quiz events; free text is never sent.
- Feedback form now has contextual prompts, a Simple/Advanced view, and a working isolated local submission verified end to end (row saved with `client_version=2.0.0` and a `feedback_submit` event with `meta.v=2.0.0`).

### Static education build and copy consistency
- Generated the real static education bundle prerequisite: **17 exported routes, 332 files, 25,195,185 bytes (~24 MB)**, largest file `volumes/ct-torso-image.bin` (4,180,000 bytes). The builder checks the route allowlist, excludes runtime/private routes and verifies the atlas is absent.
- `test_public_copy_is_shipped_in_static_build` passes without deleting or skipping the test.
- Added `frontend/lib/contentConsistency.test.ts` (9 tests): pinned counts and annotation validity, pathways cover all 24 lessons, assignment roundtrip/validation, QR budget and matrix, stale-copy source scan, homepage 7 working demos/no carousel, and review summary/CSV/packet agreement.

## 3. Counts before and after (required table)

Counting rules: a **reference image** is one single normal-anatomy image (X-ray, MRI slice or CT slice); stacks and volumes are counted separately. **Label instances** are individual outlines + landmark points + volume labels; **unique labelled structures** collapse left/right pairs and groups (ribs, vertebrae by spine region, lung lobes) and merge outline, landmark and volume concepts.

| Measure | 1.0 | Second pass | Final release candidate |
| --- | ---: | ---: | ---: |
| Total individual reference images | 17 (15 X-ray, 2 MRI) | 41 (32 X-ray, 6 MRI, 3 CT) | **42** (33 X-ray, 6 MRI slice, 3 CT slice); plus 27 documented case images |
| Unique imaging cases (same rule as second pass) | 17 | 50 | **57** (34 reference studies + 19 documented cases + 2 CT stacks + 2 volumes). Documented cases count once each; the new skull image is a single study. |
| CT volumes | 0 (2 sampled stacks) | 1 real CT volume (70 labels); 2 stacks kept | **1** real CT volume (70 labels); 2 stacks kept (80 slices) |
| MRI volumes | 0 | 1 real MRI volume (10 labels) | **1** real MRI volume (10 labels) |
| Browse regions | 10 | 25; 15/15 prioritized covered | **25**; 15/15 prioritized regions have a viewable image, volume or case |
| Anatomy entries with a viewable example | 14 of 15 priority regions | 41 of 54 | **53 of 54** (one entry remains reference-only) |
| Unique labelled structures | 8 outline concepts | 44 | **80** (merged outline, landmark and volume concepts) |
| Individual label instances | 22 outlines | 102 (22 outlines + 80 volume labels) | **194** (22 outlines + 92 landmark points + 80 volume labels) |
| Annotated images | 3 X-rays (outlines) | 3 X-rays (outlines) | **13** (3 X-ray outlines + 10 landmark images: 12 X-rays and 1 brain MRI T1); 29 of 42 references are unannotated |
| Labelled volumetric series | 0 | 2 (1 CT, 1 MRI) | **2** (1 CT, 1 MRI) |
| Educational lessons | 12 | 18 | **24** in 4 learning pathways (11 beginner, 9 intermediate, 4 advanced) |
| Comparison activities | 9 | 22 | **22** |
| Documented pathology cases | 0 | 13 (21 images) | **19** (27 images) |
| Integrated 3D models | 0 | 12 simplified CT-derived surfaces | **12** simplified CT-derived surfaces (not a full atlas) |
| Externally reviewed annotations | 0 | 0 | **0** (no clinician review yet) |
| Public 2D reference selections on `/reference` | 19 (17 images + 2 stacks) | 43 (41 images + 2 stacks) | **44** (42 images + 2 stacks) |
| Review register rows | 85 | 133 | **156** across 9 groups, all `unreviewed` |

**Target check:** Against 150+ structures and 500+ label instances, the release reaches **80 unique structures** and **194 instances** — **partial, not met**. The shortfall is reported here, in `LIMITATION_RESOLUTION.md` and in the UI; no content was invented to close it. **0 items are medically reviewed.**

## 4. Requirement checklist (third pass)

| Requirement | Status | Evidence |
| --- | --- | --- |
| Resolve or document every earlier limitation | Done | `LIMITATION_RESOLUTION.md` has all seven required columns and 16 limitation rows; unresolved items are explicit. |
| Expand annotations toward 150+ structures / 500+ instances | Partial | 13 annotated images, 114 draft annotations, 80 volume labels, 194 instances, 80 unique concepts; target gap documented. |
| Distinguish draft outlines vs landmark points; align under zoom/pan/fullscreen/resize | Done | Separate methods in data and UI, visible draft badges, zoom-alignment browser check (image and SVG boxes identical), fullscreen/resize toolbar retained. |
| Expand imaging and cases | Done with gaps | 42 refs, 2 stacks, 19 cases/27 images, 2 volumes; isolated PCL/LCL, T1/T2 cyst pair, normal forearm and normal dedicated thoracic spine still blocked. |
| Expand lessons and add learning pathways | Done | 24 lessons, 4 pathways covering all 24; consistency test passes. |
| Simplify homepage; interactive centerpiece; 7-region selector; daily challenge; featured comparison; expandable caveats; no auto carousel | Done | `/` implemented and browser-checked; consistency test asserts 7 working demos and no auto carousel. |
| Educator dashboard, assignment builder, QR, worksheets, presentation mode, public assignment page | Done | `/educators`, `/educators/assignment`, components; assignment/QR tests and browser checks pass. |
| Reviewer workflow | Done (tooling); 0 reviews | 156-row register with six states, regenerated packet/CSV/summary, owner status/priority controls; no reviewer accounts or real reviews. |
| Full-funnel analytics and upgraded feedback | Done | 8-step funnel, new metrics/top lists/versions, owner UI, feedback status/priority/search/export; tests pass; local UI submission verified. |
| Fix editorial, visual, technical issues and stale copy | Done | Copy scan test; 0 overflow in 99 width checks; axe violations fixed; stale links removed; counts unified. |
| QA passes A/B/C | Done (internal) | See §9; learner, educator/scientific-review-perspective and software/design passes. No external clinical review. |
| Light and dark desktop and mobile screenshots; before/after comparison | Done | 61 `after-*` screenshots in `screenshots/`, plus `before-*` baseline set; key pages inspected. |
| Static-build test passes with real prerequisite | Done | Static bundle rebuilt (332 files, ~24 MB); `pytest -k static_build` passes. |
| Production safety at the release-candidate pass; preview available; rollback documented | Done, then launched | The release-candidate pass kept `main` at `e2a12e5`; the owner approved the launch on 2026-12-29 and `main` moved to `e558bd6`. Rollback in §11. |

## 5. Metrics summary

- Content: 42 reference images (33 X-ray, 6 MRI, 3 CT); 2 CT stacks (80 slices); 19 cases (27 images); 2 volumes (70 + 10 labels); 12 meshes; 13 annotated images; 114 draft annotations; 80 unique labelled structures; 194 label instances; 24 lessons; 4 pathways; 22 comparisons; 25 browse regions; 53 of 54 anatomy entries with a viewable example.
- Review: 156 register rows across 9 groups; 6 workflow states; 0 reviewed; 0 reviewers named.
- Code: added 4 educator components, assignment/QR/pathways libraries, landmark builder, pass-3 acquisition script, content-consistency tests; no new npm dependencies.
- Static build: 17 exported routes, 332 files, 25,195,185 bytes, largest asset 4,180,000 bytes; atlas absent.
- Licensing register: 73 asset rows (42 reference images, 2 stacks, 27 case images, 2 volumes); current file `docs/release-2.0-licence-register.csv`.

## 6. Test and build results

Run on the final pre-launch code state (`main` at `e558bd6`, including OrthoScope Classroom; docs changes after launch do not affect code tests). The third-pass numbers before OrthoScope Classroom are noted where they differ.

- `cd frontend && ./node_modules/.bin/tsc --noEmit` — exit 0.
- `cd frontend && bun test` — **106 pass, 0 fail, 4,718 expect() calls across 12 files** (third pass before OrthoScope Classroom: 96 pass across 11 files).
- `/tmp/imgenv/bin/pytest -ra tests/test_reference_images.py tests/test_medical_review_packet.py tests/test_v3_analytics.py tests/test_release_rc.py tests/test_v2_analytics.py tests/test_api.py tests/test_v2_anatomy.py tests/test_public_demo_bundle.py tests/test_atlas.py` — **61 passed, 9 skipped** in 73.96 s at the third pass (before OrthoScope Classroom). Skips: full-suite synthetic artifacts absent (1) and 8 private atlas packs absent. All skips are environment-gated, none are newly skipped tests.
- `.venv/bin/python -m pytest tests` — **154 passed, 16 skipped** in 104.00 s, exit 0 at the final pre-launch state (`tests/test_classroom.py` adds 32 tests; third pass before OrthoScope Classroom: 122 passed, 16 skipped in 80.81 s). All 16 skips are pre-existing environment requirements (private atlas packs, full synthetic suite artifacts, alignment quick/full fixture).
- `pytest tests/test_medical_review_packet.py -k static_build` — **1 passed** after rebuilding the static bundle (the test itself was not deleted, skipped or weakened).
- `/tmp/imgenv/bin/python scripts/build_static_education.py --site-url https://orthoscope-education-y65uyy.freebuff.site --skip-export` — exit 0; 17 exported routes; route allowlist check pass; runtime/private reference scan pass; atlas check `absent_verified`.
- `NEXT_TELEMETRY_DISABLED=1 next build` — exit 0; production server restarted and `/` returned HTTP 200.
- Local QA feedback submission on the isolated demo database: UI showed "Feedback received"; SQLite `feedback` row saved with `client_version=2.0.0`; `usage_events` row `feedback_submit` saved with `meta.v=2.0.0`.

## 7. Accessibility results

- Tool: axe-core 4.10.2 injected into Playwright Chromium, tags `wcag2a`, `wcag2aa`, `wcag21a`, `wcag21aa`, `wcag22aa`.
- Final rechecks after fixes: **0 violations** on About desktop light and dark; home mobile light and dark; Explore desktop and mobile; Learn mobile dark; Reference desktop/mobile; Cases; Compare desktop/mobile; Anatomy; Educators; Feedback; Research. Earlier desktop run also gave 0 violations on these pages after the About link fix.
- Fixed during this pass: 71 About source links failed `link-in-text-block` (added underline decoration); mobile Explore active modality text failed `color-contrast` (switched active text to `text-muted`); mobile Explore/home zoom slider failed `target-size` (height raised from 6 px to 24 px).
- Not covered: screen readers, keyboard-only full-site walkthrough, axe CLI, admin page with owner auth, assignment builder with every state, and Firefox/Safari. These are reported as unverified, not as passes.

## 8. Performance measurements

Lighthouse is not installed in this environment and no Chrome binary or axe CLI is available locally. The cloud preview proxy adds network overhead. An attempted PerformanceObserver LCP capture returned unreliable values through the proxy, so **only Navigation Timing and transfer sizes are reported**. These are not Lighthouse scores and do not establish LCP, INP or CLS.

Measured in Chromium via Playwright at 1440×950 against the local production build (`next start`) through the preview proxy, waiting 4 s per page:

| Page / condition | TTFB | FCP | DOMContentLoaded | Load | Requests | Transferred |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Home, cold (cache disabled) | 246 ms | 536 ms | 527 ms | 1,473 ms | 31 | 728 KB |
| Home, warm | 237 ms | 284 ms | 292 ms | 530 ms | 30 | 5 KB |
| Explore, cold | 220 ms | 480 ms | 469 ms | 932 ms | 29 | 293 KB |
| Explore, warm | 363 ms | 408 ms | 413 ms | 579 ms | 28 | 4 KB |
| Learn, cold | 235 ms | 496 ms | 490 ms | 1,387 ms | 39 | 739 KB |

**Unmeasured:** Lighthouse scores, LCP, INP, CLS and real-device network timings. Volume binaries (about 8.65 MB total) load only when a volume is opened. Run Lighthouse and field INP against the deployed preview or production before launch.

## 9. Browser and mobile QA (passes A/B/C)

Checks used Chromium via Playwright on the local production build connected to the local demo API, plus the preview proxy. No Safari/WebKit, Firefox or physical devices were available.

- **Pass A — first-time learner and content flow:** homepage seven-region demo switching (Knee, Hand, Chest, Spine, Brain, Foot, Shoulder) and no auto-rotation; daily challenge shows 5 questions, wrong-answer feedback ("Not quite. The answer is ulnar shaft.") and the matching explanation; `/learn` shows 24 lessons and 4 pathways; Explore hand X-ray query selects the annotated image, a structure locks, labels toggle, and the zoom slider works; zoom alignment check found identical image/SVG boxes (`[215,-168,659,936]`); Learn, Explore, Reference, Cases, Compare, Anatomy, Educators, About, Feedback and Research loaded without console errors; isolated feedback form submitted and saved.
- **Pass B — educator and scientific-review perspective:** assignment builder selects lessons/images, validates, round-trips encode/decode, generates a 141-byte link and QR matrix; public assignment page renders lessons/images with the answer key hidden until requested; review packet, CSV and summary JSON agree (156 rows, 9 groups); every annotation structure ID resolves or is in the concept-only allow-list; 0 review claims exist; licensing register generated with 73 asset rows.
- **Pass C — software and design regression:** 99 horizontal-overflow checks (9 primary pages × 11 widths: 320, 360, 375, 390, 414, 430, 768, 1024, 1280, 1440 and 1920 px) — **0 overflows**; landscape 844×390 on 8 pages — **0 overflows**; 61 final screenshots (light + dark, desktop 1440×950 and mobile 390×844 for all 11 primary pages, plus mobile menu, hand labels and earlier audit/demo renders); axe 0 violations in tested scopes; `tsc`, `bun test`, full `pytest` and static build pass; production `main` verified unchanged.
- **Screenshots:** final files are in `/workspace/chats/c032b15cde707dd057c2cca4/screenshots/` as `after-<page>-<desktop|mobile>-<light|dark>.png`; baseline comparisons are the existing `before-*.png` files (home, explore, learn, reference, cases, compare, about). Key comparisons to review: `before-home-desktop-light.png` vs `after-home-desktop-light.png`, `before-explore-desktop-light.png` vs `after-explore-desktop-light.png`, `before-learn-desktop-light.png` vs `after-learn-desktop-light.png`, `before-about-desktop-light.png` vs `after-about-desktop-light.png`.
- Screenshots were re-captured for Explore in both themes and viewports after the final contrast fix. Other pages were captured after the main rebuild and before the last copy-only validation spelling fix, which does not change layout.

## 10. Licensing register summary

- Full per-asset register: `docs/release-2.0-licence-register.csv` — **73 rows**: 42 reference images, 2 reference stacks, 27 case images, 2 volumes. Columns: asset type, id, title, author, licence, licence URL, source URL, changes, notes.
- Reference-image licences (42): CC0 1.0 = 24; CC BY-SA 4.0 = 10; CC BY-SA 3.0 = 3; public-domain US medical imaging = 3 (one with VRT ticket 2018030210000886); public domain = 1 (1924 print); CC BY 4.0 = 1.
- Case-image licences (27): CC BY-SA 3.0 = 10; CC BY-SA 4.0 = 8; CC0 1.0 = 7; CC BY 3.0 = 1; public domain = 1. Register totals across all 73 rows: CC0 1.0 = 33; CC BY-SA 4.0 = 18; CC BY-SA 3.0 = 13; CC BY 4.0 = 3; CC BY 3.0 = 1; public domain = 2; public-domain US medical imaging = 2 plus 1 with VRT permission.
- Stacks: both CC0 1.0 (chest CT, abdomen/pelvis CT). Volumes: both TotalSegmentator, CC BY 4.0 (CT-Lite s0147 and MRI v3 s0666).
- Every asset carries source, author, licence, licence URL and change notes; attribution and licence links are shown in the UI. Local licence texts exist for some licences; others link to the official deed. **This is a register, not legal advice.**
- No restricted or unlicensed collection (Radiopaedia, CaseStacks, IMAIOS, FreitasRad, The Radiologist, TeachMeAnatomy, Visible Korean Human, Atlas X-Ray, ImagingNestAI) was copied.

## 11. Deployment and rollback

### Preview locally
```bash
# API (demo mode, isolated DB; never points at production data)
ORTHOSCOPE_DATA_DIR=/tmp/os2data ORTHOSCOPE_DB_PATH=/tmp/os2data/orthoscope.db ORTHOSCOPE_MODE=demo ORTHOSCOPE_AUTO_SYNTHETIC=0 \
  uvicorn backend.main:app --host 127.0.0.1 --port 8000
# Web
cd frontend && BACKEND_URL=http://127.0.0.1:8000 PORT=3017 bun run build && PORT=3017 bun run start
```

### Redeploy the preview services (auto-deploy is off)
Trigger both preview services for the pushed commit:
```bash
SHA=$(git rev-parse orthoscope-2.0)
curl -s -X POST -H "Authorization: Bearer $RENDER_API_KEY" -H "Content-Type: application/json" \
  -d "{\"commitId\":\"$SHA\"}" https://api.render.com/v1/services/srv-dcpjo6lckfvc73c14ltg/deploys   # web preview
curl -s -X POST -H "Authorization: Bearer $RENDER_API_KEY" -H "Content-Type: application/json" \
  -d "{\"commitId\":\"$SHA\"}" https://api.render.com/v1/services/srv-dcpjo2vlk1mc73a7l3h0/deploys   # API preview
```
Poll the returned deploy IDs with `GET https://api.render.com/v1/services/<service>/deploys/<deploy>` until `status` is `live`. Preview free services sleep when idle.

### Production launch completed (2026-12-29)
1. Owner approval: the owner asked to launch the site publicly and open it.
2. Push: `main` fast-forwarded from `e2a12e5` to `e558bd6` (same tree as `orthoscope-2.0`); both branches were pushed to `origin`. Docs-only follow-up commit `e30518f` (and later docs-only corrections) record this launch on `main`, `origin/main` and `orthoscope-2.0`; docs-only commits created no new web deploy, so the latest web deploy stays `dep-dcpvpqs9v7es73csn2e0` at `e558bd60`.
3. Deploys: `orthoscope-web` auto-deployed (`dep-dcpvpqs9v7es73csn2e0`, live 2026-12-29T18:34:25Z); `OrthoScope - IMI` was deployed manually (`dep-dcpvpumtlv9c73fubbb0`, live 2026-12-29T18:34:16Z). No environment variable, disk or plan was changed.
4. Live checks: 19 public routes including `/classroom` (title "OrthoScope Classroom | OrthoScope") return 200; `/educators` shows the classroom card and `/classroom?role=teacher` link; `/api/health` through the web proxy and directly returns 200 (`version: 2.0.0`, `mode: demo`).
5. Classroom checks on the public web origin: create (201), join (200), state, class answer, teacher report (participants 1, class accuracy 100%), live start/end, practice after live end, delete (200), and a deleted code rejected with 404. A public-browser run passed: teacher create, QR code, live round, student join and answer, teacher stats update, live lock, delete, and the student returned home with a clear message. The test classroom was deleted.
6. Tests before launch: full `pytest` 154 passed, 16 skipped; `bun test` 106 passed; `tsc --noEmit` and `next build` exit 0.
7. Previous live deploys (rollback candidates): web `dep-dcmccfnlk1mc7387di5g`, API `dep-dcpf1irtqb8s73al20h0`, both at `e2a12e5`.

### Production redeploy steps (kept for future deploys)
1. Owner reviews the preview, `RESOURCE_REVIEW.md`, `LIMITATION_RESOLUTION.md`, the draft outlines and volume labels, the licensing register and About text.
2. Merge `orthoscope-2.0` into `main` (or open a pull request) and push `main`. Preview services have auto-deploy off.
3. `orthoscope-web` (rootDir `frontend`, autoDeploy ON for `main`) rebuilds automatically.
4. API `OrthoScope - IMI` has autoDeploy OFF. Trigger one manual deploy for `srv-dcmbpie1egvs73dul700` so the backend accepts the new analytics payload shape (`v`, boolean `correct`, version grouping) and feedback priority/status changes. Do **not** change env vars or the disk; confirm `ORTHOSCOPE_ANALYTICS_RETENTION_DAYS=36500` and `ORTHOSCOPE_DB_PATH=/app/data/orthoscope.db`.
5. Set `SITE_URL=https://orthoscope-web.onrender.com` on the production web service if not already set.
6. Smoke check: `/api/health`; `/`, `/explore`, `/cases`, `/compare`, `/learn`, `/educators`, `/about`, `/feedback` return 200; owner analytics visitor totals did not drop; owner console and feedback CSV export load.

### Rollback
- **Fastest code-only rollback:** Render dashboard → `orthoscope-web` → Deploys → choose the last 1.0 deploy → Rollback. For the API, roll back to the previous deploy if it was redeployed. Database schema changes are additive (new nullable columns/tables); existing analytics rows and visitor totals are preserved, so no data restore is needed for rollback.
- **Git rollback:** `git revert -m 1 <merge-commit>` on `main`, push, then redeploy; or reset `main` to `v1.0.0-backup` only if history rewrite is acceptable.
- **Local backup:** branch `backup/1.0-pre-2.0`, tag `v1.0.0-backup`.
- **Preview cleanup:** delete the two preview Render services if they are no longer needed after review.

## 12. Limitations and unresolved items

See `LIMITATION_RESOLUTION.md` for the full root-cause/alternative/verification/external-action table. Key open items:

- **0 medically reviewed items.** 42 captions, 114 draft annotations, 80 volume labels, 12 simplified surfaces, 19 cases, 54 anatomy entries and 24 lessons await qualified review; the register lists 156 rows, all `unreviewed`.
- **Coverage targets not met:** 80 unique structures and 194 label instances versus targets of 150+ and 500+. 29 of 42 reference images have no annotations.
- **Missing licensed content:** isolated PCL and LCL tears; same-patient T1/T2 Baker cyst pair; normal adult forearm X-ray; normal dedicated thoracic spine X-ray.
- **Volume/3D limits:** CT 2.64 mm isotropic cropped volume, MRI spine 15 slices with unstated weighting; 3D surfaces are low-detail derivations of automatic labels, not measurements or an expert atlas.
- **Review tooling limits:** owner status/priority management exists, but no reviewer accounts, reviewer sign-in or server-side assignment storage; assignments live in URLs only.
- **Preview limits:** preview analytics and feedback are ephemeral; free services sleep when idle.
- **Verification gaps:** Lighthouse, LCP/INP/CLS, screen readers, Safari/WebKit, Firefox, physical iOS/Android devices, pinch gestures and Instagram in-app browser were not tested. Axe was injected via Playwright, not run as a CLI.
- **Static bundle limits:** exported education routes only; runtime routes (admin, API, datasets, validation, glossary, registry, experiments, docs, atlas) are excluded and the output is not committed.

## 13. Recommended next steps (owner actions)

Status at the release-candidate pass. The owner approved the production launch on 2026-12-29 (see §11); the approval items below are kept as the pre-launch record.

1. Review the preview and open key pages (home, Explore volumes and hand X-ray labels, Cases, Learn pathways, Educators assignment builder) on desktop and a phone.
2. Approve or return the release candidate; approve homepage copy and the seven featured regions.
3. Recruit qualified reviewers for the 156-row register, starting with the 114 draft annotations and volume labels; record reviewer names and dates only with written consent, then move rows through `awaiting_review → reviewed`.
4. Decide whether to license or commission more content for the unmet targets and missing cases; approve dataset/storage budget for NCI IDC or other per-series licensed sources if pursuing 150+/500+.
5. Run Lighthouse and real-device/cross-browser/screen-reader QA on the deployed preview or production.
6. Approve privacy wording, retention and licensing register; set production `SITE_URL`; approve production merge/deploy and rollback plan; decide whether to keep or delete the preview services.

## 14. Optional OrthoScope Classroom (live on production since 2026-12-29)

- Added a discreet optional **OrthoScope Classroom** card inside Educators (not in primary navigation, homepage or the static education build). The existing URL-only assignment builder, classroom presenter, teaching collections and medical-review packet are unchanged.
- Teachers create classrooms with unique six-digit join codes and a one-time teacher key (stored only as a SHA-256 hash). Students join with a code and an auto-generated anonymous handle; no student accounts, names, emails, phone numbers, free-text answers or IP addresses are stored.
- Assignments reuse existing content: 24 lesson quizzes, 114 identification questions from the 13 draft annotated images (using the existing `AnnotatedXray` quiz view) and 19 documented case questions. Up to 20 activities / 60 questions per classroom.
- Includes class/live mode, individual practice, adaptive review of missed questions, optional anonymous leaderboard, one live round per classroom, teacher overview (participation, completion rate, average completion, class accuracy, per-question/activity accuracy, commonly misunderstood concepts below 70%), CSV and Markdown report downloads, close-classroom control and resume by classroom ID + teacher key.
- Independent review fixes: the leaderboard now ranks by class answers correct, then total time, then questions answered (matching the UI copy); class answers lock when the live round ends so final standings stay final while practice and adaptive review remain open; teachers can delete a classroom and its anonymous data with two-step confirmation, and closed classrooms are purged after 30 days by default (`ORTHOSCOPE_CLASSROOM_CLOSED_RETENTION_DAYS`); rate limits use per-credential hashes for student and teacher calls and the visitor address behind the web proxy for create/join; **Switch student** clears a shared-device seat; the UI labels class scoring as browser-scored and not proctored.
- Backend: `backend/services/classrooms.py`, `backend/api/classroom_routes.py`, schemas in `backend/schemas/__init__.py`, wiring and CORS in `backend/main.py`; separate SQLite tables on the existing database path; main schema version stays 4. Next.js proxy forwards `X-Classroom-Key` and `X-Participant-Token`.
- Docs: [classroom.md](classroom.md) and the classroom section in [privacy.md](privacy.md). Deployed to production on 2026-12-29 with 2.0 (`main` at `e558bd6`); live at https://orthoscope-web.onrender.com/classroom. The static education build still excludes Classroom.
