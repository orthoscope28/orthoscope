#!/usr/bin/env python3
"""Broken-link and public-surface checker for the OrthoScope static edition.

Default: inspect the exported static directory (public-demo/education-build).
With --base-url: also fetch the deployed site's sitemap, public routes and
blocked private routes. Stdlib only; no external calls unless --check-external
is passed for external links in local HTML.
"""
from __future__ import annotations

import argparse
import json
import re
import sys
from html.parser import HTMLParser
from pathlib import Path
from urllib.error import HTTPError, URLError
from urllib.parse import urljoin, urlparse
from urllib.request import Request, urlopen

ROOT = Path(__file__).resolve().parents[1]
DEFAULT_DIR = ROOT / "public-demo" / "education-build"
PRIVATE_PREFIXES = ("/admin", "/api/", "/atlas", "/datasets", "/experiments", "/registry", "/validation", "/docs", "/glossary")
PUBLIC_ROUTES = ("/", "/workspace/", "/learn/", "/anatomy/", "/reference/", "/compare/", "/search/", "/educators/", "/about/", "/feedback/")


class LinkParser(HTMLParser):
    def __init__(self) -> None:
        super().__init__()
        self.links: list[tuple[str, str]] = []

    def handle_starttag(self, tag: str, attrs: list[tuple[str, str | None]]) -> None:
        attr = dict(attrs)
        if tag in ("a", "area") and attr.get("href"):
            self.links.append(("href", attr["href"] or ""))
        elif tag in ("img", "script", "source") and attr.get("src"):
            self.links.append(("src", attr["src"] or ""))
        elif tag == "link" and attr.get("href"):
            self.links.append(("href", attr["href"] or ""))


def route_to_file(out_dir: Path, path: str) -> Path:
    clean = path.split("#", 1)[0].split("?", 1)[0]
    if clean in ("", "/"):
        return out_dir / "index.html"
    rel = clean.lstrip("/")
    candidate = out_dir / rel
    if candidate.is_dir() or clean.endswith("/"):
        return candidate / "index.html"
    if candidate.suffix:
        return candidate
    return out_dir / rel / "index.html"


def file_to_route(out_dir: Path, file: Path) -> str:
    rel = file.relative_to(out_dir).as_posix()
    if rel == "index.html":
        return "/"
    if rel.endswith("/index.html"):
        return "/" + rel[: -len("index.html")]
    return "/" + rel


