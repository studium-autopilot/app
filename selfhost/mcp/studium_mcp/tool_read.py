"""read_document: a PDF's page text with page markers, or a plain-text file, in chunks an agent can take in.

One call returns at most MAX_CHARS characters. When the pages asked for don't fit, the answer names the pages (or the
offset, for text files) to ask for next, so nothing is cut off without the agent knowing.
"""

from __future__ import annotations

from .arguments import DOCUMENT_REF_PROPERTIES, document_ref, optional_int, optional_str
from .pages import PageSpecError, format_pages, parse_pages
from .results import ToolError, entry_header, fenced, inline, result, text_content
from .store import read_blob

MAX_CHARS = 40_000
TEXT_FILE_MAX_BYTES = 8 * 1024 * 1024
TEXT_EXTENSIONS = {"txt", "md", "markdown", "csv", "tsv", "text"}

SCHEMA = {
    "name": "read_document",
    "title": "Read a document",
    "description": "Read the text of one mirrored document. PDFs come page by page with '--- page N ---' markers; "
    f"at most {MAX_CHARS} characters per call, and the answer says which pages to ask for next. Plain-text files "
    "(txt, md, csv) are read as text with an offset. Slides with little text are better seen with page_images.",
    "inputSchema": {
        "type": "object",
        "properties": {
            **DOCUMENT_REF_PROPERTIES,
            "pages": {"type": "string", "description": "PDF pages to read, e.g. '3-5,9'. Default: all, from page 1."},
            "offset": {"type": "integer", "minimum": 0, "description": "Text files only: character to start at."},
        },
    },
}


def run(args: dict, store, texts, max_chars: int = MAX_CHARS) -> dict:
    entry = store.find(**document_ref(args))
    blob = store.blob_path(entry)
    if read_blob(blob, 5) == b"%PDF-":  # the bytes decide, not the name ILIAS gave the file
        return _read_pdf(entry, blob, optional_str(args, "pages"), texts, max_chars)
    if entry.extension in TEXT_EXTENSIONS:
        return _read_text(entry, blob, optional_int(args, "offset", 0, 0, 10**12), max_chars)
    kind = inline(entry.extension.upper(), 20) or "unknown"
    return result([text_content(
        fenced("document", entry_header(entry)) + f"\nThis is a {kind} file, which this server can't read as text. "
        "get_document returns the file itself."
    )])


def _read_pdf(entry, blob, spec, texts, max_chars) -> dict:
    page_texts = texts.pages(entry.sha256, blob)
    try:
        wanted = parse_pages(spec, len(page_texts))
    except PageSpecError as exc:
        raise ToolError(str(exc)) from None

    parts, used, shown, empty = [], 0, [], 0
    cut_note = None
    for page in wanted:
        body = page_texts[page - 1].strip("\n")
        if not body.strip():
            empty += 1
            chunk = f"--- page {page} (no text; page_images shows it) ---"
        else:
            chunk = f"--- page {page} ---\n{body}"
        if shown and used + len(chunk) > max_chars:
            break
        if len(chunk) > max_chars:
            # One page alone over the limit: give its start and say so; a page can't be split across calls.
            chunk = chunk[:max_chars]
            cut_note = f"Page {page} is longer than {max_chars} characters; only its first part is shown."
        parts.append(chunk)
        used += len(chunk)
        shown.append(page)
    rest = wanted[len(shown):]

    lines = [f"{len(page_texts)} page{'s' if len(page_texts) != 1 else ''}; showing page{'s' if len(shown) != 1 else ''} "
             f"{format_pages(shown)}."]
    body = entry_header(entry) + "\n\n" + "\n\n".join(parts)
    lines.append(fenced("document", body, pages=format_pages(shown)))
    if cut_note:
        lines.append(cut_note)
    if empty == len(shown):
        lines.append("These pages have no text layer (scanned or image-only); page_images shows them.")
    if rest:
        lines.append(f'next_pages: {format_pages(rest)} (call read_document again with pages="{format_pages(rest)}")')
    return result([text_content("\n".join(lines))])


def _read_text(entry, blob, offset, max_chars) -> dict:
    raw = read_blob(blob, TEXT_FILE_MAX_BYTES + 1)
    truncated_file = len(raw) > TEXT_FILE_MAX_BYTES
    raw = raw[:TEXT_FILE_MAX_BYTES]
    try:
        text = raw.decode("utf-8-sig")
    except UnicodeDecodeError:
        text = raw.decode("cp1252", errors="replace")  # older exports from Windows tools
    if offset > len(text):
        raise ToolError(f"The text has {len(text)} characters; offset {offset} is past the end.")
    piece = text[offset : offset + max_chars]
    end = offset + len(piece)
    lines = [f"Characters {offset}-{end} of {len(text)}."]
    lines.append(fenced("document", entry_header(entry) + "\n\n" + piece))
    if end < len(text):
        lines.append(f"next_offset: {end} (call read_document again with offset={end})")
    if truncated_file:
        lines.append(f"The file is larger than {TEXT_FILE_MAX_BYTES // (1024 * 1024)} MB; only its start is read. "
                     "get_document returns the whole file.")
    return result([text_content("\n".join(lines))])
