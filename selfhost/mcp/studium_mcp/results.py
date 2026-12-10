"""Building tool results: text, errors, and document text fenced off as data.

Everything that comes out of a document or from ILIAS (titles, paths, page text) was written by someone other than the
student and is passed to the agent between explicit markers, so the agent can tell it from what this server says.
"""

from __future__ import annotations

import re
from typing import List, Optional

from .manifest import Entry, Manifest
from .pages import format_ranges


class ToolError(Exception):
    """A request the tool can't answer; becomes an `isError` result with this message."""


def text_content(text: str) -> dict:
    return {"type": "text", "text": text}


def result(content: List[dict]) -> dict:
    return {"content": content, "isError": False}


def error_result(message: str) -> dict:
    return {"content": [text_content(message)], "isError": True}


def fenced(kind: str, body: str, **attributes: str) -> str:
    """`body` between <kind ...> and </kind>, with any closing marker inside the body defused.

    Matched case-insensitively and with whitespace around the slash, as lenient readers (models too) take
    "</ DOCUMENT" for a closing marker as well.
    """
    closing = re.compile(rf"<\s*/\s*({re.escape(kind)})", re.IGNORECASE)
    safe = closing.sub(lambda m: f"<\\/{m.group(1)}", body)
    attrs = "".join(f' {name}="{_attr(value)}"' for name, value in attributes.items())
    return f"<{kind}{attrs}>\n{safe}\n</{kind}>"


def inline(value: str, limit: int = 200) -> str:
    """An untrusted value (a path, a module code, a tool's message) on one line inside this server's own sentences:
    control characters and line breaks become spaces, angle brackets can't open or close a marker, and it is cut."""
    flat = "".join(" " if (ord(c) < 32 or ord(c) == 127) else c for c in value)
    flat = flat.replace("<", "‹").replace(">", "›")
    return flat if len(flat) <= limit else flat[: limit - 1] + "…"


def _attr(value: str) -> str:
    return value.replace("&", "&amp;").replace('"', "&quot;").replace("<", "&lt;").replace("\n", " ")


def human_size(size: int) -> str:
    if size < 1024:
        return f"{size} B"
    if size < 1024 * 1024:
        return f"{size / 1024:.0f} KB"
    return f"{size / (1024 * 1024):.1f} MB"


def new_pages_note(entry: Entry) -> Optional[str]:
    if entry.new_pages is None:
        return None
    if entry.new_pages == "unknown":
        return "new version (changed pages unknown)"
    if not entry.new_pages:
        return "new version"
    return "new version, changed pages " + format_ranges(entry.new_pages)


def mirror_notes(manifest: Manifest) -> List[str]:
    """What the agent should know about the mirror as a whole: uploads in flight, entries that failed their check."""
    notes = []
    if manifest.pending:
        noun = "file is" if manifest.pending == 1 else "files are"
        notes.append(f"{manifest.pending} {noun} still uploading from the app and not listed yet.")
    if manifest.skipped:
        noun = "entry" if manifest.skipped == 1 else "entries"
        notes.append(f"{manifest.skipped} {noun} in manifest.json failed validation and are left out.")
    return notes


def entry_line(entry: Entry) -> str:
    """One document as a single line of facts: path first, then what's known about it."""
    parts = [entry.path]
    if entry.module:
        parts.append(entry.module)
    parts.append(human_size(entry.size))
    if entry.changed:
        parts.append(f"changed {entry.changed}")
    note = new_pages_note(entry)
    if note:
        parts.append(note)
    if entry.removed:
        parts.append("removed from ILIAS (copy kept)")
    if entry.edited:
        parts.append("the student's own edited copy")
    return " | ".join(parts)


def entry_header(entry: Entry) -> str:
    """The facts about a document before its content, for read_document and friends."""
    lines = [f"Document: {entry.path}", f"sha256: {entry.sha256}", f"Size: {human_size(entry.size)}"]
    if entry.title not in entry.filename:  # the app names files "<code> <ILIAS title>"; repeat only what differs
        lines.append(f"ILIAS title: {entry.title}")
    if entry.module:
        lines.append(f"Module: {entry.module}")
    if entry.changed:
        lines.append(f"Changed on ILIAS: {entry.changed}")
    note = new_pages_note(entry)
    if note:
        lines.append(f"Since the student last opened it: {note}")
    if entry.removed:
        lines.append("Removed from ILIAS; this is the copy the student kept.")
    if entry.edited:
        lines.append("This is the student's own edited (annotated) copy, not the file on ILIAS.")
    if entry.ilias_url:
        lines.append(f"ILIAS: {entry.ilias_url}")
    return "\n".join(lines)
