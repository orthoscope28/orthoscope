# Deployment

This guide covers running OrthoScope Research locally, in Docker, and as a public demonstration website. For day-to-day setup see [installation.md](installation.md).

## December 2026 static education edition (published 2026-12-23)

The public build is the static export at `public-demo/education-build`, served on Freebuff Sites by `scripts/sites/orthoscope-static-worker.mjs` (config `scripts/sites/wrangler.jsonc`). **Current state (2026-12-24):** the live site serves **Release 1.0.0**, contact-email rebuild `build_id 2283f91c0759` (built 2026-12-24T01:09:12Z, 250 files, 11,725,742 bytes; 12 HTML files, 10 sitemap URLs, `/search/`, `/educators/`, public `/review/` packet and register, 2 public-domain cervical spine X-rays, 99 reference files, public project email `orthoscope28@gmail.com` on `/about/` and in the `/feedback/` mail-app fallback), deployed after owner approval on 2026-12-24 (preview 01:14:19Z, production 01:14:49Z). Initial 1.0.0 build `43222fd5824d` (preview 00:46:15Z, production 00:47:21Z; 250 files, 11,726,338 bytes) and the pre-1.0 build `8b86287d5f97` are saved as complete verified rollback snapshots at `backups/rollback-43222fd5824d.tar.gz` and `backups/rollback-8b86287d5f97.tar.gz`. **Option A:** the owner chose to host the full app (`backend/` + `frontend/`, `docker-compose.yml`); it is not hosted yet because Freebuff Sites serves static files only. See [option-a-host-app.md](option-a-host-app.md), [release-1.0-report.md](release-1.0-report.md), [release-1.0-before-after.md](release-1.0-before-after.md) and [release-1.0-deployment-rollback.md](release-1.0-deployment-rollback.md). Earlier publication records below are historical.

- Build: `.venv/bin/python scripts/build_static_education.py --site-url https://orthoscope-education-y65uyy.freebuff.site` (add `--skip-export` only when reusing the existing `public-demo/education` bundle). The build writes `version.json` with `build_id`, `built_at`, `site_url` and editions; allowed routes are `/`, `/workspace/`, `/learn/`, `/anatomy/`, `/reference/`, `/compare/`, `/about/`, `/feedback/`, `/404/`, `/404.html`, plus `sitemap.xml`, `robots.txt`, `version.json` and `og.png`.
- Worker headers verified with Wrangler: `Content-Security-Policy` (`default-src 'self'`; inline styles/scripts allowed for the static export; `connect-src` adds `ANALYTICS_ORIGIN` only when set), `Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy`, `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Cross-Origin-Opener-Policy: same-origin`.
- Caching: `/_next/static/*` and `/education-data/assets/*` → `public, max-age=31536000, immutable`; `/reference-images/*` → `public, max-age=86400` (these filenames are not content-hashed); HTML/manifest → `no-cache`; `/version.json` and Worker 404/error responses → `no-store`. HTML 404 fallback for navigations; missing raw assets still return 404. `run_worker_first: true` is set in `wrangler.jsonc`.
- Local Worker test: `npx --yes wrangler@4.177.0 dev --config scripts/sites/wrangler.jsonc --port 8799 --ip 127.0.0.1`; restart Wrangler after rebuilding files if needed.
- Private/full-app routes (`/admin`, `/api/*`, `/atlas*`, datasets, docs, experiments, registry, validation, glossary) are not in the static build and return 404. The static edition has no database: feedback falls back to copying the response or opening the visitor's own mail app addressed to the public project email `orthoscope28@gmail.com` (`NEXT_PUBLIC_CONTACT_EMAIL`, set in build `2283f91c0759`), and analytics sends nothing unless the collector variables below are set at build time. Non-empty public config values are included in the build ID, so changing them produces a new build ID.
- Optional public analytics/feedback collector: set `NEXT_PUBLIC_ANALYTICS_ENDPOINT` and `NEXT_PUBLIC_FEEDBACK_ENDPOINT` to an HTTPS FastAPI host, set `ORTHOSCOPE_CORS_ORIGINS` on that API, and set Worker variable `ANALYTICS_ORIGIN` to the same origin before publishing. Full setup, owner `/admin` access and privacy notes: [analytics-access.md](analytics-access.md).
- Release checks: `scripts/check_links.py`, `scripts/uptime_check.py`, `scripts/verify_release.py` and browser suites described in [uptime-monitoring.md](uptime-monitoring.md) and [improvement-cycle-2026-12.md](improvement-cycle-2026-12.md).
- Deployment requires separate owner approval for each release. The 2026-12-23 and 2026-12-24 publications were approved and completed; do not publish or overwrite the live site from this workspace without new approval.

### Publication record — contact-email rebuild (2026-12-24T01:14Z)

Owner approval: the owner approved the 1.0.0 static publication on 2026-12-24; after the initial deploy the owner supplied the project email `orthoscope28@gmail.com` and chosen Option A. The contact-email follow-up was built, tested and published to the same static site. No source was pushed, no secret was uploaded and no external account or purchase was made. Full detail: [release-1.0-deployment-rollback.md](release-1.0-deployment-rollback.md).

| Item | Value |
| --- | --- |
| Public URL | https://orthoscope-education-y65uyy.freebuff.site |
| Preview URL | https://orthoscope-education-y65uyy-preview.freebuff.site |
| Build | `build_id` `2283f91c0759`, `built_at` `2026-12-24T01:09:12Z`; `public-demo/education-build`, 250 files, 11,725,742 bytes, largest file 408,549 bytes; 12 HTML files and 10 sitemap URLs; `/search/`, `/educators/`, `/review/` files; 99 reference files (3,844,075 bytes); email `orthoscope28@gmail.com` on `/about/` and `/feedback/` |
| Preview deploy | Succeeded 2026-12-24T01:14:19.433Z; request ID `orthoscope10emailpreview20261224a1`; operation `001456d1-d6e5-4e45-8ede-435e51b2a881`; uptime 16/16 PASS, links PASS 24 URLs |
| Production deploy | Succeeded 2026-12-24T01:14:49.036Z; request ID `orthoscope10emailproduction20261224a1`; operation `df3691df-9283-4c81-81b6-04c242b8fdc4`; uptime 16/16 PASS, links PASS 25 URLs; email visible on `/about/`; `/feedback/` mailto and copy fallback verified; live Chromium smoke 10 routes passed with 0 site errors and 0 failed responses |
| Rollback snapshot of previous build `43222fd5824d` | Saved before rebuild: 250 files, 11,726,338 bytes; archive `backups/rollback-43222fd5824d.tar.gz` (8,053,770 bytes, SHA-256 `02a3c6d4d8cebd9a24eec2b23e82f682fb3ba03b5dc869faa09a07178c1b7dcf`); extraction matched with `diff -qr` |
| Evidence | `docs/evidence/release-1.0/contact-email-*`, `deployed-email-preview-*.log`, `deployed-email-live-*.log`, `live-version.json`, `rollback-copy-43222fd5824d.txt`; screenshot `screenshots/release-1.0/deployed-live-feedback-email.png` |
| Option A | Owner chose to host the full app; not hosted yet. See [option-a-host-app.md](option-a-host-app.md). |

