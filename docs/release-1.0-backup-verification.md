# OrthoScope 1.0.0 — backup and source archive verification

Date: 2026-12-23/24 UTC. This records the local backup, Git history bundle and source ZIP checks. All files stay on this machine; nothing was pushed to a remote. The detailed table below records the initial 1.0.0 backup `20261224-003225` (build `43222fd5824d`); after the contact-email rebuild `2283f91c0759`, the backup, source ZIP and checksums were regenerated. Current stamps, byte counts and hashes are in `RELEASE_1.0_CHECKSUMS.txt`; the final backup was verified by full extraction, per-file SHA-256 checks and a clean clone of its Git bundle, and the final ZIP by clean extraction.

## Final backup after contact-email rebuild (`2283f91c0759`)

Created with `.venv/bin/python scripts/create_local_backup.py` after commit `058ee81` (includes the Docker build-arg fix and Option A doc corrections).

| Item | Value |
| --- | --- |
| Backup stamp | `20261224-013124` |
| Working-tree archive | `backups/orthoscope-working-tree-20261224-013124.tar.gz` — **17,465,115 bytes**; SHA-256 `0a9540b37c02310c054c0c1f841da3ca1d2c74216e12929d5505e6d1965daee1` |
| Git history bundle | `backups/orthoscope-git-history-20261224-013124.bundle` — **56,448,459 bytes**; SHA-256 `413cf1f82a1d4197d9235e6e87f4b8d55bd9b84da9da388fbc75dbff4a6914f8` |
| Manifest | `backups/orthoscope-backup-20261224-013124.json` (689 files, 24,032,375 bytes) |
| Verification | Archive and bundle hashes match the manifest; clean `tar -xzf` extraction checked all 689 files (0 missing, 0 bad); extracted build is `2283f91c0759`; no `.env`, databases, `.pt`, `.run`, `screenshots`, `node_modules`, `.venv` or `atlas/packs` content; `git bundle verify` PASS (complete history); clean `git clone` HEAD = `058ee81` |
| Evidence | `docs/evidence/release-1.0/final-archive-verification.txt` |

The checksum sidecar `RELEASE_1.0_CHECKSUMS.txt` is updated after the backup and is excluded from the source ZIP; the backup's own copy of that sidecar predates this last checksum update, but the source in the backup is commit `058ee81`. Rollback archives are listed below.

## Verified local backup at initial 1.0.0 release (historical)

Created with `.venv/bin/python scripts/create_local_backup.py` for initial build `43222fd5824d` (the script records a per-file byte count and SHA-256 for every archived file).

| Item | Value |
| --- | --- |
| Backup stamp | `20261224-003225` (a second snapshot made after the local release commit) |
| Working-tree archive | `backups/orthoscope-working-tree-20261224-003225.tar.gz` — **17,441,364 bytes** |
| Archive SHA-256 | `b295647a5961c5a7b269483d34aea382fb6d90718adc26dac18d763bdeba690a` |
| Git history bundle | `backups/orthoscope-git-history-20261224-003225.bundle` — **56,242,171 bytes** |
| Bundle SHA-256 | `c77de0189432b22dcfaa8f28e8767570423fe1ff63707c386fdcf11d086783d9` |
| Manifest | `backups/orthoscope-backup-20261224-003225.json`, includes the 680-file list with SHA-256 |
| Included | **680 files, 23,952,539 bytes** |
| Latest snapshot and hashes | The current source ZIP, latest local backup and rollback archive hashes are recorded together in `RELEASE_1.0_CHECKSUMS.txt` |

### Verification performed

