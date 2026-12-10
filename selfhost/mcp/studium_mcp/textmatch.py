"""Case- and diacritic-insensitive word matching, with snippets cut from the original text.

"Präferenz", "praferenz" and "PRAEFERENZ" are different spellings a student may type; the first two match by folding
(NFKD, combining marks dropped, casefold, so "ß" matches "ss"). "ae" is not folded to "a": that would also change
words such as "Israel" or "Aerosol", where it is no umlaut.
"""

from __future__ import annotations

import re
import unicodedata
from typing import List, Optional, Tuple

WORD_RE = re.compile(r"\w+", re.UNICODE)


def fold(text: str) -> str:
    return fold_with_map(text)[0]


def fold_with_map(text: str) -> Tuple[str, List[int]]:
    """The folded text and, for every folded character, the index of the original character it came from."""
    out: List[str] = []
    origin: List[int] = []
    for index, char in enumerate(text):
        if char.isascii():
            piece = char.lower()
        else:
            piece = "".join(c for c in unicodedata.normalize("NFKD", char) if not unicodedata.combining(c)).casefold()
        out.append(piece)
        origin.extend([index] * len(piece))
    return "".join(out), origin


def query_words(query: str) -> List[str]:
    return [w for w in WORD_RE.findall(fold(query)) if w]


def matches_all(folded: str, words: List[str]) -> bool:
    return all(word in folded for word in words)


def snippet(text: str, folded: str, origin: List[int], words: List[str], width: int = 160) -> Optional[str]:
    """About `width` characters of the original text around the first match, whitespace collapsed."""
    best = None
    for word in words:
        at = folded.find(word)
        if at != -1 and (best is None or at < best[0]):
            best = (at, len(word))
    if best is None or not origin:
        return None
    start_orig = origin[best[0]]
    end_orig = origin[min(best[0] + best[1], len(origin)) - 1] + 1
    pad = max(0, (width - (end_orig - start_orig)) // 2)
    lo = max(0, start_orig - pad)
    hi = min(len(text), end_orig + pad)
    piece = " ".join(text[lo:hi].split())
    return ("…" if lo > 0 else "") + piece + ("…" if hi < len(text) else "")
