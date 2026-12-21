# Analytics: definitions, privacy and owner console

OrthoScope Research counts anonymous usage so the maintainer can see whether people find the platform useful. The analytics are first-party, small and documented here so that anyone can check what is measured.

The data is stored in SQLite (`data/orthoscope.db`, table `usage_events`). It survives server restarts. It is gitignored.

## What is collected

Each event is one row with these fields:

| Field | Source | Notes |
| --- | --- | --- |
| `event` | allow-listed name | See table below |
| `surface` | allow-listed page name | `overview`, `anatomy`, `workspace`, `datasets`, `registry`, `experiments`, `compare`, `validation`, `docs`, `glossary`, `feedback`, `about`, `download`, `admin` |
| `meta` | optional flat object | At most 8 keys; strings cut to 200 characters |
| `session_id` | random id in `sessionStorage` | Anonymous browser-tab estimate. Cleared when the tab closes |
| `event_id` | random id per event | Server-side deduplication: a repeated `event_id` is ignored |
| `path` | page path | Query string and fragment are stripped before storage, so tokens in links are never stored |
| `region`, `dataset_id`, `campaign` | optional context | For example the anatomy region or dataset being viewed, or a voluntarily supplied campaign label (`?ref=…`) |
| `engaged` | boolean | Set by the client when the visit shows real interaction |
| `duration_ms` | milliseconds, 0 – 86,400,000 | Optional measured time |
| `created_at` | server UTC time | ISO-8601 |

### Event names

`page_view`, `docs_view`, `workspace_interaction`, `demo_interaction`, `download`, `anatomy_view`, `dataset_view`, `model_view`, `feedback_submit`, `demo_step`, `demo_completed`, `experiment_view`, `glossary_view`.

Something not on the list is refused with `422 request_validation_error`.

### What is never collected or stored

- No IP addresses. The server sees the connection address to answer the request, but it is not written to the database. Rate limiting uses an in-memory salted hash that is never stored and is lost on restart.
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

The public aggregate endpoint (`GET /api/analytics/summary`) shows counts of page views, docs views, workspace interactions, demo interactions, downloads and feedback, with the note that these are aggregate counts and not verified people. The About page shows them.

## Count successful actions, not clicks

- `download` is sent when a download link is used, not when a menu opens.
- `demo_completed` is sent when the last guided step is finished.
- `feedback_submit` is sent after the server confirms the feedback was stored.
- `demo_step` carries the step number in `meta`.
- The guided demonstration sends `demo_step` and `demo_completed`, which is how the owner dashboard can count completed demonstrations.

Internal test runs do not write to the repository database: the test suite uses temporary databases. If you run the demo on your own machine, your own visits are counted like any other event. Treat small counts as "possibly the owner", not as public adoption.

## Rate limiting

- Events: 300 per minute per client address by default (`ORTHOSCOPE_RATE_LIMIT_EVENTS_PER_MIN`).
- Feedback: 20 per hour per client address by default (`ORTHOSCOPE_RATE_LIMIT_FEEDBACK_PER_HOUR`).

Exceeding a limit returns `429 rate_limited` with a `Retry-After` header and `details.retry_after_seconds`. Limits are held in memory and reset on restart.

## Owner-only dashboard (`/admin`)

The dashboard shows totals, daily/weekly/monthly trends, distinct sessions, active sessions in the last 5 minutes, engaged sessions, completed demonstrations, top pages, top regions, top datasets, campaigns, feedback submissions, downloads and feedback by category, with date filters and CSV/JSON export.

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
- Automated crawlers that run JavaScript can appear as sessions.
- The owner's own visits are included.
- Do not report session counts as unique visitors, and do not describe users as doctors, researchers or students unless they said so in feedback.
