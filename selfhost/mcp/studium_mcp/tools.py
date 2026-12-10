"""The tool catalog and how a call becomes a result: every expected failure is a tool error the agent can read."""

from __future__ import annotations

import sys
import traceback

from . import tool_files, tool_list, tool_read, tool_search
from .extract import ExtractError
from .results import ToolError, error_result
from .store import StoreError

# Every tool only reads the mirror; clients may use these hints to skip confirmation prompts.
READ_ONLY = {"readOnlyHint": True, "destructiveHint": False, "idempotentHint": True, "openWorldHint": False}

_TOOLS = [
    (tool_list.SCHEMA, tool_list.run),
    (tool_search.SCHEMA, tool_search.run),
    (tool_read.SCHEMA, tool_read.run),
    (tool_files.PAGE_IMAGES_SCHEMA, tool_files.page_images),
    (tool_files.GET_DOCUMENT_SCHEMA, tool_files.get_document),
]
_HANDLERS = {schema["name"]: handler for schema, handler in _TOOLS}


class UnknownTool(Exception):
    pass


def tool_list_result() -> dict:
    return {"tools": [{**schema, "annotations": READ_ONLY} for schema, _ in _TOOLS]}


def call_tool(name: str, args: object, store, texts) -> dict:
    handler = _HANDLERS.get(name)
    if handler is None:
        raise UnknownTool(name)
    if args is None:
        args = {}
    if not isinstance(args, dict):
        return error_result("Tool arguments must be a JSON object.")
    try:
        return handler(args, store, texts)
    except (ToolError, StoreError, ExtractError) as exc:
        return error_result(str(exc))
    except Exception:  # a bug here must not end the session; the agent gets a short answer, the log the details
        traceback.print_exc(file=sys.stderr)
        return error_result(f"{name} failed with an internal error; the server log has the details.")
