# OrthoScope Research: source availability

As of 2026-12-21.

## Done

- All source files are committed to git in the project folder on the branch `freebuff/7e0d8efd50ddd8dcab3f4cac` (commit `dcaccad`, 139 files).
- Source archive ready to share: `orthoscope-research-source.zip` in the project root. It contains only source (no datasets, no model weights, no experiment artifacts, no `node_modules`, no virtual environment).
- A git bundle with the full commit history is at `.run/orthoscope-research.bundle`.
- Ignored paths (`data/`, `experiments/*`, `models/*`, `.run/`, `.venv/`, `node_modules/`, `.next/`) were verified not to be in the commit or the archive.
- The bundled synthetic data is ignored by git. A fresh clone must generate it again with the command in `README.md`.

## Missing: a public link

No public link exists yet. No hosting provider account or repository is connected to this chat, and no domain is owned here. A public link needs one external account.

## Option 1: public code on GitHub (recommended)

1. Create an empty repository on GitHub (for example `orthoscope-research`), public, without a README or license.
2. In the project folder, add the remote and push the branch:

```bash
git remote add origin https://github.com/<your-username>/orthoscope-research.git
git push -u origin freebuff/7e0d8efd50ddd8dcab3f4cac:main
```

3. The repository URL `https://github.com/<your-username>/orthoscope-research` is the public link. GitHub runs the included CI workflow (`.github/workflows/ci.yml`) on the first push.
4. Before sharing, the commit author is set to a placeholder (`OrthoScope Research <orthoscope-research@users.noreply.github.com>`). To use your own name on the commit, amend it with `git commit --amend --author="Your Name <you@example.com>"` before pushing.

## Option 2: send the source as a zip

The file `orthoscope-research-source.zip` can be uploaded or attached directly. It is 339 KB and contains 177 entries (files and folders).

## Option 3: a public live demo

A public live demo needs more than source. The API is a Python server with state on disk, and the frontend calls it. The Freebuff Sites service supports static sites and Workers, not Node or Bun servers or Python apps, so this app does not run there as-is. A public demo would need container hosting (for example a small VM or a container service) running `docker compose up --build`, with the domain and HTTPS set up by the host.

## Limits to state when you share

The bundled data is synthetic (computer-generated) and the results only check the software pipeline. Real Stanford MRNet data is restricted and not included. The project is for research and education only; it is not for diagnosis or clinical use.