### Initial publication record — Release 1.0.0 build `43222fd5824d` (2026-12-24T00:47Z; superseded by contact-email rebuild)

Owner approval: the owner approved publication in the conversation on 2026-12-24. Only the default static education edition was deployed; no source was pushed, no secret was uploaded and no external account, purchase, legal agreement or outside contact was made. Full detail: [release-1.0-deployment-rollback.md](release-1.0-deployment-rollback.md).

| Item | Value |
| --- | --- |
| Public URL | https://orthoscope-education-y65uyy.freebuff.site |
| Preview URL | https://orthoscope-education-y65uyy-preview.freebuff.site |
| Build | `build_id` `43222fd5824d`, `built_at` `2026-12-24T00:07:14Z`; `public-demo/education-build`, 250 files, 11,726,338 bytes, largest file 408,549 bytes; 12 HTML files and 10 sitemap URLs; `/search/`, `/educators/`, `/review/` files; 99 reference files (3,844,075 bytes) |
| Rollback snapshot of previous build `8b86287d5f97` | Complete mirror saved before deploy: 219 files, 10,776,893 bytes; archive `backups/rollback-8b86287d5f97.tar.gz` (7,713,381 bytes, SHA-256 `95367303443a0342b06726568ff0d86a106e97fbcc1e43922ac8c2c08d6cbb19`); all 8 old routes verified locally with 0 errors and 0 failed requests |
| Deploy manifest | Root `deploy.json`; Worker module `scripts/sites/orthoscope-static-worker.mjs` (assets only, no secret bindings) |
| Preview deploy | Succeeded 2026-12-24T00:46:15.167Z; request ID `orthoscope10preview20261224a1`; `sites inspect` reported `published: true` |
| Production deploy | Succeeded 2026-12-24T00:47:21.044Z; request ID `orthoscope10production20261224a1`; `sites inspect` reported `published: true` (`deployed_at` 2026-12-24T00:47:21.017Z) |
| Deployed checks | Preview: `version.json` `43222fd5824d`, uptime 16/16 PASS, links PASS 23 URLs, `/search/`, `/educators/`, `/review/` 200, private paths 404, CSP headers present. Production: `version.json` `43222fd5824d`, uptime 16/16 PASS, links PASS 25 URLs, route probes 200/404, headers correct (`no-store` version, reference images `public, max-age=86400`), Chromium live smoke on 10 routes, reference switch and search passed with 0 site errors and 0 failed responses |
| Host-injected beacon | Freebuff Sites/Cloudflare injects an Insights beacon script; the Worker CSP blocks it, causing one blocked-script console message per deployed page. The beacon does not run and sends no request. The previous live build had the same blocked beacon; local preview/Worker show zero console errors. |
| Evidence | `docs/evidence/release-1.0/deployed-preview-uptime.log`, `deployed-preview-links.log`, `deployed-live-uptime.log`, `deployed-live-links.log`, `deployed-live-checks.txt`, `deployed-live-smoke.txt`, `deployed-preview-smoke.txt`, `live-version.json`, `rollback-copy-8b86287d5f97.txt` |
| Not published | Atlas owner preview, `/admin`, `/api/*` and the full app; no public analytics collection or stored feedback inbox (the initial build had no public contact email; the contact-email rebuild adds `orthoscope28@gmail.com`) |

### Publication record (2026-12-23)

Owner approval: the owner asked to publish the new version on 2026-12-23. Only the default static education edition was deployed; no source was pushed and no secret was uploaded.

| Item | Value |
| --- | --- |
| Public URL | https://orthoscope-education-y65uyy.freebuff.site |
| Preview URL | https://orthoscope-education-y65uyy-preview.freebuff.site |
| Build | `build_id` `25a321e89c8d`, `built_at` `2026-12-23T04:35:43Z`; `public-demo/education-build`, 135 files, 7,323,789 bytes; 9 HTML routes (`/`, `/workspace/`, `/learn/`, `/anatomy/`, `/compare/`, `/about/`, `/feedback/`, `/404/`, `/404.html`) plus `sitemap.xml`, `robots.txt`, `version.json`, `og.png`; the live Worker answers `/404.html` with a 307 redirect to `/404` |
| Deploy manifest | root `deploy.json`; Worker module `scripts/sites/orthoscope-static-worker.mjs` (no bindings besides assets) |
| Preview deploy | succeeded 2026-12-23T20:26:00Z; `sites inspect` reported `published: true` |
| Production deploy | succeeded 2026-12-23T20:27:44Z; `sites inspect` reported `published: true` |
| Local Worker test before deploy | `wrangler dev` on 8799: `uptime_check.py` OK (all 13 checks); `check_links.py` local PASS (9 HTML files, 361 internal links, 7 sitemap URLs) |
| Live production checks | New build served about 10 s after deploy: `version.json` matched `25a321e89c8d`; `uptime_check.py --expect-build 25a321e89c8d` OK (13/13); `check_links.py --base-url` PASS (live: 19 URLs, sitemap, canonical/OG, CSP and cache headers); public pages return 200 with CSP; `/admin/`, `/atlas/`, `/api/health`, `/atlas-data/manifest.json` and unknown paths return 404 with `no-store` |
| Live browser smoke (Chromium, 1440×1000) | Home title `OrthoScope | Interactive Musculoskeletal Imaging` and headline `Explore anatomy, one slice at a time.`; workspace renders one synthetic knee canvas; Learn shows 12 lessons; Anatomy shows 54 structures with 3 of 54 viewable; Compare, About (creator Cole Kim, AI-assisted disclosure) and Feedback load; no `/api` requests on public pages; `/admin/` returns 404 and shows no owner console. The host injects a Cloudflare Insights beacon script that the strict CSP blocks; this caused a console CSP error but no page failure or failed site asset. |
| Evidence | `.run/pre_deploy_links.log`, `.run/preview_deploy_uptime.log`, `.run/prod_deploy_uptime.log`, `.run/prod_deploy_links.log` |
| Not published | Atlas owner preview (`public-demo/atlas-preview-build`), `/admin`, `/api/*` and the full app; no public analytics collection or stored feedback inbox (feedback uses a copy fallback; email only when a contact address is configured) |

