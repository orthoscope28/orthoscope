#!/usr/bin/env python3
"""Small uptime smoke check for cron or an external monitor (stdlib only).

Examples:
  python scripts/uptime_check.py https://orthoscope-education-y65uyy.freebuff.site
  python scripts/uptime_check.py https://your-full-app.example --full-app

Exit code 0 when every required check passes, 1 otherwise. Prints one line per check.
The check reads response status, Content-Type, key headers and a short body marker;
it sends no cookies, no identifiers and no analytics events.
"""
from __future__ import annotations

import argparse
import json
import sys
import time
from urllib.error import HTTPError, URLError
from urllib.request import Request, urlopen


def request(url: str, timeout: float) -> tuple[int, dict, bytes, float]:
    started = time.monotonic()
    req = Request(url, headers={"User-Agent": "OrthoScope-uptime-check/1.0", "Accept": "*/*"})
    try:
        with urlopen(req, timeout=timeout) as r:
            return r.status, {k.lower(): v for k, v in r.headers.items()}, r.read(150_000), time.monotonic() - started
    except HTTPError as e:
        return e.code, {k.lower(): v for k, v in e.headers.items()}, e.read(20_000), time.monotonic() - started


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument("base_url", help="public origin, for example https://orthoscope-education-y65uyy.freebuff.site")
    ap.add_argument("--full-app", action="store_true", help="also check /api/health (full FastAPI app, not the static site)")
    ap.add_argument("--expect-build", default="", help="optional build_id that /version.json must contain")
    ap.add_argument("--timeout", type=float, default=20.0)
    ap.add_argument("--slow-seconds", type=float, default=5.0, help="warn threshold per request")
    ap.add_argument("--json", action="store_true")
    args = ap.parse_args(argv)
    base = args.base_url.rstrip("/")
    failures: list[str] = []
    rows: list[dict] = []

    def check(name: str, url: str, ok_status: int, marker: str = "", must: dict[str, str] | None = None, forbid: tuple[str, ...] = ()) -> None:
        try:
            status, headers, body, elapsed = request(url, args.timeout)
        except (URLError, TimeoutError) as exc:
            failures.append(f"{name}: connection failed ({exc})")
            rows.append({"name": name, "ok": False, "error": str(exc)})
            return
        text = body.decode("utf-8", "ignore")
        problems: list[str] = []
        if status != ok_status:
            problems.append(f"status {status} (expected {ok_status})")
        if marker and marker not in text:
            problems.append(f"missing marker {marker!r}")
        for key, value in (must or {}).items():
            if value not in headers.get(key, ""):
                problems.append(f"{key} missing {value!r}")
        for bad in forbid:
            if bad in text:
                problems.append(f"found forbidden {bad!r}")
        if elapsed > args.slow_seconds:
            problems.append(f"slow ({elapsed:.1f}s > {args.slow_seconds:.1f}s)")
        ok = not problems
        rows.append({"name": name, "url": url, "status": status, "elapsed_s": round(elapsed, 2), "ok": ok, "problems": problems})
        if not ok:
            failures.append(f"{name}: " + "; ".join(problems))

    check("home", base + "/", 200, "Explore human anatomy, one image at a time", {"content-security-policy": "default-src 'self'", "content-type": "text/html"})
    for name, path, marker in [
        ("workspace", "/workspace/", "Loading viewer workspace"),
        ("learn", "/learn/", "Learn musculoskeletal imaging"),
        ("anatomy", "/anatomy/", "Explore bones, joints and soft tissues"),
        ("reference", "/reference/", "Real X-rays, CT and MRI"),
        ("compare", "/compare/", "Model Comparison"),
        ("search", "/search/", "Find an image, structure or lesson"),
        ("educators", "/educators/", "Use OrthoScope for teaching and review"),
        ("about", "/about/", "Cole Kim"),
        ("feedback", "/feedback/", "Feedback"),
    ]:
        check(name, base + path, 200, marker, {"content-security-policy": "default-src 'self'"})
    check("version", base + "/version.json", 200, "", {"cache-control": "no-store", "content-type": "application/json"})
    check("robots", base + "/robots.txt", 200, "Sitemap:")
    check("sitemap", base + "/sitemap.xml", 200, "<urlset")
    check("missing-route-404", base + "/uptime-check-missing", 404, "", {"content-security-policy": "default-src 'self'"})
    check("private-admin-blocked", base + "/admin", 404, "", forbid=("Owner console",))
    check("private-api-blocked", base + "/api/owner/analytics", 404, "", {"content-security-policy": "default-src 'self'"})
    if args.expect_build:
        status, _, body, _ = request(base + "/version.json", args.timeout)
        try:
            build_id = json.loads(body.decode("utf-8")).get("build_id", "")
        except Exception:
            build_id = ""
        if build_id != args.expect_build:
            failures.append(f"build id mismatch: expected {args.expect_build}, got {build_id!r}")
    if args.full_app:
        check("api-health", base + "/api/health", 200, '"status":"ok"')

    if args.json:
        print(json.dumps({"ok": not failures, "base_url": base, "checks": rows, "failures": failures}, indent=2))
    else:
        for row in rows:
            print(("PASS" if row["ok"] else "FAIL"), row["name"], row.get("status", ""), f"{row.get('elapsed_s', '')}s", "; ".join(row.get("problems", [])))
        print("OK" if not failures else f"FAILED ({len(failures)} problem(s))")
    return 0 if not failures else 1


if __name__ == "__main__":
    raise SystemExit(main())
