/**
 * Which era a request speaks, decided by its body with the headers as a cross-check, and the modern era's header rules: a
 * request carrying `_meta` with a protocol version is modern and must mirror version, method and name in `MCP-Protocol-Version`,
 * `Mcp-Method` and `Mcp-Name`; a mismatch is 400 with -32020, an unknown version 400 with -32022 naming the supported ones.
 * Everything else is legacy: `initialize`, and requests after it, which carry a legacy version header or none.
 */
import type { HttpRequest, HttpResponse } from "../http";
import { headerValue } from "./headers";
import {
  LEGACY_FALLBACK,
  LEGACY_VERSIONS,
  META,
  MODERN_VERSIONS,
  RPC,
  rpcError,
  SUPPORTED_VERSIONS,
  type Era,
  type RpcMessage,
} from "./protocol";

/** Methods whose `Mcp-Name` mirrors a body field. */
const NAME_SOURCE: Readonly<Record<string, "name" | "uri">> = {
  "tools/call": "name",
  "prompts/get": "name",
  "resources/read": "uri",
};

const isModern = (version: string) => (MODERN_VERSIONS as readonly string[]).includes(version);
const isLegacy = (version: string) => (LEGACY_VERSIONS as readonly string[]).includes(version);

export function eraOf(
  request: HttpRequest,
  message: RpcMessage,
): { ok: true; era: Era } | { ok: false; response: HttpResponse } {
  const id = message.id ?? null;
  const mismatch = (text: string) => ({
    ok: false as const,
    response: rpcError(400, id, RPC.headerMismatch, `Header mismatch: ${text}`),
  });
  const header = request.header("mcp-protocol-version");
  if (message.method === "initialize") return { ok: true, era: { kind: "legacy", version: LEGACY_FALLBACK } };

  const meta = message.params._meta;
  const claimed =
    typeof meta === "object" && meta !== null ? (meta as Record<string, unknown>)[META.protocolVersion] : undefined;
  if (claimed === undefined) {
    if (header === null) return { ok: true, era: { kind: "legacy", version: LEGACY_FALLBACK } };
    if (isLegacy(header)) return { ok: true, era: { kind: "legacy", version: header } };
    if (isModern(header))
      return mismatch(`MCP-Protocol-Version is ${header} but the body has no ${META.protocolVersion} in _meta.`);
    return {
      ok: false,
      response: rpcError(400, id, RPC.unsupportedVersion, "Unsupported protocol version", {
        supported: SUPPORTED_VERSIONS,
        requested: header,
      }),
    };
  }

  if (typeof claimed !== "string")
    return { ok: false, response: rpcError(400, id, RPC.invalidParams, `${META.protocolVersion} must be a string.`) };
  if (!isModern(claimed)) {
    return {
      ok: false,
      response: rpcError(400, id, RPC.unsupportedVersion, "Unsupported protocol version", {
        supported: SUPPORTED_VERSIONS,
        requested: claimed,
      }),
    };
  }
  if (header === null) return mismatch("MCP-Protocol-Version header is missing.");
  if (header !== claimed) return mismatch(`MCP-Protocol-Version header ${header} does not match body ${claimed}.`);
  if (message.id !== undefined) {
    const method = request.header("mcp-method");
    if (method === null) return mismatch("Mcp-Method header is missing.");
    if (method !== message.method)
      return mismatch(`Mcp-Method header ${method} does not match body ${message.method}.`);
    const source = NAME_SOURCE[message.method];
    if (source !== undefined) {
      const raw = request.header("mcp-name");
      if (raw === null) return mismatch("Mcp-Name header is missing.");
      const name = headerValue(raw);
      if (name === null) return mismatch("Mcp-Name header is malformed.");
      if (name !== message.params[source]) return mismatch(`Mcp-Name header does not match body ${source}.`);
    }
    const capabilities = (meta as Record<string, unknown>)[META.clientCapabilities];
    if (typeof capabilities !== "object" || capabilities === null || Array.isArray(capabilities)) {
      return {
        ok: false,
        response: rpcError(400, id, RPC.invalidParams, `${META.clientCapabilities} is required in _meta.`),
      };
    }
  }
  return { ok: true, era: { kind: "modern", version: claimed } };
}
