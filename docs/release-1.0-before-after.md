# OrthoScope 1.0.0 — before and after

Date: 2026-12-23 (final build 2026-12-24T00:07:14Z UTC).

| | Before | After (released and deployed 2026-12-24) |
| --- | --- | --- |
| Build | Live site `https://orthoscope-education-y65uyy.freebuff.site`, build `8b86287d5f97`, built 2026-12-23T22:13:27Z | `public-demo/education-build`, build `43222fd5824d`, built 2026-12-24T00:07:14Z, release version `1.0.0` |
| Deployment state | Publicly live (reference-images update), build `8b86287d5f97` | **Publicly live** at `https://orthoscope-education-y65uyy.freebuff.site` since 2026-12-24T00:47:21Z (preview since 00:46:15Z), after owner approval. Previous build saved as rollback snapshot `backups/rollback-8b86287d5f97.tar.gz` and verified on all 8 routes. |
| Site title / version | `OrthoScope \| Interactive Musculoskeletal Imaging`, version `2.1.0` | `OrthoScope — Interactive Musculoskeletal Imaging`, version `1.0.0`, last updated `2026-12-23` |
| Tagline / description | “Explore anatomy, one slice at a time.” / old description | “Explore human anatomy, one image at a time.” / platform description; Open Graph alt text updated |
| Home page | Long multi-section home page with existing cards | Focused landing page: exact identity, three primary buttons (Explore medical imaging → Reference images; Learn anatomy → Anatomy Explorer; Investigate imaging research → guided Imaging Workspace), secondary links to Learn, Compare and Educators, honest dynamic counts and a live reference preview with CT slice buttons. No API calls. |
| Public HTML routes | 10 HTML files: `/`, `/workspace/`, `/learn/`, `/anatomy/`, `/reference/`, `/compare/`, `/about/`, `/feedback/`, `/404/`, `/404.html` | 12 HTML files: the same 10 plus `/search/` and `/educators/` |
| Sitemap | 8 public URLs | 10 public URLs, including `/search/` and `/educators/` |
| Search | No site search | `/search/`: local static search over pages, reference images, anatomy structures and 12 lessons; URL-synced query, type filters, counts and empty states; no server or account |
| Educator area | None | `/educators/`: classroom use, lesson sequence, copyable citations and links, medical-review packet and register downloads |
| Reference images | 15 single images (13 CC0 X-rays + 2 CC BY-SA 4.0 knee MRI slices) and 2 CC0 CT stacks; 17 selections; 97 files, 3,677,581 bytes | 17 single images (13 CC0 X-rays + 2 public-domain cervical spine X-rays + 2 CC BY-SA 4.0 knee MRI slices) and 2 CC0 CT stacks; 19 selections; 99 files, 3,844,075 bytes |
| Reference viewer | Gallery with slice stack, deep links | Adds view-only zoom and pan, fullscreen, reset, keyboard and touch controls, nearby-slice preload, share links, citations, bookmarks, failed-image fallback with cache-keyed retry, explicit label line (“Normal-anatomy reference · not DICOM · no measurements · no model output or heatmap · not medically reviewed”), and a collapsed selector on small screens |
| Anatomy coverage | 36 of 54 structures; 13 of 15 regions; 2 reference-only regions (cervical spine; skull and jaw) | 38 of 54 structures; 14 of 15 regions; 1 reference-only region (Skull and jaw) |
| Anatomy content | Spine and cervical entries still said “no viewable … image yet (reference only)” | Both entries now describe the new public reference examples and their limits; regression test added |
| Medical review | No packet or register | `docs/medical-review-packet.md`, public `/review/` copies, and an 85-row register (17 images, 2 stacks, 54 anatomy entries, 12 lessons), all `not_reviewed`, with no invented reviewer names |
| Build size | 237 files, 11,168,731 bytes; largest file 408,549 bytes | 250 files, 11,726,338 bytes; largest file 408,549 bytes |
| Accessibility fixes | Some low-contrast tokens, cramped touch targets and unfocusable table scroll regions | Contrast tokens fixed for light and dark themes; body-map marker spacing adjusted; active anatomy count contrast fixed; compare and lesson tables are focusable scroll regions; mobile header is more compact; reference image fits in the first 390×844 viewport |
| Documentation | Reference-images docs and status were at the pre-1.0 counts and old live build | 1.0 report, before/after, coverage matrix, imaging inventory, file inventory, licence register, lesson inventory, performance, accessibility, tests, security/privacy, backup verification, deployment/rollback, external dependencies and owner checklist updated or added. Publication records now show 1.0.0 deployed on 2026-12-24, with the verified rollback snapshot of `8b86287d5f97`. |

## What did not change

- The Imaging Workspace still contains only **3 synthetic knee MRI exams** (142, 148, 151) with verified synthetic heatmaps. Public reference images are separate and have no model output.
- The private atlas and restricted datasets stay excluded from the public build.
- Public persistent analytics and stored feedback are still **not active** on the static site. Local collector support and owner instructions are prepared.
- No purchase, external account, legal agreement or external contact was made. The public deployment was made only after explicit owner approval on 2026-12-24, with the old build saved for rollback first.
- The live site now serves build `43222fd5824d`. Its rollback snapshot remains `8b86287d5f97`.

## Evidence

- Desktop browser suite: **139/139** checks passed on the final build (Chromium 1440×1000; dark context 1366×768).
- Mobile/responsive suite: **70/70** checks passed (390×844, tablet, widths 320–1920, 200% zoom equivalent, dark theme, keyboard, reduced motion).
- `axe-core` WCAG 2.2 A/AA scans: **22 scans, 0 violations** (9 desktop, 9 mobile, 4 dark).
- Shipped tests: `bun test` 84 pass; `bun run typecheck` exit 0; full `pytest` exit 0 (133 passed).
- Link check: PASS — 12 HTML files, 683 internal links, 10 sitemap URLs.
- Local Worker: uptime check 16/16 PASS; link check PASS for 23 URLs (15 local Worker URLs + 8 live production sitemap URLs); extra curl checks confirm `/review/` files return 200 and private/source paths return 404.
- Deployed site (2026-12-24): preview and production deployed and `published: true`; live `version.json` = `43222fd5824d`; uptime check 16/16 PASS; live link check PASS for 25 URLs; route/header probes passed; Chromium live smoke on all 10 routes, reference selector switch and search passed with 0 site errors and 0 failed responses. On the deployed host, Cloudflare injects an Insights beacon that the CSP blocks (one console message, no script run, no data sent); local tests show zero console errors.
- Rollback snapshot of `8b86287d5f97`: 219 files, 10,776,893 bytes; all 8 routes load locally with 0 errors and 0 failed requests; archive SHA-256 `95367303443a0342b06726568ff0d86a106e97fbcc1e43922ac8c2c08d6cbb19`.
- See [release-1.0-test-results.md](release-1.0-test-results.md), [release-1.0-deployment-rollback.md](release-1.0-deployment-rollback.md) and [release-1.0-report.md](release-1.0-report.md).