### Publication record — reference-images update (2026-12-23)

Owner request: fix the Anatomy Explorer load error and add viewable imaging beyond the 3 synthetic knee MRI exams for sharing with doctors and students. Only the default static education edition was deployed; no source was pushed and no secret was uploaded.

| Item | Value |
| --- | --- |
| Public URL | https://orthoscope-education-y65uyy.freebuff.site |
| Preview URL | https://orthoscope-education-y65uyy-preview.freebuff.site |
| Build | `build_id` `8b86287d5f97`, `built_at` `2026-12-23T22:13:27Z`; `public-demo/education-build`, 237 files, 11,168,731 bytes, largest file 408,549 bytes; 10 HTML route entries (`/`, `/workspace/`, `/learn/`, `/anatomy/`, `/reference/`, `/compare/`, `/about/`, `/feedback/`, `/404/`, `/404.html`) plus `sitemap.xml`, `robots.txt`, `version.json`, `og.png`; 97 reference asset and licence files (3,677,581 bytes); atlas absent verified |
| Deploy manifest | root `deploy.json`; Worker module `scripts/sites/orthoscope-static-worker.mjs` (no bindings besides assets) |
| Preview deploy | succeeded 2026-12-23T22:14:54.961Z; `sites inspect` reported `published: true` |
| Production deploy | succeeded 2026-12-23T22:15:58.202Z; `sites inspect` reported `published: true` |
| Local checks before deploy | `bun run typecheck` exit 0; `bun test` 78 pass, 0 fail; pytest reference-images + atlas + anatomy 16 pass; `check_links.py` PASS (10 HTML files, 434 internal links, 8 sitemap URLs); local Worker (`wrangler dev` port 8799): `uptime_check.py --expect-build 8b86287d5f97` OK, `check_links.py --base-url` PASS (20 URLs), `/reference-images/xrays/wrist-dorsoplantar.jpg` returns 200 with `Cache-Control: public, max-age=86400`; local Chromium smoke 30/30 |
| Live production checks | `version.json` matched `8b86287d5f97`; `uptime_check.py --expect-build 8b86287d5f97` OK (14/14); `check_links.py --base-url` PASS (21 live URLs); Chromium smoke 30/30 on preview and production: home, anatomy (36 of 54, no load error), reference gallery (17 selections, CT slider, deep links), workspace link, About credits and mobile overflow; no console, page or failed-response errors after ignoring the host-injected Cloudflare Insights CSP beacon; `/admin/` and `/api/*` return 404 |
| Evidence | `.run/preview_deploy_uptime.log`, `.run/preview_deploy_links.log`, `.run/prod_deploy_uptime.log`, `.run/prod_deploy_links.log`, `.run/reference_gallery_verification_preview.json`, `.run/reference_gallery_verification_prod.json` |
| Not published | Atlas owner preview, `/admin`, `/api/*` and the full app; no public analytics collection or stored feedback inbox |

## What can be deployed publicly

A public deployment should run in **demo mode**. It exposes the synthetic development fixture and the stored synthetic experiment results, and nothing restricted.

| Mode | `ORTHOSCOPE_MODE` | Who can see restricted data | Use |
| --- | --- | --- | --- |
| Public demo | `demo` (default) | Nobody | Public URL |
| Local research | `research` on a machine you control | Direct local requests, or holders of `X-Research-Token` | Running experiments and viewing authorized data |

Do not run research mode on a public host without `ORTHOSCOPE_RESEARCH_TOKEN`, and do not place restricted data on a public host at all unless the dataset agreement permits it.

## What the public website needs

OrthoScope runs two server processes:

1. **API** (Python / FastAPI, port 8000): serves synthetic cases, experiment records, analytics and feedback. Analytics and feedback live in SQLite under `data/`.
2. **Web interface** (Next.js 15, port 3000): renders the pages and forwards `/api/*` requests to the API at request time. `BACKEND_URL` is read on every request, so the same web image works with any API address and changing the API URL needs no rebuild.

Use a host that runs Docker containers and gives the API a writable location for `data/`. Static-only hosts and Cloudflare-Workers-only hosts cannot run the FastAPI service. Every host sets its own port through `PORT` (Render, Railway, Fly.io); the API entrypoint, `next start` and Docker Compose all honour it.

Canonical links, Open Graph image URLs, `robots.txt`, `sitemap.xml` and JSON-LD use `SITE_URL` when it is set and otherwise the request host (`X-Forwarded-Host` or `Host`, preferring a public hostname over a private address, with `X-Forwarded-Proto` for http/https). Most hosts (Render, Fly.io, Railway, Caddy, nginx) forward the public hostname, so a fresh deployment gets correct absolute URLs with no extra configuration. Set `SITE_URL=https://your.domain` to pin a custom domain, or when your proxy rewrites the `Host` header so requests carry only an internal address.

## Demo artifacts for the full public demo

Experiment records and model files are gitignored because they can contain restricted data. A fresh checkout, and a fresh container, therefore has the synthetic image fixture only: the Experiments, Model Comparison and explanation-overlay pages show honest empty states.

To ship the 17 synthetic experiments (15 full-suite + 2 quick-profile), model cards, comparisons and stored explanation maps, build the synthetic-only bundle locally before the container build:

```bash
python scripts/prepare_public_demo.py
```

