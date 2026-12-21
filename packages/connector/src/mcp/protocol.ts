/**
 * MCP over JSON-RPC, both eras on one URL. Legacy (2025-06-18, 2025-11-25) opens with `initialize`; modern (2026-07-28) carries
 * its version, client and capabilities in every request's `_meta` and has `server/discover` instead. A client offering an
 * unknown legacy version gets 2025-06-18, as T3 Code's server answers.
 */
import type { HttpResponse } from "../http";
import { jsonResponse } from "../http";
import type { FilePart } from "../tools/result";

export const MODERN_VERSIONS = ["2026-07-28"] as const;
export const LEGACY_VERSIONS = ["2025-11-25", "2025-06-18"] as const;
export const LEGACY_FALLBACK = "2025-06-18";
export const SUPPORTED_VERSIONS: readonly string[] = [...MODERN_VERSIONS, ...LEGACY_VERSIONS];

export const META = {
  protocolVersion: "io.modelcontextprotocol/protocolVersion",
  clientCapabilities: "io.modelcontextprotocol/clientCapabilities",
  serverInfo: "io.modelcontextprotocol/serverInfo",
} as const;

export const RPC = {
  parse: -32700,
  invalidRequest: -32600,
  methodNotFound: -32601,
  invalidParams: -32602,
  internal: -32603,
  headerMismatch: -32020,
  unsupportedVersion: -32022,
} as const;

export type RequestId = string | number | null;

export interface RpcMessage {
  jsonrpc: "2.0";
  /** Absent for a notification. */
  id?: RequestId;
  method: string;
  params: Record<string, unknown>;
}

export type Era = { kind: "legacy"; version: string } | { kind: "modern"; version: string };

export function rpcError(status: number, id: RequestId, code: number, message: string, data?: unknown): HttpResponse {
  return jsonResponse(status, {
    jsonrpc: "2.0",
    id,
    error: { code, message, ...(data !== undefined ? { data } : {}) },
  });
}

export function rpcResult(id: RequestId, result: unknown): HttpResponse {
  return jsonResponse(200, { jsonrpc: "2.0", id, result });
}

/**
 * A result that carries a file: the JSON around it serialized once, the file's base64 pieces put between where its mark stands,
 * never one string of the whole (a 5 MB file is 6.7 MB of base64, which `JSON.stringify` would copy twice within the Worker's
 * 10 ms). The mark must stand in the JSON exactly once.
 */
export function rpcFileResult(id: RequestId, result: unknown, file: FilePart): HttpResponse {
  const json = JSON.stringify({ jsonrpc: "2.0", id, result });
  const mark = JSON.stringify(file.mark);
  const at = json.indexOf(mark);
  if (at < 0 || json.indexOf(mark, at + 1) >= 0) throw new Error("The file's mark isn't in the answer exactly once.");
  const response = jsonResponse(200, null);
  return { ...response, body: "", parts: [json.slice(0, at + 1), ...file.base64, json.slice(at + mark.length - 1)] };
}

/** The body as a JSON-RPC request or notification, or why not. */
export function readMessage(body: unknown): { ok: true; message: RpcMessage } | { ok: false; reason: string } {
  if (Array.isArray(body)) return { ok: false, reason: "Batches are not supported; send one request per POST." };
  if (typeof body !== "object" || body === null)
    return { ok: false, reason: "The body must be a JSON-RPC request object." };
  const { jsonrpc, id, method, params } = body as Record<string, unknown>;
  if (jsonrpc !== "2.0" || typeof method !== "string") return { ok: false, reason: "Not a JSON-RPC 2.0 request." };
  if (id !== undefined && id !== null && typeof id !== "string" && typeof id !== "number")
    return { ok: false, reason: "The id must be a string or number." };
  if (params !== undefined && (typeof params !== "object" || params === null || Array.isArray(params)))
    return { ok: false, reason: "params must be an object." };
  return {
    ok: true,
    message: {
      jsonrpc: "2.0",
      ...(id !== undefined ? { id: id as RequestId } : {}),
      method,
      params: (params as Record<string, unknown> | undefined) ?? {},
    },
  };
}
