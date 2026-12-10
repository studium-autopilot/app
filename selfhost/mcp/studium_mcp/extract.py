"""PDF text and page images through poppler (pdftotext, pdftoppm, pdfinfo), with page text cached per sha256.

The cache is keyed by content hash, so a new version of a file is a new key and nothing goes stale. Poppler runs with
argument lists (never a shell), a timeout and a cap on what it may write; its output files live in the cache folder,
which is outside the WebDAV tree.
"""

from __future__ import annotations

import json
import os
import re
import shutil
import struct
import subprocess
import sys
import tempfile
from typing import List, Optional

from .lru import SizedLru
from .manifest import SHA256_RE
from .results import inline
from .textmatch import fold

TOOL_TIMEOUT_S = 60
TEXT_MAX_BYTES = 64 * 1024 * 1024
PNG_MAX_BYTES = 16 * 1024 * 1024
INFO_MAX_BYTES = 1024 * 1024
RENDER_DPI = 110
RENDER_LONG_SIDE = 1600
CACHE_VERSION = 1
# Page text kept in memory across calls (characters, raw and folded together); older documents are read from the cache.
MEMORY_BUDGET_CHARS = 128 * 1024 * 1024

_TOO_LARGE = "The PDF's text is larger than this server reads."
_PAGES_RE = re.compile(r"^Pages:\s+(\d+)\s*$", re.MULTILINE)
_SIZE_RE = re.compile(r"^Page\s+\d+\s+size:\s+([0-9.]+)\s+x\s+([0-9.]+)\s+pts", re.MULTILINE)


class ExtractError(Exception):
    """Poppler is missing, timed out or couldn't read the file; the message is meant for the agent."""


class TextNotCached(ExtractError):
    """The text was asked for by hash alone, and the cache holds no usable copy: extract it from the file."""


def _chars(pages: List[str]) -> int:
    return sum(len(p) for p in pages) + 1


