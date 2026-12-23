# Feedback-to-change log

This log links evidence to product changes. It has two kinds of entries:

- **Automated test findings** — reproducible issues found by scripts or tests (for example the Playwright pilot checks or pytest). Labeled `automated test`.
- **Human reviewer findings** — real reviewers only. **These columns stay empty until real reviewers take part. Do not invent reviewers, quotes, ratings or endorsements.**

No reviewer is named or quoted publicly without separate permission. Record a response ID, not a name. Severity: `blocker`, `high`, `medium`, `low`. Status: `open`, `fixed`, `wont_fix`, `needs_reviewer_retest`.

## Human reviewer evidence — intentionally empty

| ID | Date | Audience | Task / response ID | Issue | Evidence | Severity | Proposed change | Before / after measure | Retest result | Remaining concern | Status |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| _No human reviewer entries yet._ | | | | | | | | | | | |

Rules for filling this table later:

- One row per issue, not per reviewer.
- Evidence is the feedback reference number (for example `#14`) or the checklist file name. Never a reviewer's name or email.
- Do not write "clinician approved" or similar. Write what the reviewer said, in neutral words, with their permission for any attribution.
- Retest result records whether the same reviewer (or a new reviewer) confirmed the fix.
- Leave a row `needs_reviewer_retest` if only automated checks confirmed the fix.

## Automated test findings

| ID | Date | Source | Issue | Evidence | Affected audience | Severity | Change made | Before / after measure | Retest result | Remaining concern | Status |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| A-001 | 2026-12-21 | automated test (`tests/test_v2_analytics.py`, audit) | A request through the public proxy could inherit the local research bypass when it carried no forwarding headers | Proxy identity contract tests; direct+XFF and proxied requests return `research_access: false` | Owner / researcher / privacy | high | Proxy always sets `x-forwarded-for`, `x-forwarded-host`, `x-forwarded-proto`; backend ignores XFF unless the peer is loopback; research bypass refused when any forwarding header is present | Before: bypass possible via proxy. After: `false` via proxy and direct+XFF; direct local still `true` | Verified by `tests/test_v2_analytics.py` and manual API checks on 4 servers | None known | fixed |
| A-002 | 2026-12-21 | automated test (`tests/test_v2_analytics.py`) | Independent visitors behind the proxy shared one rate-limit bucket | 202 → 429 for repeated XFF `203.0.113.5`; 202 for `203.0.113.6` through the proxy | Visitor | medium | Rate-limit key uses the first forwarded address only when the socket peer is loopback; proxy always forwards an address | Before: one shared bucket. After: separate buckets per forwarded address; spoofed XFF ignored from direct clients | Verified by pytest and manual proxy run | Host topology must keep the API internal; documented in `docs/security.md` | fixed |
| A-003 | 2026-12-21 | automated test (`tests/test_public_demo_bundle.py`) | Demo bundle builder copied synthetic-flagged experiments without checking registry/run provenance or file hashes; seeded files blindly with `cp -an` | New tests: manifest v2 hashes, bad-provenance exclusion, tampered bundle rejected (exit 3), existing files kept | Owner / engineer | high | Allowlisted file list per experiment; provenance checks (id, status, synthetic flag + `synthetic-*` dataset id, model id); SHA-256 manifest; staged atomic swap with `<out>.previous`; entrypoint verifies hashes before copy and never overwrites existing files | Before: synthetic flag alone trusted; partial copy could seed. After: rejected before copy; existing files kept | `pytest tests/test_public_demo_bundle.py` (6 passed); entrypoint simulated with fake uvicorn on valid/repeat/tampered bundles | Docker itself not available in the build sandbox | fixed |
| A-004 | 2026-12-21 | automated test (`tests/test_public_demo_bundle.py`) | Container entrypoint silently ignored copy failures (`cp … \\|\\| true`) and could mark a partial bundle as ready | Entrypoint simulation: valid bundle seeds + marker; second start keeps files; tampered bundle copies nothing | Owner / engineer | medium | `scripts/seed_public_demo.py` verifies every hash first, stages and moves files only when absent, writes `.public-demo-seeded` only after success; entrypoint logs actionable warnings and continues | Before: silent failure. After: explicit rejection message, no partial seeding | Entrypoint simulation with fake `uvicorn`; `sh -n docker-entrypoint.sh` | Not run inside a real Docker image | fixed |

Add new automated findings as they are found and fixed. Do not delete rows; update status and retest result.
