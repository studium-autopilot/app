"""Command line: `server.py ROOT [--cache DIR] [--index]`. Wires the store, the text cache and the MCP methods to stdio."""

from __future__ import annotations

import argparse
import os
import sys
from typing import List, Optional

from .extract import ExtractError, Texts
from .jsonrpc import serve
from .mcp import McpServer
from .store import Store, StoreError, is_inside


def default_cache_dir() -> str:
    base = os.environ.get("XDG_CACHE_HOME") or os.path.join(os.path.expanduser("~"), ".cache")
    return os.path.join(base, "studium-mcp")


def parse_args(argv: List[str]) -> argparse.Namespace:
    parser = argparse.ArgumentParser(
        prog="server.py",
        description="Read-only MCP server (stdio) over the document mirror the Studium Autopilot app writes.",
    )
    parser.add_argument("root", help="the mirror folder that holds manifest.json and blobs/")
    parser.add_argument("--cache", help=f"where extracted text is cached (default: {default_cache_dir()})")
    parser.add_argument("--index", action="store_true", help="extract the text of every PDF into the cache, then exit")
    return parser.parse_args(argv)


def main(argv: Optional[List[str]] = None) -> int:
    # stdout is the protocol channel. Keep its byte stream for messages and point print() and stray writes at stderr.
    protocol_out = sys.stdout.buffer
    sys.stdout = sys.stderr
    args = parse_args(sys.argv[1:] if argv is None else argv)

    store = Store(args.root)
    cache = os.path.realpath(args.cache or default_cache_dir())
    if is_inside(cache, store.root) or is_inside(store.root, cache):
        # Inside the mirror the cache would be served over WebDAV and could be overwritten by whoever can upload. Around
        # it (`--cache /srv/webdav`) the cache's own files would sit in the served tree just the same.
        print(f"studium-mcp: the cache {cache} must not be inside the mirror {store.root} or contain it.", file=sys.stderr)
        return 2
    if not os.path.isdir(store.root):
        print(f"studium-mcp: {store.root} doesn't exist yet; tools will say nothing was mirrored.", file=sys.stderr)
    texts = Texts(cache)

    if args.index:
        return index_all(store, texts)
    try:
        serve(sys.stdin.buffer, protocol_out, McpServer(store, texts).handle)
    except (BrokenPipeError, KeyboardInterrupt):
        pass  # the client went away; nothing is left to answer
    return 0


def index_all(store: Store, texts: Texts) -> int:
    """Fill the text cache ahead of time (e.g. from a timer), so the first search doesn't spend its time extracting."""
    try:
        entries = [e for e in store.manifest().entries if e.extension == "pdf"]
    except StoreError as exc:
        print(f"studium-mcp: {exc}", file=sys.stderr)
        return 1
    done = failed = 0
    for entry in entries:
        if texts.is_cached(entry.sha256):
            continue
        try:
            texts.pages(entry.sha256, store.blob_path(entry))
            done += 1
        except (StoreError, ExtractError) as exc:
            failed += 1
            print(f"studium-mcp: {entry.path}: {exc}", file=sys.stderr)
    print(f"studium-mcp: {len(entries)} PDFs, {done} newly indexed, {failed} not readable now.", file=sys.stderr)
    return 0
