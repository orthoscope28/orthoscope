#!/usr/bin/env python3
"""Verification command for an OrthoScope Research checkout (stdlib only, cross-platform).

Runs the same checks a reviewer can rerun by hand and prints a PASS/FAIL/SKIP matrix with
timings. It never trains models, never downloads data and never starts servers.

    python scripts/verify_release.py --profile release
    python scripts/verify_release.py --profile quick --api http://127.0.0.1:8000

Steps:
- Python: compileall over backend, research, scripts and tests; pytest.
- Frontend (when Bun is installed): bun install --frozen-lockfile if node_modules is
  missing; bun test; bun run typecheck; bun run build (skipped with --skip-build).
- Artifact inventory: completed synthetic experiments and registered models (information).
- Live API (only when --api is given): /api/health, /api/capabilities, /api/experiments,
  /api/models and /api/research-cases.

Exit code is 1 if any step is FAIL. SKIP is not a failure and is reported with the reason.
"""
from __future__ import annotations

import argparse
import json
import os
import shutil
import subprocess
import sys
import time
import urllib.error
import urllib.request
from pathlib import Path

ROOT_DEFAULT = Path(__file__).resolve().parent.parent


class Check:
    def __init__(self, name: str, profile: str | None = None):
        self.name = name
        self.profile = profile
        self.status = "PENDING"
        self.seconds = 0.0
        self.detail = ""

    def as_dict(self) -> dict:
        return {"name": self.name, "status": self.status, "seconds": round(self.seconds, 2), "detail": self.detail}


def _run_cmd(cmd: list[str], cwd: Path, env: dict | None = None, tail: int = 25) -> tuple[bool, str, float]:
    start = time.time()
    try:
        res = subprocess.run(cmd, cwd=str(cwd), env=env, capture_output=True, text=True)
    except FileNotFoundError as exc:
        return False, f"command not found: {exc}", time.time() - start
    elapsed = time.time() - start
    output = (res.stdout or "") + ("\n" + res.stderr if res.stderr else "")
    if res.returncode != 0:
        lines = [ln for ln in output.strip().splitlines() if ln.strip()]
        return False, "\n".join(lines[-tail:]), elapsed
    return True, "", elapsed


def _http_get(url: str, timeout: float = 15.0) -> tuple[int, bytes]:
    req = urllib.request.Request(url, headers={"Accept": "application/json", "User-Agent": "orthoscope-verify-release"})
    try:
        with urllib.request.urlopen(req, timeout=timeout) as resp:
            return resp.status, resp.read()
    except urllib.error.HTTPError as exc:
        return exc.code, exc.read()


