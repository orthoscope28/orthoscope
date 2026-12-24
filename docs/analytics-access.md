# Owner analytics and feedback access

This page explains how the privacy-conscious analytics and feedback system works, how the owner opens the dashboard, and what remains before public visitor counts work on the static Freebuff site.

**Status on 2026-12-24** (owner chose Option A and the full app is hosted on Render since 2026-12-24 — see [option-a-host-app.md](option-a-host-app.md))

| Environment | Analytics events | Feedback inbox | Owner dashboard `/admin` |
| --- | --- | --- | --- |
| Local full app (FastAPI + Next.js, demo mode) | Working; 27 real events verified in SQLite and in the dashboard during the end-to-end test | Working; one structured report stored and shown in the Feedback inbox tab | Working; token-protected |
| Public Freebuff site (`https://orthoscope-education-y65uyy.freebuff.site`, live build `2283f91c0759`, deployed 2026-12-24T01:14:49Z) | **Not active.** Static files and a Worker only; no database. The page sends nothing while the collector endpoint is unset. The host-injected Cloudflare beacon is blocked by CSP and sends nothing. | **Not active as a server inbox.** The form offers copy fallback and opens the visitor's own mail app addressed to `orthoscope28@gmail.com` (`NEXT_PUBLIC_CONTACT_EMAIL` set); it never claims automatic delivery. | **Not deployed on the static site.** `/admin` returns 404 there. |
| Full app on Render (`https://orthoscope-web.onrender.com`, API `https://orthoscope-imi.onrender.com`, hosted 2026-12-24) | **Active.** The full app posts events to its own `/api/analytics/events`, proxied to the API. One page view was recorded by the first visit on 2026-12-24. | **Active.** `/feedback` posts to the same-origin `/api/feedback`, proxied to the API and stored in SQLite on the `/app/data` disk. A real stored message has not yet been checked by the assistant. | **Active.** `/admin` requires `ORTHOSCOPE_OWNER_TOKEN`; `/api/owner/*` returns 403 without the token. |

No production analytics numbers exist yet. Nothing in this repository fills a dashboard with demonstration history.

## What the system measures

- **Page views** — one event per page mount; reloads count again.
- **Sessions** — one anonymous per-tab identifier in `sessionStorage`, cleared when the tab closes. No cookie, no persistent identifier, no fingerprint, no IP address stored.
- **Unique visitors (estimate)** — distinct anonymous session identifiers in the selected range. This is an estimate, not verified people.
- **Returning visitors** — reported as **Not measured**. A responsible estimate needs a persistent identifier, which the project does not use.
- **Active sessions** — daily, weekly and monthly distinct sessions, plus active in the last five minutes. These are sessions, not people.
- **Engagement** — sessions with at least four events, 30 seconds of activity or a marked engagement event; engagement rate and average engaged session from `session_end` reports.
- **Imaging interactions** — slice, plane and view changes, rendered images, overlays and workspace actions.
- **Learning and tutorial** — lessons started/completed, quiz answers, bookmarks, worksheet prints and tutorial completion rate.
- **Feedback** — structured submissions, ease ratings, would-use-again answers and technical reports.
- **Context** — path (no query string), coarse device category from viewport width (mobile / tablet / desktop), campaign tag from `?ref=` or `?utm_source=`, or a coarse referral category (direct, internal, search, social, external). The full referrer URL is not stored.
- **Imaging details** — synthetic case key and anatomical region where available.
- **Errors** — privacy-safe `app_error` family events; no messages or stack traces are stored by analytics.

The five-stage visitor funnel counts sessions with at least one qualifying event in the selected range: homepage visit → first image rendered → first intentional imaging interaction → first lesson started → first lesson completed. Stages need not happen in order.

**Excluded:** automated browsers (`navigator.webdriver`), browsers that enabled the privacy opt-out, and owner browsers (unlocking the owner console turns on **Exclude my visits** in that browser). An automated Playwright visit was verified to create zero events.

**Retention:** anonymous usage events are deleted after 180 days (`ORTHOSCOPE_ANALYTICS_RETENTION_DAYS`, minimum 1). Feedback is kept until the owner deletes it.

## Access: local full app (verified)

1. Pick a long random owner token and keep it in a password manager. Do not commit it or paste it in chat.
   ```bash
   export ORTHOSCOPE_OWNER_TOKEN="$(openssl rand -hex 32)"
   ```
2. Start the API in demo mode with a database path you control:
   ```bash
   ORTHOSCOPE_MODE=demo ORTHOSCOPE_DB_PATH=/absolute/path/orthoscope.db \
     .venv/bin/uvicorn backend.main:app --host 127.0.0.1 --port 8000
   ```
3. In a second terminal, start the full Next.js frontend. Requests to `/api/...` are forwarded to `BACKEND_URL`.
   ```bash
   cd frontend
   BACKEND_URL=http://127.0.0.1:8000 bun run dev -- -p 3000
   ```
