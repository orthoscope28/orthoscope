# Pilot plan and write-up (public beta)

> **Update 2026-12-23 (improvement cycle; no human pilot yet).** This file records the 2026-12-22 public-beta state. Facts that changed in the December 2026 build (published 2026-12-23): `docs/pilot-kit.md` is now **v2.0** with five realistic tasks, structured feedback fields, a technical issue log and a summary report template (replacing the four audience tasks mentioned below); the public static build now exports `/about/` and `/feedback/`, and `/feedback/` offers a structured form with a **copy fallback** in this build (email only when a contact address is configured; no server inbox and no analytics collection on Freebuff Sites without an owner-configured collector); the public Learn page now exports **12 lessons** (not one or three); owner analytics v3 adds a five-stage funnel, date presets and custom range, feedback inbox and CSV/JSON exports. Current local checks: pytest **126 passed**, `bun test` **77 passed**, static browser suite **96/96**, full-app end-to-end **40/40** (real events and one structured feedback row persisted and shown in `/admin`). Human participants, pilot sessions, human feedback and human accessibility review remain **0 / not started**. See [docs/improvement-cycle-2026-12.md](improvement-cycle-2026-12.md) and [docs/feature-status.md](feature-status.md). The statements below are kept as the historical 2026-12-22 record.

**Date:** 2026-12-22
**Status:** plan complete; **no human pilot has taken place yet**. This document reports zero human results and does not invent any.

## Objective

Check whether students, educators/clinicians, researchers and accessibility reviewers can understand and use the OrthoScope synthetic educational beta without being misled about what the simulated scan or model heatmap shows.

This is usability and clarity review only. It is not clinical validation, educational-effectiveness research, peer review or endorsement.

## What has actually happened

| Item | Observed status |
| --- | --- |
| Human participants | **0** |
| Human pilot sessions | **0** |
| Feedback entries reviewed | **0** (`feedback_count = 0` in the local owner analytics response) |
| Reviews quoted or attributed | **0** |
| Human accessibility review | **Not started** (screen reader, keyboard-only reviewer, reduced motion, independent contrast review) |
| Automated test activity | Recorded as tests only; excluded from the human funnel by design (`navigator.webdriver` exclusion) and not counted as reviewer evidence |

The local `data/orthoscope.db` used during engineering contains aggregate browser/test activity from development (for example `page_views=219`, `distinct_sessions=24`, `events_total=529` at the observed persistence check). Those numbers are local engineering activity, not participants and not pilot results. They must not be reported as pilot evidence.

## Method (ready to run when the owner approves outreach)

