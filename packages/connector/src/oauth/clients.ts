/**
 * Who is asking, and where it may be sent back. Two kinds of client id: an HTTPS URL on a known client's host whose metadata
 * document lists the client's redirect URIs (CIMD: Claude, ChatGPT, Codex, Gemini, Antigravity, VS Code), fetched on each
 * authorization request; or an id from `/register` (DCR: Gemini CLI, Cursor and any other program), which the student is shown
 * as an unknown program. Anything else is an unknown client and gets an error page, never a redirect.
 *
 * The fetch is the server reaching out on a stranger's say-so, so it goes only to the hosts below, and there only below the path
 * each vendor publishes its documents under: a look-alike host gets no fetch and no consent page, a public name that resolves to
 * a private address (`127.0.0.1.nip.io`) is never asked, and whatever else a vendor's host serves (shared pages, uploads) is no
 * client document. The URL must still be `https://<name>/<path>` without IP address, port, user info, query or fragment, and
 * the platform's fetcher follows no redirect, reads at most 5 KB and waits at most 3 s (docs/connector.md › Trust boundaries).
 */
import { parseUrl } from "@studium-autopilot/uni";
import type { ClientInfo, ConnectorStore } from "../store";
import { redirectHost, redirectKind, redirectMatches } from "./redirects";

export const METADATA_MAX_BYTES = 5_120;
export const METADATA_TIMEOUT_MS = 3_000;

export type MetadataFetch =
  | { kind: "ok"; status: number; body: string }
  | { kind: "failed"; reason: "redirect" | "too-large" | "timeout" | "network" };

/** GET without cookies, redirects not followed, the body cut off past `METADATA_MAX_BYTES` and the wait past the timeout. */
export interface MetadataFetcher {
  get(url: string): Promise<MetadataFetch>;
}

const REGISTERED_ID = /^c_[A-Za-z0-9_-]{22}$/;
/** Only letters, digits, dots and hyphens, port 443 or none: every parser sees the same host. */
const SAFE_AUTHORITY = /^[a-z0-9.-]+(?::443)?$/;
const LABEL = /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/;
/** Names that never point at a public server (RFC 6761, RFC 8375, common private suffixes). */
const PRIVATE_SUFFIXES = [
  "localhost",
  "local",
  "internal",
  "intranet",
  "lan",
  "home",
  "corp",
  "arpa",
  "test",
  "example",
  "invalid",
  "onion",
];

/**
 * Hosts whose client metadata documents are fetched, each with the path its vendor publishes them under: a path ending in "/" is a
 * folder of documents, any other is the one document itself and matches only exactly (no `….json.evil`, no `….json/x`):
 * - claude.ai `/oauth/`: Claude on the web, desktop and mobile (`/oauth/mcp-oauth-client-metadata`) and Claude Code
 *   (`/oauth/claude-code-client-metadata`): https://claude.com/docs/connectors/building/authentication
 * - chatgpt.com `/oauth/`: ChatGPT (`/oauth/client.json`, `/oauth/<callback id>/client.json`):
 *   https://developers.openai.com/plugins/build/auth; Codex (`/oauth/codex/client.json`): https://learn.chatgpt.com/docs/extend/mcp
 * - accountlinking.google.com `/clientidmetadata/`: Gemini custom connected apps (`/clientidmetadata/<id>`), redirecting to
 *   `oauth-redirect.googleusercontent.com`
 * - antigravity.google `/oauth/client-metadata.json`: Antigravity's app, CLI and IDE, the document itself, redirecting to
 *   `https://antigravity.google/oauth-callback`, which shows the code the student pastes: https://antigravity.google/docs/mcp
 * - vscode.dev `/oauth/`: VS Code (`/oauth/client-metadata.json`), the document itself; no Microsoft page names it yet
 *   (microsoft/vscode-docs#10693 asks for one).
 * claude.com serves Anthropic's docs and no client document, so it isn't one.
 */
export const KNOWN_CLIENTS: ReadonlyMap<string, string> = new Map([
  ["claude.ai", "/oauth/"],
  ["chatgpt.com", "/oauth/"],
  ["accountlinking.google.com", "/clientidmetadata/"],
  ["antigravity.google", "/oauth/client-metadata.json"],
  ["vscode.dev", "/oauth/"],
]);

export const isRegisteredId = (id: string): boolean => REGISTERED_ID.test(id);

