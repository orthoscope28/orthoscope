# Option A — where the full app is and how it is hosted

Status: the owner chose **Option A** (host the full app for visitor counts, stored feedback and the owner dashboard) and deployed it on **2026-12-24**. **On 2026-12-29 the owner approved the production launch of OrthoScope 2.0 with OrthoScope Classroom:** `main` moved from `e2a12e5` to `e558bd6` (runtime commit), the web service rebuilt automatically, and the API was redeployed manually. The full app is live on Render:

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

Git repository: `https://github.com/orthoscope28/orthoscope` (public, branch `main`, runtime commit `e558bd6` for 2.0 + OrthoScope Classroom since 2026-12-29, plus docs-only follow-up commits). The owner created the Render account, connected the repository and paid for the API service. Nothing was purchased or created by the assistant; the assistant pushed the source to the owner's repository with the owner's token.

1. **API service — `OrthoScope - IMI`** (https://orthoscope-imi.onrender.com), Docker, repository root, paid 0.5 CPU / 512 MB
   - `ORTHOSCOPE_MODE=demo`
   - `ORTHOSCOPE_OWNER_TOKEN=<long random secret>` — set by the owner in Render; never in Git or chat. Without a token the owner routes return 403 `owner_access_required`.
   - `ORTHOSCOPE_DB_PATH=/app/data/orthoscope.db`
   - Persistent disk mounted at `/app/data` (required so counts and feedback survive restarts and deploys)
   - Health check path: `/api/health`
2. **Web service — `orthoscope-web`** (https://orthoscope-web.onrender.com), Docker, root directory `frontend`, plan `0.5c-512mb`. It auto-deploys when a commit on `main` changes the build (the docs-only commit `e30518f` created no new deploy). The API service (item 1 above) has auto-deploy off and needs a manual deploy after backend changes.
   - `ORTHOSCOPE_GITHUB_URL=https://github.com/orthoscope28/orthoscope` (set on the web service; the production API does not have it)
   - `BACKEND_URL=https://orthoscope-imi.onrender.com` (runtime)
   - `SITE_URL=https://orthoscope-web.onrender.com` (needed at build time too: Render passes service environment variables to Docker builds as build args; `frontend/Dockerfile` declares `ARG SITE_URL` so `robots.txt` and `sitemap.xml` get the public origin instead of `http://localhost:3000`)
   - `NEXT_PUBLIC_CONTACT_EMAIL=orthoscope28@gmail.com` is a **build-time** value: `frontend/Dockerfile` accepts `ARG NEXT_PUBLIC_CONTACT_EMAIL` and defaults to the public project email, and `docker-compose.yml` passes it as a build arg. Setting it only as a runtime environment variable will not change the already-built browser bundle. The same applies to `NEXT_PUBLIC_ANALYTICS_ENDPOINT` and `NEXT_PUBLIC_FEEDBACK_ENDPOINT` if Option B is used later.
   - No disk is needed.
3. **Demo content:** Git builds skip the gitignored `public-demo/experiments`, `public-demo/models` and private atlas, so those pages show honest empty states. The synthetic knee MRI fixture is generated on first API start (`synthetic: true`, `datasets_available: 1`). For the full experiment bundle, use a Docker build from this machine or run `python scripts/prepare_public_demo.py` before building.

## Production launch of 2.0 and OrthoScope Classroom (2026-12-29)

- Approval: the owner asked to launch the site publicly and open it. `main` fast-forwarded from `e2a12e5` to `e558bd6` and was pushed to `origin/main`; `orthoscope-2.0` is at the same commit. A docs-only commit `e30518f` records this launch on `main` and `orthoscope-2.0`; it created no new web deploy.
- Deploys: `orthoscope-web` auto-deployed (`dep-dcpvpqs9v7es73csn2e0`, live 2026-12-29T18:34:25Z); `OrthoScope - IMI` was deployed manually (`dep-dcpvpumtlv9c73fubbb0`, live 2026-12-29T18:34:16Z). No environment variable, disk or plan was changed.
- Pages: 19 public routes return 200, including `/classroom` (title "OrthoScope Classroom | OrthoScope"), `/educators` (shows the classroom card and `/classroom?role=teacher` link), `/explore`, `/cases`, `/compare`, `/learn`, `/research`, `/admin` and `/atlas`.
- API: `/api/health` through the web proxy and directly returns 200 with `version: 2.0.0` and `mode: demo`.
- Classroom through the public web origin: create (201), join (200), state (200), class answer (200), teacher report (participants 1, class accuracy 100%), live start and end (200), practice after live end (200), delete (200), and a deleted join code rejected with 404. A public-browser run passed: teacher create, QR code, live round, student join and answer, teacher stats update, live lock after the round, delete, and the student returned home with a clear message. The test classroom was deleted.
- Tests before launch: full `pytest` 154 passed, 16 skipped; `bun test` 106 passed; `tsc --noEmit` and `next build` exit 0.
- Rollback candidates (previous live deploys at `e2a12e5`): web `dep-dcmccfnlk1mc7387di5g`, API `dep-dcpf1irtqb8s73al20h0`.
- The static education site on Freebuff Sites stays on release 1.0.0 and does not include Classroom.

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
- The public summary can show a placeholder GitHub URL: `ORTHOSCOPE_GITHUB_URL` is set on the web service, not the API, and the live `/about` page shows no GitHub repository link.
- The full app does not send the static Worker's Content-Security-Policy and other security headers. Pages are served over HTTPS by Render. No CSP has been added to the Next.js app.
- `scripts/uptime_check.py --full-app` was written for the static Freebuff site; its CSP, `/version` and `/admin` 404 checks do not apply to the full app. Its `api-health`, `robots` and `sitemap` checks pass.

## After it is hosted — owner checks

- Open the web URL, then `/admin`, enter your owner token and turn on **Exclude my visits**.
- Check `/about` shows `orthoscope28@gmail.com`.
- Visit the public site from a second browser, send a test feedback message, and confirm it appears in `/admin`.
- Check the full web app: `python scripts/uptime_check.py https://orthoscope-web.onrender.com --full-app` (expect the static-only CSP, version and admin-404 checks to report differences for the full app) and `python scripts/check_links.py --base-url https://orthoscope-web.onrender.com`.
- Keep the existing static site on Freebuff Sites unchanged. Option A is a separate full-app deployment. Do **not** point the static site's analytics at the full app unless you also set `ORTHOSCOPE_CORS_ORIGINS`, rebuild with the collector endpoints, and set Worker `ANALYTICS_ORIGIN` (that is Option B).

Other hosts that work with Docker are Fly.io, Railway or a VPS; whatever you pick must give HTTPS, two services (or one Docker host), environment variables and persistent storage for SQLite.