The script writes `public-demo/experiments/`, `public-demo/models/` and `public-demo/MANIFEST.json` (17 synthetic experiments = 15 full-suite + 2 quick-profile, 17 model cards, 1513 files, 93.9 MB; gitignored, only `public-demo/README.md` is tracked). It copies only experiments whose `run.json` has `dataset.synthetic: true`, verifies registry/directory/run ids, filters the experiment and model registries to those runs, records SHA-256 and byte size for every payload file in manifest v2, builds in a staging folder and swaps atomically (keeping the prior bundle as `public-demo.previous/`), and leaves out checkpoints, weight files (`*.pt`), SVG duplicates of figures, logs, datasets and databases. If no synthetic experiment exists, it stops with an error instead of writing an empty bundle. `pytest tests/test_public_demo_bundle.py` checks these rules.

The API `Dockerfile` copies `public-demo/` into the image. On first start, `docker-entrypoint.sh` copies missing files into `/app/experiments` and `/app/models` and generates the synthetic image fixture (`ORTHOSCOPE_AUTO_SYNTHETIC=1`). `data/synthetic` and the SQLite file are created inside the container; there is no patient data.

## Local production build (without Docker)

```bash
# API (terminal 1)
ORTHOSCOPE_OWNER_TOKEN="$(openssl rand -hex 32)" uvicorn backend.main:app --host 0.0.0.0 --port 8000

# Web interface (terminal 2)
cd frontend
bun install --frozen-lockfile
bun run build
BACKEND_URL=http://127.0.0.1:8000 bun run start
```

Prerequisites: Python 3.12 environment from `requirements.txt`, Bun (or Node.js 20+). To generate the synthetic fixture and the experiment artifacts that the demo shows, follow [reproduction.md](reproduction.md).

## Docker Compose (full local demo)

```bash
python scripts/prepare_public_demo.py                 # optional but recommended; adds the 15 synthetic runs
export ORTHOSCOPE_OWNER_TOKEN="$(openssl rand -hex 32)"   # for the owner console at /admin
docker compose up --build
```

- API: `http://localhost:8000`, web: `http://localhost:3000`.
- `ORTHOSCOPE_MODE` defaults to `demo`. The compose file also passes `ORTHOSCOPE_RESEARCH_TOKEN`, `ORTHOSCOPE_GITHUB_URL` and `SITE_URL` from your shell or a local `.env` file.
- The web container reaches the API at `http://api:8000` through `BACKEND_URL`.
- Host folders `data/`, `experiments/`, `models/` are bind-mounted so runs generated on the host stay visible. Files in those folders take priority over the bundled demo artifacts.

## Public hosting with a Docker host (Fly.io, Railway, a VPS)

This path gives the full public demo, including the synthetic experiment pages and overlay.

1. Prepare the demo bundle from your checkout: `python scripts/prepare_public_demo.py`.
2. Build and launch two services from this checkout (not from a Git mirror that omits the gitignored bundle):
   - API: context = repository root, Dockerfile = `Dockerfile`. Set `ORTHOSCOPE_MODE=demo`, `ORTHOSCOPE_OWNER_TOKEN` (long random value, kept secret), `ORTHOSCOPE_GITHUB_URL`, and optionally `SITE_URL`.
   - Web: context = `frontend/`, Dockerfile = `frontend/Dockerfile`. Set `BACKEND_URL` to the API's public URL, for example `https://orthoscope-api.example.org` (or use the host's private service address), and optionally `SITE_URL`.
3. Give the API service a writable location for `/app/data`. A persistent volume mounted at `/app/data` keeps analytics and feedback across restarts and deploys. Do not mount volumes over `/app/experiments` or `/app/models`; those contain the bundled demo artifacts.
4. The container runs as user `appuser` (uid 10001). If you attach a volume, make sure uid 10001 can write to it (`chown` it once from the host or run an init step). Otherwise the API cannot open `data/orthoscope.db`.
5. Open the web URL and run the smoke checks below.

Notes:

- The web service does not need a persistent disk. It only renders pages and proxies API calls.
- `ORTHOSCOPE_MODE` must stay `demo` on a public host. Never put restricted datasets on it.
- The SQLite file is `data/orthoscope.db` inside the API container. Back it up if the analytics history matters.

## Render (Git-based deployment)

Render builds from a Git repository and runs Docker web services. The steps below are a guide; check the current Render dashboard labels. For the owner's current Option A next steps and requirements, see [option-a-host-app.md](option-a-host-app.md).

1. Put the repository on GitHub. Do not commit `data/`, `models/` checkpoints, `public-demo/experiments/`, `public-demo/models/`, `.env` or `*.db` (the `.gitignore` already excludes them).
2. **API**: create a Web Service from the repository with the Docker runtime, root Dockerfile `Dockerfile`, and health check path `/api/health`. Add environment variables:
   - `ORTHOSCOPE_MODE=demo`
   - `ORTHOSCOPE_OWNER_TOKEN` = a long random secret (needed for `/admin`; the site works without it but the console stays closed)
   - `ORTHOSCOPE_GITHUB_URL` = your repository URL
   - optional `SITE_URL`
   Add a persistent disk mounted at `/app/data` if you want analytics and feedback to survive restarts and deploys. Persistent disks need a paid instance type; on the free instance type storage is ephemeral and counts reset on restart or deploy.
3. **Web**: create a second Web Service with Docker runtime, root directory `frontend`, Dockerfile `Dockerfile` (the Dockerfile path is relative to the root directory, which contains `frontend/.dockerignore`). Set `BACKEND_URL` to the API's public URL (for example `https://orthoscope-api.onrender.com`) and `SITE_URL` to the web service URL or your custom domain. No disk is needed. Set `SITE_URL` before the build: Render passes service environment variables to Docker builds as build args, `frontend/Dockerfile` declares `ARG SITE_URL`, and `robots.txt`/`sitemap.xml` are generated at build time (without it they contain `http://localhost:3000`). `NEXT_PUBLIC_CONTACT_EMAIL` is baked into the browser bundle at build time; the Dockerfile defaults it to `orthoscope28@gmail.com`, and you can override it with the Docker build arg `NEXT_PUBLIC_CONTACT_EMAIL`. Setting only a runtime environment variable will not change the built pages.
4. Git-based builds do not include the gitignored `public-demo/` bundle. The site works: the anatomy explorer, dataset library, synthetic case viewer, feedback and owner console are available, while the Experiments, Model Comparison and explanation-overlay pages show empty states. For the full demo with the 15 synthetic runs, deploy on a Docker host as described above.

