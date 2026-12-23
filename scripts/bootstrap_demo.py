#!/usr/bin/env python3
"""Bootstrap an OrthoScope Research demonstration checkout (cross-platform, stdlib only).

Two clearly separated profiles:

``--profile quick`` (default)
    Idempotent, CPU-friendly path for a clean machine.
    1. Reuses the documented synthetic fixture at ``data/synthetic/mrnet_synthetic_v1``
       (90 train / 40 val / 40 test, 12 slices, 128 px, seed 7, missing-plane rate 0.07).
       Generates it with the exact documented parameters only when it is absent.
    2. Reuses the full synthetic fixture if it exists, otherwise generates the quick
       fixture ``data/synthetic/mrnet_quick_v1`` (30/12/12, 8 slices, 64 px, seed 7,
       missing-plane rate 0.07).
    3. Trains the matched quick-profile pair (mean pooling vs gated attention, seed 42,
       3 epochs, 64 px) when no completed ``quick-profile`` run exists for that model.
       The quick profile has its own dataset id (``synthetic-mrnet-quick``), its own model
       ids (``quick-attn-resnet-mean`` / ``quick-attn-resnet-gated``) and its own configs.
       It never edits the full suite and never overwrites existing runs.

``--profile full``
    Generates the documented synthetic fixture when absent, then runs the full 15-run
    suite ``configs/suites/attention_vs_pooling.yaml`` only when no suite runs exist.
    If the suite is already present (or only partly present), it skips with a message.

Nothing here downloads data, contacts a network service, or accepts a dataset agreement.
The public demo uses computer-generated phantoms only (not patient images).

Usage::

    python scripts/bootstrap_demo.py --profile quick
    python scripts/bootstrap_demo.py --profile full
    python scripts/bootstrap_demo.py --profile quick --verify
"""
from __future__ import annotations

import argparse
import hashlib
import json
import subprocess
import sys
from pathlib import Path

ROOT_DEFAULT = Path(__file__).resolve().parent.parent

FULL_FIXTURE = "data/synthetic/mrnet_synthetic_v1"
FULL_CONFIG = "configs/synthetic_mrnet.yaml"
FULL_ARGS = ["--train", "90", "--val", "40", "--test", "40", "--slices", "12", "--size", "128", "--seed", "7", "--missing-plane-rate", "0.07"]

QUICK_FIXTURE = "data/synthetic/mrnet_quick_v1"
QUICK_CONFIG = "configs/synthetic_mrnet_quick.yaml"
QUICK_ARGS = ["--train", "30", "--val", "12", "--test", "12", "--slices", "8", "--size", "64", "--seed", "7", "--missing-plane-rate", "0.07"]
QUICK_DATASET_ID = "synthetic-mrnet-quick"
QUICK_RUNS = [
    ("configs/runs/quick_attention_mean.yaml", "quick-attn-resnet-mean"),
    ("configs/runs/quick_attention_gated.yaml", "quick-attn-resnet-gated"),
]
SUITE_CONFIG = "configs/suites/attention_vs_pooling.yaml"
SUITE_RUNS = 15
SUITE_COMPARISON = "experiments/comparisons/attention_vs_pooling_latest.json"


def _say(msg: str = "") -> None:
    print(f"[bootstrap] {msg}", flush=True)


def _run(root: Path, args: list[str], label: str) -> None:
    cmd = [sys.executable, *args]
    _say(f"{label}: {' '.join(args)}")
    env = None
    result = subprocess.run(cmd, cwd=str(root), env=env)
    if result.returncode != 0:
        raise SystemExit(f"[bootstrap] FAILED ({label}): exit code {result.returncode}. Command: {' '.join(args)}")


def _sha256(path: Path) -> str | None:
    if not path.is_file():
        return None
    h = hashlib.sha256()
    with open(path, "rb") as fh:
        for chunk in iter(lambda: fh.read(65536), b""):
            h.update(chunk)
    return h.hexdigest()


def _fixture_present(root: Path, rel: str) -> bool:
    fixture = root / rel
    return (fixture / "train").is_dir() and (fixture / "PROVENANCE.json").is_file()


def _fixture_summary(root: Path, rel: str, config_rel: str) -> dict:
    fixture = root / rel
    prov = {}
    try:
        prov = json.loads((fixture / "PROVENANCE.json").read_text(encoding="utf-8"))
    except Exception:
        prov = {}
    splits = {k: (v or {}).get("n_exams") for k, v in (prov.get("splits") or {}).items()}
    return {
        "path": str(fixture.resolve()),
        "config": config_rel,
        "dataset_id": prov.get("dataset_id"),
        "splits": splits,
        "params": prov.get("params") or {},
        "provenance_sha256": _sha256(fixture / "PROVENANCE.json"),
        "synthetic": bool(prov.get("synthetic", True)),
    }


