# Private repository setup (not executed)

**Status:** prepared instructions only. No remote repository exists, no remote was
added and nothing was pushed. Push only after the owner gives separate written
authorization.

## What the local Git checkpoint contains

- Checkpoint commit `2e82fed` (2026-12-23, before the improvement cycle) on branch
  `freebuff/7e0d8efd50ddd8dcab3f4cac`.
- The checkpoint includes source, docs, configs, tests and publication records.
- It excludes (via `.gitignore`): `.env` / `.env.local`, `.venv/`, `node_modules/`,
  build caches, SQLite databases, `data/`, `experiments/`, `models/`, private atlas
  imaging packs (`atlas/packs/`), `backups/`, `.run/`, `screenshots/`,
  `public-demo/education/` (regenerated bundle) and the generated source ZIP.

## Before you push: owner checklist

1. Decide the repository owner and visibility. A **private** repository is
   recommended until data rights, reader review and pilot testing are complete.
2. Choose the account you will authorize (for example GitHub under your own
   account or an organization you control). Do not reuse credentials from another
   project.
3. Confirm the commit author identity. Earlier commits use the neutral placeholder
   `OrthoScope Research <orthoscope-research@users.noreply.github.com>`. Set your own
   name and email locally only if you want them public:
   ```bash
   git config user.name "Your Name"
   git config user.email "you@example.com"
   ```
4. Confirm the history contains no secret or private data. Check:
   ```bash
   git log --all --stat -- .env
   git grep -nE "ORTHOSCOPE_OWNER_TOKEN=.+|BEGIN (RSA|OPENSSH) PRIVATE KEY" $(git rev-list --all) -- 2>/dev/null | head
   ```
   Never commit `.env`, the SQLite database, `atlas/packs/`, raw datasets, model
   weights, feedback entries or screenshots containing personal information.
5. Optional: review `docs/dataset-permissions.md` for which datasets stay private.

## Steps after authorization (GitHub example)

1. In the GitHub web UI or CLI, create an **empty private** repository named
   `orthoscope-research` (no README, no .gitignore, no licence template).
2. In the project folder, add the remote and push the branch:
   ```bash
   git remote add origin https://github.com/<your-account>/orthoscope-research.git
   git push -u origin freebuff/7e0d8efd50ddd8dcab3f4cac:main
   ```
   If the repository should keep the branch name, push
   `freebuff/7e0d8efd50ddd8dcab3f4cac` without `:main`.
3. Use a personal access token or SSH key through GitHub's normal sign-in. Never
   place the token in a file, a remote URL saved to disk, or chat.
4. After the first push, check in the GitHub UI that no `.env`, `.db`, `.pt`,
   `atlas/packs/` or `data/` files appear in the tree or history.
5. Optional: enable GitHub secret scanning and branch protection on `main`.

## Before making a repository public

- Replace the placeholder `ORTHOSCOPE_GITHUB_URL` default
  (`https://github.com/your-org/orthoscope-research`) with the real URL only after
  the repository is live.
- Run `python scripts/create_local_backup.py` and the release verification first.
- Do not publish `atlas/packs/` or any dataset whose status in
  `docs/dataset-permissions.md` is not `ready`.

## Where the backups are

`backups/` holds a working-tree archive, a full Git history bundle and a JSON
manifest with SHA-256 checksums. See `backups/orthoscope-backup-*.json` for the
restore commands.
