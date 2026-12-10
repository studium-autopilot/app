"""The manifest the app writes: parsing and validation into typed entries.

The manifest is written by the app, but it sits on a server that other software can also write to, so every field is
checked. An entry that fails a check is left out and counted, never used half-valid.
"""

from __future__ import annotations

import json
import re
from dataclasses import dataclass
from typing import Optional, Union

SUPPORTED_FORMAT = 1
SHA256_RE = re.compile(r"^[0-9a-f]{64}$")
DATE_RE = re.compile(r"^\d{4}-\d{2}-\d{2}$")

# None: no new version. "unknown": a new version whose changed pages aren't known. Otherwise 1-based inclusive ranges.
NewPages = Union[None, str, tuple]


@dataclass(frozen=True)
class Entry:
    path: str
    sha256: str
    size: int
    module: Optional[str]
    title: str
    ilias_id: Optional[str]
    ilias_url: Optional[str]
    changed: Optional[str]
    new_pages: NewPages
    removed: bool
    edited: bool

    @property
    def filename(self) -> str:
        return self.path.rsplit("/", 1)[-1]

    @property
    def extension(self) -> str:
        name = self.filename
        return name.rsplit(".", 1)[-1].lower() if "." in name else ""


@dataclass(frozen=True)
class Manifest:
    writer: Optional[str]
    pending: int
    entries: tuple
    skipped: int  # entries left out because a field failed its check


class ManifestError(Exception):
    """The manifest can't be used at all (unreadable JSON, unsupported format, wrong shape)."""


def parse_manifest(raw: bytes) -> Manifest:
    try:
        data = json.loads(raw.decode("utf-8-sig"))
    except (UnicodeDecodeError, json.JSONDecodeError) as exc:
        raise ManifestError(f"manifest.json is not valid UTF-8 JSON ({exc.__class__.__name__}).") from None
    if not isinstance(data, dict):
        raise ManifestError("manifest.json is not a JSON object.")
    fmt = data.get("format")
    if fmt != SUPPORTED_FORMAT:
        raise ManifestError(
            f"manifest.json has format {json.dumps(fmt)}, but this server reads format {SUPPORTED_FORMAT} only. "
            "Update the server to the version that matches the app."
        )
    files = data.get("files")
    if not isinstance(files, list):
        raise ManifestError("manifest.json has no 'files' list.")
    entries = []
    skipped = 0
    seen_paths = set()
    for item in files:
        entry = _parse_entry(item)
        if entry is None or entry.path in seen_paths:
            skipped += 1
            continue
        seen_paths.add(entry.path)
        entries.append(entry)
    entries.sort(key=lambda e: e.path)
    pending = data.get("pending")
    writer = data.get("writer")
    return Manifest(
        writer=writer if isinstance(writer, str) else None,
        pending=pending if _is_count(pending) else 0,
        entries=tuple(entries),
        skipped=skipped,
    )


def _parse_entry(item: object) -> Optional[Entry]:
    if not isinstance(item, dict):
        return None
    path = item.get("path")
    sha = item.get("sha256")
    size = item.get("size")
    if not isinstance(path, str) or not _valid_path(path):
        return None
    # The hash names the blob file, so it is the one field that touches the file system: nothing but 64 hex digits.
    if not isinstance(sha, str) or not SHA256_RE.match(sha):
        return None
    if not _is_count(size):
        return None
    new_pages = _parse_new_pages(item.get("newPages"))
    if new_pages is False:
        return None
    title = item.get("title")
    changed = item.get("changed")
    return Entry(
        path=path,
        sha256=sha,
        size=size,
        module=_optional_str(item.get("module")),
        title=title if isinstance(title, str) and title else path.rsplit("/", 1)[-1],
        ilias_id=_optional_str(item.get("iliasId")),
        ilias_url=_optional_url(item.get("iliasUrl")),
        changed=changed if isinstance(changed, str) and DATE_RE.match(changed) else None,
        new_pages=new_pages,
        removed=item.get("removed") is True,
        edited=item.get("edited") is True,
    )


def _valid_path(path: str) -> bool:
    # Only metadata, never opened; still reject what can't be a place in the student's folder.
    if not path or path.startswith("/") or "\x00" in path or "\\" in path:
        return False
    return all(part not in ("", ".", "..") for part in path.split("/"))


def _parse_new_pages(value: object):
    if value is None:
        return None
    if value == "unknown":
        return "unknown"
    if not isinstance(value, list):
        return False
    ranges = []
    for pair in value:
        if not (isinstance(pair, list) and len(pair) == 2 and all(_is_count(n) and n >= 1 for n in pair)):
            return False
        if pair[0] > pair[1]:
            return False
        ranges.append((pair[0], pair[1]))
    return tuple(ranges)


def _is_count(value: object) -> bool:
    return isinstance(value, int) and not isinstance(value, bool) and value >= 0


def _optional_str(value: object) -> Optional[str]:
    return value if isinstance(value, str) and value else None


def _optional_url(value: object) -> Optional[str]:
    if isinstance(value, str) and value.startswith("https://") and not any(c in value for c in "\r\n\t "):
        return value
    return None