| Check | Result |
| --- | --- |
| Archive SHA-256 matches manifest | **PASS** |
| Bundle SHA-256 matches manifest | **PASS** |
| Clean `tar -xzf` extraction | **PASS** — 680 files extracted; total bytes 23,952,539 |
| Per-file verification of all 680 extracted files against the manifest (SHA-256 and bytes) | **PASS** — 680 checked, 0 missing, 0 mismatched, 0 extra |
| Archived `public-demo/education-build/version.json` | `build_id 43222fd5824d`, built `2026-12-24T00:07:14Z` |
| `docs/release-1.0-report.md`, `docs/medical-review-packet.md`, `docs/evidence/` present in extraction | **PASS** |
| Forbidden content in extraction (`.env`, `*.db`, `*.sqlite3`, `*.pt`, `atlas/packs`, `.run`, `screenshots`, `node_modules`) | **none found** |
| `git bundle verify` | **PASS** — records a complete history |
| Clean `git clone` of the bundle | **PASS** — HEAD `7c543c4` (release commit) |

### What the backup intentionally excludes

`.env` / `.env.local`, `.venv`, `node_modules`, caches, `*.db` / `*.sqlite3`, `data/`, `experiments/`, `models/` (only their README stubs are copied by the source archive; the backup writes neither), `atlas/packs/`, `public-demo/experiments`, `public-demo/models`, `public-demo/atlas-preview-build`, generated `education-data/` payload directories, `backups/`, `.run/`, `screenshots/`, the source ZIP and `.git` (history is in the bundle).

**Important limit:** because `education-data/` payloads are excluded, the backup restores source, docs, configs, tests and reference assets, but it is not a ready-to-serve static site by itself. Rebuild with `scripts/build_static_education.py` (or restore the generated education-data payload from another copy) after extraction. This also applies to the earlier `20261223-221856` backup: it contains `public-demo/education-build/version.json` `8b86287d5f97`, HTML, JS and 97 reference assets (163 build files) but **zero** `education-data/` entries, so it is not a complete rollback copy of the live site. A complete rollback copy **was** saved before the 1.0.0 deployment; see the next section.

## Complete rollback copy of the previous live build (`8b86287d5f97`, pre-deployment)

Before the owner-approved deployment on 2026-12-24, the live production site was mirrored completely into `backups/rollback-8b86287d5f97/site` and archived as `backups/rollback-8b86287d5f97.tar.gz`.

| Item | Value |
| --- | --- |
| Archive | `backups/rollback-8b86287d5f97.tar.gz` — **7,713,381 bytes** |
| Archive SHA-256 | `95367303443a0342b06726568ff0d86a106e97fbcc1e43922ac8c2c08d6cbb19` |
| Contents | `site/` (219 files, 10,776,893 bytes: 8 public pages, `_next` chunks and CSS, 73 education-data files = 72 assets + `manifest.json`, 97 reference files, metadata) plus `mirror-manifest.json` with SHA-256 for every file |
| Hash checks | All 72 education-data assets and all 97 reference files match the live manifest / 1.0 inventory; `tar -xzf` extraction is identical to the saved folder (`diff -qr`) |
| Local browser check | All 8 routes of the old build load in Chromium from the restored copy with 0 console errors and 0 failed requests |
| Record | `docs/evidence/release-1.0/rollback-copy-8b86287d5f97.txt` |

This archive is workspace-only and git-ignored; it is excluded from the source ZIP. It is a ready-to-serve copy of the pre-1.0.0 site. Rollback steps are in [release-1.0-deployment-rollback.md](release-1.0-deployment-rollback.md).

## Rollback copy of the previous live build (`43222fd5824d`, before contact-email rebuild)

Before deploying the contact-email rebuild `2283f91c0759`, the initial 1.0.0 build was saved to `backups/rollback-43222fd5824d/site` and archived as `backups/rollback-43222fd5824d.tar.gz`.

| Item | Value |
| --- | --- |
| Archive | `backups/rollback-43222fd5824d.tar.gz` — **8,053,770 bytes** |
| Archive SHA-256 | `02a3c6d4d8cebd9a24eec2b23e82f682fb3ba03b5dc869faa09a07178c1b7dcf` |
| Contents | `site/` (250 files, 11,726,338 bytes: the complete initial 1.0.0 static build, without contact email) and `report.json` with per-file metadata |
| Verification | `tar -xzf` extraction matched the saved folder (`diff -qr`); folder was taken from the verified, deployed build `43222fd5824d` and its `version.json` matches |
| Record | `docs/evidence/release-1.0/rollback-copy-43222fd5824d.txt` |

