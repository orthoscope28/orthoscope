# Option A — where the full app is and what hosting needs

Status: the owner chose **Option A** (host the full app for visitor counts, stored feedback and the owner dashboard) on 2026-12-24. **It is not hosted yet — there is no full-app URL.** The public site on Freebuff Sites is still the static edition (build `2283f91c0759`, with the project email visible). Nothing was purchased and no external account was created by the assistant.

## Where the full app lives

The full app is in this project, not on the public website:

| Part | Location | What it does |
| --- | --- | --- |
| API + database | `backend/` (entry `backend.main:app`), `Dockerfile`, `requirements.txt` | FastAPI service; stores anonymous analytics events and feedback in SQLite (`data/orthoscope.db`); serves `/api/*` and owner routes |
| Web interface | `frontend/` (full Next.js app), `frontend/Dockerfile` | Serves the full site and the owner dashboard at `/admin`; proxies `/api/*` to `BACKEND_URL` |
| Local stack | `docker-compose.yml` | Runs API on port 8000 and web on port 3000 with a shared `./data` folder |
| Instructions | [deployment.md](deployment.md), [analytics-feedback-setup.md](release-1.0-analytics-feedback-setup.md) | Full host, Docker, Render and environment-variable steps |

Freebuff Sites can only serve static files and a small Worker. It cannot run Python, FastAPI, Next.js server code, SQLite or Docker. The running cloud preview in this chat is a temporary workspace preview, not a permanent public host. The full app therefore needs a separate app host.

## Recommended host: Render

Render can run the two services and attach a persistent disk to the API. Other options that work with Docker are Fly.io, Railway or a VPS; whatever you pick must give HTTPS, two services (or one Docker host), environment variables and persistent storage for SQLite. Check current pricing and plan limits yourself — persistent disks may need a paid plan.

Render's setup button is shown in the chat. You need to create or open your Render account and connect a Git repository (or arrange a Docker/CLI deploy). The project currently has **no remote Git repository** and nothing has been pushed. Do not paste API keys or owner tokens into chat; put secrets in the host dashboard.

## Services and settings

1. **API service (Docker, repository root)**
   - `ORTHOSCOPE_MODE=demo`
   - `ORTHOSCOPE_OWNER_TOKEN=<long random secret>` — keep secret; needed for `/admin`
   - `ORTHOSCOPE_DB_PATH=/app/data/orthoscope.db`
   - Persistent disk mounted at `/app/data` (so counts and feedback survive restarts)
   - Optional: `ORTHOSCOPE_GITHUB_URL`, `ORTHOSCOPE_CORS_ORIGINS`
   - Health check path: `/api/health`
2. **Web service (Docker, root directory `frontend`)**
   - `BACKEND_URL=<public HTTPS URL of the API service>` (runtime)
   - `SITE_URL=<public HTTPS URL of the web service>` (runtime; or a custom domain)
   - `NEXT_PUBLIC_CONTACT_EMAIL=orthoscope28@gmail.com` is a **build-time** value: `frontend/Dockerfile` accepts `ARG NEXT_PUBLIC_CONTACT_EMAIL` and defaults to the public project email, and `docker-compose.yml` passes it as a build arg. On a host that builds the image, set it in the build args / build configuration (for example `--build-arg NEXT_PUBLIC_CONTACT_EMAIL=orthoscope28@gmail.com`); setting it only as a runtime environment variable will not change the already-built browser bundle. The same applies to `NEXT_PUBLIC_ANALYTICS_ENDPOINT` and `NEXT_PUBLIC_FEEDBACK_ENDPOINT` if Option B is used later.
   - Optional: `ORTHOSCOPE_GITHUB_URL` on the API for the About link
3. **Demo content:** Git builds skip the gitignored `public-demo/experiments`, `public-demo/models` and private atlas, so those pages show honest empty states. The synthetic knee MRI fixture is generated on first API start. For the full experiment bundle, use a Docker build from this machine or run `python scripts/prepare_public_demo.py` before building.

## After it is hosted

- Check the API service: `curl https://<api-host>/api/health` should return healthy JSON. The API alone is not a website, so do not run `uptime_check.py` against the API host.
- Open the web URL, then `/admin`, enter your owner token and turn on **Exclude my visits**. Check `/about/` shows `orthoscope28@gmail.com`.
- Visit the public site from a second browser, send a test feedback message, and confirm it appears in `/admin`.
- Check the full web app: `python scripts/uptime_check.py https://<web-host> --full-app` (the web service proxies `/api/*` to the API; `--full-app` also checks the API health route through that proxy) and `python scripts/check_links.py --base-url https://<web-host>`.
- Docker was not run in the assistant's cloud environment, so the first image build on the host is the first real Docker check. If it fails, send the build log for a fix.
- Keep the existing static site on Freebuff Sites unchanged. Option A is a separate full-app deployment. Do **not** point the static site's analytics at the full app unless you also set `ORTHOSCOPE_CORS_ORIGINS`, rebuild with the collector endpoints, and set Worker `ANALYTICS_ORIGIN` (that is Option B).

## What the assistant needs from you to continue

- Your choice of host (Render is recommended) and an account you create there.
- A Git repository or another approved way to get this code to the host, plus approval to push if a repository is used.
- Confirmation of the host plan (any cost) before purchase.
- Secrets set directly in the host dashboard — never in chat or Git.

No hosting account was created and no purchase was made.