## Environment variables

| Variable | Default | Purpose |
| --- | --- | --- |
| `ORTHOSCOPE_MODE` | `demo` | `demo` or `research` |
| `ORTHOSCOPE_RESEARCH_TOKEN` | unset | Secret for `X-Research-Token` |
| `ORTHOSCOPE_OWNER_TOKEN` | unset | Secret for `X-Owner-Token` (owner console `/admin`). Unset means the console is closed (`owner_token_not_configured`) |
| `ORTHOSCOPE_CORS_ORIGINS` | `http://localhost:3000,http://127.0.0.1:3000` | Allowed browser origins |
| `ORTHOSCOPE_DATA_DIR` | `data` | Base directory for local datasets |
| `ORTHOSCOPE_DB_PATH` | `data/orthoscope.db` | SQLite file for analytics and feedback |
| `ORTHOSCOPE_EXPERIMENTS_DIR` | `experiments` | Experiment records and artifacts |
| `ORTHOSCOPE_MODELS_DIR` | `models` | Registered model cards and registry |
| `ORTHOSCOPE_GITHUB_URL` | placeholder | Repository link on the About page |
| `ORTHOSCOPE_AUTO_SYNTHETIC` | `1` | Generate the synthetic fixture on first container start when missing |
| `ORTHOSCOPE_RATE_LIMIT_EVENTS_PER_MIN` | `300` | Analytics events per minute per client address |
| `ORTHOSCOPE_RATE_LIMIT_FEEDBACK_PER_HOUR` | `20` | Feedback submissions per hour per client address |
| `ORTHOSCOPE_CLASSROOM_CLOSED_RETENTION_DAYS` | `30` | Days to keep a closed OrthoScope Classroom before purging its classroom, participant and answer rows (minimum 1) |
| `BACKEND_URL` (web) | `http://127.0.0.1:8000` | API origin used by the web server's `/api/*` proxy (read at request time) |
| `SITE_URL` (web, optional; build arg for sitemap/robots) | request host | Public origin for canonical links, Open Graph, JSON-LD, and (at build time) `sitemap.xml` and `robots.txt` |
| `NEXT_PUBLIC_CONTACT_EMAIL` (web build arg) | `orthoscope28@gmail.com` | Public contact email on About and the feedback mail-app fallback; read at build time only |
| `NEXT_PUBLIC_ANALYTICS_ENDPOINT` / `NEXT_PUBLIC_FEEDBACK_ENDPOINT` (web build args) | empty | Optional external collector origins; read at build time only |
| `PORT` | `8000` (API) / `3000` (web) | Port set by most hosting platforms |

Generate secrets with a password manager or `openssl rand -hex 32`. Keep them in the hosting provider's secret settings or a local `.env` file. Never commit them.

## Reverse proxy (HTTPS)

Put the Next.js server and the API behind one HTTPS reverse proxy, for example Caddy or nginx, so that `/api/*` and the pages share one origin. The web server already proxies `/api/*`, so the simplest layout exposes only the web service:

```
orthoscope.example.org {
    reverse_proxy 127.0.0.1:3000
}
```

If the proxy sends `/api/*` directly to the API instead, the browser still uses the same origin:

```
orthoscope.example.org {
    handle /api/* {
        reverse_proxy 127.0.0.1:8000
    }
    handle {
        reverse_proxy 127.0.0.1:3000
    }
}
```

With this layout the browser calls `/api/...` on the same origin. Set `ORTHOSCOPE_CORS_ORIGINS=https://orthoscope.example.org` if the frontend calls the API directly.

Notes:

- The API sees proxied requests as coming from the proxy. The bundled Next.js proxy sets `X-Forwarded-For` (the caller address, or `unknown` when the front host does not pass one), `X-Forwarded-Host` and `X-Forwarded-Proto` on every forwarded request, so the direct-local research bypass does not apply to them and rate limits are counted per visitor, not per site. For OrthoScope Classroom, create/join limits use the first `X-Forwarded-For` address when present, while student state/answer calls use a hash of the participant token and teacher calls use a hash of the teacher key, so a whole class behind one proxy or school NAT is not collapsed into a single bucket. Keep the API in demo mode on a public host.
- The proxy must pass the `X-Owner-Token`, `X-Research-Token`, `X-Classroom-Key` and `X-Participant-Token` headers to `/api/*` unchanged. Do not log request headers.
- The owner console is at `https://orthoscope.example.org/admin`. The token is entered there and kept only in the browser tab's `sessionStorage`.
- SQLite lives on a persistent volume (`data/orthoscope.db`). Back it up if the analytics history matters to you.

## Persistent data

| Path | Content | Backup? |
| --- | --- | --- |
| `data/orthoscope.db` | Anonymous analytics events and private feedback | Yes, if you want to keep history |
| `experiments/`, `models/` | Reproducible research artifacts shown by the demo (synthetic-only when they come from `public-demo/`) | Optional; they can be regenerated |
| `data/synthetic/` | Synthetic fixture requested by the public demo | Optional; regenerate with the command in `README.md` |

Container restarts keep these paths when they are mounted volumes.

## Public demo checklist

- [ ] `ORTHOSCOPE_MODE=demo`
- [ ] `ORTHOSCOPE_OWNER_TOKEN` set to a long random value (or left unset to close the console)
- [ ] `ORTHOSCOPE_GITHUB_URL` set to the real repository URL
- [ ] Synthetic fixture generated and summary written (`python -m research.prepare_data --config configs/synthetic_mrnet.yaml --full`)
- [ ] Demo bundle prepared (`python scripts/prepare_public_demo.py`) and included in the API image, or you accept the empty experiment states
- [ ] No restricted dataset under `data/`
- [ ] `/api/health` returns `mode: demo`
- [ ] `/admin` asks for a token and refuses a wrong one
- [ ] Feedback form stores an entry and it appears in the owner console (statuses: received, under review, implemented, declined)
- [ ] `/workspace?overlay=1` opens a synthetic case with a stored explanation overlay
- [ ] `/about` shows the "What is real right now" panel and the "Do not count my visits" button
- [ ] Analytics events appear in `/admin` after a normal browser visit; automated browsers are not counted

