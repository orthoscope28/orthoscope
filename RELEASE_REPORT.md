# OrthoScope Research — public-beta release report

> **Release 1.0.0 — Final Professional Release (released and deployed 2026-12-24; contact-email rebuild deployed 2026-12-24T01:14:49Z).** Current static build `public-demo/education-build`, `build_id 2283f91c0759`, 250 files, 11,725,742 bytes, version `1.0.0`; it includes the public project email `orthoscope28@gmail.com` on `/about/` and in the `/feedback/` mail-app fallback. Initial 1.0.0 build `43222fd5824d` was deployed at 00:47:21Z. Current build verified locally: build exit 0; `bun run typecheck` exit 0; `bun test` 84 pass, 0 fail; desktop Chromium suite 141/141; mobile/responsive suite 70/70; `axe-core` 22 scans, 0 violations; `check_links.py` PASS (12 HTML files, 683 links, 10 sitemap URLs). Full `pytest` 133 passed on the source before the config-aware build-ID script change; Firefox/WebKit skipped (host libraries missing). **The live site now serves `2283f91c0759`** since 2026-12-24T01:14:49Z (preview 01:14:19Z), after explicit owner approval; preview and live uptime 16/16 PASS; live link check PASS 25 URLs; live Chromium smoke passed 10 routes, reference switch, search and feedback/email fallback with 0 site errors and 0 failed responses. Rollback copies: `backups/rollback-43222fd5824d.tar.gz` (previous live build) and `backups/rollback-8b86287d5f97.tar.gz` (pre-1.0). Owner chose **Option A** (host the full app); the full app is in `backend/` + `frontend/` and is not hosted yet — see [docs/option-a-host-app.md](docs/option-a-host-app.md). Full report, before/after and all 20 deliverables: [docs/release-1.0-report.md](docs/release-1.0-report.md). Owner-only tasks: [docs/release-1.0-owner-checklist.md](docs/release-1.0-owner-checklist.md).

