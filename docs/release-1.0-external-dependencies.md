# OrthoScope 1.0.0 — external dependencies

Date: 2026-12-23. Scope: runtime and build dependencies of the static public edition, plus data sources and optional services.

## Runtime dependencies of the public static edition

None required on the server: `public-demo/education-build` is HTML, CSS, JavaScript, JSON, images and documents served as static assets by a Worker. No Python API, database, container, external font, analytics script, CDN library or third-party embed is loaded at runtime. All CSS, JavaScript, fonts (system font stacks) and images are served from the same origin.

## Build and verification dependencies (not shipped at runtime)

| Area | Dependency | Version / note |
| --- | --- | --- |
| Web framework | Next.js | `^15.5.0` (15.5.31 installed), React `^19.1.0`, TypeScript `^5.8.0` |
| Styling | Tailwind CSS | `^4.1.0` with `@tailwindcss/postcss` |
| UI icons / charts / markdown | lucide-react `^0.525.0`, recharts `^2.15.4`, react-markdown `^10.1.0`, remark-gfm `^4.0.1`, clsx `^2.1.1` | Used by the frontend source; no external network calls at runtime |
| Frontend tests | Bun | `bun test`, 84 pass across 9 files; `bun run typecheck` |
| Python (full research app, export scripts and tests) | Python 3.12, torch, numpy, pandas, scikit-learn, PyYAML, Pillow, matplotlib, reportlab, fastapi, uvicorn, httpx, pytest | `requirements.txt`; the static build only needs the Python stdlib plus the existing export/build scripts |
| Browser verification (workspace only, not shipped) | Playwright Chromium, axe-core | Chromium launched with local library path; Firefox/WebKit skipped (host libraries missing) |
| Static host (owner deploy) | Freebuff Sites + its Worker runtime, `wrangler` 4.177.0 for local Worker tests | `scripts/sites/orthoscope-static-worker.mjs`, `deploy.json`, `scripts/sites/wrangler.jsonc` |

## Data and content sources

| Source | Use | Licence / status |
| --- | --- | --- |
| Wikimedia Commons — X-rays by Mikael Häggström, M.D. (13) | Public normal-anatomy reference images | CC0 1.0 |
| Wikimedia Commons — cervical spine X-rays by Staff at the Department of Radiology, UC San Diego Health (2) | Public normal-anatomy reference images | Public domain under US medical-imaging rules; Wikimedia VRT ticket `2018030210000886`; Public Domain Mark 1.0 |
| Wikimedia Commons — knee MRI slices by Ptrump16 (2) | Public normal-anatomy reference images | CC BY-SA 4.0, unmodified copies |
| Wikimedia Commons — chest CT and abdomen/pelvis CT series by Mikael Häggström, M.D. (2 stacks, 40 slices each) | Public normal-anatomy CT samples | CC0 1.0 |
| OpenStax *Anatomy and Physiology 2e* and standard anatomy textbooks | Anatomy entry references (links only; no textbook text reproduced) | URLs recorded in `frontend/lib/anatomyEducation.json` |
| Synthetic knee MRI phantom data | 3 workspace exams (142, 148, 151), lessons, comparison, synthetic heatmaps | Generated in-project; no real patient images |
| `axe-core` | Automated accessibility scans (workspace `.run/axe.min.js`) | Mozilla Public License 2.0 |

No restricted or private dataset is included: no MRNet, MURA, FracAtlas, VerSe, RibFrac, GRAZPEDWRI-DX, TotalSegmentator, private atlas pack or clinical DICOM.

## Optional owner-hosted services (not configured, not used)

| Service | Purpose | Current status |
| --- | --- | --- |
| FastAPI + SQLite collector / full app | Anonymous privacy-conscious analytics, structured feedback inbox, token-protected `/admin` | Prepared in the repository; **not deployed**; the deployed 1.0.0 static site collects nothing by default |
| Email address for feedback fallback | Opens the visitor's own mail app when no server inbox exists | Set to the public project address `orthoscope28@gmail.com` in build `2283f91c0759` (`NEXT_PUBLIC_CONTACT_EMAIL` at build time); shown on `/about/` and used by `/feedback/`; no server inbox |
| External mail, payment, AI or analytics providers | None | No account, purchase or external contact was made |

## Notes

- The static site was built with `NEXT_PUBLIC_EDUCATION_STATIC=1`; public reference images are separate from the synthetic model exercise.
- External links on the site (Wikimedia Commons source pages, Creative Commons licence URLs, OpenStax references) are links only; no external content is embedded.
- Freebuff Sites/Cloudflare injects an Insights beacon script on the deployed domain; that is outside the application bundle. The Worker CSP blocks it, so it does not run and sends no request. The local preview and local Worker do not include it. The static site itself is deployed on Freebuff Sites (current build `2283f91c0759`, live 2026-12-24T01:14:49Z; initial build `43222fd5824d`). Full-app hosting (Option A, chosen by the owner) would add a separate app host such as Render; not created yet and no account or purchase was made.