This archive is workspace-only and git-ignored; it is excluded from the source ZIP. Rollback steps: [release-1.0-deployment-rollback.md](release-1.0-deployment-rollback.md).

## Source ZIP

Built with `sh .run/build_source_zip.sh`.

| Item | Value |
| --- | --- |
| File | `orthoscope-research-source.zip` |
| Final bytes and SHA-256 | Recorded in `RELEASE_1.0_CHECKSUMS.txt` (workspace root, outside the archive) |
| Entry count and uncompressed bytes | Recorded in `RELEASE_1.0_CHECKSUMS.txt` (workspace root, outside the archive) |
| Top-level folder | `orthoscope-research/` |
| Embedded build | `public-demo/education-build/version.json` → build `2283f91c0759`, built `2026-12-24T01:09:12Z` (contact-email rebuild of 1.0.0) |
| Executable bits | Verified with `unzip -Z`: preserved on `docker-entrypoint.sh`, `scripts/serve_static.py`, `scripts/verify_release.py`, `scripts/bootstrap_demo.py`, `scripts/prepare_public_demo.py` and `scripts/seed_public_demo.py`; `scripts/verify_atlas.py` is stored as `-rw-r--r--` (not executable) in the archive |
| Final archive checksum | Recorded outside the archive in `RELEASE_1.0_CHECKSUMS.txt` at the workspace root and in the release message; an archive cannot contain its own final hash without changing it |

### Clean-extraction verification

| Check | Result |
| --- | --- |
| `unzip -q` into a fresh `/tmp` directory | **PASS** |
| Embedded build version | `2283f91c0759` (contact-email rebuild; initial 1.0.0 build was `43222fd5824d`) |
| Reference files in source tree and in embedded build | 99 and 99 |
| Forbidden paths (`.env`, `.env.local`, `*.db`, `*.sqlite3`, `*.pt`, `.run`, `atlas/packs`, `backups`, `screenshots`, `node_modules`, `.venv`) | **none found** |
| Focused shipped tests from extraction (`pytest tests/test_reference_images.py tests/test_medical_review_packet.py`) | **PASS** — 7 passed |
| `scripts/check_links.py` from extraction | **PASS** — 12 HTML files, 683 internal links, 10 sitemap URLs |

The shipped test suite in the workspace also passed in full (133 pytest tests, 84 Bun tests, typecheck). Node/Bun dependencies are not bundled in the ZIP; a reviewer who wants to run `bun test` from the extraction needs `bun install --frozen-lockfile` first. The workspace-only browser suites and axe-core under `.run/` are not shipped.

## Earlier backup relevant to rollback

- `backups/orthoscope-working-tree-20261223-221856.tar.gz` contains `public-demo/education-build/version.json` with `build_id 8b86287d5f97`, HTML, JS, reference assets and no `education-data/` payload. It supports source recovery but needs a rebuild/export before serving. The complete ready-to-serve rollback copy is `backups/rollback-8b86287d5f97.tar.gz` above. See [release-1.0-deployment-rollback.md](release-1.0-deployment-rollback.md).

## Restore instructions

```bash
mkdir -p /tmp/orthoscope-restore
tar -xzf backups/orthoscope-working-tree-20261224-013124.tar.gz -C /tmp/orthoscope-restore
git clone backups/orthoscope-git-history-20261224-013124.bundle /tmp/orthoscope-history
# Rebuild the static education bundle and its generated education-data payload:
#   NEXT_PUBLIC_EDUCATION_STATIC=1 NEXT_PUBLIC_CONTACT_EMAIL='orthoscope28@gmail.com' \
#     .venv/bin/python scripts/build_static_education.py \
#     --site-url https://orthoscope-education-y65uyy.freebuff.site
```

Backups are stored under `backups/`, which is git-ignored and excluded from the source ZIP. `.env`, databases, restricted datasets and private atlas packs are never included.
