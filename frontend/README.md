# OrthoScope Research — Frontend

Next.js 15 (App Router) + TypeScript + Tailwind CSS v4 frontend for the OrthoScope Research platform. It is a research and educational interface only and is not a medical device.

## Run locally

```bash
cd frontend
bun install            # or: npm install
bun run dev            # http://localhost:3000
```

The browser calls the FastAPI backend through relative `/api/...` URLs. The route handler `app/api/[...path]/route.ts` forwards those calls to the backend origin at request time, so `BACKEND_URL` can change without a rebuild:

| Variable | Default | Meaning |
|---|---|---|
| `BACKEND_URL` | `http://127.0.0.1:8000` | Origin of the FastAPI backend (`uvicorn backend.main:app`); read on every request |
| `SITE_URL` (optional) | request host | Public origin for canonical links, Open Graph, `robots.txt`, `sitemap.xml` and JSON-LD |

Example: `BACKEND_URL=http://127.0.0.1:8001 bun run dev`

## Scripts

| Script | Description |
|---|---|
| `bun run dev` | Development server on port 3000 |
| `bun run build` | Production build (type-checks and compiles) |
| `bun run start` | Serve the production build |
| `bun run typecheck` | `tsc --noEmit` |
| `bun test` | Unit tests for pure frontend helpers (`lib/*.test.ts`) |

## Environment

- Public demonstration mode (default backend `ORTHOSCOPE_MODE=demo`) serves only public-demo datasets (the synthetic MRNet-format fixture) for the viewer and explanations. Everything else is aggregate metadata, metrics, model cards, figures, exports, comparisons and documentation.
- Restricted datasets, per-exam predictions, explanations of restricted runs and experiment queuing require either the local research environment (`ORTHOSCOPE_MODE=research` on localhost) or a research token entered on the Experiments page (kept only in `sessionStorage`, sent as `X-Research-Token`).
- There is no upload UI, no login system, no cookies for tracking and no diagnostic feature. Analytics calls send aggregate event names only (`/api/analytics/events`).

## Page map

| Route | Purpose |
|---|---|
| `/` | Overview dashboard: real project statistics, data-status notices, latest evaluation, training status, activity, label distributions, announcements |
| `/workspace` | Imaging Workspace: case browser, canvas MRI viewer (planes, slices, zoom/pan, brightness/contrast, invert, fullscreen, reset), side-by-side comparison with independent controls, Grad-CAM overlay with opacity, raw vs preprocessed comparison |
| `/experiments` | Experiment registry with filters and a panel to queue pre-approved experiments (research access only) |
| `/experiments/[id]` | Full experiment record: per-label metrics, interactive charts, figures, robustness, error summary, explanation gallery, exports, model card, resolved configuration |
| `/compare` | Model comparison workspace: alignment check, design/efficiency table, per-label table, AUROC/robustness bars, ROC/PR/calibration overlays, seed aggregates, paired bootstrap tests, explanation comparison, downloadable comparison table |
| `/datasets` | Dataset Explorer: dataset cards, access guidance, label distributions, split summary, integrity, per-exam explorer, provenance, licensing, reference benchmarks |
| `/validation` | TRIPOD+AI-informed transparency checklist, calibration and robustness summaries, subgroup statement, error-analysis dashboard (TP/TN/FP/FN, threshold-close cases, case lists with workspace links) |
| `/docs` | Research documentation rendered from `docs/*.md` through `GET /api/docs` |
| `/about` | Mission, scope, live status, safeguards, AI assistance disclosure, citations, feedback form, aggregate usage statistics |

## Source layout

```
frontend/
├── app/                    # App Router pages, layout, global styles, icon
├── components/
│   ├── layout/             # AppShell (sidebar, mobile drawer, footer), Logo, ThemeToggle
│   ├── ui/                 # Accessible primitives: Button, Badge, Panel, Callout, Tabs, Fields, Table, States, figures, domain badges
│   ├── charts/             # Recharts theme helpers, tooltip, curve-merging utilities
│   ├── viewer/             # MriCanvas (canvas rendering + overlay compositing), SliceViewer (controls, keyboard, fullscreen)
│   └── Markdown.tsx        # Markdown renderer for docs and model cards
├── app/api/[...path]/      # Runtime /api/* proxy to BACKEND_URL
├── app/robots.ts, app/sitemap.ts  # Public discovery files (origin from SITE_URL or the request host)
├── lib/                    # Typed API client (docs/API.md), hooks, formatting, labels, analytics, site metadata (site.ts, siteUrl.ts), slice/heatmap decoding
└── next.config.ts          # Minimal Next.js configuration
```

## Viewer implementation notes

- `GET /api/research-cases/{case_id}/slices` returns `uint16` little-endian slices as base64 (`encoding: "uint16-le-base64"`). `lib/decode.ts` decodes them to intensities in `[0, 1]` via `data_min + (u16 / 65535) * (data_max - data_min)`.
- Grayscale window/level (brightness −100…100 → add −0.5…0.5, contrast 50…200 %) and invert are applied per pixel into an offscreen canvas, then composited with zoom and pan. Wheel zooms (0.5×–6×), drag pans, double-click resets zoom; ArrowLeft/ArrowRight change slice and `+`/`-` zoom when the viewer has focus.
- Grad-CAM overlays come from `GET /api/models/{model_id}/explanations/{explain_id}/overlay` (`uint8` base64, shape `[S, H, W]`, 0–255). They are drawn on a second layer with a jet colormap at the chosen opacity. The overlay is only composited on the **Preprocessed** view so slice indices match the capped, preprocessed slice stack the maps were computed on; enabling the overlay switches the view automatically.
- Side-by-side viewers keep completely independent state. Navigation is not synchronised because spatial alignment between series is not verified.

## License / research use

For research and educational purposes only. This experimental platform is not intended for medical diagnosis, clinical decision-making, or treatment recommendations.
