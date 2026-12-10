"""list_documents: the mirrored tree, filtered by module, folder or "new", one line per document."""

from __future__ import annotations

from .arguments import optional_bool, optional_int, optional_str
from .results import entry_line, fenced, inline, mirror_notes, result, text_content

DEFAULT_LIMIT = 100
MAX_LIMIT = 500

SCHEMA = {
    "name": "list_documents",
    "title": "List documents",
    "description": "List the student's ILIAS documents mirrored to their server: path, module, size, ILIAS change "
    "date, changed pages of a new version, and whether a file was removed from ILIAS or is the student's own edited "
    "copy. Paths are the student's folder tree: one top folder per module, then the course's own folders.",
    "inputSchema": {
        "type": "object",
        "properties": {
            "module": {"type": "string", "description": "Only this module code, e.g. 'S100'."},
            "folder": {"type": "string", "description": "Only documents under this folder path (a prefix)."},
            "new_only": {"type": "boolean", "description": "Only documents with a new version since last opened."},
            "offset": {"type": "integer", "minimum": 0, "description": "Skip this many results (for paging)."},
            "limit": {"type": "integer", "minimum": 1, "maximum": MAX_LIMIT, "description": "At most this many."},
        },
    },
}


def run(args: dict, store, texts) -> dict:
    module = optional_str(args, "module")
    folder = optional_str(args, "folder")
    new_only = optional_bool(args, "new_only")
    offset = optional_int(args, "offset", 0, 0, 10**9)
    limit = optional_int(args, "limit", DEFAULT_LIMIT, 1, MAX_LIMIT)
    manifest = store.manifest()

    entries = list(manifest.entries)
    if module:
        entries = [e for e in entries if e.module and e.module.casefold() == module.casefold()]
    if folder:
        prefix = folder.strip("/").casefold() + "/"
        entries = [e for e in entries if e.path.casefold().startswith(prefix)]
    if new_only:
        entries = [e for e in entries if e.new_pages is not None]

    lines = []
    if not entries:
        lines.append(_nothing_found(manifest, module, folder, new_only))
    else:
        page = entries[offset : offset + limit]
        if not page:
            lines.append(f"{len(entries)} documents match; offset {offset} is past the end.")
        else:
            lines.append(
                f"{len(entries)} document{'s' if len(entries) != 1 else ''} match "
                f"(showing {offset + 1}-{offset + len(page)}). Fields: path | module | size | ILIAS change date | "
                "new version | flags."
            )
            lines.append(fenced("listing", "\n".join(entry_line(e) for e in page)))
            if offset + len(page) < len(entries):
                lines.append(f"More: call list_documents again with offset={offset + len(page)}.")
    lines.extend(mirror_notes(manifest))
    return result([text_content("\n".join(lines))])


def _nothing_found(manifest, module, folder, new_only) -> str:
    if not manifest.entries:
        return "The mirror is empty: the app hasn't uploaded any documents yet."
    filters = []
    if module:
        filters.append(f"module '{inline(module)}'")
    if folder:
        filters.append(f"folder '{inline(folder)}'")
    if new_only:
        filters.append("new versions only")
    modules = sorted({e.module for e in manifest.entries if e.module})
    # Module codes come from the manifest: flattened and cut, as any other text from the mirror outside a fence.
    known = f" Modules in the mirror: {', '.join(inline(m, 40) for m in modules[:50])}." if modules and module else ""
    return f"No documents match {', '.join(filters)} ({len(manifest.entries)} documents in the mirror).{known}"
