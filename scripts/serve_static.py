#!/usr/bin/env python3
"""Serve a built static folder locally for preview.

Usage:
    python3 scripts/serve_static.py public-demo/education-build 3000
    python3 scripts/serve_static.py public-demo/atlas-preview-build 3101

This is a small read-only local helper for previews. It serves `.gz` files as
opaque `application/octet-stream` bytes and never adds a `Content-Encoding`
header, so the Slice atlas verifies the gzip SHA-256 itself before decoding.
Do not use it as a public production server.
"""
from __future__ import annotations

import argparse
import functools
import http.server
from pathlib import Path


class StaticPreviewHandler(http.server.SimpleHTTPRequestHandler):
    def guess_type(self, path):  # type: ignore[override]
        if str(path).endswith(".gz"):
            return "application/octet-stream"
        return super().guess_type(path)

    def end_headers(self) -> None:
        # SimpleHTTPRequestHandler adds no Content-Encoding. Keep .gz opaque and
        # stop MIME sniffing so browsers do not decode pack bytes on their own.
        self.send_header("X-Content-Type-Options", "nosniff")
        super().end_headers()


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Serve a built OrthoScope static folder locally (read-only preview).")
    parser.add_argument("directory", type=Path, help="built static folder to serve")
    parser.add_argument("port", nargs="?", type=int, default=8000, help="local port (default 8000)")
    args = parser.parse_args(argv)
    directory = args.directory.resolve()
    if not directory.is_dir():
        parser.error(f"not a directory: {directory}")
    if not (directory / "index.html").is_file():
        parser.error(f"no index.html in {directory}; build the static site first")
    handler = functools.partial(StaticPreviewHandler, directory=str(directory))
    with http.server.ThreadingHTTPServer(("127.0.0.1", args.port), handler) as httpd:
        print(f"Serving {directory} at http://127.0.0.1:{args.port}/ (Ctrl+C to stop)")
        try:
            httpd.serve_forever()
        except KeyboardInterrupt:
            pass
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
