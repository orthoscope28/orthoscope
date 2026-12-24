# OrthoScope 1.0.0 — analytics and feedback setup instructions

Date: 2026-12-24. The static site is deployed (release 1.0.0 contact-email rebuild `2283f91c0759`, live since 2026-12-24T01:14:49Z). The owner chose **Option A** (host the full app) and the full app is now hosted on Render: web `https://orthoscope-web.onrender.com`, API `https://orthoscope-imi.onrender.com` (see [option-a-host-app.md](option-a-host-app.md)). Full background: [analytics-access.md](analytics-access.md) and [feedback.md](feedback.md).

## Current state (public static build, now live)

| Item | Status |
| --- | --- |
| Public analytics collection | **Not active.** Without a configured endpoint the client sends no events. |
| Public stored feedback inbox | **Not active.** The static site has no server or database. |
| `/feedback/` page | Present. Shows the structured form, privacy notice, copy fallback and an email fallback that opens the visitor's own mail app addressed to the public project email `orthoscope28@gmail.com` (`NEXT_PUBLIC_CONTACT_EMAIL` set in build `2283f91c0759`). It does not claim automatic delivery. `/about/` shows the same address. |
| Owner `/admin` dashboard | Works only in the full FastAPI + Next.js app. `/admin/` returns 404 on the static site. |
| Host-injected Cloudflare beacon | Freebuff Sites injects a Cloudflare Insights beacon script; the Worker CSP blocks it, so the script does not run and no analytics request is sent. The deployed site remains tracking-free. |
| Local full-app verification (previous cycle) | FastAPI demo mode + SQLite + `/admin` verified with 27 real test events and one stored feedback row; not rerun for this static build. No production analytics numbers exist. |

No public visitor counts are displayed or claimed. No account, purchase or external service was created for this release.

## What the analytics system measures (when an owner hosts it)

- Page views (one per page mount), anonymous per-tab session IDs in `sessionStorage` (no cookie, no persistent ID, no fingerprint, no IP stored).
- Unique visitors as an estimate from distinct session IDs; returning visitors are reported as **Not measured**.
- Five-stage funnel: homepage visit → first image rendered → first intentional imaging interaction → first lesson started → first lesson completed.
- Imaging interactions, lesson starts/completions, quiz answers, bookmarks, worksheet prints, tutorial completion, structured feedback, coarse device class, path without query string, campaign tag from `?ref=`/`?utm_source=`, synthetic case key and region, privacy-safe app errors.
- Excludes automated browsers (`navigator.webdriver`), opt-out browsers and the owner console browser.
- Retention: anonymous events deleted after 180 days by default (`ORTHOSCOPE_ANALYTICS_RETENTION_DAYS`, minimum 1). Feedback is kept until the owner deletes it.

## Option A — host the full app publicly (chosen by the owner; live on Render since 2026-12-24)

The full app is in `backend/` + `frontend/` with `docker-compose.yml`; Freebuff Sites cannot run it. See [option-a-host-app.md](option-a-host-app.md) for the source map, Render recommendation, environment variables, persistent disk and what the owner must provide. Owner only; on a server/container host with HTTPS and a persistent volume:

```bash
export ORTHOSCOPE_MODE=demo
export ORTHOSCOPE_OWNER_TOKEN="$(openssl rand -hex 32)"   # keep in a password manager; never commit or paste in chat
export ORTHOSCOPE_DB_PATH=/persistent/volume/orthoscope.db
# optional: ORTHOSCOPE_ANALYTICS_RETENTION_DAYS=180, ORTHOSCOPE_RATE_LIMIT_EVENTS_PER_MIN, ORTHOSCOPE_RATE_LIMIT_FEEDBACK_PER_HOUR
# frontend runtime: BACKEND_URL=http://127.0.0.1:8000, SITE_URL=https://your-domain.example
# frontend build args: NEXT_PUBLIC_CONTACT_EMAIL=orthoscope28@gmail.com (Dockerfile default), optional analytics/feedback endpoints
```

Run the FastAPI API and the full Next.js frontend as described in [deployment.md](deployment.md) and [option-a-host-app.md](option-a-host-app.md). `NEXT_PUBLIC_CONTACT_EMAIL` is inlined at build time by `frontend/Dockerfile` (default `orthoscope28@gmail.com`); a runtime-only variable does not change it. Docker was not run in the assistant's environment, so check the first host build. Open `https://your-domain.example/admin`, unlock with the token, and turn on **Exclude my visits**. Owner routes require `X-Owner-Token`; without `ORTHOSCOPE_OWNER_TOKEN` they return 403. Never put the token, `.env`, SQLite file or feedback text in the static bundle.

## Option B — keep Freebuff Sites static and host a collector elsewhere

Owner only.

1. Deploy the FastAPI API and the full frontend on another HTTPS host (Option A) so the API receives events/feedback and `/admin` is available for the owner.
2. Set `ORTHOSCOPE_CORS_ORIGINS=https://orthoscope-education-y65uyy.freebuff.site` on that API.
3. Rebuild the static site with the collector origin baked in:
   ```bash
   NEXT_PUBLIC_ANALYTICS_ENDPOINT="https://api.your-domain.example" \
   NEXT_PUBLIC_FEEDBACK_ENDPOINT="https://api.your-domain.example" \
   NEXT_PUBLIC_CONTACT_EMAIL="you@your-domain.example" \
   .venv/bin/python scripts/build_static_education.py \
     --site-url https://orthoscope-education-y65uyy.freebuff.site
   ```
   The build sends `POST https://api.your-domain.example/api/analytics/events` and `/api/feedback`. `NEXT_PUBLIC_CONTACT_EMAIL` is optional and controls the visible fallback address.
4. In the Freebuff Sites Worker environment, set `ANALYTICS_ORIGIN=https://api.your-domain.example` so the CSP `connect-src` allows that origin. The Worker reads this variable only; the default policy is `connect-src 'self'`.
5. Republish the static build. In browser developer tools, confirm a real page view returns 202 from the collector, then open the collector host's `/admin` and confirm the event appears. Re-run the build tests, link checks and post-deploy checks because the build ID changes.

If neither option is used, public analytics and stored on-site feedback remain **not functional** and the static site stays tracking-free; the feedback page keeps the email/copy fallback. That is the current state of the deployed 1.0.0 static site as of 2026-12-24, since Option A hosting has not been done yet.

## Feedback form specifics (full app / collector)

Fields: category (required: `feature`, `scientific`, `usability`, `evaluation`, `application`, `other`), message (required, 10–4,000 characters), optional role (60), background (120) and contact (120). The page warns not to submit patient information, medical records or confidential research data. Successful submission returns `201` with `{ "ok": true, "id": …, "status": "received", "message": "…" }`. Rate limit: 20 submissions per hour per client address by default (`ORTHOSCOPE_RATE_LIMIT_FEEDBACK_PER_HOUR`).

Owner API routes (all require `X-Owner-Token`): `GET /api/owner/feedback`, `PATCH /api/owner/feedback/{id}`, `GET /api/owner/feedback/export?format=csv|json`. Statuses: `received`, `under_review`, `implemented`, `declined`.

## Related owner actions

- Do not enable collection or outreach until local privacy/legal requirements (for example GDPR/ePrivacy or school policies) are checked.
- Keep reviewer feedback private by default; never quote or name a reviewer without permission and never present feedback as clinical validation or endorsement.
- See [release-1.0-owner-checklist.md](release-1.0-owner-checklist.md) for the full owner-only list.