> **Update 2026-12-23:** the first part of this file records the 2026-12-22 public-beta pass and publication below (historical). The later improvement cycle was published to the static site on 2026-12-23 after owner approval: `build_id 25a321e89c8d`, 135 files / 7,323,789 bytes; 12 lessons; static `/about/` and `/feedback/` added; 1 viewable simulated knee region and 3 synthetic MRI exams unchanged. Local checks: pytest 126, bun 77, static browser 96/96, full-app E2E 40/40. Live post-deploy checks: `uptime_check.py` OK, `check_links.py --base-url` PASS, Chromium smoke passed; `/admin/` and `/atlas/` return 404. See [docs/improvement-cycle-2026-12.md](docs/improvement-cycle-2026-12.md) for before/after, exact counts, tests, performance, screenshots, limits and readiness, [docs/feature-status.md](docs/feature-status.md) for status by phase, and the **Publication record (2026-12-23)** at the end of this file and in [docs/deployment.md](docs/deployment.md#publication-record-2026-12-23). A further reference-images build (`build_id 8b86287d5f97`, built 2026-12-23T22:13:27Z, 237 files, 11,168,731 bytes) fixes the Anatomy Explorer manifest cache error and adds public normal-anatomy reference images from Wikimedia Commons (13 X-rays, 2 knee MRI slices, 2 CT stacks); 36 of 54 anatomy structures and 13 of 15 regions now have viewable examples. Published to the public static site on 2026-12-23 after owner approval (preview and production deployed 22:14:54Z and 22:15:58Z UTC; `sites inspect` reported `published: true`; `version.json` matched `8b86287d5f97`; uptime OK 14/14; live links PASS, 21 URLs; Chromium smoke 30/30 on preview and production). See [docs/reference-images.md](docs/reference-images.md) and [docs/deployment.md](docs/deployment.md).


**Date:** 2026-12-22 (UTC)
**Branch/HEAD:** `freebuff/7e0d8efd50ddd8dcab3f4cac`, `7acdbb4` + uncommitted changes (not committed, not pushed).
**Scope:** final public-beta pass: verified explanation alignment, read-only static educational edition, guided tour, simplified UX, preserved full-app features, automated browser checks, owner analytics setup, updated source ZIP and publication instructions.
**Release policy:** synthetic, education-only beta. At the time of the public-beta pass above, nothing was published or deployed. After later owner approval, the default public build was published on 2026-12-22 (see **Publication record** at the end). No money, external messages or data downloads were involved. No clinical use is authorized.

## Release decision

**Ready for owner review as an unpublished public beta; publication requires the owner's separate approval.** The static educational edition works without Python, a database or Docker; its exporter and build are deterministic enough to rebuild from a clean source-ZIP extraction. The full research app remains available locally/for the owner with demo public access, research-token guards, admin analytics and the complete synthetic full-suite artifacts. Real patient imaging, real MURA files, Docker verification and human pilot review remain out of scope or blocked (see **Limits and blockers**).

## What this public-beta pass delivered

### 1. Verified alignment in the workspace

- Explanation overlays are shown only when the stored heatmap verifies against the selected run's resolved evaluation transform, raw source digest and map digest. Unverified or tampered entries stay listed with a reason but expose no overlay, heatmap or model-input URL; the API returns `409 overlay_alignment_failed`.
- The workspace binds the model-input view to the selected run and keeps source/model slice mapping explicit. Captions distinguish original and model slices (for example, “Model slice 4 of 6 · original slice 6 of 10”), including runs whose stacks retain different original indices.
- Switching plane or run clears stale pixels, aborts in-flight requests and rejects mismatched map/plane pairs. The UI fails closed: an intercepted wrong-plane alignment check displayed “Heatmap hidden: The map belongs to a different plane.” and removed overlay actions.
- **Fresh-checkout fix (this pass):** `run_explainability` passes the resolved training config to `resolve_eval_transform`, while the API/rebuild path passes a stored run record. The resolver previously read only `run_record["config"]`, so a fresh quick training run silently dropped `max_slices` and produced zero verified explanations; the exporter then failed with “guided tour example is unavailable”. `research/explainability/alignment.py` now accepts both forms, with a regression test in `tests/test_alignment.py`. A clean extracted checkout now generates verified quick explanations and exports successfully.

### 2. Read-only static educational edition

- `scripts/export_education_demo.py` allowlists **3 synthetic quick cases** (`synthetic-mrnet-quick:test:142`, `:148`, `:151`), **2 quick models** (`quick-attn-resnet-mean@v1` exp-0018, `quick-attn-resnet-gated@v1` exp-0019), **12 verified explanations**, the `overlay` lesson and one matched comparison (exp-0018 vs exp-0019, split `test`, primary label `acl`). It records provenance, synthetic flags, sizes, hashes and the fail-closed verification result.
- `scripts/build_static_education.py` builds a static Next export with `NEXT_PUBLIC_EDUCATION_STATIC=1`, `output: "export"`, `trailingSlash: true`, `images.unoptimized: true`. The runtime uses `frontend/lib/staticProvider.ts`: a read-only allowlist that fetches `/education-data/manifest.json` and hashed assets, checks bytes and SHA-256, and fails closed on any mismatch. No `/api` requests are made at runtime.
- **Workspace bundle:** 72 hashed assets, 4,905,116 bytes, largest 154,794 bytes (74 files including `manifest.json` and `size-report.json`), **120 build files**, 6,768,358 bytes, largest **408,549 bytes**, under the Freebuff limits of 9,512,842 bytes per asset and 20,000 files.
- Allowed routes: `/`, `/workspace/`, `/learn/`, `/anatomy/`, `/compare/`, `/404/`, `/404.html`. Twelve runtime/private routes are excluded from the build: `about`, `admin`, `api`, `datasets`, `docs`, `experiments`, `feedback`, `glossary`, `registry`, `robots.txt`, `sitemap.xml`, `validation`.
- Build report `public-demo/education-build-report.json`: `route_allowlist_check: "pass"`, `runtime_or_private_reference_scan: "pass"`. The source scan rejects hard-coded localhost/dev ports, owner API paths and owner-token headers (framework polyfill literals excluded). It is **not** a guarantee that every route-name string is absent from framework JS chunks: inactive strings such as `/feedback`, `/registry` or `/datasets` can remain in chunk code while those routes are absent (404) and no HTML link or rendered navigation points to them; browser runs verify private routes return 404 and collect no `/api` requests. Static metadata omits canonical/OG/JSON-LD URLs unless `--site-url` is supplied.
- **Clean-checkout export:** 72 hashed assets, about 4.89 MB (74 files including `manifest.json` and `size-report.json`), 3 cases, 2 models, 12 verified explanations (the byte total differs slightly between clean runs because the clean quick models are separately trained; both pass the same manifest checks).
- **Static provider failure lifecycle and guided-mode inertness:** rejected manifest/asset loads are evicted, so **Retry** refetches after network errors, missing files or corrupted hashes; failures are wrapped in `ApiError`. Direct Bun tests in `frontend/lib/staticProvider.test.ts` cover manifest/asset retry, writes/private/unexported routes, and hash-mismatch retry. A live 1366×768 browser check after rebuild confirmed the sidebar is `inert` (its search field cannot take focus) and that clicking **Retry** after an aborted slice asset issues a new request and recovers. The no-model tour target matches `view-preprocessed`, and the completion copy reports the actual number of skipped steps.

### 3. Guided tour (action-gated, finite-state)

- Steps follow the real workflow: **slice → plane → Model input/Processed → heatmap (skipped when unavailable) → quiz**. Steps are data-driven and appear only when the action applies; finishing requires answering the quiz correctly, not clicking “Next”.
- The tour is action-gated: controls outside the current step are inert only while the guided mode is active. A dynamic invitation appears at the appropriate point. Progress is stored under a versioned key with resume/restart support. Escape closes the tour; the Help panel remains permanent and offers **Replay walkthrough**, restarting from a clean tour state.
- The static build includes the tour; a clean browser confirmed the full path, early exit and resume, quiz completion and Help/Escape behaviour. The full-app build uses the same tour on the full synthetic run (including the second-plane mapping).

### 4. Simplified UX while keeping full-app features

- Homepage headline is exactly **“Explore a knee MRI, one slice at a time.”** with subline **“Move through a simulated scan, then see what an AI model sees.”** and the label **“Simulated scan · education only”**. A real synthetic slice preview responds to scrubbing; mobile places the preview and primary action before the headline.
- Workspace at **390×844** places the canvas top at **195 px** from the top (within the ≤200 px target), with image, slider and action visible; at **375×667** the canvas top is **233 px** with slider and actions visible; no viewport has horizontal overflow (scroll width equals viewport width). Tablet and 1366×768 layouts were checked, and 200% zoom on desktop produces no horizontal overflow.
- `/learn` shows one active exercise at a time with varied answer order; completion requires the correct answer. Anatomy search includes fingers; workspace pagination avoids a `limit=500` request.
- Full-app features preserved: research datasets/explorer, full-suite compare and reproducible comparison, disagreement activity, admin funnel, anatomy explorer, registry/docs/about pages, feedback and owner analytics. The static edition intentionally exposes only the educational read-only subset.

### 5. Owner analytics

- `/admin` unlocks with the owner token configured as `ORTHOSCOPE_OWNER_TOKEN` (enter it in `#owner-token` and press **Unlock**; the token is never written in this report, committed, or put in the static bundle). Owner API requests require `X-Owner-Token`; requests without a valid token return **403**.
- Owner analytics returns **7 funnel stages**, **18 activity keys** and **21 definition keys**. Anonymous, privacy-safe events exclude automated browsers; learn/tour events (`tour_started`, `tour_step_viewed`, `tour_completed`, `tour_exited`, etc.; see `docs/analytics.md`) are included in the documented activity keys.
- Persistence was checked across a backend restart: before and after restart the owner payload was identical (`page_views=219`, `distinct_sessions=24`, `events_total=529`, `downloads=0`, `feedback_count=0`; saved in `.run/owner_analytics_after.json`).
- The static educational build excludes `/admin`, `/feedback`, analytics writes and every other runtime route; it has no database.

### 6. Documentation and release artifacts

- Updated feature table: `docs/feature-status.md`.
- Pilot write-up: `docs/pilot-writeup.md` (0 human participants, 0 human results; automated findings only, no invented outcomes).
- Owner guide: `docs/owner-guide.md` (plain-English operation, `/admin` unlock, backups, privacy and what not to claim).
- Deployment and publication: `docs/deployment.md` (static build, Freebuff Sites limits, exact owner steps).
- Analytics reference: `docs/analytics.md`; API reference: `docs/API.md`.
- Updated source archive: `orthoscope-research-source.zip` (rebuilt from the final tree after this report; see **Clean extraction verification**).

## Commands run and observed results

| Check | Observed result | Evidence |
| --- | --- | --- |
| `.venv/bin/python -m pytest -ra` (working tree) | **113 passed**, 0 failed, 0 skipped (exit 0) | `.run/final_pytest.log` |
| `cd frontend && bun install --frozen-lockfile` | exit 0; lockfile unchanged | `.run/verify_release.log` |
| `cd frontend && bun test` | **53 passed**, 0 failed (50 existing + 3 `staticProvider` tests) | `bun test` run 2026-12-22 |
| `cd frontend && bun run typecheck` | exit 0 | `.run/verify_release.log` |
| `cd frontend && bun run build` | exit 0 | `.run/verify_release.log` |
| `.venv/bin/python scripts/verify_release.py --profile release --api http://127.0.0.1:8000 --json .run/verify_release.json` | **11 PASS, 0 FAIL, 1 SKIP** (`bun install` skipped where `node_modules` already exists) | `.run/verify_release.log`, `.run/verify_release.json` |
| `.venv/bin/python scripts/bootstrap_demo.py --profile quick` | exit 0; reused quick fixture and exp-0018/exp-0019; nothing overwritten | `.run/bootstrap_quick.log` |
| `.venv/bin/python scripts/build_static_education.py` | exit 0; 120 files / 6,768,358 bytes; route allowlist **pass**, runtime/private string scan **pass** (see scan scope above) | `public-demo/education-build-report.json` |
| Local Playwright static verification with API stopped (`verify_education_static.py`) | **119/119 checks passed**; only console signal is the intentionally aborted-asset test | `.run/static_verification.json`, `.run/static_verify.log` |
| Local Playwright full-app verification (`verify_full_app.py`) | **111/111 checks passed** | `.run/full_verification.json`, `.run/full_verify.log` |
| Owner analytics persistence + auth | restart-identical totals; 7 funnel / 18 activity / 21 definition keys; missing token 403 | `.run/owner_analytics_after.json` |
| Source ZIP clean extraction (`clean_verify.sh`) | 503 files extracted; no forbidden artifacts; quick bootstrap exit 0; clean pytest **105 passed, 8 expected quick-only skips** (113 collected, 0 failed, exit 0); clean exporter exit 0 (72 hashed assets / 74 files, about 4.89 MB, 12 verified explanations); clean API health 200 and capabilities consistent; `clean_failed=0` | `.run/clean_verify.log`, `.run/build_zip.log` |

Notes:
- The workspace `pytest` count includes the new `resolve_eval_transform` regression test. Clean quick-only checkout tests skip 8 full-suite-only cases by design (three in `tests/test_alignment.py` for quick/full-shape fixtures, four in `tests/test_api_artifacts.py`, one in `tests/test_release_rc.py`); all remaining clean tests pass (105 passed).
- Local headless browser checks were run with a sandboxed Playwright installation because the cloud preview browser returned 403 for the preview host; the static checks ran with the API on port 8000 stopped and a clean browser context.

## Screenshots and visual evidence

All screenshots are in `screenshots/`:

- **Static final (19 files):** `static-home-1366x768-light.png`, `static-home-1366x768-dark.png`, `static-home-390x844-light.png`, `static-home-zoom200-1366x768.png`, `static-workspace-1366x768-dark.png`, `static-workspace-375x667.png`, `static-workspace-390x844` views (`static-workspace-original-390x844.png`, `static-workspace-model-390x844.png`, `static-workspace-verified-heatmap-390x844.png`, `static-workspace-from-explore-390x844.png`), `static-workspace-tablet-768x1024.png`, `static-workspace-zoom200-1366x768.png`, tour states (`static-tour-step2-390x844.png`, `static-tour-quiz-390x844.png`, `static-tour-exited-resume-390x844.png`), `static-learn-1366x768.png`, `static-learn-390x844.png`, `static-anatomy-1366x768.png`, `static-compare-1366x768.png`.
- **Full app final (15 files):** `full-home-1366x768.png`, `full-home-390x844.png`, `full-workspace-1366x768.png`, `full-workspace-390x844.png`, `full-workspace-375x667.png`, `full-workspace-tablet.png`, `full-workspace-verified-overlay-1366x768.png`, `full-workspace-heatmap-mismatch-blocked-1366x768.png`, `full-tour-quiz-390x844.png`, `full-learn-1366x768.png`, `full-learn-390x844.png`, `full-compare-1366x768.png`, `full-compare-390x844.png`, `full-anatomy-1366x768.png`, `full-admin-1366x768.png`.
- **Before/after pairs:** `screenshots/before-public-home.png` / `screenshots/after-public-home.png`, and `screenshots/before-public-about.png` / `screenshots/after-public-about.png` (earlier baseline captures versus the revised public pages), alongside the static/full screenshots above.

Measured static workspace canvas top: **195 px** at 390×844 (scroll width 390), **233 px** at 375×667 (scroll width 375), 207 px at tablet 768×1024, 167 px at 1366×768; at 200% zoom the 683×384 viewport has no horizontal overflow (slider is below the fold).

## Clean extraction verification

`orthoscope-research-source.zip` was rebuilt from the final tree and extracted to a clean directory by `.run/clean_verify.sh`. The archive excludes generated runtime data (`.env`, `*.db`, `.run`, `node_modules`, `.venv`, `public-demo/experiments`, `public-demo/models`, `frontend/public/education-data`, `.static-route-backup`), and includes `public-demo/education/`, `public-demo/education-build/`, docs and screenshots. Results on the clean extraction:

- 503 files; forbidden-artifact scan `none`.
- `bootstrap_demo.py --profile quick`: exit 0; trained fresh `exp-0001` / `exp-0002` on the quick fixture.
- Clean pytest: **105 passed, 8 expected full-suite-only skips, 0 failed** (113 collected, exit 0).
- Clean exporter smoke: exit 0; 72 hashed assets / 74 files, about 4.89 MB, 3 cases, 2 models, 12 verified explanations.
- Clean static bundle present and valid: 72 hashed assets (74 files) / 4,905,116 bytes; 120 build files / 6,768,358 bytes; largest 408,549 bytes; route check pass; scan pass; forbidden paths absent.
- Clean API: health 200; `capabilities` reports `public_demo: true`, `viewable_studies: 224`, `explanations: True` with 45 entries, `lessons: 3`, matched quick comparison `exp-0001` vs `exp-0002`, quick dataset 54 cases, example case slices 200; 7 funnel / 18 activity / 21 definition keys; no authentic images and no radiographs advertised.
- `clean_done` / `clean_failed=0`.

## Exact Freebuff Sites publication steps (owner action — completed later; see Publication record)

Full details and limits are in `docs/deployment.md` §“Static educational edition and Freebuff Sites”. Summary:

1. **Approve publication and scope.** Publish only the read-only static educational edition. Do not upload `.env`, `data/`, `experiments/`, `models/`, `public-demo.previous/`, `orthoscope-research-source.zip`, or the repository root.
2. **Rebuild from the final tree:** `.venv/bin/python scripts/build_static_education.py` (add `--site-url https://<final-origin>` if the origin is known). Confirm `public-demo/education-build-report.json` shows route allowlist `pass` and runtime/private reference scan `pass`.
3. **Inspect the output:** verify `public-demo/education-build/index.html`, `workspace/index.html`, `learn/index.html`, `anatomy/index.html`, `compare/index.html`, `404.html` and `education-data/manifest.json` exist. Optionally serve locally with `python3 -m http.server 3000 --directory public-demo/education-build` and confirm no `/api` requests.
4. **Check secrets and private routes:** no `.env`, owner token or backend URL in the bundle. Confirm no `admin/`, `feedback/`, `api/`, `experiments/`, `datasets/`, `registry/`, `docs/`, `validation/` route or HTML link exists and private paths return 404. Inactive route-name strings can remain inside framework JS chunks; do not treat chunk strings alone as exposed routes.
5. **Open the Freebuff Sites panel** for this project and publish the **static output directory `public-demo/education-build`** (or upload that folder through the panel's plain static-folder/file option). Do **not** use a native Next target: Freebuff Sites' native Next target requires Next 16.4.1+, while this project uses Next 15.5.31. Do not deploy the repository root.
6. **Respect limits:** largest asset 408,549 bytes (limit 9,512,842) and 120 files (limit 20,000). Trim/split assets if a future build grows past a limit rather than bypassing validation.
7. **Publish only after reviewing the built directory.** Treat the site as unpublished until the panel reports success and you open the public URL yourself.
8. **If the panel assigns the public origin after first publish,** rerun `build_static_education.py --site-url https://<assigned-origin>` and republish so metadata uses the public URL. Never bake in `localhost` or a `pv-…freebuff.site` preview host.
9. **Post-publish smoke check:** open `/`, `/workspace/?tour=1`, `/learn/`, `/anatomy/`, `/compare/` and a missing path; confirm the static title, “Simulated scan · education only”, no sign-in/feedback/admin links, no `/api` requests and no console errors at 390×844 and 1366×768.
10. **Rollback:** use the Freebuff Sites panel to unpublish/delete or republish the previous `public-demo/education-build` copy kept outside the repository. The static edition has no server database or user data.

## Owner guide and analytics access

- Read `docs/owner-guide.md` before sharing.
- Locally or on the owner deployment, open **`/admin`**, enter the owner token (configured in the API environment as `ORTHOSCOPE_OWNER_TOKEN`) in the token field `#owner-token`, and select **Unlock**. No token value is included in this report or in any archive/build artifact.
- Feedback and analytics require the runtime API and database. The public static edition deliberately has neither.

## Limits and blockers

1. **Not published at the time of that pass; no live URL claimed then.** Publication and deployment were not performed in that pass. (Later, on 2026-12-22 after owner approval, only the default public build was published; see **Publication record** at the end.) The earlier cloud preview browser returned 403 for the preview host, so verification in that pass used local headless Playwright against the local static server and full stack.
2. **Docker is not installed in this sandbox.** Image build, compose run and container seeding remain unverified; Docker fallback is not required for the static Freebuff publication path.
3. **No real imaging data.** Everything uses synthetic phantoms/quick fixtures; real MRNet/MURA/FracAtlas data were not downloaded or reviewed. `authentic_images.cleared = 0`; no radiographs are advertised in the public demo. Quick-profile metrics are software checks only, not scientific or clinical evidence.
4. **No human pilot or external accessibility review.** `docs/pilot-writeup.md` records 0 human participants and 0 human results; `docs/feedback-log.md` human columns remain empty. No screen-reader, reduced-motion or full keyboard-only reviewer pass was run; automated checks covered layout, zoom and targeted tour/keyboard behaviours.
5. **Next version constraint.** Freebuff Sites' native Next target requires Next 16.4.1+, so publish the static export as a static folder; this pass did not upgrade Next. Build output currently has no `--site-url`, so canonical/OG/JSON-LD URLs are intentionally omitted until the owner supplies the final origin.
6. **Changes are uncommitted and not pushed.** GitHub CI has not run remotely; local checks are listed above.
7. **Cloud preview limitation.** Do not clear cloud preview cookies again; the local Playwright setup was used instead for final screenshots and assertions.

## Handoff checklist

- [ ] Owner reviews this report, `docs/feature-status.md`, `docs/pilot-writeup.md` and `docs/owner-guide.md`.
- [ ] Owner commits/pushes if desired (not done here).
- [ ] Owner approves publication, follows the Freebuff Sites steps above, records the public URL and reruns with `--site-url`.
- [ ] Treat the beta as education-only with the visible synthetic-data disclaimer; do not claim clinical performance or human validation.

---

## Addendum — Slice atlas owner preview (2026-12-22)

This addendum records the work done after the public-beta pass above. The earlier sections remain the record of that pass; where counts differ, this addendum supersedes them. **Nothing was published, deployed, uploaded or pushed during that addendum pass.** (The default public build was published later, after owner approval; see **Publication record** at the end.) The atlas is a separate private preview and is not part of the default public static build.

### Delivered

1. **Separate atlas data layer** — `atlas/manifest.json` (7 entries, all `preview_allowed: true`, `public_display: "private"`, `review.state: "unreviewed"`), `atlas/packs/*.gz` (uint8 display payloads, C order `(x*ny+y)*nz+z`), attribution files in `atlas/licenses/`, provenance notes in `atlas/README.md`, and `scripts/verify_atlas.py` (manifest/schema, path allowlist, shape/size/SHA-256/gzip checks, mapped-structure allowlist, public-output check). Counts: **2 CT volumes · 5 bone models · 1 simulated knee exercise (separate)**.
2. **Native `/atlas/` viewer** — reads the manifest, fetches only the selected pack, checks bytes and SHA-256 before decoding, clears stale panes, aborts stale requests, retries failures and caches the decoded volume in memory. CT views use fixed 8-bit display, RAS letters on the main view, axis 0/1/2 = sagittal/coronal/axial and an inverted vertical display; model views use categorical colours, the exact caption **“Bone model · cross-sections”**, End/Side/Top labels and no orientation or density claims. Main view + two linked views (stacked below the main image at 390 px), slider + 44 px buttons, keyboard, reset, guides, one optional “Try this” task, and a provenance disclosure. Deep links: `/atlas/?study=thorax|lumbar|index|middle|ring|little|foot`; invalid studies show a recoverable **“Example unavailable”** state and never a knee image.
3. **Atlas-enabled Home and metadata** — lead **“Explore anatomy, one slice at a time.”**, four tabs with real previews (**Chest & shoulders · CT**, **Lower spine & pelvis · CT**, **Finger · bone model**, **Knee · simulated MRI lesson**), knee tab reusing the synthetic preview and tour, updated footer/help/metadata/disclaimer. The default public static build keeps the earlier **“Explore a knee MRI, one slice at a time.”** hero.
4. **Anatomy Explorer integration** — **“Has a view (17)”** beside search; viewable cases listed before research data with **CT slices**, **Bone model**, **Simulated MRI** and **Reference only** labels; counts behind **Research details**; direct atlas links; fixed `finger` ranking (Finger phalanges, not Knee/Ulna), region-first filtering, explicit selection retained only while it matches, no-match clearing, map markers clearing conflicting filters, default Knee joint only initial, `thumb` kept reference-only, foot not mapped to ankle, and URL/Back/reload persistence.
5. **Owner-preview static build switch** — `scripts/build_static_education.py --atlas-preview` (off by default) builds to `public-demo/atlas-preview-build/` with its own report, stages only verified preview files into `frontend/public/atlas-data/`, and removes them in `finally`. In the default build the compile-time atlas switch folds to off, atlas-only libraries are replaced by public stubs (`frontend/lib/atlas.public-stub.cjs`, `frontend/lib/anatomyViews.public.ts`), `/atlas/` and `/atlas-data/` are absent, and `verify_atlas.py --check-public` rejects atlas routes, data files, HTML atlas links/keywords/copy, atlas data paths/labels/copy in JavaScript, pack copies by SHA-256 and embedded manifest pack/source checksums. Public HTML and JavaScript ship no atlas library or copy; only unrelated body-map wording (“anatomical atlas”) and a plain property identifier remain.
6. **Anatomy exporter enrichment** — static anatomy data now attaches the synthetic knee example cases to `knee_joint`, `ligaments` and `menisci` (`research_imaging` coverage with a synthetic-fixture summary; `stats.with_research_imaging = 3`), so static Anatomy also shows the **Simulated MRI** examples.
7. **Analytics** — new `atlas` surface. In the full app, `image_rendered` is sent after the atlas slice is drawn; one slice-change event is sent after the first successful slice change; no study id or search term is sent. The static preview sends no analytics requests and its provenance panel states that analytics is off.
8. **Documentation** — new `docs/atlas.md`; updated `docs/feature-status.md`, `docs/deployment.md`, `README.md`; candidate research in `configs/atlas_candidates.json`; repository ignore rules exclude `public-demo/atlas-preview-build/`, its report, `frontend/public/atlas-data/` and the new build output is excluded from the source ZIP.

9. **Post-audit hardening (single audit pass)** — after the first complete run, one audit reviewed the built outputs and source. Fixed findings were re-tested:
   - Default public bundle: conditional metadata keywords; dead-code folding of the Home hero, anatomy page and Learn note; public stubs for atlas-only libraries; strict `--check-public` scan of HTML and JavaScript for atlas copy, labels, keywords and data paths. Public HTML has no atlas links or keywords, and public JS has no atlas library, data path or label strings.
   - Atlas keyboard handler now ignores interactive targets (links, buttons, inputs including the slider, summaries, editable fields). With focus on **Reset view**, End/Home leave the slice unchanged; canvas focus still moves slices. Anatomy URL sync waits for the initial URL parse, so `/anatomy/?q=wrist` keeps `q=wrist` in the first write and never flashes the knee default. Provenance limitations now list real per-kind limits instead of repeating the mapping note.
   - Docker: `docker-compose.yml` mounts `./atlas:/atlas:ro` into the frontend service with `ATLAS_DIR=/atlas`, and the asset route honours `ATLAS_DIR` with `../atlas` / `./atlas` fallbacks. Docker is unavailable here, so this is checked by inspection only.
   - Preview helper: `scripts/serve_static.py` (shipped) replaces the untracked local helper in the preview steps and serves `.gz` as `application/octet-stream` with no `Content-Encoding`.
   - Drift: unit-test probe of a nonexistent parser moved to real assertions; docs byte totals and clean-export wording aligned with observed values.

### Observed results (working tree, 2026-12-22)

| Check | Result | Evidence |
| --- | --- | --- |
| Kit `node test-links.mjs` with `configs/anatomy.json` | Pass: 54 structures | `.run/atlas-attachment/` run |
| Kit `check.py` (local Chromium) | Pass: study links, missing example, rapid switching, corrupt pack | `.run/atlas-attachment/` run |
| `scripts/verify_atlas.py --check` | Pass: 7 entries, 2 CT + 5 models, preview 7, public approved `[]`, 4,494,351 pack bytes | verifier output |
| `.venv/bin/python -m pytest` | **122 passed**, 0 failed (includes 9 new `tests/test_atlas.py` checks) | `.run/pytest_atlas.log` |
| `cd frontend && bun test` | **74 passed, 0 failed** | includes `atlas.test.ts` and `atlasLinks.test.ts` |
| `cd frontend && bun run typecheck` | exit 0 | run after final code edits |
| `cd frontend && bun run build` | exit 0 | full app rebuilt and restarted |
| `scripts/build_static_education.py --skip-export --site-url https://orthoscope-education-y65uyy.freebuff.site` (default) | exit 0; 120 files, 6,829,316 bytes, largest 408,549 bytes; atlas disabled, 0 atlas routes/assets; no Slice atlas route, data, viewer or link in HTML/JS; `--check-public` pass; canonical/OG/JSON-LD use the public origin | `public-demo/education-build-report.json` |
| `scripts/build_static_education.py --skip-export --atlas-preview …` | exit 0; 136 files, 11,432,664 bytes, largest `atlas-data/packs/thorax.gz` 3,749,646 bytes; 7 entries, 2 CT + 5 models; staging cleaned | `public-demo/atlas-preview-build-report.json` |
| `scripts/verify_atlas_preview.py` (this integration) | **201/201 checks passed** across default static, preview static and full app at 1440×950 and 390×844, including analytics and failure/retry cases | `.run/atlas_verify_report.json`, `.run/atlas_verify.log` |
| Existing static education suite, API stopped | **119/119 checks passed** (re-ran **119/119** on the `--site-url` rebuild) | `.run/static_verification.json`, `.run/static_verify_atlas.log`, `.run/static_verify_site_url.log` |
| Existing full-app suite | **112/112 checks passed** | `.run/full_verification.json`, `.run/full_verify_atlas.log` |
| Scrub profile (24 rapid steps, 112-slice axial series) | avg **16.0 ms**, max **19.2 ms**, 0/24 over 50 ms; one pack fetch | `.run/atlas_verify_report.json` |
| Source ZIP clean extraction (`clean_verify.sh`) | **exit 0**; 554 files, forbidden `none`, quick bootstrap exit 0, clean pytest **114 passed, 8 expected skips** (122 collected), default static build atlas-free with no atlas copy, atlas guard and `--check-public` pass, clean export 72 files / about 4.89 MB, `clean_failed=0` | `.run/clean_verify.log`, `.run/build_zip.log` |

Screenshots added: `screenshots/atlas-static-home-shoulders.png`, `atlas-static-home-lumbar.png`, `atlas-static-home-knee.png`, `atlas-static-lower-spine-axial.png`, `atlas-static-finger-index-end.png`, `atlas-static-foot.png`, `atlas-static-missing-study.png`, `atlas-static-corrupt-pack.png`, `atlas-static-anatomy-knee.png`, `atlas-static-anatomy-reference-only.png`, `atlas-static-mobile-home.png`, `atlas-static-mobile-atlas.png`, `atlas-static-mobile-atlas-finger.png`, `atlas-static-mobile-anatomy.png`, `atlas-full-home.png`.

### Clean extraction addendum

`orthoscope-research-source.zip` was rebuilt from the final tree without generated atlas preview output (`public-demo/atlas-preview-build/`, its report, `frontend/public/atlas-data/`) and with `atlas/`, `configs/atlas_candidates.json`, `docs/atlas.md` and the new tests included. `.run/clean_verify.sh` extracted it to `/tmp/ortho-clean/orthoscope-research` and passed (`clean_failed=0`, log in `.run/clean_verify.log`):

- **554 files extracted**; forbidden-artifact scan `none` (no `.run`, `.wrangler`, databases, models, atlas preview build or `frontend/public/atlas-data`).
- `bootstrap_demo.py --profile quick`: exit 0; trained fresh quick `exp-0001` / `exp-0002`.
- Clean pytest: **114 passed, 8 expected quick-only skips, 0 failed** (122 collected, exit 0). The 8 skips are 3 in `tests/test_alignment.py`, 4 in `tests/test_api_artifacts.py` and 1 in `tests/test_release_rc.py`, which need full-suite artifacts absent from this checkout.
- Static artifacts present and valid: export 72 files / 4,906,124 bytes (3 cases, 2 models, 12 verified explanations); default build 120 files / 6,829,316 bytes, largest 408,549 bytes, route check `pass`, scan `pass`; `static_paths_ok=True forbidden_absent=True atlas_public_absent=True` (no `atlas` or `atlas-data` route/folder in the default build, no staging directory).
- Atlas guard in clean extraction: `verify_atlas.py --check` exit 0 (`status: ok`); `verify_atlas.py --check-public public-demo/education-build` exit 0 (`private_pack_bytes: absent`).
- Clean exporter smoke: exit 0; 72 files, about 4.89 MB, 3 cases, 2 models, 12 verified explanations (exact bytes vary slightly per clean run because the clean quick models are newly trained).
- Clean API: health 200; `capabilities` reports `public_demo: true`, `viewable_studies: 224`, 45 explanations, 3 lessons, matched quick comparison `exp-0001` vs `exp-0002`, 54 quick cases, no authentic images and no radiographs; 7 funnel / 18 activity / 21 definition keys.
- `clean_done` / `clean_failed=0`.

### Research candidates, missing data and blocked permissions

No new source packs were imported. Seven candidates are documented in `configs/atlas_candidates.json`:

| Candidate | Terms / permission state | Blocker |
| --- | --- | --- |
| KU Leuven cadaveric wrist CT (`10.48804/DWF4RG`) | CC BY-SA 4.0 (DataCite metadata) | ~186.7 GB via Globus/file selection; wrist only, not whole fingers; cadaveric reader review needed. Not downloaded. |
| USC Hand MRI | CC BY 4.0 (project page) | Download size/format not reviewed; 4 subjects; not downloaded. |
| Figshare elbow CT (`10.6084/m9.figshare.28245599`) | Article states CC BY 4.0; Figshare API record had no licence field | ~15.1 GB; record-level licence must be confirmed; radius head not guaranteed. Not downloaded. |
| TotalSegmentator Zenodo CT (`10.5281/zenodo.6802613`) | CC BY 4.0 (DataCite rights) | Very large; per-file structure coverage unverified; repository code licence does not settle GitHub reference CT files. Not downloaded. |
| TotalSegmentator Zenodo MR (`10.5281/zenodo.11367004`) | CC BY 4.0 (DataCite rights) | Not downloaded; do not claim knee or shoulder coverage before review. |
| Stanford MURA | Stanford University Dataset Research Use Agreement; request on Redivis | 2D radiographs only; must not be shown as adjacent slices or reformats; needs a separate viewer type and approval. Not requested. |
| RSNA 2022 Cervical Spine Fracture CT | Kaggle competition rules; redistribution/teaching display terms unclear | No account or terms accepted; pathology-rich data; not downloaded. |

- **Rights for current entries:** all 7 preview entries stay `private` and `unreviewed`. Chest/lumbar CT: the TotalSegmentator repository is Apache-2.0, but a code licence alone does not establish permission to redistribute patient-derived images; treat as unresolved. Finger models: CC BY-SA 4.0 derivatives from OpenHands, attribution and change notices kept. Foot model: from PyVista `Data/fsu/footbones.ply`; file-level terms of the original mesh not confirmed. Public display: **blocked on rights and qualified-reader review**.
- **Missing:** real hand/finger and foot/ankle scans, wrist, elbow, head/neck/cervical spine, dedicated shoulder, hip/femur beyond the two reference volumes, real knee MRI, and a separate 2D radiograph viewer.
- **Environment limits:** no Docker in the sandbox; the cloud preview browser returned 403 for the preview host, so local headless Playwright was used; no publication or deploy.

### Not done / next owner actions

- Do not publish the atlas preview. All entries remain private and unreviewed.
- Decide whether to pursue the USC hand MRI and KU Leuven wrist CT candidates (licence review, download plan, reader review) before any new import.
- Review `docs/atlas.md` and this addendum; commit/push if desired (not done here).

---

## Publication record (2026-12-22, after owner approval)

The owner approved publishing **only the default public build** (`public-demo/education-build`, without the atlas) through Freebuff Sites. It is published and live:

- **Public URL:** https://orthoscope-education-y65uyy.freebuff.site
- **Preview URL:** https://orthoscope-education-y65uyy-preview.freebuff.site
- **Site:** OrthoScope Education · site ID `6f5d2f5e-3a0f-4c4e-9d0b-2a7c9e1b3c4d`
- **Deployment files:** root `deploy.json`, `scripts/sites/orthoscope-static-worker.mjs` and shipped local test config `scripts/sites/wrangler.jsonc`; assets directory `public-demo/education-build` (120 files, 6,829,316 bytes, rebuilt with `--site-url https://orthoscope-education-y65uyy.freebuff.site`).
- **Tested locally first:** `wrangler dev` (workerd) using shipped `scripts/sites/wrangler.jsonc` and the same `env.ASSETS` binding served `/`, `/workspace/`, `/learn/`, `/anatomy/`, `/compare/`, `/education-data/manifest.json` with 200, redirected `/workspace`, kept raw 404 for missing `/_next/` and `/education-data/` files, and returned 404 (static 404 page) for `/atlas/`, `/atlas-data/manifest.json`, `/admin/`, `/api/health` and unknown paths. The default static browser suite passed **119/119** on the rebuilt assets; browser checks showed no `/api` requests or failed assets.
- **Deployed:** preview and production deploys both succeeded; `sites inspect` reported `published: true` for both environments. The live production URL was checked with HTTP and headless Chromium: all public pages load with canonical, Open Graph URL and JSON-LD metadata for the production origin; the workspace canvas and tour work; the Learn exercise and matched quick comparison render; Anatomy `?q=finger` selects Finger phalanges; `/atlas/`, `/atlas-data/manifest.json`, `/admin/`, `/feedback/` and unknown paths return 404; missing `/_next/` and `/education-data/` files stay raw 404; public pages have no Slice atlas links, route, viewer or data bundle (the word “atlas” appears only in generic non-atlas copy/compatibility fields such as “not an anatomical atlas”, `"atlas": []` and `dataset_id: "fracatlas"`); the 390×844 home has no horizontal overflow. Home title is “OrthoScope — Musculoskeletal imaging research and education”.
- **What is not published:** the atlas owner preview (`public-demo/atlas-preview-build`) is not uploaded or published. All atlas entries remain `private`/`unreviewed`; the live site has no `/atlas/` route, Slice atlas data/pack, viewer, link or atlas JavaScript bundle. Search metadata is minimal: `/sitemap.xml` is not exported and app-level `/robots.txt` is not served.
- **Limits:** no secrets or `.env` were uploaded; the site has static assets only (no bindings besides assets). Compliance review, human pilot and real-data permissions remain open. The source ZIP now includes `deploy.json`, `scripts/sites/orthoscope-static-worker.mjs` and `scripts/sites/wrangler.jsonc`, and excludes `.wrangler`.

## Publication record (2026-12-23, after owner approval)

The owner approved publishing the improvement-cycle build. Only the default static education edition was deployed, preview first and then production, using root `deploy.json`.

- **Public URL:** https://orthoscope-education-y65uyy.freebuff.site · **Preview URL:** https://orthoscope-education-y65uyy-preview.freebuff.site
- **Build:** `build_id` `25a321e89c8d`, `built_at` `2026-12-23T04:35:43Z`; 135 files, 7,323,789 bytes; 9 HTML routes plus `sitemap.xml`, `robots.txt`, `version.json` and `og.png`. 12 lessons; `/about/` and `/feedback/` added; 1 viewable simulated knee region (knee, simulated MRI); 3 synthetic MRI exams; 0 real images.
- **Deployed:** preview deploy succeeded 2026-12-23T20:26:00Z; production deploy succeeded 2026-12-23T20:27:44Z; `sites inspect` reported `published: true` for both. The Worker has no bindings besides static assets. No secret, database or source archive was uploaded.
- **Live checks after propagation:** `version.json` matched `25a321e89c8d`; `uptime_check.py --expect-build 25a321e89c8d` OK (13/13); `check_links.py --base-url` PASS (9 HTML files, 361 internal links, 7 sitemap URLs; 19 live URLs); public pages 200 with CSP; `/admin/`, `/atlas/`, `/api/health`, `/atlas-data/manifest.json` and unknown paths 404 with `no-store`. Chromium smoke checked home, workspace (synthetic knee canvas), learn (12 lessons), anatomy (54 structures, 3 of 54 viewable), compare, about (creator Cole Kim, AI-assisted disclosure) and feedback; no `/api` requests on public pages. The host-injected Cloudflare Insights beacon is blocked by the strict CSP (console CSP error only; no page failure).
- **Not published:** the atlas owner preview, `/admin`, `/api/*` and the full app; no public analytics collection or stored feedback inbox (feedback offers a copy fallback in this build; email only when a contact address is configured).
- **Evidence:** `.run/pre_deploy_links.log`, `.run/preview_deploy_uptime.log`, `.run/prod_deploy_uptime.log`, `.run/prod_deploy_links.log`; full details in `docs/deployment.md`.