def _artifact_counts(root: Path) -> tuple[int, int, list[str]]:
    exp_dir = root / "experiments"
    exp_ids: list[str] = []
    reg = exp_dir / "registry.json"
    if reg.is_file():
        try:
            for e in json.loads(reg.read_text(encoding="utf-8")).get("experiments", []):
                if e.get("status") == "completed":
                    exp_ids.append(str(e.get("id")))
        except Exception:
            pass
    model_count = 0
    mreg = root / "models" / "registry.json"
    if mreg.is_file():
        try:
            model_count = len(json.loads(mreg.read_text(encoding="utf-8")).get("models", []))
        except Exception:
            pass
    return len(exp_ids), model_count, exp_ids


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Run OrthoScope Research verification checks and print a PASS/FAIL/SKIP matrix.")
    parser.add_argument("--profile", choices=["quick", "full", "release"], default="release")
    parser.add_argument("--root", default=str(ROOT_DEFAULT), help="Repository root (default: parent of this script).")
    parser.add_argument("--api", default=None, help="Running API URL for live HTTP checks, e.g. http://127.0.0.1:8000")
    parser.add_argument("--skip-build", action="store_true", help="Skip the Next.js production build (developer fast path).")
    parser.add_argument("--json", dest="json_out", default=None, help="Optional path to write the machine-readable results.")
    args = parser.parse_args(argv)
    root = Path(args.root).resolve()
    if not (root / "backend").is_dir() or not (root / "research").is_dir():
        print(f"[verify] {root} does not look like an OrthoScope Research checkout.")
        return 2

    checks: list[Check] = []
    env_base = dict(os.environ)
    env_base["PYTHONDONTWRITEBYTECODE"] = "1"

    # 1. Python compile
    c = Check("python: compileall backend research scripts tests")
    cmd = [sys.executable, "-m", "compileall", "-q", "backend", "research", "scripts", "tests"]
    ok, detail, sec = _run_cmd(cmd, root, env_base)
    c.status, c.detail, c.seconds = ("PASS" if ok else "FAIL"), detail, sec
    checks.append(c)

    # 2. pytest
    c = Check("python: pytest")
    pytest_args = [sys.executable, "-m", "pytest", "-q"]
    ok, detail, sec = _run_cmd(pytest_args, root, env_base, tail=40)
    c.status, c.detail, c.seconds = ("PASS" if ok else "FAIL"), detail, sec
    if ok:
        c.detail = ""
    checks.append(c)

    # 3-6. Frontend
    bun = shutil.which("bun")
    frontend = root / "frontend"
    if not frontend.is_dir() or not bun:
        reason = "bun not found on PATH" if not bun else "frontend/ folder missing"
        for name in ("frontend: bun install --frozen-lockfile", "frontend: bun test", "frontend: bun run typecheck", "frontend: bun run build"):
            c = Check(name)
            c.status, c.detail = "SKIP", reason
            checks.append(c)
    else:
        env_fe = dict(env_base)
        env_fe.setdefault("NEXT_TELEMETRY_DISABLED", "1")
        env_fe.setdefault("BACKEND_URL", "http://127.0.0.1:8000")
        if not (frontend / "node_modules").is_dir():
            c = Check("frontend: bun install --frozen-lockfile")
            ok, detail, sec = _run_cmd([bun, "install", "--frozen-lockfile"], frontend, env_fe)
            c.status, c.detail, c.seconds = ("PASS" if ok else "FAIL"), detail, sec
            checks.append(c)
        else:
            c = Check("frontend: bun install --frozen-lockfile")
            c.status, c.detail = "SKIP", "node_modules already present"
            checks.append(c)
        for name, cmd in (
            ("frontend: bun test", [bun, "test"]),
            ("frontend: bun run typecheck", [bun, "run", "typecheck"]),
        ):
            c = Check(name)
            ok, detail, sec = _run_cmd(cmd, frontend, env_fe)
            c.status, c.detail, c.seconds = ("PASS" if ok else "FAIL"), detail, sec
            checks.append(c)
        c = Check("frontend: bun run build")
        if args.skip_build:
            c.status, c.detail = "SKIP", "--skip-build was given"
        else:
            ok, detail, sec = _run_cmd([bun, "run", "build"], frontend, env_fe, tail=40)
            c.status, c.detail, c.seconds = ("PASS" if ok else "FAIL"), detail, sec
        checks.append(c)

    # 7. Artifact inventory (informational)
    c = Check("artifacts: completed experiments / registered models")
    n_exp, n_models, ids = _artifact_counts(root)
    c.seconds = 0.0
    c.detail = f"{n_exp} completed experiment(s), {n_models} registered model(s)" + (f" [{ids[0]}..{ids[-1]}]" if ids else "")
    if args.profile == "full" and n_exp < 15:
        c.status = "FAIL"
        c.detail += f"; profile 'full' expects the 15-run suite (run: python scripts/bootstrap_demo.py --profile full)"
    else:
        c.status = "PASS"
    checks.append(c)

    # 8. Live API checks (optional)
    if args.api:
        base = args.api.rstrip("/")
        endpoints = [
            ("api: /api/health", "/api/health"),
            ("api: /api/capabilities", "/api/capabilities"),
            ("api: /api/experiments?status=completed", "/api/experiments?status=completed&limit=500"),
            ("api: /api/models", "/api/models"),
            ("api: /api/research-cases?limit=1", "/api/research-cases?limit=1"),
        ]
        for name, path in endpoints:
            c = Check(name)
            start = time.time()
            try:
                status, body = _http_get(base + path, timeout=20)
                c.seconds = time.time() - start
                if status != 200:
                    c.status, c.detail = "FAIL", f"HTTP {status}: {body[:160].decode('utf-8', 'replace')}"
                else:
                    data = json.loads(body.decode("utf-8"))
                    if path == "/api/health":
                        c.detail = f"mode={data.get('mode')} version={data.get('version')} research_access={data.get('research_access')}"
                    elif path == "/api/capabilities":
                        c.detail = f"schema={data.get('schema_version')} keys={sorted(k for k in data.keys() if k not in ('disclaimer',))[:8]}"
                    elif path.startswith("/api/experiments"):
                        c.detail = f"completed experiments visible: {len(data.get('experiments', []))}"
                    elif path == "/api/models":
                        c.detail = f"models visible: {len(data.get('models', []))}"
                    else:
                        c.detail = f"cases total={data.get('total')} synthetic={data.get('synthetic')}"
                    c.status = "PASS"
            except Exception as exc:
                c.seconds = time.time() - start
                c.status, c.detail = "FAIL", f"{type(exc).__name__}: {exc}"
            checks.append(c)

    # Print matrix
    width = max(len(c.name) for c in checks)
    print("")
    print(f"OrthoScope Research verification — profile: {args.profile} — root: {root}")
    print(f"{'STATUS':<6} {'CHECK':<{width}}  {'TIME':>7}  DETAIL")
    print("-" * (width + 34))
    for c in checks:
        first_line = (c.detail or "").splitlines()[0] if c.detail else ""
        print(f"{c.status:<6} {c.name:<{width}}  {c.seconds:>6.1f}s  {first_line}")
    failed = [c for c in checks if c.status == "FAIL"]
    skipped = [c for c in checks if c.status == "SKIP"]
    passed = [c for c in checks if c.status == "PASS"]
    print("-" * (width + 34))
    print(f"Summary: {len(passed)} passed, {len(failed)} failed, {len(skipped)} skipped")
    for c in skipped:
        print(f"  SKIP {c.name}: {c.detail}")
    for c in failed:
        print(f"\n--- FAILED: {c.name} (tail) ---")
        print(c.detail)
    if args.json_out:
        Path(args.json_out).write_text(
            json.dumps({"profile": args.profile, "root": str(root), "api": args.api, "checks": [c.as_dict() for c in checks]}, indent=2) + "\n",
            encoding="utf-8",
        )
    return 1 if failed else 0


if __name__ == "__main__":
    raise SystemExit(main())