1. Use `docs/pilot-kit.md` v2.0 (updated 2026-12-23) without changes: privacy notice, neutral questions, five realistic tasks, optional knowledge check, observable outcomes and structured record. (The original 2026-12-22 plan named four audience tasks; v2.0 supersedes that.)
2. Ask each participant to use the edition they are reviewing:
   - full local demo with a synthetic fixture and stored experiments, or
   - static educational edition (read-only; the published December 2026 build has a feedback page with a copy fallback and no server inbox, so collect feedback through the owner's approved channel or the full demo).
3. Do not collect patient data, health information, confidential research data or unnecessary demographics. Do not ask for or accept medical advice or real scans.
4. Record only real responses. Label automated test findings separately from human findings in `docs/feedback-log.md`.
5. After each session, complete `docs/review-checklist.md`; keep reviewer responses private; delete on request.

## Planned sample (target, not achieved)

| Audience | Target sessions | Task | Main outcome measures |
| --- | --- | --- | --- |
| Student | 2–3 | Open workspace, move/change the scan, identify images as synthetic | Correct synthetic-data identification; completion; where stuck |
| Medical educator / clinician | 1–2 | Inspect synthetic example with overlay and dataset source; flag one confusing label | Correct source/annotation status; one flagged label or “none”; teaching limits stated |
| Researcher | 1–2 | Reconstruct matched comparison and name a generalization limit | Identifies pair, split, config/model card; names valid limit |
| Accessibility reviewer | 1 | Keyboard-only slice/view change plus 200% zoom and focus check | Independent keyboard/focus findings; blockers listed |

Target of 5–8 total sessions is a practical usability check, not a statistically powered study. No target is reported as completed.

## What automated verification observed (not pilot results)

Before any human pilot, local engineering checks exercised the public-beta paths. These are automated tests and engineering evidence only:

- **Static edition:** 119/119 browser checks passed with the API stopped on port 8000, including clean route loads, exact headline/subline, no console/page errors, no `/api` or external requests, mobile 390×844 canvas top 195 px, 375×667 no horizontal overflow, light/dark, 200% zoom no horizontal overflow, full guided walkthrough, quiz completion, resume/Escape/restart/Replay, unavailable heatmap fail-closed guidance, verified heatmap capability example, Learn wrong→correct with v2 storage, Compare matched quick pair and guards, Anatomy “finger” search, and 404.
- **Full demo:** 111/111 browser checks passed, including exact headline, 390×844 canvas top 195 px, model source-slice mapping, guided walkthrough + Help/Escape/Replay/resume/disabled storage, verified overlay, a deliberately intercepted wrong-plane alignment response that was rejected with **“Heatmap hidden: The map belongs to a different plane.”**, full matched comparison, Learn tabs, Anatomy search, `/admin` unlock with owner token, missing-token 403, and SQLite persistence across a backend restart.
- **Automated defects found and fixed during this pass (engineering findings, not reviewer findings):**
  1. Home/tour primary button contrast on dark surfaces was too low; changed to the theme `text-bg` token and verified contrast ≥4.5:1.
  2. Guided Help menu and shortcuts dialog let `Escape` bubble and exit the tour; dialogs now consume that `Escape` event.
  3. Replay walkthrough during an active tour was blocked by the preparing-state guard; it now resets the old run and restarts at step 1.
  4. Reloading `/workspace/?tour=1` restarted instead of resuming; it now resumes unfinished saved progress.
  5. Switching Original → Processed → Model input reset the slice; the viewer now keeps the source slice and maps exact model slices from retained indices.
  6. Overlay mismatch could remain on “Loading the verified heatmap…” when a stale/mismatched response arrived; it now fails closed with a hidden-heatmap message.
  7. A stale `/models` prefetch produced a 404 in the full demo; the footer link now points to the existing `/registry` route.
  8. `/workspace/?overlay=1` and `/workspace/?tour=1` could lose their URL parameters before the one-shot deep-link effects ran; share-URL sync now waits for initial deep-link handling.
  9. A stale question in the full test script counted carousel tabs as lesson tabs; the Learn page has exactly three lessons and the check was corrected (test-only issue).
  10. On a fresh source-ZIP checkout, quick training passed the resolved config to `run_explainability`, but the alignment resolver read only a stored run record, silently dropped `max_slices`, produced zero verified explanations and made the exporter fail. The resolver now accepts both forms; clean extraction trains quick runs, verifies their explanations and exports 12 verified explanations. Covered by a regression test in `tests/test_alignment.py`.
  11. Independent audit fixes: rejected static manifest/asset requests were cached, so **Retry** did not refetch after a network failure; failed entries are now evicted and errors are wrapped as `ApiError`, with direct tests in `frontend/lib/staticProvider.test.ts`. The desktop case browser stayed interactive while the guided tour was active; it is now `inert` and dimmed (mobile browse controls are hidden). The no-model fallback tour target now matches `view-preprocessed`, and completion copy reports the actual count of skipped steps.
- **Suite results:** `python -m pytest -ra` → 113 passed; `bun test` → 53 passed, 0 failed (50 existing + 3 static provider tests); `bun install --frozen-lockfile`, `bun run typecheck` and `bun run build` exited 0; `scripts/verify_release.py --profile release --api http://127.0.0.1:8000` → 11 PASS, 0 FAIL, 1 SKIP (bun install skipped because `node_modules` was already present; it passed when run directly).

Details: `RELEASE_REPORT.md`, `docs/feature-status.md`, `.run/static_verification.json`, `.run/full_verification.json`, `.run/verify_release.json`, `screenshots/`.

## What the pilot must still answer

1. Do participants correctly understand that every image is a **simulated synthetic phantom**, not a patient scan?
2. Do they read the heatmap as **model sensitivity**, not a proven injury location?
3. Can they complete the guided walkthrough or a lesson without coaching, and where do they get stuck?
4. Can keyboard-only and screen-reader reviewers operate the workspace, tour and lesson, including focus return and 200% zoom?
5. Does the matched comparison communicate its limits (same pair, synthetic data, wide interval, retrospective plan, single split) without overclaiming?
6. Are the owner analytics and feedback workflow usable for the owner without exposing participants?

## Next steps for the owner

1. Decide whether and how to invite reviewers; the kit does not authorize contact.
2. Run sessions, record real observations only in `docs/feedback-log.md`, and keep completed checklists private.
3. Fix high-severity issues, retest the affected paths, and update this write-up with **actual** dates, counts and observations.
4. Do not call the beta “evaluated”, “validated”, “clinically useful” or “accessible” until real evidence exists.

## Honest limitations

- No human results exist yet; no usability, learning or accessibility claim can be made from automated checks.
- The synthetic fixture and stored experiments support engineering and teaching checks only; they are not clinical or external-validation evidence.
- Automated browsers are excluded from analytics; any counts in `/admin` from engineering sessions are not participants.
- The static edition has no stored feedback inbox or analytics collector by default; its feedback page uses a copy fallback (email only when a contact address is configured), and reviewer feedback must be collected through an owner-approved channel and stored privately.
