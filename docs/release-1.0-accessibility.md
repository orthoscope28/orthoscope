# OrthoScope 1.0.0 — accessibility report

Date: 2026-12-23/24 (automated checks passed on initial 1.0.0 build `43222fd5824d` and again on the current contact-email rebuild `2283f91c0759`; axe 22 scans, 0 violations on each). Scope: public static educational edition, Chromium only. This is automated and scripted verification. It is not a human accessibility audit.

## Automated axe results

Tool: `axe-core` injected into Playwright, rules tagged `wcag2a`, `wcag2aa`, `wcag21a`, `wcag21aa`, `wcag22aa`.

| Context | Pages scanned | Violations |
| --- | --- | --- |
| Desktop 1440×1000, light | `/`, `/educators/`, `/reference/`, `/anatomy/`, `/learn/`, `/workspace/`, `/compare/`, `/about/`, `/feedback/` (9 pages; no `/search/`) | **0** |
| Mobile 390×844, light | `/`, `/search/`, `/reference/`, `/educators/`, `/anatomy/`, `/learn/`, `/compare/`, `/about/`, `/feedback/` (9 pages; no `/workspace/`) | **0** |
| Desktop 1366×768, dark | `/`, `/reference/`, `/anatomy/`, `/search/` (4 pages) | **0** |

Counts above total 22 page scans with zero WCAG 2.2 A/AA violations after the fixes below. `/search/` was scanned in the mobile light and dark sets, not in the desktop light set; `/workspace/` was scanned in the desktop light set only; `/compare/` was scanned in both the desktop light and mobile light sets.

## Scripted keyboard, touch and preference checks (70/70 mobile suite, 139/139 desktop suite)

- First `Tab` reaches the skip link. The focused skip link has a visible focus indicator. `Enter` moves focus to the main content.
- `Tab` order reaches multiple named controls.
- `Enter` on the reference **Save** button adds the saved item; `Enter` again removes it.
- `Enter` toggles the reference image selector.
- Reference viewer controls are at least 40 px high on mobile; images fit fully in the first 390×844 viewport after the compact heading, and the selector starts collapsed.
- Horizontal swipe on the CT viewer advances the slice.
- Dark theme toggle applies and persists in `localStorage`; pages stay dark during navigation.
- Reduced-motion preference is detected and the reference viewer still renders.
- Widths 320×568, 375×667, 768×1024, 1024×768, 1366×768 and 1920×1080: all 10 public pages load, have an `h1` and have no horizontal overflow.
- Tablet 768×1024: home, reference and anatomy have no horizontal overflow.
- 200% zoom equivalent (683×384 CSS viewport at 2× device scale): key pages reflow with no horizontal overflow.
- No console errors, page errors or failed responses were observed in the mobile/responsive runs. The single intentional aborted image request in the desktop error-recovery test is logged separately.

## Fixes made during this release

- Light-theme `--text-faint` changed to `#626964`; dark-theme `--sidebar-muted` changed to `#808b85`.
- Sidebar group labels now use full opacity; the active mode toggle uses `bg-teal text-bg`; viewer key hints use `text-white/70`.
- Anatomy body-map markers were re-spaced to remove overlapping target violations; active region-filter counts now use `text-muted` instead of `text-faint` for dark-theme contrast.
- Compare results table and stored-comparison table are focusable scroll regions with `role="region"` and labels.
- Mobile page headers hide the eyebrow row. The reference header is shorter on mobile, the selector collapses after a choice and scrolls the viewer into view. The reference viewer’s status bar is hidden on mobile (its view-only zoom meaning is kept in the viewer’s accessible name and the page notes).
- Failed reference images retry with a new query key so the browser refetches; the pointer-capture handler no longer swallows clicks on Retry.

## Limits

- **No human screen-reader testing** (VoiceOver, NVDA, TalkBack or similar) was done.
- **No physical touch-device testing**; touch behaviour was simulated in Chromium with mobile emulation and touch events.
- 200% zoom was approximated by a 683 CSS px viewport, not by a desktop browser zoom control.
- Firefox and WebKit checks were skipped because the host lacks the required browser libraries (see below).
- `axe-core` finds only rule-detectable issues. It does not judge reading order in every assistive technology, plain-language clarity, cognitive load or every WCAG success criterion.
- Automated checks are not an accessibility conformance claim. A qualified human review is still needed.

## Browser availability

The Firefox and WebKit binaries were downloaded, but they do not launch in this environment. The missing host libraries reported by Playwright were `libxcb-shm.so.0`, `libX11-xcb.so.1`, `libXcursor.so.1`, `libgtk-3.so.0`, `libgdk-3.so.0`, `libpangocairo-1.0.so.0`, `libcairo-gobject.so.2`, `libgdk_pixbuf-2.0.so.0`, `libxcb-render.so.0` for Firefox, and `libgstreamer-1.0.so.0`, `libgtk-4.so.1` for WebKit. The scripts record these as skipped. Chromium results are the only browser results claimed.
