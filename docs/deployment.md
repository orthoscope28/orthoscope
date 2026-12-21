# Deployment

This guide covers running OrthoScope Research locally, in Docker, and behind a reverse proxy for a public demonstration. For day-to-day setup see [installation.md](installation.md).

## What can be deployed publicly

A public deployment should run in **demo mode**. It exposes the synthetic development fixture and the stored experiment results, and nothing restricted.

| Mode | `ORTHOSCOPE_MODE` | Who can see restricted data | Use |
| --- | --- | --- | --- |
| Public demo | `demo` (default) | Nobody | Public URL |
| Local research | `research` on a machine you control | Direct local requests, or holders of `X-Research-Token` | Running experiments and viewing authorized data |

Do not run research mode on a public host without `ORTHOSCOPE_RESEARCH_TOKEN`, and do not place restricted data on a public host at all unless the dataset agreement permits it.

## Local production build (without Docker)

```bash
# API
uvicorn backend.main:app --host 0.0.0.0 --port 8000

# Web interface (second terminal)
cd frontend
bun install --frozen-lockfile
BACKEND_URL=http://127.0.0.1:8000 bun run build
BACKEND_URL=http://127.0.0.1:8000 bun run start
```

Prerequisites: Python 3.12 environment from `requirements.txt`, Bun (or Node.js 20+). To generate the synthetic fixture and the experiment artifacts that the demo shows, follow [reproduction.md](reproduction.md).

## Docker Compose

```bash
docker compose up --build
```

- API: `http://localhost:8000`, web: `http://localhost:3000`.
- Volumes: `data/`, `experiments/`, `models/`, `configs/`.
- Default mode: `demo`.
- The compose file passes `ORTHOSCOPE_MODE` and `ORTHOSCOPE_RESEARCH_TOKEN` from your shell or a local `.env` file. Set them there, never in the committed file.
- The web container needs `BACKEND_URL` pointing at the API service; the compose file sets this.

## Environment variables

| Variable | Default | Purpose |
| --- | --- | --- |
| `ORTHOSCOPE_MODE` | `demo` | `demo` or `research` |
| `ORTHOSCOPE_RESEARCH_TOKEN` | unset | Secret for `X-Research-Token` |
| `ORTHOSCOPE_OWNER_TOKEN` | unset | Secret for `X-Owner-Token` (owner console `/admin`). Unset means the console is closed (`owner_token_not_configured`) |
| `ORTHOSCOPE_CORS_ORIGINS` | `http://localhost:3000,http://127.0.0.1:3000` | Allowed browser origins |
| `ORTHOSCOPE_DATA_DIR` | `data` | Base directory for local datasets |
| `ORTHOSCOPE_DB_PATH` | `data/orthoscope.db` | SQLite file for analytics and feedback |
| `ORTHOSCOPE_EXPERIMENTS_DIR` | `experiments` | Experiment records and artifacts |
| `ORTHOSCOPE_GITHUB_URL` | placeholder | Repository link on the About page |
| `ORTHOSCOPE_RATE_LIMIT_EVENTS_PER_MIN` | `300` | Analytics events per minute per client address |
| `ORTHOSCOPE_RATE_LIMIT_FEEDBACK_PER_HOUR` | `20` | Feedback submissions per hour per client address |
| `BACKEND_URL` | `http://127.0.0.1:8000` | API origin for the Next.js rewrite |

Generate secrets with a password manager or `openssl rand -hex 32`. Keep them in the hosting provider's secret settings or a local `.env` file. Never commit them.

## Reverse proxy (HTTPS)

Put the Next.js server and the API behind one HTTPS reverse proxy, for example Caddy or nginx, so that `/api/*` and the pages share one origin.

Example Caddyfile:

```
orthoscope.example.org {
    handle /api/* {
        reverse_proxy 127.0.0.1:8000
    }
    handle {
        reverse_proxy 127.0.0.1:3000
    }
}
```

With this layout the browser calls `/api/...` on the same origin. Set `ORTHOSCOPE_CORS_ORIGINS=https://orthoscope.example.org` if the frontend calls the API directly.

Notes:

- The API sees proxied requests as coming from the proxy. Forwarded headers (`X-Forwarded-For`, `X-Forwarded-Host`, `Forwarded`) are present on these requests, so the direct-local research bypass does not apply to them. Keep the API in demo mode on a public host.
- The proxy must pass the `X-Owner-Token` header to `/api/owner/*` unchanged. Do not log request headers.
- The owner console is at `https://orthoscope.example.org/admin`. The token is entered there and kept only in the browser tab's `sessionStorage`.
- SQLite lives on a persistent volume (`data/orthoscope.db`). Back it up if the analytics history matters to you. Bind-mount `data/` in the container.

## Persistent data

| Path | Content | Backup? |
| --- | --- | --- |
| `data/orthoscope.db` | Anonymous analytics events and private feedback | Yes, if you want to keep history |
| `experiments/`, `models/` | Reproducible research artifacts shown by the demo | Optional; they can be regenerated |
| `data/synthetic/` | Synthetic fixture requested by the public demo | Optional; regenerate with the command in `README.md` |

Container restarts keep these paths when they are mounted volumes.

## Public demo checklist

- [ ] `ORTHOSCOPE_MODE=demo`
- [ ] `ORTHOSCOPE_OWNER_TOKEN` set to a long random value (or left unset to close the console)
- [ ] `ORTHOSCOPE_GITHUB_URL` set to the real repository URL
- [ ] Synthetic fixture generated and summary written (`python -m research.prepare_data --config configs/synthetic_mrnet.yaml --full`)
- [ ] Experiment artifacts present, or the empty states will explain that no experiments exist
- [ ] No restricted dataset under `data/`
- [ ] `/api/health` returns `mode: demo`
- [ ] `/admin` asks for a token and refuses a wrong one
- [ ] Feedback form stores an entry and it appears in the owner console

## CI

`.github/workflows/ci.yml` runs two jobs on push and pull request: Python tests (`pytest`) and frontend type-check plus production build (`bun run build`). CI has never been run on GitHub from this workspace; see the final development report for status.
