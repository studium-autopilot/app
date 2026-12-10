"""search_documents: every query word on one page of a PDF, or in a document's path or title.

Matching is case- and diacritic-insensitive (textmatch). The first search over a large mirror extracts text it hasn't
seen yet; that work stops after a time budget so a call never hangs, and the answer says how much is still unindexed.
"""

from __future__ import annotations

import time

from .arguments import optional_str, required_str
from .extract import ExtractError, TextNotCached
from .pages import format_pages
from .results import ToolError, entry_line, fenced, inline, mirror_notes, result, text_content
from .store import StoreError
from .textmatch import fold, fold_with_map, matches_all, query_words, snippet

MAX_DOCUMENTS = 20
MAX_TITLE_MATCHES = 20
SNIPPETS_PER_DOCUMENT = 3
INDEX_BUDGET_S = 40.0
MAX_QUERY_CHARS = 500
MAX_QUERY_WORDS = 32

SCHEMA = {
    "name": "search_documents",
    "title": "Search documents",
    "description": "Full-text search over the student's mirrored PDFs (and the paths and titles of all documents). "
    "A page matches when it contains every word of the query; case and accents don't matter. Returns documents with "
    "the matching page numbers and short snippets; read the pages with read_document.",
    "inputSchema": {
        "type": "object",
        "properties": {
            "query": {"type": "string", "description": "Words to find, e.g. 'Nash Gleichgewicht'."},
            "module": {"type": "string", "description": "Only this module code, e.g. 'S100'."},
        },
        "required": ["query"],
    },
}


def run(args: dict, store, texts, budget_s: float = INDEX_BUDGET_S) -> dict:
    query = required_str(args, "query")
    module = optional_str(args, "module")
    if len(query) > MAX_QUERY_CHARS:
        raise ToolError(f"The query is longer than {MAX_QUERY_CHARS} characters; search for a few words.")
    words = query_words(query)
    if not words:
        raise ToolError("The query has no words to search for.")
    if len(words) > MAX_QUERY_WORDS:
        raise ToolError(f"The query has {len(words)} words; search for at most {MAX_QUERY_WORDS}.")
    manifest = store.manifest()
    entries = [e for e in manifest.entries if not module or (e.module and e.module.casefold() == module.casefold())]

    title_hits = [e for e in entries if matches_all(fold(e.path + " " + e.title), words)]
    page_hits = []  # (entry, [pages], [(page, snippet)])
    unindexed = unreadable = missing = 0
    deadline = time.monotonic() + budget_s
    pdfs = [e for e in entries if e.extension == "pdf"]
    pdfs.sort(key=lambda e: not texts.is_cached(e.sha256))  # cached first, so the budget goes to new work only
    for entry in pdfs:
        if not texts.is_cached(entry.sha256) and time.monotonic() > deadline:
            unindexed += 1
            continue
        try:
            # Cached text is keyed by the hash, so it answers without touching (or re-hashing) the blob.
            blob = None if texts.is_cached(entry.sha256) else store.blob_path(entry)
            try:
                folded = texts.folded_pages(entry.sha256, blob)
            except TextNotCached:  # the cache file was damaged or outdated and is gone now: extract again
                blob = store.blob_path(entry)
                folded = texts.folded_pages(entry.sha256, blob)
            raw = texts.pages(entry.sha256, blob)
        except StoreError:
            missing += 1
            continue
        except ExtractError:
            unreadable += 1
            continue
        pages = [n + 1 for n, text in enumerate(folded) if matches_all(text, words)]
        if pages:
            snippets = []
            for page in pages[:SNIPPETS_PER_DOCUMENT]:
                folded_text, origin = fold_with_map(raw[page - 1])
                cut = snippet(raw[page - 1], folded_text, origin, words)
                if cut:
                    snippets.append((page, cut))
            page_hits.append((entry, pages, snippets))

    page_hits.sort(key=lambda hit: (-len(hit[1]), hit[0].path))
    with_pages = {hit[0].path for hit in page_hits}
    title_hits = [e for e in title_hits if e.path not in with_pages]  # already listed with their pages
    return result([text_content(_answer(query, module, title_hits, page_hits, unindexed, unreadable, missing, manifest))])


def _answer(query, module, title_hits, page_hits, unindexed, unreadable, missing, manifest) -> str:
    scope = f" in module {inline(module, 40)}" if module else ""
    lines = [f"Search for {_quote(query)}{scope}: {len(page_hits)} PDF{'s' if len(page_hits) != 1 else ''} with "
             f"matching pages, {len(title_hits)} other document{'s' if len(title_hits) != 1 else ''} whose path or "
             "title matches."]
    if page_hits:
        shown = page_hits[:MAX_DOCUMENTS]
        if len(page_hits) > len(shown):
            lines.append(f"Showing the {len(shown)} documents with the most matching pages; narrow the query or "
                         "filter by module for the rest.")
        blocks = []
        for entry, pages, snippets in shown:
            block = [entry_line(entry), f"  pages {format_pages(pages)} ({len(pages)} matching)"]
            block += [f"  page {page}: {cut}" for page, cut in snippets]
            blocks.append("\n".join(block))
        lines.append(fenced("search_results", "\n".join(blocks)))
        lines.append('Read matching pages with read_document(path=..., pages="...").')
    if title_hits:
        shown_titles = title_hits[:MAX_TITLE_MATCHES]
        more = f" (first {len(shown_titles)} of {len(title_hits)})" if len(title_hits) > len(shown_titles) else ""
        lines.append(f"Other documents whose path or title matches{more}:")
        lines.append(fenced("listing", "\n".join(entry_line(e) for e in shown_titles)))
    if unindexed:
        lines.append(f"{unindexed} PDF{'s were' if unindexed != 1 else ' was'} not searched yet because indexing "
                     "new files took too long for one call; search again to continue.")
    if unreadable:
        lines.append(f"{unreadable} PDF{'s' if unreadable != 1 else ''} had no readable text (damaged or encrypted).")
    if missing:
        lines.append(f"{missing} PDF{'s' if missing != 1 else ''} not searched: the file hasn't fully arrived on "
                     "the server yet.")
    lines.extend(mirror_notes(manifest))
    return "\n".join(lines)


def _quote(text: str) -> str:
    return '"' + inline(text.replace('"', "'")) + '"'
