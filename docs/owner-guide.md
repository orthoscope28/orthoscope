# Owner guide (one page, plain English)

> **See [analytics-access.md](analytics-access.md)** for the December 2026 owner-token steps, date filters, CSV exports and what is/is not active on the public static site. The public project email is `orthoscope28@gmail.com` (shown on `/about/` and in the `/feedback/` mail-app fallback). **Option A** (host the full app for stored feedback and visitor counts) was chosen by the owner but is not hosted yet; see [option-a-host-app.md](option-a-host-app.md).


*For research and educational purposes only. This experimental platform is not intended for medical diagnosis, clinical decision-making, or treatment recommendations.*

## What the site is

OrthoScope is a public research and education website about musculoskeletal imaging and medical imaging AI. The Imaging Workspace uses **computer-generated synthetic knee MRI** exams and results computed from runs on those images. A separate Reference images page shows public normal-anatomy X-ray, CT and MRI examples from Wikimedia Commons; they are not DICOM, have no measurements and no model output, and are not medically reviewed by OrthoScope. The site does not show private patient scans, does not give diagnoses and cannot tell a person whether they have an injury.

## Two editions you can share

| Edition | What it includes | Needs a server? | Best for |
| --- | --- | --- | --- |
| **Static educational edition** (`public-demo/education-build/`) | 3 synthetic quick-profile cases, 2 quick models, 12 verified explanations, 12 lessons, 19 public normal-anatomy reference selections (17 single images + 2 CT stacks), `/search/`, `/educators/`, About and Feedback pages (feedback uses a copy fallback; email only when a contact address is configured; no stored inbox), 1 matched comparison, the guided walkthrough, exact model-slice captions, public `/review/` medical-review packet and register, and fail-closed heatmap checks. No accounts, analytics writes, admin, registry, datasets or runtime API. | **No** — plain files on any static host (Freebuff Sites path). | A safe public link with minimal moving parts. |
| **Full local demo** (API + web) | 17 synthetic runs, 170 synthetic studies, 12 lessons, full model comparison, stored feedback, owner `/admin` analytics. | Yes — FastAPI on port 8000 + Next server on port 3000. | Owner review and the full experience. |

Both editions label the model-exercise images as simulated synthetic scans and keep the research/education disclaimer; public reference images are labelled normal anatomy, not DICOM, no measurements, no model output and not medically reviewed. Build the static edition with `.venv/bin/python scripts/build_static_education.py`; details, limits and exact Freebuff Sites steps are in `docs/deployment.md`. The live site https://orthoscope-education-y65uyy.freebuff.site serves release 1.0.0 build `43222fd5824d` (250 files, 11,726,338 bytes), deployed after owner approval on 2026-12-24 (preview 00:46:15Z, production 00:47:21Z). The previous build `8b86287d5f97` is saved as a verified rollback copy (`backups/rollback-8b86287d5f97.tar.gz`). Public analytics and stored feedback remain full-app only; the host-injected Cloudflare beacon is blocked by CSP. See [release-1.0-report.md](release-1.0-report.md) and [release-1.0-owner-checklist.md](release-1.0-owner-checklist.md).

## How a scan reaches the model

1. **Data.** A research dataset (or, in the public demo, the synthetic fixture) is stored on disk in a fixed folder layout. Each examination has up to three image planes (axial, coronal, sagittal), each plane is a stack of slices, and each examination has labels: `abnormal`, `acl`, `meniscus`.
2. **Preparation.** Each slice is loaded, intensity-normalised with the 0.5–99.5 percentile range, resized (for example to 80×80), and each plane is cut to at most 9 evenly spaced slices. The same steps run for training and for the workspace's "preprocessed" view.
3. **Encoder.** A small 2D image model reads each slice and turns it into a list of numbers (a feature vector).
4. **Pooling.** The slice vectors for a plane are combined into one vector. Mean pooling averages them. Gated attention learns a weight for each slice and takes a weighted sum. The three plane vectors are then combined (usually by a masked mean).
5. **Scores.** A small final network outputs three numbers between 0 and 1. They are turned into yes/no predictions with a threshold chosen on the validation split. They are stored, plotted and compared. No metric is typed by hand.

## Why pooling matters

An examination has many slices, and most of them show normal tissue. Mean pooling lets every slice count the same. Attention pooling tries to put more weight on slices that matter for the label. The research question is: **with the same encoder, data, seed and training budget, does attention pooling classify examinations better than mean pooling?** That is what the matched comparison on `/compare` checks. On the synthetic fixture the differences are small and the intervals are wide, so the honest answer is "not established". Real evidence needs real data with permission, more seeds and external validation.

## What a heatmap can and cannot tell you

Grad-CAM heatmaps and slice-influence weights show where the model's score is sensitive in the image it was given (the preprocessed slice). They are **not** a proven injury location. They do not prove the model found a real tear, and they do not show anatomy at full resolution. The workspace labels them "model sensitivity", and the overlay is aligned to the preprocessed slices that the model actually saw.

## How visitors are counted

