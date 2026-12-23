# OrthoScope Research: source availability

As of 2026-12-22.

## Done

- All earlier work is committed to git in the project folder on the branch `freebuff/7e0d8efd50ddd8dcab3f4cac` (latest commit `7acdbb4`). The release-candidate changes from this session are in the working tree and are not committed yet (nothing was pushed).
- Source archive ready to share: `orthoscope-research-source.zip` in the project root. It was rebuilt from the working tree on 2026-12-22 and contains the release-candidate source, docs and 13 inspected screenshots (no datasets, no model weights, no experiment artifacts, no `public-demo/experiments` or `public-demo/models`, no `public-demo/MANIFEST.json`, no `node_modules`, no virtual environment, no `.run/`). It is about 2.87 MB and contains 256 files plus their folders (313 entries). It was extracted to a clean temporary directory, bootstrapped with `scripts/bootstrap_demo.py --profile quick`, and tested there; see `RELEASE_REPORT.md`.
- A git bundle with the full commit history through commit `7acdbb4` is at `.run/orthoscope-research.bundle`. The bundle does not include uncommitted working-tree changes.
- Ignored paths (`data/*`, `experiments/*`, `models/*`, `public-demo/experiments/`, `public-demo/models/`, `public-demo/MANIFEST.json`, `public-demo.previous/`, `.run/`, `.venv/`, `node_modules/`, `.next/`, SQLite files, `.env`) were verified not to be in the archive; only the tracked `README.md` files remain in `data/`, `experiments/`, `models/` and `public-demo/`. `docker-entrypoint.sh` and `scripts/*.py` are executable (`755`) after Linux extraction.
- The bundled synthetic data and the generated demo bundle are ignored by git. A fresh clone must generate them again (commands in `README.md` and `docs/deployment.md`).

## Missing: a public link

No public link exists yet. No hosting provider account or repository is connected to this chat, and no domain is owned here. A public link needs one external account.

## Option 1: public code on GitHub (recommended)

1. Create an empty repository on GitHub (for example `orthoscope-research`), public, without a README or license.
2. In the project folder, commit the current changes if you want them in the repository, then add the remote and push the branch:

```bash
git add -A
git commit -m "Public-ready website, runtime API proxy and synthetic demo bundle"
git remote add origin https://github.com/<your-username>/orthoscope-research.git
git push -u origin freebuff/7e0d8efd50ddd8dcab3f4cac:main
```

3. The repository URL `https://github.com/<your-username>/orthoscope-research` is the public link. GitHub runs the included CI workflow (`.github/workflows/ci.yml`) on the first push.
4. Before sharing, check the commit author. Earlier commits use the placeholder `OrthoScope Research <orthoscope-research@users.noreply.github.com>`. To use your own name, set `git config user.name` and `git config user.email` before you commit.

## Option 2: send the source as a zip

The file `orthoscope-research-source.zip` can be uploaded or attached directly. It is about 2.87 MB and contains 256 files plus folders: the release-candidate source, docs and screenshots (it includes the uncommitted working-tree changes).

## Option 3: a public live demo

A public live demo needs more than source. The API is a Python server with state on disk, and the frontend (Next.js) calls it. The Freebuff Sites service supports static sites and Workers, not Node or Bun servers or Python apps, so this app does not run there as-is.

The hosting steps are in [docs/deployment.md](docs/deployment.md):

- Host both services on a Docker host (for example Fly.io, Railway or a small VPS). Run `python scripts/prepare_public_demo.py` first to build the synthetic-only demo bundle (17 synthetic experiments = 15 full-suite + 2 quick-profile, 1513 files, about 94 MB) so the Experiments, Model Comparison and explanation-overlay pages have data.
- A Git-based Render deployment also works; it does not include the gitignored demo bundle, so those three areas show empty states there.
- Set `ORTHOSCOPE_MODE=demo`, `ORTHOSCOPE_OWNER_TOKEN` (long random secret for `/admin`) and `ORTHOSCOPE_GITHUB_URL` on the API service, and `BACKEND_URL` (optional `SITE_URL`) on the web service.
- Give the API a writable disk at `/app/data` (container user uid 10001) if analytics and feedback must survive restarts.

## Limits to state when you share

The bundled data is synthetic (computer-generated) and the results only check the software pipeline. Real Stanford MRNet data is restricted and not included. The project is for research and education only; it is not for diagnosis or clinical use.
