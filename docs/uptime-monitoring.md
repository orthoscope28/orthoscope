# Uptime monitoring and broken-link checks

Prepared 2026-12-23. No external monitoring account was created and no third party was contacted.

## Tools in this repository

| Tool | What it does | Command |
| --- | --- | --- |
| `scripts/check_links.py` | Crawls the exported static HTML for broken internal links, links to full-app-only routes, missing root files (`version.json`, `robots.txt`, `sitemap.xml`, `404.html`), sitemap entries and robots rules. With `--base-url` it also probes the live site: sitemap URLs, public routes, 200/404 status, CSP header and cache headers. | `python scripts/check_links.py` or `python scripts/check_links.py --base-url https://orthoscope-education-y65uyy.freebuff.site` |
| `scripts/uptime_check.py` | One-shot smoke check for a cron job or external monitor. Checks home, workspace, learn, anatomy, reference, compare, search, educators, about, feedback, `version.json`, `robots.txt`, `sitemap.xml`, a missing path (expect 404), `/admin` and `/api/owner/analytics` (expect 404 on the static site), headers and a marker on each page. Optional `--expect-build <build_id>` detects a stale deployment. `--full-app` also checks `/api/health`. It does not check the `/review/` packet files; curl those separately (expect 200). Exit code 0 = healthy. | `python scripts/uptime_check.py https://orthoscope-education-y65uyy.freebuff.site --expect-build <id>` |

Both scripts use only the Python standard library. They send no cookies, no visitor identifier and no analytics events. `check_links.py --check-external` can optionally send HEAD requests to external links found in the static HTML; external sites may block `HEAD` and are then reported as warnings, not failures.

## Checklist per release

1. `python scripts/build_static_education.py --site-url https://orthoscope-education-y65uyy.freebuff.site`
2. `python scripts/check_links.py` (expect PASS; on the current 1.0.0 contact-email rebuild `2283f91c0759`: 12 HTML files, 683 internal links, 10 sitemap URLs; unchanged from initial build `43222fd5824d`)
3. Local Worker: start Wrangler on port 8799 and run `python scripts/uptime_check.py http://127.0.0.1:8799 --expect-build <build_id>` (expect OK)
4. After owner-approved deployment: `python scripts/check_links.py --base-url https://orthoscope-education-y65uyy.freebuff.site` and `python scripts/uptime_check.py https://orthoscope-education-y65uyy.freebuff.site --expect-build <build_id>` (done on 2026-12-23 for the reference-images build `8b86287d5f97`: uptime OK 14/14 and live links PASS 21 URLs; logs `.run/prod_deploy_uptime.log`, `.run/prod_deploy_links.log`; repeated on 2026-12-24 for initial release 1.0.0 build `43222fd5824d` (preview 16/16, 23-URL links PASS; live 16/16, 25-URL links PASS) and for the contact-email rebuild `2283f91c0759` (deployed 01:14:19Z / 01:14:49Z; preview uptime 16/16, 24-URL links PASS; live uptime 16/16, 25-URL links PASS; logs in `docs/evidence/release-1.0/deployed-email-*.log` and `deployed-*.log`); repeat and record the result for each new build)
5. Check `version.json` shows the new `build_id` and `built_at`, and that HTML uses `Cache-Control: no-cache`, hashed `/_next/static/*` and `/education-data/assets/*` use `public, max-age=31536000, immutable`, and `/reference-images/*` uses `public, max-age=86400`.
6. Curl `/review/orthoscope-medical-review-packet.md` and `/review/orthoscope-review-register.csv` (expect 200) and confirm `/experiments/`, `/models/`, `/registry/`, `/.env` return 404; `uptime_check.py` does not cover these paths.

## External monitor setup (not created; owner decision)

Freebuff Sites has no built-in alerting in this workspace. If the owner approves an external uptime monitor (for example a free HTTP monitor such as UptimeRobot, Better Stack or a self-hosted cron with email), configure it as follows.

| Setting | Value |
| --- | --- |
| Monitor type | HTTP(S) keyword or status check |
| URL | `https://orthoscope-education-y65uyy.freebuff.site/` (static site) or `https://<domain>/api/health` (full app) |
| Expected status | 200 |
| Keyword (static home) | `Explore human anatomy, one image at a time.` |
| Keyword (full app health) | `"status":"ok"` |
| Interval | 5 minutes |
| Timeout | 10 seconds |
| Alert after | 2 consecutive failures |
| Alert contacts | An owner-controlled inbox or chat the owner chooses; never a public channel |
| Regions | At least two regions if the plan allows |
| Request headers | Default only; do not add cookies or tokens to a public monitor |

Additional monitors if the site grows:

- `/workspace/` expected 200 with keyword `Loading viewer workspace`
- `/version.json` expected 200 and `no-store`; compare `build_id` with the release record
- SSL certificate expiry reminder 21 days before renewal for any custom domain
- Full app only: `/api/health` expected 200 and JSON `status: ok`; do not monitor `/admin` or `/api/owner/*` with credentials

Do not point monitors at private routes expecting 200. `/admin`, `/api/`, `/atlas` and `/atlas-data/` must answer 404 on the static site; that is covered by `uptime_check.py`.

## Alert response

1. Run `python scripts/uptime_check.py <origin> --json` from a machine outside the failure.
2. If only one page fails, run `python scripts/check_links.py --base-url <origin>` to see whether a deploy dropped a file or header.
3. If `/version.json` is old, check whether the last Sites deployment completed. Republish the reviewed `public-demo/education-build` through the Freebuff Sites UI or tool.
4. If the whole site is down, check the Freebuff Sites status page/panel before republishing; do not rebuild while the origin still serves a healthy cached copy unless the build is already verified locally.
5. Record the incident time, failed URL, status, likely cause and fix in the release notes. Do not add visitor tracking to diagnose uptime.

## Known limitations

- Monitoring runs from outside the site only; it cannot see client-side JavaScript errors after load. Privacy-conscious `app_error` events cover the full app when analytics is enabled.
- The static Freebuff site has no server-side logs available to this workspace; the Worker returns 404 for private routes and does not log visitor data.
- External monitor accounts, billing and notification contacts are owner tasks and were intentionally not created.
