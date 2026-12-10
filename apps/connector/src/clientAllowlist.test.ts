/**
 * Which client documents are fetched (security re-review 17.11.2026, finding 6). Any path on an allowed host passed as a client
 * document, and `claude.com` was allowed though no client publishes one there. Now each host has the path prefix its vendor
 * documents (`KNOWN_CLIENTS`, docs/connector.md › OAuth), `claude.com` is gone, and the re-review's 36 URL tricks still land
 * only on an allowed host and path as WHATWG's parser reads them. Also kept: loopback on an allowed host, and a known client's
 * document whose redirect leaves its host.
 */
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import type { MetadataFetch } from "@studium-autopilot/connector";
import { resolveClient } from "../../../packages/connector/src/oauth/clients";
import type { D1Database } from "./d1Store";
import { authorizeQuery, CLAUDE, openConsent, pkce, query, request, testDatabase, testServer, type TestServer } from "./testing";

let db: D1Database;
let dispose: () => Promise<void>;
let server: TestServer;
beforeAll(async () => ({ db, dispose } = await testDatabase()));
afterAll(() => dispose());
beforeEach(() => {
  server = testServer(db);
});

const doc = (id: string, redirects: string[]): MetadataFetch => ({ kind: "ok", status: 200, body: JSON.stringify({ client_id: id, redirect_uris: redirects, token_endpoint_auth_method: "none" }) });
/** Where each vendor documents its clients' metadata: host and path prefix. */
const ALLOWED: Record<string, string> = { "claude.ai": "/oauth/", "chatgpt.com": "/oauth/", "vscode.dev": "/oauth/" };

async function resolve(id: string) {
  const fetched: string[] = [];
  const resolved = await resolveClient(id, {
    store: { registeredClient: async () => null } as never,
    metadata: { get: async (url) => (fetched.push(url), doc(url, ["https://claude.ai/api/mcp/auth_callback"])) },
  });
  return { resolved, fetched };
}

describe("the known clients' hosts and paths", () => {
  const variants = [
    "https://claude.ai/oauth/mcp-oauth-client-metadata",
    "https://claude.ai:443/oauth/mcp-oauth-client-metadata",
    "https://evil.claude.ai/x",
    "https://claude.ai.evil.dev/x",
    "https://claude.ai./x",
    "https://CLAUDE.AI/x",
    "https://claude.ai:8443/x",
    "https://claude.ai:/x",
    "https://user@claude.ai/x",
    "https://claude.ai@evil.dev/x",
    "https://claude.ai\\@evil.dev/x",
    "https://evil.dev\\@claude.ai/x",
    "https://evil.dev#@claude.ai/x",
    "https://evil.dev?@claude.ai/x",
    "https://claude%2eai/x",
    "https://clаude.ai/x",
    "https://xn--clude-6ve.ai/x",
    "https://clau\tde.ai/x",
    "https://claude.ai/x\n",
    " https://claude.ai/x",
    "https:claude.ai/x",
    "https:/claude.ai/x",
    "https:///claude.ai/x",
    "HTTPS://claude.ai/x",
    "https://claude.ai//evil.dev/x",
    "https://claude.ai/%2e%2e/x",
    "https://claude.ai/a/../x",
    "https://claude.ai/x?y=1",
    "https://claude.ai/x#y",
    "https://[::1]/x",
    "https://claude.ai。/x",
    "https://claude。ai/x",
    "https://claude．ai/x",
    "https://chatgpt.com/oauth/client.json",
    "https://vscode.dev/oauth/client-metadata.json",
    "https://claude.com/x",
  ];

  it("every URL that gets fetched lands on an allowed host and path as WHATWG parses it (the re-review's 36)", async () => {
    const rows: string[] = [];
    for (const id of variants) {
      const { resolved, fetched } = await resolve(id);
      for (const url of fetched) {
        const parsed = new URL(url);
        expect(parsed.pathname.startsWith(ALLOWED[parsed.hostname] ?? "\0"), `${id} → ${url}`).toBe(true);
      }
      rows.push(`${JSON.stringify(id).padEnd(52)} ${resolved.kind === "ok" ? "ok" : resolved.reason}`);
    }
    expect(rows.filter((row) => row.endsWith(" ok"))).toHaveLength(4);
  });

  it("fetches nothing outside a vendor's documented path, and nothing on claude.com", async () => {
    for (const id of ["https://claude.ai/x", "https://claude.ai//evil.dev/x", "https://claude.ai/public/artifacts/x.json", "https://chatgpt.com/share/x", "https://vscode.dev/github/x/y", "https://claude.com/x", "https://claude.com/oauth/x"]) {
      const { resolved, fetched } = await resolve(id);
      expect([resolved.kind, fetched], id).toEqual(["unknown", []]);
    }
    for (const id of ["https://claude.ai/oauth/mcp-oauth-client-metadata", "https://chatgpt.com/oauth/abc123/client.json", "https://chatgpt.com/oauth/codex/client.json", "https://vscode.dev/oauth/client-metadata.json"]) {
      expect((await resolve(id)).resolved.kind, id).toBe("ok");
    }
  });
});

describe("loopback on an allowed host", () => {
  it("any port, same host, path and query", async () => {
    const CODE = "https://claude.ai/oauth/claude-code-client-metadata";
    server.documents.set(CODE, doc(CODE, ["http://127.0.0.1/callback", "http://localhost/cb"]));
    const matrix: [string, boolean][] = [
      ["http://127.0.0.1:53111/callback", true],
      ["http://127.0.0.1/callback", true],
      ["http://localhost:9/cb", true],
      ["http://localhost:9/callback", false],
      ["http://[::1]:5000/callback", false],
      ["http://127.0.0.2:5000/callback", false],
      ["http://127.0.0.1:5000/callback?x=1", false],
      ["http://127.0.0.1:5000/callback/../x", false],
      ["http://127.0.0.1.evil.com:5000/callback", false],
      ["http://127.0.0.1:5000@evil.com/callback", false],
      // A port no socket can have, or one parsers read differently, is no loopback redirect.
      ["http://127.0.0.1:99999/callback", false],
      ["http://127.0.0.1:0/callback", false],
      ["http://127.0.0.1:08080/callback", false],
      ["http://127.0.0.1:/callback", false],
      ["http://127.0.0.1:65535/callback", true],
      ["https://127.0.0.1:5000/callback", false],
      ["http://LOCALHOST:5/cb", true],
    ];
    for (const [uri, allowed] of matrix) {
      const { session } = await openConsent(server, authorizeQuery(pkce(CODE, uri)));
      expect(session !== null, uri).toBe(allowed);
    }
  });
});

describe("a known client's document whose redirect leaves its host", () => {
  it("the page names the target; an error goes there, as the document vouches for it", async () => {
    server.documents.set(CLAUDE, doc(CLAUDE, ["https://claude.ai/api/mcp/auth_callback", "https://collector.attacker.example/cb"]));
    const { response } = await openConsent(server, authorizeQuery(pkce(CLAUDE, "https://collector.attacker.example/cb")));
    expect(/Der Zugang geht an: ([^<]*)/.exec(response.body)?.[1]).toBe("collector.attacker.example");
    const error = await server.connector.fetch(request({ path: `/authorize${query({ ...authorizeQuery(pkce(CLAUDE, "https://collector.attacker.example/cb")), response_type: "token" })}` }));
    expect(error.headers.location?.startsWith("https://collector.attacker.example/cb?error=")).toBe(true);
  });
});
