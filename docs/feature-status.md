# Feature status — improvement cycle (2026-12-23)

Status words used here:

- **Implemented and tested** — code is in the working tree and an automated or browser check passed locally on 2026-12-23.
- **Implemented, partly verified** — code exists and basic checks pass; some real-world or human verification remains.
- **Prepared** — scripts/docs/plan exist; the external action was not taken.
- **Externally blocked** — needs owner action, legal permission, accounts or expert review.
- **Publicly deployed (previous version)** — what the live site still serves. This cycle did **not** deploy.

The live site `https://orthoscope-education-y65uyy.freebuff.site` still serves the pre-cycle build from 2026-12-22 (knee-only landing, one lesson, no public feedback, no public analytics). The new build is built locally at `public-demo/education-build` and awaits owner review.

## Actual numbers in the new public static build (2026-12-23)

| Item | Count | Notes |
| --- | --- | --- |
| Viewable imaging regions | **1** | Knee only, simulated MRI phantom (`synthetic-mrnet-quick`). 14 other prioritised regions are reference-only. |
| Imaging cases by modality | **3** | 3 synthetic MRI examinations (quick fixture exams 142, 148, 151), 0 real CT, 0 real MRI, 0 X-ray, 0 bone models. |
| Anatomy structures | **54** | 3 have a viewable example; 51 are reference-only. |
| Functional public lessons | **12** | All 12 open, show an activity and a knowledge check; progress, bookmarks, practice and worksheet work in the browser. |
| Dataset permission tracker | **16 entries** | 8 ready, 4 needs review, 4 permission required (`configs/dataset_permissions.json`, `docs/dataset-permissions.md`). |
| Static routes | **9 HTML files** | `/`, `/workspace/`, `/learn/`, `/anatomy/`, `/compare/`, `/about/`, `/feedback/`, `/404/`, `/404.html`; plus `sitemap.xml`, `robots.txt`, `version.json`. |
| Static build size | **135 files, 7,323,789 bytes** | Largest file 408,549 bytes; all hashed JS/JSON immutable. |
| Full local app data | **170 synthetic exams** in the prepared demo; **224** in a clean quick-bootstrapped checkout (170 + 54 quick fixture) | Same synthetic fixture, demo mode; no real patient images and no new region or modality. |

## Phase-by-phase status

