# Slice atlas (owner preview)

**Status:** implemented and tested as a **private owner preview** on 2026-12-22. At the time of that owner-preview pass, nothing was published, deployed, uploaded or pushed. Later on 2026-12-22, after owner approval, only the **default public build without the atlas** was published at https://orthoscope-education-y65uyy.freebuff.site; the atlas preview itself remains unpublished. No atlas entry is approved for public display. Education only; not a diagnosis or a medical device.

The atlas is a **separate read-only layer** beside the synthetic knee exercise. It does not train a model, draw heatmaps, show HU numbers or measurements, or feed the knee explanation pipeline. The synthetic knee MRI walkthrough, alignment checks, tour, heatmaps, Learn and Compare stay unchanged.

## What opens, what is a model, what is missing

| Example (deep link) | Type | What actually opens | Mapped structures | Public status |
| --- | --- | --- | --- | --- |
| `thorax` — `/atlas/?study=thorax` | CT volume | Chest and upper-abdomen reference CT, 233 × 167 × 191, 8-bit display, 3 reformatted planes | scapula, shoulder_joint, humerus, clavicle, ribs, thoracic_spine | private preview only; licence unresolved |
| `lumbar` — `/atlas/?study=lumbar` | CT volume | Lower-spine and pelvis reference CT, 122 × 101 × 112, coarser spacing, 3 reformatted planes | lumbar_spine, pelvis, ilium, sacrum | private preview only; licence unresolved |
| `index`, `middle`, `ring`, `little` — `/atlas/?study=index` etc. | Bone model | Cross-sections through a mean finger shape (three bone components, 320 × 73 × 59 / 320 × 65 × 55 / 320 × 62 × 54 / 320 × 73 × 59); End, Side, Top labels only | hand_phalanges | private preview only; CC BY-SA 4.0 derivative, attribution kept |
| `foot` — `/atlas/?study=foot` | Bone model | Cross-sections through a voxelized foot surface mesh (320 × 129 × 114, 26 components); not an ankle study | foot, metatarsals, toe_phalanges | private preview only; source mesh terms unresolved |
| Knee exercise — `/workspace/?tour=1` | Simulated MRI | Computer-generated knee MRI phantom with verified heatmaps and model inputs (separate layer, not in the atlas) | knee_joint, ligaments, menisci | synthetic fixture; unchanged |

Still missing from the atlas: real hand/finger or wrist CT/MRI, real foot/ankle CT/MRI, elbow, head/neck/cervical spine, dedicated shoulder, hip/femur beyond the two reference volumes, and real knee MRI. See **Research and next data** below.

## Data layer

- `atlas/manifest.json` (schema `orthoscope-atlas-manifest/1`) is the source of truth. Each entry carries: stable id, title, kind (`ct` or `mesh`), shape, starting cursor, starting axis, one optional teaching task, mapped structure ids, source URL/file/SHA-256, pack file/bytes/SHA-256, attribution, citation, change notice, mapping note, review state, licence record with evidence, `preview_allowed`, and `public_display` (`private` for every entry).
- `atlas/packs/*.gz` holds only display derivatives: one gzip payload per entry as a uint8 array in C order `(x * ny + y) * nz + z`. No original NIfTI, STL, PLY, DICOM, weights or patient identifiers are in `atlas/`.
- `atlas/licenses/` keeps `APACHE-2.0.txt`, `OpenHands-credit.md` and `CC-BY-SA-4.0.txt`; `atlas/README.md` summarises provenance and limits.
- `scripts/verify_atlas.py` checks schema, allowlisted paths, pack size and SHA-256, gzip payload length, declared shape, a non-empty starting slice, three finger components on the starting finger slice, that every mapped structure exists in `configs/anatomy.json` and stays inside what that source shows, and that no originals are present. Unknown display decisions normalise to `private`; unknown preview permission is false. `--stage` copies only verified preview files; `--check-preview` and `--check-public` verify build outputs.
- Counts are kept separate: **2 CT volumes · 5 bone models · 1 simulated knee exercise (separate)**. One chest CT shows several bones but counts as one volume.

