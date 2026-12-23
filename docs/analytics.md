# Analytics: definitions, privacy and owner console

> **See also [analytics-access.md](analytics-access.md)** for the December 2026 owner access steps, public static limitations, new v3 metrics, five-stage funnel, retention and verification evidence. Some field counts below describe the earlier v2 payload; the v3 owner payload adds the 20 stat cards, five-stage funnel, date presets/custom range, feedback summary and error reporting.


OrthoScope Research counts anonymous usage so the maintainer can see whether people find the platform useful. The analytics are first-party, small and documented here so that anyone can check what is measured.

The data is stored in SQLite (`data/orthoscope.db`, table `usage_events`). It survives server restarts. It is gitignored.

## What is collected

Each event is one row with these fields:

| Field | Source | Notes |
| --- | --- | --- |
| `event` | allow-listed name | See table below |
| `surface` | allow-listed page name | `overview`, `anatomy`, `workspace`, `datasets`, `registry`, `experiments`, `compare`, `validation`, `docs`, `glossary`, `feedback`, `about`, `download`, `admin`, `learn`, `atlas` |
| `meta` | optional flat object | At most 8 keys; strings cut to 200 characters |
| `session_id` | random id in `sessionStorage` | Anonymous browser-tab estimate. Cleared when the tab closes |
| `event_id` | random id per event | Server-side deduplication: a repeated `event_id` is ignored |
| `path` | page path | Query string and fragment are stripped before storage, so tokens in links are never stored |
| `region`, `dataset_id`, `campaign` | optional context | For example the anatomy region or dataset being viewed, or a voluntarily supplied campaign label (`?ref=…`) |
| `engaged` | boolean | Set by the client when the visit shows real interaction |
| `duration_ms` | milliseconds, 0 – 86,400,000 | Optional measured time |
| `created_at` | server UTC time | ISO-8601 |

### Event names

**Atlas preview events:** the Slice atlas uses `surface: "atlas"`. `image_rendered` is sent after the atlas slice is painted; one `view_changed` is sent after the first successful slice change, not on later slice, plane or crosshair changes. Payloads carry `kind` (`ct` or `mesh`) and `surface_detail: "atlas_viewer"`; they never include a study id, search term or image content. The static preview build sends no analytics requests.

`page_view`, `docs_view`, `workspace_interaction`, `demo_interaction`, `download`, `anatomy_view`, `dataset_view`, `model_view`, `feedback_submit`, `demo_step`, `demo_completed`, `experiment_view`, `glossary_view`, `image_rendered`, `view_changed`, `exercise_answered`, `lesson_viewed`, `lesson_completed`, `overlay_rendered`, `comparison_viewed`, `first_image_rendered`, `first_slice_changed`, `exercise_completed`, `verified_overlay_viewed`, `comparison_opened`, `tour_started`, `step_performed`, `step_skipped`, `tour_exited`, `tour_completed`.

Something not on the list is refused with `422 request_validation_error`.

- `image_rendered` — a slice canvas drew image pixels (once per case/plane/view).
- `view_changed` — the visitor changed the slice, plane or raw/preprocessed view (at most once per browser tab/session).
- `overlay_rendered` — a stored Grad-CAM overlay was decoded and drawn for a case, label, plane and model.
- `exercise_answered` — a lesson answer was checked. The answer choice and correctness are **not** collected: metadata keys such as `correct`, `answer`, `answer_id`, `case_id`, `exam_id`, `query`, `token` and `email` are stripped server-side before storage.
- `lesson_viewed`, `lesson_completed` — a lesson was opened, and later finished with all required interactions and a correct answer.
- `comparison_viewed` — a comparison result rendered for a distinct set of runs and split; `comparison_opened` marks opening the comparison view.
- `first_image_rendered`, `first_slice_changed`, `exercise_completed`, `verified_overlay_viewed`, `comparison_opened` — first-use funnel events (first image paint, first intentional slice change, first correctly completed lesson exercise, first verified heatmap view, comparison view opened).
- `tour_started`, `tour_completed`, `tour_exited`, `step_performed`, `step_skipped` — versioned hands-on guided-tour events. Only metadata such as tour version, step id, reason and step count is sent; no case ids, answer text, paths or free text. A skipped step is recorded separately and never counts as performed. Legacy `demo_step` / `demo_completed` rows are kept for history and are **not** combined with `tour_completed`.

