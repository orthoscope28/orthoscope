# OrthoScope 2.0 — Release Notes, Status and Runbook

Date: 2026-12-29 · Branch: `orthoscope-2.0` · Status: **preview candidate, not deployed**
Production (`main` at commit `e2a12e5`, the live 1.0 app on Render) is untouched.

## 1. Release state and backup

| Item | Value |
| --- | --- |
| Working branch | `orthoscope-2.0` (based on `main` at 1.0) |
| Backup branch | `backup/1.0-pre-2.0` (1.0 code before 2.0 work) |
| Backup tag | `v1.0.0-backup` (annotated, same commit) |
| Production | Not changed. `main` is untouched; the live 1.0 services keep their existing deploys (`OrthoScope - IMI` deploy `dep-dcpf1irtqb8s73al20h0`, commit `e2a12e5`; `orthoscope-web` on `main`). |
| Database and analytics | Same API service `OrthoScope - IMI`, same disk `/app/data/orthoscope.db`, `ORTHOSCOPE_ANALYTICS_RETENTION_DAYS=36500` already set on Render. No migration, no delete. |
| **Public preview (web)** | **https://orthoscope-2-web-preview.onrender.com/** — free Render web service `orthoscope-2-web-preview` (`srv-dcpjo6lckfvc73c14ltg`), branch `orthoscope-2.0`, deployed at commit `bc2f6ac`, plan `free`, region oregon, auto-deploy off. Builds `frontend/Dockerfile` with `BACKEND_URL=https://orthoscope-2-api-preview.onrender.com` and `SITE_URL=https://orthoscope-2-web-preview.onrender.com`. |
| **Public preview (API)** | **https://orthoscope-2-api-preview.onrender.com** — free Render web service `orthoscope-2-api-preview` (`srv-dcpjo2vlk1mc73a7l3h0`), same branch and commit, plan `free`, region oregon, auto-deploy off. Mode `demo`, `ORTHOSCOPE_AUTO_SYNTHETIC=0`, `ORTHOSCOPE_ANALYTICS_RETENTION_DAYS=36500`, ephemeral SQLite in `/app/data` (no disk). Completely separate from production data. |
| Preview limits | Free Render web services sleep after about 15 minutes idle. The first request after sleep can take up to about a minute (Render's documented free-tier behaviour; not observed in the warm checks). Preview analytics and feedback live only in the preview API and reset when it restarts. Preview pages currently allow search-engine indexing (`robots.txt` allows `/` and the sitemap lists the preview URL); add `noindex` before sharing the link widely. |
| Git state | Committed on `orthoscope-2.0` and pushed to `origin/orthoscope-2.0`: code at `bc2f6ac`, docs at `16805ec` (no code changes after `bc2f6ac`). The preview services have auto-deploy off and run `bc2f6ac`. `main` and production are untouched. |

## 2. What 2.0 adds

### Explore (`/explore`)
- Region picker with 10 regions (Knee, Hand, Shoulder, Chest, Elbow, Wrist, Ankle, Foot, Cervical spine, Abdomen and pelvis), image/stack buttons, deep links (`?region=knee&image=knee-ap&structure=femur`).
- `AnnotatedXray` viewer: hover to identify; click to lock; click again or Esc to clear; arrow keys move, Enter locks; translucent highlight with thin outline; label with leader line; dashed outline for overlapping structures; colour-blind-safe teal palette plus text labels (never colour alone); labels on/off; press-and-hold hide; opacity slider; zoom (buttons, wheel, pinch), pan, reset, fullscreen; magnifier lens; text chips for every labelled structure (touch and keyboard path); information panel (name, common name, note, expandable location, function, why it matters, neighbouring structures, references, method footnote, and links to Lessons, Anatomy Explorer, Compare views and “Report this outline”). Labels on uses simple collision avoidance: a label moves up or down with a short leader line, or is left out on a dense image (all 14 hand labels placed with 0 overlaps in the check). Small structures (hand) have magnifier and chips. Page scroll stays available on phones at 100% zoom (`touch-action: pan-y`); panning takes over only when zoomed in.
- Draft truth: every selection shows “Draft outline · not medically reviewed” and an “Overlapping outline” chip where relevant. Unlabelled images show as published, with no invented labels.
- Quick tour (`?tour=1`): 4 steps, skippable, ends with a link to the daily challenge; start/completion events recorded. The page footer has “Restart the quick tour”.

### Compare (`/compare`)
- 9 presets: Knee views (AP vs lateral), MRI sequences (T1 vs PD fat-suppressed, with “Which sequence makes fluid look brightest?” predict-then-reveal), X-ray vs MRI (knee), Shoulder views, Wrist views, Ankle views, Elbow views, Cervical spine views, Chest X-ray vs CT.
- Side-by-side panes, linked structure selection between the two annotated knee X-rays, stack slider for CT, “same person?” disclosure on every preset, “What to notice” lists, credit and licence line per image, modality explanation. Positions are never synced between unregistered images.

### Learn (`/learn`)
- Daily anatomy challenge above the existing 12 lessons: 5 deterministic questions per UTC day (3 structure identification on draft outlines, 1 modality, 1 region), immediate explanation, result summary, copy-result text (score and date only), no account. “Practice more” creates a random round. Existing lesson progress and hands-on activities are unchanged.

### Home, navigation and design
- Top bar: five destinations (Explore, Compare, Learn, Research, About), Search, Simple/Advanced toggle, theme toggle, Feedback. Mobile: logo, search, theme, menu drawer.
- Homepage: interactive knee X-ray demo above the fold, region grid, “three ways” strip, MRI T1 vs PD comparison teaser, teaching block. Copy: “Explore the human body through medical imaging.” / “Start exploring” / “Take a quick tour”.
- Research hub at `/research`; 1.0 model comparison moved to `/research/model-comparison`. All legacy pages remain at their URLs.
- About page rewritten (mission, audience, real vs draft table, credits, review status, methods, privacy, accessibility, version history, contact).
- New palette tokens (near-black imaging `#070b0a`, warm off-white, paper, teal accent) in light and dark themes; shared spacing and radii; existing components reuse the tokens. No new npm dependencies.

### Analytics (preserved and extended)
- Existing events, visitor counts, feedback, owner console and database stay as in 1.0.
- New event types: `structure_selected`, `first_structure_identified`, `onboarding_started`, `onboarding_completed`, `daily_challenge_started`, `daily_challenge_completed`, `compare_preset_changed`; new surface `explore`.
- Owner console totals add: structures selected, first structures identified, daily challenges started/completed, onboarding started/completed, compare preset changes.
- `structure_selected` fires on a deliberate selection (pointer, keyboard or chip). `daily_challenge_started` now fires on the first answer, not on page load. `onboarding_started` fires when the tour opens.
- Automatic image display never fires structure events. Owner activity and `navigator.webdriver` stay excluded by the existing `analyticsActive()` gate.
- `ORTHOSCOPE_ANALYTICS_RETENTION_DAYS=36500` is unchanged on the API service. Default without the variable is still 180 days.

## 3. Actual counts (no rounding up, no invented data)

| Measure | 1.0 | 2.0 |
| --- | --- | --- |
| Public reference images | 17 (15 X-ray, 2 MRI) + 2 CT stacks (80 slices) | Same; **0 new** images or series in 2.0 |
| Body regions with real images | 14 reference regions | 10 browse regions on Explore (same images, grouped); 0 new regions |
| Annotated images | 0 | 3 (knee AP, knee lateral, hand PA) |
| Draft outlines / labelled structures | 0 | 22 (knee AP 4, knee lateral 4, hand 14) |
| Medically reviewed annotations | 0 | **0** |
| Compare presets | old model comparison only | 9 side-by-side image presets |
| Educational activities | 12 lessons with hands-on activities | +1 daily challenge (5 questions/day) + quick tour (4 steps) |
| Pathology cases | 0 | 0 (not published without licensed abnormal images and review) |
| 3D models / anatomical sections | 0 | 0 |
| Multiplanar reconstruction | 0 | 0 (only 2D sampled CT stacks) |

Against the prompt's expansion targets (25+ regions, 150+ structures, 100+ images, 15+ series, 10+ comparisons, 500+ annotations): **not met**; see §7 for reasons. The gap is reported, not hidden.

## 4. Requirement status

| Requirement | Status | Evidence / reason |
| --- | --- | --- |
| Identity, audience, real vs draft transparency | Completed and tested | Home, About, Explore badges |
| Review all 12 recommended resources + additional open ones | Completed | `RESOURCE_REVIEW.md` |
| Visual refinement, light and dark themes | Completed and tested | Screenshots; tokens in `globals.css` |
| Homepage with immediate real interaction | Completed and tested | Hover, click lock, Esc, labels, zoom, hold-to-hide verified in browser |
| Five-destination navigation, progressive disclosure | Completed and tested | Top bar, drawer, footer; legacy routes return 200 |
| Hover/tap identification system | Completed and tested (draft data) | 22 draft outlines; keyboard, chips, magnifier, labels, opacity, hold-to-hide verified |
| Labels outside scan with leader lines, collision avoidance | Partially implemented | Labels sit in image space near the structure with leader lines; “Labels on” uses greedy vertical collision avoidance (hand: 14 labels drawn, 0 overlaps). True outside-scan callouts and a general solver are not built |
| Scalable annotation pipeline | Completed (dev pipeline) | `scripts/dev/build_annotations.py`, JSON schema `orthoscope-annotations/1`; adding images needs no viewer change |
| Body-region and image expansion | Partially implemented / blocked | 10 regions exposed from existing 17 images + 2 stacks; 0 new licensed images added |
| Advanced viewer (window/level, MPR, preload) | Partially implemented / deferred | Zoom, pan, reset, fullscreen, slice scroll, orientation header, keyboard exist; window/level, MPR, crosshairs not built (no volumetric DICOM geometry) |
| 3D anatomy | Blocked by licensing / deferred | No licensed verified model; none fabricated |
| Side-by-side modality and projection comparisons | Completed and tested | 9 presets, disclosures, linked selection |
| MRI weighting predict-then-reveal activity | Completed and tested | Knee T1 vs PD FS; question verified in browser |
| Normal anatomy before pathology | Completed (normal only) | Explore and challenge show normal anatomy; pathology section absent |
| Pathology case library | Blocked by licensing / deferred | No licensed verified abnormal images |
| Learning paths and activities | Partially implemented | Existing 12 lessons + new daily challenge; new named learning paths not built |
| First-time onboarding | Completed and tested (basic) | 4-step tour, skip, restart, touch wording; tour-step click-blocking bug fixed and rechecked |
| Beginner and advanced levels | Partially implemented | Simple/Advanced toggle kept (renamed); advanced data still on Research pages |
| AI/research audit and honest labelling | Partially implemented | Research hub separates tools; About shows real vs draft; detailed model audit deferred, 1.0 research pages unchanged |
| Medical content review system | Partially implemented | Review status fields, draft/reviewed flags, About review page, feedback categories; no reviewer accounts/workflow UI yet |
| Search and discovery | Completed (existing, extended) | `/search` works; added explore/compare/daily entries; lesson bodies and quiz text are now indexed. Tests: “kneecap” returns Patella; “ACL” returns lesson results. Filters are from 1.0 |
| Instagram / social landing | Partially implemented | Deep links to regions, images, structures, presets, tour, challenge; OG metadata kept; no new OG artwork |
| Analytics funnel and owner dashboard | Partially implemented | New events, surface, totals and 3 new cards; “started” now means a first answer, not a page view. Time-to-first-interaction, drop-off chart and version comparison not built |
| Feedback system | Partially implemented (reused 1.0 form) | Feedback button in top bar and drawer. Explore and the structure panel now pass page/image/structure context (`/feedback?from=explore&image=…&structure=…`), the form shows it and sends it in `page_path`. Other pages do not attach context; category filters/export remain 1.0 |
| Mobile experience | Partially tested | 390 px Home, Explore and Compare: no horizontal overflow; tap selection works; scan allows vertical page scroll at 100% zoom and locks panning only when zoomed. Pinch, bottom sheets and real phones not tested; no bottom sheets built |
| Performance targets (Lighthouse 95+, LCP < 2.5 s, INP < 200 ms) | Not measured | No Lighthouse/WebPageTest run in this environment; no claim made |
| Accessibility (WCAG 2.2 AA) | Partially verified | Keyboard path, focus rings, text labels, reduced-motion support; no axe/screen-reader audit run |
| SEO | Partially implemented | Titles, descriptions, sitemap updated for new routes; `SITE_URL` remains to be set on Render (pre-existing) |
| QA across Chrome/Safari/Firefox/mobile | Partially verified | Chromium-based preview: routes, console, interactions, desktop + 390 px. Safari, Firefox, real phones, Instagram in-app browser not tested |
| Preview without overwriting production | Completed | Public preview at https://orthoscope-2-web-preview.onrender.com/ (see §1); production untouched |
| Deploy and rollback instructions | Completed | §6 below |

## 5. Verification actually run

- `bun run typecheck` — passed (0 errors).
- `bun test` — 84 pass, 0 fail (9 files), re-run after all fixes.
- `NEXT_TELEMETRY_DISABLED=1 bun run build` — passed; 27/27 pages generated; `/explore` 10.2 kB, `/compare` 5.94 kB, `/research` 4.77 kB.
- Backend `pytest tests/test_v2_analytics.py tests/test_api.py -q` — 25 passed.
- Browser (Chromium preview, 1440×1000 and 390×844, light + dark):
  - Homepage hover → “Femur” label and outline on the real X-ray; click → locked badge; Esc → cleared; labels toggle → 4 labels; zoom → 125%; hold-to-hide → “Annotations hidden”; dark theme toggles.
  - Explore: click on knee → “Patella” in panel with draft and overlap badges; hand deep link → “Second metacarpal” with 14 chips; quick tour start, step change and completion (after fix); region labels show “X-RAY + MRI”, “X-RAY + CT”.
  - Compare: 9 preset chips; MRI preset question → “Correct.”; chest X-ray vs CT loads; duplicated pane header/credit fixed.
  - Learn: answered 5 challenge questions → result 2/5, explanations list, “Copy result”.
  - 17 routes return HTTP 200: `/`, `/explore`, `/compare`, `/learn`, `/about`, `/research`, `/reference`, `/anatomy`, `/workspace`, `/glossary`, `/search?q=kneecap`, `/feedback`, `/research/model-comparison`, `/admin`, `/docs`, `/educators`, `/experiments` (plus query variants `/explore?tour=1`, `/explore?region=abdomen-pelvis`, `/explore?image=hand-dorsoplantar&structure=metacarpal_2`, `/compare?preset=chest-xray-ct`, `/compare?preset=knee-mri-sequences`, `/compare?preset=wrist-views`).
- `pytest tests/test_v2_analytics.py tests/test_api.py -q` — 25 passed.
- Browser checks after the audit fixes (same Chromium preview, 1440×1000 and 390×844, 1100×800):
  - Abdomen and pelvis (`/explore?region=abdomen-pelvis`) opens the 40-slice CT stack with its slice slider; no unrelated X-ray compare link is shown.
  - Header navigation clears stale query state: `/explore?tour=1` → click Explore → tour closes; `/explore?image=hand-dorsoplantar&structure=metacarpal_2` → click Explore → Knee default; `/compare?preset=wrist-views` → click Compare → Knee default preset.
  - Practice rounds (3 rounds, first option clicked each time): 0/5, 1/5, 1/5 correct, so identify options are shuffled. Daily first-question order changed after the seed fix.
  - Search: “ACL” returns results; “kneecap” returns Patella.
  - Hand with Labels on: 14 labels drawn, 0 overlapping label boxes.
  - 1100 px width: Simple/Advanced toggle visible, menu button hidden.
  - `/explore?image=knee-ap&structure=patella` → “Report this outline” → `/feedback?from=explore&image=knee-ap&structure=patella` shows “Attached context: Explore · image knee-ap · structure patella”.
  - Scan wrapper `touch-action` is `pan-y` at 100% and `none` after Zoom in.
  - Console: 0 page errors. One handled 404 in local demo mode: `/api/research-cases?limit=24` (no research dataset in this environment; 1.0 behaviour, UI shows its empty state).
  - Public Render preview (`https://orthoscope-2-web-preview.onrender.com`, Chromium, desktop and 390 px): home 200 with hover/click lock on the knee X-ray (image 614×1100 loaded); hand deep link → “Second metacarpal” with 14 chips; abdomen default → CT stack with slice slider; MRI preset question → “Correct.”; daily challenge answers work; search “ACL” returns lesson results through the preview API; About loads; 390 px home has no horizontal overflow. 0 page errors; only the same handled `/api/research-cases?limit=24` 404 (preview API has no dataset mounted).
  - Public preview API: `POST /api/analytics/events` with `structure_selected` returned 202 and the preview summary rose from 0 to 1 event for that smoke event (24 events after the later browser tests). `robots.txt`, `sitemap.xml`, canonical and `og:url` use `https://orthoscope-2-web-preview.onrender.com`.
  - Production untouched check: `orthoscope-imi.onrender.com/api/health` 200, `orthoscope-web.onrender.com` 200, production API deploy list still shows only the previous 1.0 deploy. (The string `2.0.0` in `/api/health` was already in the 1.0 backend.)
  - Mobile 390 px Home, Explore and Compare: no horizontal overflow. Screenshots reviewed.
- Not run: Lighthouse, axe, Safari/WebKit, Firefox, real iOS/Android, Instagram in-app browser, pinch gestures on a device, local Docker build, load test. The two Render preview Docker builds did run and are live; a cold start after sleep was not observed.

Screenshots in the chat workspace `screenshots/` folder: `after-home-desktop.png`, `after-home-hover.png`, `after-home-dark.png`, `after-home-mobile.png`, `after-home-mobile-menu.png`, `after-explore-knee.png`, `after-explore-hand.png`, `after-explore-tour.png`, `after-explore-mobile.png`, `after-compare.png`, `after-compare-mri.png`, `after-compare-mobile.png`, `after-learn-challenge.png`, `after-learn-result.png`, `after-about.png`.
Before screenshots: no new captures of 1.0 were taken; the 1.0 UI is recoverable from `backup/1.0-pre-2.0` or `v1.0.0-backup` (production itself still shows 1.0).

## 5a. Independent audit and what was done with it

One `freebuff-auditor` pass reviewed the worktree, ran the app and reproduced bugs. It scored spec 5/10, design 5/10, correctness 5/10, quality 5/10 (against the full master prompt, where content expansion, pathology, MPR and 3D are absent).

Fixed after the audit (all rechecked in the browser, see §5):
- Blank “Abdomen and pelvis” tile on Explore (no viewer) and the hard-coded chest comparison link on CT stacks; Hand “Compare views” no longer falls back to the knee preset.
- Stale UI after real URL changes in Explore and Compare (for example clicking the header link while a tour or preset was open). Internal URL updates do not reset state.
- Practice round always listed the correct identify answer first; daily option shuffle seed could repeat by key length. Both now shuffle reliably.
- `daily_challenge_started` fired on page load; it now fires on the first answer.
- Simple/Advanced toggle was hidden between 1024 and 1279 px while the menu button was also hidden; the toggle now shows from 1024 px.
- “Labels on” piled all 14 hand labels on top of each other; added greedy collision avoidance with leader lines (0 overlaps in the check).
- Phone page scroll was blocked on the scan at 100% zoom (`touch-action`); now `pan-y` until zoomed.
- Search for “ACL” returned nothing; lesson explanations, activity steps and quiz text are now indexed.
- Feedback had no image/structure context from Explore; added contextual links, a visible context note on the feedback form and `page_path` context in the payload.
- Doc claims corrected (route count, search/feedback status, info-panel links).

Not fixed (worth doing next, in this order): add licensed open images and regions (priority 2); reviewer workflow UI; analytics funnel, time to first interaction and drop-off; split the large `AnnotatedXray`/`ExploreClient`/`AnatomyChallenge` files and share the duplicated stack/plain viewers; add unit tests for `resolveInitial`, `practiceQuestions` and hit-testing; remove leftover unused exports; trim the exploration-only scripts under `scripts/dev/`.

## 6. Deployment and rollback

### Preview locally (already running in the chat)
```bash
# API (demo mode, isolated DB so production data is never touched)
ORTHOSCOPE_DATA_DIR=/tmp/os2data ORTHOSCOPE_DB_PATH=/tmp/os2data/orthoscope.db ORTHOSCOPE_MODE=demo \
  uvicorn backend.main:app --host 127.0.0.1 --port 8000
# Web
cd frontend && BACKEND_URL=http://127.0.0.1:8000 PORT=3017 bun run build && PORT=3017 bun run start
```

### Deploy 2.0 to production (when approved)
1. Review `RESOURCE_REVIEW.md`, `docs/release-2.0.md`, draft outlines and About text.
2. Merge `orthoscope-2.0` (HEAD `16805ec`: 2.0 code at `bc2f6ac` plus docs; already pushed to `origin/orthoscope-2.0`) into `main` (or open a PR on GitHub), then push `main`. The two preview services have auto-deploy off, so they stay on `bc2f6ac`.
3. `orthoscope-web` (rootDir `frontend`, autoDeploy ON for `main`) rebuilds and deploys the new web app automatically.
4. The API service `OrthoScope - IMI` has autoDeploy OFF. Trigger one deploy so the backend accepts the new event types and surface:
   - Render dashboard → `OrthoScope - IMI` → Manual Deploy → Deploy latest commit, **or**
   - `curl -X POST -H "Authorization: Bearer $RENDER_API_KEY" -H "Content-Type: application/json" -d '{}' https://api.render.com/v1/services/srv-dcmbpie1egvs73dul700/deploys`
5. Do not change env vars or the disk. Confirm `ORTHOSCOPE_ANALYTICS_RETENTION_DAYS=36500` and `ORTHOSCOPE_DB_PATH=/app/data/orthoscope.db` are still set.
6. Smoke check after deploy: `/api/health` → `version: 2.0.0`; `/`, `/explore`, `/compare`, `/learn`, `/about` return 200; `/api/analytics/summary` visitor totals did not drop; owner console loads.

### Rollback
- **Fastest (code only):** Render dashboard → `orthoscope-web` → Deploys → pick the last 1.0 deploy → Rollback. For the API, if it was already redeployed to 2.0, deploy commit `main` before the merge (or trigger a rollback to the previous deploy). The database schema, disk and analytics rows are unchanged by 2.0, so no data restore is needed.
- **Git:** `git revert -m 1 <merge-commit>` on `main` and push, then redeploy both services; or reset `main` to `v1.0.0-backup` only if history rewrite is acceptable.
- **Local backup:** branch `backup/1.0-pre-2.0`, tag `v1.0.0-backup`. Production still runs 1.0 until step 2 of the deploy is done.

## 7. Limitations, review needs and licensing needs

- **Draft annotations only.** 22 outlines on 3 X-rays are unreviewed (AI/computer-assisted traces; knee outlines hand-traced and checked by eye). Hand bone shapes are approximate; every screen says so. A radiologist/anatomist must correct them before they are called reviewed. Review fields exist; an editor UI does not.
- **No new image content.** No new dataset was uploaded. Candidate open datasets (TotalSegmentator CC BY 4.0, NCI Imaging Data Commons, Visible Human Project, Open Anatomy Project) need download, licence checks per file, storage, orientation metadata and review. Visible Korean Human, IMAIOS, Radiopaedia images, FreitasRad, CaseStacks, The Radiologist, TeachMeAnatomy, Atlas X-Ray and ImagingNestAI are not reusable without permission or licence conditions.
- **No pathology cases, 3D or MPR.** Each would need licensed, verified data and expert review; none were fabricated.
- **Research pages.** `/workspace` and `/research/model-comparison` remain the 1.0 research workstation. In demo mode with no dataset mounted, `/api/research-cases` returns 404 and those pages show their empty state. Synthetic demo data is still labelled as simulated.
- **Counts in copy.** For the AnnotatedXray outlines, the annotation builder marks knee traces “traced with AI help” and hand “computer-assisted contour”. Both are unverified.
- **Public preview** runs on two free Render web services (`orthoscope-2-web-preview`, `orthoscope-2-api-preview`), separate from production. They sleep when idle, so the first visit can take about a minute. Preview data is ephemeral. Delete both services in the Render dashboard when they are no longer needed; production is not affected.
- **Code quality debt:** `AnnotatedXray.tsx` (~940 lines), `ExploreClient.tsx` (~650 lines) and `AnatomyChallenge.tsx` (~470 lines) are large single files. Stack and plain-image viewers are duplicated between Explore and Compare. A few helper exports are unused. No new automated tests were added for the 2.0 logic; verification was manual in the browser plus the existing 84 frontend and 25 backend tests.
- **Label collision avoidance** is greedy and vertical only. It works on the current 3 images (0 overlaps on the hand) but is not a general label layout solver.
- **Not tested:** real phones, Safari/iOS, Firefox, Instagram in-app browser, screen readers, pinch gestures on hardware, Lighthouse, Docker image build.

## 8. Prioritized list needing the owner's personal involvement

1. **Decide on the preview**: review the public preview at https://orthoscope-2-web-preview.onrender.com/ and the draft outlines; approve moving to `main` or request changes.
2. **Recruit qualified reviewers** (e.g. the professors who offered to help) through a simple review sheet: 3 annotated X-rays first, then explanations. Record reviewer name and date only with their consent.
3. **Approve open datasets** and storage budget: TotalSegmentator (CC BY 4.0) or NCI IDC series for CT/MRI, NLM Visible Human or licensed Korean Visible Human sections for anatomical comparison, Open Anatomy per-atlas check for 3D.
4. **Request permission** where no licence exists (Visible Korean Human/Ajou, Atlas X-Ray, ImagingNestAI), or confirm we will not use them.
5. **Decide on the Render preview services**: keep the free preview services for reviewers or delete them, and set `SITE_URL=https://orthoscope-web.onrender.com` on the production web service (still missing) so sitemap/canonical URLs are correct after launch. Approve the merge to `main` and the manual API deploy when ready.
6. **Approve wording** on About for names, lab affiliations and no-endorsement position; no professor is currently listed as reviewer or collaborator.
7. **Set up a real abnormal-image source** with licence and documented diagnosis before any pathology cases are built.
8. **Run real-device checks** (iPhone Safari, Android Chrome, Instagram in-app browser) before the public launch post.