Run the guard alone:

```bash
.venv/bin/python scripts/verify_atlas.py --check
```

## Viewer (`/atlas/`)

- Native Next page using the existing shell, palette, fonts, theme and focus styles. Rendering logic is ported from the supplied `viewer.html`; no CDN and no FastAPI in static mode.
- Main view is large; two linked views sit beside it on desktop and **under the main image on phones**. Plane tabs, native slider, −/+ buttons, keyboard ← → (plus Home/End), Reset view, optional Guides crosshair, one "Try this" task, and a collapsed "Sources, processing & limitations" disclosure.
- CT labels: axis 0/1/2 = **Sagittal / Coronal / Axial**, fixed RAS-positive orientation letters (L/R/A/P/S/I) drawn only on the CT main view. Vertical display axis is inverted. Fixed 8-bit grayscale display; no HU values, measurements, sharpening, overlays or AI. Planes are reformats of the same volume.
- Model labels: **End / Side / Top**, with the exact type line **"Bone model · cross-sections"** above the viewport. Component colors are categorical and consistent; no orientation letters, density claims, confidence, lesion labels or AI. Clicking the main view moves the shared XYZ cursor across all three views; the cursor is clamped per axis and shown 1-based while stored 0-based.
- Deep links are exact: `/atlas/?study=thorax|lumbar|index|middle|ring|little|foot`. The URL is updated on study change and reload keeps the selection. An unknown study shows **"Example unavailable"** with buttons for available examples and never falls back to a knee or any image.
- Loading: fetch only the chosen pack, verify byte length and SHA-256 before decoding with `DecompressionStream("gzip")`, check decoded length, then draw and cache the decoded volume in memory. All panes are cleared before a load; stale requests are aborted, stale completions ignored; moving slices or changing planes never refetches the pack (`cache: "no-store"` is only for the one pack request). Missing packs (404), corrupt packs (size/hash/gzip/length) and a missing manifest show explicit errors with **Retry** and no stale image.
- Packs are served at `/atlas-data/packs/<id>.gz` as opaque `application/octet-stream` with no `Content-Encoding` header. Full app: `frontend/app/atlas-data/[...path]/route.ts` reads from `atlas/`. Owner-preview static build: verified files are staged into `frontend/public/atlas-data/` and copied to `atlas-data/` in the output.
- 44 px touch targets on the main controls, labelled slider and canvas, `role="status"` / `role="alert"` messages, no floating tour, no account prompt.
- Provenance disclosure shows source file and repository, attribution and citation, change notice, mapping note, review state (all `unreviewed`), licence status with evidence file links, public-display decision, checksums, processing notes, limitations and analytics status.

### Rendering and cache measurements

- Headless Chromium scrub profile (24 rapid ArrowRight steps, 112-slice axial series): **average 16.0 ms, max 19.2 ms, 0 frames over 50 ms**; the pack was fetched once. This is a local headless measurement, not a statement about all laptops.
- Adjacent axial slice canvases differ; index and ring starting views differ; CT and bone-model previews differ; crosshair clicks move the linked views; keyboard lower/upper bounds hold at slice 1 and the maximum.

## Home (atlas-enabled builds)

- Lead: **"Explore anatomy, one slice at a time."** Below it, four simple text tabs share one responsive image area:
  - **Chest & shoulders · CT** — draws the starting coronal slice of the real reference volume.
  - **Lower spine & pelvis · CT** — draws the starting sagittal slice of the coarser reference volume.
  - **Finger · bone model** — draws the index finger shape model and links the other fingers directly.
  - **Knee · simulated MRI lesson** — reuses the existing synthetic knee preview, with **Start the knee tour** (`/workspace/?tour=1`) and workspace links.
- Only the selected tab's pack is fetched; packs are cached in memory after first load; the knee tab makes no atlas request. No decorative placeholder image exists.
- Footer, metadata (title description, keywords, structured data, `/atlas/` metadata), Home copy, Learn help note and the global disclaimer state that the atlas holds public reference CT volumes and shape models while the knee exercise is simulated; they no longer say every example is synthetic.

