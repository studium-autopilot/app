"""Page lists: parsing what an agent asks for ("3-5,9") and writing page lists back in the same syntax."""

from __future__ import annotations

from typing import Iterable, List, Optional


class PageSpecError(ValueError):
    pass


def parse_pages(spec: Optional[str], page_count: int) -> List[int]:
    """1-based page numbers in ascending order, without repeats. None or "" means every page."""
    if page_count < 1:
        raise PageSpecError("The document has no pages.")
    if spec is None or not str(spec).strip():
        return list(range(1, page_count + 1))
    pages = set()
    for part in str(spec).replace(" ", "").split(","):
        if not part:
            continue
        if "-" in part:
            start_text, _, end_text = part.partition("-")
            start = _number(start_text or "1", spec)
            end = _number(end_text, spec) if end_text else page_count
        else:
            start = end = _number(part, spec)
        if start < 1 or end < start:
            raise PageSpecError(f"'{spec}' is not a valid page list (pages count from 1, ranges go upwards).")
        if start > page_count:
            raise PageSpecError(f"The document has {page_count} page{'s' if page_count != 1 else ''}; '{spec}' asks for page {start}.")
        pages.update(range(start, min(end, page_count) + 1))
    if not pages:
        raise PageSpecError(f"'{spec}' names no pages.")
    return sorted(pages)


def _number(text: str, spec: str) -> int:
    if not text.isdigit():
        raise PageSpecError(f"'{spec}' is not a valid page list; write it like '3-5,9'.")
    return int(text)


def format_pages(pages: Iterable[int]) -> str:
    """Compact ranges: [3, 4, 5, 9] -> "3-5,9", in the same syntax the tools accept."""
    ranges = _ranges(sorted(set(pages)))
    return ",".join(str(a) if a == b else f"{a}-{b}" for a, b in ranges)


def format_ranges(ranges: Iterable[tuple]) -> str:
    return ", ".join(str(a) if a == b else f"{a}-{b}" for a, b in ranges)


def _ranges(pages: List[int]) -> List[tuple]:
    out: List[list] = []
    for page in pages:
        if out and page == out[-1][1] + 1:
            out[-1][1] = page
        else:
            out.append([page, page])
    return [(a, b) for a, b in out]
