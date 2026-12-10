"""page_images and get_document: what an agent needs when text isn't enough (slides, formulas, the file itself)."""

from __future__ import annotations

import base64
import mimetypes
from urllib.parse import quote

from .arguments import DOCUMENT_REF_PROPERTIES, document_ref, required_str
from .pages import PageSpecError, parse_pages
from .results import ToolError, entry_header, fenced, human_size, inline, result, text_content
from .store import read_blob

MAX_IMAGE_PAGES = 3
MAX_DOCUMENT_BYTES = 20 * 1024 * 1024

# Types ILIAS courses carry that Python's table may not know on a minimal server.
EXTRA_TYPES = {
    "md": "text/markdown",
    "pptx": "application/vnd.openxmlformats-officedocument.presentationml.presentation",
    "docx": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    "xlsx": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
}

# Python's own table only, not the host's (/etc/mime.types, the Windows registry), so answers are the same everywhere.
_BUILTIN_TYPES = mimetypes.MimeTypes()

PAGE_IMAGES_SCHEMA = {
    "name": "page_images",
    "title": "Page images",
    "description": f"Render up to {MAX_IMAGE_PAGES} pages of a mirrored PDF as PNG images, for slides, diagrams, "
    "formulas or scanned pages whose text read_document can't show.",
    "inputSchema": {
        "type": "object",
        "properties": {
            **DOCUMENT_REF_PROPERTIES,
            "pages": {"type": "string", "description": f"Pages to render, e.g. '4' or '4-6'; at most {MAX_IMAGE_PAGES}."},
        },
        "required": ["pages"],
    },
}

GET_DOCUMENT_SCHEMA = {
    "name": "get_document",
    "title": "Get the file",
    "description": "Return one mirrored document as a file (an embedded resource with its bytes), for files "
    f"read_document can't read as text. At most {MAX_DOCUMENT_BYTES // (1024 * 1024)} MB.",
    "inputSchema": {"type": "object", "properties": {**DOCUMENT_REF_PROPERTIES}},
}


def page_images(args: dict, store, texts) -> dict:
    entry = store.find(**document_ref(args))
    spec = required_str(args, "pages")
    blob = store.blob_path(entry)
    if read_blob(blob, 5) != b"%PDF-":
        raise ToolError(f"'{inline(entry.path)}' is not a PDF; page_images renders PDF pages only. get_document returns the file.")
    page_count = texts.page_count(entry.sha256, blob)
    try:
        pages = parse_pages(spec, page_count)
    except PageSpecError as exc:
        raise ToolError(str(exc)) from None
    if len(pages) > MAX_IMAGE_PAGES:
        raise ToolError(f"'{spec}' asks for {len(pages)} pages; page_images renders at most {MAX_IMAGE_PAGES} per call.")
    content = [text_content(fenced("document", entry_header(entry)) + f"\n{page_count} pages.")]
    for page in pages:
        png = texts.render_png(blob, page)
        content.append(text_content(f"page {page}:"))
        content.append({"type": "image", "data": base64.b64encode(png).decode("ascii"), "mimeType": "image/png"})
    return result(content)


def get_document(args: dict, store, texts) -> dict:
    entry = store.find(**document_ref(args))
    if entry.size > MAX_DOCUMENT_BYTES:
        raise ToolError(
            f"'{inline(entry.path)}' is {human_size(entry.size)}; get_document returns files up to "
            f"{human_size(MAX_DOCUMENT_BYTES)}. For a PDF, read_document and page_images read it in parts."
        )
    blob = store.blob_path(entry)
    data = read_blob(blob, MAX_DOCUMENT_BYTES + 1)
    if len(data) > MAX_DOCUMENT_BYTES or len(data) != entry.size:
        # The file changed after its check (an upload replacing it): never hand out a cut or mixed copy.
        raise ToolError(f"The file for '{inline(entry.path)}' changed while it was read; try again in a moment.")
    mime = mime_type(entry.filename)
    resource = {
        "uri": f"studium://{entry.sha256}/{quote(entry.filename)}",
        "mimeType": mime,
        "blob": base64.b64encode(data).decode("ascii"),
    }
    header = fenced("document", entry_header(entry))
    return result([text_content(f"{header}\nThe file follows ({mime})."), {"type": "resource", "resource": resource}])


def mime_type(filename: str) -> str:
    extension = filename.rsplit(".", 1)[-1].lower() if "." in filename else ""
    if extension in EXTRA_TYPES:
        return EXTRA_TYPES[extension]
    guessed, _ = _BUILTIN_TYPES.guess_type("x." + extension) if extension else (None, None)
    return guessed or "application/octet-stream"