## Anatomy Explorer integration

- **"Has a view (17)"** toggle sits beside the search input. It filters to structures with at least one viewable example (CT slices, bone model or simulated MRI).
- Structure rows show `kind · view labels`, where labels are **"CT slices"**, **"Bone model"**, **"Simulated MRI"**, **"Reference only"**, or a combination. Rows no longer show dataset/model counts or imply that a dataset adapter is a viewable scan.
- The selected structure lists **Available views** before any research registry data:
  - atlas entries mapped to that structure with **CT slices** / **Bone model** badges and direct links `/atlas/?study=<id>` (direct links work in the private static build);
  - synthetic knee cases as **Simulated MRI** with readable names such as "Case 148 · test split", a **synthetic** tag, workspace links and **Start the guided knee tour**.
  - structures with no view say **"Reference only"** and offer **Show examples with a view** (and a Slice atlas link when the atlas is enabled).
- Dataset/model/structure counts and the coverage legend sit behind **Research details** disclosures (registry-level disclosure above the grid; per-structure disclosure with dataset and model counts in its summary).
- Search and selection:
  - region filter is applied before ranking;
  - typing `finger` selects **Finger phalanges**, not Knee joint or Ulna (a generic finger query ignores the ulna's "little-finger side" substring);
  - the best match is preferred; an explicit selection is kept only while it is still in the filtered matches;
  - no matches clears the selection and shows a clear-filters/available-examples state;
  - clicking a map marker (or a related structure) wins and clears conflicting query, region or "Has a view" filters;
  - the default Knee joint is applied only initially and never overwrites a query, region or view filter;
  - a `thumb` query selects Thumb (first digit) with **Reference only** and never offers the index finger or other finger models;
  - foot links only the foot model; ankle is **Reference only**; the foot model is not labelled an ankle study.
- Search text, region, "Has a view" and selection are written to the URL; browser Back from `/atlas/` or reload restores them.

## Owner-preview build switch (off by default)

`scripts/build_static_education.py` accepts `--atlas-preview` (or `ORTHOSCOPE_ATLAS_PREVIEW=1`), off by default.

```bash
# 1. Default public static build — atlas excluded.
.venv/bin/python scripts/build_static_education.py
#    -> public-demo/education-build/ + public-demo/education-build-report.json

# 2. Owner-preview static build — separate output directory so the public build stays clean.
.venv/bin/python scripts/build_static_education.py --skip-export --atlas-preview \
    --out-dir public-demo/atlas-preview-build \
    --report public-demo/atlas-preview-build-report.json
#    -> public-demo/atlas-preview-build/ (includes /atlas/ and /atlas-data/)
```

- With the switch, the script stages only verified preview files into `frontend/public/atlas-data/`, sets `NEXT_PUBLIC_ATLAS_PREVIEW=1`, conditionally keeps the `atlas` app route and `/atlas/` in the allowlist, verifies the staged output with `verify_atlas.check_preview_output`, and removes `frontend/public/atlas-data/` in `finally` even after a failure.
- Without the switch, the atlas route is moved aside with the other private routes, the compile-time atlas switch folds to off, atlas-only libraries are replaced by public stubs (`frontend/lib/atlas.public-stub.cjs`, `frontend/lib/anatomyViews.public.ts`), and `verify_atlas.assert_public_output_clean` runs on the output. The build fails if the output has an `/atlas/` route, `/atlas-data/` folder or asset, an HTML atlas link, atlas keywords or copy, an atlas data path, label or copy in JavaScript (including manifest and pack copy), a copy of a pack by SHA-256, or a text asset embedding a manifest pack/source checksum. Atlas library code is not shipped in the public bundle; only the unrelated wording “anatomical atlas” in the body-map disclaimer and plain property identifiers remain.
- Full local app (`bun run build`, `bun run start`): the atlas is always enabled and `/atlas-data/[..path]` serves verified files from `atlas/`. No FastAPI call is needed to view the atlas; the backend is still used by other full-app pages.

Observed build reports (2026-12-22):

| Output | Routes | Files / bytes | Largest file | Atlas |
| --- | --- | --- | --- | --- |
| `public-demo/education-build/` (default) | `/`, `/workspace/`, `/learn/`, `/anatomy/`, `/compare/`, `/404/`, `/404.html` | 120 files, 6,829,316 bytes (public `site_url`) | `_next/static/chunks/349-17da4b83020290eb.js` (408,549 bytes) | `atlas_enabled: false`, 0 routes, 0 assets, private pack bytes absent; `--check-public` pass |
| `public-demo/atlas-preview-build/` (owner switch) | previous routes + `/atlas/` | 136 files, 11,432,664 bytes | `atlas-data/packs/thorax.gz` (3,749,646 bytes) | 7 entries, 2 CT volumes + 5 bone models, 4,494,351 pack bytes; `--check-preview` pass |

The largest asset in either output (3,749,646 bytes) stays under the Freebuff single-asset limit (9,512,842 bytes) and file-count limit (20,000).

### Preview steps

```bash
# Owner-preview static build (no API needed):
python3 scripts/serve_static.py public-demo/atlas-preview-build 3101
#   Home:    http://127.0.0.1:3101/
#   Atlas:   http://127.0.0.1:3101/atlas/?study=thorax   (also lumbar, index, middle, ring, little, foot)
#   Anatomy: http://127.0.0.1:3101/anatomy/?structure=knee_joint
# Default public build proof (no atlas):
python3 scripts/serve_static.py public-demo/education-build 3102
# Full local app (with backend on :8000 and `bun run start` on :3000):
#   http://127.0.0.1:3000/atlas/?study=index
```

`scripts/serve_static.py` is a small read-only local helper shipped in the repository. It serves `.gz` files as `application/octet-stream` with no `Content-Encoding` and returns 404 for unknown files. If you use another static server, make sure it does not add `Content-Encoding: gzip` to `.gz` responses; the viewer checks the gzip container bytes itself.

## Research and next data

`configs/atlas_candidates.json` records the sources checked on 2026-12-22. No new packs were imported: the originals are multi-gigabyte, restricted, or need licence/reader review first. Nothing was fabricated.

| Candidate | Modality / coverage | Terms found | Status and blocker |
| --- | --- | --- | --- |
| KU Leuven cadaveric wrist CT (`10.48804/DWF4RG`) | Photon-counting CT, HR-pQCT and micro-CT of 8 wrists/distal forearms | CC BY-SA 4.0 (DataCite metadata) | Identified, not imported. About 186.7 GB via Globus/file selection; wrist only, not whole fingers; cadaveric scans need reader review. |
| USC Hand MRI (Wang, Matcuk, Barbic 2020) | MRI, 4 subjects × 12 poses = 48 scans; hand bones, muscles, tendons | CC BY 4.0 (project page) | Identified, not imported. Download size/format unverified; only four subjects; best candidate for real hand/finger MRI. |
| Figshare elbow CT (`10.6084/m9.figshare.28245599`) | 201 elbow CT scans with distal humerus/proximal ulna STL models | Article says CC BY 4.0; Figshare API record had no licence field | Identified, not imported. ~15.1 GB; confirm record-level licence; radius head not guaranteed. |
| TotalSegmentator Zenodo CT (`10.5281/zenodo.6802613`) | Whole-body CT with segmentations; record title cites 1,939 CT images | CC BY 4.0 (DataCite rights) | Identified, not imported. Very large; structure coverage per file must be reviewed; the repository code licence does not settle the GitHub reference files. |
| TotalSegmentator Zenodo MR (`10.5281/zenodo.11367004`) | Whole-body MRI with 50 region segmentations; title cites 1,296 MRI images | CC BY 4.0 (DataCite rights) | Identified, not imported. Not downloaded; do not claim knee or shoulder coverage before a reviewed slice opens. |
| Stanford MURA | 40,561 upper-extremity 2D radiographs | Stanford University Dataset Research Use Agreement; request on Redivis | Blocked as a slice-atlas source. 2D radiographs must not be shown as adjacent slices or reformats; needs a separate viewer type and approval. |
| RSNA 2022 Cervical Spine Fracture CT | 3,112 cervical spine CT exams | Kaggle competition rules; redistribution/teaching display terms unclear | Restricted, not imported. No account or terms accepted; pathology-rich collection needs careful framing. |

Missing regions in order: real hand/finger and foot/ankle CT or MRI, real elbow, real head/neck and cervical spine, dedicated shoulder, real spine/pelvis/hip beyond the two reference volumes, real knee MRI, and a separate 2D radiograph viewer.

## Rights, review and blockers

- Every entry is **`public_display: "private"`** and **`review.state: "unreviewed"`**. A qualified reader has not checked landmarks, orientation, naming, spacing or teaching quality. No entry is approved for public display.
- **CT examples:** the TotalSegmentator repository is Apache-2.0, but a repository software licence alone does not establish permission to redistribute patient-derived CT images. Treat as unresolved; public display is not approved.
- **Finger models:** OpenHands is CC BY-SA 4.0. These voxelized, rotated and colored derivatives remain CC BY-SA 4.0; attribution and change notices are kept in `atlas/licenses/OpenHands-credit.md` and in the viewer/provenance.
- **Foot model:** sourced from PyVista example data `Data/fsu/footbones.ply` (Apache-2.0 project; the file-level terms of the original VTKData mesh were not confirmed). Keep private until confirmed.
- No original NIfTIs, STL meshes, DICOM, weights, credentials or patient identifiers are committed or copied to `public/`.
- Publication, external messages, account creation, purchases and restricted-data downloads were not done.

## Analytics (full app only)

- `atlas` is a new analytics surface (`frontend/lib/analytics.ts`, `backend/schemas/__init__.py`).
- A view is counted as `image_rendered` with `surface: "atlas"` only after the slice is drawn; the payload carries `kind` and `surface_detail: "atlas_viewer"` and no study id.
- One `view_changed` with `surface: "atlas"`, `kind` and `change: "slice"` is sent after the first successful slice change, not on later slice, plane or crosshair changes.
- Search terms are never sent. Automated browsers remain excluded; the static preview build sends no analytics requests and its provenance panel states that analytics is off and no visitor counts are inferred.

## Verification performed (2026-12-22)

| Check | Result | Evidence |
| --- | --- | --- |
| `.venv/bin/python scripts/verify_atlas.py --check` | Pass: 7 entries, 2 CT + 5 models, preview 7, public approved `[]`, 4,494,351 pack bytes | `.run/` logs |
| Kit `node test-links.mjs ../../configs/anatomy.json` | "Atlas lookup checks passed against 54 structures." | run in `.run/atlas-attachment/` |
| Kit `check.py` with `ATLAS_BROWSER` set to local Chromium | "Study links, missing example, rapid switching and corrupt pack checks passed." | run in `.run/atlas-attachment/` |
| `bun run typecheck`; `bun test` | exit 0; **74 passed, 0 failed** (314 assertions, 8 files) | includes `atlas.test.ts`, `atlasLinks.test.ts` |
| `pytest` (working tree) | **122 passed, 0 failed** (includes 9 new `tests/test_atlas.py` guards) | `.run/pytest_atlas.log` |
| `verify_atlas_preview.py` (this integration) | **201/201 checks passed** across default public static, preview static, full app, desktop 1440×950, 390×844 mobile, edge cases and analytics | `.run/atlas_verify.log`, `.run/atlas_verify_report.json` |
| Existing static education suite, API stopped | **119/119 checks passed** | `.run/static_verification.json` |
| Existing full-app suite | **112/112 checks passed** | `.run/full_verification.json` |
| Clean source-ZIP extraction (`clean_verify.sh`) | **exit 0**; 554 files, forbidden `none`, quick bootstrap exit 0, clean pytest **114 passed, 8 expected quick-only skips** (122 collected), default build atlas-free (`atlas_public_absent=True`), `verify_atlas.py --check` exit 0 and `--check-public` exit 0, clean exporter 72 files / about 4.89 MB (fresh quick models; exact bytes vary slightly), `clean_failed=0` | `.run/clean_verify.log`, `.run/build_zip.log` |

`verify_atlas_preview.py` covers: Home tab previews and request minimisation/cache; lower-spine → move slice → axial; crosshair sync; keyboard bounds; adjacent-slice pixel difference; index vs ring difference; foot; missing study and recovery; reload at deep links; stale-request held-response test; corrupt pack (hash), missing pack (404), missing manifest with Retry; Back navigation preserving anatomy search; Anatomy search/region/ranking/thumb/ankle/Foot/Reference-only rules; 44 px touch targets and rail placement at 390 px; full-app route headers; counts; analytics event timing/dedup/static-off status.

Screenshots in `screenshots/`:

- `atlas-static-home-shoulders.png`, `atlas-static-home-lumbar.png`, `atlas-static-home-knee.png`
- `atlas-static-lower-spine-axial.png`, `atlas-static-finger-index-end.png`, `atlas-static-foot.png`, `atlas-static-missing-study.png`, `atlas-static-corrupt-pack.png`
- `atlas-static-anatomy-knee.png`, `atlas-static-anatomy-reference-only.png`
- `atlas-static-mobile-home.png`, `atlas-static-mobile-atlas.png`, `atlas-static-mobile-atlas-finger.png`, `atlas-static-mobile-anatomy.png`
- `atlas-full-home.png`

## Hardening after review

A single audit pass checked the built outputs and source after the first complete run. These findings were fixed and re-checked:

- **Default public bundle:** metadata keywords are now conditional on the atlas switch; the Home hero, anatomy page and Learn note fold the atlas copy out; atlas-only libraries use public build stubs (`frontend/lib/atlas.public-stub.cjs`, `frontend/lib/anatomyViews.public.ts`); and `verify_atlas.py --check-public` now rejects atlas copy, labels and data paths in public JavaScript and HTML, not only routes and checksums. Public HTML has no atlas links, keywords or copy, and public JavaScript has no atlas library, data path or label strings.
- **Keyboard scope:** Arrow, Home and End keys move slices only when focus is on the viewer canvas, the page body or another non-interactive target. Focused links, buttons, the slider, inputs and disclosures keep their normal keys. Verified in the browser: with focus on **Reset view**, End and Home leave the slice unchanged; with focus on the main canvas, End jumps to the last slice.
- **Anatomy deep links:** the URL-sync effect waits for the initial URL parse (`urlReady`), so `/anatomy/?q=wrist` keeps `q=wrist` in the first URL write and never flashes the default Knee joint selection.
- **Provenance limitations:** the disclosure now lists real limits for the active kind (8-bit display only for CT; shape-only cross-sections for bone models) instead of repeating the mapping note.
- **Docker configuration:** `docker-compose.yml` mounts `./atlas:/atlas:ro` into the frontend service and sets `ATLAS_DIR=/atlas`; the asset route accepts `ATLAS_DIR` and resolves `../atlas` or `./atlas` when it is unset. Docker is not installed in this sandbox, so this is checked by inspection only.
- **Shipped preview helper:** `scripts/serve_static.py` replaces the untracked local helper in the preview steps.

## Known limitations

- The CT slices are display-only 8-bit derivatives; you cannot measure density or length in the app. The lower-spine example is visibly coarse.
- The bone models show only cross-sections of a mean finger shape or a foot mesh; they are not scans, not tissue density and carry no patient orientation.
- The atlas has no AI overlays, lesion marks, segmentations or predictions; those remain confined to the synthetic knee exercise.
- Each example is unreviewed and private. Do not present these examples as a validated anatomy atlas or use them for teaching outreach until rights and qualified-reader review are complete.