4. Open `http://127.0.0.1:3000/admin`.
5. Paste the token into **Owner token** and select **Unlock**. The token stays in this tab's `sessionStorage`; it is sent only as the `X-Owner-Token` header. It is never stored in the frontend build, a cookie or the database. Closing the tab clears it.
6. Use **Usage analytics** for totals, the funnel, trends, top cases/regions/devices/referrals, lessons, reliability and CSV/JSON exports. Use **Feedback inbox** for individual structured responses. Date presets are Today, Last 7 days, Last 30 days, Last 90 days, All time and Custom.

Without `ORTHOSCOPE_OWNER_TOKEN` every `/api/owner/*` route answers 403 `owner_token_not_configured`. A missing or wrong token answers 403 `owner_access_required`; there is no localhost bypass. The `/admin` page also sets `noindex` and is excluded in `robots.txt`.

Owner API routes (all require `X-Owner-Token`):

- `GET /api/owner/analytics?preset=today|7d|30d|90d|all|custom&date_from=YYYY-MM-DD&date_to=YYYY-MM-DD`
- `GET /api/owner/analytics/export?format=csv|json&preset=...`
- `GET /api/owner/events/export?format=csv|json&preset=...`
- `GET /api/owner/feedback`, `PATCH /api/owner/feedback/{id}`, `GET /api/owner/feedback/export?format=csv|json`

## Why the public static site shows no counts

Freebuff Sites serves static files and a Worker. It cannot store analytics events or feedback. Adding a counter script from another provider would send visitor data to an external account the owner has not approved. The static edition therefore stays tracking-free unless a collector is configured at build time.

Two supported paths exist. Both need owner action outside this workspace; none was done here.

### Option A — run the full app publicly (simplest for working public analytics)

Host the full Next.js frontend and FastAPI API on a server or container host with HTTPS (see `docs/deployment.md`). Set on the server:

- `ORTHOSCOPE_MODE=demo`
- `ORTHOSCOPE_OWNER_TOKEN=<long random secret>`
- `ORTHOSCOPE_DB_PATH=/persistent/volume/orthoscope.db`
- optional `ORTHOSCOPE_ANALYTICS_RETENTION_DAYS=180`, `ORTHOSCOPE_RATE_LIMIT_EVENTS_PER_MIN`, `ORTHOSCOPE_RATE_LIMIT_FEEDBACK_PER_HOUR`
- `BACKEND_URL=http://127.0.0.1:8000` and `SITE_URL=https://your-domain.example` for the frontend
- a persistent volume for the SQLite file and `data/`

Then open `https://your-domain.example/admin`, unlock with the token and turn on **Exclude my visits**. No rebuild is needed when the backend URL changes.

### Option B — keep Freebuff Sites static and host a collector + owner dashboard elsewhere

1. Deploy the FastAPI API and the full frontend on another HTTPS host as in Option A. The API receives events and feedback; the full frontend provides `/admin` for the owner.
2. Set `ORTHOSCOPE_CORS_ORIGINS=https://orthoscope-education-y65uyy.freebuff.site` on the API so the static origin may post.
3. Rebuild the static site with the collector origin baked in:
   ```bash
   NEXT_PUBLIC_ANALYTICS_ENDPOINT="https://api.your-domain.example" \
   NEXT_PUBLIC_FEEDBACK_ENDPOINT="https://api.your-domain.example" \
   .venv/bin/python scripts/build_static_education.py --site-url https://orthoscope-education-y65uyy.freebuff.site
   ```
   The build sends `POST https://api.your-domain.example/api/analytics/events` and `/api/feedback`.
4. In the Sites Worker environment, add `ANALYTICS_ORIGIN=https://api.your-domain.example` so the Content-Security-Policy `connect-src` allows that origin. The Worker only reads this variable; the default policy allows `'self'` only.
5. Republish the static build through the Sites flow you control. Confirm in browser developer tools that a real page view returns 202, then unlock the full app's `/admin` on the collector host.

If the public site stays static without Option A or Option B, persistent visitor analytics and stored on-site feedback remain **not functional on the public URL**; the site is honest about this and uses a copy/email fallback (`orthoscope28@gmail.com`). The owner chose Option A (host the full app) on 2026-12-24; it is not hosted yet ([option-a-host-app.md](option-a-host-app.md)).

## What the local end-to-end verification covered

`.run/verify_full_e2e.py` (tooling, not shipped source) ran a fresh SQLite database and the full app, then a browser session:

1. Proved `/api/owner/analytics` rejects a missing or wrong token (403) and starts at zero events.
2. Proved an automated browser visit sends no events.
3. Simulated a visitor: homepage, knee workspace with a slice change and heatmap, lesson answer, anatomy selection and a structured feedback form.
4. Read SQLite directly: `usage_events` rows had anonymous session ids and case keys/regions; one `feedback` row held every structured field.
5. Called the owner API: totals, five-stage funnel, top cases/regions/devices/referrals, lessons summary, feedback summary and the aggregate CSV export matched the real events.
6. Opened `/admin` in Chromium, unlocked it, checked all stat labels and charts, opened the Feedback inbox tab, checked the structured response, changed date presets and downloaded the Summary CSV.
7. Checked the mobile admin layout at 390×844 for horizontal overflow.

Results are recorded in `.run/full_e2e_verification.json` and `docs/improvement-cycle-2026-12.md`. The public site was not touched.
