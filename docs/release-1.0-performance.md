# OrthoScope 1.0.0 — performance report (local lab)

Date: 2026-12-23/24 UTC. Build measured: **`43222fd5824d`** (initial 1.0.0 build; `public-demo/education-build`, 250 files, 11,726,338 bytes). The current live build is the contact-email rebuild **`2283f91c0759`** (250 files, 11,725,742 bytes, live since 2026-12-24T01:14:49Z), which differs only by contact-email text/config and was **not re-measured**. Measurement run: `2026-12-24T00:13:23Z`. Raw data: [`docs/evidence/release-1.0/performance.json`](evidence/release-1.0/performance.json); script: workspace `.run/measure_release_1_0.py`.

## Method

- Chromium headless via Playwright, **fresh browser context per page** (no shared cache), local static server at `http://127.0.0.1:3000`, no network throttling.
- 10 public pages at desktop 1366×768 and mobile 390×844 with mobile/touch emulation.
- LCP and layout-shift CLS from `PerformanceObserver` installed at document start; values read after network idle + 500 ms (1100 ms for `/workspace/`).
- Bytes are sum of `encodedBodySize` for loaded resources. The local Python server does not compress or use HTTP/2, so these are **uncompressed local** sizes.
- Interaction: one scripted click (home **Next preview slice**, reference **Next slice**) or typing `cervical` in `/search/`. The longest Event Timing entry (16–24 ms) is an **INP proxy**, not a field INP measurement.
- **These are lab numbers on localhost, not field Core Web Vitals or deployed CDN performance.**

## Desktop 1366×768

| Page | TTFB ms | FCP ms | LCP ms | CLS | DCL ms | Load ms | Bytes (uncompressed) | Requests | Ref. images loaded initially | Longest event ms |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| `/` home | 2 | 76 | 76 | 0 | 58 | 88 | 1,711,537 | 41 | 3 | 16 |
| `/search/` | 2 | 56 | 56 | 0 | 42 | 68 | 1,737,781 | 41 | 0 | 16 |
| `/reference/` | 2 | 72 | 72 | 0 | 52 | 97 | 1,699,410 | 41 | 3 | 16 |
| `/educators/` | 2 | 112 | 112 | 0 | 37 | 129 | 1,611,331 | 38 | 0 | — |
| `/anatomy/` | 1 | 56 | 192 | 0.144 | 43 | 71 | 1,737,707 | 41 | 0 | — |
| `/learn/` | 3 | 52 | 52 | 0.259 | 41 | 71 | 1,781,380 | 43 | 0 | — |
| `/workspace/` | 2 | 56 | 56 | 0.123 | 16 | 58 | 1,788,085 | 45 | 0 | — |
| `/compare/` | 2 | 52 | 116 | 0.272 | 39 | 72 | 1,702,942 | 45 | 0 | — |
| `/about/` | 2 | 60 | 60 | 0 | 16 | 70 | 1,744,598 | 42 | 0 | — |
| `/feedback/` | 2 | 56 | 56 | 0 | 45 | 70 | 1,663,304 | 40 | 0 | — |

- Range: TTFB 1–3 ms; FCP 52–112 ms; LCP 52–192 ms; DCL 16–58 ms; load 58–129 ms; 38–45 requests; 1.61–1.79 MB uncompressed.
- CLS is **0** on six pages. Four hydrated pages show layout shifts: anatomy 0.144, learn 0.259, workspace 0.123, compare 0.272. The shifts come from client hydration replacing pre-rendered placeholders/content (footer and callouts move). This is above the "good" 0.1 lab threshold and is reported as a known weakness, not hidden.
- Page weight is dominated by framework/app chunks plus Next.js link prefetch payloads for links visible in the desktop sidebar. On narrower mobile viewports fewer links are visible, so several pages fetch fewer payloads.

## Mobile 390×844