- Each browser tab gets a random anonymous id in `sessionStorage`. No cookies, no accounts, no third-party trackers.
- A **page view** is one event. A **session** is one browser tab, not a person. An **engaged session** marks real interaction or 30 s of active time or 4+ events. **Active sessions (5 min)** are sessions with any event in the last five minutes.
- The server does not store IP addresses. Behind the bundled web proxy, the forwarded visitor address is used only in memory for rate limits.
- Automated browsers (`navigator.webdriver`) are never counted. Any visitor can switch counting off on `/about` ("Do not count my visits"). The owner console has the same switch ("Exclude my visits").
- Do not call sessions "visitors", "people", "doctors" or "researchers". Small counts may be the owner.
- The owner analytics response has **7 funnel stages** (`demo_opened`, `first_image_rendered`, `first_slice_changed`, `exercise_completed`, `verified_overlay_viewed`, `comparison_opened`, `tour_completed`) and **18 feature-activity counters** (including guided-tour start/complete/exit and step performed/skipped). Automated browser checks (including the engineering Playwright suites) are excluded from these counts by design, so automated tests are not evidence of visitors or pilot participants.
- The static educational edition has **no analytics writes and no feedback form**. Use the full local demo, or an owner-approved feedback channel, for a pilot.

## Using the owner console (`/admin`)

1. Pick a long random token (for example `openssl rand -hex 32`) and set it on the **API server** as `ORTHOSCOPE_OWNER_TOKEN` (this workspace keeps it in the gitignored `.env`; production uses the host's secret/environment settings). Never commit it, paste it into a chat, or put it in the static site. If it is not set, every owner API route answers 403 `owner_token_not_configured` and `/admin` cannot unlock.
2. Open `/admin` in the full demo, paste the token and press **Unlock**. A missing or wrong token is refused with 403 (`owner_access_required`); there is no localhost bypass. The token stays only in that browser tab's `sessionStorage`.
3. Check **Usage analytics**: totals, daily/weekly/monthly trends, active sessions in the last 5 minutes, engaged sessions, the **7-stage visitor funnel** with session counts and share of sessions, **feature activity**, definitions, top pages/regions/datasets/campaigns, downloads and feedback by category. Use **Exclude my visits** so your own visits are not counted; the tab refreshes every 60 s while open.
4. Check **Feedback inbox**: read entries, change status (`received`, `under_review`, `implemented`, `declined`), export CSV or JSON. Never publish a reviewer's words without permission; leave `docs/feedback-log.md` human columns empty until real reviewers take part.
5. Expected local state is not public evidence: in this workspace the SQLite analytics store held local engineering activity (219 page views, 24 tab sessions, 529 events, 0 downloads, 0 feedback at the persistence check). Those figures persisted unchanged across a backend restart. They are not pilot participants.

## Privacy, backups and deletion

- The database is one SQLite file: `data/orthoscope.db` by default (`ORTHOSCOPE_DB_PATH` overrides it). It holds anonymous usage events and private feedback. It is never committed to Git.
- **Backup:** stop the API, copy the file, or run `sqlite3 data/orthoscope.db ".backup 'backup.db'"`. Keep backups private.
- **Delete one feedback entry:** back up first, then delete the row with that id (`DELETE FROM feedback WHERE id = ?;`). If a reviewer asks for deletion, do it and record the date privately.
- **Delete old analytics:** events have `created_at`; delete rows older than your retention window (`DELETE FROM usage_events WHERE created_at < ?;`). Keep the window short; monthly aggregates are already stored in exports.
- **Restore:** stop the API, put the backup file in place as `data/orthoscope.db`, start the API. Migrations are additive and run automatically.
- On hosts with an ephemeral disk, analytics and feedback are lost on redeploy unless `/app/data` is on a persistent volume.
- The **static educational edition** has no database or analytics to back up. To change it, rebuild and republish the static folder (see `docs/deployment.md`).

## What was AI-assisted

AI coding assistants helped write code, tests, documentation and labels for this project. AI did not generate or label any data, did not compute or edit any result, and did not provide clinical content. Every metric comes from stored runs. The people who deploy an instance remain responsible for checking it. Details: `docs/ai-disclosure.md`.

## What you still must verify

- That **you** are allowed to publish the site and any data on it (dataset agreements are yours to accept; never upload restricted data to a public host). No publication is approved by this report.
- That the owner token is strong, secret and set only on the server; that `/admin` asks for it and refuses a missing/wrong token. Never put the token in `.env.example`, a commit, documentation, chat or the static bundle.
- That the Docker image builds and the demo bundle seeds correctly on your host (not verified in the sandbox; run `python scripts/prepare_public_demo.py`, then `docker compose up --build`).
- That analytics, opt-out, feedback and exports work on the live host; check the console has no errors. The static edition does not include those features.
- That the claims match the evidence: synthetic-only, no clinical claim, no external validation, no fairness analysis.
- That you have read the About page, `/validation`, model cards, `docs/feature-status.md`, `docs/pilot-writeup.md` and `RELEASE_CHECKLIST.md` yourself.
- That real reviewer feedback is collected and recorded honestly, with no invented reviews. The current pilot write-up records **0 human participants**.
- Before publishing the static edition: follow the exact Freebuff Sites steps in `docs/deployment.md` (upload only `public-demo/education-build`, set `--site-url` once the public origin is known, check limits and smoke-test the live URL yourself).

## One-minute commands

```bash
python scripts/bootstrap_demo.py --profile quick   # synthetic fixture + 2 small real runs (CPU, idempotent)
python scripts/verify_release.py --profile release # compile, pytest, frontend tests/typecheck/build
python scripts/prepare_public_demo.py              # verified synthetic-only demo bundle for containers
ORTHOSCOPE_OWNER_TOKEN="$(openssl rand -hex 32)" uvicorn backend.main:app --port 8000   # full demo API
cd frontend && BACKEND_URL=http://127.0.0.1:8000 bun run start                         # full demo web

# Static educational edition (no API at runtime):
.venv/bin/python scripts/build_static_education.py
python3 -m http.server 3000 --directory public-demo/education-build   # local preview only
```
