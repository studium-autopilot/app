/**
 * The MCP endpoints over stateless Streamable HTTP: one JSON answer per POST (written in parts when it carries a file), no SSE, no
 * session id. `/mcp` is the student's
 * (every request needs a live token, `initialize` included) and `/open/mcp` the public one (no token, public tools only). In this
 * order: a browser `Origin` is refused (403) before credentials; anything but POST is 405; on `/mcp` a request without a live token
 * is 401 with the metadata link that starts sign-in; then the body is read, its era decided and the method answered.
 * The log gets endpoint, method, tool name, status, era and duration: names the server knows, else `other`, never arguments,
 * ids, tokens or text from the client.
 */
import type { Clock } from "@studium-autopilot/core";
import { emptyResponse, jsonResponse, MAX_REQUEST_BYTES, type HttpRequest, type HttpResponse } from "../http";
import type { Limiter } from "../limits";
import type { MensaSource } from "../mensa";
import { resourceMetadataUrl } from "../oauth/metadata";
import { serverOf } from "../oauth/params";
import type { CentralSource } from "../open/central";
import type { Access, Authenticator } from "../store";
import { ERRORS, type ErrorCode } from "../text";
import { callResult, toolError, utf8Length } from "../tools/result";
import type { Endpoint } from "../tools/types";
import { eraOf } from "./era";
import { answer } from "./methods";
import { readMessage, RPC, rpcError, rpcFileResult, rpcResult, type Era } from "./protocol";

const KNOWN_METHODS = new Set([
  "initialize",
  "ping",
  "server/discover",
  "tools/list",
  "tools/call",
  "notifications/initialized",
  "notifications/cancelled",
  "resources/list",
  "prompts/list",
  "POST",
  "GET",
  "DELETE",
  "OPTIONS",
  "HEAD",
  "PUT",
]);

export interface LogEntry {
  endpoint: "personal" | "open";
  method: string;
  tool?: string;
  status: number;
  era?: Era["kind"];
  /** A tool call answered with an error result: the server's own code (HTTP 200 says nothing of it), never its text. */
  error?: ErrorCode;
  ms: number;
}

export interface McpDeps {
  /** The student's endpoint checks tokens; the public one has none (null). */
  auth: Authenticator | null;
  /** The tools and instructions an access gets: per link on the student's endpoint, the same for all on the public one. */
  endpoint(access: Access | null): Endpoint;
  mensa: MensaSource;
  central: CentralSource;
  clock: Clock;
  /** The server's version, as `serverInfo` names it. */
  version: string;
  /** Per grant on the student's endpoint. */
  limiter?: Limiter;
  log?: (entry: LogEntry) => void;
}

function unauthorized(request: HttpRequest, presented: boolean): HttpResponse {
  const challenge = `Bearer resource_metadata="${resourceMetadataUrl(serverOf(request).issuer)}"${presented ? ', error="invalid_token"' : ""}`;
  return jsonResponse(
    401,
    {
      error: presented ? "invalid_token" : "unauthorized",
      error_description: "A valid Studium Autopilot connector token is required.",
    },
    { "www-authenticate": challenge },
  );
}

const bearer = (value: string | null) => {
  const match = value === null ? null : /^Bearer\s+(\S+)\s*$/i.exec(value);
  return match ? (match[1] ?? null) : null;
};

export function createMcpHandler(deps: McpDeps): (request: HttpRequest) => Promise<HttpResponse> {
  async function handle(request: HttpRequest, note: Partial<LogEntry>): Promise<HttpResponse> {
    if (request.header("origin") !== null)
      return jsonResponse(403, {
        jsonrpc: "2.0",
        error: { code: RPC.invalidRequest, message: "Browser requests are not allowed." },
      });
    if (request.method !== "POST") return emptyResponse(405, { allow: "POST" });
    let access: Access | null = null;
    if (deps.auth !== null) {
      const token = bearer(request.header("authorization"));
      access = token === null ? null : await deps.auth.authenticate(token, serverOf(request).resource);
      if (access === null) return unauthorized(request, request.header("authorization") !== null);
    }
    if (utf8Length(request.body) > MAX_REQUEST_BYTES)
      return rpcError(413, null, RPC.invalidRequest, "Request too large.");

    let body: unknown;
    try {
      body = JSON.parse(request.body);
    } catch {
      return rpcError(400, null, RPC.parse, "Parse error: the body is not JSON.");
    }
    const read = readMessage(body);
    if (!read.ok) return rpcError(400, null, RPC.invalidRequest, read.reason);
    const message = read.message;
    note.method = message.method;
    const era = eraOf(request, message);
    if (!era.ok) return era.response;
    note.era = era.era.kind;
    if (message.id === undefined) return emptyResponse(202);

    const limited =
      access !== null && deps.limiter ? deps.limiter.take(access.grantId, deps.clock.now()) : { ok: true as const };
    if (!limited.ok) {
      if (message.method !== "tools/call")
        return rpcError(429, message.id, RPC.internal, `Too many requests; try again in ${limited.retryAfter} s.`);
      note.error = "rate_limited";
      return rpcResult(
        message.id,
        callResult({
          ok: false,
          error: toolError("rate_limited", ERRORS.rateLimited(limited.retryAfter), { retry_after: limited.retryAfter }),
        }),
      );
    }
    const result = await answer(deps, access, era.era, message);
    if (result.kind === "error") return rpcError(result.status, message.id, result.code, result.message);
    if (result.tool !== undefined) note.tool = result.tool;
    if (result.error !== undefined) note.error = result.error;
    return result.file ? rpcFileResult(message.id, result.result, result.file) : rpcResult(message.id, result.result);
  }

  const endpoint = deps.auth === null ? "open" : "personal";
  return async (request) => {
    const started = deps.clock.now();
    const note: Partial<LogEntry> = {};
    const response = await handle(request, note);
    const method = note.method ?? request.method;
    deps.log?.({
      endpoint,
      method: KNOWN_METHODS.has(method) ? method : "other",
      ...(note.tool ? { tool: note.tool } : {}),
      status: response.status,
      ...(note.era ? { era: note.era } : {}),
      ...(note.error ? { error: note.error } : {}),
      ms: deps.clock.now() - started,
    });
    return response;
  };
}