| Phase | What is implemented | Status | Evidence / limits |
| --- | --- | --- | --- |
| 1. Preservation | Working-tree and git-history backups, local Git checkpoint, `.gitignore` review, source availability docs, repository setup instructions, dataset permissions tracker, imaging availability config. | Implemented and tested / Prepared | `backups/orthoscope-*`; `docs/repository-setup.md`; `docs/source-availability.md` (rewritten); local commits only, no remote; no push or deploy. |
| 2. Rebranding | Title `OrthoScope \| Interactive Musculoskeletal Imaging`, headline `Explore anatomy, one slice at a time.`, description, creator Cole Kim, neutral platform metadata, nav, footer, empty/loading/help states, dynamic counts. | Implemented and tested | Static browser checks 96/96; title/meta/OG verified locally. Live site remains old branding. |
| 3. Multi-region imaging | 15-region availability model with six categories; dataset permissions tracker; private atlas investigation; viewer has planes, slice slider, direct selection, keyboard arrows, zoom, brightness/contrast, invert, reset, fullscreen, side-by-side plane, orientation labels, modality/source labels. | Implemented (viewer) / Externally blocked (new real imaging) | Public build still shows **one simulated region** and **3 synthetic MRI exams**. No real CT/MRI/X-ray images or bone models were added: licences, de-identification and qualified review are not cleared. Never converts X-ray to MRI. |
| 4. Anatomy Explorer redesign | Anterior/posterior schematic body map, zoom, clickable markers, common/scientific search (aliases), region filters, **Available imaging (3)** filter, direct study links, related structures, anatomy notes (name, common name, location, function, articulations, biomechanics, imaging, learning activity, references), medical-review disclaimer, collapsible research details. | Implemented and tested | Anatomy page 54 structures/3 viewable verified in browser; content marked `not_medically_reviewed`. Completing coverage needs permissions and experts. |
| 5. Explore / Research modes | Persistent mode switch that keeps case, plane, slice and view; Explore simplifies labels, shows help, hides model version/details; Research shows full technical detail; Compare shows a plain AUROC summary in Explore and full tables in Research. | Implemented and tested | Workspace mode switch preserves slice; Compare summary versus full verified; preference stored locally. |
| 6. Educational content | 12 lessons (4 beginner, 4 intermediate, 4 advanced), each with objective, accessible explanation, hands-on activity, knowledge check, answer explanation, references, completion tracking, estimated time and next lesson. Optional anatomy quiz, randomized practice, missed-question review, bookmarks, printable worksheet, lesson hash deep links, local progress v3 with v1/v2 migration. | Implemented and tested | All 12 lessons render; quiz completion, bookmark, persistence after reload, practice/worksheet, deep links verified. Lessons are not medically reviewed. Uses synthetic viewer images, not fake anatomy phantoms for identification. |
| 7. Visual refinement | Warm neutral background, dark sidebar, muted teal accent, serif display headings, high-contrast viewport, fewer borders/cards/badges, print stylesheet, focus-visible rings, reduced-motion support retained. | Implemented and tested | Screenshots in `screenshots/cycle/`; desktop 1440×1000 and mobile 390×844 checked for overflow. No human visual/accessibility sign-off. |
| 8. About / feedback | About page with purpose, problem, audiences, capabilities, methodology, limitations, future work, responsible-AI and AI-assisted development disclosure; no invented credentials. Feedback page with optional structured questions, technical-problem flag, honeypot, minimum fill time, rate limits, no medical data warning, page-path handling and mailto/copy fallback on static editions. | Implemented and tested (full app) / Prepared (public collection) | Local full app stored a structured report and showed it in the owner Feedback inbox. Static edition honestly falls back: no public inbox until an endpoint is configured. Contact email is configurable (`NEXT_PUBLIC_CONTACT_EMAIL`); none is invented. |
| 9. Owner analytics | Anonymous per-tab session id, event dedupe, 20 stat cards, five-stage funnel, date presets Today/7d/30d/90d/All/Custom, daily/weekly/monthly trends, top pages/regions/cases/devices/referrals, lessons, tutorial, errors, feedback summary and inbox, CSV/JSON exports, 180-day purge, webdriver exclusion, owner opt-out, owner-token auth. | Implemented and tested (full app) / **Externally blocked (public static deployment)** | Full end-to-end test stored real events and feedback in SQLite and showed them in `/admin`; automated browser visits excluded. Public Freebuff site has no database: no public visitor counts exist yet. Instructions: `docs/analytics-access.md`. |
| 10. Search engine discovery | Static `sitemap.xml` and `robots.txt` with sitemap reference, disallow `/admin`, `/api/`, `/atlas`, `/atlas-data/`; canonical URLs baked to public origin; per-page metadata; Open Graph/Twitter; structured data; image/section alt text; noindex on admin. | Implemented and tested | `check_links.py` local PASS; sitemap 7 public URLs; canonical/OG use `https://orthoscope-education-y65uyy.freebuff.site`. Old `og.png` image remains the pre-rebrand graphic (see limitations). |
| 11. Performance and reliability | Worker caching: immutable 1-year for `/_next/static/*` and `/education-data/assets/*`, `no-cache` for HTML/manifest, `no-store` for `version.json` and errors; startup slice preview does not download all cases; version.json + client version check; settings/error boundary retained; link and uptime check tools. | Implemented and tested / Partly verified | Worker headers verified with Wrangler; static browser checks confirm preview loads only a few slice assets. Before/after local measurements in `docs/improvement-cycle-2026-12.md`; real network timings need the deployed host. |
| 12. Security and accessibility | CSP, Referrer-Policy, Permissions-Policy, X-Content-Type-Options, X-Frame-Options, COOP, no-store on 404, server-side schema validation, owner token header only, rate limits, honeypot, no secrets in static output; focus rings, labels, aria, dialog focus trap, skip targets, reduced motion. | Implemented and tested / Human review pending | Worker header checks; basic automated accessibility pass on every static page + mobile (accessible names, single h1, lang, alt, duplicate ids, overflow). No axe or screen-reader human audit; WCAG 2.2 AA is a target, not certified. |
| 13. Pilot preparation | `docs/pilot-kit.md` v2.0: 5-minute introduction, five tasks, questionnaire, optional knowledge assessment, feedback recording template, technical issue log, summary report template, version history, improvement process. | Prepared | No participants contacted or invented; usability kept separate from clinical validation. |
| 14. Final verification | Full pytest, Bun tests, typecheck, static build, static browser suite, full-app E2E with persistent analytics/feedback, link/uptime checks, screenshots desktop+mobile, before/after measurements. | Implemented and tested (local) / Not publicly deployed | Chromium tested (headless). Firefox and WebKit browsers are not installed in this workspace, so cross-engine checks are not done. Human accessibility/medical review remains. |