def check_local(out_dir: Path, check_external: bool = False) -> dict:
    if not (out_dir / "index.html").is_file():
        raise SystemExit(f"static directory not found: {out_dir}")
    errors: list[str] = []
    warnings: list[str] = []
    checked = 0
    external: set[str] = set()
    html_files = sorted(out_dir.rglob("*.html"))
    for file in html_files:
        route = file_to_route(out_dir, file)
        parser = LinkParser()
        parser.feed(file.read_text(encoding="utf-8", errors="ignore"))
        for kind, raw in parser.links:
            if not raw or raw.startswith(("mailto:", "tel:", "javascript:", "data:", "#")):
                continue
            url = urlparse(raw)
            if url.scheme in ("http", "https"):
                if url.hostname in ("localhost", "127.0.0.1"):
                    errors.append(f"{route}: local development URL in {kind}: {raw}")
                else:
                    external.add(raw)
                continue
            if url.scheme:
                continue
            path = url.path or "/"
            # Links starting with // are protocol-relative external URLs.
            if raw.startswith("//"):
                external.add("https:" + raw)
                continue
            if path.startswith(PRIVATE_PREFIXES):
                errors.append(f"{route}: link to full-app-only/private route: {raw}")
                continue
            checked += 1
            target = route_to_file(out_dir, path)
            if not target.is_file():
                # Relative links must also resolve against the current route directory.
                if not path.startswith("/"):
                    base_dir = route.rsplit("/", 1)[0] + "/"
                    target = route_to_file(out_dir, urljoin(base_dir, path))
                if not target.is_file():
                    errors.append(f"{route}: broken internal {kind}: {raw} -> missing file")
    for required in ("version.json", "robots.txt", "sitemap.xml", "404.html", "education-data/manifest.json"):
        if not (out_dir / required).is_file():
            errors.append(f"required root file missing: {required}")
    robots = (out_dir / "robots.txt").read_text(encoding="utf-8", errors="ignore") if (out_dir / "robots.txt").is_file() else ""
    if "Sitemap:" not in robots:
        errors.append("robots.txt has no Sitemap reference")
    if "Disallow: /admin" not in robots or "Disallow: /api/" not in robots:
        errors.append("robots.txt does not disallow /admin and /api/")
    sitemap = (out_dir / "sitemap.xml").read_text(encoding="utf-8", errors="ignore") if (out_dir / "sitemap.xml").is_file() else ""
    locs = re.findall(r"<loc>([^<]+)</loc>", sitemap)
    if not locs:
        errors.append("sitemap.xml has no <loc> entries")
    for loc in locs:
        parsed = urlparse(loc)
        if parsed.hostname in ("localhost", "127.0.0.1"):
            errors.append(f"sitemap.xml has a local URL: {loc}")
        path = parsed.path or "/"
        if path.startswith(PRIVATE_PREFIXES):
            errors.append(f"sitemap.xml lists a private route: {loc}")
        target = route_to_file(out_dir, path)
        if not target.is_file():
            errors.append(f"sitemap.xml lists a route with no static file: {loc}")
        else:
            html = target.read_text(encoding="utf-8", errors="ignore")
            canonical = re.search(r'<link[^>]+rel="canonical"[^>]+href="([^"]+)"', html) or re.search(r'<link[^>]+href="([^"]+)"[^>]+rel="canonical"', html)
            og_url = re.search(r'<meta[^>]+property="og:url"[^>]+content="([^"]+)"', html) or re.search(r'<meta[^>]+content="([^"]+)"[^>]+property="og:url"', html)
            if not canonical:
                errors.append(f"sitemap route has no canonical link: {loc}")
            elif canonical.group(1) != loc:
                errors.append(f"sitemap URL differs from canonical: sitemap={loc} canonical={canonical.group(1)}")
            if og_url and og_url.group(1) != loc:
                errors.append(f"sitemap URL differs from og:url: sitemap={loc} og:url={og_url.group(1)}")
    if not re.search(r"<loc>[^<]+</loc>", sitemap):
        errors.append("sitemap.xml is empty")

    external_checked = 0
    if check_external:
        for url in sorted(external):
            try:
                req = Request(url, method="HEAD", headers={"User-Agent": "OrthoScope-link-check/1.0"})
                with urlopen(req, timeout=12) as r:
                    if r.status >= 400:
                        errors.append(f"external link returned {r.status}: {url}")
                external_checked += 1
            except HTTPError as e:
                if e.code in (405, 403):
                    warnings.append(f"external link blocks HEAD ({e.code}); not verified: {url}")
                else:
                    errors.append(f"external link returned {e.code}: {url}")
            except (URLError, TimeoutError) as e:
                warnings.append(f"external link could not be checked ({e}): {url}")
    return {
        "directory": str(out_dir),
        "html_files": len(html_files),
        "internal_links_checked": checked,
        "external_links_found": len(external),
        "external_links_checked": external_checked,
        "sitemap_urls": len(locs),
        "errors": errors,
        "warnings": warnings,
    }


def fetch(url: str, method: str = "GET", timeout: int = 20) -> tuple[int, dict, bytes]:
    req = Request(url, method=method, headers={"User-Agent": "OrthoScope-link-check/1.0"})
    try:
        with urlopen(req, timeout=timeout) as r:
            return r.status, dict(r.headers), r.read(200_000)
    except HTTPError as e:
        return e.code, dict(e.headers), e.read(20_000)


