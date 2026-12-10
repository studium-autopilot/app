"""Serves the app's over-the-air updates from one folder, with the headers expo-updates needs. Runs on oracle.

    python3 update-host.py <folder> <port>

The folder holds runtime-<n>/<update id>/ with the files, manifest.json and manifest.json.sig (the `expo-signature` header,
written on the PC by scripts/update-manifest.mjs), and runtime-<n>/manifest.json, a symlink to the current update's manifest:
publishing switches it with one rename, so a manifest and its signature always belong together. Only GET and HEAD of existing
files, no directory listings, and no request log, so nothing about the devices that ask is kept. A manifest is served only as
runtime-<n>/manifest.json: devices never ask an update's own, and serving it would let an old update be replayed by its path.
"""

import http.server
import pathlib
import re
import sys
from typing import Optional, Tuple

# Tailscale serves this under /updates; requests may arrive with or without that prefix.
PREFIX = "/updates"
# A client that stops sending or reading is dropped after this long, so it can't hold a thread forever.
TIMEOUT_S = 30
RUNTIME_MANIFEST = re.compile(r"^runtime-[A-Za-z0-9._-]+/manifest\.json$")


def resolve(root: pathlib.Path, raw_path: str) -> Optional[pathlib.Path]:
    """The file a request path names, or None when it must be answered 404."""
    path = raw_path.split("?", 1)[0]
    path = path[len(PREFIX) :] if path.startswith(PREFIX + "/") else path
    relative = path.lstrip("/")
    file = (root / relative).resolve()
    if not file.is_relative_to(root) or not file.is_file() or file.suffix == ".sig":
        return None
    if file.name == "manifest.json" and not RUNTIME_MANIFEST.match(relative):
        return None
    return file


def headers_for(file: pathlib.Path) -> Tuple[list, bytes]:
    """The headers and body of a file; reads the signature before anything is sent, so a missing one is a 404, never half an
    answer."""
    if file.name == "manifest.json":
        signature = file.with_name("manifest.json.sig").read_text().strip()
        body = file.read_bytes()
        headers = [
            ("content-type", "application/json"),
            ("cache-control", "no-cache"),
            ("expo-protocol-version", "1"),
            ("expo-sfv-version", "0"),
            ("expo-signature", signature),
        ]
    else:
        body = file.read_bytes()
        # Update folders never change once published.
        headers = [("content-type", "application/octet-stream"), ("cache-control", "public, max-age=31536000, immutable")]
    return headers + [("content-length", str(len(body)))], body


def handler_for(root: pathlib.Path):
    class Handler(http.server.BaseHTTPRequestHandler):
        timeout = TIMEOUT_S

        def do_GET(self) -> None:
            self._answer(send_body=True)

        def do_HEAD(self) -> None:
            self._answer(send_body=False)

        def _answer(self, send_body: bool) -> None:
            file = resolve(root, self.path)
            if file is None:
                self.send_error(404)
                return
            try:
                headers, body = headers_for(file)
            except OSError:  # the signature or the file went away between the check and the read
                self.send_error(404)
                return
            self.send_response(200)
            for name, value in headers:
                self.send_header(name, value)
            self.end_headers()
            if send_body:
                self.wfile.write(body)

        def log_message(self, format: str, *args: object) -> None:
            pass

    return Handler


def main(argv: list) -> None:
    root = pathlib.Path(argv[1]).resolve()
    port = int(argv[2])
    http.server.ThreadingHTTPServer(("127.0.0.1", port), handler_for(root)).serve_forever()


if __name__ == "__main__":
    main(sys.argv)