### What is never collected or stored

- No IP addresses. The server sees the connection address (and, behind the bundled web proxy, the visitor address the proxy forwards in `X-Forwarded-For`) only to answer the request and count rate limits. Neither is written to the database or logs. Rate limiting uses an in-memory salted hash that is never stored and is lost on restart.
- No cookies, browser fingerprints, device identifiers, names, email addresses or accounts.
- No patient information. Feedback asks users not to enter it.
- No third-party analytics scripts.

## Definitions

Counts of different things are kept separate. A page view is not a visitor, and a session is not a person.

| Metric | Definition |
| --- | --- |
| **Page view** | One `page_view` event. A reload counts again. |
| **Session** (`distinct_sessions`) | The number of distinct non-null `session_id` values in the selected date range. One browser tab gets one random id in `sessionStorage`. It is an anonymous browser-tab estimate, **not** a verified unique person. |
| **Engaged session** | A session that set `engaged: true`, **or** recorded at least 30,000 ms of `duration_ms`, **or** sent at least 4 events. A quick bounce is not engaged. |
| **Active sessions (last 5 minutes)** | Distinct `session_id` values with any event in the last 5 minutes, at the time of the request. This is a live estimate, not limited to the selected date range. |
| **Demo sessions completed** | Sessions that sent a `demo_completed` event. |
| **Downloads** | `download` events. |
| **Feedback count** | Feedback rows created in the range. |
| **Top pages** | `page_view` counts grouped by `path`. |
| **Top regions** | Events carrying `region`, grouped by region. Shows which anatomical regions visitors explore. |
| **Top datasets** | Events carrying `dataset_id`, grouped by dataset. |
| **Campaign referrals** | Events carrying `campaign`, grouped by value. Only present when a visitor arrives with a campaign parameter or supplies one voluntarily. |
| **Daily / weekly / monthly** | Page views and distinct sessions per UTC day, ISO week (week starts Monday) and month. |
| **Visitor funnel stages** | Distinct sessions with at least one stage event in the range, in seven stages: *opened the demo* (`page_view` with `surface` `overview`/`workspace` or `path` `/`/`/workspace`); *first image rendered* (`first_image_rendered` or legacy `image_rendered`); *first intentional slice change* (`first_slice_changed` or legacy `view_changed`); *completed a lesson exercise* (`exercise_completed` or legacy `lesson_completed`); *viewed a verified overlay* (`verified_overlay_viewed` or legacy `overlay_rendered`); *opened the model comparison* (`comparison_opened` or legacy `comparison_viewed`); *completed the hands-on guided tour* (`tour_completed`). `share_of_sessions` is stage sessions ÷ sessions in range. Stages are not required to happen in order (for example a visitor can start on `/learn`); a later stage can exceed an earlier one. |
| **Feature activity** | Accepted event counts in range for 18 keys: images rendered, view changes, overlays rendered, comparisons viewed, exercises answered, lessons completed, first image rendered, first slice changed, exercise completed, verified overlay viewed, comparison opened, tour started, tour completed, tour exited, step performed, step skipped, downloads and feedback received. Events, not unique people. |

The public aggregate endpoint (`GET /api/analytics/summary`) shows counts of page views, docs views, workspace interactions, demo interactions, downloads and feedback, with the note that these are aggregate counts and not verified people. The About page shows them.

## Count successful actions, not clicks

- `download` is sent when a download link is used, not when a menu opens.
- `demo_completed` is a legacy pre-beta eight-slide event kept for historical rows only; the hands-on walkthrough reports `tour_completed` and the two are never combined.
- `image_rendered` is sent from the canvas draw callback, not from a fetch request; `overlay_rendered` is sent only after the heatmap is decoded and drawn.
- `lesson_completed` is sent only after the lesson's interaction requirement and correct answer; the overlay lesson's conceptual fallback (when no stored explanation exists) never counts as completed.
- `comparison_viewed` is sent once per distinct selected set and split.
- `tour_completed` is sent only after the tour's required activities are performed (or optional steps are explicitly skipped and recorded separately) and the quiz is answered correctly; opening the page or advancing with Next cannot complete it. `step_performed` excludes skipped steps.
- `feedback_submit` is sent after the server confirms the feedback was stored.
- `demo_step` carries the step number in `meta`.
- The hands-on tour sends `tour_started`, `step_performed`, `step_skipped`, `tour_exited` and `tour_completed`; `tour_completed` requires performed activities and a correct quiz answer. `step_skipped` never counts as performed.

