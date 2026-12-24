# Option A — where the full app is and how it is hosted

Status: the owner chose **Option A** (host the full app for visitor counts, stored feedback and the owner dashboard) and deployed it on **2026-12-24**. The full app is now live on Render:

| Service | URL | Source |
| --- | --- | --- |
| Web interface (full Next.js app, `/admin` console, `/api/*` proxy) | https://orthoscope-web.onrender.com | `frontend/` (Docker, root directory `frontend`) |
| API (FastAPI + SQLite) | https://orthoscope-imi.onrender.com | repository root (`Dockerfile`) |

Health check of the API: `https://orthoscope-imi.onrender.com/api/health` returns `status: ok`, `mode: demo`. The web service proxies `/api/*` to the API through `BACKEND_URL`.

The public static edition on Freebuff Sites (`https://orthoscope-education-y65uyy.freebuff.site`, build `2283f91c0759`) is unchanged and stays separate. It is tracking-free and has no stored feedback inbox.

## Where the full app lives

The full app is in this project:

| Part | Location | What it does |
| --- | --- | --- |
| API + database | `backend/` (entry `backend.main:app`), `Dockerfile`, `requirements.txt`, `docker-entrypoint.sh` | FastAPI service; stores anonymous analytics events and feedback in SQLite; serves `/api/*` and owner routes under `/api/owner/*` (require `X-Owner-Token`) |
| Web interface | `frontend/` (full Next.js app), `frontend/Dockerfile` | Serves the full site and the owner dashboard at `/admin`; proxies `/api/*` to `BACKEND_URL` |
| Local stack | `docker-compose.yml` | Runs API on port 8000 and web on port 3000 with a shared `./data` folder |
| Instructions | [deployment.md](deployment.md), [analytics-feedback-setup.md](release-1.0-analytics-feedback-setup.md) | Full host, Docker, Render and environment-variable steps |

Freebuff Sites can only serve static files and a small Worker. It cannot run Python, FastAPI, Next.js server code, SQLite or Docker. The running cloud preview in this chat is a temporary workspace preview, not a permanent public host.

## Current Render setup

Git repository: `https://github.com/orthoscope28/orthoscope` (public, branch `main`, currently commit `4807436`). The owner created the Render account, connected the repository and paid for the API service. Nothing was purchased or created by the assistant; the assistant pushed the source to the owner's repository with the owner's token.

1. **API service — `OrthoScope - IMI`** (https://orthoscope-imi.onrender.com), Docker, repository root, paid 0.5 CPU / 512 MB
   - `ORTHOSCOPE_MODE=demo`
   - `ORTHOSCOPE_OWNER_TOKEN=<long random secret>` — set by the owner in Render; never in Git or chat. Without a token the owner routes return 403 `owner_access_required`.
   - `ORTHOSCOPE_DB_PATH=/app/data/orthoscope.db`
   - Persistent disk mounted at `/app/data` (required so counts and feedback survive restarts and deploys)
   - Health check path: `/api/health`
   - Optional: `ORTHOSCOPE_GITHUB_URL=https://github.com/orthoscope28/orthoscope` (fixes the placeholder repository link in the public summary)
2. **Web service — `orthoscope-web`** (https://orthoscope-web.onrender.com), Docker, root directory `frontend`, Free plan (sleeps when idle) unless upgraded
   - `BACKEND_URL=https://orthoscope-imi.onrender.com` (runtime)
   - `SITE_URL=https://orthoscope-web.onrender.com` (needed at build time too: Render passes service environment variables to Docker builds as build args; `frontend/Dockerfile` declares `ARG SITE_URL` so `robots.txt` and `sitemap.xml` get the public origin instead of `http://localhost:3000`)
   - `NEXT_PUBLIC_CONTACT_EMAIL=orthoscope28@gmail.com` is a **build-time** value: `frontend/Dockerfile` accepts `ARG NEXT_PUBLIC_CONTACT_EMAIL` and defaults to the public project email, and `docker-compose.yml` passes it as a build arg. Setting it only as a runtime environment variable will not change the already-built browser bundle. The same applies to `NEXT_PUBLIC_ANALYTICS_ENDPOINT` and `NEXT_PUBLIC_FEEDBACK_ENDPOINT` if Option B is used later.
   - No disk is needed.
3. **Demo content:** Git builds skip the gitignored `public-demo/experiments`, `public-demo/models` and private atlas, so those pages show honest empty states. The synthetic knee MRI fixture is generated on first API start (`synthetic: true`, `datasets_available: 1`). For the full experiment bundle, use a Docker build from this machine or run `python scripts/prepare_public_demo.py` before building.

## Checks done on the live deployment (2026-12-24)

- API `/api/health` via its own URL and via the web proxy: HTTP 200, `status: ok`, `mode: demo`.
- Web pages `/`, `/about`, `/feedback`, `/workspace`, `/anatomy`, `/glossary`, `/learn`, `/admin`: HTTP 200.
- `/about` contains `mailto:orthoscope28@gmail.com`; the `/feedback` page bundle contains `orthoscope28@gmail.com` and uses the same-origin collector `/api/feedback`.
- Analytics collector is active in the full app: `/api/analytics/summary` showed 1 recorded page view and 1 session end after a first visit; the public summary shows aggregate counts only.
- Owner routes `/api/owner/analytics` and `/api/owner/feedback` return 403 without a token (`owner_access_required`), so the owner token is configured.
- `POST /api/feedback` with an invalid body returns 422 validation details through the proxy.

Not yet verified by the assistant: signing in to `/admin` with the owner token, sending a real feedback message and seeing it in the inbox, and that counts/feedback survive an API restart or redeploy (disk persistence). The owner should do these.

Known gaps at the time of this record:

- `robots.txt` and `sitemap.xml` still showed `http://localhost:3000` because `SITE_URL` was not set at build time. `frontend/Dockerfile` now declares `ARG SITE_URL`; set `SITE_URL` on the web service and redeploy to fix it.
- The public summary shows the placeholder GitHub URL until `ORTHOSCOPE_GITHUB_URL` is set on the API service.
- The full app does not send the static Worker's Content-Security-Policy and other security headers. Pages are served over HTTPS by Render. No CSP has been added to the Next.js app.
- `scripts/uptime_check.py --full-app` was written for the static Freebuff site; its CSP, `/version` and `/admin` 404 checks do not apply to the full app. Its `api-health`, `robots` and `sitemap` checks pass.

## After it is hosted — owner checks

- Open the web URL, then `/admin`, enter your owner token and turn on **Exclude my visits**.
- Check `/about` shows `orthoscope28@gmail.com`.
- Visit the public site from a second browser, send a test feedback message, and confirm it appears in `/admin`.
- Check the full web app: `python scripts/uptime_check.py https://orthoscope-web.onrender.com --full-app` (expect the static-only CSP, version and admin-404 checks to report differences for the full app) and `python scripts/check_links.py --base-url https://orthoscope-web.onrender.com`.
- Keep the existing static site on Freebuff Sites unchanged. Option A is a separate full-app deployment. Do **not** point the static site's analytics at the full app unless you also set `ORTHOSCOPE_CORS_ORIGINS`, rebuild with the collector endpoints, and set Worker `ANALYTICS_ORIGIN` (that is Option B).

Other hosts that work with Docker are Fly.io, Railway or a VPS; whatever you pick must give HTTPS, two services (or one Docker host), environment variables and persistent storage for SQLite.