| Page | TTFB ms | FCP ms | LCP ms | CLS | DCL ms | Load ms | Bytes (uncompressed) | Requests | Ref. images loaded initially | Longest event ms |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| `/` home | 1 | 64 | 64 | 0 | 52 | 77 | 1,667,895 | 39 | 3 | 24 |
| `/search/` | 1 | 48 | 48 | 0 | 40 | 76 | 780,030 | 22 | 0 | 16 |
| `/reference/` | 1 | 60 | 60 | 0 | 48 | 71 | 846,694 | 26 | 3 | 16 |
| `/educators/` | 1 | 60 | 60 | 0 | 52 | 76 | 909,021 | 28 | 0 | — |
| `/anatomy/` | 2 | 44 | 176 | 0 | 35 | 60 | 1,737,707 | 41 | 0 | — |
| `/learn/` | 2 | 48 | 48 | 0 | 39 | 63 | 1,781,380 | 43 | 0 | — |
| `/workspace/` | 2 | 32 | 128 | 0 | 27 | 47 | 1,788,085 | 45 | 0 | — |
| `/compare/` | 1 | 48 | 100 | 0 | 14 | 60 | 1,702,942 | 45 | 0 | — |
| `/about/` | 2 | 52 | 52 | 0 | 45 | 67 | 997,218 | 30 | 0 | — |
| `/feedback/` | 1 | 40 | 40 | 0 | 33 | 52 | 749,195 | 23 | 0 | — |

- Range: TTFB 1–2 ms; FCP 32–64 ms; LCP 40–176 ms; DCL 14–52 ms; load 47–77 ms; 22–45 requests; 0.75–1.79 MB uncompressed.
- **CLS is 0 on all 10 mobile pages** in this run.
- Home and reference load only **3 reference image files** initially (the displayed slice plus immediate neighbours); the 80-slice CT stacks are not downloaded up front.

## Imaging and data-size notes

- 80 CT slice JPEGs plus 17 single images and 2 licence files total 99 reference files, 3,844,075 bytes; a visitor downloads only the selected single image or the nearby CT slices, not the whole gallery.
- The static build totals 250 files, 11,726,338 bytes; largest file is the 408,549-byte JS chunk. Build assets under `/_next/static/` are content-hashed and cached immutably by the Worker; `/reference-images/*` uses `public, max-age=86400`; HTML revalidates; `/version.json` is `no-store`.
- No font files are downloaded (system font stacks). The local run made no third-party runtime requests. On the deployed Freebuff Sites host, Cloudflare injects an Insights beacon script that the CSP blocks before fetch, so it sends no request there either.

## Limitations

- No field data (no CrUX/RUM, no public analytics), no throttled 3G/4G profile, no real devices, no production CDN/HTTP2/Brotli measurement. The deployed Freebuff Sites host also injects a Cloudflare Insights beacon that the CSP blocks; this was not part of the local measurement and sends no request.
- Chromium only; Firefox and WebKit were skipped.
- Interaction timing covers one synthetic event, not a full INP distribution.
- The CLS on anatomy, learn, workspace and compare at desktop width is a real lab finding that remains open. A full fix needs hydration/layout changes beyond this release.
- These numbers describe build `43222fd5824d` on localhost. The current live contact-email rebuild `2283f91c0759` was not re-measured; it differs only by contact-email text/config. The measurements are not a production CDN measurement.

## Comparison with the previous improvement-cycle measurement

Previous cycle (build `25a321e89c8d`, recorded in `docs/improvement-cycle-2026-12.md`) reported its own lab timings for a smaller 7.3 MB build. Direct comparison is limited because measurement scripts, page set and build size changed; the figures above are the authoritative 1.0 numbers. Against the previous live build `8b86287d5f97`, the build grew from 237 files / 11,168,731 bytes to 250 files / 11,726,338 bytes (+557,607 bytes) for the new pages, review copies, two cervical spine X-rays and documentation updates; the largest single file is unchanged at 408,549 bytes.