def ensure_fixture(root: Path, rel: str, config_rel: str, args: list[str], label: str) -> dict:
    """Reuse an existing synthetic fixture; generate + summarise it only when absent."""
    if not (root / config_rel).is_file():
        raise SystemExit(f"[bootstrap] Missing dataset config {config_rel}. Run this script from a full checkout.")
    if _fixture_present(root, rel):
        info = _fixture_summary(root, rel, config_rel)
        _say(f"{label} fixture already present, reusing it: {info['path']} (seed={info['params'].get('seed')}, splits={info['splits']})")
        return info
    fixture = root / rel
    if fixture.exists() and any(fixture.iterdir()):
        _say(f"{label} fixture directory exists but is incomplete; regenerating the synthetic fixture only (no research runs are touched).")
        gen_args = ["-m", "research.data.synthetic", "--config", config_rel, *args, "--force"]
    else:
        gen_args = ["-m", "research.data.synthetic", "--config", config_rel, *args]
    _run(root, gen_args, f"generate {label} synthetic fixture (computer phantoms, not patient images)")
    _run(root, ["-m", "research.prepare_data", "--config", config_rel, "--full"], f"verify {label} fixture and write dataset summary")
    info = _fixture_summary(root, rel, config_rel)
    if not _fixture_present(root, rel) or not info.get("provenance_sha256"):
        raise SystemExit(f"[bootstrap] Synthetic fixture generation did not produce {rel}.")
    _say(f"{label} fixture ready: {info['path']} splits={info['splits']} provenance_sha256={info['provenance_sha256'][:16]}…")
    return info


def _load_registry(root: Path) -> dict:
    path = root / "experiments" / "registry.json"
    if not path.is_file():
        return {"next_id": 1, "experiments": []}
    try:
        data = json.loads(path.read_text(encoding="utf-8"))
    except Exception as exc:
        raise SystemExit(f"[bootstrap] experiments/registry.json is not valid JSON ({type(exc).__name__}). Fix or move it before bootstrapping.")
    if not isinstance(data, dict) or not isinstance(data.get("experiments"), list):
        raise SystemExit("[bootstrap] experiments/registry.json has an unexpected shape; expected {'next_id': int, 'experiments': [...]}.")
    return data


def _completed_runs(root: Path) -> list[dict]:
    """Return completed experiment records with their tags, model id and dataset id (read-only)."""
    out: list[dict] = []
    for entry in _load_registry(root).get("experiments", []):
        if not isinstance(entry, dict) or entry.get("status") != "completed":
            continue
        exp_id = str(entry.get("id") or "")
        run_path = root / "experiments" / exp_id / "run.json"
        if not exp_id or not run_path.is_file():
            continue
        try:
            run = json.loads(run_path.read_text(encoding="utf-8"))
        except Exception:
            continue
        model = run.get("model") or {}
        dataset = run.get("dataset") or {}
        out.append(
            {
                "id": exp_id,
                "name": run.get("name"),
                "tags": list(run.get("tags") or entry.get("tags") or []),
                "model_id": model.get("id"),
                "version": model.get("version"),
                "dataset_id": dataset.get("id"),
                "synthetic": bool(dataset.get("synthetic")),
                "completed_at": run.get("completed_at"),
            }
        )
    return out


def bootstrap_quick(root: Path) -> dict:
    full = ensure_fixture(root, FULL_FIXTURE, FULL_CONFIG, FULL_ARGS, "documented full")
    quick = ensure_fixture(root, QUICK_FIXTURE, QUICK_CONFIG, QUICK_ARGS, "quick-profile")
    completed = _completed_runs(root)
    trained: list[dict] = []
    reused: list[dict] = []
    for config_rel, model_id in QUICK_RUNS:
        if not (root / config_rel).is_file():
            raise SystemExit(f"[bootstrap] Missing quick run config {config_rel}.")
        existing = [
            r
            for r in completed
            if r["model_id"] == model_id and r["dataset_id"] == QUICK_DATASET_ID and "quick-profile" in r["tags"]
        ]
        if existing:
            run = existing[-1]
            reused.append(run)
            _say(f"quick run already exists for {model_id}: {run['id']} ({run['version']}); skipping (nothing overwritten)")
            continue
        _say(f"training quick-profile run {config_rel} (3 epochs on the small quick fixture; CPU-friendly)")
        _run(root, ["-m", "research.train", "--config", config_rel], f"train {model_id}")
        refreshed = _completed_runs(root)
        match = [r for r in refreshed if r["model_id"] == model_id and r["dataset_id"] == QUICK_DATASET_ID and "quick-profile" in r["tags"]]
        if not match:
            raise SystemExit(f"[bootstrap] Training {config_rel} finished but no completed quick-profile run for {model_id} was found in experiments/registry.json.")
        trained.append(match[-1])
    summary = {
        "full_fixture": full,
        "quick_fixture": quick,
        "trained": trained,
        "reused": reused,
        "quick_runs": reused + trained,
    }
    return summary