## Verify a public deployment

```bash
# API health and mode
curl -s https://your-web-host/api/health

# Public discovery files (URLs should use your public origin, or SITE_URL)
curl -s https://your-web-host/robots.txt
curl -s https://your-web-host/sitemap.xml

# Canonical link and structured data in the HTML
curl -s https://your-web-host/anatomy | grep -o '<link rel="canonical"[^>]*>'
curl -s https://your-web-host/ | grep -o 'application/ld+json'

# Owner routes must refuse requests without the token
curl -s -o /dev/null -w '%{http_code}\n' https://your-web-host/api/owner/analytics
```

Opening the site in a normal browser and checking `/admin` (after a visit from a second browser or device) is the simplest end-to-end test of analytics.

## Demo campaign tags

To see which video or post brings visitors, link to the site with a campaign tag, for example `https://your-site/?ref=youtube-short-1` or `?utm_source=reddit`. The tag is kept for that browser tab and counted as `campaign` in the owner console (Campaign referrals panel). It contains no personal data.

## CI

`.github/workflows/ci.yml` runs two jobs on push and pull request: Python tests (`pytest`) and frontend tests, type-check and production build (`bun test`, `bun run build`). CI has not been run on GitHub from this workspace; the commands pass locally.

---

## Static educational edition and Freebuff Sites

This is the path for a public, read-only educational beta with **no Python API, database or Docker at runtime**. The owner approved publishing the **default public build only** (`public-demo/education-build`, without the atlas) on 2026-12-22; it is live at **https://orthoscope-education-y65uyy.freebuff.site**. The atlas owner preview is not published. The 2026-12-22 record below is historical; the current live build and checks are in the **Publication records (2026-12-24 and 2026-12-23)** above.

### Publication record (2026-12-22)