def check_live(base_url: str) -> dict:
    base = base_url.rstrip("/")
    errors: list[str] = []
    warnings: list[str] = []
    checked: list[dict] = []
    status, headers, body = fetch(base + "/robots.txt")
    if status != 200:
        errors.append(f"robots.txt returned {status}")
    robots = body.decode("utf-8", "ignore")
    m = re.search(r"Sitemap:\s*(\S+)", robots)
    if not m:
        errors.append("robots.txt has no Sitemap reference")
        sitemap_url = base + "/sitemap.xml"
    else:
        sitemap_url = m.group(1)
        if urlparse(sitemap_url).hostname in ("localhost", "127.0.0.1"):
            errors.append(f"robots.txt sitemap uses local host: {sitemap_url}")
    status, headers, body = fetch(sitemap_url)
    locs = re.findall(r"<loc>([^<]+)</loc>", body.decode("utf-8", "ignore")) if status == 200 else []
    if status != 200 or not locs:
        errors.append(f"sitemap fetch failed or empty ({status})")
    for loc in locs:
        st, hdr, _ = fetch(loc)
        checked.append({"url": loc, "status": st})
        if st != 200:
            errors.append(f"sitemap URL returned {st}: {loc}")
        if "no-cache" not in hdr.get("Cache-Control", "") and "max-age=0" not in hdr.get("Cache-Control", ""):
            warnings.append(f"HTML cache policy is not revalidate: {loc} ({hdr.get('Cache-Control')})")
        if "content-security-policy" not in {k.lower() for k in hdr}:
            errors.append(f"missing Content-Security-Policy on {loc}")
    for route in PUBLIC_ROUTES:
        st, hdr, body = fetch(base + route)
        checked.append({"url": base + route, "status": st})
        if st != 200:
            errors.append(f"public route returned {st}: {route}")
        if "default-src 'self'" not in hdr.get("Content-Security-Policy", ""):
            errors.append(f"missing/weak CSP on {route}")
    st, hdr, _ = fetch(base + "/version.json")
    checked.append({"url": base + "/version.json", "status": st})
    if st != 200:
        errors.append(f"/version.json returned {st}")
    elif "no-store" not in hdr.get("Cache-Control", ""):
        errors.append("/version.json must be no-store")
    for route in ("/admin", "/api/health", "/atlas/", "/does-not-exist-link-check"):
        st, hdr, _ = fetch(base + route)
        checked.append({"url": base + route, "status": st})
        if st != 404:
            errors.append(f"private/missing route {route} returned {st}, expected 404")
        if "no-store" not in hdr.get("Cache-Control", "") and route == "/does-not-exist-link-check":
            warnings.append(f"404 cache policy is {hdr.get('Cache-Control')}")
    if "Sitemap:" not in robots:
        errors.append("robots.txt sitemap reference missing")
    for dis in ("Disallow: /admin", "Disallow: /api/", "Disallow: /atlas"):
        if dis not in robots:
            errors.append(f"robots.txt missing {dis!r}")
    return {"base_url": base, "sitemap_urls": len(locs), "urls_checked": len(checked), "errors": errors, "warnings": warnings, "checked": checked}


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument("--dir", type=Path, default=DEFAULT_DIR, help="static export directory")
    ap.add_argument("--base-url", default="", help="also/live check this deployed origin, e.g. https://orthoscope-education-y65uyy.freebuff.site")
    ap.add_argument("--check-external", action="store_true", help="also try external http(s) links in local HTML (HEAD)")
    ap.add_argument("--json", action="store_true", help="print JSON only")
    args = ap.parse_args(argv)
    local = check_local(args.dir.resolve(), check_external=args.check_external) if args.base_url == "" or args.dir.is_dir() else None
    live = check_live(args.base_url) if args.base_url else None
    errors = (local or {}).get("errors", []) + (live or {}).get("errors", [])
    report = {"local": local, "live": live, "errors": errors}
    if args.json:
        print(json.dumps(report, indent=2))
    else:
        if local:
            print(f"local: {local['html_files']} HTML files, {local['internal_links_checked']} internal links, {local['sitemap_urls']} sitemap URLs")
            for w in local["warnings"]:
                print("WARN", w)
        if live:
            print(f"live: {live['urls_checked']} URLs checked at {live['base_url']}")
            for w in live["warnings"]:
                print("WARN", w)
        for e in errors:
            print("FAIL", e)
        print("PASS" if not errors else f"FAILED with {len(errors)} error(s)")
    return 0 if not errors else 1


if __name__ == "__main__":
    raise SystemExit(main())