Internal test runs do not write to the repository database: the test suite uses temporary databases. Automated browsers are not counted either: the page script stops before sending when `navigator.webdriver` is true, so it creates no session and sends no event. Any visitor can also turn counting off for their browser with **Do not count my visits** on the About page; the owner console at `/admin` has the same switch as **Exclude my visits**. That stores a preference in the browser's localStorage (`orthoscope-analytics-optout`) and stops all analytics requests from that browser; events sent earlier stay in the database. Treat small counts as "possibly the owner", not as public adoption.

## Rate limiting

- Events: 300 per minute per client address by default (`ORTHOSCOPE_RATE_LIMIT_EVENTS_PER_MIN`).
- Feedback: 20 per hour per client address by default (`ORTHOSCOPE_RATE_LIMIT_FEEDBACK_PER_HOUR`).
- Through the web proxy, the client address is the visitor's forwarded address (`X-Forwarded-For` first entry), trusted only when the connection comes from loopback. If the front host does not pass a caller address, proxied requests share one fallback bucket.

Exceeding a limit returns `429 rate_limited` with a `Retry-After` header and `details.retry_after_seconds`. Limits are held in memory and reset on restart.

## Owner-only dashboard (`/admin`)

The dashboard shows totals, daily/weekly/monthly trends, distinct sessions, active sessions in the last 5 minutes, engaged sessions, completed demonstrations, the visitor funnel (**seven stages** with sessions and share of sessions), feature activity counts (**18 counters**), a plain-language definitions panel (21 definition keys in the observed response), top pages, top regions, top datasets, campaigns, feedback submissions, downloads and feedback by category, with date filters and CSV/JSON export. CSV exports from the owner console escape cells that start with `=`, `+`, `-` or `@` (after optional whitespace) with a leading apostrophe so spreadsheet software treats them as text. The funnel and activity blocks are also present in the JSON analytics response (`funnel`, `activity`, `definitions`). While unlocked on the analytics tab it refreshes every 60 seconds by default (the **Auto-refresh (60 s)** switch turns this off), so **Active sessions (5 min)** stays current while you watch traffic from a video or post.

Access control:

- The backend requires the header `X-Owner-Token` to equal the environment variable `ORTHOSCOPE_OWNER_TOKEN` (constant-time comparison).
- If `ORTHOSCOPE_OWNER_TOKEN` is not set, every owner endpoint returns `403 owner_token_not_configured`.
- A wrong or missing token returns `403 owner_access_required`.
- There is **no localhost bypass**. A request from `127.0.0.1` with no token is refused. The research token is not accepted for owner routes.
- The owner token is never included in the frontend build. The user types it into the `/admin` page; it is kept only in `sessionStorage` for that tab and sent as `X-Owner-Token`.

Owner endpoints are listed in [API.md](API.md). Exports:

- `GET /api/owner/analytics/export?format=csv|json&from=&to=` — summary as CSV (section, key, value) or JSON.
- `GET /api/owner/events/export?format=csv|json&from=&to=` — raw anonymous event rows (no IPs exist in the data).
- `GET /api/owner/feedback/export?format=csv|json&status=` — feedback rows.

Date filters use `from` and `to` as `YYYY-MM-DD` UTC dates, inclusive. Default: the last 30 days. Invalid dates fall back to the default. If `from` is after `to`, they are swapped.

## Storage and migration

`backend/db.py` records the schema version with `PRAGMA user_version` (`SCHEMA_VERSION = 2`). Opening a version-1 database migrates it in place with additive `ALTER TABLE … ADD COLUMN` and `CREATE INDEX` statements only. Existing feedback and event rows are kept. A unique index on `usage_events(event_id)` makes deduplication atomic.

## Limits of these numbers

- A session is a browser tab, not a person. One person can create several sessions; several people can share one browser.
- Automated browsers that execute JavaScript without setting `navigator.webdriver` (some crawlers) can appear as sessions.
- The owner's own visits are included unless the browser opt-out was enabled before the visit; earlier visits stay counted.
- Do not report session counts as unique visitors, and do not describe users as doctors, researchers or students unless they said so in feedback.
