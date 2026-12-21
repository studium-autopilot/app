/**
 * The HTTP exchange as the connector sees it: plain data, so the package runs anywhere and tests need no server. The Worker
 * turns `Request` into this (body read as text, capped) and the answer back into a `Response`.
 */
import type { PassedBody } from "./store";

export interface HttpRequest {
  method: string;
  url: string;
  /** Header lookup, case-insensitive as HTTP field names are. */
  header(name: string): string | null;
  body: string;
  /** The body as bytes, for the one binary upload (`PUT /v1/snapshot`); `body` is then empty. */
  bytes?: Uint8Array;
  /** The text pack's or a file's body (`PUT /v1/text`, `PUT /v1/files/<id>`), unread, when it declared a length within its cap; `body` is then empty. */
  passed?: PassedBody;
  /** The caller's address as the platform saw it, for the per-address limits; never stored. */
  address?: string;
}

export interface HttpResponse {
  status: number;
  headers: Readonly<Record<string, string>>;
  body: string;
  /** The body in parts, written in order, for an answer that carries a file (`mcp/protocol.ts` › `rpcFileResult`); `body` is then empty. */
  parts?: readonly (string | Uint8Array)[];
}

/** Requests larger than this are refused before parsing: every real MCP request is a few hundred bytes. */
export const MAX_REQUEST_BYTES = 65_536;

export function jsonResponse(
  status: number,
  body: unknown,
  headers: Readonly<Record<string, string>> = {},
): HttpResponse {
  return {
    status,
    headers: { "content-type": "application/json", "cache-control": "no-store", ...headers },
    body: JSON.stringify(body),
  };
}

export function emptyResponse(status: number, headers: Readonly<Record<string, string>> = {}): HttpResponse {
  return { status, headers: { "cache-control": "no-store", ...headers }, body: "" };
}

export const failResponse = (
  status: number,
  error: string,
  extra: Record<string, unknown> = {},
  headers: Record<string, string> = {},
): HttpResponse => jsonResponse(status, { error, ...extra }, headers);

export const retryResponse = (status: number, error: string, seconds: number): HttpResponse =>
  failResponse(status, error, { retry_after: seconds }, { "retry-after": `${seconds}` });

export function readJsonBody(request: HttpRequest): Record<string, unknown> | null {
  try {
    const body: unknown = JSON.parse(request.body);
    return typeof body === "object" && body !== null && !Array.isArray(body) ? (body as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

/** The declared length of a body the Worker didn't hand on, for the right refusal: none 411, too large 413, else 400. */
export function lengthRefusal(request: HttpRequest, maxBytes: number): HttpResponse {
  const declared = request.header("content-length");
  if (declared === null || !/^\d{1,12}$/.test(declared.trim())) return failResponse(411, "length_required");
  return Number(declared) > maxBytes ? failResponse(413, "too_large") : failResponse(400, "invalid_request");
}