def bootstrap_full(root: Path) -> dict:
    full = ensure_fixture(root, FULL_FIXTURE, FULL_CONFIG, FULL_ARGS, "documented full")
    if not (root / SUITE_CONFIG).is_file():
        raise SystemExit(f"[bootstrap] Missing suite config {SUITE_CONFIG}.")
    completed = _completed_runs(root)
    suite_like = [r for r in completed if r["synthetic"] and r["dataset_id"] == "synthetic-mrnet"]
    comparison_exists = (root / SUITE_COMPARISON).is_file()
    if comparison_exists and len(suite_like) >= SUITE_RUNS:
        _say(f"full suite already present ({len(suite_like)} completed synthetic-mrnet runs, comparison saved); skipping (nothing overwritten)")
        return {"full_fixture": full, "suite_ran": False, "suite_runs_completed": len(suite_like)}
    if suite_like:
        _say(
            f"found {len(suite_like)} completed synthetic-mrnet run(s) but not a complete saved suite; "
            "refusing to re-run the full suite automatically so existing runs are never overwritten. "
            "Inspect experiments/registry.json and run the suite manually only if you intend to add new runs: "
            f"python -m research.experiments.suite --suite {SUITE_CONFIG}"
        )
        return {"full_fixture": full, "suite_ran": False, "suite_runs_completed": len(suite_like), "partial": True}
    _say("running the full 15-run suite (CPU; each run trains up to 14 epochs with early stopping; this takes a while)")
    _run(root, ["-m", "research.experiments.suite", "--suite", SUITE_CONFIG], "run full attention-vs-pooling suite")
    completed = _completed_runs(root)
    suite_like = [r for r in completed if r["synthetic"] and r["dataset_id"] == "synthetic-mrnet"]
    return {"full_fixture": full, "suite_ran": True, "suite_runs_completed": len(suite_like)}


def _run_verification(root: Path, profile: str, api: str | None) -> int:
    script = root / "scripts" / "verify_release.py"
    if not script.is_file():
        _say("scripts/verify_release.py is missing; cannot run verification.")
        return 1
    cmd = [sys.executable, str(script), "--profile", profile]
    if api:
        cmd += ["--api", api]
    _say("running verification: " + " ".join(cmd))
    return subprocess.run(cmd, cwd=str(root)).returncode


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Bootstrap an OrthoScope Research demo (synthetic data only; idempotent).")
    parser.add_argument("--profile", choices=["quick", "full"], default="quick", help="quick = small 2-run pair on a small fixture (default); full = 15-run suite")
    parser.add_argument("--root", default=str(ROOT_DEFAULT), help="Repository root (default: parent of this script).")
    parser.add_argument("--verify", action="store_true", help="Run scripts/verify_release.py after bootstrapping.")
    parser.add_argument("--api", default=None, help="Optional running API URL passed to verify_release.py, e.g. http://127.0.0.1:8000")
    args = parser.parse_args(argv)
    root = Path(args.root).resolve()
    if not (root / "research").is_dir():
        _say(f"{root} does not look like an OrthoScope Research checkout (no research/ package).")
        return 2

    _say(f"repository: {root}")
    _say(f"profile: {args.profile} (synthetic data only; no downloads, no patient images)")
    if args.profile == "quick":
        summary = bootstrap_quick(root)
        _say("")
        _say("Quick profile summary")
        _say(f"  documented full fixture: {summary['full_fixture']['path']} (splits={summary['full_fixture']['splits']})")
        _say(f"  quick fixture:           {summary['quick_fixture']['path']} (splits={summary['quick_fixture']['splits']})")
        for run in summary["quick_runs"]:
            _say(f"  quick run: {run['id']}  model={run['model_id']} {run['version']}  ({'trained now' if run in summary['trained'] else 'already present'})  artifacts=experiments/{run['id']}/")
        _say("  These two runs form the quick-profile comparison (mean pooling vs gated attention, seed 42).")
        _say("  They use the separate dataset id 'synthetic-mrnet-quick' and are NOT part of the full 15-run suite.")
        _say(f"  Full research suite: python scripts/bootstrap_demo.py --profile full  (or: python -m research.experiments.suite --suite {SUITE_CONFIG})")
    else:
        summary = bootstrap_full(root)
        _say("")
        _say("Full profile summary")
        _say(f"  documented full fixture: {summary['full_fixture']['path']} (splits={summary['full_fixture']['splits']})")
        _say(f"  completed synthetic-mrnet runs: {summary['suite_runs_completed']}")
        if summary.get("suite_ran"):
            _say("  suite ran now; comparison saved under experiments/comparisons/")
        elif summary.get("partial"):
            _say("  partial suite detected: nothing was re-run. See the message above.")
        else:
            _say("  suite already present: skipped (nothing overwritten)")
    _say("")
    _say("Next: start the API and web app (see docs/installation.md), or run python scripts/verify_release.py")
    rc = 0
    if args.verify:
        rc = _run_verification(root, args.profile, args.api)
    return rc


if __name__ == "__main__":
    raise SystemExit(main())
