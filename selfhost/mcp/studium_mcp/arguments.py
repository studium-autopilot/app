"""Reading tool arguments. A wrong type is the agent's mistake, answered as a tool error it can correct."""

from __future__ import annotations

from typing import Optional

from .results import ToolError


def optional_str(args: dict, name: str) -> Optional[str]:
    value = args.get(name)
    if value is None:
        return None
    if not isinstance(value, str):
        raise ToolError(f"'{name}' must be a string.")
    value = value.strip()
    return value or None


def required_str(args: dict, name: str) -> str:
    value = optional_str(args, name)
    if value is None:
        raise ToolError(f"'{name}' is required.")
    return value


def optional_bool(args: dict, name: str) -> bool:
    value = args.get(name)
    if value is None:
        return False
    if not isinstance(value, bool):
        raise ToolError(f"'{name}' must be true or false.")
    return value


def optional_int(args: dict, name: str, default: int, minimum: int, maximum: int) -> int:
    value = args.get(name)
    if value is None:
        return default
    if isinstance(value, bool) or not isinstance(value, int):
        raise ToolError(f"'{name}' must be a whole number.")
    if value < minimum or value > maximum:
        raise ToolError(f"'{name}' must be between {minimum} and {maximum}.")
    return value


def document_ref(args: dict) -> dict:
    """The `path` or `sha256` that names one document, as keyword arguments for Store.find."""
    path = optional_str(args, "path")
    sha = optional_str(args, "sha256")
    if path is None and sha is None:
        raise ToolError("Give the document's 'path' (from list_documents or search_documents) or its 'sha256'.")
    return {"path": path, "sha256": sha}


DOCUMENT_REF_PROPERTIES = {
    "path": {
        "type": "string",
        "description": "The document's path as list_documents shows it. A unique file name or a case-insensitive "
        "match of the path works too.",
    },
    "sha256": {"type": "string", "description": "The document's sha256, instead of the path."},
}
