# Security model

OrthoScope Research is a research and educational platform. It shows stored research artifacts and synthetic demonstration images. It does not accept patient images, run live inference for visitors, or give medical advice. This page lists the controls that protect restricted data and the owner area, and the limits of those controls.

## Assets to protect

1. Restricted datasets placed locally by an authorized researcher (MRNet, and MURA when installed).
2. Derived artifacts of restricted data: summaries with exam tables, cases, slices, explanations, error lists and prediction exports.
3. The owner analytics and feedback console.
4. The ability to queue experiments.
5. Server secrets: `ORTHOSCOPE_RESEARCH_TOKEN`, `ORTHOSCOPE_OWNER_TOKEN`.

## Access model

### Research access

Research access is granted when either condition holds:

1. The request carries `X-Research-Token` equal to `ORTHOSCOPE_RESEARCH_TOKEN` (constant-time comparison), or
2. `ORTHOSCOPE_MODE=research` and the request is a **direct** local request.

**Reverse proxies.** The local bypass must not trust requests that arrive through a reverse proxy. When the request carries forwarded headers (`X-Forwarded-For`, `X-Forwarded-Host` or `Forwarded`), the backend does not grant the local bypass; a valid token is then required. Without this rule a public deployment behind a proxy could treat every visitor as local. The bundled Next.js proxy (`frontend/app/api/[...path]/route.ts`) sets `X-Forwarded-For` (the caller's forwarded address, or `unknown`), `X-Forwarded-Host` and `X-Forwarded-Proto` on every request it forwards, so a browser request that arrives through the web server never qualifies for the local bypass. Deploy research mode only on a machine you control, and set a strong `ORTHOSCOPE_RESEARCH_TOKEN` when the API is reachable by others.

Without research access (public demo):

- Dataset cards are listed, but a restricted dataset returns only metadata (`available: false`, `registration_required`) when its files are absent, and `403 research_access_required` when present.
- Cases, slices, explanations, error analysis and prediction exports of restricted datasets are refused.
- Queuing experiments is refused.

### Owner access

Owner routes under `/api/owner/*` require `X-Owner-Token` equal to `ORTHOSCOPE_OWNER_TOKEN`.

- If the variable is unset, the routes return `403 owner_token_not_configured`.
- A wrong or missing header returns `403 owner_access_required`.
- There is no localhost bypass. The research token is not accepted on owner routes.
- The owner token never appears in the frontend bundle. The `/admin` page sends it from `sessionStorage` in the current tab only.

Use a long random value (for example 32 bytes from a password manager or `openssl rand -hex 32`) and keep it in the server environment or a local `.env` file that is never committed.

## Other controls

| Control | Implementation |
| --- | --- |
| No patient uploads | There is no upload endpoint or form. |
| No live inference | The web server never trains or runs a model on request. It serves stored artifacts. |
| Path traversal | Figure, overlay, export and slice handlers resolve names inside known experiment, model or dataset directories only. Names with `..`, slashes or unknown patterns are refused. |
| Rate limiting | Events: 300 per minute per client address (`ORTHOSCOPE_RATE_LIMIT_EVENTS_PER_MIN`). Feedback: 20 per hour (`ORTHOSCOPE_RATE_LIMIT_FEEDBACK_PER_HOUR`). Exceeding a limit returns `429 rate_limited` with `Retry-After`. When the connection comes from loopback (the bundled web proxy), the first `X-Forwarded-For` entry is the client address; the header is ignored from any other peer. If the front host sends no caller address, proxied requests share one fallback bucket. |
| Payload validation | Pydantic models cap string lengths, allow-list event names, surfaces, categories and statuses, and strip query strings and fragments from stored paths. |
| Error messages | Public error responses use the envelope `{"error": {"code", "message", "details"}}` and do not include server file paths or stack traces. |
| Secrets | Read from the environment only. Never written to logs, responses, the database or the repository. `.gitignore` excludes `.env` and `.env.local`. |
| Restricted data at rest | `data/`, `experiments/` and `models/` are root-anchored in `.gitignore`, so a restricted dataset, derived image or checkpoint is not committed. |
| Database | SQLite in `data/orthoscope.db` (gitignored). Queries use bound parameters. |
| No third-party scripts | The frontend loads no analytics, font or AI scripts from third parties. |
| Rate of experiment creation | Queuing requires research access and writes one queued record; execution happens offline with `python -m research.experiments.queue`. |

## What this platform does not protect against

- A researcher who places restricted data in a publicly reachable research-mode deployment without a research token exposes it. Set a strong token and keep the API off the public internet unless you intend it to be reached.
- A weak or reused owner token can be guessed offline. Use a long random value.
- The in-memory rate limiter resets on restart and is per process. Run a single worker behind a reverse proxy, or add per-address limits at the proxy.
- The demo has no user accounts. Anyone can post anonymous feedback and events; this is intended, and it is rate-limited.

## December 2026 update — static edition and browser hardening

- **Static Worker headers** (`scripts/sites/orthoscope-static-worker.mjs`, verified with Wrangler on port 8799): Content-Security-Policy with `default-src 'self'`, inline styles/scripts permitted for the static Next export, `frame-ancestors 'none'`, `base-uri 'self'`, `form-action 'self'`, optional `connect-src` extension only from the server-side `ANALYTICS_ORIGIN` variable; `Referrer-Policy: strict-origin-when-cross-origin`; `X-Content-Type-Options: nosniff`; `X-Frame-Options: DENY`; `Cross-Origin-Opener-Policy: same-origin`; `Permissions-Policy` disabling camera, microphone, geolocation, payment and USB. `Strict-Transport-Security` is set by the HTTPS host when applicable.
- **Caching and 404 safety:** hashed `/_next/static/*` and `/education-data/assets/*` are immutable for one year; HTML and manifest must revalidate; `/version.json`, 404s and Worker errors are `no-store`; private routes return 404 HTML with the same security headers.
- **Build-time secret scan:** the static build fails if it finds localhost/dev ports, owner API paths, owner-token headers or runtime routes; `.env`, SQLite databases, checkpoints and restricted datasets are excluded from the build and source archive. No owner credential exists in frontend code.
- **Feedback hardening:** server-side Pydantic validation and length caps, honeypot field, minimum completion time (under 1.2 s rejected by the API), optional structured fields allow-list, per-address rate limit (default 20 per hour), no medical-data prompt, and honest static fallback. Reject responses use the generic error envelope.
- **Analytics hardening:** allow-listed events, server-side dedupe, 20-character campaign tags, stripped query strings, no stored IP addresses, 180-day purge (`ORTHOSCOPE_ANALYTICS_RETENTION_DAYS`), automated-browser exclusion and owner/local opt-out.
- **Dependency maintenance:** no packages were upgraded in this cycle. Run `pip list --outdated`, `bun outdated` and the lockfile checks before a release; `bun install --frozen-lockfile` keeps the tested lockfile.
- **Residual weakness:** Next.js static export needs inline hydration scripts and inline styles, so CSP allows `'unsafe-inline'` for scripts/styles (plus `'self'` and the optional collector origin). No third-party scripts are allowed, and there is no user-generated HTML in the public static edition, but this is weaker than a nonce/hash CSP. A strict CSP needs a server-rendered build.
- **Still requires human review:** screen-reader use, keyboard-only full pass, 200% text resize, contrast measurement with a dedicated tool and a qualified security review. No penetration test was run.

## Reporting a problem

Do not open a public issue that contains restricted data or a live secret. Use the feedback form for general reports and contact the maintainer privately for vulnerabilities.