class Texts:
    def __init__(self, cache_dir: str, timeout: float = TOOL_TIMEOUT_S, budget: int = MEMORY_BUDGET_CHARS):
        self.cache_dir = cache_dir
        self.timeout = timeout
        self._pages: SizedLru = SizedLru(budget // 2, _chars)
        self._folded: SizedLru = SizedLru(budget // 2, _chars)
        os.makedirs(os.path.join(cache_dir, "text"), mode=0o700, exist_ok=True)
        os.makedirs(os.path.join(cache_dir, "tmp"), mode=0o700, exist_ok=True)

    # --- text ---

    def is_cached(self, sha: str) -> bool:
        return sha in self._pages or os.path.isfile(self._cache_file(sha))

    def pages(self, sha: str, blob: Optional[str]) -> List[str]:
        """The text of every page, in order; a page without text is ""."""
        kept = self._pages.get(sha)
        if kept is not None:
            return kept
        cached = self._read_cache(sha)
        if cached is None:
            if blob is None:
                raise TextNotCached("The text of this file isn't cached and its file wasn't given.")
            cached = self._extract(sha, blob)
        if "error" in cached:
            raise ExtractError(cached["error"])
        pages = cached["pages"]
        self._pages.put(sha, pages)
        return pages

    def folded_pages(self, sha: str, blob: Optional[str]) -> List[str]:
        kept = self._folded.get(sha)
        if kept is None:
            kept = [fold(p) for p in self.pages(sha, blob)]
            self._folded.put(sha, kept)
        return kept

    def page_count(self, sha: str, blob: str) -> int:
        """The number of pages, from the text when it was read, else from pdfinfo (a PDF whose text is too large or
        that pdftotext can't read may still render)."""
        try:
            return len(self.pages(sha, blob))
        except ExtractError as text_error:
            count = self._info(blob, []).get("pages")
            if not count:
                raise text_error
            return count

    def _cache_file(self, sha: str) -> str:
        if not SHA256_RE.match(sha):
            raise ExtractError("Refusing a cache name that is not a sha256.")
        return os.path.join(self.cache_dir, "text", sha + ".json")

    def _read_cache(self, sha: str) -> Optional[dict]:
        path = self._cache_file(sha)
        try:
            with open(path, "r", encoding="utf-8") as fh:
                data = json.load(fh)
        except FileNotFoundError:
            return None
        except (OSError, ValueError):
            data = None
        pages = data.get("pages") if isinstance(data, dict) else None
        valid = isinstance(data, dict) and data.get("v") == CACHE_VERSION and (
            isinstance(data.get("error"), str) or (isinstance(pages, list) and all(isinstance(p, str) for p in pages))
        )
        if not valid:
            # Damaged or from another version: drop it so the next call extracts again instead of failing forever.
            try:
                os.remove(path)
            except OSError:
                pass
            return None
        return data

    def _extract(self, sha: str, blob: str) -> dict:
        program = _program("pdftotext")
        with tempfile.TemporaryDirectory(dir=os.path.join(self.cache_dir, "tmp")) as work:
            out = os.path.join(work, "out.txt")
            args = [program, "-enc", "UTF-8", "-eol", "unix", blob, out]
            code, stderr = _run(args, work, self.timeout, TEXT_MAX_BYTES + 1)
            if os.path.isfile(out) and os.path.getsize(out) > TEXT_MAX_BYTES:
                data = {"v": CACHE_VERSION, "error": _TOO_LARGE}
            elif code != 0 or not os.path.isfile(out):
                # A file poppler can't read (encrypted, damaged) stays unreadable: remember that instead of retrying.
                data = {"v": CACHE_VERSION, "error": "pdftotext couldn't read this PDF" + _reason(stderr)}
            else:
                with open(out, "r", encoding="utf-8", errors="replace") as fh:
                    text = fh.read()
                pages = text.split("\f")
                if pages and pages[-1].strip() == "":
                    pages.pop()  # pdftotext ends every page with a form feed
                data = {"v": CACHE_VERSION, "pages": pages}
        self._write_cache(sha, data)
        return data

    def _write_cache(self, sha: str, data: dict) -> None:
        target = self._cache_file(sha)
        fd, tmp = tempfile.mkstemp(dir=os.path.join(self.cache_dir, "tmp"), suffix=".json")
        try:
            with os.fdopen(fd, "w", encoding="utf-8") as fh:
                json.dump(data, fh, ensure_ascii=False)
            os.replace(tmp, target)
        except BaseException:
            try:
                os.remove(tmp)
            except OSError:
                pass
            raise

    # --- images ---

    def render_png(self, blob: str, page: int) -> bytes:
        """One page as PNG at RENDER_DPI, scaled down so its long side is at most RENDER_LONG_SIDE pixels.

        The page's size comes from pdfinfo first: a page whose MediaBox is huge would otherwise be rasterised at full
        size before the check, using memory in proportion to its area. Unknown sizes are rendered by long side.
        """
        size = self._info(blob, ["-f", str(page), "-l", str(page)]).get("size")
        if size is not None and max(size) * RENDER_DPI / 72 <= RENDER_LONG_SIDE:
            png = self._render(blob, page, ["-r", str(RENDER_DPI)])
            if max(png_size(png)) <= RENDER_LONG_SIDE:
                return png
        return self._render(blob, page, ["-scale-to", str(RENDER_LONG_SIDE)])

    def _info(self, blob: str, page_args: List[str]) -> dict:
        """pdfinfo's page count and, for one page, its size in points; empty when pdfinfo is missing or fails."""
        program = shutil.which("pdfinfo")
        if program is None:
            return {}
        with tempfile.TemporaryDirectory(dir=os.path.join(self.cache_dir, "tmp")) as work:
            out = os.path.join(work, "info.txt")
            code, _ = _run([program, *page_args, blob], work, self.timeout, INFO_MAX_BYTES, stdout_path=out)
            if code != 0 or os.path.getsize(out) > INFO_MAX_BYTES:
                return {}
            with open(out, "r", encoding="utf-8", errors="replace") as fh:
                text = fh.read()
        info = {}
        pages = _PAGES_RE.search(text)
        if pages:
            info["pages"] = int(pages.group(1))
        size = _SIZE_RE.search(text)
        if size:
            info["size"] = (float(size.group(1)), float(size.group(2)))
        return info

    def _render(self, blob: str, page: int, scale: List[str]) -> bytes:
        program = _program("pdftoppm")
        with tempfile.TemporaryDirectory(dir=os.path.join(self.cache_dir, "tmp")) as work:
            prefix = os.path.join(work, "page")
            args = [program, "-f", str(page), "-l", str(page), "-singlefile", "-png", *scale, blob, prefix]
            code, stderr = _run(args, work, self.timeout, PNG_MAX_BYTES + 1)
            out = prefix + ".png"
            if os.path.isfile(out) and os.path.getsize(out) > PNG_MAX_BYTES:
                raise ExtractError(f"Page {page} renders to an image larger than this server returns.")
            if code != 0 or not os.path.isfile(out):
                raise ExtractError(f"pdftoppm couldn't render page {page}" + _reason(stderr))
            with open(out, "rb") as fh:
                return fh.read()


def png_size(png: bytes) -> tuple:
    if len(png) < 24 or png[:8] != b"\x89PNG\r\n\x1a\n":
        raise ExtractError("pdftoppm wrote something that is not a PNG.")
    return struct.unpack(">II", png[16:24])


def poppler_available() -> bool:
    return shutil.which("pdftotext") is not None and shutil.which("pdftoppm") is not None


def _program(name: str) -> str:
    path = shutil.which(name)
    if path is None:
        raise ExtractError(f"{name} is not installed on the server (package poppler-utils).")
    return path


def _file_size_limit(limit: int):
    """On Unix, a child that writes past `limit` bytes into any file (output or stderr log) is stopped by the kernel."""
    if sys.platform == "win32":
        return None
    import resource

    def apply() -> None:
        resource.setrlimit(resource.RLIMIT_FSIZE, (limit, limit))

    return apply


def _run(args: List[str], work: str, timeout: float, write_limit: int, stdout_path: Optional[str] = None) -> tuple:
    """Exit code and the tail of stderr. stderr (and stdout, when kept) go to files so a chatty damaged PDF can't fill
    memory, and on Unix no file the child writes may grow past `write_limit`."""
    log = os.path.join(work, "stderr.log")
    try:
        with open(log, "wb") as err, open(stdout_path or os.devnull, "wb") as out:
            done = subprocess.run(
                args, stdin=subprocess.DEVNULL, stdout=out, stderr=err, timeout=timeout,
                preexec_fn=_file_size_limit(write_limit),
            )
        code = done.returncode
        with open(log, "rb") as err:
            err.seek(max(0, os.path.getsize(log) - 4096))
            return code, err.read()
    except subprocess.TimeoutExpired:
        raise ExtractError(f"{os.path.basename(args[0])} took longer than {timeout:g} s and was stopped.") from None
    except OSError as exc:
        raise ExtractError(f"{os.path.basename(args[0])} could not be started ({exc.__class__.__name__}).") from None


def _reason(stderr: bytes) -> str:
    # Only poppler's last line, shortened and flattened: it may quote the PDF, which is untrusted.
    lines = [line for line in (stderr or b"").decode("utf-8", "replace").splitlines() if line.strip()]
    return f" ({inline(lines[-1].strip())})." if lines else "."