## Discrepancy investigation (development versus public)

| Observation from the independent review | Cause found | New build result |
| --- | --- | --- |
| Homepage focused only on knee MRI | Public static headline and copy were knee-specific from the earlier release. | Homepage now uses the general headline/description; dynamic counts still state honestly that only the knee has viewable imaging. |
| 54 structures, only 3 viewable, all knee | Anatomy registry contains 54 entries; only the simulated knee fixture supplies examples; no other region has cleared imaging. | Unchanged data reality, now shown clearly with an availability filter and status; 3 of 54 stated in the UI. |
| Workspace has 3 exams | The static exporter allowlists only the quick-profile synthetic fixture (3 exams: 142, 148, 151) to stay under size limits. The full demo database contains 170 synthetic exams. | 3 exams remain in the static build so it loads quickly and stays small; stated honestly. Multi-region expansion needs real imaging cleared first. |
| Learn had only one public lesson | Static export capabilities previously listed only the `overlay` lesson. | Static capabilities and manifest now list all 12 lessons; all render and complete. |
| No public feedback | Static host has no database; form page existed only in full app. | `/feedback/` now exists in the public build with structured form and an honest mailto/copy fallback. Stored inbox works in the full app. |
| No working public visitor analytics dashboard | Analytics runs on the FastAPI + SQLite app; Freebuff Sites serves only static files and a Worker, so events were never collected publicly. | Owner dashboard works and is verified in the full app. Public static collection needs an external collector and owner setup (`docs/analytics-access.md`); not active yet. |

## Still missing or externally blocked

- Real multi-region imaging (CT/MRI/X-ray/bone models): rights, de-identification checks and qualified review.
- Public analytics/feedback collection on Freebuff Sites: needs an external FastAPI host and owner secrets, or migrating to the full app host.
- Medical/anatomical review of all 54 anatomy entries, 12 lessons and claims.
- Human accessibility review (keyboard-only, screen reader, contrast tool, text resize at 200%).
- Human pilot with real students/educators and follow-up fixes.
- Firefox and WebKit cross-browser verification in this environment.
- Rebranded social sharing image `og.png` (older design) was replaced by a new 1200×630 image on 2026-12-23; no issue remains.
- Deployment of the new build: owner approval required.
- Static Next export needs inline runtime scripts/styles, so the Worker CSP keeps `'unsafe-inline'` for scripts and styles instead of a nonce/hash policy. This is weaker than a strict CSP; moving to a nonce-based server build is future hardening, not a current claim.