| Item | Value |
| --- | --- |
| Public URL | **https://orthoscope-education-y65uyy.freebuff.site** |
| Preview URL | https://orthoscope-education-y65uyy-preview.freebuff.site |
| Site name / ID | OrthoScope Education · `6f5d2f5e-3a0f-4c4e-9d0b-2a7c9e1b3c4d` |
| Deployment manifest | `deploy.json` at the repository root |
| Worker module | `scripts/sites/orthoscope-static-worker.mjs` (serves `env.ASSETS`; missing pages get the exported 404 page with status 404) |
| Local Worker test config | `scripts/sites/wrangler.jsonc` — run with `npx --yes wrangler@4.177.0 dev --config scripts/sites/wrangler.jsonc --port 8799 --ip 127.0.0.1` (use Node; Bun's `--bun` flag fails Worker request forwarding) |
| Assets directory | `public-demo/education-build` — 120 files, 6,829,316 bytes; built with `--site-url https://orthoscope-education-y65uyy.freebuff.site`; no Slice atlas route, data/pack, viewer, link or JavaScript bundle |
| Published environments | preview and production (`published: true` for both) |

- Before deploy, the same worker and assets were tested locally with `wrangler dev` (workerd) using the shipped `scripts/sites/wrangler.jsonc` (same `env.ASSETS` binding and asset flags). The default static browser suite passed **119/119** on the rebuilt assets.
- Preview and production deployments succeeded. `sites inspect` reported `published: true`. Live checks on the public URL confirmed:
  - Every public page has a canonical link, Open Graph URL and JSON-LD block that point at the production origin.
  - `/`, `/workspace/`, `/workspace/?tour=1`, `/learn/`, `/anatomy/?q=finger` and `/compare/` load; the workspace canvas, tour, learn exercise, anatomy result and matched quick comparison render with no `/api` requests and no failed assets.
  - `/atlas/`, `/atlas-data/manifest.json`, `/admin/`, `/feedback/` and an unknown path return **404** with the static 404 page and no atlas content.
  - Public pages have no Slice atlas links, route, viewer, data or JavaScript bundle. The word “atlas” appears only in generic non-atlas copy/compatibility fields (for example “not an anatomical atlas”, `"atlas": []`, `dataset_id: "fracatlas"`). Mobile home at 390×844 has no horizontal overflow.
  - Not included: `/sitemap.xml` (the static export has no sitemap route) and app-level `/robots.txt` (the host serves its injected robots file).
- Only the default public build was uploaded. The atlas owner-preview build (`public-demo/atlas-preview-build`) is **not** published. No secrets, `.env`, database, source ZIP or repository root were uploaded; the site has static assets only (no other bindings).
- **Redeploy:** rebuild `public-demo/education-build` (`.venv/bin/python scripts/build_static_education.py --skip-export --site-url https://orthoscope-education-y65uyy.freebuff.site`), rerun the local checks, then deploy through the Sites panel or with `sites deploy` using `manifestPath: "deploy.json"` for preview, then production. Keep the previous good build outside the repo for rollback.
- **Take offline:** use the Sites panel to unpublish/delete the site, or set `published=false`. No server database or user data needs rollback.

### What is exported

- `scripts/export_education_demo.py` builds `public-demo/education/` from the **quick-profile synthetic fixture only**. It exports 3 allowlisted cases (`synthetic-mrnet-quick:test:142` sample, `:148` guided sample, `:151` capability example), 2 quick models (`quick-attn-resnet-mean@v1` = `exp-0018`, `quick-attn-resnet-gated@v1` = `exp-0019`), 12 verified explanations with exact model inputs, raw/preprocessed slices, one lesson (`overlay`), and one matched comparison (`exp-0018` vs `exp-0019`, split `test`, primary label `acl`).
- The bundle contains `manifest.json` (schema `orthoscope-education-manifest/1`), per-asset SHA-256 and byte sizes, provenance and limitations, and `size-report.json`: **72 hashed assets, 4,906,124 bytes**, largest asset 154,794 bytes (74 files including the two JSON metadata files). Anatomy carries synthetic knee example-case links on mapped structures.
- Fail-closed checks run at export and build time: API identity/mode, shapes, base64 lengths, alignment manifests, retained source indices, model-input digests, comparison alignment, hashes, and size limits.
- The exporter refuses private, admin, feedback, analytics-write and runtime routes. Static capabilities links point only to exported URLs.

### Build the static site

```bash
# From the repository root, with the Python virtualenv available:
.venv/bin/python scripts/build_static_education.py

# Reuse the existing verified export instead of re-exporting:
.venv/bin/python scripts/build_static_education.py --skip-export

# Bake a public origin into canonical/Open Graph metadata (optional):
.venv/bin/python scripts/build_static_education.py --site-url https://your-public-origin.example
```

The script temporarily sets `NEXT_PUBLIC_EDUCATION_STATIC=1`, builds with `output: "export"` and `trailingSlash: true`, moves runtime/private routes (`about`, `admin`, `api`, `datasets`, `docs`, `experiments`, `feedback`, `glossary`, `registry`, `robots.txt`, `sitemap.xml`, `validation`) out of the route tree with a recovery journal, restores them in `finally` (and after an interrupted run), and verifies the output.

Observed result on 2026-12-22:

| Artifact | Result |
| --- | --- |
| Output directory | `public-demo/education-build/` |
| Route allowlist | `/`, `/workspace/`, `/learn/`, `/anatomy/`, `/compare/`, `/404/`, `/404.html` |
| Files / bytes | **120 files, 6,829,316 bytes** (with `site_url` metadata) |
| Largest file | `_next/static/chunks/349-17da4b83020290eb.js` — **408,549 bytes** |
| Source scan | Pass for its defined scope: built HTML/JS/TXT has no localhost/dev ports, owner API paths or owner-token headers (framework polyfill literals excluded). Inactive route-name strings (for example `/feedback`, `/registry`) can remain in framework JS chunks; those routes are absent and return 404, and no HTML link points to them. |
| Route check | Pass — only allowlisted routes present |
| Report | `public-demo/education-build-report.json` |
| Freebuff limits | Single asset limit 9,512,842 bytes; file-count limit 20,000 — both met with wide margin |

If `--site-url` is not given, static pages omit canonical, Open Graph image and JSON-LD URLs rather than baking `localhost` links. Set `--site-url` once the public origin is known and rebuild.

### Preview locally

```bash
# Stop the API on port 8000 first if you want to prove no API is needed.
python3 -m http.server 3000 --directory public-demo/education-build
# Open http://127.0.0.1:3000/
```

In this pass the static site was tested with the API on port 8000 stopped: **119/119 browser checks passed** (clean routes, no `/api` or external requests, no console/page errors, 390×844 and 375×667 mobile, tablet 768×1024, desktop 1366×768, light/dark, 200% zoom no horizontal overflow, full guided walkthrough, quiz, resume/Escape/restart/Replay, unavailable heatmap fail-closed, verified heatmap example, Learn wrong→correct, Compare quick pair, Anatomy “finger” search, 404). `docs/feature-status.md` lists the evidence and screenshots.

### Owner-preview Slice atlas build (off by default)

The private-preview Slice atlas is **not** in the default public static build. The owner-preview build is a separate output directory with its own report and a build-time switch, so the two outputs can sit side by side and be checked independently. Full details are in `docs/atlas.md`.

```bash
# Default public build: atlas excluded (unchanged hero and routes).
.venv/bin/python scripts/build_static_education.py --skip-export
#   -> public-demo/education-build/ + public-demo/education-build-report.json

# Owner-preview build: separate folder, includes /atlas/ and /atlas-data/.
.venv/bin/python scripts/build_static_education.py --skip-export --atlas-preview \
    --out-dir public-demo/atlas-preview-build \
    --report public-demo/atlas-preview-build-report.json
```

- `--atlas-preview` (or `ORTHOSCOPE_ATLAS_PREVIEW=1`) verifies `atlas/manifest.json`, stages only verified preview files into `frontend/public/atlas-data/`, sets `NEXT_PUBLIC_ATLAS_PREVIEW=1`, keeps `/atlas/` in the route allowlist, and checks the output with `verify_atlas.py --check-preview`. The staging folder is removed in `finally` even after a failure.
- Without the switch, the build uses the old Home hero and route allowlist, folds the compile-time atlas switch to off, swaps atlas-only libraries for public stubs (`frontend/lib/atlas.public-stub.cjs`, `frontend/lib/anatomyViews.public.ts`), moves the `atlas` route aside with the other private routes, and runs `verify_atlas.py --check-public`. The build fails if the output has an `/atlas/` route or `/atlas-data/` folder, an HTML atlas link, keyword or copy, an atlas data path, label or copy in JavaScript, a file whose SHA-256 matches an atlas pack, or a text asset that embeds a manifest pack/source checksum. Public HTML and JavaScript ship no atlas library or copy.
- Packs are emitted as opaque `atlas-data/packs/<id>.gz` (`application/octet-stream`, no `Content-Encoding`); the static server must not add one. `.gz` files and the generated preview folder are gitignored and excluded from the source ZIP.

Observed 2026-12-22:

| Output | Routes | Files / bytes | Largest file | Atlas check |
| --- | --- | --- | --- | --- |
| `public-demo/education-build/` (default, with public `site_url`) | `/`, `/workspace/`, `/learn/`, `/anatomy/`, `/compare/`, `/404/`, `/404.html` | 120 files, 6,829,316 bytes | `_next/static/chunks/349-17da4b83020290eb.js` (408,549 bytes) | `atlas_enabled: false`, 0 routes, 0 assets, private pack bytes `absent`; `--check-public` pass |
| `public-demo/atlas-preview-build/` (owner switch) | previous routes + `/atlas/` | 136 files, 11,432,664 bytes | `atlas-data/packs/thorax.gz` (3,749,646 bytes) | 7 entries (2 CT volumes, 5 bone models), 4,494,351 pack bytes; `--check-preview` pass |

Local preview without the API: run `python3 scripts/serve_static.py public-demo/atlas-preview-build 3101` (shipped read-only helper that serves `.gz` as `application/octet-stream` without `Content-Encoding`; serve `public-demo/education-build` the same way on port 3102 for the default build), then open `/atlas/?study=thorax`, `/atlas/?study=index`, `/atlas/?study=foot`, `/anatomy/` or `/`. The default public build was again verified with **119/119** existing static browser checks and the atlas preview with **201/201** integration checks; the full app passed **112/112** existing checks. Atlas entries are all `private` and `unreviewed`; this preview is not approved for public display. Static analytics is off and the atlas provenance panel says so.

### Publication checklist (completed for the public link above; kept for redeploys)

1. **Approve publication and confirm scope.** Publish only the static educational edition: synthetic quick-profile data, no real patient images, no accounts, no feedback, no analytics writes, no admin. Do not upload `.env`, `data/`, `experiments/`, `models/`, `public-demo.previous/`, `orthoscope-research-source.zip` or the repository root as a site.
2. **Rebuild from the final tree.** Run `.venv/bin/python scripts/build_static_education.py` (optionally with `--site-url` if the final origin is already known). Confirm the JSON summary reports `route_allowlist_check: "pass"`, `runtime_or_private_reference_scan: "pass"`, and the expected file/byte counts in `public-demo/education-build-report.json`.
3. **Verify the output before upload.** Check `public-demo/education-build/index.html`, `workspace/index.html`, `learn/index.html`, `anatomy/index.html`, `compare/index.html`, `404.html` and `education-data/manifest.json` exist. Optionally serve it locally with `python3 scripts/serve_static.py public-demo/education-build 3102` (as in the owner-preview section above) and confirm the API is not required and the browser network tab shows no `/api` requests.
4. **Check secrets and private routes.** Confirm `.env` is not in `public-demo/education-build`, no owner token or backend URL appears in the built files, and no `admin/`, `feedback/`, `api/`, `experiments/`, `datasets/`, `registry/`, `docs/`, `validation/` route or link exists in the bundle.
5. **Review the root `deploy.json` and test the Worker locally.** The root manifest points at `scripts/sites/orthoscope-static-worker.mjs` and the asset folder `public-demo/education-build`. Test it with `npx --yes wrangler@4.177.0 dev --config scripts/sites/wrangler.jsonc --port 8799 --ip 127.0.0.1` (Node, not Bun's `--bun` flag): `/`, `/workspace/`, `/learn/`, `/anatomy/`, `/compare/` return 200; `/atlas/`, `/admin/`, `/api/health` and unknown paths return 404; missing `/_next/` and `/education-data/` files stay raw 404. Freebuff Sites’ native Next target requires Next 16.4.1+; this project uses Next 15.5.31, so do **not** point a Next build target at the repository.
6. **Respect Freebuff limits.** Maximum single asset 9,512,842 bytes (current largest 408,549 bytes) and maximum 20,000 files (current 250 files). If a future rebuild grows past a limit, the build fails or the upload will reject; trim or split assets rather than bypassing validation.
7. **Publish from the Freebuff UI or tool** once you have reviewed the built directory. This was done on 2026-12-22 for the default public build only; verify `sites inspect` shows `published: true` before sharing a link.
8. **Bake the public origin after the first publish (done on 2026-12-22).** The default build was rebuilt with `.venv/bin/python scripts/build_static_education.py --skip-export --site-url https://orthoscope-education-y65uyy.freebuff.site`, rechecked (119/119 static browser checks; canonical, Open Graph URL and JSON-LD verified live), and redeployed to preview then production. On a future site, do the same once the assigned HTTPS origin is known so metadata uses the public URL. Never bake a `pv-…freebuff.site` preview host or `localhost` into the published bundle.
9. **Post-publish smoke check (done on 2026-12-22):** `/`, `/workspace/?tour=1`, `/learn/`, `/anatomy/?q=finger`, `/compare/`, and missing/private paths were opened on the public URL. Confirmed: static title, “Simulated scan · education only” label, canonical/Open Graph/JSON-LD production URLs, no sign-in/feedback/admin links, no `/api` requests or failed assets, 404 for `/atlas/`, `/atlas-data/manifest.json`, `/admin/`, `/feedback/` and unknown paths, no Slice atlas content, and no horizontal overflow on mobile home at 390×844.
10. **If anything is wrong:** use the Freebuff Sites panel to unpublish or delete the site immediately (or republish the previous `public-demo/education-build` copy kept outside the repository). This static edition has no server database or user data to roll back. Then fix, rebuild, rerun the local checks and republish through the same steps.

### Updating and unpublishing later

- **Update:** rebuild `public-demo/education-build` from the new tree, inspect the report, and deploy again through the Freebuff Sites panel or `sites deploy` with `manifestPath: "deploy.json"`. Keep a copy of the previous good build outside the repo if you need instant rollback.
- **Unpublish/delete:** use the Freebuff Sites panel’s unpublish/delete action for the site. No API, database, cron or container is attached to the static edition.
- **Owner analytics and `/admin` are not part of the static edition.** They require the full two-process demo deployment (API + web proxy) with `ORTHOSCOPE_OWNER_TOKEN` set only in the server environment; see the rest of this guide and `docs/owner-guide.md`. Never place the owner token, `.env`, SQLite database or private feedback in the static bundle.

### Static edition release blockers

- Human pilot and accessibility review have not happened (`docs/pilot-writeup.md` records 0 participants).
- No real-data permissions; all exported images are synthetic phantoms.
- No Docker verification (not needed for the static edition, still required for the container path).
- The live public build at https://orthoscope-education-y65uyy.freebuff.site serves release 1.0.0 contact-email rebuild `2283f91c0759` (deployed 2026-12-24T01:14:49Z after owner approval; 12 HTML files, 10 sitemap URLs, 250 files, `/search/`, `/educators/`, `/review/`, and the public project email `orthoscope28@gmail.com` on `/about/` and in the `/feedback/` mail-app fallback). Initial 1.0.0 build `43222fd5824d` and older build `8b86287d5f97` are saved as complete verified rollback snapshots (`backups/rollback-43222fd5824d.tar.gz`, `backups/rollback-8b86287d5f97.tar.gz`). The atlas owner preview is not published and remains blocked on rights and qualified-reader review.
- Owner analytics and stored feedback are still unavailable on the static host (no server or database); they need an external collector or the full-app host. The owner chose **Option A** (host the full app; code in `backend/` + `frontend/` with `docker-compose.yml`), but it is not hosted yet because Freebuff Sites serves static files only. See `docs/option-a-host-app.md` and `docs/analytics-access.md`.