/** True for a client id the server may fetch: `https://<public name>/<path>`. */
export function isMetadataUrl(clientId: string): boolean {
  if (clientId.length > 255) return false;
  const parsed = parseUrl(clientId);
  if (
    !parsed ||
    parsed.scheme !== "https" ||
    !clientId.startsWith("https://") ||
    !SAFE_AUTHORITY.test(parsed.authority)
  )
    return false;
  if (parsed.query !== "" || parsed.fragment !== "" || parsed.path.length < 2 || !/^\/[\x21-\x7e]*$/.test(parsed.path))
    return false;
  if (/(^|\/)\.\.?(\/|$)/.test(parsed.path) || /[\\%"<>]/.test(parsed.path)) return false;
  const labels = parsed.host.split(".");
  const last = labels[labels.length - 1] ?? "";
  // A name ending in a digit could be an IPv4 address in one of its many spellings ("127.1", "0x7f.1", "2130706433").
  if (labels.length < 2 || !labels.every((label) => LABEL.test(label)) || !/^[a-z]/.test(last)) return false;
  return !PRIVATE_SUFFIXES.includes(last);
}

export type ResolvedClient =
  | { kind: "ok"; id: string; source: "metadata" | "registered"; redirectUris: readonly string[]; metadataHost: string }
  | {
      kind: "unknown";
      reason: "malformed" | "unknown-host" | "unknown-path" | "unreachable" | "invalid-document" | "not-registered";
    };

function readDocument(clientId: string, body: string): readonly string[] | null {
  let json: unknown;
  try {
    json = JSON.parse(body);
  } catch {
    return null;
  }
  if (typeof json !== "object" || json === null || Array.isArray(json)) return null;
  const doc = json as Record<string, unknown>;
  const uris = doc.redirect_uris;
  if (doc.client_id !== clientId || !Array.isArray(uris) || uris.length === 0 || uris.length > 20) return null;
  if (!uris.every((uri) => typeof uri === "string" && redirectKind(uri) !== null)) return null;
  // `private_key_jwt` (ChatGPT) is taken as a public client: PKCE and the document's own redirects carry the security, and
  // `/token` reads only the client id from an assertion (`clientAssertion.ts`). A client secret this server can't check.
  if (![undefined, "none", "private_key_jwt"].includes(doc.token_endpoint_auth_method as string | undefined))
    return null;
  const listed = (field: unknown, needed: string) =>
    field === undefined || (Array.isArray(field) && field.includes(needed));
  if (!listed(doc.grant_types, "authorization_code") || !listed(doc.response_types, "code")) return null;
  return uris as string[];
}

export async function resolveClient(
  clientId: unknown,
  deps: { store: ConnectorStore; metadata: MetadataFetcher },
): Promise<ResolvedClient> {
  if (typeof clientId !== "string") return { kind: "unknown", reason: "malformed" };
  if (isRegisteredId(clientId)) {
    const registered = await deps.store.registeredClient(clientId);
    return registered
      ? { kind: "ok", id: clientId, source: "registered", redirectUris: registered.redirectUris, metadataHost: "" }
      : { kind: "unknown", reason: "not-registered" };
  }
  const parsed = isMetadataUrl(clientId) ? parseUrl(clientId) : null;
  if (parsed === null) return { kind: "unknown", reason: "malformed" };
  const documents = KNOWN_CLIENTS.get(parsed.host);
  if (documents === undefined) return { kind: "unknown", reason: "unknown-host" };
  if (documents.endsWith("/") ? !parsed.path.startsWith(documents) : parsed.path !== documents)
    return { kind: "unknown", reason: "unknown-path" };
  const fetched = await deps.metadata.get(clientId);
  if (fetched.kind !== "ok" || fetched.status !== 200 || fetched.body.length > METADATA_MAX_BYTES)
    return { kind: "unknown", reason: "unreachable" };
  const uris = readDocument(clientId, fetched.body);
  if (uris === null) return { kind: "unknown", reason: "invalid-document" };
  return { kind: "ok", id: clientId, source: "metadata", redirectUris: uris, metadataHost: parsed.host };
}

/**
 * The client as the student sees it for one redirect, or null when the client didn't register that redirect. A known client's
 * program on the computer (loopback) is named as such, with its publisher: its metadata URL says who wrote it, not that this is
 * the student's own program. A registered client is an unknown program, named by its redirect's host.
 */
export function clientFor(client: Extract<ResolvedClient, { kind: "ok" }>, redirectUri: string): ClientInfo | null {
  if (typeof redirectUri !== "string" || !redirectMatches(client.redirectUris, redirectUri)) return null;
  if (client.source === "registered") return { id: client.id, kind: "registered", host: redirectHost(redirectUri) };
  return { id: client.id, kind: redirectKind(redirectUri) === "loopback" ? "local" : "web", host: client.metadataHost };
}
