"""JSON-RPC 2.0 over newline-delimited stdio, as MCP's stdio transport uses it.

Each line on the input is one message (or a batch); each answer is one line on the output. Notifications and the
client's own responses get no answer. The output stream carries protocol messages only: anything else written there
would break the client's parser, so logs go to stderr.
"""

from __future__ import annotations

import json
import sys
import traceback
from typing import Any, BinaryIO, Callable, Optional

PARSE_ERROR = -32700
INVALID_REQUEST = -32600
METHOD_NOT_FOUND = -32601
INVALID_PARAMS = -32602
INTERNAL_ERROR = -32603

MAX_LINE_BYTES = 16 * 1024 * 1024
MAX_BATCH = 64

# handle(method, params) -> result; raises RpcError for a JSON-RPC error answer.
Handler = Callable[[str, Any], Any]


class RpcError(Exception):
    def __init__(self, code: int, message: str):
        super().__init__(message)
        self.code = code
        self.message = message


def serve(source: BinaryIO, sink: BinaryIO, handle: Handler, on_notification: Optional[Callable[[str], None]] = None) -> None:
    """Answer messages until the input ends (the client closed the pipe or the SSH session ended)."""
    while True:
        line = source.readline(MAX_LINE_BYTES + 1)
        if not line:
            return
        if len(line) > MAX_LINE_BYTES and not line.endswith(b"\n"):
            _discard_rest_of_line(source)
            _send(sink, _error(None, INVALID_REQUEST, f"Message larger than {MAX_LINE_BYTES} bytes."))
            continue
        if not line.strip():
            continue
        answer = handle_line(line, handle, on_notification)
        if answer is not None:
            _send(sink, answer)


def handle_line(line: bytes, handle: Handler, on_notification: Optional[Callable[[str], None]] = None) -> Any:
    """The answer to one input line, or None when nothing is to be sent."""
    try:
        message = json.loads(line)
    except (ValueError, UnicodeDecodeError):
        return _error(None, PARSE_ERROR, "Parse error: the line is not valid JSON.")
    if isinstance(message, list):
        if not message:
            return _error(None, INVALID_REQUEST, "Empty batch.")
        if len(message) > MAX_BATCH:
            # One line could otherwise queue thousands of extractions; MCP clients send one request per line anyway.
            return _error(None, INVALID_REQUEST, f"A batch may hold at most {MAX_BATCH} messages.")
        answers = [a for a in (_handle_message(m, handle, on_notification) for m in message) if a is not None]
        return answers or None
    return _handle_message(message, handle, on_notification)


def _handle_message(message: Any, handle: Handler, on_notification) -> Optional[dict]:
    if not isinstance(message, dict):
        return _error(None, INVALID_REQUEST, "A message must be a JSON object.")
    if "method" not in message and ("result" in message or "error" in message):
        return None  # a response to a request of ours; this server sends none, so there is nothing to match
    has_id = "id" in message
    msg_id = message.get("id")
    if has_id and (isinstance(msg_id, bool) or not isinstance(msg_id, (str, int))):
        return _error(None, INVALID_REQUEST, "The id must be a string or a number.")
    method = message.get("method")
    if message.get("jsonrpc") != "2.0" or not isinstance(method, str):
        return _error(msg_id, INVALID_REQUEST, "Not a JSON-RPC 2.0 request.") if has_id else None
    if not has_id:
        if on_notification is not None:
            on_notification(method)
        return None
    try:
        return {"jsonrpc": "2.0", "id": msg_id, "result": handle(method, message.get("params"))}
    except RpcError as exc:
        return _error(msg_id, exc.code, exc.message)
    except Exception:
        traceback.print_exc(file=sys.stderr)
        return _error(msg_id, INTERNAL_ERROR, "Internal error.")


def _error(msg_id: Any, code: int, message: str) -> dict:
    return {"jsonrpc": "2.0", "id": msg_id, "error": {"code": code, "message": message}}


def _send(sink: BinaryIO, payload: Any) -> None:
    data = json.dumps(payload, ensure_ascii=False, separators=(",", ":")).encode("utf-8", "replace")
    sink.write(data + b"\n")
    sink.flush()


def _discard_rest_of_line(source: BinaryIO) -> None:
    while True:
        chunk = source.readline(MAX_LINE_BYTES)
        if not chunk or chunk.endswith(b"\n"):
            return
