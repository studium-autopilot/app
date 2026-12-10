"""A least-recently-used map bounded by the total size of its values, so a long session can't hold every text it read."""

from __future__ import annotations

from collections import OrderedDict
from typing import Callable, Generic, Optional, TypeVar

K = TypeVar("K")
V = TypeVar("V")


class SizedLru(Generic[K, V]):
    def __init__(self, budget: int, size_of: Callable[[V], int]):
        self.budget = budget
        self._size_of = size_of
        self._items: "OrderedDict[K, tuple]" = OrderedDict()
        self.used = 0

    def __contains__(self, key: K) -> bool:
        return key in self._items

    def __len__(self) -> int:
        return len(self._items)

    def get(self, key: K) -> Optional[V]:
        item = self._items.get(key)
        if item is None:
            return None
        self._items.move_to_end(key)
        return item[0]

    def put(self, key: K, value: V) -> None:
        """Keep `value`, dropping the least recently used ones beyond the budget. A value larger than the whole budget
        is not kept at all (the caller still has it)."""
        size = self._size_of(value)
        self.discard(key)
        if size > self.budget:
            return
        self._items[key] = (value, size)
        self.used += size
        while self.used > self.budget:
            _, (_, dropped) = self._items.popitem(last=False)
            self.used -= dropped

    def discard(self, key: K) -> None:
        item = self._items.pop(key, None)
        if item is not None:
            self.used -= item[1]
